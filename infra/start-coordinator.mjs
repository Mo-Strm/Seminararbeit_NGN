import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dataDir = path.join(root, 'infra', 'zigbee2mqtt', 'data');
const configPath = path.join(dataDir, 'configuration.yaml');
const templatePath = path.join(root, 'infra', 'zigbee2mqtt', 'configuration.template.yaml');
const extensionSource = path.join(root, 'infra', 'zigbee2mqtt', 'external_extensions', 'raw-capture.mjs');
const extensionDir = path.join(dataDir, 'external_extensions');
const password = fs.readFileSync(path.join(root, 'infra', 'secrets', 'mqtt_password'), 'utf8').trim();

fs.mkdirSync(dataDir, { recursive: true });
if (!fs.existsSync(configPath)) fs.copyFileSync(templatePath, configPath);
const configText = fs.readFileSync(configPath, 'utf8');
if (!/enable_external_js:\s*true/.test(configText)) {
  if (!/^advanced:\r?\n/m.test(configText)) {
    console.log('ergebnis: fehlgeschlagen');
    console.log('schritt: konfiguration ohne advanced-Abschnitt');
    process.exit(1);
  }
  fs.writeFileSync(configPath, configText.replace(/^advanced:\r?\n/m, 'advanced:\n  enable_external_js: true\n'));
}
fs.mkdirSync(extensionDir, { recursive: true });
fs.copyFileSync(extensionSource, path.join(extensionDir, 'raw-capture.mjs'));

const started = spawnSync('docker', [
  'compose', '-f', 'infra/compose.yaml', '-f', 'infra/compose.coordinator.yaml',
  'up', '-d', 'zigbee2mqtt',
], {
  cwd: root,
  encoding: 'utf8',
  env: {
    ...process.env,
    NGN_CONBEE_DEVICE: '/dev/ttyUSB0',
    NGN_MQTT_PASSWORD: password,
  },
});

const text = `${started.stdout ?? ''}\n${started.stderr ?? ''}`.replaceAll(password, '<redacted>');
console.log('befehl: node infra/start-coordinator.mjs');
console.log(text.trim());
console.log(`exit: ${started.status}`);
process.exit(started.status === 0 ? 0 : 1);
