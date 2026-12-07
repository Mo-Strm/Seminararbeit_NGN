import { spawn } from 'node:child_process';
import fs from 'node:fs';

const password = fs.readFileSync('infra/secrets/mqtt_password', 'utf8').trim();
const outPath = 'seminardoku/harness-bau/belege/2026-12-07_03/s03-live.txt';
fs.mkdirSync('seminardoku/harness-bau/belege/2026-12-07_03', { recursive: true });
const out = fs.createWriteStream(outPath, { flags: 'a' });
out.write(`start ${new Date().toISOString()}\n`);

const child = spawn('docker', [
  'compose', '-f', 'infra/compose.yaml', 'exec', '-T',
  '-e', 'MQTT_PASSWORD', 'broker', 'sh', '-c',
  'mosquitto_sub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/raw -t ngn/lab/zigbee/0x00158d00057b0012 -v -W 180',
], {
  env: { ...process.env, MQTT_PASSWORD: password },
});

function write(chunk) {
  out.write(String(chunk).replaceAll(password, '<redacted>'));
}
child.stdout.on('data', write);
child.stderr.on('data', write);
child.on('close', (code) => {
  out.write(`\nexit ${code} ${new Date().toISOString()}\n`);
  out.end();
});
