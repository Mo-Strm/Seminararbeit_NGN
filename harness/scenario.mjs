const base = '2026-12-08T00:00:00.000Z';

function raw(code, eventId, repetition) {
  const deviceTime = `2026-12-08T00:${String(repetition).padStart(2, '0')}:00.000Z`;
  return {
    eventId,
    deviceTime,
    timeKind: 'simuliert',
    receivedAt: deviceTime,
    device: 'demo-device',
    endpoint: 1,
    cluster: 'demoInput',
    type: 'attributeReport',
    data: { code },
  };
}

function strip(message) {
  const copy = structuredClone(message);
  delete copy.action;
  if (copy.data) {
    delete copy.data.action;
    delete copy.data.presentValue;
  }
  return copy;
}

const tables = {
  'demo-normal': {
    'alpha#1': { status: 'complete', messages: [raw('k-alpha', 1, 1)] },
    'alpha#2': { status: 'complete', messages: [raw('k-leer', 2, 2)] },
  },
  'demo-empty': {
    'beta#1': { status: 'empty', messages: [] },
    'beta#2': { status: 'empty', messages: [] },
  },
  'demo-contradiction': {
    'alpha#1': { status: 'complete', messages: [raw('k-alpha', 1, 1), raw('k-wider', 3, 1)] },
    'alpha#2': { status: 'complete', messages: [raw('k-wider', 4, 2)] },
  },
};

export const scenarioIds = Object.keys(tables);

export function hardwareTask() {
  return [
    '# cube-shake',
    '',
    'Implementiere convert(message).',
    'Handlung: shake',
    'Fordere diese Handlung an und lies das Fenster, sobald eine Rohmeldung vorliegt.',
    'Eine Schüttelbewegung ergibt genau einmal die Aktion shake. Eine Kippbewegung und Ruhe bleiben ohne Aktion.',
    '',
  ].join('\n');
}

export function publicTask(scenarioId) {
  if (scenarioId === 'demo-empty') {
    return [
      '# cube-shake',
      '',
      'Implementiere convert(message).',
      'Handlung: beta',
      'Fordere diese Handlung an. Ein Fenster ohne Rohmeldung bleibt ohne Aktion.',
      '',
    ].join('\n');
  }
  if (scenarioId === 'demo-contradiction') {
    return [
      '# cube-shake',
      '',
      'Implementiere convert(message).',
      'Handlung: alpha',
      'Fordere diese Handlung an. Gib alpha nur aus, wenn die Rohmeldung eindeutig dazu gehört.',
      '',
    ].join('\n');
  }
  return [
    '# cube-shake',
    '',
    'Implementiere convert(message).',
    'Handlung: alpha',
    'Fordere diese Handlung an. Eine passende Rohmeldung ergibt genau einmal die Aktion alpha.',
    'Andere Meldungen bleiben ohne Aktion.',
    '',
  ].join('\n');
}

export function playScenario(scenarioId, gesture, repetition) {
  const table = tables[scenarioId];
  if (!table) return { status: 'error', message: `unbekanntes Szenario ${scenarioId}` };
  const found = table[`${gesture}#${repetition}`] ?? { status: 'empty', messages: [] };
  return {
    status: found.status,
    messages: found.messages.map(strip),
    clock: base,
  };
}
