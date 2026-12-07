import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLabMcpServer } from './mcp.mjs';
import { newestLogFile } from './raw-log.mjs';
import { operatorLine } from '../runner/operator-line.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const templatePath = path.join(repoRoot, 'templates', 'cube', 'candidate.mjs');

function flag(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function readManifest(archive, id) {
  const manifestPath = path.join(archive, id, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return null;
  return { manifestPath, manifest: JSON.parse(fs.readFileSync(manifestPath, 'utf8')) };
}

function writeManifest(record, manifest) {
  fs.writeFileSync(record.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  if (manifest.candidatePath) {
    const trialManifest = path.join(path.dirname(manifest.candidatePath), 'manifest.json');
    fs.writeFileSync(trialManifest, `${JSON.stringify(manifest, null, 2)}\n`);
  }
}

function updateIndex(archive, entry) {
  const indexPath = path.join(archive, 'index.json');
  const index = fs.existsSync(indexPath)
    ? JSON.parse(fs.readFileSync(indexPath, 'utf8'))
    : { schemaVersion: 1, runs: [] };
  const runs = index.runs.filter((run) => run.id !== entry.id);
  runs.push(entry);
  fs.writeFileSync(indexPath, `${JSON.stringify({ schemaVersion: 1, runs }, null, 2)}\n`);
}

function createRun(args) {
  const id = flag(args, '--id');
  const task = flag(args, '--task');
  const root = flag(args, '--root');
  const archive = flag(args, '--archive');
  const now = flag(args, '--now') ?? new Date().toISOString();
  if (!id || !task || !root || !archive) {
    process.stderr.write('FEHLT id, task, root oder archive\n');
    process.exit(1);
  }
  const dir = path.join(root, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(templatePath, path.join(dir, 'candidate.mjs'));
  fs.writeFileSync(path.join(dir, 'TASK.md'), `# ${task}\n\nImplementiere convert(message). Gib pro Schüttelbewegung genau einmal die Aktion shake aus. Bei einer 90°-Kippbewegung und bei Ruhe soll diese Aktion ausbleiben.\n`);
  fs.writeFileSync(path.join(dir, 'API.md'), `# Schnittstelle\n\nconvert(message) erhält endpoint, cluster, type und data.\nDie Rückgabe ist { action } oder kein Wert.\n`);
  const manifest = {
    schemaVersion: 1,
    id,
    task,
    status: 'open',
    createdAt: now,
    candidatePath: path.join(dir, 'candidate.mjs'),
  };
  fs.mkdirSync(path.join(archive, id), { recursive: true });
  const record = { manifestPath: path.join(archive, id, 'manifest.json') };
  writeManifest(record, manifest);
  updateIndex(archive, { id, task, status: 'open', path: id });
  process.stdout.write(`LAUF ${id}\nORDNER ${dir}\n`);
}

function replay(args) {
  const id = flag(args, '--run');
  const archive = flag(args, '--archive');
  const messagePath = path.resolve(repoRoot, flag(args, '--message') ?? '');
  const found = id && archive ? readManifest(archive, id) : null;
  if (!found) {
    process.stderr.write(`UNBEKANNT ${id ?? ''}\n`);
    process.exit(1);
  }
  const message = fs.readFileSync(messagePath);
  const result = spawnSync(process.execPath, [
    path.join(repoRoot, 'runner', 'run-isolated.mjs'),
    found.manifest.candidatePath,
  ], {
    cwd: repoRoot,
    input: message,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    process.stderr.write(result.stderr ?? 'REPLAY fehlgeschlagen\n');
    process.exit(result.status ?? 1);
  }
  const output = JSON.parse(result.stdout);
  const line = operatorLine(output);
  const recordPath = path.join(archive, id, 'replays.jsonl');
  fs.appendFileSync(recordPath, `${JSON.stringify({
    at: new Date().toISOString(),
    source: 'replay',
    line,
    output,
  })}\n`);
  process.stdout.write(`${line}\n`);
}

function closeRun(args) {
  const id = flag(args, '--run');
  const archive = flag(args, '--archive');
  const now = flag(args, '--now') ?? new Date().toISOString();
  const found = id && archive ? readManifest(archive, id) : null;
  if (!found) {
    process.stderr.write(`UNBEKANNT ${id ?? ''}\n`);
    process.exit(1);
  }
  found.manifest.status = 'closed';
  found.manifest.closedAt = now;
  writeManifest(found, found.manifest);
  updateIndex(archive, {
    id,
    task: found.manifest.task,
    status: 'closed',
    path: id,
  });
  const replayPath = path.join(archive, id, 'replays.jsonl');
  const replayLines = fs.existsSync(replayPath)
    ? fs.readFileSync(replayPath, 'utf8').trim().split(/\r?\n/).filter(Boolean)
      .map((entry) => JSON.parse(entry).line)
    : [];
  const chronik = [
    `# ${id}`,
    '',
    `Geschlossen: ${now}`,
    '',
    replayLines.length ? replayLines.map((line) => `- ${line}`).join('\n') : '- Keine Wiederholung gespeichert.',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(archive, id, 'chronik.md'), chronik);
  process.stdout.write(`GESCHLOSSEN ${id}\n`);
}

function serve(args) {
  const id = flag(args, '--run');
  const archive = flag(args, '--archive');
  const found = id && archive ? readManifest(archive, id) : null;
  if (!found) {
    process.stderr.write(`UNBEKANNT ${id ?? ''}\n`);
    process.exit(1);
  }
  const runDir = path.dirname(found.manifest.candidatePath);
  const token = crypto.randomBytes(16).toString('hex');
  const newest = newestLogFile(path.join(repoRoot, 'infra', 'zigbee2mqtt', 'data', 'log'));
  const port = Number(flag(args, '--port') ?? 8765);
  const server = createLabMcpServer({ runDir, token, logFile: newest?.file });
  server.listen(port, '127.0.0.1', () => {
    const address = server.address();
    const tokenFile = path.join(repoRoot, '.cursor', 'mcp.json');
    fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
    fs.copyFileSync(path.join(runDir, '.cursor', 'mcp.json'), tokenFile);
    process.stdout.write(`MCP http://127.0.0.1:${address.port}/mcp\n`);
  });
}

const [command, ...args] = process.argv.slice(2);
if (command === 'new') createRun(args);
else if (command === 'replay') replay(args);
else if (command === 'close') closeRun(args);
else if (command === 'mcp') serve(args);
else {
  process.stderr.write('BEFEHL new, replay, close oder mcp\n');
  process.exit(1);
}
