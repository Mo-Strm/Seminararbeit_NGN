import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const seconds = Number(process.argv[2] ?? 180);
if (!Number.isInteger(seconds) || seconds < 0 || seconds > 254) {
  console.log('ergebnis: fehlgeschlagen');
  console.log('grund: sekunden müssen eine ganze Zahl von 0 bis 254 sein');
  process.exit(1);
}

const password = fs.readFileSync('infra/secrets/mqtt_password', 'utf8').trim();
const script = [
  'mosquitto_sub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/bridge/response/permit_join -C 1 -W 10 >/tmp/pj.out &',
  'sleep 0.4',
  `mosquitto_pub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ngn/lab/zigbee/bridge/request/permit_join -m '{"time":${seconds}}'`,
  'wait',
  'cat /tmp/pj.out',
].join('\n');
const result = spawnSync('docker', [
  'compose', '-f', 'infra/compose.yaml', 'exec', '-T',
  '-e', 'MQTT_PASSWORD', 'broker', 'sh', '-c', script,
], {
  encoding: 'utf8',
  env: { ...process.env, MQTT_PASSWORD: password },
});
const text = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.replaceAll(password, '<redacted>');
console.log('befehl: node infra/permit-join.mjs ' + seconds);
console.log(text.trim());
console.log(`exit: ${result.status}`);
process.exit(result.status === 0 ? 0 : 1);
