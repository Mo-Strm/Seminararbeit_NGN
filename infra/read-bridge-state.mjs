import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const password = fs.readFileSync('infra/secrets/mqtt_password', 'utf8').trim();
const result = spawnSync('docker', [
  'compose', '-f', 'infra/compose.yaml', 'exec', '-T',
  '-e', 'MQTT_PASSWORD', 'broker', 'sh', '-c',
  'mosquitto_sub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/bridge/state -C 1 -W 5',
], {
  encoding: 'utf8',
  env: { ...process.env, MQTT_PASSWORD: password },
});
console.log(`nutzlast: ${result.stdout.trim().replaceAll(password, '<redacted>')}`);
console.log(`exit: ${result.status}`);
process.exit(result.status === 0 ? 0 : 1);
