import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scoreTrial } from '../harness/operator.mjs';
import { prepareMarkedRun } from '../harness/prepare-marked-run.mjs';

const root = path.resolve(import.meta.dirname, '..');

assert.equal(scoreTrial({
  status: 'complete',
  gesture: 'shake',
  messages: [{ data: { presentValue: 0 } }],
  output: [{ action: 'shake' }, { action: 'shake' }],
}).verdict, 'duplikat');
assert.equal(scoreTrial({
  status: 'empty',
  gesture: 'rest',
  messages: [],
  output: [],
}).verdict, 'leer');
assert.equal(scoreTrial({
  status: 'complete',
  gesture: 'flip90',
  messages: [{ data: { presentValue: 131 } }],
  output: [{ action: 'shake' }],
}).verdict, 'fehlalarm');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-eval-work-'));
const archive = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-eval-archive-'));
const prepared = await prepareMarkedRun({
  root: work,
  archive,
  id: 'cube-auswertung-test',
  now: '2026-12-08T00:20:00.000Z',
});

assert.equal(fs.existsSync(prepared.live), false);
assert.equal(prepared.trace.requestId, 'flip-falsch');
assert.equal(prepared.trace.rawMessages[0].presentValue, 131);
assert.equal(prepared.trace.rawMessages[0].deviceEventId, 1);
assert.equal(prepared.trace.version, prepared.firstVersion);
assert.notEqual(prepared.trace.version, prepared.secondVersion);
assert.deepEqual(prepared.trace.output, [{ action: 'shake' }]);
assert.equal(prepared.trace.verdict, 'fehlalarm');
assert.equal(prepared.trace.replays[0].version, prepared.secondVersion);
assert.equal(prepared.trace.replays[0].line, 'Keine Geste.');
assert.equal(prepared.trace.replays[0].verdict, 'treffer');

assert.equal(prepared.emptyTrace.requestId, 'rest-leer');
assert.equal(prepared.emptyTrace.windowStatus, 'empty');
assert.equal(prepared.emptyTrace.rawMessages.length, 0);
assert.equal(prepared.emptyTrace.version, null);
assert.equal(prepared.emptyTrace.verdict, 'leer');
assert.equal(prepared.emptyTrace.line, 'Keine Geste.');

assert.equal(prepared.verify.status, 'stimmig');
assert.equal(prepared.verify.cases.every((item) => item.status === 'stimmig'), true);
assert.match(prepared.verify.openStep, /Native Hardwareprüfung/);
assert.ok(prepared.diff.changes.some((change) => change.text.includes('presentValue')));
assert.ok(prepared.diff.executed.some((item) => item.version === prepared.firstVersion && item.kind === 'live'));
assert.ok(prepared.diff.executed.some((item) => item.version === prepared.secondVersion && item.kind === 'replay'));

const marked = prepared.runs.runs.find((run) => run.id === 'cube-auswertung-test');
assert.equal(marked.failedCases, 1);
assert.equal(marked.recording, 'testaufnahme');
assert.equal(marked.status, 'closed');

const runDir = path.join(archive, 'cube-auswertung-test');
const chronik = fs.readFileSync(path.join(runDir, 'chronik.md'), 'utf8');
assert.match(chronik, /presentValue 131/);
assert.match(chronik, /fehlalarm/);
assert.match(chronik, /Keine Rohmeldung/);
assert.match(chronik, new RegExp(prepared.trace.rawMessages[0].logEventId));
assert.match(chronik, /testaufnahme/);
const events = fs.readFileSync(path.join(runDir, 'events.jsonl'), 'utf8');
assert.equal(events.includes('Bearer'), false);
assert.equal(events.includes(prepared.trace.rawMessages[0].logEventId), true);
assert.equal(fs.existsSync(path.join(runDir, '.cursor', 'mcp.json')), false);
assert.equal(fs.existsSync(path.join(runDir, 'results.json')), true);
assert.equal(fs.existsSync(path.join(runDir, 'abgabe.md')), true);

const open = spawnSync(process.execPath, [
  path.join(root, 'harness', 'lab.mjs'),
  'new', '--task', 'cube-shake', '--root', work, '--archive', archive,
  '--id', 'cube-open-ohne-ergebnis', '--now', '2026-12-08T00:21:00.000Z',
], { cwd: root, encoding: 'utf8' });
assert.equal(open.status, 0, open.stderr);
const openVerify = spawnSync(process.execPath, [
  path.join(root, 'harness', 'lab.mjs'),
  'verify', '--run', 'cube-open-ohne-ergebnis', '--archive', archive, '--json',
], { cwd: root, encoding: 'utf8' });
assert.equal(openVerify.status, 0, openVerify.stderr);
assert.equal(JSON.parse(openVerify.stdout).step, 'results.json fehlt');

const tamperArchive = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-eval-tamper-'));
fs.cpSync(runDir, path.join(tamperArchive, 'cube-auswertung-test'), { recursive: true });
const resultsPath = path.join(tamperArchive, 'cube-auswertung-test', 'results.json');
const results = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
const flipped = results.cases.find((item) => item.caseId.endsWith('#live') && item.verdict === 'fehlalarm');
flipped.verdict = 'treffer';
fs.writeFileSync(resultsPath, `${JSON.stringify(results, null, 2)}\n`);
const tamper = spawnSync(process.execPath, [
  path.join(root, 'harness', 'lab.mjs'),
  'verify', '--run', 'cube-auswertung-test', '--archive', tamperArchive, '--json',
], { cwd: root, encoding: 'utf8' });
assert.equal(tamper.status, 0, tamper.stderr);
const tamperResult = JSON.parse(tamper.stdout);
assert.equal(tamperResult.status, 'abweichung');
assert.equal(tamperResult.cases.some((item) => item.problems.some((problem) => problem.startsWith('Urteil weicht ab'))), true);
