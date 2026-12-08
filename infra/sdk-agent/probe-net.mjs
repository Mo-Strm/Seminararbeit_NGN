import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { HttpsProxyAgent } from 'https-proxy-agent';

function tcp(host, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: 4000 });
    const done = (connected) => {
      socket.destroy();
      resolve(connected);
    };
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

function viaProxy(url) {
  const agent = new HttpsProxyAgent(process.env.HTTPS_PROXY);
  return new Promise((resolve) => {
    const req = https.get(url, { agent, timeout: 8000 }, (res) => {
      res.resume();
      resolve({ ok: res.statusCode === 200, status: res.statusCode });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, error: 'timeout' });
    });
    req.on('error', (error) => resolve({ ok: false, error: String(error.message || error).slice(0, 160) }));
  });
}

const direct = [];
for (const host of ['github.com', 'raw.githubusercontent.com']) {
  direct.push({ host, connected: await tcp(host, 443) });
}
const lumi = await viaProxy('https://raw.githubusercontent.com/Koenkk/zigbee-herdsman-converters/master/src/devices/lumi.ts');
const cursor = [];
for (const host of (process.env.CURSOR_HOSTS || '').split(',').map((item) => item.trim()).filter(Boolean)) {
  cursor.push({ host, ...(await viaProxy(`https://${host}/`)) });
}
const mcp = await new Promise((resolve) => {
  const req = http.get('http://sdk-mcp:8080/probe', { timeout: 5000 }, (res) => {
    const chunks = [];
    res.on('data', (chunk) => chunks.push(chunk));
    res.on('end', () => resolve({
      status: res.statusCode,
      body: Buffer.concat(chunks).toString('utf8').slice(0, 40),
    }));
  });
  req.on('timeout', () => {
    req.destroy();
    resolve({ ok: false, error: 'timeout' });
  });
  req.on('error', (error) => resolve({ ok: false, error: String(error.message || error).slice(0, 160) }));
});
process.stdout.write(`${JSON.stringify({ direct, lumi, cursor, mcp })}\n`);
