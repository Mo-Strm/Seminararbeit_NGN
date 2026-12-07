import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eventsForWindow, newestLogFile, readRawEventsFromLog } from '../harness/raw-log.mjs';
import { createLabMcpServer } from '../harness/mcp.mjs';

const shakeLine = `[2026-12-07 17:04:02] info: z2m:mqtt: MQTT publish: topic 'ngn/lab/zigbee/raw', payload '{"eventId":11,"receivedAt":"2026-12-07T16:04:02.738Z","device":"0x00158d00057b0012","endpoint":2,"cluster":"genMultistateInput","type":"attributeReport","data":{"presentValue":0},"rawData":{"type":"Buffer","data":"GAIKVQAhAAA="}}'`;
const parsed = readRawEventsFromLog(`${shakeLine}\nkeine rohzeile\n`);
assert.equal(parsed.length, 1);
assert.equal(parsed[0].eventId, 11);
assert.equal(parsed[0].data.presentValue, 0);
assert.equal(eventsForWindow(parsed, '2026-12-07T16:04:03.000Z').length, 0);
assert.equal(eventsForWindow(parsed, '2026-12-07T16:04:00.000Z').length, 1);

const logRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-logs-'));
fs.mkdirSync(path.join(logRoot, 'older'));
fs.mkdirSync(path.join(logRoot, 'newer'));
const newerFile = path.join(logRoot, 'newer', 'log.log');
fs.writeFileSync(path.join(logRoot, 'older', 'log.log'), 'alt');
fs.writeFileSync(newerFile, 'neu');
const future = new Date(Date.now() + 60_000);
fs.utimesSync(newerFile, future, future);
assert.equal(newestLogFile(logRoot).file, newerFile);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngn-window-'));
const logFile = path.join(dir, 'log.log');
fs.writeFileSync(path.join(dir, 'TASK.md'), 'Schütteln erkennen\n');
fs.writeFileSync(path.join(dir, 'API.md'), 'convert(message)\n');
fs.writeFileSync(path.join(dir, 'candidate.mjs'), 'export function convert() {\n  return undefined;\n}\n');
fs.writeFileSync(logFile, shakeLine);

const server = createLabMcpServer({ runDir: dir, token: 'secret-token', logFile });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

async function call(session, name, arguments_) {
  const response = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer secret-token',
      'mcp-session-id': session,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: name, method: 'tools/call', params: { name, arguments: arguments_ } }),
  });
  const body = await response.json();
  return JSON.parse(body.result.content[0].text);
}

const init = await fetch(`http://127.0.0.1:${port}/mcp`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer secret-token' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
});
const session = init.headers.get('mcp-session-id');
await call(session, 'activate_candidate', {});
const requested = await call(session, 'request_gesture', {
  gesture: 'shake',
  instruction: 'einmal schütteln',
  requestId: 'live-1',
});
const trialFile = path.join(dir, 'trials', `${requested.trialId}.json`);
const trial = JSON.parse(fs.readFileSync(trialFile, 'utf8'));
trial.openedAt = '2026-12-07T16:04:00.000Z';
fs.writeFileSync(trialFile, `${JSON.stringify(trial)}\n`);

const seen = await call(session, 'read_trial', { trialId: requested.trialId });
assert.equal(seen.status, 'complete');
assert.equal(seen.messages[0].eventId, 11);
assert.equal(seen.messages[0].data.presentValue, 0);
assert.equal(seen.line, 'Keine Geste.');

await new Promise((resolve) => server.close(resolve));
