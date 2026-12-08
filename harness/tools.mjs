import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { applyCandidate } from '../runner/apply.mjs';
import { operatorLine } from '../runner/operator-line.mjs';

function statePath(dir) {
  return path.join(dir, 'run-state.json');
}

function readState(dir) {
  if (!fs.existsSync(statePath(dir))) return { activeVersion: null, submitted: false };
  return JSON.parse(fs.readFileSync(statePath(dir), 'utf8'));
}

function writeState(dir, state) {
  fs.writeFileSync(statePath(dir), `${JSON.stringify(state, null, 2)}\n`);
}

export function getTask(dir, stateDir = dir) {
  const state = readState(stateDir);
  return {
    task: fs.readFileSync(path.join(dir, 'TASK.md'), 'utf8'),
    interface: fs.readFileSync(path.join(dir, 'API.md'), 'utf8'),
    activeVersion: state.activeVersion ?? null,
  };
}

export function activateCandidate(dir, sourceText, stateDir = dir) {
  const state = readState(stateDir);
  if (state.submitted) return { status: 'closed', activeVersion: state.activeVersion };
  const text = sourceText ?? fs.readFileSync(path.join(dir, 'candidate.mjs'), 'utf8');
  if (!/export function convert\s*\(/.test(text)) {
    return { status: 'error', activeVersion: state.activeVersion ?? null, message: 'Modulformat' };
  }
  const version = crypto.createHash('sha256').update(text).digest('hex').slice(0, 12);
  fs.mkdirSync(path.join(stateDir, 'revisions'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'revisions', `${version}.mjs`), text);
  state.activeVersion = version;
  writeState(stateDir, state);
  return { status: 'ready', version };
}

export async function replayMessage({ version, message, convert }) {
  const output = await applyCandidate(convert, message);
  return {
    source: 'replay',
    version,
    output,
    line: operatorLine(output),
  };
}

export function submitCandidate(dir, report) {
  const state = readState(dir);
  if (!state.activeVersion) return { status: 'error', message: 'keine Version' };
  state.submitted = true;
  state.report = report;
  writeState(dir, state);
  return { status: 'submitted', version: state.activeVersion };
}
