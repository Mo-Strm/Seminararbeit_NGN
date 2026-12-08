import assert from 'node:assert/strict';
import { announceWindows } from '../harness/windows.mjs';

const seen = new Set();
const lines = [];
const write = (line) => lines.push(line);
announceWindows([{
  trialId: 't-offen',
  status: 'pending',
  gesture: 'shake',
  openedAt: '2026-12-08T03:10:00.000Z',
}], seen, write);
announceWindows([{
  trialId: 't-offen',
  status: 'pending',
  gesture: 'shake',
  openedAt: '2026-12-08T03:10:00.000Z',
}], seen, write);
announceWindows([{
  trialId: 't-offen',
  status: 'complete',
  gesture: 'shake',
  openedAt: '2026-12-08T03:10:00.000Z',
}], seen, write);
assert.deepEqual(lines, [
  'FENSTER OFFEN t-offen Geste shake seit 2026-12-08T03:10:00.000Z\n',
  'FENSTER ZU t-offen Status complete\n',
]);
