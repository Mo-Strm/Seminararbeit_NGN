# Nachgewiesener Aufbau

Stand der Sitzung 2026-12-07_01. Geplante, noch nicht ausgeführte Schritte sind als solche markiert.

## Beobachtet, nicht von dieser Sitzung verändert

- Desktop: Windows NT 10.0.26300.0. Node.js v22.14.0, npm 11.4.1.
- Docker Desktop 4.46.0, Engine 28.4.0, Compose v2.39.2-desktop.1. Kontext `desktop-linux`.
- Home Assistant im Container `homeassistant`, Image `ghcr.io/home-assistant/home-assistant:stable`, Version 2026.4.3, Konfiguration unter `C:\homeassistant`, Port 8123. Bei der Aufnahme lief der Container. Diese Sitzung hat ihn nicht neu gestartet und seine Konfiguration nicht geändert.
- Bosch Smart Home Controller ist als Integration `bosch_shc` vorhanden. Drei Geräte mit Modell `PLUG_COMPACT`: „3D Drucker“ (`switch.3d_drucker`), „Zwischenstecker 2“ (`switch.zwischenstecker_2`), „Pumpe Garten“ (`switch.zwischenstecker_3`). Welche Entität die Laborlampe ist, ist nicht festgelegt.
- Lokales Image `eclipse-mosquitto:2.0`, ID `sha256:077fe4ff4c49df1e860c98335c77dda08360629e0e2a718147027e4db3eace9d`, erstellt 2025-11-14. Im Container läuft Mosquitto 2.0.22.

## Laborbroker, Softwaretest am 2026-12-07T04:02:16+01:00

- Start und Prüfung: `node infra/check-broker.mjs`
- Status: `docker compose -f infra/compose.yaml ps`
- Container `ngn-lab-broker` läuft mit `restart: unless-stopped`. Host-Port nur `127.0.0.1:1883`. Daten liegen im Volume `ngn-lab-mosquitto-data`.
- Thema `ngn/lab/health` behielt die Nutzlast `ngn-lab-ping-2026-12-07` über `docker compose restart`. Ein anonymer Versand endete mit Exitcode 5.
- Das Passwort wird nicht ins Journal geschrieben. Es liegt in `infra/secrets/mqtt_password` und in der Passwortdatei im Volume.

## Koordinator, Softwaretest am 2026-12-07T04:06:02+01:00

- Vorlage `infra/zigbee2mqtt/configuration.template.yaml`: `port: /dev/conbee`, `adapter: deconz`, `baudrate: 115200`. Kein Passwort in der Datei.
- `docker compose -f infra/compose.yaml -f infra/compose.coordinator.yaml config` endet ohne `NGN_CONBEE_DEVICE` ungleich 0. Mit dem Ersatzpfad `/dev/serial/by-id/conbee-iii-test` endet derselbe Befehl mit 0. Der Ersatzpfad öffnet kein Gerät.
- Image `koenkk/zigbee2mqtt:2.14.4` ist in der Registry vorhanden, linux/amd64 `sha256:e1e52494f785995dcfb71ee34c0acbc01e0e99c566f4d5b7e17f84bc9d8f7ead`. Lokal nicht gezogen. Container nicht gestartet. `infra/zigbee2mqtt/data` existiert nicht.
- `node infra/lab-status.mjs` sah nur USB-SERIAL CH340 (COM9), Hersteller wch.cn. `conbee_sichtbar: nein`.

## Koordinator läuft, 2026-12-07T04:22:07+01:00

- usbipd-win 5.3.0 ist installiert. Bus `1-8`, `0403:6015`, Zustand Attached an der WSL-Distribution `docker-desktop`.
- Dort gemeldet: Hersteller dresden elektronik, Produkt ConBee III, Seriennummer DE03110942. `/dev/ttyUSB0` erschien nach `modprobe ftdi_sio`.
- `docker run --rm --device=/dev/ttyUSB0:/dev/conbee` zeigt `/dev/conbee` im Container.
- Container `ngn-lab-zigbee2mqtt`, Image `koenkk/zigbee2mqtt:2.14.4`, gestartet mit `node infra/start-coordinator.mjs`.
- Log: serieller Port geöffnet, Firmware `ConBee3`, Revision `0x26500900`, MQTT verbunden. `node infra/read-bridge-state.mjs` lieferte `{"state":"online"}`.
- Am 2026-12-07T04:29:13+01:00 ist der Würfel `0x00158d00057b0012` als Aqara Cube `MFKZQ01LM` interviewt und konfiguriert. Der Beitritt ist danach geschlossen.
- Während der Anbindung zeigt Windows den Stick nicht mehr als COM3. `node infra/lab-status.mjs` meldet dann `usbipd: attached`.

## Geplante Lampensteckdose

- Moritz legt `switch.3d_drucker` fest. Das Home-Assistant-Gerät heißt „3D Drucker“, Modell `PLUG_COMPACT`. Eine Lampenschaltung ist nicht beobachtet.
- Die Automation „3D Drucker Switch“ schaltet dieselbe Entität und bleibt aktiv.

## Nicht nachgewiesen

- Gekoppelter Würfel ist nachgewiesen. Eine Bewegung, ihre Rohmeldung und die Ausgabe des Originalkonverters fehlen.
- Ob die usbipd-Freigabe einen Neustart übersteht, ist nicht geprüft. Die Persisted-Liste war leer, während das Gerät verbunden und Attached war.

## Geplant und ungetestet

- Beitritt kurz öffnen, den Würfel anlernen und danach eine Bewegung einer Rohmeldung und einer getrennten Referenz zuordnen.

## Auswertung, Softwaretest am 2026-12-08T00:27:34+01:00

- `node harness/lab.mjs` bietet `runs`, `trace`, `diff`, `verify`, `evaluate` und `observe`.
- Die Abnahme liegt in `seminardoku/versuche/cube-auswertung-test/`. Kennzeichnung `testaufnahme`, ungewertet. `npm test` bestand mit 12 Tests.
- `cube-2026-12-07-1` bleibt der ungewertete Probelauf. Sein Manifest wurde dabei nicht geändert.
- Eine native Hardwareprüfung der eingereichten Würfellösung ist nicht ausgeführt.

## Versuchsagent im Container, Softwaretest am 2026-12-08

- `node harness/lab.mjs agent` startet je Lauf einen Container `node:22-bookworm`. Der Arbeitsordner enthält `TASK.md`, `API.md` und `candidate.mjs`. Revisionen liegen im Archiv.
- `cube-demo-kette` verbindet Handlung `alpha`, Rohmeldung `k-alpha`, Revision `7f2e26d3b5ab` und den verdeckten Satz `demo-pruefsatz-2026-12-08`. Kennzeichnung `testaufnahme`.
- `cube-demo-sdk` bleibt der frühere offene Eintrag. Drei geschlossene SDK-Läufe stehen unter `cube-sdk-normal-4`, `cube-sdk-leer-1` und `cube-sdk-widerspruch-1`. Image `ngn-sdk-agent:1.5.5`, Modell `composer-2.5`.
- Ein Connect aus `node:22-bookworm` erreicht `github.com` und `raw.githubusercontent.com`. Der SDK-Laufcontainer hängt an `ngn-sdk-int` und an der Bridge; dieselben Namen zeigen dort auf `0.0.0.0`. Der Konverter-Runner bleibt ohne Netz.
- `npm test` bestand mit 16 Tests. `cube-2026-12-07-1` wurde dabei nicht geändert.
