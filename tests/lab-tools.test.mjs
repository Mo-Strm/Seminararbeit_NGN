import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { activateCandidate, getTask, replayMessage, submitCandidate } from '../harness/tools.mjs';
import { applyCandidate } from '../runner/apply.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-tools-'));
fs.writeFileSync(path.join(dir, 'TASK.md'), 'Schütteln erkennen\n');
fs.writeFileSync(path.join(dir, 'API.md'), 'convert(message)\n');
fs.writeFileSync(path.join(dir, 'candidate.mjs'), 'export function convert() {\n  return undefined;\n}\n');

const task = getTask(dir);
assert.match(task.task, /Schütteln erkennen/);
assert.equal(task.activeVersion, null);

const broken = activateCandidate(dir, 'export const nope = 1;\n');
assert.equal(broken.status, 'error');
assert.equal(getTask(dir).activeVersion, null);

const ready = activateCandidate(dir);
assert.equal(ready.status, 'ready');
assert.equal(getTask(dir).activeVersion, ready.version);
const stored = fs.readFileSync(path.join(dir, 'revisions', `${ready.version}.mjs`), 'utf8');
assert.match(stored, /return undefined/);

const shake = {
  endpoint: 2,
  cluster: 'genMultistateInput',
  type: 'attributeReport',
  data: { presentValue: 0 },
};
const replay = await replayMessage({
  version: ready.version,
  message: shake,
  convert: (await import(pathToFileUrl(path.join(dir, 'candidate.mjs')))).convert,
});
assert.equal(replay.source, 'replay');
assert.equal(replay.version, ready.version);
assert.deepEqual(replay.output, []);
assert.equal(replay.line, 'Keine Geste.');

fs.writeFileSync(path.join(dir, 'candidate.mjs'), 'kaputt\n');
const kept = activateCandidate(dir);
assert.equal(kept.status, 'error');
assert.equal(kept.activeVersion, ready.version);
assert.equal(getTask(dir).activeVersion, ready.version);

const submitted = submitCandidate(dir, { description: 'leer geprüft', limitations: 'keine Geste' });
assert.equal(submitted.status, 'submitted');
assert.equal(submitted.version, ready.version);
const after = activateCandidate(dir);
assert.equal(after.status, 'closed');

function pathToFileUrl(file) {
  return new URL(`file:///${file.replaceAll('\\', '/')}`);
}
