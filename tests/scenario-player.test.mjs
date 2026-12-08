import assert from 'node:assert/strict';
import { playScenario } from '../harness/scenario.mjs';

const first = playScenario('demo-normal', 'alpha', 1);
const again = playScenario('demo-normal', 'alpha', 1);
assert.deepEqual(again, first);
assert.equal(first.status, 'complete');
assert.equal(first.messages[0].data.code, 'k-alpha');
assert.equal(Object.hasOwn(first.messages[0], 'action'), false);
assert.equal(Object.hasOwn(first.messages[0].data, 'presentValue'), false);
assert.notDeepEqual(playScenario('demo-normal', 'alpha', 2).messages, first.messages);

const empty = playScenario('demo-empty', 'beta', 1);
assert.equal(empty.status, 'empty');
assert.deepEqual(empty.messages, []);
assert.deepEqual(playScenario('demo-empty', 'beta', 1), empty);

const mixed = playScenario('demo-contradiction', 'alpha', 1);
assert.equal(mixed.messages.length, 2);
assert.equal(mixed.messages[0].data.code, 'k-alpha');
assert.equal(mixed.messages[1].data.code, 'k-wider');
assert.notDeepEqual(playScenario('demo-contradiction', 'alpha', 2).messages, mixed.messages);
assert.equal(playScenario('demo-missing', 'alpha', 1).status, 'error');
