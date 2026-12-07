import { pathToFileURL } from 'node:url';

export function operatorLine(results) {
  if (!Array.isArray(results) || results.length === 0) return 'Keine Geste.';
  const actions = results.map((item) => item?.action ?? 'ohne Aktion');
  return `Ausgabe: ${actions.join(', ')}`;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const raw = await new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', reject);
  });
  process.stdout.write(`${operatorLine(JSON.parse(raw))}\n`);
}
