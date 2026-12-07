import fs from 'node:fs';
import path from 'node:path';

const config = JSON.parse(fs.readFileSync('.cursor/mcp.json', 'utf8'));
const entry = config.mcpServers['zigbee-lab'];
const url = entry.url;
const token = entry.headers.Authorization.replace('Bearer ', '');
const runDir = 'C:\\Users\\moris\\Desktop\\ngn-laeufe\\cube-2026-12-07-1';

async function post(body, session) {
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    authorization: `Bearer ${token}`,
  };
  if (session) headers['mcp-session-id'] = session;
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, session: response.headers.get('mcp-session-id'), body: text ? JSON.parse(text) : null };
}

const init = await post({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'cursor-check', version: '0' } },
});
if (init.status !== 200) {
  console.log(`initialize status ${init.status}`);
  process.exit(1);
}
const session = init.session;
const listed = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, session);
const names = listed.body.result.tools.map((tool) => tool.name);

async function call(name, arguments_) {
  const response = await post({
    jsonrpc: '2.0',
    id: name,
    method: 'tools/call',
    params: { name, arguments: arguments_ },
  }, session);
  return JSON.parse(response.body.result.content[0].text);
}

const activated = await call('activate_candidate', {});
const requested = await call('request_gesture', {
  gesture: 'shake',
  instruction: 'einmal schütteln',
  requestId: 'cursor-proof',
});
const trialFile = path.join(runDir, 'trials', `${requested.trialId}.json`);
const trial = JSON.parse(fs.readFileSync(trialFile, 'utf8'));
trial.openedAt = '2026-12-07T16:04:00.000Z';
fs.writeFileSync(trialFile, `${JSON.stringify(trial)}\n`);
const seen = await call('read_trial', { trialId: requested.trialId });
const replay = await call('replay_trial', { trialId: requested.trialId });

console.log(`werkzeuge ${names.join(',')}`);
console.log(`aktiv ${activated.status} ${activated.version}`);
console.log(`versuch ${seen.status} event ${seen.messages?.[0]?.eventId} presentValue ${seen.messages?.[0]?.data?.presentValue}`);
console.log(`zeile ${seen.line}`);
console.log(`replay ${replay.source} ${replay.line}`);
if (seen.messages?.[0]?.eventId !== 11 || seen.line !== 'Keine Geste.' || names.length !== 6) process.exit(1);
