import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { isolatedDockerArgs } from '../runner/run-isolated.mjs';

const shake = JSON.stringify({
  endpoint: 2,
  cluster: 'genMultistateInput',
  type: 'attributeReport',
  data: { presentValue: 0 },
});

const args = isolatedDockerArgs({
  image: 'node:22-bookworm',
  workerDir: 'C:\\runner',
  candidatePath: 'C:\\candidate.mjs',
});
assert.equal(args.includes('--network') && args[args.indexOf('--network') + 1], 'none');
assert.ok(args.includes('--read-only'));
assert.equal(args.at(-2), '/opt/runner/worker.mjs');

function run(candidate) {
  return spawnSync(process.execPath, [path.join('runner', 'run-isolated.mjs'), candidate], {
    cwd: path.resolve(import.meta.dirname, '..'),
    input: shake,
    encoding: 'utf8',
  });
}

const empty = run('templates/cube/candidate.mjs');
assert.equal(empty.status, 0, empty.stderr);
assert.deepEqual(JSON.parse(empty.stdout), []);

const probe = run('runner/fixtures/probe-candidate.mjs');
assert.equal(probe.status, 0, probe.stderr);
assert.deepEqual(JSON.parse(probe.stdout), [{ action: 'probe' }]);
