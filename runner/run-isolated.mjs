import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const image = 'node:22-bookworm';

export function isolatedDockerArgs({ image: dockerImage, workerDir, candidatePath }) {
  const worker = workerDir.replaceAll('\\', '/');
  const candidate = candidatePath.replaceAll('\\', '/');
  return [
    'run', '--rm', '-i',
    '--network', 'none',
    '--user', 'node',
    '--read-only',
    '--tmpfs', '/tmp',
    '--cap-drop', 'ALL',
    '-v', `${worker}/worker.mjs:/opt/runner/worker.mjs:ro`,
    '-v', `${worker}/apply.mjs:/opt/runner/apply.mjs:ro`,
    '-v', `${candidate}:/opt/runner/candidate.mjs:ro`,
    dockerImage,
    'node', '/opt/runner/worker.mjs', '/opt/runner/candidate.mjs',
  ];
}

const candidateArg = process.argv[2];
if (candidateArg && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const candidatePath = path.resolve(root, candidateArg);
  const workerDir = path.resolve(root, 'runner');
  const result = spawnSync('docker', isolatedDockerArgs({
    image,
    workerDir,
    candidatePath,
  }), {
    cwd: root,
    input: await new Promise((resolve, reject) => {
      const chunks = [];
      process.stdin.on('data', (chunk) => chunks.push(chunk));
      process.stdin.on('end', () => resolve(Buffer.concat(chunks)));
      process.stdin.on('error', reject);
    }),
    encoding: 'utf8',
  });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  process.exit(result.status ?? 1);
}
