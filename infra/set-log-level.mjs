import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const password = fs.readFileSync('infra/secrets/mqtt_password', 'utf8').trim();
const script = [
  'mosquitto_sub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/bridge/response/options -C 1 -W 12 >/tmp/opt.out &',
  'sleep 0.4',
  'mosquitto_pub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/bridge/request/options -m \'{"options":{"advanced":{"log_level":"info"}}}\'',
  'wait',
  'cat /tmp/opt.out',
].join('\n');
const result = spawnSync('docker', [
  'compose', '-f', 'infra/compose.yaml', 'exec', '-T',
  '-e', 'MQTT_PASSWORD', 'broker', 'sh', '-c', script,
], {
  encoding: 'utf8',
  env: { ...process.env, MQTT_PASSWORD: password },
});
const text = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.replaceAll(password, '<redacted>');
let status = 'unbekannt';
try {
  const parsed = JSON.parse(result.stdout.trim());
  status = parsed.status ?? 'ohne-status';
} catch {
  status = 'keine-json-antwort';
}
console.log('befehl: log_level info');
console.log(`status: ${status}`);
console.log(`exit: ${result.status}`);
if (status !== 'ok') console.log(text.slice(0, 500));
