import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const readmePath = path.join(root, 'seminardoku', 'README.md');
const readme = fs.readFileSync(readmePath, 'utf8');
const links = [...readme.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((match) => match[1]);
const sessionLink = links.find((link) => link.includes('harness-bau/sitzungen/'));
const inventoryLink = links.find((link) => link.includes('s01-01-bestand.txt'));
const checkLink = links.find((link) => link.includes('s01-02-index-nachher.txt'));

assert.ok(sessionLink, 'Index verlinkt eine Sitzungsdatei');
assert.ok(inventoryLink, 'Index verlinkt die Bestandsaufnahme');
assert.ok(checkLink, 'Index verlinkt den Linktest');

const session = fs.readFileSync(path.resolve(path.dirname(readmePath), sessionLink), 'utf8');
const beleg = fs.readFileSync(path.resolve(path.dirname(readmePath), inventoryLink), 'utf8');
const check = fs.readFileSync(path.resolve(path.dirname(readmePath), checkLink), 'utf8');

assert.match(session, /Ergebnis:/);
assert.match(session, /Nächster Einstieg:/);
assert.match(beleg, /docker version/);
assert.match(beleg, /28\.4\.0/);
assert.match(beleg, /homeassistant/);
assert.match(check, /pass 1/);

const rule = fs.readFileSync(path.join(root, '.cursor', 'rules', '00-seminar.mdc'), 'utf8');
assert.match(rule, /alwaysApply:\s*true/);
assert.match(rule, /seminardoku\/README\.md/);
assert.doesNotMatch(`${rule}\n${session}\n${beleg}`, /mqtt_password|BEGIN PRIVATE KEY|webhook_id/i);
