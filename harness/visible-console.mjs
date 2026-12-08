import { spawn } from 'node:child_process';

export function shouldOpenVisibleConsole(env = process.env, platform = process.platform, source) {
  return platform === 'win32' && env.NGN_VISIBLE_CONSOLE !== '1' && source === 'hardware';
}

export function visibleConsoleScript({ cwd, execPath, argv }) {
  const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
  return [
    `$env:NGN_VISIBLE_CONSOLE='1'`,
    `Set-Location ${quote(cwd)}`,
    `& ${quote(execPath)} ${argv.map(quote).join(' ')}`,
  ].join('; ');
}

export function openVisibleConsole({ cwd, execPath, argv }) {
  const child = spawn('cmd.exe', [
    '/c', 'start', 'NGN Hardwarepilot',
    'powershell.exe', '-NoExit', '-NoProfile', '-Command',
    visibleConsoleScript({ cwd, execPath, argv }),
  ], {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();
}
