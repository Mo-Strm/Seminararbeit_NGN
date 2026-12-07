# Seminardoku · NGN Zigbee

Betreiberunterlagen des Arbeitsbereichs A. Versuchsordner B liegt hier nicht.

## Zuletzt geprüft

Der Aqara Cube `MFKZQ01LM` ist gekoppelt. Um 04:31:03 hat der vorhandene Konverter ein `shake` veröffentlicht. Eine getrennte Rohmeldung fehlt. Letzter Prüfbeleg: [s02-07-schuetteln.txt](harness-bau/belege/2026-12-07_02/s02-07-schuetteln.txt).

- Sitzung: [2026-12-07_02](harness-bau/sitzungen/2026-12-07_02.md)
- Letzter Prüfbeleg: [s02-07-schuetteln.txt](harness-bau/belege/2026-12-07_02/s02-07-schuetteln.txt)
- Vorheriger Windows-Befund: [s02-02-conbee-windows.txt](harness-bau/belege/2026-12-07_02/s02-02-conbee-windows.txt)
- Bestandsaufnahme: [s01-01-bestand.txt](harness-bau/belege/2026-12-07_01/s01-01-bestand.txt)
- Linktest: [s01-02-index-nachher.txt](harness-bau/belege/2026-12-07_01/s01-02-index-nachher.txt)
- Aufbau: [aufbau.md](harness-bau/aufbau.md)

## Beobachteter Stand

Docker Engine 28.4.0 und Home Assistant 2026.4.3 laufen. Der Laborbroker `ngn-lab-broker` lauscht auf `127.0.0.1:1883`. Zigbee2MQTT 2.14.4 läuft mit dem ConBee III. Der Würfel ist als Aqara Cube `MFKZQ01LM` gekoppelt. Eine Bewegung ist noch nicht aufgenommen. Die geplante Lampensteckdose ist `switch.3d_drucker`. Eine Schaltung dieser Lampe ist nicht beobachtet.

## Schritte 0 bis 6

| Schritt | Stand | Nachweis |
|---|---|---|
| 0 · Dokumentation | bestanden | [Linktest](harness-bau/belege/2026-12-07_01/s01-02-index-nachher.txt) |
| 1 · Labor | Konverter meldete ein shake, Rohmeldung offen | [Schütteln](harness-bau/belege/2026-12-07_02/s02-07-schuetteln.txt) |
| 2 · Rohdaten | geplant | — |
| 3 · Minimaler Lauf | geplant | — |
| 4 · Cursor anbinden | geplant | — |
| 5 · Ungewerteter Pilot | geplant | — |
| 6 · Bosch ergänzen | geplant | — |

## Nächste Etappe

Der mitgelieferte Konverter hat die gemeldete Schüttelbewegung als `shake` veröffentlicht. Eine Rohmeldung vor dieser Zuordnung wird noch nicht aufgezeichnet. Der nächste Bauabschnitt ist diese getrennte Aufnahme.

## Offen

- `versuche/index.json` fehlt, weil noch kein Lauf gestartet wurde.
- `sources/Zigbee_Methodenprotokoll.md` ist der Arbeitsentwurf vom 6. Dezember 2026. Die gewertete Prüfvorschrift ist nicht festgeschrieben. Siehe [methodik/README.md](methodik/README.md).
- Die Automation „3D Drucker Switch“ schaltet `switch.3d_drucker`.
- Die Aktivierung der Cursor-Regel ist aus dem Chat nicht geprüft.
