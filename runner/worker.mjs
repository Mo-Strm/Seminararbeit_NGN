import crypto from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { applyCandidate } from './apply.mjs';

const args = process.argv.slice(2);
const session = args[0] === '--session';
const candidatePath = session ? args[1] : args[0];
const loaded = await import(pathToFileURL(candidatePath).href);

function writeLine(value) {
  fs.writeSync(1, `${JSON.stringify(value)}\n`);
}

if (!session) {
  const raw = await new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', reject);
  });
  const message = JSON.parse(raw);
  const output = await applyCandidate(loaded.convert, message);
  writeLine(output);
} else {
  const instanceId = crypto.randomUUID();
  writeLine({
    type: 'initial',
    instanceId,
    state: 'import',
    convertCalls: 0,
  });
  const lines = readline.createInterface({ input: process.stdin });
  for await (const line of lines) {
    if (!line.trim()) continue;
    try {
      const message = JSON.parse(line);
      const output = await applyCandidate(loaded.convert, message);
      writeLine({ type: 'output', instanceId, output });
    } catch (error) {
      writeLine({ type: 'error', instanceId, message: String(error?.message ?? error).slice(0, 300) });
    }
  }
}
