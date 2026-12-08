import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grantedTools } from './agent-container.mjs';
import { redactText, scrubTree } from './sdk-agent.mjs';
import { runFakeAgent } from './fake-agent.mjs';
import { scoreHiddenSet } from './hidden-set.mjs';
import { appendEvent } from './journal.mjs';
import { createLabMcpServer } from './mcp.mjs';
import { writeCloseFiles } from './operator.mjs';
import { hardwareTask, publicTask } from './scenario.mjs';
import { newestLogFile } from './raw-log.mjs';
import { watchWindows } from './windows.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const templatePath = path.join(repoRoot, 'templates', 'cube', 'candidate.mjs');

export function parseBudget(text) {
  const match = /^(\d+)(ms|s|m)$/.exec(String(text ?? ''));
  if (!match) return null;
  const value = Number(match[1]);
  if (match[2] === 'ms') return value;
  if (match[2] === 's') return value * 1000;
  return value * 60_000;
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function updateIndex(archive, entry) {
  const indexPath = path.join(archive, 'index.json');
  const index = fs.existsSync(indexPath)
    ? JSON.parse(fs.readFileSync(indexPath, 'utf8'))
    : { schemaVersion: 1, runs: [] };
  const previous = index.runs.find((run) => run.id === entry.id) ?? {};
  const runs = index.runs.filter((run) => run.id !== entry.id);
  runs.push({ ...previous, ...entry });
  writeJson(indexPath, { schemaVersion: 1, runs });
}

function chainOf(archiveDir) {
  const trialsDir = path.join(archiveDir, 'trials');
  const trials = fs.existsSync(trialsDir)
    ? fs.readdirSync(trialsDir).filter((name) => name.endsWith('.json')).map((name) => JSON.parse(fs.readFileSync(path.join(trialsDir, name), 'utf8')))
    : [];
  const trial = trials[0] ?? null;
  const state = fs.existsSync(path.join(archiveDir, 'run-state.json'))
    ? JSON.parse(fs.readFileSync(path.join(archiveDir, 'run-state.json'), 'utf8'))
    : null;
  const results = fs.existsSync(path.join(archiveDir, 'results.json'))
    ? JSON.parse(fs.readFileSync(path.join(archiveDir, 'results.json'), 'utf8'))
    : null;
  return {
    gesture: trial?.gesture ?? null,
    repetition: trial?.repetition ?? null,
    trialId: trial?.trialId ?? null,
    raw: trial?.messages ?? [],
    version: trial?.version ?? null,
    output: trial?.output ?? [],
    line: trial?.line ?? null,
    submitted: state?.activeVersion ?? null,
    hidden: results?.hidden ?? null,
  };
}

export async function finishHidden(archiveDir, hiddenSetPath) {
  const statePath = path.join(archiveDir, 'run-state.json');
  const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : null;
  const set = JSON.parse(fs.readFileSync(hiddenSetPath, 'utf8'));
  const manifest = fs.existsSync(path.join(archiveDir, 'manifest.json'))
    ? JSON.parse(fs.readFileSync(path.join(archiveDir, 'manifest.json'), 'utf8'))
    : {};
  let hidden;
  if (!state?.submitted || !state.activeVersion) {
    hidden = { version: set.version, status: 'offen', step: 'keine eingefrorene Abgabe', cases: [] };
  } else {
    const revision = fs.readFileSync(path.join(archiveDir, 'revisions', `${state.activeVersion}.mjs`), 'utf8');
    hidden = await scoreHiddenSet(revision, set);
  }
  const logged = appendEvent(archiveDir, {
    runId: manifest.id ?? null,
    actor: 'harness',
    kind: 'hidden_evaluation',
    version: state?.activeVersion ?? null,
    result: {
      submittedRevision: state?.activeVersion ?? null,
      hiddenSetVersion: set.version,
      status: hidden.status ?? 'bewertet',
      cases: hidden.cases ?? [],
    },
  });
  hidden.eventId = logged.eventId;
  hidden.evaluatedAt = logged.at;
  writeJson(path.join(archiveDir, 'results.json'), {
    schemaVersion: 1,
    submittedRevision: state?.activeVersion ?? null,
    hidden,
  });
  return hidden;
}

export async function runAgentSession({
  id,
  root,
  archive,
  task = 'cube-shake',
  model = 'composer-2.5',
  budget = '5m',
  source = 'scenario',
  scenario = 'demo-normal',
  executor = 'fake',
  runtime = 'process',
  image = null,
  sdkVersion = null,
  promptPrefix = '',
  externalMcp = false,
  now = new Date().toISOString(),
  hiddenSetPath = path.join(repoRoot, 'seminardoku', 'methodik', 'demo-pruefsatz-2026-12-08.json'),
  executorFn = null,
}) {
  if (id === 'cube-2026-12-07-1') throw new Error('Probelauf bleibt unverändert');
  const budgetMs = parseBudget(budget);
  if (!budgetMs) throw new Error('Budget fehlt');
  const workDir = path.join(root, id, 'work');
  const storeDir = path.join(root, id, 'sdk-store');
  const archiveDir = path.join(archive, id);
  if (fs.existsSync(path.join(archiveDir, 'manifest.json'))) throw new Error('Lauf existiert bereits');
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(storeDir, { recursive: true });
  fs.mkdirSync(archiveDir, { recursive: true });
  fs.copyFileSync(templatePath, path.join(workDir, 'candidate.mjs'));
  const prompt = `${promptPrefix}${source === 'scenario' ? publicTask(scenario) : source === 'hardware' ? hardwareTask() : ''}`;
  fs.writeFileSync(path.join(workDir, 'TASK.md'), prompt);
  fs.writeFileSync(path.join(workDir, 'API.md'), '# Schnittstelle\n\nconvert(message) erhält endpoint, cluster, type und data.\nDie Rückgabe ist { action } oder kein Wert.\n');
  const templateHash = crypto.createHash('sha256').update(fs.readFileSync(templatePath)).digest('hex').slice(0, 12);
  const hiddenVersion = JSON.parse(fs.readFileSync(hiddenSetPath, 'utf8')).version;
  const manifest = {
    schemaVersion: 1,
    id,
    task,
    status: 'open',
    createdAt: now,
    createdAtOrigin: 'Betreiberuhr des Startaufrufs',
    candidatePath: path.join(workDir, 'candidate.mjs'),
    recording: source === 'hardware' ? 'pilot' : 'testaufnahme',
    hardware: source === 'hardware' ? 'ungewertet, wartet auf die Bewegung' : 'nicht ausgeführt',
    weighted: false,
    source,
    scenario: source === 'scenario' ? scenario : null,
    executor,
    runtime,
    model,
    sdkVersion,
    image: image ?? (runtime === 'container' ? 'node:22-bookworm' : null),
    inputs: executor === 'sdk' && source !== 'hardware' ? 'synthetisch' : null,
    budget,
    budgetMs,
    tools: grantedTools,
    settingSources: [],
    templateHash,
    prompt,
    hiddenSetVersion: hiddenVersion,
    workDir,
    storeDir,
  };
  if (source === 'hardware' && executor !== 'sdk') {
    manifest.status = 'offen';
    manifest.openStep = 'Hardwarepilot startet mit --executor sdk';
    writeJson(path.join(archiveDir, 'manifest.json'), manifest);
    return { status: 'offen', step: manifest.openStep, id };
  }
  if (source === 'hardware') {
    const foundLog = newestLogFile(path.join(repoRoot, 'infra', 'zigbee2mqtt', 'data', 'log'));
    manifest.logFile = foundLog?.file ?? null;
    process.stdout.write('HARDWAREPILOT ungewertet. Offene Fenster erscheinen als FENSTER OFFEN.\n');
  }
  writeJson(path.join(archiveDir, 'manifest.json'), manifest);
  fs.writeFileSync(path.join(archiveDir, 'auftrag.md'), `# Auftrag ${id}\n\n${prompt}\nModell: ${model}\nBudget: ${budget}\n`);
  updateIndex(archive, {
    id,
    task,
    status: 'open',
    path: id,
    recording: manifest.recording,
    weighted: false,
    executor,
  });

  const token = crypto.randomBytes(16).toString('hex');
  const server = createLabMcpServer({
    runDir: archiveDir,
    workDir,
    token,
    runId: id,
    scenarioId: scenario,
    exposeConfig: false,
  });
  let port = 0;
  let url = 'http://sdk-mcp:8080/mcp';
  if (!externalMcp) {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
    url = `http://127.0.0.1:${port}/mcp`;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), budgetMs);
  const stopWatch = source === 'hardware' ? watchWindows(archiveDir) : () => {};
  let failure = null;
  try {
    const run = executorFn
      ? executorFn({ url, token, workDir, storeDir, signal: controller.signal, archiveDir })
      : runtime === 'container'
        ? runFakeInContainer({ url: `http://host.docker.internal:${port}/mcp`, token, workDir, storeDir, signal: controller.signal })
        : runFakeAgent({ url, token, workDir, signal: controller.signal });
    const expired = new Promise((_, reject) => {
      if (controller.signal.aborted) reject(new Error('budget'));
      controller.signal.addEventListener('abort', () => reject(new Error('budget')), { once: true });
    });
    await Promise.race([Promise.resolve(run), expired]);
  } catch (error) {
    failure = error;
  } finally {
    clearTimeout(timer);
    stopWatch();
    await new Promise((resolve) => server.close(resolve));
  }
  if (runtime === 'container') {
    const inspected = spawnSync('docker', ['image', 'inspect', '--format', '{{.Id}}', manifest.image], { encoding: 'utf8' });
    if (inspected.status === 0) manifest.imageDigest = inspected.stdout.trim();
  }
  if (controller.signal.aborted) manifest.status = 'budget_expired';
  else if (failure) {
    manifest.status = 'aborted';
    manifest.error = redactText(String(failure.message ?? failure)).replaceAll(token, '[redacted]');
  } else manifest.status = 'closed';
  manifest.operatorClock = now;
  manifest.closedAt = new Date().toISOString();
  manifest.closedAtOrigin = 'Hostuhr beim Abschluss des Prozesses';
  writeJson(path.join(archiveDir, 'manifest.json'), manifest);
  await finishHidden(archiveDir, hiddenSetPath);
  writeCloseFiles(archive, id, manifest.closedAt);
  updateIndex(archive, {
    id,
    task,
    status: manifest.status,
    path: id,
    recording: manifest.recording,
    weighted: false,
    executor,
  });
  scrubTree(archiveDir, [token]);
  scrubTree(workDir, [token]);
  scrubTree(storeDir, [token]);
  const names = fs.readdirSync(workDir);
  return {
    status: manifest.status,
    id,
    error: manifest.error ?? null,
    workFiles: names,
    chain: chainOf(archiveDir),
    token,
    port,
  };
}

function runFakeInContainer({ url, token, workDir, storeDir, signal }) {
  const entry = path.join(os.tmpdir(), `ngn-fake-entry-${crypto.randomBytes(3).toString('hex')}.mjs`);
  fs.writeFileSync(entry, "import { runFakeAgent } from '/opt/fake-agent.mjs';\nawait runFakeAgent({ url: process.env.MCP_URL, token: process.env.MCP_TOKEN, workDir: '/work' });\n");
  const args = [
    'run', '--rm',
    '--network', 'bridge',
    '--cap-drop', 'ALL',
    '--user', 'node',
    '-e', 'MCP_URL',
    '-e', 'MCP_TOKEN',
    '-v', `${workDir.replaceAll('\\', '/')}:/work`,
    '-v', `${storeDir.replaceAll('\\', '/')}:/sdk-store`,
    '-v', `${path.join(repoRoot, 'harness', 'fake-agent.mjs').replaceAll('\\', '/')}:/opt/fake-agent.mjs:ro`,
    '-v', `${entry.replaceAll('\\', '/')}:/opt/entry.mjs:ro`,
    '-w', '/work',
    'node:22-bookworm',
    'node', '/opt/entry.mjs',
  ];
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, {
      env: { ...process.env, MCP_URL: url, MCP_TOKEN: token },
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const onAbort = () => child.kill();
    signal?.addEventListener('abort', onAbort);
    child.on('close', (code) => {
      signal?.removeEventListener('abort', onAbort);
      if (signal?.aborted) reject(new Error('budget'));
      else if (code !== 0) reject(new Error(stderr.slice(0, 500) || 'container'));
      else resolve();
    });
  });
}
