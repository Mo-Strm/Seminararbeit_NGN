import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const password = fs.readFileSync('infra/secrets/mqtt_password', 'utf8').trim();
const result = spawnSync('docker', [
  'compose', '-f', 'infra/compose.yaml', 'exec', '-T',
  '-e', 'MQTT_PASSWORD', 'broker', 'sh', '-c',
  'mosquitto_sub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/bridge/devices -C 1 -W 8',
], {
  encoding: 'utf8',
  env: { ...process.env, MQTT_PASSWORD: password },
});
if (result.status !== 0) {
  console.log('exit', result.status);
  console.log((result.stderr || '').replaceAll(password, '<redacted>'));
  process.exit(result.status ?? 1);
}
const devices = JSON.parse(result.stdout);
for (const device of devices) {
  if (device.type === 'Coordinator' || device.ieee_address === '0x00158d00057b0012') {
    console.log(JSON.stringify({
      ieee: device.ieee_address,
      type: device.type,
      model: device.definition?.model ?? device.model_id ?? null,
      manufacturer: device.manufacturer ?? null,
      interview_state: device.interview_state ?? null,
      last_seen: device.last_seen ?? null,
      power_source: device.power_source ?? null,
    }));
  }
}
