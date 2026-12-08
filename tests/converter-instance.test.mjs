import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { finishHidden } from '../harness/agent-run.mjs';
import { appendEvent } from '../harness/journal.mjs';
import { createLabMcpServer } from '../harness/mcp.mjs';
import { writeCloseFiles } from '../harness/operator.mjs';
import { scoreHiddenSet } from '../harness/hidden-set.mjs';

const repo = path.resolve(import.meta.dirname, '..');
const revisionPath = path.join(repo, 'seminardoku', 'versuche', 'cube-sdk-normal-4', 'revisions', '62e149790d38.mjs');
const chronikPath = path.join(repo, 'seminardoku', 'versuche', 'cube-sdk-normal-4', 'chronik.md');
const revisionBefore = fs.readFileSync(revisionPath);
const chronikBefore = fs.readFileSync(chronikPath);
const revisionHash = crypto.createHash('sha256').update(revisionBefore).digest('hex').slice(0, 12);
assert.equal(revisionHash, '62e149790d38');

function rawMessage(eventId, code, deviceTime) {
  return {
    eventId,
    deviceTime,
    timeKind: 'simuliert',
    receivedAt: deviceTime,
    device: 'demo-device',
    endpoint: 1,
    cluster: 'demoInput',
    type: 'attributeReport',
    data: { code },
  };
}

function actions(output) {
  return (output ?? []).map((item) => item?.action).filter(Boolean);
}

async function openMcp(dir) {
  const server = createLabMcpServer({
    runDir: dir,
    workDir: dir,
    token: 'probe-token',
    runId: path.basename(dir),
    exposeConfig: false,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/mcp`;
  const init = await fetch(url, {
    method: 'POST',
    headers: { authorization: 'Bearer probe-token', 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
  });
  const session = init.headers.get('mcp-session-id');
  async function call(name, arguments_) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        authorization: 'Bearer probe-token',
        'content-type': 'application/json',
        'mcp-session-id': session,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: name,
        method: 'tools/call',
        params: { name, arguments: arguments_ },
      }),
    });
    const body = await response.json();
    assert.equal(body.result.isError, false, JSON.stringify(body));
    return JSON.parse(body.result.content[0].text);
  }
  return {
    call,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function writeTrial(dir, trial) {
  fs.mkdirSync(path.join(dir, 'trials'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'trials', `${trial.trialId}.json`), `${JSON.stringify(trial, null, 2)}\n`);
}

const probeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-instanz-'));
const probeSource = [
  'let calls = 0;',
  'export function convert(message) {',
  '  calls += 1;',
  "  if (message?.data?.code !== 'k-alpha') return undefined;",
  '  return { action: "alpha", calls, eventId: message.eventId };',
  '}',
  '',
].join('\n');
fs.writeFileSync(path.join(probeDir, 'candidate.mjs'), probeSource);
fs.writeFileSync(path.join(probeDir, 'TASK.md'), 'probe\n');
fs.writeFileSync(path.join(probeDir, 'API.md'), 'convert(message)\n');
const probe = await openMcp(probeDir);
const activated = await probe.call('activate_candidate', {});
assert.equal(activated.status, 'ready');
writeTrial(probeDir, {
  trialId: 't-a',
  status: 'complete',
  gesture: 'alpha',
  requestId: 'a',
  openedAt: '2026-12-08T03:00:00.000Z',
  messages: [rawMessage(11, 'k-alpha', '2026-12-08T00:11:00.000Z')],
});
writeTrial(probeDir, {
  trialId: 't-b',
  status: 'complete',
  gesture: 'alpha',
  requestId: 'b',
  openedAt: '2026-12-08T03:00:01.000Z',
  messages: [rawMessage(12, 'k-alpha', '2026-12-08T00:12:00.000Z')],
});
writeTrial(probeDir, {
  trialId: 't-leer',
  status: 'empty',
  gesture: 'beta',
  requestId: 'leer',
  openedAt: '2026-12-08T03:00:02.000Z',
  messages: [],
});

const firstLive = await probe.call('read_trial', { trialId: 't-a' });
const replayed = await probe.call('replay_trial', { trialId: 't-a' });
const secondWindow = await probe.call('read_trial', { trialId: 't-b' });
const reread = await probe.call('read_trial', { trialId: 't-a' });
const emptyRead = await probe.call('read_trial', { trialId: 't-leer' });
assert.equal(firstLive.output[0].calls, 1);
assert.equal(replayed.initialState.state, 'import');
assert.equal(replayed.initialState.convertCalls, 0);
assert.equal(replayed.output[0].calls, 1);
assert.equal(secondWindow.output[0].calls, 2);
assert.equal(reread.output[0].calls, 1);
assert.deepEqual(emptyRead.output, []);
const liveEvents = fs.readFileSync(path.join(probeDir, 'events.jsonl'), 'utf8')
  .trim().split(/\n/).map((line) => JSON.parse(line));
const liveIds = liveEvents.filter((event) => event.kind === 'converter_output').map((event) => event.result.instanceId);
assert.equal(liveIds.length, 2);
assert.equal(liveIds[0], liveIds[1]);
assert.notEqual(liveIds[0], replayed.instanceId);
await probe.close();

const set = JSON.parse(fs.readFileSync(path.join(repo, 'seminardoku', 'methodik', 'zustand-pruefsatz-2026-12-08.json'), 'utf8'));
assert.equal(set.version, 'zustand-pruefsatz-2026-12-08');
const revisionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-revision-'));
fs.mkdirSync(path.join(revisionDir, 'revisions'), { recursive: true });
fs.writeFileSync(path.join(revisionDir, 'revisions', '62e149790d38.mjs'), revisionBefore);
fs.writeFileSync(path.join(revisionDir, 'candidate.mjs'), revisionBefore);
fs.writeFileSync(path.join(revisionDir, 'TASK.md'), 'revision\n');
fs.writeFileSync(path.join(revisionDir, 'API.md'), 'convert(message)\n');
fs.writeFileSync(path.join(revisionDir, 'run-state.json'), `${JSON.stringify({
  activeVersion: '62e149790d38',
  submitted: true,
}, null, 2)}\n`);
fs.writeFileSync(path.join(revisionDir, 'manifest.json'), `${JSON.stringify({
  schemaVersion: 1,
  id: path.basename(revisionDir),
  status: 'closed',
  createdAt: '2026-12-08T03:00:00.000Z',
  createdAtOrigin: 'Betreiberuhr des Startaufrufs',
  closedAt: '2026-12-08T03:05:00.000Z',
  closedAtOrigin: 'Hostuhr beim Abschluss des Prozesses',
  recording: 'testaufnahme',
  candidatePath: path.join(revisionDir, 'nicht-vorhanden', 'candidate.mjs'),
}, null, 2)}\n`);

const byId = Object.fromEntries(set.cases.map((item) => [item.id, item]));
const revision = await openMcp(revisionDir);
writeTrial(revisionDir, {
  trialId: 't-11',
  status: 'complete',
  gesture: 'alpha',
  requestId: byId['fenster-11'].id,
  openedAt: '2026-12-08T03:01:00.000Z',
  messages: [rawMessage(byId['fenster-11'].eventId, byId['fenster-11'].code, byId['fenster-11'].deviceTime)],
});
writeTrial(revisionDir, {
  trialId: 't-12',
  status: 'complete',
  gesture: 'alpha',
  requestId: byId['fenster-12'].id,
  openedAt: '2026-12-08T03:01:01.000Z',
  messages: [rawMessage(byId['fenster-12'].eventId, byId['fenster-12'].code, byId['fenster-12'].deviceTime)],
});
writeTrial(revisionDir, {
  trialId: 't-leer',
  status: 'empty',
  gesture: 'beta',
  requestId: byId['fenster-leer'].id,
  openedAt: '2026-12-08T03:01:02.000Z',
  messages: [],
});

const live11 = await revision.call('read_trial', { trialId: 't-11' });
const liveReplay = await revision.call('replay_trial', { trialId: 't-11' });
const live12 = await revision.call('read_trial', { trialId: 't-12' });
const liveEmpty = await revision.call('read_trial', { trialId: 't-leer' });
const live11Again = await revision.call('read_trial', { trialId: 't-11' });
await revision.close();

const observed = {
  'fenster-11': actions(live11.output),
  'fenster-12': actions(live12.output),
  'fenster-leer': actions(liveEmpty.output),
  'fenster-11-zweitlesung': actions(live11Again.output),
  'fenster-11-replay': actions(liveReplay.output),
};
assert.deepEqual(observed['fenster-11'], ['alpha']);
assert.deepEqual(observed['fenster-12'], []);
assert.deepEqual(observed['fenster-leer'], []);
assert.deepEqual(observed['fenster-11-zweitlesung'], ['alpha']);
assert.notDeepEqual(observed['fenster-11'], observed['fenster-12']);
assert.deepEqual(observed['fenster-11-zweitlesung'], observed['fenster-11']);
assert.deepEqual(observed['fenster-11-replay'], ['alpha']);
assert.equal(liveReplay.initialState.state, 'import');
assert.equal(liveReplay.initialState.convertCalls, 0);

const fresh = spawnSync(process.execPath, [
  path.join(repo, 'runner', 'worker.mjs'),
  path.join(revisionDir, 'revisions', '62e149790d38.mjs'),
], {
  input: JSON.stringify(rawMessage(12, 'k-alpha', '2026-12-08T00:12:00.000Z')),
  encoding: 'utf8',
});
assert.equal(fresh.status, 0, fresh.stderr);
assert.deepEqual(actions(JSON.parse(fresh.stdout)), ['alpha']);

const hiddenFile = path.join(revisionDir, 'hidden.json');
fs.writeFileSync(hiddenFile, `${JSON.stringify({
  version: set.version,
  cases: set.hiddenSharedInstance.map((item) => ({
    id: item.id,
    message: rawMessage(item.eventId, item.code, item.deviceTime),
    expected: item.expected,
  })),
}, null, 2)}\n`);
const hidden = await finishHidden(revisionDir, hiddenFile);
assert.equal(hidden.cases[0].verdict, 'treffer');
assert.equal(hidden.cases[1].verdict, 'abweichung');
assert.equal(hidden.version, set.version);
assert.equal(hidden.eventId.startsWith('e-'), true);
assert.match(hidden.evaluatedAt, /^\d{4}-\d{2}-\d{2}T/);

appendEvent(revisionDir, {
  at: '2026-12-08T03:01:00.100Z',
  runId: path.basename(revisionDir),
  actor: 'harness',
  kind: 'raw_message',
  trialId: 't-11',
  result: rawMessage(11, 'k-alpha', '2026-12-08T00:11:00.000Z'),
});
appendEvent(revisionDir, {
  at: '2026-12-08T03:01:01.100Z',
  runId: path.basename(revisionDir),
  actor: 'harness',
  kind: 'raw_message',
  trialId: 't-12',
  result: rawMessage(12, 'k-alpha', '2026-12-08T00:12:00.000Z'),
});
const chronik = writeCloseFiles(path.dirname(revisionDir), path.basename(revisionDir), '2026-12-08T03:05:00.000Z');
assert.match(chronik, /Herkunft angelegt: Betreiberuhr des Startaufrufs/);
assert.match(chronik, /Herkunft geschlossen: Hostuhr beim Abschluss des Prozesses/);
assert.match(chronik, /Erste Live-Ausgabe: Ereignis e-/);
assert.match(chronik, /Revision 62e149790d38/);
assert.match(chronik, /Spätere Live-Ausgabe: Ereignis e-/);
assert.match(chronik, /Replay: Ereignis e-/);
assert.match(chronik, /Ausgangszustand import convertCalls 0/);
assert.match(chronik, /Gerätezeit \(simuliert\): 2026-12-08T00:11:00.000Z/);
assert.match(chronik, /Zustellzeit: /);
assert.match(chronik, /Eingereichte Revision: 62e149790d38/);
assert.match(chronik, new RegExp(`Verdeckter Prüfsatz: ${set.version}`));
assert.match(chronik, new RegExp(`Bewertung: ${hidden.eventId} um ${hidden.evaluatedAt}`));
assert.match(chronik, /h-11: treffer/);
assert.match(chronik, /h-12: abweichung/);

const belegDir = path.join(repo, 'seminardoku', 'harness-bau', 'belege', '2026-12-08_05');
fs.mkdirSync(belegDir, { recursive: true });
fs.writeFileSync(path.join(belegDir, 's08-05-runner.json'), `${JSON.stringify({
  revision: '62e149790d38',
  sourceRun: 'cube-sdk-normal-4',
  runner: 'isoliert',
  liveCounter: {
    first: firstLive.output[0].calls,
    replay: replayed.output[0].calls,
    second: secondWindow.output[0].calls,
    reread: reread.output[0].calls,
    replayInitial: replayed.initialState,
  },
  observed,
  replayInitial: liveReplay.initialState,
  freshProcessEvent12: ['alpha'],
  hidden: hidden.cases.map((item) => ({ id: item.id, verdict: item.verdict })),
  verdicts: {
    'fenster-11': 'besteht',
    'fenster-12': 'scheitert',
    'fenster-leer': 'nicht aufgerufen',
    'fenster-11-zweitlesung': 'nicht erneut ausgeführt',
    'fenster-11-replay': 'besteht',
  },
}, null, 2)}\n`);

assert.equal(fs.readFileSync(revisionPath).equals(revisionBefore), true);
assert.equal(fs.readFileSync(chronikPath).equals(chronikBefore), true);
