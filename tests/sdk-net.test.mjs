import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { decideConnect } from '../infra/sdk-agent/proxy.mjs';
import { imageEnv, probeSdkEgress, probeSdkImport, readAllowHosts } from '../harness/sdk-run.mjs';

const allow = new Set(['cursor-example.test']);
assert.equal(decideConnect('github.com', allow), false);
assert.equal(decideConnect('raw.githubusercontent.com', allow), false);
assert.equal(decideConnect('cursor-example.test', allow), true);
assert.equal(decideConnect('cursor-example.test', new Set()), false);

const hosts = readAllowHosts();
assert.equal(hosts.includes('github.com'), false);
assert.equal(hosts.includes('raw.githubusercontent.com'), false);
assert.ok(hosts.length > 0, 'gemessene Cursor-Hosts fehlen');

const envText = imageEnv();
assert.equal(envText.includes('CURSOR_API_KEY'), false);
const imported = probeSdkImport();
assert.equal(imported.version, '1.5.5');
assert.equal(imported.agent, 'function');
assert.equal(imported.store, 'function');

const egress = await probeSdkEgress();
for (const item of egress.direct) {
  assert.equal(item.connected, false, item.host);
}
assert.equal(egress.lumi.ok, false);
assert.ok(egress.proxy.some((item) => item.decision === 'deny' && item.host === 'raw.githubusercontent.com'));
assert.equal(egress.proxy.some((item) => item.decision === 'allow' && (item.host === 'github.com' || item.host === 'raw.githubusercontent.com')), false);
assert.equal(egress.mcp.body, 'mcp-ok');
for (const host of hosts) {
  const found = egress.cursor.find((item) => item.host === host);
  assert.ok(found, host);
  assert.equal(found.ok, true, host);
}
const belegDir = path.resolve('seminardoku/harness-bau/belege/2026-12-08_03');
fs.mkdirSync(belegDir, { recursive: true });
fs.writeFileSync(path.join(belegDir, 's08-03-egress.json'), `${JSON.stringify(egress, null, 2)}\n`);
