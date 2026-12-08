import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { appendEvent, syncRun } from './journal.mjs';
import { closeLiveSessions, convertLive, convertReplay } from '../runner/session.mjs';
import {
  activateCandidate,
  getTask,
  submitCandidate,
} from './tools.mjs';
import {
  eventsForWindow,
  readRawEventsFromLog,
} from './raw-log.mjs';
import { operatorLine } from '../runner/operator-line.mjs';
import { playScenario } from './scenario.mjs';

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

function requestGesture(ctx, input) {
  const { runDir } = ctx;
  const existing = listTrials(runDir).find((trial) => trial.requestId === input.requestId);
  if (existing) {
    return { trialId: existing.trialId, status: existing.status, repetition: existing.repetition ?? null };
  }
  const repetition = listTrials(runDir).filter((trial) => trial.gesture === input.gesture).length + 1;
  const trial = {
    trialId: `t-${crypto.randomBytes(4).toString('hex')}`,
    status: 'pending',
    gesture: input.gesture,
    instruction: input.instruction,
    requestId: input.requestId,
    repetition,
    openedAt: new Date().toISOString(),
    messages: [],
  };
  if (ctx.scenarioId) {
    const played = playScenario(ctx.scenarioId, input.gesture, repetition);
    if (played.status === 'error') return { status: 'error', message: played.message };
    trial.status = played.status;
    trial.messages = played.messages;
    for (const message of played.messages) {
      appendEvent(runDir, {
        runId: ctx.runId,
        actor: 'harness',
        kind: 'raw_message',
        trialId: trial.trialId,
        requestId: trial.requestId,
        result: message,
      });
    }
  }
  writeTrial(runDir, trial);
  return { trialId: trial.trialId, status: trial.status, repetition };
}

async function readTrial(ctx, trialId, logFile) {
  const { runDir } = ctx;
  const file = trialPath(runDir, trialId);
  if (!fs.existsSync(file)) return { status: 'error', message: 'unbekannt' };
  const trial = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (logFile && trial.openedAt && trial.status === 'pending' && fs.existsSync(logFile)) {
    const known = new Set(trial.messages.map((message) => message.eventId));
    const fresh = eventsForWindow(readRawEventsFromLog(fs.readFileSync(logFile, 'utf8')), trial.openedAt)
      .filter((event) => !known.has(event.eventId));
    if (fresh.length > 0) {
      for (const message of fresh) {
        appendEvent(runDir, {
          runId: ctx.runId,
          actor: 'harness',
          kind: 'raw_message',
          trialId: trial.trialId,
          requestId: trial.requestId ?? null,
          result: message,
        });
      }
      trial.messages.push(...fresh);
      trial.status = 'complete';
      writeTrial(runDir, trial);
    }
  }
  if (trial.status !== 'complete') {
    if (trial.status === 'empty') {
      appendEvent(runDir, {
        runId: ctx.runId,
        actor: 'harness',
        kind: 'live_read',
        trialId: trial.trialId,
        requestId: trial.requestId ?? null,
        version: null,
        result: { output: [], line: 'Keine Geste.', executed: false, stored: false },
      });
    }
    return { trialId: trial.trialId, status: trial.status, messages: [], output: [], line: 'Keine Geste.' };
  }
  if (!trial.output) {
    const version = getTask(ctx.workDir ?? runDir, runDir).activeVersion;
    if (!version) {
      appendEvent(runDir, {
        runId: ctx.runId,
        actor: 'harness',
        kind: 'live_read',
        trialId: trial.trialId,
        requestId: trial.requestId ?? null,
        version: null,
        result: { output: [], line: 'Keine Geste.', executed: false, stored: false },
      });
      return {
        trialId: trial.trialId,
        status: 'complete',
        messages: trial.messages,
        output: [],
        line: 'Keine Geste.',
        version: null,
      };
    }
    const output = [];
    let instanceId = null;
    let initialState = null;
    for (const message of trial.messages) {
      const part = await convertLive({ runDir, version, message });
      instanceId = part.instanceId;
      initialState = initialState ?? part.initial;
      output.push(...part.output);
    }
    trial.version = version;
    trial.kind = 'live';
    trial.output = output;
    trial.line = operatorLine(output);
    writeTrial(runDir, trial);
    appendEvent(runDir, {
      runId: ctx.runId,
      actor: 'harness',
      kind: 'converter_output',
      trialId: trial.trialId,
      requestId: trial.requestId ?? null,
      version,
      result: {
        output,
        line: trial.line,
        executed: true,
        stored: false,
        instanceId,
        initialState,
      },
    });
  } else {
    appendEvent(runDir, {
      runId: ctx.runId,
      actor: 'harness',
      kind: 'live_read',
      trialId: trial.trialId,
      requestId: trial.requestId ?? null,
      version: trial.version ?? null,
      result: { output: trial.output, line: trial.line, executed: false, stored: true },
    });
  }
  return {
    trialId: trial.trialId,
    status: 'complete',
    messages: trial.messages,
    output: trial.output,
    line: trial.line,
    version: trial.version ?? null,
  };
}

async function replayTrial(ctx, trialId) {
  const { runDir } = ctx;
  const trial = JSON.parse(fs.readFileSync(trialPath(runDir, trialId), 'utf8'));
  if (trial.status !== 'complete') return { status: 'error', message: 'Versuch nicht abgeschlossen' };
  const version = getTask(ctx.workDir ?? runDir, runDir).activeVersion;
  if (!version) return { status: 'error', message: 'keine Version' };
  const played = await convertReplay({ runDir, version, messages: trial.messages });
  const output = played.output;
  const line = operatorLine(output);
  const replay = {
    at: new Date().toISOString(),
    version,
    output,
    line,
    source: 'replay',
    originTrialId: trial.trialId,
    instanceId: played.instanceId,
    initialState: played.initial,
  };
  trial.replays = [...(trial.replays ?? []), replay];
  writeTrial(runDir, trial);
  appendEvent(runDir, {
    runId: ctx.runId,
    actor: 'agent',
    kind: 'replay',
    tool: 'replay_trial',
    trialId: trial.trialId,
    requestId: trial.requestId ?? null,
    version,
    result: {
      output,
      line,
      originTrialId: trial.trialId,
      instanceId: played.instanceId,
      initialState: played.initial,
    },
  });
  return {
    source: 'replay',
    version,
    output,
    line,
    trialId: trial.trialId,
    originTrialId: trial.trialId,
    instanceId: played.instanceId,
    initialState: played.initial,
  };
}

async function callTool(ctx, name, arguments_, logFile) {
  const { runDir } = ctx;
  const workDir = ctx.workDir ?? runDir;
  if (name === 'get_task') return getTask(workDir, runDir);
  if (name === 'activate_candidate') return activateCandidate(workDir, undefined, runDir);
  if (name === 'request_gesture') return requestGesture(ctx, arguments_);
  if (name === 'read_trial') return readTrial(ctx, arguments_.trialId, logFile);
  if (name === 'replay_trial') return replayTrial(ctx, arguments_.trialId);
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

function readRunId(runDir) {
  const manifestPath = path.join(runDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return null;
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8')).id ?? null;
}

export function createLabMcpServer({
  runDir,
  token,
  logFile,
  archiveDir = null,
  runId = null,
  workDir = null,
  scenarioId = null,
  exposeConfig = true,
}) {
  const ctx = {
    runDir,
    workDir: workDir ?? runDir,
    archiveDir,
    runId: runId ?? readRunId(runDir),
    scenarioId,
    exposeConfig,
  };
  const sessions = new Set();
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    process.stdout.write(`mcp ${req.method} ${pathname}\n`);
    if (req.method === 'GET' && pathname === '/mcp') {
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
    process.stdout.write(`mcp rpc ${message.method || 'notify'}\n`);
    if (message.method === 'initialize') {
      const session = crypto.randomUUID();
      sessions.add(session);
      const port = server.address().port;
      if (exposeConfig) writeMcpConfig(runDir, port, token);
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
      const arguments_ = message.params.arguments ?? {};
      const requestId = arguments_.requestId ?? `rpc-${message.id}`;
      appendEvent(runDir, {
        runId: ctx.runId,
        actor: 'agent',
        kind: 'tool_request',
        tool: message.params.name,
        requestId,
        trialId: arguments_.trialId ?? null,
        arguments: arguments_,
      });
      const value = await callTool(ctx, message.params.name, arguments_, logFile);
      appendEvent(runDir, {
        runId: ctx.runId,
        actor: 'agent',
        kind: 'tool_result',
        tool: message.params.name,
        requestId,
        trialId: value.trialId ?? arguments_.trialId ?? null,
        version: value.version ?? value.activeVersion ?? null,
        result: value,
        error: value.status === 'error' ? value.message ?? value.step ?? 'Fehler' : null,
      });
      if (archiveDir) syncRun(runDir, archiveDir);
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
    if (!exposeConfig) return;
    const { port } = server.address();
    writeMcpConfig(runDir, port, token);
  });
  server.on('close', () => closeLiveSessions(runDir));
  return server;
}
