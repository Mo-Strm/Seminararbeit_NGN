import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { redactText, sdkChildEnv, sdkImage, scrubTree } from './sdk-agent.mjs';
import { closeLiveSessions, startConverterQueue } from '../runner/session.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mountPath = (value) => path.resolve(value).replaceAll('\\', '/');
const allowPath = path.join(repoRoot, 'infra', 'sdk-agent', 'allow-hosts.json');
const proxyFile = path.join(repoRoot, 'infra', 'sdk-agent', 'proxy.mjs');
const probeFile = path.join(repoRoot, 'infra', 'sdk-agent', 'probe-net.mjs');
const entryFile = path.join(repoRoot, 'infra', 'sdk-agent', 'entry.mjs');

export const sdkPreamble = [
  'Bearbeite nur candidate.mjs in diesem Ordner.',
  'Nutze die MCP-Werkzeuge dieses Laufs: get_task, request_gesture, read_trial, activate_candidate, submit_candidate.',
  'Fordere die genannte Handlung an, lies das Fenster, aktiviere die Datei und gib die Version ab.',
  '',
].join('\n');

export function readAllowHosts() {
  if (!fs.existsSync(allowPath)) return [];
  const parsed = JSON.parse(fs.readFileSync(allowPath, 'utf8'));
  return (parsed.hosts || []).map((host) => String(host).trim().toLowerCase()).filter(Boolean);
}

export function ensureSdkNetwork() {
  const inspect = spawnSync('docker', ['network', 'inspect', 'ngn-sdk-int'], { stdio: 'ignore' });
  if (inspect.status === 0) return;
  const created = spawnSync('docker', ['network', 'create', '--internal', 'ngn-sdk-int'], { encoding: 'utf8' });
  if (created.status !== 0) throw new Error(redactText(created.stderr || 'netz').slice(0, 400));
}

function dockerEnv() {
  const env = { ...process.env };
  delete env.CURSOR_API_KEY;
  return env;
}

export function startMcpContainer({ archiveDir, workDir, token, runId, scenario, logFile = null }) {
  ensureSdkNetwork();
  const name = `ngn-sdk-mcp-${crypto.randomBytes(3).toString('hex')}`;
  const entry = path.join(repoRoot, 'infra', 'sdk-agent', 'mcp-entry.mjs');
  const env = dockerEnv();
  env.MCP_TOKEN = token;
  const args = [
    'run', '-d', '--name', name,
    '--network', 'ngn-sdk-int',
    '--network-alias', 'sdk-mcp',
    '--cap-drop', 'ALL',
    '--user', 'node',
    '-e', 'MCP_TOKEN',
    '-e', `RUN_ID=${runId}`,
    '-e', `SCENARIO=${scenario ?? ''}`,
    '-e', 'CONVERTER_QUEUE=/archive/converter-queue',
    ...(logFile ? ['-e', `LOG_FILE=/zigbee-log/${path.relative(path.join(repoRoot, 'infra', 'zigbee2mqtt', 'data', 'log'), logFile).replaceAll('\\', '/')}`] : []),
    ...(logFile ? ['-v', `${mountPath(path.join(repoRoot, 'infra', 'zigbee2mqtt', 'data', 'log'))}:/zigbee-log:ro`] : []),
    '-v', `${mountPath(path.join(repoRoot, 'harness'))}:/opt/repo/harness:ro`,
    '-v', `${mountPath(path.join(repoRoot, 'runner'))}:/opt/repo/runner:ro`,
    '-v', `${mountPath(archiveDir)}:/archive`,
    '-v', `${mountPath(workDir)}:/work`,
    '-v', `${entry.replaceAll('\\', '/')}:/opt/mcp-entry.mjs:ro`,
    'node:22-bookworm',
    'node', '/opt/mcp-entry.mjs',
  ];
  const started = spawnSync('docker', args, { encoding: 'utf8', env });
  if (started.status !== 0) throw new Error(redactText(started.stderr || 'mcp').slice(0, 400));
  return {
    name,
    stop() {
      spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' });
    },
    logs() {
      const out = spawnSync('docker', ['logs', name], { encoding: 'utf8' });
      return redactText(`${out.stdout || ''}${out.stderr || ''}`);
    },
  };
}

export function startSdkProxy({ allowHosts, mcpPort }) {
  ensureSdkNetwork();
  const name = `ngn-sdk-proxy-${crypto.randomBytes(3).toString('hex')}`;
  const args = [
    'run', '-d', '--name', name,
    '--network', 'bridge',
    '--cap-drop', 'ALL',
    '--user', 'node',
    '-e', `ALLOW_HOSTS=${allowHosts.join(',')}`,
    '-e', `MCP_TARGET=host.docker.internal:${mcpPort}`,
    '-e', 'MCP_LISTEN=8080',
    '-v', `${proxyFile.replaceAll('\\', '/')}:/opt/proxy.mjs:ro`,
    'node:22-bookworm',
    'node', '/opt/proxy.mjs',
  ];
  const started = spawnSync('docker', args, { encoding: 'utf8', env: dockerEnv() });
  if (started.status !== 0) throw new Error(redactText(started.stderr || 'proxy').slice(0, 400));
  const linked = spawnSync('docker', ['network', 'connect', '--alias', 'sdk-proxy', 'ngn-sdk-int', name], { encoding: 'utf8' });
  if (linked.status !== 0) {
    spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' });
    throw new Error(redactText(linked.stderr || 'alias').slice(0, 400));
  }
  return {
    name,
    stop() {
      spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' });
    },
    logs() {
      const out = spawnSync('docker', ['logs', name], { encoding: 'utf8' });
      return redactText(`${out.stdout || ''}${out.stderr || ''}`);
    },
  };
}

function dockerText(args, { env, timeout = 20000 } = {}) {
  const clean = { ...(env || process.env) };
  delete clean.CURSOR_API_KEY;
  return spawnSync('docker', args, { encoding: 'utf8', env: clean, timeout });
}

export function probeSdkImport() {
  const result = dockerText([
    'run', '--rm', '--network', 'none', '--cap-drop', 'ALL', '--user', 'node',
    sdkImage, 'node', '/opt/agent/import-check.mjs',
  ]);
  if (result.status !== 0) throw new Error(redactText(result.stderr || result.stdout || 'import').slice(0, 400));
  return JSON.parse(result.stdout);
}

export function imageEnv() {
  const result = dockerText(['image', 'inspect', '--format', '{{json .Config.Env}}', sdkImage]);
  if (result.status !== 0) throw new Error('image');
  return result.stdout;
}

export async function probeSdkEgress() {
  ensureSdkNetwork();
  const stubName = `ngn-sdk-stub-${crypto.randomBytes(3).toString('hex')}`;
  const stub = spawnSync('docker', [
    'run', '-d', '--name', stubName,
    '--network', 'ngn-sdk-int',
    '--network-alias', 'sdk-mcp',
    '--cap-drop', 'ALL',
    '--user', 'node',
    'node:22-bookworm',
    'node', '-e',
    "import http from 'node:http'; http.createServer((req,res)=>{res.end('mcp-ok');}).listen(8080,'0.0.0.0');",
  ], { encoding: 'utf8', env: dockerEnv() });
  if (stub.status !== 0) throw new Error(redactText(stub.stderr || 'stub').slice(0, 400));
  const proxy = startSdkProxy({ allowHosts: readAllowHosts(), mcpPort: 9 });
  try {
    const result = dockerText([
      'run', '--rm',
      '--network', 'ngn-sdk-int',
      '--cap-drop', 'ALL',
      '--user', 'node',
      '-e', 'HTTPS_PROXY=http://sdk-proxy:8888',
      '-e', 'HTTP_PROXY=http://sdk-proxy:8888',
      '-e', 'NO_PROXY=sdk-mcp,sdk-proxy',
      '-e', 'NODE_USE_ENV_PROXY=1',
      '-e', `CURSOR_HOSTS=${readAllowHosts().join(',')}`,
      '-v', `${probeFile.replaceAll('\\', '/')}:/opt/agent/probe-net.mjs:ro`,
      sdkImage,
      'node', '/opt/agent/probe-net.mjs',
    ], { timeout: 40000 });
    if (result.status !== 0) throw new Error(redactText(result.stderr || result.stdout || 'egress').slice(0, 500));
    const report = JSON.parse(result.stdout);
    report.proxy = redactText(proxy.logs()).trim().split(/\r?\n/).filter(Boolean).map((line) => {
      try { return JSON.parse(line); } catch { return { line: line.slice(0, 160) }; }
    });
    return report;
  } finally {
    proxy.stop();
    spawnSync('docker', ['rm', '-f', stubName], { stdio: 'ignore' });
  }
}

export function runSdkContainer({ token, workDir, storeDir, signal, model = 'composer-2.5', archiveDir = null }) {
  const manifest = JSON.parse(fs.readFileSync(path.join(archiveDir, 'manifest.json'), 'utf8'));
  const stopQueue = startConverterQueue({
    queueDir: path.join(archiveDir, 'converter-queue'),
    archiveDir,
  });
  const mcp = startMcpContainer({
    archiveDir,
    workDir,
    token,
    runId: manifest.id,
    scenario: manifest.scenario,
    logFile: manifest.logFile ?? null,
  });
  const proxy = startSdkProxy({ allowHosts: readAllowHosts(), mcpPort: 9 });
  const name = `ngn-sdk-run-${crypto.randomBytes(3).toString('hex')}`;
  const blockedHosts = [
    'github.com',
    'www.github.com',
    'api.github.com',
    'raw.githubusercontent.com',
    'objects.githubusercontent.com',
    'codeload.github.com',
    'gist.githubusercontent.com',
  ];
  const args = [
    'create', '--name', name,
    '--network', 'ngn-sdk-int',
    '--cap-drop', 'ALL',
    '--user', 'node',
    ...blockedHosts.flatMap((host) => ['--add-host', `${host}:0.0.0.0`]),
    '-e', 'CURSOR_API_KEY',
    '-e', 'MCP_TOKEN',
    '-e', 'MCP_URL=http://sdk-mcp:8080/mcp',
    '-e', 'NODE_USE_ENV_PROXY=0',
    '-e', `AGENT_MODEL=${model}`,
    '-v', `${mountPath(workDir)}:/work`,
    '-v', `${mountPath(storeDir)}:/sdk-store`,
    '-v', `${mountPath(entryFile)}:/opt/agent/entry.mjs:ro`,
    sdkImage,
    'node', '/opt/agent/entry.mjs',
  ];
  const created = spawnSync('docker', args, {
    encoding: 'utf8',
    env: sdkChildEnv({ ...process.env, MCP_TOKEN: token }),
  });
  if (created.status !== 0) {
    stopQueue();
    closeLiveSessions(archiveDir);
    proxy.stop();
    mcp.stop();
    throw new Error(redactText(created.stderr || 'container').slice(0, 400));
  }
  const linked = spawnSync('docker', ['network', 'connect', 'bridge', name], { encoding: 'utf8' });
  if (linked.status !== 0) {
    spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' });
    stopQueue();
    closeLiveSessions(archiveDir);
    proxy.stop();
    mcp.stop();
    throw new Error(redactText(linked.stderr || 'bridge').slice(0, 400));
  }
  return new Promise((resolve, reject) => {
    const child = spawn('docker', ['start', '-a', name], {
      env: sdkChildEnv({ ...process.env, MCP_TOKEN: token }),
    });
    let stderr = '';
    let stdout = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    const stop = () => {
      spawn('docker', ['rm', '-f', name], { stdio: 'ignore' });
    };
    const onAbort = () => stop();
    signal?.addEventListener('abort', onAbort);
    child.on('close', (code) => {
      signal?.removeEventListener('abort', onAbort);
      const logs = redactText(proxy.logs()).replaceAll(token, '[redacted]');
      const streamFile = path.join(workDir, 'sdk-stream.jsonl');
      if (archiveDir && fs.existsSync(streamFile)) {
        fs.copyFileSync(streamFile, path.join(archiveDir, 'sdk-stream.jsonl'));
      }
      if (archiveDir) fs.writeFileSync(path.join(archiveDir, 'netz.jsonl'), logs);
      scrubTree(archiveDir, [token]);
      scrubTree(workDir, [token]);
      scrubTree(storeDir, [token]);
      spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' });
      stopQueue();
      closeLiveSessions(archiveDir);
      proxy.stop();
      mcp.stop();
      if (signal?.aborted) {
        reject(new Error('budget'));
        return;
      }
      if (code !== 0) reject(new Error(redactText(stderr || stdout || 'container').replaceAll(token, '[redacted]').slice(0, 500)));
      else resolve(redactText(stdout).replaceAll(token, '[redacted]'));
    });
  });
}
