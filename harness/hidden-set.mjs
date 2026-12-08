import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyCandidate } from '../runner/apply.mjs';

export async function scoreHiddenSet(revisionText, set) {
  const temp = path.join(os.tmpdir(), `ngn-hidden-${crypto.randomBytes(4).toString('hex')}.mjs`);
  fs.writeFileSync(temp, revisionText);
  const loaded = await import(pathToFileURL(temp).href);
  const cases = [];
  for (const item of set.cases) {
    const output = await applyCandidate(loaded.convert, item.message);
    const observed = output.map((entry) => entry?.action).filter(Boolean);
    cases.push({
      id: item.id,
      expected: item.expected,
      observed,
      verdict: JSON.stringify(observed) === JSON.stringify(item.expected) ? 'treffer' : 'abweichung',
    });
  }
  return { version: set.version, cases };
}
