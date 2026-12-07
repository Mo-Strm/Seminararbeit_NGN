import fs from 'node:fs';
import path from 'node:path';

export function readRawEventsFromLog(text) {
  const events = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/topic 'ngn\/lab\/zigbee\/raw', payload '(\{.*\})'/);
    if (!match) continue;
    events.push(JSON.parse(match[1]));
  }
  return events;
}

export function eventsForWindow(events, openedAt) {
  return events.filter((event) => event.receivedAt >= openedAt);
}

export function newestLogFile(root) {
  if (!root || !fs.existsSync(root)) return null;
  let newest = null;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      const nested = newestLogFile(full);
      if (nested && (!newest || nested.mtime > newest.mtime)) newest = nested;
    } else if (entry.name === 'log.log') {
      const mtime = fs.statSync(full).mtimeMs;
      if (!newest || mtime > newest.mtime) newest = { file: full, mtime };
    }
  }
  return newest;
}
