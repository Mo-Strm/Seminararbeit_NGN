import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runAgentSession } from '../harness/agent-run.mjs';
import { createLabMcpServer } from '../harness/mcp.mjs';
import { publicTask } from '../harness/scenario.mjs';
import { sdkGap } from '../harness/sdk-agent.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-agent-'));
const archive = path.join(root, 'archive');
const repo = path.resolve(import.meta.dirname, '..');
const hidden = path.join(repo, 'seminardoku', 'methodik', 'demo-pruefsatz-2026-12-08.json');
const pilot = path.join(repo, 'seminardoku', 'versuche', 'cube-2026-12-07-1', 'manifest.json');
const pilotBefore = fs.readFileSync(pilot);

const chain = await runAgentSession({
  id: 'cube-demo-kette',
  root,
  archive,
  budget: '30s',
  scenario: 'demo-normal',
  now: '2026-12-08T01:00:00.000Z',
  hiddenSetPath: hidden,
});

assert.equal(chain.status, 'closed');
assert.equal(chain.chain.gesture, 'alpha');
assert.equal(chain.chain.repetition, 1);
assert.equal(chain.chain.raw[0].data.code, 'k-alpha');
assert.equal(chain.chain.raw[0].action, undefined);
assert.equal(chain.chain.raw[0].data.presentValue, undefined);
assert.equal(chain.chain.version, chain.chain.submitted);
assert.deepEqual(chain.chain.output, [{ action: 'alpha' }]);
assert.equal(chain.chain.hidden.version, 'demo-pruefsatz-2026-12-08');
assert.equal(chain.chain.hidden.cases.find((item) => item.id === 'h-alpha').verdict, 'treffer');
assert.deepEqual(chain.workFiles.sort(), ['API.md', 'TASK.md', 'candidate.mjs']);
assert.equal(fs.existsSync(path.join(root, 'cube-demo-kette', 'sdk-store', 'revisions')), false);
const archiveText = fs.readdirSync(path.join(archive, 'cube-demo-kette'), { recursive: true })
  .filter((name) => fs.statSync(path.join(archive, 'cube-demo-kette', name)).isFile())
  .map((name) => fs.readFileSync(path.join(archive, 'cube-demo-kette', name), 'utf8'))
  .join('\n');
assert.equal(archiveText.includes(chain.token), false);
assert.equal(archiveText.includes('Bearer'), false);
assert.match(archiveText, /testaufnahme/);
assert.match(archiveText, /nicht ausgeführt/);
assert.match(archiveText, /executor": "fake"/);
const manifest = JSON.parse(fs.readFileSync(path.join(archive, 'cube-demo-kette', 'manifest.json'), 'utf8'));
assert.equal(manifest.model, 'composer-2.5');
assert.deepEqual(manifest.tools, ['read', 'edit', 'grep', 'glob', 'ls', 'mcp']);
assert.equal(fs.readFileSync(path.join(archive, 'cube-demo-kette', 'auftrag.md'), 'utf8').includes('k-alpha'), false);

const expired = await runAgentSession({
  id: 'cube-demo-budget',
  root,
  archive,
  budget: '40ms',
  scenario: 'demo-normal',
  now: '2026-12-08T01:01:00.000Z',
  hiddenSetPath: hidden,
  executorFn: ({ signal }) => new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 5000);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('budget'));
    });
  }),
});
assert.equal(expired.status, 'budget_expired');
assert.notEqual(expired.status, 'aborted');
assert.notEqual(expired.status, 'closed');

const aborted = await runAgentSession({
  id: 'cube-demo-abbruch',
  root,
  archive,
  budget: '30s',
  scenario: 'demo-normal',
  now: '2026-12-08T01:02:00.000Z',
  hiddenSetPath: hidden,
  executorFn: ({ token }) => { throw new Error(`start kaputt ${token}`); },
});
assert.equal(aborted.status, 'aborted');
assert.match(aborted.error, /start kaputt/);
assert.equal(aborted.error.includes(aborted.token), false);
assert.match(fs.readFileSync(path.join(archive, 'cube-demo-abbruch', 'manifest.json'), 'utf8'), /\[redacted\]/);

const hardware = await runAgentSession({
  id: 'cube-demo-hardware',
  root,
  archive,
  source: 'hardware',
  now: '2026-12-08T01:03:00.000Z',
  hiddenSetPath: hidden,
});
assert.equal(hardware.status, 'offen');

const serverA = await listen('alpha-token-a', 'demo-normal');
const serverB = await listen('beta-token-b', 'demo-empty');
const initA = await post(serverA.url, serverA.token, {
  jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'a', version: '0' } },
});
const trial = await post(serverA.url, serverA.token, {
  jsonrpc: '2.0', id: 2, method: 'tools/call',
  params: { name: 'request_gesture', arguments: { gesture: 'alpha', requestId: 'req-a', instruction: 'alpha' } },
}, initA.headers.get('mcp-session-id'));
const trialId = JSON.parse(trial.body.result.content[0].text).trialId;
const again = await post(serverA.url, serverA.token, {
  jsonrpc: '2.0', id: 3, method: 'tools/call',
  params: { name: 'request_gesture', arguments: { gesture: 'alpha', requestId: 'req-a', instruction: 'alpha' } },
}, initA.headers.get('mcp-session-id'));
assert.equal(JSON.parse(again.body.result.content[0].text).repetition, 1);
const rejected = await fetch(serverA.url, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${serverB.token}` },
  body: JSON.stringify({
    jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'read_trial', arguments: { trialId } },
  }),
});
const rejectedText = await rejected.text();
assert.equal(rejected.status, 401);
assert.equal(rejectedText.includes(trialId), false);
assert.equal(publicTask('demo-empty').includes(trialId), false);

const marker = 'marker-fremd-a';
const trialFile = path.join(serverA.runDir, 'trials', `${trialId}.json`);
const stored = JSON.parse(fs.readFileSync(trialFile, 'utf8'));
stored.messages.push({ eventId: 99, data: { code: marker } });
fs.writeFileSync(trialFile, JSON.stringify(stored));
const initB = await post(serverB.url, serverB.token, {
  jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'b', version: '0' } },
});
const sessionB = initB.headers.get('mcp-session-id');
const ownRequested = await post(serverB.url, serverB.token, {
  jsonrpc: '2.0', id: 5, method: 'tools/call',
  params: { name: 'request_gesture', arguments: { gesture: 'beta', requestId: 'req-b', instruction: 'beta' } },
}, sessionB);
const ownId = JSON.parse(ownRequested.body.result.content[0].text).trialId;
const ownRead = await post(serverB.url, serverB.token, {
  jsonrpc: '2.0', id: 6, method: 'tools/call',
  params: { name: 'read_trial', arguments: { trialId: ownId } },
}, sessionB);
const ownText = ownRead.body.result.content[0].text;
assert.match(ownText, new RegExp(ownId));
assert.equal(ownText.includes(marker), false);
const foreign = await post(serverB.url, serverB.token, {
  jsonrpc: '2.0', id: 7, method: 'tools/call',
  params: { name: 'read_trial', arguments: { trialId } },
}, sessionB);
const foreignText = foreign.body.result.content[0].text;
assert.match(foreignText, /unbekannt/);
assert.equal(foreignText.includes(marker), false);
assert.equal(foreignText.includes('k-alpha'), false);
await new Promise((resolve) => serverA.server.close(resolve));
await new Promise((resolve) => serverB.server.close(resolve));

const gap = sdkGap();
const secret = process.env.CURSOR_API_KEY;
if (secret) assert.equal(JSON.stringify(gap).includes(secret), false);
assert.equal(gap.executor, 'sdk');
assert.ok(gap.status === 'offen' || gap.status === 'bereit');

assert.equal(fs.readFileSync(pilot).equals(pilotBefore), true);

function listen(token, scenarioId) {
  const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-mcp-'));
  fs.writeFileSync(path.join(runDir, 'TASK.md'), publicTask(scenarioId));
  fs.writeFileSync(path.join(runDir, 'API.md'), 'api\n');
  fs.writeFileSync(path.join(runDir, 'candidate.mjs'), 'export function convert() {}\n');
  const server = createLabMcpServer({ runDir, token, scenarioId, exposeConfig: false, runId: scenarioId });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, token, runDir, url: `http://127.0.0.1:${server.address().port}/mcp` });
    });
  });
}

async function post(url, token, body, session) {
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${token}` };
  if (session) headers['mcp-session-id'] = session;
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await response.text();
  return { headers: response.headers, body: text ? JSON.parse(text) : null, status: response.status };
}
