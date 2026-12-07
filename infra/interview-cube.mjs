import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const password = fs.readFileSync('infra/secrets/mqtt_password', 'utf8').trim();
const script = [
  'mosquitto_sub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/bridge/response/device/interview -C 1 -W 20 >/tmp/iv.out &',
  'sleep 0.4',
  'mosquitto_pub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/bridge/request/device/interview -m \'{"id":"0x00158d00057b0012"}\'',
  'wait',
  'cat /tmp/iv.out',
].join('\n');
const result = spawnSync('docker', [
  'compose', '-f', 'infra/compose.yaml', 'exec', '-T',
  '-e', 'MQTT_PASSWORD', 'broker', 'sh', '-c', script,
], {
  encoding: 'utf8',
  env: { ...process.env, MQTT_PASSWORD: password },
});
const text = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.replaceAll(password, '<redacted>');
let summary = 'keine-json-antwort';
try {
  const parsed = JSON.parse(result.stdout.trim());
  summary = `status=${parsed.status ?? 'ohne'} error=${parsed.error ?? ''}`;
} catch {
  summary = text.slice(0, 300);
}
console.log(summary);
console.log(`exit: ${result.status}`);
