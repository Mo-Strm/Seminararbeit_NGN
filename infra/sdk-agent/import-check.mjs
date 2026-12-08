import fs from 'node:fs';

if (process.env.CURSOR_API_KEY) {
  process.stdout.write('key-present\n');
  process.exit(1);
}
const installed = JSON.parse(fs.readFileSync('/opt/agent/node_modules/@cursor/sdk/package.json', 'utf8'));
const sdk = await import('@cursor/sdk');
process.stdout.write(`${JSON.stringify({
  version: installed.version,
  agent: typeof sdk.Agent,
  store: typeof sdk.JsonlLocalAgentStore,
})}\n`);
