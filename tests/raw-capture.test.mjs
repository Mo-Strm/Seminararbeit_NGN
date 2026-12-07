import assert from 'node:assert/strict';
import {mapDeviceMessage, RawCapture} from '../infra/zigbee2mqtt/external_extensions/raw-capture.mjs';

const mapped = mapDeviceMessage({
  type: 'attributeReport',
  device: {ieeeAddr: '0x00158d00057b0012'},
  endpoint: {ID: 1},
  cluster: 'genMultistateInput',
  data: {presentValue: 1},
  meta: {rawData: Buffer.from([0x18, 0x01])},
}, 4, '2026-12-07T16:45:00.000Z');

assert.equal(mapped.eventId, 4);
assert.equal(mapped.receivedAt, '2026-12-07T16:45:00.000Z');
assert.equal(mapped.device, '0x00158d00057b0012');
assert.equal(mapped.endpoint, 1);
assert.equal(mapped.cluster, 'genMultistateInput');
assert.equal(mapped.type, 'attributeReport');
assert.deepEqual(mapped.data, {presentValue: 1});
assert.deepEqual(mapped.rawData, {type: 'Buffer', data: Buffer.from([0x18, 0x01]).toString('base64')});
assert.equal(Object.hasOwn(mapped, 'action'), false);

const published = [];
let handler;
const extension = new RawCapture(
  null,
  {publish: (topic, payload) => published.push([topic, payload])},
  null,
  null,
  {onDeviceMessage(_key, callback) { handler = callback; }, removeListeners() {}},
  null,
  null,
  null,
  null,
  {info() {}, error() {}},
);
extension.start();
handler({
  type: 'raw',
  device: {ieeeAddr: '0xabc'},
  endpoint: {ID: 2},
  cluster: 'manuSpecificLumi',
  data: {65281: Buffer.from([9])},
  meta: {rawData: Buffer.from([9])},
});
assert.equal(published.length, 1);
assert.equal(published[0][0], 'raw');
const body = JSON.parse(published[0][1]);
assert.equal(body.eventId, 1);
assert.equal(body.device, '0xabc');
assert.equal(body.endpoint, 2);
assert.equal(body.cluster, 'manuSpecificLumi');
assert.deepEqual(body.data, {65281: {type: 'Buffer', data: Buffer.from([9]).toString('base64')}});
assert.equal(Object.hasOwn(body, 'action'), false);
extension.stop();
