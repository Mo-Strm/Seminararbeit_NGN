import fs from 'node:fs';
import https from 'node:https';

const secret = process.env.CURSOR_API_KEY || '';
function redact(text) {
  const raw = String(text ?? '');
  return secret ? raw.split(secret).join('[redacted]') : raw;
}

if (process.env.HTTPS_PROXY) {
  const { HttpsProxyAgent } = await import('https-proxy-agent');
  https.globalAgent = new HttpsProxyAgent(process.env.HTTPS_PROXY);
}

fs.mkdirSync('/tmp/sdk-store', { recursive: true });
const { Agent, JsonlLocalAgentStore } = await import('@cursor/sdk');
try {
  const agent = await Agent.create({
    apiKey: secret,
    model: { id: 'composer-2.5' },
    tools: ['read', 'edit', 'grep', 'glob', 'ls', 'mcp'],
    local: {
      cwd: '/tmp',
      settingSources: [],
      sandboxOptions: { enabled: true },
      store: new JsonlLocalAgentStore('/tmp/sdk-store'),
    },
  });
  if (typeof agent[Symbol.asyncDispose] === 'function') await agent[Symbol.asyncDispose]();
  process.stdout.write('create-ok\n');
} catch (error) {
  process.stderr.write(`${redact(error?.message || error).slice(0, 500)}\n`);
  process.exit(1);
}
