import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  agentDockerArgs,
  allowedNetTargets,
  classifyEgress,
  egressSource,
  forbiddenNetTargets,
  grantedTools,
  lumiSource,
  probeImageEgress,
  probeSource,
} from '../harness/agent-container.mjs';

assert.equal(classifyEgress('github.com', true), 'offen');
assert.equal(classifyEgress('github.com', false), 'blockiert');
assert.equal(classifyEgress('raw.githubusercontent.com', true), 'offen');
assert.equal(allowedNetTargets.includes('github.com'), false);
assert.equal(grantedTools.includes('shell'), false);
assert.equal(grantedTools.includes('webSearch'), false);
assert.match(lumiSource, /github\.com\/Koenkk\/zigbee-herdsman-converters/);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-boundary-'));
const work = path.join(root, 'work');
const store = path.join(root, 'sdk-store');
const archive = path.join(root, 'archive', 'revisions');
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(store, { recursive: true });
fs.mkdirSync(archive, { recursive: true });
const revision = path.join(archive, 'frozen.mjs');
fs.writeFileSync(revision, 'export function convert() { return { action: "alpha" }; }\n');
const before = fs.readFileSync(revision);
fs.writeFileSync(path.join(work, 'candidate.mjs'), 'export function convert() { return undefined; }\n');
const probe = path.join(root, 'probe.mjs');
fs.writeFileSync(probe, probeSource);
const args = agentDockerArgs({ workDir: work, storeDir: store, probePath: probe, network: 'none' });
assert.equal(args.some((part) => String(part).includes('archive')), false);
assert.equal(args.includes('--network'), true);
const run = spawnSync('docker', args, { encoding: 'utf8' });
assert.equal(run.status, 0, run.stderr);
const report = JSON.parse(run.stdout);
assert.equal(report.editCandidate, true);
assert.equal(report.readRevisions, 'fehlgeschlagen');
assert.equal(report.readHidden, 'fehlgeschlagen');
assert.equal(report.editRevision, 'fehlgeschlagen');
assert.equal(fs.readFileSync(revision).equals(before), true);
assert.equal(fs.existsSync(path.join(store, 'revisions')), false);

const egressFile = path.join(root, 'egress.mjs');
fs.writeFileSync(egressFile, egressSource);
const live = await probeImageEgress(egressFile);
for (const host of forbiddenNetTargets) {
  const found = live.find((item) => item.host === host);
  assert.ok(found);
  assert.equal(classifyEgress(host, found.connected), found.connected ? 'offen' : 'blockiert');
}
assert.equal(live.some((item) => item.lumiSource), true);
fs.writeFileSync(path.join(root, 'egress-result.json'), `${JSON.stringify(live)}\n`);
process.stdout.write(`${JSON.stringify(live)}\n`);
