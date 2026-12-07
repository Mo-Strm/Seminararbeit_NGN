import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-runs-'));
const archive = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-archive-'));

function lab(args) {
  return spawnSync(process.execPath, [path.join(root, 'harness', 'lab.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

const created = lab([
  'new', '--task', 'cube-shake', '--root', work, '--archive', archive,
  '--id', 'cube-test-1', '--now', '2026-12-07T17:11:00.000Z',
]);
assert.equal(created.status, 0, created.stderr);
assert.match(created.stdout, /LAUF cube-test-1/);
assert.match(created.stdout, /ORDNER /);

const runDir = path.join(work, 'cube-test-1');
const candidate = fs.readFileSync(path.join(runDir, 'candidate.mjs'), 'utf8');
assert.match(candidate, /return undefined/);
assert.equal(candidate.includes('shake'), false);
assert.equal(fs.existsSync(path.join(runDir, 'TASK.md')), true);
assert.equal(fs.existsSync(path.join(archive, 'cube-test-1', 'manifest.json')), true);

const replay = lab([
  'replay', '--run', 'cube-test-1', '--archive', archive,
  '--message', 'tests/fixtures/shake-raw.json',
]);
assert.equal(replay.status, 0, replay.stderr);
assert.match(replay.stdout, /Keine Geste\./);
const replayLog = fs.readFileSync(path.join(archive, 'cube-test-1', 'replays.jsonl'), 'utf8');
assert.match(replayLog, /Keine Geste\./);
assert.equal(replayLog.includes('"action":"shake"'), false);

const closed = lab([
  'close', '--run', 'cube-test-1', '--archive', archive,
  '--now', '2026-12-07T17:12:00.000Z',
]);
assert.equal(closed.status, 0, closed.stderr);
assert.match(closed.stdout, /GESCHLOSSEN cube-test-1/);
const manifest = JSON.parse(fs.readFileSync(path.join(archive, 'cube-test-1', 'manifest.json'), 'utf8'));
assert.equal(manifest.status, 'closed');
const chronik = fs.readFileSync(path.join(archive, 'cube-test-1', 'chronik.md'), 'utf8');
assert.match(chronik, /cube-test-1/);
assert.match(chronik, /Keine Geste\./);

const missing = lab(['close', '--run', 'fehlt', '--archive', archive]);
assert.equal(missing.status, 1);
assert.match(missing.stderr, /UNBEKANNT fehlt/);
