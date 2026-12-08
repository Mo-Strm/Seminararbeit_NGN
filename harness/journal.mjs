import fs from 'node:fs';
import path from 'node:path';

const secretKey = /authorization|token|password|secret/i;

export function sanitize(value) {
  if (Array.isArray(value)) return value.map((item) => sanitize(item));
  if (!value || typeof value !== 'object') return value;
  const copy = {};
  for (const [key, item] of Object.entries(value)) {
    if (secretKey.test(key)) continue;
    copy[key] = sanitize(item);
  }
  return copy;
}

export function readEvents(dir) {
  const file = path.join(dir, 'events.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

export function appendEvent(dir, event) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'events.jsonl');
  const previous = readEvents(dir);
  const number = previous.length + 1;
  const { at, ...rest } = event;
  const record = sanitize({
    schemaVersion: 1,
    ...rest,
    at: at ?? new Date().toISOString(),
    eventId: `e-${String(number).padStart(4, '0')}`,
  });
  fs.appendFileSync(file, `${JSON.stringify(record)}\n`);
  return record;
}

export function syncRun(liveDir, archiveDir) {
  if (!liveDir || !archiveDir || !fs.existsSync(liveDir)) return;
  fs.mkdirSync(archiveDir, { recursive: true });
  for (const name of ['events.jsonl', 'operator.jsonl', 'run-state.json']) {
    const source = path.join(liveDir, name);
    if (fs.existsSync(source)) fs.copyFileSync(source, path.join(archiveDir, name));
  }
  for (const folder of ['trials', 'revisions']) {
    const source = path.join(liveDir, folder);
    if (!fs.existsSync(source)) continue;
    fs.cpSync(source, path.join(archiveDir, folder), { recursive: true });
  }
}
