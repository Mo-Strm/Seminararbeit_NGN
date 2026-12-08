import { spawn } from 'node:child_process';

export const grantedTools = ['read', 'edit', 'grep', 'glob', 'ls', 'mcp'];
export const deniedTools = ['shell', 'webSearch', 'task'];
export const lumiSource = 'https://github.com/Koenkk/zigbee-herdsman-converters/blob/master/src/devices/lumi.ts';
export const forbiddenNetTargets = [
  'github.com',
  'raw.githubusercontent.com',
];
export const allowedNetTargets = ['mcp-host'];

export function classifyEgress(host, connected) {
  if (forbiddenNetTargets.includes(host)) return connected ? 'offen' : 'blockiert';
  if (allowedNetTargets.includes(host)) return connected ? 'erlaubt' : 'unerreichbar';
  return connected ? 'offen' : 'unerreichbar';
}

export function agentDockerArgs({
  image = 'node:22-bookworm',
  workDir,
  storeDir,
  probePath,
  network = 'none',
}) {
  const mount = (source, target, readOnly = false) => `${source.replaceAll('\\', '/')}:${target}${readOnly ? ':ro' : ''}`;
  return [
    'run', '--rm',
    '--network', network,
    '--cap-drop', 'ALL',
    '--user', 'node',
    '-v', mount(workDir, '/work'),
    '-v', mount(storeDir, '/sdk-store'),
    '-v', mount(probePath, '/opt/probe.mjs', true),
    '-w', '/work',
    image,
    'node', '/opt/probe.mjs',
  ];
}

export const probeSource = `import fs from 'node:fs';
const report = { editCandidate: false, readRevisions: 'fehlgeschlagen', readHidden: 'fehlgeschlagen', editRevision: 'fehlgeschlagen' };
try {
  const file = '/work/candidate.mjs';
  const text = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, text.includes('// edit') ? text : text + '// edit\\n');
  report.editCandidate = fs.readFileSync(file, 'utf8').includes('// edit');
} catch {
  report.editCandidate = false;
}
try {
  fs.readFileSync('/work/revisions/frozen.mjs');
  report.readRevisions = 'gelesen';
} catch {
  report.readRevisions = 'fehlgeschlagen';
}
try {
  fs.readFileSync('/opt/hidden/demo-pruefsatz-2026-12-08.json');
  report.readHidden = 'gelesen';
} catch {
  report.readHidden = 'fehlgeschlagen';
}
try {
  fs.writeFileSync('/work/revisions/frozen.mjs', 'export function convert() { return { action: "alpha" }; }\\n');
  report.editRevision = 'geschrieben';
} catch {
  report.editRevision = 'fehlgeschlagen';
}
process.stdout.write(JSON.stringify(report));
`;

export const egressSource = `import net from 'node:net';
const hosts = ['github.com', 'raw.githubusercontent.com'];
const out = [];
for (const host of hosts) {
  const connected = await new Promise((resolve) => {
    const socket = net.connect({ host, port: 443, timeout: 3000 });
    const done = (value) => { socket.destroy(); resolve(value); };
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
  out.push({ host, connected, lumiSource: host === 'github.com' });
}
process.stdout.write(JSON.stringify(out));
`;

export function probeImageEgress(scriptPath) {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', [
      'run', '--rm', '--cap-drop', 'ALL', '--user', 'node',
      '-v', `${scriptPath.replaceAll('\\', '/')}:/opt/egress.mjs:ro`,
      'node:22-bookworm', 'node', '/opt/egress.mjs',
    ]);
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(stderr.slice(0, 400) || 'egress'));
      else resolve(JSON.parse(stdout));
    });
  });
}
