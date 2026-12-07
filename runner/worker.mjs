import { pathToFileURL } from 'node:url';
import { applyCandidate } from './apply.mjs';

const candidatePath = process.argv[2];
const raw = await new Promise((resolve, reject) => {
  const chunks = [];
  process.stdin.on('data', (chunk) => chunks.push(chunk));
  process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  process.stdin.on('error', reject);
});

const message = JSON.parse(raw);
const loaded = await import(pathToFileURL(candidatePath).href);
const output = await applyCandidate(loaded.convert, message);
process.stdout.write(`${JSON.stringify(output)}\n`);
