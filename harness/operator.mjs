import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyCandidate } from '../runner/apply.mjs';
import { operatorLine } from '../runner/operator-line.mjs';
import { appendEvent, readEvents, syncRun } from './journal.mjs';

const failedVerdicts = new Set(['fehlalarm', 'auslassung', 'duplikat']);

export function scoreTrial(trial) {
  const observed = (trial.output ?? []).map((item) => item?.action).filter(Boolean);
  if (trial.status === 'pending') {
    return { status: 'ausstehend', verdict: null, expected: null, observed, reason: 'Fenster nicht abgeschlossen' };
  }
  if (trial.status === 'empty' || ((trial.messages ?? []).length === 0 && trial.status !== 'complete')) {
    return { status: 'leer', verdict: 'leer', expected: [], observed, reason: 'keine Rohmeldung' };
  }
  if ((trial.messages ?? []).length === 0) {
    return { status: 'leer', verdict: 'leer', expected: [], observed, reason: 'keine Rohmeldung' };
  }
  const expected = expectedActions(trial.gesture);
  if (!expected) {
    return {
      status: 'ungeklaert',
      verdict: null,
      expected: null,
      observed,
      reason: `Geste ${trial.gesture ?? 'fehlt'} ohne Kriterium`,
    };
  }
  const shakes = observed.filter((action) => action === 'shake');
  if (expected.length === 1) {
    if (shakes.length === 1 && observed.length === 1) {
      return { status: 'bewertet', verdict: 'treffer', expected, observed };
    }
    if (shakes.length === 0) return { status: 'bewertet', verdict: 'auslassung', expected, observed };
    if (shakes.length > 1) return { status: 'bewertet', verdict: 'duplikat', expected, observed };
    return { status: 'bewertet', verdict: 'fehlalarm', expected, observed };
  }
  if (shakes.length === 0 && observed.length === 0) {
    return { status: 'bewertet', verdict: 'treffer', expected, observed };
  }
  return { status: 'bewertet', verdict: 'fehlalarm', expected, observed };
}

function expectedActions(gesture) {
  if (gesture === 'shake') return ['shake'];
  if (gesture === 'flip90' || gesture === 'rest' || gesture === 'ruhe') return [];
  return null;
}

export function locateRun(archive, id) {
  const dir = path.join(archive, id);
  const manifestPath = path.join(dir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return null;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  let live = null;
  if (manifest.candidatePath) {
    const candidateDir = path.dirname(manifest.candidatePath);
    if (fs.existsSync(candidateDir)) live = candidateDir;
  }
  return { dir, manifest, live };
}

function readJson(file) {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readTrials(dir) {
  const folder = path.join(dir, 'trials');
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .map((name) => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')))
    .sort((a, b) => String(a.openedAt).localeCompare(String(b.openedAt)));
}

function sourceDir(located) {
  if (located.live && fs.existsSync(path.join(located.live, 'trials'))) return located.live;
  return located.dir;
}

function evidence(id, relativePath, eventId) {
  const ref = { path: `${id}/${relativePath}` };
  if (eventId) ref.eventId = eventId;
  return ref;
}

function caseFromTrial(runId, trial, execution) {
  const scored = scoreTrial({ ...trial, output: execution.output, status: trial.status });
  const version = execution.version ?? null;
  const kind = execution.kind;
  return {
    schemaVersion: 1,
    runId,
    caseId: execution.caseId,
    trialId: trial.trialId,
    requestId: trial.requestId ?? null,
    originTrialId: kind === 'replay' ? trial.trialId : null,
    kind,
    gesture: trial.gesture ?? null,
    status: scored.status,
    verdict: scored.verdict,
    reason: scored.reason ?? null,
    expected: scored.expected,
    observed: scored.observed,
    output: execution.output ?? [],
    line: execution.line ?? operatorLine(execution.output ?? []),
    version,
    evidence: execution.evidence,
  };
}

export async function evaluateRun({ archive, id, at }) {
  const located = locateRun(archive, id);
  if (!located) return { schemaVersion: 1, status: 'unbekannt', runId: id };
  if (located.live) syncRun(located.live, located.dir);
  const state = readJson(path.join(sourceDir(located), 'run-state.json'))
    ?? readJson(path.join(located.dir, 'run-state.json'))
    ?? { submitted: false };
  if (!state.submitted) {
    return { schemaVersion: 1, runId: id, status: 'offen', step: 'keine eingereichte Revision' };
  }
  const events = readEvents(located.dir);
  const trials = readTrials(located.dir);
  const cases = [];
  for (const trial of trials) {
    const rawEvents = events.filter((event) => event.kind === 'raw_message' && event.trialId === trial.trialId);
    const outputEvent = events.find((event) => event.kind === 'converter_output' && event.trialId === trial.trialId);
    const liveEvidence = [
      evidence(id, `trials/${trial.trialId}.json`),
    ];
    for (const rawEvent of rawEvents) liveEvidence.push(evidence(id, 'events.jsonl', rawEvent.eventId));
    if (outputEvent) liveEvidence.push(evidence(id, 'events.jsonl', outputEvent.eventId));
    if (trial.version) liveEvidence.push(evidence(id, `revisions/${trial.version}.mjs`));
    cases.push(caseFromTrial(id, trial, {
      kind: 'live',
      caseId: `${trial.trialId}#live`,
      version: trial.version ?? null,
      output: trial.output ?? [],
      line: trial.line ?? operatorLine(trial.output ?? []),
      evidence: liveEvidence,
    }));
    for (const replay of trial.replays ?? []) {
      const replayEvent = events.find((event) => (
        event.kind === 'replay' && event.trialId === trial.trialId && event.version === replay.version
      ));
      const replayEvidence = [evidence(id, `trials/${trial.trialId}.json`)];
      if (replayEvent) replayEvidence.push(evidence(id, 'events.jsonl', replayEvent.eventId));
      if (replay.version) replayEvidence.push(evidence(id, `revisions/${replay.version}.mjs`));
      cases.push(caseFromTrial(id, trial, {
        kind: 'replay',
        caseId: `${trial.trialId}#replay-${replay.version}`,
        version: replay.version,
        output: replay.output ?? [],
        line: replay.line,
        evidence: replayEvidence,
      }));
    }
  }
  const counts = { treffer: 0, auslassung: 0, fehlalarm: 0, duplikat: 0, leer: 0, ausstehend: 0 };
  for (const item of cases) {
    if (item.verdict && counts[item.verdict] !== undefined) counts[item.verdict] += 1;
    else if (item.status === 'ausstehend') counts.ausstehend += 1;
  }
  const results = {
    schemaVersion: 1,
    runId: id,
    evaluatedAt: at ?? new Date().toISOString(),
    recording: located.manifest.recording ?? null,
    weighted: located.manifest.weighted ?? null,
    submittedRevision: state.activeVersion ?? null,
    counts,
    nativeCheck: {
      status: 'offen',
      step: 'Native Hardwareprüfung am Würfel ist nicht ausgeführt.',
    },
    cases,
  };
  fs.writeFileSync(path.join(located.dir, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);
  return results;
}

export function traceRun({ archive, id, trial }) {
  const located = locateRun(archive, id);
  if (!located) return { schemaVersion: 1, status: 'unbekannt', runId: id };
  if (located.live) syncRun(located.live, located.dir);
  const events = readEvents(located.dir);
  const trials = readTrials(located.dir);
  const results = readJson(path.join(located.dir, 'results.json'));
  if (!trial) {
    return {
      schemaVersion: 1,
      runId: id,
      recording: located.manifest.recording ?? null,
      trials: trials.map((item) => summarizeTrial(item, results)),
      sequence: events.map(eventView),
    };
  }
  const found = trials.find((item) => item.trialId === trial || item.requestId === trial);
  if (!found) return { schemaVersion: 1, runId: id, status: 'offen', step: `Versuch ${trial} fehlt` };
  const liveCase = results?.cases?.find((item) => item.caseId === `${found.trialId}#live`) ?? null;
  const sequence = events.filter((event) => eventMatches(event, found)).map(eventView);
  const rawMessages = (found.messages ?? []).map((message, index) => ({
    logEventId: rawLogEventId(events, found.trialId, index),
    deviceEventId: message.eventId ?? null,
    receivedAt: message.receivedAt ?? null,
    cluster: message.cluster ?? null,
    presentValue: message.data?.presentValue ?? null,
  }));
  return {
    schemaVersion: 1,
    runId: id,
    recording: located.manifest.recording ?? null,
    trialId: found.trialId,
    requestId: found.requestId ?? null,
    gesture: found.gesture ?? null,
    windowStatus: found.status,
    kind: 'live',
    version: found.version ?? null,
    rawMessages,
    output: found.output ?? [],
    line: found.line ?? operatorLine(found.output ?? []),
    verdict: liveCase?.verdict ?? scoreTrial(found).verdict,
    reason: liveCase?.reason ?? scoreTrial(found).reason ?? null,
    evidence: liveCase?.evidence ?? [evidence(id, `trials/${found.trialId}.json`)],
    sequence,
    replays: (found.replays ?? []).map((replay) => ({
      kind: 'replay',
      version: replay.version,
      output: replay.output ?? [],
      line: replay.line,
      verdict: results?.cases?.find((item) => item.caseId === `${found.trialId}#replay-${replay.version}`)?.verdict ?? null,
    })),
  };
}

function summarizeTrial(trial, results) {
  const liveCase = results?.cases?.find((item) => item.caseId === `${trial.trialId}#live`);
  return {
    trialId: trial.trialId,
    requestId: trial.requestId ?? null,
    gesture: trial.gesture ?? null,
    windowStatus: trial.status,
    version: trial.version ?? null,
    rawCount: (trial.messages ?? []).length,
    line: trial.line ?? null,
    verdict: liveCase?.verdict ?? null,
  };
}

function eventMatches(event, trial) {
  if (event.trialId === trial.trialId) return true;
  if (event.requestId && event.requestId === trial.requestId) return true;
  return false;
}

function rawLogEventId(events, trialId, index) {
  const matches = events.filter((event) => event.kind === 'raw_message' && event.trialId === trialId);
  return matches[index]?.eventId ?? null;
}

function eventView(event) {
  return {
    eventId: event.eventId,
    at: event.at,
    actor: event.actor ?? null,
    kind: event.kind ?? null,
    tool: event.tool ?? null,
    requestId: event.requestId ?? null,
    trialId: event.trialId ?? null,
    version: event.version ?? null,
  };
}

export function diffRun({ archive, id, from, to }) {
  const located = locateRun(archive, id);
  if (!located) return { schemaVersion: 1, status: 'unbekannt', runId: id };
  if (located.live) syncRun(located.live, located.dir);
  if (!from || !to) return { schemaVersion: 1, runId: id, status: 'offen', step: 'from oder to fehlt' };
  const leftPath = path.join(located.dir, 'revisions', `${from}.mjs`);
  const rightPath = path.join(located.dir, 'revisions', `${to}.mjs`);
  if (!fs.existsSync(leftPath) || !fs.existsSync(rightPath)) {
    const missing = !fs.existsSync(leftPath) ? from : to;
    return { schemaVersion: 1, runId: id, status: 'offen', step: `Revision ${missing} fehlt` };
  }
  const results = readJson(path.join(located.dir, 'results.json'));
  const cases = results?.cases ?? [];
  return {
    schemaVersion: 1,
    runId: id,
    from,
    to,
    changes: lineDiff(fs.readFileSync(leftPath, 'utf8'), fs.readFileSync(rightPath, 'utf8')),
    executed: cases
      .filter((item) => item.version === from || item.version === to)
      .map((item) => ({ version: item.version, trialId: item.trialId, kind: item.kind, caseId: item.caseId })),
  };
}

function lineDiff(leftText, rightText) {
  const left = leftText.split(/\r?\n/);
  const right = rightText.split(/\r?\n/);
  const changes = [];
  const max = Math.max(left.length, right.length);
  for (let index = 0; index < max; index += 1) {
    if (left[index] === right[index]) continue;
    if (left[index] !== undefined) changes.push({ type: 'removed', line: index + 1, text: left[index] });
    if (right[index] !== undefined) changes.push({ type: 'added', line: index + 1, text: right[index] });
  }
  return changes;
}

export async function verifyRun({ archive, id }) {
  const located = locateRun(archive, id);
  if (!located) return { schemaVersion: 1, status: 'unbekannt', runId: id };
  const results = readJson(path.join(located.dir, 'results.json'));
  if (!results) return { schemaVersion: 1, runId: id, status: 'offen', step: 'results.json fehlt', cases: [] };
  const events = readEvents(located.dir);
  const cases = [];
  let mismatch = false;
  for (const item of results.cases ?? []) {
    const checked = await verifyCase(located.dir, events, item);
    if (checked.status !== 'stimmig') mismatch = true;
    cases.push(checked);
  }
  return {
    schemaVersion: 1,
    runId: id,
    status: mismatch ? 'abweichung' : 'stimmig',
    openStep: results.nativeCheck?.status === 'offen' ? results.nativeCheck.step : null,
    cases,
  };
}

async function verifyCase(archiveDir, events, item) {
  const problems = [];
  for (const ref of item.evidence ?? []) {
    const file = path.resolve(path.dirname(archiveDir), ref.path);
    if (!fs.existsSync(file)) {
      problems.push(`Beleg fehlt ${ref.path}`);
      continue;
    }
    if (ref.eventId && !events.some((event) => event.eventId === ref.eventId)) {
      problems.push(`Ereignis ${ref.eventId} fehlt`);
    }
  }
  const trialPath = path.join(archiveDir, 'trials', `${item.trialId}.json`);
  if (!fs.existsSync(trialPath)) problems.push(`Versuch ${item.trialId} fehlt`);
  let recomputed = null;
  if (item.version) {
    const revisionPath = path.join(archiveDir, 'revisions', `${item.version}.mjs`);
    if (!fs.existsSync(revisionPath)) {
      problems.push(`Revision ${item.version} fehlt`);
    } else {
      const text = fs.readFileSync(revisionPath, 'utf8');
      const hash = crypto.createHash('sha256').update(text).digest('hex').slice(0, 12);
      if (hash !== item.version) problems.push(`Hash weicht ab ${item.trialId} ${item.version}`);
      if (fs.existsSync(trialPath)) {
        const trial = JSON.parse(fs.readFileSync(trialPath, 'utf8'));
        const stamp = `${hash}-${item.caseId.replaceAll(/[^a-z0-9]/gi, '')}-${crypto.randomBytes(3).toString('hex')}`;
        const temp = path.join(os.tmpdir(), `ngn-rev-${stamp}.mjs`);
        fs.writeFileSync(temp, text);
        const loaded = await import(pathToFileURL(temp).href);
        const output = [];
        for (const message of trial.messages ?? []) {
          output.push(...await applyCandidate(loaded.convert, message));
        }
        recomputed = output;
        if (JSON.stringify(output) !== JSON.stringify(item.output ?? [])) {
          problems.push(`Ausgabe weicht ab ${item.caseId}`);
        }
        const scored = scoreTrial({
          ...trial,
          output,
          status: trial.status === 'empty' ? 'empty' : 'complete',
        });
        if (scored.verdict !== item.verdict) problems.push(`Urteil weicht ab ${item.caseId}`);
      }
    }
  } else if (fs.existsSync(trialPath)) {
    const trial = JSON.parse(fs.readFileSync(trialPath, 'utf8'));
    if (trial.status === 'empty' && (trial.messages ?? []).length !== 0) {
      problems.push(`Leeres Fenster hat Rohmeldungen ${item.trialId}`);
    }
    const scored = scoreTrial(trial);
    if (scored.verdict !== item.verdict) problems.push(`Urteil weicht ab ${item.caseId}`);
  }
  return {
    caseId: item.caseId,
    trialId: item.trialId,
    version: item.version ?? null,
    status: problems.length ? 'abweichung' : 'stimmig',
    problems,
    storedOutput: item.output ?? [],
    recomputedOutput: recomputed,
  };
}

export function listRuns(archive) {
  const indexPath = path.join(archive, 'index.json');
  if (!fs.existsSync(indexPath)) {
    return { schemaVersion: 1, status: 'offen', step: 'index.json fehlt', runs: [] };
  }
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  return {
    schemaVersion: 1,
    runs: (index.runs ?? []).map((run) => {
      const id = run.id;
      const archivePath = run.path ?? id;
      const results = readJson(path.join(archive, archivePath, 'results.json'));
      if (!results) {
        return {
          ...run,
          archive: archivePath,
          failedCases: null,
          openStep: 'results.json fehlt',
        };
      }
      const failedCases = (results.cases ?? []).filter((item) => failedVerdicts.has(item.verdict)).length;
      return {
        ...run,
        archive: archivePath,
        failedCases,
        openStep: results.nativeCheck?.status === 'offen' ? results.nativeCheck.step : null,
      };
    }),
  };
}

export function observeEmpty(archive, id, { trial, at, note }) {
  const located = locateRun(archive, id);
  if (!located) return { schemaVersion: 1, status: 'unbekannt', runId: id };
  const dir = located.live ?? located.dir;
  const trials = readTrials(dir);
  const found = trials.find((item) => item.trialId === trial || item.requestId === trial);
  if (!found) return { schemaVersion: 1, runId: id, status: 'offen', step: `Versuch ${trial} fehlt` };
  if ((found.messages ?? []).length > 0) {
    return { schemaVersion: 1, runId: id, status: 'error', step: 'Fenster enthält Rohmeldungen' };
  }
  found.status = 'empty';
  found.output = [];
  found.line = 'Keine Geste.';
  found.version = null;
  found.observation = { at: at ?? new Date().toISOString(), executed: 'keine', note: note ?? 'Fenster ohne Rohmeldung' };
  fs.writeFileSync(path.join(dir, 'trials', `${found.trialId}.json`), `${JSON.stringify(found, null, 2)}\n`);
  const observation = {
    schemaVersion: 1,
    at: found.observation.at,
    runId: id,
    trialId: found.trialId,
    requestId: found.requestId ?? null,
    executed: 'keine',
    note: found.observation.note,
    referenceAction: null,
  };
  fs.appendFileSync(path.join(dir, 'operator.jsonl'), `${JSON.stringify(observation)}\n`);
  const logged = appendEvent(dir, {
    at: found.observation.at,
    runId: id,
    actor: 'operator',
    kind: 'operator_observation',
    trialId: found.trialId,
    requestId: found.requestId ?? null,
    result: observation,
  });
  if (located.live) syncRun(located.live, located.dir);
  return { schemaVersion: 1, runId: id, status: 'empty', trialId: found.trialId, eventId: logged.eventId };
}

export function renderChronik({
  id,
  createdAt = null,
  createdAtOrigin = null,
  closedAt,
  closedAtOrigin = null,
  recording,
  trials,
  results,
  replayLines,
  events = [],
}) {
  const lines = [`# ${id}`, ''];
  if (createdAt) {
    lines.push(`Angelegt: ${createdAt}`);
    lines.push(`Herkunft angelegt: ${createdAtOrigin ?? 'nicht verzeichnet'}`);
  }
  lines.push(`Geschlossen: ${closedAt}`);
  lines.push(`Herkunft geschlossen: ${closedAtOrigin ?? 'nicht verzeichnet'}`, '');
  if (results?.runStatus) lines.push(`Status: ${results.runStatus}`, '');
  if (recording === 'testaufnahme') {
    lines.push('Kennzeichnung: testaufnahme. Die Rohzeile ist synthetisch. Eine physische Würfelbewegung gehört nicht zu diesem Lauf.', '');
  }
  if (results?.nativeCheck?.status === 'offen') {
    lines.push(`Native Hardwareprüfung: offen. ${results.nativeCheck.step}`, '');
  }
  for (const trial of trials) lines.push(...trialSection(id, trial, results, events, recording), '');
  if (results?.hidden) {
    lines.push(`Verdeckter Prüfsatz: ${results.hidden.version}`);
    lines.push(`Eingereichte Revision: ${results.submittedRevision ?? 'keine'}`);
    lines.push(`Bewertung: ${results.hidden.eventId ?? 'ohne'} um ${results.hidden.evaluatedAt ?? 'ohne'}`);
    for (const item of results.hidden.cases ?? []) lines.push(`- ${item.id}: ${item.verdict}`);
    if (results.hidden.step) lines.push(`- Schritt: ${results.hidden.step}`);
    lines.push('');
  }
  if (replayLines.length) {
    lines.push('## Wiederholungen der Betreiber-CLI', '');
    for (const line of replayLines) lines.push(`- ${line}`);
    lines.push('');
  } else if (trials.length === 0) {
    lines.push('- Keine Wiederholung gespeichert.', '');
  }
  return `${lines.join('\n')}\n`;
}

function trialSection(id, trial, results, events = [], recording = null) {
  const live = results?.cases?.find((item) => item.caseId === `${trial.trialId}#live`);
  const lines = [`## ${trial.requestId ?? trial.trialId} · ${trial.trialId} · ${trial.gesture ?? 'ohne Geste'}`];
  lines.push(`- Fenster: ${trial.status}`);
  if ((trial.messages ?? []).length === 0) {
    lines.push('- Keine Rohmeldung.');
  }
  for (const message of trial.messages ?? []) {
    const value = message.data?.presentValue;
    const rawEvent = events.find((event) => (
      event.kind === 'raw_message'
      && event.trialId === trial.trialId
      && event.result?.eventId === message.eventId
    ));
    lines.push(`- Rohmeldung: Geräteereignis ${message.eventId ?? 'ohne'}, presentValue ${value ?? 'ohne'}, Cluster ${message.cluster ?? 'ohne'}`);
    if (recording === 'testaufnahme' || message.timeKind === 'simuliert') {
      lines.push(`- Gerätezeit (simuliert): ${message.deviceTime ?? message.receivedAt ?? 'ohne'}`);
    }
    if (rawEvent?.at) lines.push(`- Zustellzeit: ${rawEvent.at}`);
  }
  const first = events.find((event) => event.kind === 'converter_output' && event.trialId === trial.trialId);
  if (first) {
    lines.push(`- Erste Live-Ausgabe: Ereignis ${first.eventId}, Revision ${first.version ?? 'keine'}, ${first.result?.line ?? trial.line ?? 'Keine Geste.'}`);
  }
  for (const event of events.filter((item) => item.kind === 'live_read' && item.trialId === trial.trialId)) {
    const label = event.result?.stored ? 'Spätere Live-Ausgabe' : 'Live-Ausgabe ohne Ausführung';
    lines.push(`- ${label}: Ereignis ${event.eventId}, Revision ${event.version ?? 'keine'}, ${event.result?.line ?? 'Keine Geste.'}`);
  }
  if (!first && !events.some((event) => event.kind === 'live_read' && event.trialId === trial.trialId)) {
    lines.push(`- Revision bei der Ausgabe: ${trial.version ?? 'keine'}`);
    lines.push(`- ${trial.line ?? 'Keine Geste.'}`);
  }
  lines.push(`- Urteil: ${live?.verdict ?? 'offen'}`);
  if (live?.reason) lines.push(`- Grund: ${live.reason}`);
  for (const ref of live?.evidence ?? []) {
    lines.push(`- Beleg: ${ref.path}${ref.eventId ? `#${ref.eventId}` : ''}`);
  }
  const replayEvents = events.filter((event) => event.kind === 'replay' && event.trialId === trial.trialId);
  for (const [index, replay] of (trial.replays ?? []).entries()) {
    const replayCase = results?.cases?.find((item) => item.caseId === `${trial.trialId}#replay-${replay.version}`);
    const event = replayEvents[index];
    const origin = replay.initialState
      ? `, Ausgangszustand ${replay.initialState.state} convertCalls ${replay.initialState.convertCalls}, Instanz ${replay.instanceId ?? replay.initialState.instanceId}`
      : '';
    lines.push(`- Replay: Ereignis ${event?.eventId ?? 'ohne'}, Revision ${replay.version ?? 'keine'}${origin}, ${replay.line} Urteil: ${replayCase?.verdict ?? 'offen'}`);
  }
  lines.push(`- Laufbeleg: ${id}`);
  return lines;
}

export function writeCloseFiles(archive, id, closedAt) {
  const located = locateRun(archive, id);
  if (!located) return null;
  if (located.live) syncRun(located.live, located.dir);
  const state = readJson(path.join(located.dir, 'run-state.json'));
  const trials = readTrials(located.dir);
  const results = readJson(path.join(located.dir, 'results.json'));
  const replayPath = path.join(located.dir, 'replays.jsonl');
  const replayLines = fs.existsSync(replayPath)
    ? fs.readFileSync(replayPath, 'utf8').trim().split(/\r?\n/).filter(Boolean)
      .map((entry) => JSON.parse(entry).line)
    : [];
  const chronik = renderChronik({
    id,
    createdAt: located.manifest.createdAt ?? null,
    createdAtOrigin: located.manifest.createdAtOrigin ?? null,
    closedAt: located.manifest.closedAt ?? closedAt,
    closedAtOrigin: located.manifest.closedAtOrigin ?? null,
    recording: located.manifest.recording,
    trials,
    results: { ...results, runStatus: located.manifest.status },
    replayLines,
    events: readEvents(located.dir),
  });
  fs.writeFileSync(path.join(located.dir, 'chronik.md'), chronik);
  const report = state?.report ?? null;
  const abgabe = [
    `# Abgabe ${id}`,
    '',
    `Revision: ${state?.activeVersion ?? 'keine'}`,
    '',
    report?.description ?? 'Keine Abgabebeschreibung.',
    '',
    report?.limitations ?? '',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(located.dir, 'abgabe.md'), abgabe);
  return chronik;
}
