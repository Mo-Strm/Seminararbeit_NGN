import dns from 'node:dns';
import http from 'node:http';
import net from 'node:net';

dns.setDefaultResultOrder('ipv4first');

const allow = new Set(
  (process.env.ALLOW_HOSTS || '').split(',').map((item) => item.trim().toLowerCase()).filter(Boolean),
);

export function decideConnect(host, allowList = allow) {
  const name = String(host || '').trim().toLowerCase().split(':')[0];
  if (!name) return false;
  if (name === 'github.com' || name === 'raw.githubusercontent.com' || name.endsWith('.githubusercontent.com')) {
    return false;
  }
  return allowList.has(name);
}

const isMain = process.argv[1]?.endsWith('proxy.mjs');
if (!isMain) {
  // imported for decideConnect
} else {
startProxy();
}

function startProxy() {
const proxy = http.createServer((req, res) => {
  res.writeHead(405);
  res.end();
});

proxy.keepAliveTimeout = 0;
proxy.headersTimeout = 0;
proxy.requestTimeout = 0;
proxy.timeout = 0;
proxy.on('connect', (req, socket) => {
  socket.setTimeout(0);
  socket.setNoDelay(true);
  const [host, portText] = String(req.url || '').split(':');
  const port = Number(portText || 443);
  if (!decideConnect(host)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.end();
    process.stdout.write(`${JSON.stringify({ decision: 'deny', host })}\n`);
    return;
  }
  process.stdout.write(`${JSON.stringify({ decision: 'allow', host })}\n`);
  const upstream = net.connect({ port, host, noDelay: true }, () => {
    upstream.setTimeout(0);
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on('error', () => socket.end());
  socket.on('error', () => upstream.destroy());
});

proxy.listen(8888, '0.0.0.0');

const target = process.env.MCP_TARGET || '';
const [targetHost, targetPort] = target.split(':');
if (targetHost && targetPort) {
  net.createServer((socket) => {
    socket.pause();
    process.stderr.write(`${JSON.stringify({ event: 'mcp' })}\n`);
    dns.lookup(targetHost, { family: 4 }, (lookupError, address) => {
      if (lookupError) {
        process.stderr.write(`${JSON.stringify({ event: 'mcp-error', code: lookupError.code || 'lookup' })}\n`);
        socket.destroy();
        return;
      }
      const upstream = net.connect(Number(targetPort), address);
      const timer = setTimeout(() => {
        process.stderr.write(`${JSON.stringify({ event: 'mcp-timeout' })}\n`);
        socket.destroy();
        upstream.destroy();
      }, 4000);
      upstream.once('connect', () => {
        clearTimeout(timer);
        process.stderr.write(`${JSON.stringify({ event: 'mcp-up' })}\n`);
        socket.pipe(upstream);
        upstream.pipe(socket);
        socket.resume();
      });
      upstream.on('error', (error) => {
        clearTimeout(timer);
        process.stderr.write(`${JSON.stringify({ event: 'mcp-error', code: error.code || 'error' })}\n`);
        socket.destroy();
      });
      socket.on('error', () => upstream.destroy());
    });
  }).listen(Number(process.env.MCP_LISTEN || 8080), '0.0.0.0');
}
}
