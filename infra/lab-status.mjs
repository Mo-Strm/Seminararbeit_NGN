import { spawnSync } from 'node:child_process';
import { assessSerialDevices, assessUsbipdList, coordinatorPorts } from './serial-status.mjs';

const query = [
  "$devices = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.FriendlyName -match 'ConBee|CH340|USB-SERIAL|dresden' -or $_.InstanceId -match 'VID_1CF1|VID_0403|VID_1A86' }",
  "$devices | ForEach-Object {",
  "  $bus = (Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName 'DEVPKEY_Device_BusReportedDeviceDesc' -ErrorAction SilentlyContinue).Data",
  "  [PSCustomObject]@{ FriendlyName = $_.FriendlyName; InstanceId = $_.InstanceId; Manufacturer = $_.Manufacturer; BusReportedDeviceDesc = $bus }",
  "} | ConvertTo-Json -Compress",
].join('\n');

const listed = spawnSync('powershell', ['-NoProfile', '-Command', query], { encoding: 'utf8' });
if (listed.status !== 0) {
  console.log('ergebnis: fehlgeschlagen');
  console.log('schritt: geraeteabfrage');
  console.log(listed.stderr);
  process.exit(1);
}

const parsed = listed.stdout.trim() ? JSON.parse(listed.stdout) : [];
const devices = Array.isArray(parsed) ? parsed : [parsed];
const status = assessSerialDevices(devices);
const comPorts = coordinatorPorts(devices);
const usbipd = spawnSync('C:\\Program Files\\usbipd-win\\usbipd.exe', ['list'], { encoding: 'utf8' });
const usb = usbipd.status === 0 ? assessUsbipdList(usbipd.stdout) : { state: 'unavailable' };

console.log('befehl: node infra/lab-status.mjs');
console.log(`conbee_sichtbar: ${status.conbeeVisible ? 'ja' : 'nein'}`);
console.log(`usbipd: ${usb.state}`);
if (usb.line) console.log(`usbipd_zeile: ${usb.line}`);
console.log(`naechste_aktion: ${status.conbeeVisible ? status.nextAction : usb.state === 'attached' ? 'im-wsl-angefuegt' : status.nextAction}`);
if (comPorts.length > 0) console.log(`com: ${comPorts.join(',')}`);
for (const device of devices) {
  console.log(`geraet: ${device.FriendlyName ?? ''} | ${device.Manufacturer ?? ''} | ${device.InstanceId ?? ''} | ${device.BusReportedDeviceDesc ?? ''}`);
}
if (!status.conbeeVisible && usb.state !== 'attached') {
  console.log('handgriff: ConBee III direkt am Rechner einstecken. Danach muss Windows ein Gerät zeigen, in dessen Namen oder BusReportedDeviceDesc ConBee III steht. Den CH340 an COM9 nicht als Koordinator verwenden.');
}
console.log('ergebnis: aufgenommen');
