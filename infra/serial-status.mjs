export function normalizeSerialDevice(device) {
  return {
    friendlyName: device.friendlyName ?? device.FriendlyName ?? '',
    instanceId: device.instanceId ?? device.InstanceId ?? '',
    manufacturer: device.manufacturer ?? device.Manufacturer ?? '',
    busReportedDeviceDesc: device.busReportedDeviceDesc ?? device.BusReportedDeviceDesc ?? '',
  };
}

export function assessSerialDevices(devices) {
  const conbee = devices.map(normalizeSerialDevice).filter((device) => isConbee(device));
  return {
    conbeeVisible: conbee.length > 0,
    nextAction: conbee.length > 0 ? 'serial-path' : 'plug-in-conbee-iii',
  };
}

function isConbee(device) {
  const name = [
    device.friendlyName,
    device.instanceId,
    device.manufacturer,
    device.busReportedDeviceDesc,
  ].join(' ');
  return /conbee\s*iii/i.test(name);
}

export function coordinatorPorts(devices) {
  const normalized = devices.map(normalizeSerialDevice);
  const serials = normalized
    .filter((device) => isConbee(device))
    .map((device) => device.instanceId.match(/DE\d+/i)?.[0])
    .filter(Boolean);
  return normalized
    .filter((device) => serials.some((serial) => device.instanceId.includes(serial)))
    .map((device) => device.friendlyName.match(/\(COM\d+\)/i)?.[0]?.slice(1, -1))
    .filter(Boolean);
}

export function assessUsbipdList(text) {
  const line = text.split(/\r?\n/).find((entry) => /0403:6015/.test(entry));
  if (!line) return { state: 'absent' };
  if (/\bAttached\b/.test(line)) return { state: 'attached', line: line.trim() };
  if (/\bShared\b/.test(line)) return { state: 'shared', line: line.trim() };
  return { state: 'present', line: line.trim() };
}
