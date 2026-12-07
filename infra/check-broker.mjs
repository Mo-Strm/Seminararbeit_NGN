import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const secretPath = path.join(root, 'infra', 'secrets', 'mqtt_password');
const payload = 'ngn-lab-ping-2026-12-07';
const topic = 'ngn/lab/health';

function docker(args, env = process.env) {
  return spawnSync('docker', args, { cwd: root, encoding: 'utf8', env });
}

function fail(step, result) {
  const secret = fs.existsSync(secretPath) ? fs.readFileSync(secretPath, 'utf8').trim() : '';
  const text = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  console.log(`ergebnis: fehlgeschlagen`);
  console.log(`schritt: ${step}`);
  console.log(`exit: ${result.status}`);
  console.log(secret ? text.replaceAll(secret, '<redacted>') : text);
  process.exit(1);
}

if (!fs.existsSync(secretPath)) {
  fs.mkdirSync(path.dirname(secretPath), { recursive: true });
  fs.writeFileSync(secretPath, `${crypto.randomBytes(24).toString('base64url')}\n`, { mode: 0o600 });
}
const password = fs.readFileSync(secretPath, 'utf8').trim();
const withPassword = { ...process.env, MQTT_PASSWORD: password };

const volume = docker(['volume', 'create', 'ngn-lab-mosquitto-data']);
if (volume.status !== 0) fail('volume', volume);

const probe = docker([
  'run', '--rm', '-v', 'ngn-lab-mosquitto-data:/mosquitto/data',
  '--entrypoint', 'sh', 'eclipse-mosquitto:2.0', '-c',
  'test -f /mosquitto/data/passwordfile',
]);
if (probe.status !== 0) {
  const created = docker([
    'run', '--rm', '-e', 'MQTT_PASSWORD',
    '-v', 'ngn-lab-mosquitto-data:/mosquitto/data',
    '--entrypoint', 'sh', 'eclipse-mosquitto:2.0', '-c',
    'mosquitto_passwd -b -c /mosquitto/data/passwordfile ngn-lab "$MQTT_PASSWORD" && chown mosquitto:mosquitto /mosquitto/data/passwordfile && chmod 600 /mosquitto/data/passwordfile',
  ], withPassword);
  if (created.status !== 0) fail('passwortdatei', created);
}

const up = docker(['compose', '-f', 'infra/compose.yaml', 'up', '-d', 'broker']);
if (up.status !== 0) fail('start', up);

function exec(script) {
  return docker([
    'compose', '-f', 'infra/compose.yaml', 'exec', '-T',
    '-e', 'MQTT_PASSWORD', 'broker', 'sh', '-c', script,
  ], withPassword);
}

const publish = `mosquitto_pub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ${topic} -m ${payload} -r`;
const subscribe = `mosquitto_sub -h localhost -u ngn-lab -P "$MQTT_PASSWORD" -t ${topic} -C 1 -W 5`;

function readRetained() {
  let last = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    last = exec(subscribe);
    if (last.status === 0 && last.stdout.trim() === payload) return last.stdout.trim();
    spawnSync('ping', ['-n', '2', '127.0.0.1'], { stdio: 'ignore' });
  }
  return last;
}

function publishRetained() {
  let last = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    last = exec(publish);
    if (last.status === 0) return last;
    spawnSync('ping', ['-n', '2', '127.0.0.1'], { stdio: 'ignore' });
  }
  return last;
}

const sent = publishRetained();
if (sent.status !== 0) fail('publish', sent);
const before = readRetained();
if (before !== payload) fail('lesen-vor-neustart', before ?? { status: 1, stdout: String(before), stderr: '' });

const restarted = docker(['compose', '-f', 'infra/compose.yaml', 'restart', 'broker']);
if (restarted.status !== 0) fail('neustart', restarted);
const after = readRetained();
if (after !== payload) fail('lesen-nach-neustart', after ?? { status: 1, stdout: String(after), stderr: '' });

const anonymous = docker([
  'compose', '-f', 'infra/compose.yaml', 'exec', '-T', 'broker',
  'mosquitto_pub', '-h', 'localhost', '-t', topic, '-m', 'anonymous-should-fail',
]);
if (anonymous.status === 0) fail('anonym', anonymous);
const stillThere = readRetained();
if (stillThere !== payload) fail('nutzlast-nach-anonym', { status: 1, stdout: String(stillThere), stderr: '' });

console.log('befehl: node infra/check-broker.mjs');
console.log('broker: ngn-lab-broker');
console.log(`thema: ${topic}`);
console.log(`nutzlast_vor_neustart: ${before}`);
console.log(`nutzlast_nach_neustart: ${after}`);
console.log(`anonym_exit: ${anonymous.status}`);
console.log('ergebnis: bestanden');
