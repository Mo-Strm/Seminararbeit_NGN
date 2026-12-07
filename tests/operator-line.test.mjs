import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { operatorLine } from '../runner/operator-line.mjs';

assert.equal(operatorLine([]), 'Keine Geste.');
assert.equal(operatorLine([{ action: 'probe' }]), 'Ausgabe: probe');

const result = spawnSync(process.execPath, [path.join('runner', 'operator-line.mjs')], {
  cwd: path.resolve(import.meta.dirname, '..'),
  input: '[{"action":"probe"}]',
  encoding: 'utf8',
});
assert.equal(result.status, 0, result.stderr);
assert.equal(result.stdout, 'Ausgabe: probe\n');
