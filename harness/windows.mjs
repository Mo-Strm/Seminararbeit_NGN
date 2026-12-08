import fs from 'node:fs';
import path from 'node:path';

export function announceWindows(trials, seen, write) {
  for (const trial of trials) {
    const openKey = `offen:${trial.trialId}`;
    const closeKey = `zu:${trial.trialId}`;
    if (trial.status === 'pending' && !seen.has(openKey)) {
      seen.add(openKey);
      write(`FENSTER OFFEN ${trial.trialId} Geste ${trial.gesture ?? 'ohne'} seit ${trial.openedAt}\n`);
    }
    if (trial.status !== 'pending' && seen.has(openKey) && !seen.has(closeKey)) {
      seen.add(closeKey);
      write(`FENSTER ZU ${trial.trialId} Status ${trial.status}\n`);
    }
  }
}

export function watchWindows(archiveDir, write = (line) => process.stdout.write(line)) {
  const seen = new Set();
  const timer = setInterval(() => {
    const folder = path.join(archiveDir, 'trials');
    if (!fs.existsSync(folder)) return;
    const trials = fs.readdirSync(folder)
      .filter((name) => name.endsWith('.json'))
      .map((name) => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')));
    announceWindows(trials, seen, write);
  }, 400);
  return () => clearInterval(timer);
}
