import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grantedTools } from './agent-container.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function sdkGap() {
  const keyPresent = Boolean(process.env.CURSOR_API_KEY);
  const packagePath = path.join(repoRoot, 'node_modules', '@cursor', 'sdk', 'package.json');
  let sdkVersion = null;
  if (fs.existsSync(packagePath)) {
    sdkVersion = JSON.parse(fs.readFileSync(packagePath, 'utf8')).version ?? null;
  }
  const steps = [];
  if (!keyPresent) steps.push('CURSOR_API_KEY fehlt');
  if (!sdkVersion) steps.push('Paket @cursor/sdk ist nicht installiert');
  if (steps.length > 0) {
    return { status: 'offen', executor: 'sdk', step: steps.join('; '), sdkVersion, keyPresent };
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

export async function createFreshSdkAgent({
  model = 'composer-2.5',
  cwd,
  storeDir,
  mcpUrl,
  mcpToken,
}) {
  const sdk = await import('@cursor/sdk');
  const store = new sdk.JsonlLocalAgentStore(storeDir);
  const agent = await sdk.Agent.create({
    apiKey: process.env.CURSOR_API_KEY,
    model: { id: model },
    tools: grantedTools,
    local: {
      cwd,
      settingSources: [],
      sandboxOptions: { enabled: true },
      store,
    },
    mcpServers: {
      'zigbee-lab': {
        type: 'http',
        url: mcpUrl,
        headers: { Authorization: `Bearer ${mcpToken}` },
      },
    },
  });
  return { agent, sdkVersion: sdkGap().sdkVersion };
}
