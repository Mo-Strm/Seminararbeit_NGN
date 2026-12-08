import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isolatedDockerArgs } from './run-isolated.mjs';

const workerDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const image = 'node:22-bookworm';
const liveSessions = new Map();

function nextLine(child, queue, waiters) {
  if (queue.length > 0) return Promise.resolve(queue.shift());
  return new Promise((resolve, reject) => {
    waiters.push({ resolve, reject });
    if (child.exitCode !== null) reject(new Error('runner beendet'));
  });
}

export async function startIsolatedSession(candidatePath) {
  const name = `ngn-conv-${crypto.randomBytes(3).toString('hex')}`;
  const args = isolatedDockerArgs({
    image,
    workerDir,
    candidatePath: path.resolve(candidatePath),
    session: true,
    name,
  });
  const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const queue = [];
  const waiters = [];
  const lines = readline.createInterface({ input: child.stdout });
  lines.on('line', (line) => {
    if (!line.trim().startsWith('{')) return;
    const waiter = waiters.shift();
    if (waiter) waiter.resolve(line);
    else queue.push(line);
  });
  child.on('exit', () => {
    for (const waiter of waiters.splice(0)) waiter.reject(new Error(stderr.slice(0, 300) || 'runner beendet'));
  });
  const initialText = await Promise.race([
    nextLine(child, queue, waiters),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`runner start ${stderr.slice(0, 300)}`)), 20000)),
  ]);
  const initial = JSON.parse(initialText);
  if (initial.type !== 'initial') throw new Error('runner ohne Ausgangszustand');
  return {
    initial,
    async convert(message) {
      child.stdin.write(`${JSON.stringify(message)}\n`);
      const text = await Promise.race([
        nextLine(child, queue, waiters),
        new Promise((_, reject) => setTimeout(() => reject(new Error('runner antwortet nicht')), 20000)),
      ]);
      const parsed = JSON.parse(text);
      if (parsed.type === 'error') throw new Error(parsed.message);
      return { output: parsed.output, instanceId: parsed.instanceId, initial };
    },
    stop() {
      child.stdin.end();
      spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' });
    },
  };
}

function queueDir() {
  return process.env.CONVERTER_QUEUE || '';
}

function writeJob(job) {
  const dir = queueDir();
  const inbox = path.join(dir, 'inbox');
  fs.mkdirSync(inbox, { recursive: true });
  const target = path.join(inbox, `${job.id}.json`);
  fs.writeFileSync(`${target}.tmp`, JSON.stringify(job));
  fs.renameSync(`${target}.tmp`, target);
  return path.join(dir, 'outbox', `${job.id}.json`);
}

async function waitJob(outFile) {
  const started = Date.now();
  while (!fs.existsSync(outFile)) {
    if (Date.now() - started > 30000) throw new Error('runner wartet');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const parsed = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

export function startConverterQueue({ queueDir: dir, archiveDir }) {
  fs.mkdirSync(path.join(dir, 'inbox'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'outbox'), { recursive: true });
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    const inbox = path.join(dir, 'inbox');
    const names = fs.existsSync(inbox) ? fs.readdirSync(inbox).filter((name) => name.endsWith('.json')) : [];
    if (names.length === 0) return;
    busy = true;
    try {
      for (const name of names) {
        const jobPath = path.join(inbox, name);
        const job = JSON.parse(fs.readFileSync(jobPath, 'utf8'));
        fs.rmSync(jobPath, { force: true });
        const outFile = path.join(dir, 'outbox', `${job.id}.json`);
        try {
          const value = job.role === 'replay'
            ? await convertReplay({ runDir: archiveDir, version: job.version, messages: job.messages, direct: true })
            : await convertLive({ runDir: archiveDir, version: job.version, message: job.message, direct: true });
          fs.writeFileSync(outFile, JSON.stringify(value));
        } catch (error) {
          fs.writeFileSync(outFile, JSON.stringify({ error: String(error?.message ?? error).slice(0, 300) }));
        }
      }
    } finally {
      busy = false;
    }
  }, 50);
  return () => clearInterval(timer);
}

export async function convertLive({ runDir, version, message, direct = false }) {
  if (!direct && queueDir()) {
    const id = crypto.randomBytes(8).toString('hex');
    const outFile = writeJob({ id, role: 'live', version, message });
    return waitJob(outFile);
  }
  const key = `${runDir}\0${version}`;
  let session = liveSessions.get(key);
  if (!session) {
    session = await startIsolatedSession(path.join(runDir, 'revisions', `${version}.mjs`));
    liveSessions.set(key, session);
  }
  return session.convert(message);
}

export async function convertReplay({ runDir, version, messages, direct = false }) {
  if (!direct && queueDir()) {
    const id = crypto.randomBytes(8).toString('hex');
    const outFile = writeJob({ id, role: 'replay', version, messages });
    return waitJob(outFile);
  }
  const session = await startIsolatedSession(path.join(runDir, 'revisions', `${version}.mjs`));
  try {
    const output = [];
    let instanceId = session.initial.instanceId;
    for (const message of messages) {
      const part = await session.convert(message);
      instanceId = part.instanceId;
      output.push(...part.output);
    }
    return { output, instanceId, initial: session.initial };
  } finally {
    session.stop();
  }
}

export function closeLiveSessions(runDir = null) {
  for (const [key, session] of liveSessions) {
    if (runDir && !key.startsWith(`${runDir}\0`)) continue;
    session.stop();
    liveSessions.delete(key);
  }
}
