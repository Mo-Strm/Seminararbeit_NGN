import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { assessSerialDevices, assessUsbipdList, coordinatorPorts, normalizeSerialDevice } from '../infra/serial-status.mjs';

const ch340 = assessSerialDevices([{
  friendlyName: 'USB-SERIAL CH340 (COM9)',
  instanceId: 'USB\\VID_1A86&PID_7523\\6&3365FBAF&0&14',
  manufacturer: 'wch.cn',
}]);
assert.equal(ch340.conbeeVisible, false);
assert.equal(ch340.nextAction, 'plug-in-conbee-iii');

const named = assessSerialDevices([{
  friendlyName: 'ConBee III',
  instanceId: 'USB\\VID_0403&PID_6015\\DE000000',
  manufacturer: 'dresden elektronik',
}]);
assert.equal(named.conbeeVisible, true);
assert.equal(named.nextAction, 'serial-path');

const ftdiOnly = assessSerialDevices([{
  friendlyName: 'USB Serial Converter',
  instanceId: 'USB\\VID_0403&PID_6015\\A1',
  manufacturer: 'FTDI',
}]);
assert.equal(ftdiOnly.conbeeVisible, false);

const windowsConbee = assessSerialDevices([normalizeSerialDevice({
  FriendlyName: 'USB Serial Converter',
  InstanceId: 'USB\\VID_0403&PID_6015\\DE03110942',
  Manufacturer: 'FTDI',
  BusReportedDeviceDesc: 'ConBee III',
})]);
assert.equal(windowsConbee.conbeeVisible, true);
assert.equal(windowsConbee.nextAction, 'serial-path');

const ports = coordinatorPorts([
  {
    FriendlyName: 'USB-SERIAL CH340 (COM9)',
    InstanceId: 'USB\\VID_1A86&PID_7523\\6&3365FBAF&0&14',
    BusReportedDeviceDesc: 'USB Serial',
  },
  {
    FriendlyName: 'USB Serial Port (COM3)',
    InstanceId: 'FTDIBUS\\VID_0403+PID_6015+DE03110942A\\0000',
    BusReportedDeviceDesc: 'USB Serial Port',
  },
  {
    FriendlyName: 'USB Serial Converter',
    InstanceId: 'USB\\VID_0403&PID_6015\\DE03110942',
    BusReportedDeviceDesc: 'ConBee III',
  },
]);
assert.deepEqual(ports, ['COM3']);

const attached = assessUsbipdList([
  '1-14   1a86:7523  USB-SERIAL CH340 (COM9)                                       Not shared',
  '1-8    0403:6015  USB Serial Converter                                          Attached',
].join('\n'));
assert.equal(attached.state, 'attached');
assert.equal(assessUsbipdList('1-8    0403:6015  USB Serial Converter                                          Not shared').state, 'present');

const root = path.resolve(import.meta.dirname, '..');
const template = fs.readFileSync(path.join(root, 'infra', 'zigbee2mqtt', 'configuration.template.yaml'), 'utf8');
assert.match(template, /port: \/dev\/conbee/);
assert.match(template, /adapter: deconz/);
assert.match(template, /baudrate: 115200/);
assert.match(template, /base_topic: ngn\/lab\/zigbee/);
assert.match(template, /network_key: GENERATE/);
assert.doesNotMatch(template, /password:/i);
assert.doesNotMatch(template, /ngn\/lab\/health/);

const env = { ...process.env };
delete env.NGN_CONBEE_DEVICE;
const blocked = spawnSync(
  'docker',
  ['compose', '-f', 'infra/compose.yaml', '-f', 'infra/compose.coordinator.yaml', 'config'],
  { cwd: root, encoding: 'utf8', env },
);
assert.notEqual(blocked.status, 0);
assert.match(`${blocked.stdout}\n${blocked.stderr}`, /ConBee-Pfad fehlt/);

const allowed = spawnSync(
  'docker',
  ['compose', '-f', 'infra/compose.yaml', '-f', 'infra/compose.coordinator.yaml', 'config'],
  {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, NGN_CONBEE_DEVICE: '/dev/serial/by-id/conbee-iii-test' },
  },
);
assert.equal(allowed.status, 0, allowed.stderr);
assert.match(allowed.stdout, /koenkk\/zigbee2mqtt:2\.14\.4/);
assert.match(allowed.stdout, /\/dev\/conbee/);
assert.match(allowed.stdout, /ZIGBEE2MQTT_CONFIG_MQTT_PASSWORD: ""/);
assert.doesNotMatch(template, /password:/i);
