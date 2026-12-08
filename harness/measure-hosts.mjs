import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { redactText, sdkChildEnv, sdkImage } from './sdk-agent.mjs';
import { readAllowHosts, startSdkProxy } from './sdk-run.mjs';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'infra', 'sdk-agent', 'connect-check.mjs');
const proxy = startSdkProxy({ allowHosts: readAllowHosts(), mcpPort: 9 });
const child = spawn('docker', [
  'run', '--rm',
  '--network', 'ngn-sdk-int',
  '--cap-drop', 'ALL',
  '--user', 'node',
  '-e', 'CURSOR_API_KEY',
  '-e', 'HTTPS_PROXY=http://sdk-proxy:8888',
  '-e', 'HTTP_PROXY=http://sdk-proxy:8888',
  '-e', 'NODE_USE_ENV_PROXY=1',
  '-v', `${script.replaceAll('\\', '/')}:/opt/agent/connect-check.mjs:ro`,
  sdkImage,
  'node', '/opt/agent/connect-check.mjs',
], { env: sdkChildEnv() });
let out = '';
let err = '';
child.stdout.on('data', (chunk) => { out += chunk; });
child.stderr.on('data', (chunk) => { err += chunk; });
child.on('close', (code) => {
  const logs = redactText(proxy.logs());
  proxy.stop();
  process.stdout.write(`code ${code}\n`);
  process.stdout.write(redactText(out));
  process.stdout.write(redactText(err).slice(0, 800));
  process.stdout.write('\n---\n');
  process.stdout.write(logs);
});
