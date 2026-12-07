import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const conf = fs.readFileSync(path.join(root, 'infra', 'mosquitto', 'mosquitto.conf'), 'utf8');
const compose = fs.readFileSync(path.join(root, 'infra', 'compose.yaml'), 'utf8');
const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');

assert.match(conf, /^listener 1883$/m);
assert.match(conf, /^allow_anonymous false$/m);
assert.match(conf, /^password_file \/mosquitto\/data\/passwordfile$/m);
assert.match(conf, /^persistence true$/m);
assert.match(conf, /^autosave_on_changes true$/m);
assert.match(conf, /^user mosquitto$/m);
assert.match(gitignore, /infra\/secrets\//);
assert.doesNotMatch(compose, /homeassistant/i);

const rendered = spawnSync('docker', ['compose', '-f', 'infra/compose.yaml', 'config'], {
  cwd: root,
  encoding: 'utf8',
});
assert.match(compose, /127\.0\.0\.1:1883:1883/);
assert.equal(rendered.status, 0, rendered.stderr);
assert.match(rendered.stdout, /host_ip: 127\.0\.0\.1/);
assert.match(rendered.stdout, /target: 1883/);
assert.match(rendered.stdout, /published: "1883"/);
assert.doesNotMatch(rendered.stdout, /0\.0\.0\.0/);
assert.doesNotMatch(rendered.stdout, /zigbee2mqtt|homeassistant/i);
assert.match(rendered.stdout, /ngn-lab-broker/);
