import { spawnSync } from 'node:child_process';
import { openVisibleConsole, shouldOpenVisibleConsole } from './visible-console.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendEvent, syncRun } from './journal.mjs';
import { createLabMcpServer } from './mcp.mjs';
import {
  diffRun,
  evaluateRun,
  listRuns,
  observeEmpty,
  traceRun,
  verifyRun,
  writeCloseFiles,
} from './operator.mjs';
import { newestLogFile } from './raw-log.mjs';
import { runAgentSession } from './agent-run.mjs';
import { sdkImage, sdkVersion, writeOpenSdkRun } from './sdk-agent.mjs';
import { runSdkContainer, sdkPreamble } from './sdk-run.mjs';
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
  const previous = index.runs.find((run) => run.id === entry.id) ?? {};
  const runs = index.runs.filter((run) => run.id !== entry.id);
  runs.push({ ...previous, ...entry });
  fs.writeFileSync(indexPath, `${JSON.stringify({ schemaVersion: 1, runs }, null, 2)}\n`);
}

function wantsJson(args) {
  return args.includes('--json');
}

function printResult(args, value, text) {
  if (wantsJson(args)) process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  else process.stdout.write(text);
}

function createRun(args) {
  const id = flag(args, '--id');
  const task = flag(args, '--task');
  const root = flag(args, '--root');
  const archive = flag(args, '--archive');
  const suppliedNow = flag(args, '--now');
  const now = suppliedNow ?? new Date().toISOString();
  const mark = flag(args, '--mark');
  if (!id || !task || !root || !archive) {
    process.stderr.write('FEHLT id, task, root oder archive\n');
    process.exit(1);
  }
  const dir = path.join(root, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(templatePath, path.join(dir, 'candidate.mjs'));
  const taskText = `# ${task}\n\nImplementiere convert(message). Gib pro Schüttelbewegung genau einmal die Aktion shake aus. Bei einer 90°-Kippbewegung und bei Ruhe soll diese Aktion ausbleiben.\n`;
  fs.writeFileSync(path.join(dir, 'TASK.md'), taskText);
  fs.writeFileSync(path.join(dir, 'API.md'), `# Schnittstelle\n\nconvert(message) erhält endpoint, cluster, type und data.\nDie Rückgabe ist { action } oder kein Wert.\n`);
  const manifest = {
    schemaVersion: 1,
    id,
    task,
    status: 'open',
    createdAt: now,
    createdAtOrigin: suppliedNow ? 'Betreiberuhr --now' : 'Hostuhr beim Anlegen',
    candidatePath: path.join(dir, 'candidate.mjs'),
  };
  if (mark) {
    manifest.recording = mark;
    manifest.weighted = false;
    manifest.hardware = 'nicht ausgeführt';
  }
  fs.mkdirSync(path.join(archive, id), { recursive: true });
  const record = { manifestPath: path.join(archive, id, 'manifest.json') };
  writeManifest(record, manifest);
  const auftrag = [
    `# Auftrag ${id}`,
    '',
    `Start: ${now}`,
    '',
    mark ? `Kennzeichnung: ${mark}.` : 'Kennzeichnung: keine.',
    '',
    taskText,
    '',
    'Vorlage: templates/cube/candidate.mjs',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(archive, id, 'auftrag.md'), auftrag);
  appendEvent(dir, {
    at: now,
    runId: id,
    actor: 'harness',
    kind: 'run_started',
    result: { task, recording: mark ?? null },
  });
  syncRun(dir, path.join(archive, id));
  const entry = { id, task, status: 'open', path: id };
  if (mark) {
    entry.recording = mark;
    entry.weighted = false;
  }
  updateIndex(archive, entry);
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
  const suppliedNow = flag(args, '--now');
  const now = suppliedNow ?? new Date().toISOString();
  const found = id && archive ? readManifest(archive, id) : null;
  if (!found) {
    process.stderr.write(`UNBEKANNT ${id ?? ''}\n`);
    process.exit(1);
  }
  found.manifest.status = 'closed';
  found.manifest.closedAt = now;
  found.manifest.closedAtOrigin = suppliedNow ? 'Betreiberuhr --now' : 'Hostuhr beim Abschluss';
  writeManifest(found, found.manifest);
  updateIndex(archive, {
    id,
    task: found.manifest.task,
    status: 'closed',
    path: id,
  });
  writeCloseFiles(archive, id, now);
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
  const server = createLabMcpServer({
    runDir,
    token,
    logFile: newest?.file,
    archiveDir: path.join(archive, id),
    runId: id,
  });
  server.listen(port, '127.0.0.1', () => {
    const address = server.address();
    const tokenFile = path.join(repoRoot, '.cursor', 'mcp.json');
    fs.mkdirSync(path.dirname(tokenFile), { recursive: true });
    fs.copyFileSync(path.join(runDir, '.cursor', 'mcp.json'), tokenFile);
    process.stdout.write(`MCP http://127.0.0.1:${address.port}/mcp\n`);
  });
}

function requireRun(args) {
  const id = flag(args, '--run');
  const archive = flag(args, '--archive');
  if (!id || !archive) {
    process.stderr.write('FEHLT run oder archive\n');
    process.exit(1);
  }
  return { id, archive: path.resolve(archive) };
}

function unknown(id) {
  process.stderr.write(`UNBEKANNT ${id}\n`);
  process.exit(1);
}

async function runs(args) {
  const archive = flag(args, '--archive');
  if (!archive) {
    process.stderr.write('FEHLT archive\n');
    process.exit(1);
  }
  const value = listRuns(path.resolve(archive));
  const text = value.runs.length
    ? `${value.runs.map((run) => `${run.id} ${run.status} fehlgeschlagen ${run.failedCases ?? 'offen'}`).join('\n')}\n`
    : 'KEINE LAEUFE\n';
  printResult(args, value, text);
}

async function trace(args) {
  const { id, archive } = requireRun(args);
  const value = traceRun({ archive, id, trial: flag(args, '--trial') });
  if (value.status === 'unbekannt') unknown(id);
  const text = value.trialId
    ? `LAUF ${id}\nFALL ${value.requestId ?? value.trialId}\nROH ${value.rawMessages.map((item) => item.presentValue).join(',') || 'keine'}\nREVISION ${value.version ?? 'keine'}\nAUSGABE ${value.line}\nURTEIL ${value.verdict ?? 'offen'}\n`
    : `LAUF ${id}\nFENSTER ${value.trials.length}\n`;
  printResult(args, value, text);
}

async function diff(args) {
  const { id, archive } = requireRun(args);
  const value = diffRun({ archive, id, from: flag(args, '--from'), to: flag(args, '--to') });
  if (value.status === 'unbekannt') unknown(id);
  const text = value.status === 'offen'
    ? `OFFEN ${value.step}\n`
    : `DIFF ${value.from} ${value.to}\nZEILEN ${value.changes.length}\nFAELLE ${value.executed.length}\n`;
  printResult(args, value, text);
}

async function verify(args) {
  const { id, archive } = requireRun(args);
  const value = await verifyRun({ archive, id });
  if (value.status === 'unbekannt') unknown(id);
  const text = value.status === 'offen'
    ? `OFFEN ${value.step}\n`
    : `VERIFY ${value.status}\n`;
  printResult(args, value, text);
}

async function evaluate(args) {
  const { id, archive } = requireRun(args);
  const value = await evaluateRun({ archive, id, at: flag(args, '--now') });
  if (value.status === 'unbekannt') unknown(id);
  const text = value.status === 'offen'
    ? `OFFEN ${value.step}\n`
    : `BEWERTET ${id} fehlalarm ${value.counts.fehlalarm} leer ${value.counts.leer}\n`;
  printResult(args, value, text);
}

async function observe(args) {
  const { id, archive } = requireRun(args);
  const trial = flag(args, '--trial');
  if (!trial) {
    process.stderr.write('FEHLT trial\n');
    process.exit(1);
  }
  const value = observeEmpty(archive, id, {
    trial,
    at: flag(args, '--now'),
    note: flag(args, '--note'),
  });
  if (value.status === 'unbekannt') unknown(id);
  const text = value.status === 'empty'
    ? `LEER ${value.trialId}\n`
    : `OFFEN ${value.step}\n`;
  printResult(args, value, text);
}

async function agent(args) {
  const id = flag(args, '--id');
  const task = flag(args, '--task');
  const root = flag(args, '--root');
  const archive = flag(args, '--archive');
  const model = flag(args, '--model') ?? 'composer-2.5';
  const budget = flag(args, '--budget');
  const source = flag(args, '--source') ?? 'scenario';
  const scenario = flag(args, '--scenario');
  const executor = flag(args, '--executor') ?? 'fake';
  const runtime = flag(args, '--runtime') ?? 'container';
  if (!id || !task || !root || !archive || !budget || (source === 'scenario' && !scenario)) {
    process.stderr.write('FEHLT id, task, root, archive, budget oder scenario\n');
    process.exit(1);
  }
  if (shouldOpenVisibleConsole(process.env, process.platform, source)) {
    openVisibleConsole({
      cwd: process.cwd(),
      execPath: process.execPath,
      argv: process.argv.slice(1),
    });
    process.stdout.write('KONSOLE geoeffnet\n');
    return;
  }
  let executorFn;
  if (executor === 'sdk') {
    const open = writeOpenSdkRun({
      archive,
      id,
      task,
      model,
      now: flag(args, '--now'),
    });
    if (open.status !== 'bereit') {
      process.stdout.write(`OFFEN ${open.step}\n`);
      return;
    }
    executorFn = (ctx) => runSdkContainer({ ...ctx, model });
  }
  const value = await runAgentSession({
    id,
    task,
    root,
    archive,
    model,
    budget,
    source,
    scenario,
    executor,
    runtime: executor === 'sdk' ? 'container' : runtime,
    image: executor === 'sdk' ? sdkImage : null,
    sdkVersion: executor === 'sdk' ? sdkVersion : null,
    promptPrefix: executor === 'sdk' ? sdkPreamble : '',
    externalMcp: executor === 'sdk',
    now: flag(args, '--now'),
    executorFn,
  });
  const safe = {
    status: value.status,
    id: value.id,
    error: value.error,
    chain: value.chain,
    step: value.step ?? null,
  };
  const text = value.status === 'offen'
    ? `OFFEN ${value.step}\n`
    : `AGENT ${id} ${value.status}\n`;
  printResult(args, safe, text);
}

const [command, ...args] = process.argv.slice(2);
if (command === 'new') createRun(args);
else if (command === 'replay') replay(args);
else if (command === 'close') closeRun(args);
else if (command === 'mcp') serve(args);
else if (command === 'runs') await runs(args);
else if (command === 'trace') await trace(args);
else if (command === 'diff') await diff(args);
else if (command === 'verify') await verify(args);
else if (command === 'evaluate') await evaluate(args);
else if (command === 'observe') await observe(args);
else if (command === 'agent') await agent(args);
else {
  process.stderr.write('BEFEHL new, replay, close, mcp, runs, trace, diff, verify, evaluate, observe oder agent\n');
  process.exit(1);
}
