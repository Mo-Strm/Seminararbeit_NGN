import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const sdkImage = 'ngn-sdk-agent:1.5.5';
export const sdkVersion = '1.5.5';
let heldKey = '';

export function loadLocalKey() {
  if (heldKey) return true;
  let value = process.env.CURSOR_API_KEY || '';
  const file = path.join(repoRoot, 'env.local');
  if (!value && fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0 || trimmed.slice(0, eq).trim() !== 'CURSOR_API_KEY') continue;
      value = trimmed.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
    }
  }
  if (value) heldKey = value;
  delete process.env.CURSOR_API_KEY;
  return Boolean(heldKey);
}

export function sdkChildEnv(base = process.env) {
  loadLocalKey();
  const env = { ...base };
  delete env.CURSOR_API_KEY;
  if (heldKey) env.CURSOR_API_KEY = heldKey;
  return env;
}

export function redactText(text) {
  loadLocalKey();
  let out = String(text ?? '');
  if (heldKey) out = out.split(heldKey).join('[redacted]');
  return out;
}

export function treeHasSecret(dir) {
  loadLocalKey();
  if (!heldKey || !dir || !fs.existsSync(dir)) return false;
  const needle = Buffer.from(heldKey);
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    const file = path.join(dir, name);
    if (!fs.statSync(file).isFile()) continue;
    if (fs.readFileSync(file).includes(needle)) return true;
  }
  return false;
}

export function scrubTree(dir, extras = []) {
  loadLocalKey();
  const secrets = [heldKey, ...extras].filter((item) => item && String(item).length > 8);
  if (!dir || secrets.length === 0 || !fs.existsSync(dir)) return;
  const names = fs.readdirSync(dir, { recursive: true });
  for (const name of names) {
    const file = path.join(dir, name);
    if (!fs.statSync(file).isFile()) continue;
    let buf = fs.readFileSync(file);
    let changed = false;
    for (const secret of secrets) {
      const needle = Buffer.from(secret);
      if (!buf.includes(needle)) continue;
      const parts = [];
      let start = 0;
      let index = buf.indexOf(needle, start);
      while (index >= 0) {
        parts.push(buf.subarray(start, index));
        parts.push(Buffer.from('[redacted]'));
        start = index + needle.length;
        index = buf.indexOf(needle, start);
        changed = true;
      }
      parts.push(buf.subarray(start));
      buf = Buffer.concat(parts);
    }
    if (changed) fs.writeFileSync(file, buf);
  }
}

function imagePresent() {
  const result = spawnSync('docker', ['image', 'inspect', '--format', '{{.Id}}', sdkImage], { encoding: 'utf8' });
  return result.status === 0;
}

export function sdkGap() {
  const keyPresent = loadLocalKey();
  const steps = [];
  if (!keyPresent) steps.push('CURSOR_API_KEY fehlt');
  if (!imagePresent()) steps.push(`Image ${sdkImage} fehlt`);
  if (steps.length > 0) {
    return { status: 'offen', executor: 'sdk', step: steps.join('; '), sdkVersion: null, keyPresent };
  }
  return { status: 'bereit', executor: 'sdk', step: null, sdkVersion, keyPresent: true };
}

export function writeOpenSdkRun({ archive, id, task = 'cube-shake', model = 'composer-2.5', now = new Date().toISOString() }) {
  const gap = sdkGap();
  if (gap.status === 'bereit') return gap;
  const dir = path.join(archive, id);
  fs.mkdirSync(dir, { recursive: true });
  const manifest = {
    schemaVersion: 1,
    id,
    task,
    status: 'offen',
    createdAt: now,
    recording: 'testaufnahme',
    hardware: 'nicht ausgeführt',
    weighted: false,
    executor: 'sdk',
    model,
    sdkVersion: gap.sdkVersion,
    openStep: gap.step,
    scenariosNotStarted: ['demo-normal', 'demo-empty', 'demo-contradiction'],
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(path.join(dir, 'auftrag.md'), `# Auftrag ${id}\n\nSDK-Sitzungen nicht gestartet.\n${gap.step}\n`);
  const indexPath = path.join(archive, 'index.json');
  const index = fs.existsSync(indexPath)
    ? JSON.parse(fs.readFileSync(indexPath, 'utf8'))
    : { schemaVersion: 1, runs: [] };
  const previous = index.runs.find((run) => run.id === id) ?? {};
  const runs = index.runs.filter((run) => run.id !== id);
  runs.push({
    ...previous,
    id,
    task,
    status: 'offen',
    path: id,
    recording: 'testaufnahme',
    weighted: false,
    executor: 'sdk',
  });
  fs.writeFileSync(indexPath, `${JSON.stringify({ schemaVersion: 1, runs }, null, 2)}\n`);
  return { status: 'offen', step: gap.step, id };
}

