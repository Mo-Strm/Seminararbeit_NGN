# Seminardoku · NGN Zigbee

Betreiberunterlagen des Arbeitsbereichs A. Versuchsordner B liegt hier nicht.

## Zuletzt geprüft

Eine benannte Schüttelbewegung ist Rohzeile und Konverterausgabe zugeordnet. Letzter Prüfbeleg: [s03-09-schuetteln.txt](harness-bau/belege/2026-12-07_03/s03-09-schuetteln.txt).

- Sitzung: [2026-12-07_02](harness-bau/sitzungen/2026-12-07_02.md)
- Letzter Prüfbeleg: [s02-07-schuetteln.txt](harness-bau/belege/2026-12-07_02/s02-07-schuetteln.txt)
- Vorheriger Windows-Befund: [s02-02-conbee-windows.txt](harness-bau/belege/2026-12-07_02/s02-02-conbee-windows.txt)
- Bestandsaufnahme: [s01-01-bestand.txt](harness-bau/belege/2026-12-07_01/s01-01-bestand.txt)
- Linktest: [s01-02-index-nachher.txt](harness-bau/belege/2026-12-07_01/s01-02-index-nachher.txt)
- Aufbau: [aufbau.md](harness-bau/aufbau.md)

## Beobachteter Stand

Docker Engine 28.4.0 und Home Assistant 2026.4.3 laufen. Der Laborbroker `ngn-lab-broker` lauscht auf `127.0.0.1:1883`. Zigbee2MQTT 2.14.4 läuft mit dem ConBee III. Der Würfel `MFKZQ01LM` ist gekoppelt. Eine benannte Schüttelung vom 2026-12-07T17:04:02 ist als Rohzeile und als `shake` belegt. Der minimale Lauf kann diese Rohfelder im Container ohne Netz prüfen. Die geplante Lampensteckdose ist `switch.3d_drucker`. Eine Schaltung dieser Lampe ist nicht beobachtet.

## Schritte 0 bis 6

| Schritt | Stand | Nachweis |
|---|---|---|
| 0 · Dokumentation | bestanden | [Linktest](harness-bau/belege/2026-12-07_01/s01-02-index-nachher.txt) |
| 1 · Labor | Konverter meldete ein shake, Rohmeldung offen | [Schütteln](harness-bau/belege/2026-12-07_02/s02-07-schuetteln.txt) |
| 2 · Rohdaten | eine Bewegung mit Roh- und Referenzzeile belegt | [Paar](harness-bau/belege/2026-12-07_03/s03-06-roh-und-referenz.txt) |
| 3 · Minimaler Lauf | Lauf anlegen, im Container wiederholen und schließen | [lab-runs.test.mjs](../tests/lab-runs.test.mjs) |
| 4 · Cursor anbinden | Chat hat abgegeben und dabei Arbeitsbereich A gelesen | [Probelauf](harness-bau/belege/2026-12-07_03/s03-17-versuchsagent.txt) |
| 5 · Ungewerteter Pilot | Drei synthetische SDK-Läufe geschlossen; Prüfvorschrift und native Prüfung offen | [SDK-Läufe](harness-bau/belege/2026-12-08_03/s08-03-sdk-laeufe.json) |
| 6 · Bosch ergänzen | geplant | — |

## Nächste Etappe

`node harness/lab.mjs agent --executor sdk` startet das Image `ngn-sdk-agent:1.5.5`. Die Kette von `cube-sdk-normal-4` steht in [2026-12-08_03](harness-bau/sitzungen/2026-12-08_03.md). Die Modulinstanz dieser Revision ist in [2026-12-08_04](harness-bau/sitzungen/2026-12-08_04.md) an synthetischen Fenstern geprüft. Der ungewertete Hardwarepilot steht in [2026-12-08_05](harness-bau/sitzungen/2026-12-08_05.md). Der nächste überprüfbare Schritt ist dieser Pilot und danach die festgeschriebene Prüfvorschrift.

## Offen

- `versuche/index.json` führt `cube-2026-12-07-1` als `open`. `cube-demo-kette`, `cube-demo-leer` und `cube-demo-widerspruch` sind synthetische Containerläufe mit `executor: fake`. `cube-demo-sdk` ist der frühere offene SDK-Eintrag. `cube-sdk-normal-4`, `cube-sdk-leer-1` und `cube-sdk-widerspruch-1` sind geschlossene SDK-Läufe mit synthetischer Eingabe.
- Aus dem Image `node:22-bookworm` bleiben `github.com` und `raw.githubusercontent.com` erreichbar. Der SDK-Laufcontainer setzt diese Namen auf `0.0.0.0`.
- `sources/Zigbee_Methodenprotokoll.md` ist der Arbeitsentwurf vom 6. Dezember 2026. Die gewertete Prüfvorschrift ist nicht festgeschrieben. Siehe [methodik/README.md](methodik/README.md).
- Die Automation „3D Drucker Switch“ schaltet `switch.3d_drucker`.
- Die Aktivierung der Cursor-Regel ist aus dem Chat nicht geprüft.
