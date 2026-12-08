import assert from 'node:assert/strict';
import { shouldOpenVisibleConsole, visibleConsoleScript } from '../harness/visible-console.mjs';

assert.equal(shouldOpenVisibleConsole({ NGN_VISIBLE_CONSOLE: '1' }, 'win32', 'hardware'), false);
assert.equal(shouldOpenVisibleConsole({}, 'linux', 'hardware'), false);
assert.equal(shouldOpenVisibleConsole({}, 'win32', 'scenario'), false);
assert.equal(shouldOpenVisibleConsole({}, 'win32', 'hardware'), true);

const script = visibleConsoleScript({
  cwd: 'C:\\lab',
  execPath: 'C:\\node.exe',
  argv: ['harness/lab.mjs', 'agent', '--source', 'hardware'],
});
assert.match(script, /NGN_VISIBLE_CONSOLE='1'/);
assert.match(script, /Set-Location 'C:\\lab'/);
assert.match(script, /& 'C:\\node.exe' 'harness\/lab.mjs' 'agent' '--source' 'hardware'/);
