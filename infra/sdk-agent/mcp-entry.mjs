import { createLabMcpServer } from '/opt/repo/harness/mcp.mjs';

const server = createLabMcpServer({
  runDir: '/archive',
  workDir: '/work',
  token: process.env.MCP_TOKEN,
  runId: process.env.RUN_ID,
  scenarioId: process.env.SCENARIO || null,
  logFile: process.env.LOG_FILE || null,
  exposeConfig: false,
});
server.listen(8080, '0.0.0.0');
process.stdout.write('mcp-listen\n');
