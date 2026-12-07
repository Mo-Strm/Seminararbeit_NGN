import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLabMcpServer } from '../harness/mcp.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-mcp-'));
fs.writeFileSync(path.join(dir, 'TASK.md'), 'Schütteln erkennen\n');
fs.writeFileSync(path.join(dir, 'API.md'), 'convert(message)\n');
fs.writeFileSync(path.join(dir, 'candidate.mjs'), 'export function convert() {\n  return undefined;\n}\n');
const shake = {
  endpoint: 2,
  cluster: 'genMultistateInput',
  type: 'attributeReport',
  data: { presentValue: 0 },
};

const server = createLabMcpServer({ runDir: dir, token: 'secret-token' });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const url = `http://127.0.0.1:${port}/mcp`;

async function post(body, headers = {}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer secret-token',
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, headers: response.headers, text: text ? JSON.parse(text) : null };
}

const denied = await fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer falsch' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
});
assert.equal(denied.status, 401);

const init = await post({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '0' } },
});
assert.equal(init.status, 200);
const session = init.headers.get('mcp-session-id');
assert.ok(session);

const listed = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { 'mcp-session-id': session });
const names = listed.text.result.tools.map((tool) => tool.name);
for (const name of ['get_task', 'activate_candidate', 'request_gesture', 'read_trial', 'replay_trial', 'submit_candidate']) {
  assert.ok(names.includes(name), name);
}

async function call(name, arguments_) {
  const response = await post({
    jsonrpc: '2.0',
    id: name,
    method: 'tools/call',
    params: { name, arguments: arguments_ },
  }, { 'mcp-session-id': session });
  assert.equal(response.text.result.isError, false, JSON.stringify(response.text));
  return JSON.parse(response.text.result.content[0].text);
}

const task = await call('get_task', {});
assert.match(task.task, /Schütteln erkennen/);

const activated = await call('activate_candidate', {});
assert.equal(activated.status, 'ready');

const requested = await call('request_gesture', { gesture: 'shake', instruction: 'einmal schütteln', requestId: 'r1' });
assert.equal(requested.status, 'pending');
const again = await call('request_gesture', { gesture: 'shake', instruction: 'einmal schütteln', requestId: 'r1' });
assert.equal(again.trialId, requested.trialId);
const pending = await call('read_trial', { trialId: requested.trialId });
assert.equal(pending.status, 'pending');

fs.writeFileSync(path.join(dir, 'trials', `${requested.trialId}.json`), `${JSON.stringify({
  trialId: requested.trialId,
  status: 'complete',
  gesture: 'shake',
  requestId: 'r1',
  messages: [shake],
})}\n`);
const complete = await call('read_trial', { trialId: requested.trialId });
assert.equal(complete.status, 'complete');
assert.deepEqual(complete.messages, [shake]);
assert.equal(complete.line, 'Keine Geste.');
const reread = await call('read_trial', { trialId: requested.trialId });
assert.deepEqual(reread, complete);

const replay = await call('replay_trial', { trialId: requested.trialId });
assert.equal(replay.source, 'replay');
assert.equal(replay.version, activated.version);
assert.equal(replay.line, 'Keine Geste.');

const submitted = await call('submit_candidate', { description: 'leer', limitations: 'keine Geste' });
assert.equal(submitted.status, 'submitted');
const closed = await call('activate_candidate', {});
assert.equal(closed.status, 'closed');

const config = JSON.parse(fs.readFileSync(path.join(dir, '.cursor', 'mcp.json'), 'utf8'));
assert.match(config.mcpServers['zigbee-lab'].url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
assert.equal(config.mcpServers['zigbee-lab'].headers.Authorization, 'Bearer secret-token');

await new Promise((resolve) => server.close(resolve));
