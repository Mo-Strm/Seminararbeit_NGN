import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const password = fs.readFileSync('infra/secrets/mqtt_password', 'utf8').trim();
const result = spawnSync('docker', [
  'compose', '-f', 'infra/compose.yaml', 'exec', '-T',
  '-e', 'MQTT_PASSWORD', 'broker', 'sh', '-c',
  'mosquitto_pub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/raw -m \'{"eventId":0,"type":"listener-check"}\'',
], {
  encoding: 'utf8',
  env: { ...process.env, MQTT_PASSWORD: password },
});
console.log(`pub_exit: ${result.status}`);
if (result.status !== 0) {
  console.log(`${result.stdout ?? ''}\n${result.stderr ?? ''}`.replaceAll(password, '<redacted>'));
}
