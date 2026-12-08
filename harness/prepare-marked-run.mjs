import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createLabMcpServer } from './mcp.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function lab(args) {
  const result = spawnSync(process.execPath, [path.join(repoRoot, 'harness', 'lab.mjs'), ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || 'lab fehlgeschlagen');
  }
  return result;
}

function resetMarked(archive, id) {
  const dir = path.join(archive, id);
  if (!fs.existsSync(dir)) return;
  const manifestPath = path.join(dir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error(`Lauf ${id} hat kein Manifest`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.recording !== 'testaufnahme') throw new Error(`Lauf ${id} ist keine Testaufnahme`);
  fs.rmSync(dir, { recursive: true, force: true });
}

function rawLine(message) {
  return `[2026-12-08 01:30:00] info: z2m:mqtt: MQTT publish: topic 'ngn/lab/zigbee/raw', payload '${JSON.stringify(message)}'`;
}

export async function prepareMarkedRun({ root, archive, id, now = '2026-12-08T00:20:00.000Z' }) {
  if (id === 'cube-2026-12-07-1') throw new Error('Probelauf bleibt unverändert');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(archive, { recursive: true });
  resetMarked(archive, id);
  const created = lab([
    'new', '--task', 'cube-shake', '--root', root, '--archive', archive,
    '--id', id, '--now', now, '--mark', 'testaufnahme',
  ]);
  const live = created.stdout.match(/ORDNER (.*)/)[1].trim();
  const logFile = path.join(live, 'capture.log');
  fs.writeFileSync(logFile, '');
  const token = 'marked-token';
  const server = createLabMcpServer({
    runDir: live,
    token,
    logFile,
    archiveDir: path.join(archive, id),
    runId: id,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/mcp`;

  async function post(body, headers = {}) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        ...headers,
      },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    return { headers: response.headers, body: text ? JSON.parse(text) : null };
  }

  const init = await post({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'testaufnahme', version: '0' } },
  });
  const session = init.headers.get('mcp-session-id');

  async function call(name, arguments_) {
    const response = await post({
      jsonrpc: '2.0',
      id: name,
      method: 'tools/call',
      params: { name, arguments: arguments_ },
    }, { 'mcp-session-id': session });
    if (response.body.result?.isError) throw new Error(JSON.stringify(response.body));
    return JSON.parse(response.body.result.content[0].text);
  }

  const always = [
    'export function convert(message) {',
    '  if (message?.cluster !== "genMultistateInput") return;',
    '  return { action: "shake" };',
    '}',
    '',
  ].join('\n');
  const onlyZero = [
    'export function convert(message) {',
    '  if (message?.cluster !== "genMultistateInput") return;',
    '  if (message.data?.presentValue !== 0) return;',
    '  return { action: "shake" };',
    '}',
    '',
  ].join('\n');

  fs.writeFileSync(path.join(live, 'candidate.mjs'), always);
  const first = await call('activate_candidate', {});
  const requested = await call('request_gesture', {
    gesture: 'flip90',
    instruction: 'einmal 90 Grad kippen',
    requestId: 'flip-falsch',
  });
  const openedAt = JSON.parse(fs.readFileSync(path.join(live, 'trials', `${requested.trialId}.json`), 'utf8')).openedAt;
  const receivedAt = new Date(Date.parse(openedAt) + 60_000).toISOString();
  fs.appendFileSync(logFile, `${rawLine({
    eventId: 1,
    receivedAt,
    device: '0x00158d00057b0012',
    endpoint: 2,
    cluster: 'genMultistateInput',
    type: 'attributeReport',
    data: { presentValue: 131 },
  })}\n`);
  await call('read_trial', { trialId: requested.trialId });
  fs.writeFileSync(path.join(live, 'candidate.mjs'), onlyZero);
  const second = await call('activate_candidate', {});
  await call('replay_trial', { trialId: requested.trialId });
  await call('request_gesture', {
    gesture: 'rest',
    instruction: 'Würfel liegen lassen',
    requestId: 'rest-leer',
  });
  await call('submit_candidate', {
    description: 'Testaufnahme mit zwei Versionen. Die erste meldet jede Multistate-Meldung als shake.',
    limitations: 'Keine physische Bewegung. Das zweite Fenster enthält keine Rohmeldung.',
  });
  await new Promise((resolve) => server.close(resolve));

  lab([
    'observe', '--run', id, '--archive', archive, '--trial', 'rest-leer',
    '--now', now, '--note', 'Fenster ohne Rohmeldung',
  ]);
  lab(['evaluate', '--run', id, '--archive', archive, '--now', now]);
  lab(['close', '--run', id, '--archive', archive, '--now', now]);
  fs.rmSync(live, { recursive: true, force: true });

  const trace = JSON.parse(lab([
    'trace', '--run', id, '--archive', archive, '--trial', 'flip-falsch', '--json',
  ]).stdout);
  const emptyTrace = JSON.parse(lab([
    'trace', '--run', id, '--archive', archive, '--trial', 'rest-leer', '--json',
  ]).stdout);
  const diff = JSON.parse(lab([
    'diff', '--run', id, '--archive', archive,
    '--from', first.version, '--to', second.version, '--json',
  ]).stdout);
  const verify = JSON.parse(lab(['verify', '--run', id, '--archive', archive, '--json']).stdout);
  const runs = JSON.parse(lab(['runs', '--archive', archive, '--json']).stdout);
  return {
    id,
    archive,
    live,
    firstVersion: first.version,
    secondVersion: second.version,
    trace,
    emptyTrace,
    diff,
    verify,
    runs,
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const archive = path.join(repoRoot, 'seminardoku', 'versuche');
  const pilotPath = path.join(archive, 'cube-2026-12-07-1', 'manifest.json');
  const before = fs.existsSync(pilotPath) ? fs.readFileSync(pilotPath) : null;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-marked-'));
  const result = await prepareMarkedRun({ root, archive, id: 'cube-auswertung-test' });
  const after = fs.existsSync(pilotPath) ? fs.readFileSync(pilotPath) : null;
  if (before && !before.equals(after)) throw new Error('Probelauf cube-2026-12-07-1 wurde verändert');
  process.stdout.write(`${JSON.stringify({
    id: result.id,
    firstVersion: result.firstVersion,
    secondVersion: result.secondVersion,
    trace: result.trace,
    emptyTrace: result.emptyTrace,
    verify: result.verify.status,
    failedCases: result.runs.runs.find((run) => run.id === result.id)?.failedCases ?? null,
  }, null, 2)}\n`);
}
