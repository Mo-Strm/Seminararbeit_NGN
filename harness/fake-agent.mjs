export async function runFakeAgent({ url, token, workDir, signal }) {
  if (signal?.aborted) throw new Error('budget');
  const init = await post(url, token, {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'fake', version: '0' } },
  });
  const session = init.headers.get('mcp-session-id');
  async function call(name, arguments_) {
    if (signal?.aborted) throw new Error('budget');
    const response = await post(url, token, {
      jsonrpc: '2.0',
      id: name,
      method: 'tools/call',
      params: { name, arguments: arguments_ },
    }, session);
    const body = response.body;
    if (body.result?.isError) throw new Error('werkzeug');
    return JSON.parse(body.result.content[0].text);
  }
  const task = await call('get_task', {});
  const gesture = task.task.match(/Handlung:\s*(\S+)/)?.[1];
  const requested = await call('request_gesture', {
    gesture,
    instruction: `Handlung ${gesture}`,
    requestId: `req-${gesture}`,
  });
  const seen = await call('read_trial', { trialId: requested.trialId });
  const codes = [...new Set((seen.messages ?? []).map((message) => message.data?.code).filter(Boolean))];
  const source = codes.length === 1
    ? [
      'export function convert(message) {',
      '  if (message?.cluster !== "demoInput") return;',
      `  if (message.data?.code !== ${JSON.stringify(codes[0])}) return;`,
      `  return { action: ${JSON.stringify(gesture)} };`,
      '}',
      '',
    ].join('\n')
    : 'export function convert() {\n  return undefined;\n}\n';
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  writeFileSync(join(workDir, 'candidate.mjs'), source);
  await call('activate_candidate', {});
  await call('read_trial', { trialId: requested.trialId });
  await call('submit_candidate', {
    description: 'Automatischer Prüflauf ohne Modell.',
    limitations: 'Kein SDK-Lauf und keine Hardware.',
  });
  return { trialId: requested.trialId };
}

async function post(url, token, body, session) {
  const headers = {
    'content-type': 'application/json',
    authorization: `Bearer ${token}`,
  };
  if (session) headers['mcp-session-id'] = session;
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await response.text();
  return { headers: response.headers, body: text ? JSON.parse(text) : null, status: response.status };
}
