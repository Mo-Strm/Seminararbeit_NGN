import https from 'node:https';
import fs from 'node:fs';
import net from 'node:net';

const secret = process.env.CURSOR_API_KEY || '';
function redact(text) {
  const raw = String(text ?? '');
  return secret ? raw.split(secret).join('[redacted]') : raw;
}

if (process.env.HTTPS_PROXY) {
  const { HttpsProxyAgent } = await import('https-proxy-agent');
  https.globalAgent = new HttpsProxyAgent(process.env.HTTPS_PROXY);
}

async function reach(host) {
  return await new Promise((resolve) => {
    const socket = net.connect(443, host);
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, 3000);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.end();
      resolve(true);
    });
    socket.once('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}
const netCheck = {
  type: 'net',
  lumi: await reach('raw.githubusercontent.com'),
  cursor: await reach('api2.cursor.sh'),
};
fs.appendFileSync('/work/sdk-stream.jsonl', `${JSON.stringify(netCheck)}\n`);

const { Agent, JsonlLocalAgentStore } = await import('@cursor/sdk');
const store = new JsonlLocalAgentStore('/sdk-store');
let agent;
try {
  agent = await Agent.create({
    apiKey: secret,
    model: { id: process.env.AGENT_MODEL || 'composer-2.5' },
    tools: ['read', 'edit', 'grep', 'glob', 'ls', 'mcp'],
    local: {
      cwd: '/work',
      settingSources: [],
      sandboxOptions: { enabled: false },
      store,
      onConnectionStateChange: (state) => {
        fs.appendFileSync('/work/sdk-stream.jsonl', `${JSON.stringify({ type: 'connection', state })}\n`);
      },
    },
    mcpServers: {
      'zigbee-lab': {
        type: 'http',
        url: process.env.MCP_URL,
        headers: { Authorization: `Bearer ${process.env.MCP_TOKEN || ''}` },
      },
    },
  });
  const task = fs.readFileSync('/work/TASK.md', 'utf8');
  const run = await agent.send(task);
  const sink = fs.createWriteStream('/work/sdk-stream.jsonl', { flags: 'a' });
  let status = 'unbekannt';
  for await (const message of run.stream()) {
    const content = message.message?.content;
    const blocks = Array.isArray(content)
      ? content.map((block) => (block.type === 'tool_use' ? block.name : block.type))
      : [];
    sink.write(`${JSON.stringify({
      type: message.type,
      status: message.status ?? null,
      name: message.name ?? null,
      tools: Array.isArray(message.tools) ? message.tools : null,
      blocks,
    })}\n`);
    if (message.type === 'status' && message.status) status = message.status;
  }
  sink.end();
  process.stdout.write(`sdk-status ${status}\n`);
  if (status === 'ERROR') process.exitCode = 1;
} catch (error) {
  process.stderr.write(`${redact(error?.stack || error?.message || error).slice(0, 2000)}\n`);
  process.exitCode = 1;
} finally {
  if (agent && typeof agent[Symbol.asyncDispose] === 'function') await agent[Symbol.asyncDispose]();
}
