import assert from 'node:assert/strict';
import {applyCandidate} from '../runner/apply.mjs';
import {convert as emptyConvert} from '../templates/cube/candidate.mjs';

const shake = {
  endpoint: 2,
  cluster: 'genMultistateInput',
  type: 'attributeReport',
  data: {presentValue: 0},
};

const empty = await applyCandidate(emptyConvert, shake);
assert.deepEqual(empty, []);

const probe = await applyCandidate(() => ({action: 'probe'}), shake);
assert.deepEqual(probe, [{action: 'probe'}]);
