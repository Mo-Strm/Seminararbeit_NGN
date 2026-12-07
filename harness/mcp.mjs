import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  activateCandidate,
  getTask,
  replayMessage,
  submitCandidate,
} from './tools.mjs';
import {
  eventsForWindow,
  readRawEventsFromLog,
} from './raw-log.mjs';

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function trialPath(runDir, trialId) {
  return path.join(runDir, 'trials', `${trialId}.json`);
}

function listTrials(runDir) {
  const folder = path.join(runDir, 'trials');
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')));
}

function writeTrial(runDir, trial) {
  fs.mkdirSync(path.join(runDir, 'trials'), { recursive: true });
  fs.writeFileSync(trialPath(runDir, trial.trialId), `${JSON.stringify(trial, null, 2)}\n`);
}

function requestGesture(runDir, input) {
  const existing = listTrials(runDir).find((trial) => trial.requestId === input.requestId);
  if (existing) return { trialId: existing.trialId, status: existing.status };
  const trial = {
    trialId: `t-${crypto.randomBytes(4).toString('hex')}`,
    status: 'pending',
    gesture: input.gesture,
    instruction: input.instruction,
    requestId: input.requestId,
    openedAt: new Date().toISOString(),
    messages: [],
  };
  writeTrial(runDir, trial);
  return { trialId: trial.trialId, status: 'pending' };
}

async function loadConvert(runDir, version) {
  const file = path.join(runDir, 'revisions', `${version}.mjs`);
  const loaded = await import(pathToFileURL(file).href);
  return loaded.convert;
}

async function readTrial(runDir, trialId, logFile) {
  const file = trialPath(runDir, trialId);
  if (!fs.existsSync(file)) return { status: 'error', message: 'unbekannt' };
  const trial = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (logFile && trial.openedAt && trial.status === 'pending' && fs.existsSync(logFile)) {
    const known = new Set(trial.messages.map((message) => message.eventId));
    const fresh = eventsForWindow(readRawEventsFromLog(fs.readFileSync(logFile, 'utf8')), trial.openedAt)
      .filter((event) => !known.has(event.eventId));
    if (fresh.length > 0) {
      trial.messages.push(...fresh);
      trial.status = 'complete';
      writeTrial(runDir, trial);
    }
  }
  if (trial.status !== 'complete') {
    return { trialId: trial.trialId, status: trial.status, messages: [], output: [], line: 'Keine Geste.' };
  }
  if (!trial.output) {
    const version = getTask(runDir).activeVersion;
    const convert = version ? await loadConvert(runDir, version) : () => undefined;
    const output = [];
    for (const message of trial.messages) {
      const part = await replayMessage({ version, message, convert });
      output.push(...part.output);
    }
    trial.output = output;
    trial.line = output.length ? output.map((item) => item.action ?? 'ohne Aktion').join(', ') : 'Keine Geste.';
    if (trial.line !== 'Keine Geste.' && !trial.line.startsWith('Ausgabe:')) {
      trial.line = `Ausgabe: ${trial.line}`;
    }
    writeTrial(runDir, trial);
  }
  return {
    trialId: trial.trialId,
    status: 'complete',
    messages: trial.messages,
    output: trial.output,
    line: trial.line,
  };
}

async function replayTrial(runDir, trialId) {
  const trial = JSON.parse(fs.readFileSync(trialPath(runDir, trialId), 'utf8'));
  if (trial.status !== 'complete') return { status: 'error', message: 'Versuch nicht abgeschlossen' };
  const version = getTask(runDir).activeVersion;
  const convert = await loadConvert(runDir, version);
  const output = [];
  let line = 'Keine Geste.';
  for (const message of trial.messages) {
    const part = await replayMessage({ version, message, convert });
    output.push(...part.output);
    line = part.line;
  }
  if (output.length === 0) line = 'Keine Geste.';
  return { source: 'replay', version, output, line };
}

async function callTool(runDir, name, arguments_, logFile) {
  if (name === 'get_task') return getTask(runDir);
  if (name === 'activate_candidate') return activateCandidate(runDir);
  if (name === 'request_gesture') return requestGesture(runDir, arguments_);
  if (name === 'read_trial') return readTrial(runDir, arguments_.trialId, logFile);
  if (name === 'replay_trial') return replayTrial(runDir, arguments_.trialId);
  if (name === 'submit_candidate') return submitCandidate(runDir, arguments_);
  return { status: 'error', message: `unbekanntes Werkzeug ${name}` };
}

function writeMcpConfig(runDir, port, token) {
  const folder = path.join(runDir, '.cursor');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'mcp.json'), `${JSON.stringify({
    mcpServers: {
      'zigbee-lab': {
        url: `http://127.0.0.1:${port}/mcp`,
        headers: { Authorization: `Bearer ${token}` },
      },
    },
  }, null, 2)}\n`);
}

export function createLabMcpServer({ runDir, token, logFile }) {
  const sessions = new Set();
  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && new URL(req.url, 'http://127.0.0.1').pathname === '/mcp') {
      if (req.headers.authorization !== `Bearer ${token}`) {
        res.writeHead(401).end();
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      res.write(': ok\n\n');
      const timer = setInterval(() => res.write(': ping\n\n'), 15000);
      req.on('close', () => clearInterval(timer));
      return;
    }
    if (req.method !== 'POST' || new URL(req.url, 'http://127.0.0.1').pathname !== '/mcp') {
      res.writeHead(404).end();
      return;
    }
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(401).end();
      return;
    }
    const message = JSON.parse(await readBody(req));
    if (message.method === 'initialize') {
      const session = crypto.randomUUID();
      sessions.add(session);
      const port = server.address().port;
      writeMcpConfig(runDir, port, token);
      res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': session });
      res.end(JSON.stringify({
        jsonrpc: '2.0',
        id: message.id,
        result: {
          protocolVersion: message.params?.protocolVersion || '2025-03-26',
          capabilities: { tools: {} },
          serverInfo: { name: 'zigbee-lab', version: '0.1.0' },
        },
      }));
      return;
    }
    if (!sessions.has(req.headers['mcp-session-id'])) {
      res.writeHead(400).end();
      return;
    }
    if (!message.id) {
      res.writeHead(202).end();
      return;
    }
    if (message.method === 'tools/list') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        jsonrpc: '2.0',
        id: message.id,
        result: {
          tools: [
            { name: 'get_task', description: 'Auftrag und aktive Version dieses Laufs', inputSchema: { type: 'object', properties: {} } },
            { name: 'activate_candidate', description: 'Aktuelle candidate.mjs prüfen und aktivieren', inputSchema: { type: 'object', properties: {} } },
            {
              name: 'request_gesture',
              description: 'Eine Geste vormerken. Das Fenster liest danach neue Rohzeilen aus dem Log.',
              inputSchema: {
                type: 'object',
                properties: {
                  gesture: { type: 'string' },
                  instruction: { type: 'string' },
                  requestId: { type: 'string' },
                },
                required: ['gesture', 'requestId'],
              },
            },
            {
              name: 'read_trial',
              description: 'Einen Versuch lesen. Neue Rohzeilen nach dem Öffnen werden übernommen.',
              inputSchema: {
                type: 'object',
                properties: { trialId: { type: 'string' } },
                required: ['trialId'],
              },
            },
            {
              name: 'replay_trial',
              description: 'Gespeicherte Rohmeldungen mit der aktiven Version wiederholen',
              inputSchema: {
                type: 'object',
                properties: { trialId: { type: 'string' } },
                required: ['trialId'],
              },
            },
            {
              name: 'submit_candidate',
              description: 'Die aktive Version einfrieren',
              inputSchema: {
                type: 'object',
                properties: {
                  description: { type: 'string' },
                  limitations: { type: 'string' },
                },
              },
            },
          ],
        },
      }));
      return;
    }
    if (message.method === 'tools/call') {
      const value = await callTool(runDir, message.params.name, message.params.arguments ?? {}, logFile);
      const isError = value.status === 'error';
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        jsonrpc: '2.0',
        id: message.id,
        result: {
          isError,
          content: [{ type: 'text', text: JSON.stringify(value) }],
        },
      }));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      jsonrpc: '2.0',
      id: message.id,
      error: { code: -32601, message: 'Methode nicht vorhanden' },
    }));
  });
  server.on('listening', () => {
    const { port } = server.address();
    writeMcpConfig(runDir, port, token);
  });
  return server;
}
