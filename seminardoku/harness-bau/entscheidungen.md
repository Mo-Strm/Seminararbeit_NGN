# Technische Entscheidungen

### D01 · 2026-12-07 · seminardoku liegt im Workspace A

- Entscheidung: `seminardoku/` liegt in diesem Betreiber-Workspace, nicht als Geschwisterordner auf dem Desktop.
- Begründung: Ein frischer Chat in A soll Index, Journal und Belege über relative Pfade finden. Arbeitsbereich B existiert noch nicht und soll später außerhalb dieses Ordners entstehen.
- Erwogene Alternative: Ordner neben den Projekten, wie im Bauplan als privater Ort außerhalb beider Arbeitsbereiche beschrieben.
- Auswirkung: Die Unterlagen bleiben erhalten, wenn ein Versuchscontainer entfernt wird. Sie sind für einen Chat in A sichtbar. B bekommt diesen Ordner nicht als Workspace.
- Journal: [2026-12-07_01](sitzungen/2026-12-07_01.md)

### D02 · 2026-12-07 · Eigener Laborbroker

- Entscheidung: Der Würfelversuch bekommt einen neuen Mosquitto-Dienst in diesem Repository. Vorhandene Mosquitto-Daten anderer Desktop-Projekte und der laufende Home-Assistant-Container bleiben unangetastet.
- Begründung: Home Assistant ist der spätere Zugang für den Bosch-Stecker. Die gefundenen Mosquitto-Ordner gehören zu anderen Projekten. Zum Aufnahmezeitpunkt lauschte kein Broker auf Port 1883.
- Erwogene Alternative: Einen bereits vorhandenen Broker wiederverwenden.
- Auswirkung: Etappe 1a baut den Broker neu auf. Die Home-Assistant-Konfiguration bleibt der Vergleichspunkt für Versuch B.
- Journal: [2026-12-07_01](sitzungen/2026-12-07_01.md)

### D03 · 2026-12-07 · CH340 ist nicht der ConBee III

- Entscheidung: COM9, USB-SERIAL CH340, VID 1A86 PID 7523, Hersteller wch.cn, wird nicht als Koordinator konfiguriert.
- Begründung: Der Bauplan verlangt einen ConBee III. Die aufgenommene Gerätezeile nennt einen anderen Hersteller und eine andere USB-Kennung. Ein Dresden-Elektronik-Gerät war nicht sichtbar.
- Erwogene Alternative: Den einzigen seriellen Port an Zigbee2MQTT binden.
- Auswirkung: Die Funkstrecke bleibt offen, bis ein ConBee III in der Aufzählung erscheint.
- Journal: [2026-12-07_01](sitzungen/2026-12-07_01.md)

### D04 · 2026-12-07 · Broker nur auf dem Loopback

- Entscheidung: Der Laborbroker nutzt das bereits lokale Image `eclipse-mosquitto:2.0` mit Mosquitto 2.0.22, verlangt Anmeldung und ist am Host nur über `127.0.0.1:1883` erreichbar. Die Passwortdatei liegt im Docker-Volume, nicht im Git-Arbeitsbaum.
- Begründung: Port 1883 war frei. Ein Bind auf allen Schnittstellen würde den Laborbroker im Netz öffnen. Eine Passwortdatei auf einem Windows-Bind-Mount wäre im Container häufig weltlesbar.
- Erwogene Alternative: Anonymer Broker oder ein Port auf allen Schnittstellen.
- Auswirkung: Der Würfelpfad spricht diesen Broker an. Home Assistant bleibt getrennt. Das Passwort steht nicht im Journal.
- Journal: [2026-12-07_01](sitzungen/2026-12-07_01.md)

### D05 · 2026-12-07 · Koordinator in eigener Compose-Datei

- Entscheidung: Zigbee2MQTT steht in `infra/compose.coordinator.yaml` und wird vom Broker-Start nicht geladen. Ohne `NGN_CONBEE_DEVICE` verweigert die gemeinsame Konfiguration den Start.
- Begründung: Ein Compose-Profil im selben File interpolierte die Pflichtvariable trotzdem. `docker compose -f infra/compose.yaml config` endete dadurch mit Exitcode 1 und hätte den bereits geprüften Broker blockiert.
- Erwogene Alternative: Profil `coordinator` in `infra/compose.yaml`.
- Auswirkung: `node infra/check-broker.mjs` bleibt der Broker-Pfad. Der Koordinator startet erst, wenn der Stick in der Docker-Engine einen Pfad hat. Das Image `koenkk/zigbee2mqtt:2.14.4` ist in der Registry vorhanden und lokal nicht gezogen.
- Journal: [2026-12-07_01](sitzungen/2026-12-07_01.md)

### D06 · 2026-12-07 · Geplante Lampensteckdose

- Entscheidung: Versuch B verwendet die Entität `switch.3d_drucker`.
- Begründung: Moritz hat diese Entität am 7. Dezember 2026 als Zwischensteckdose festgelegt. In Home Assistant gehört sie zum Gerät „3D Drucker“, Modell `PLUG_COMPACT`.
- Erwogene Alternative: `switch.zwischenstecker_2` oder `switch.zwischenstecker_3`.
- Auswirkung: Die Entität ist geplant. Eine beobachtete Lampenschaltung fehlt. Die Automation „3D Drucker Switch“ schaltet dieselbe Entität und bleibt vorerst aktiv.
- Journal: [2026-12-07_02](sitzungen/2026-12-07_02.md)

### D07 · 2026-12-07 · ConBee III über den vom Bus gemeldeten Namen

- Entscheidung: Ein FTDI-Gerät mit VID 0403 und PID 6015 gilt nur dann als ConBee III, wenn der Name oder `BusReportedDeviceDesc` „ConBee III“ enthält. Der COM-Port wird über die gemeinsame Seriennummer zugeordnet.
- Begründung: Windows zeigt den eingesteckten Stick als „USB Serial Converter“ und „USB Serial Port (COM3)“. Der Produktname steht nur in `DEVPKEY_Device_BusReportedDeviceDesc`. Dieselbe USB-Kennung tragen auch andere FTDI-Kabel.
- Erwogene Alternative: Jedes Gerät mit VID 0403 PID 6015 als Koordinator behandeln.
- Auswirkung: `node infra/lab-status.mjs` erkennt den Stick an COM3. Der CH340 an COM9 bleibt getrennt. Der Docker-Pfad ist damit noch nicht offen.
- Journal: [2026-12-07_02](sitzungen/2026-12-07_02.md)

### D08 · 2026-12-08 · Auswertung an einer gekennzeichneten Testaufnahme

- Entscheidung: Die Betreiberbefehle werden an `cube-auswertung-test` abgenommen. Diese Aufnahme ist synthetisch, ungewertet und ersetzt den Probelauf `cube-2026-12-07-1` nicht.
- Begründung: Ein frischer Analyseweg braucht zwei bekannte Codeversionen, eine Rohmeldung und ein leeres Fenster. Am Probelauf fehlt diese abgeschlossene Belegkette, und sein Manifest soll unverändert bleiben.
- Erwogene Alternative: Dieselben Befehle nachträglich auf `cube-2026-12-07-1` auszuführen.
- Auswirkung: `presentValue` 131 in dieser Aufnahme ist keine neue Würfelmessung. Die native Hardwareprüfung bleibt offen.
- Journal: [2026-12-08_01](sitzungen/2026-12-08_01.md)

### D09 · 2026-12-08 · Frischer Versuchsagent über den Containerbefehl

- Entscheidung: Ein neuer Würfellauf startet mit `node harness/lab.mjs agent` in einem eigenen Container. Auftrag, SDK-Speicher und Archiv sind drei Orte. Die Abnahme ohne Würfel nutzt den Szenarioplayer und den verdeckten Satz `demo-pruefsatz-2026-12-08`.
- Begründung: Ein Chat im Betreiberordner liest Bauplan, Protokolle und die bekannte Schüttelzuordnung. Der Container bekommt diese Pfade nicht als Mount.
- Erwogene Alternative: Weiter nur ein neues Cursor-Fenster auf dem Laufordner zu öffnen.
- Auswirkung: `cube-demo-kette` ist ein synthetischer Lauf mit `executor: fake`. Drei SDK-Sitzungen bleiben offen, bis Schlüssel und Paket vorhanden sind. `github.com` ist aus dem Image erreichbar und zählt als offene Grenze. `cube-2026-12-07-1` bleibt der ungewertete Probelauf.
- Journal: [2026-12-08_02](sitzungen/2026-12-08_02.md)

### D10 · 2026-12-08 · SDK-Image und Netz des Demolaufs

- Entscheidung: Der SDK-Lauf nutzt das Image `ngn-sdk-agent:1.5.5`. Der MCP-Server des Laufs steht im internen Netz `ngn-sdk-int`. Der Agentencontainer hängt zusätzlich an der Bridge, weil der HTTP/2-Kanal des SDK einen CONNECT-Proxy hier nicht trägt. `github.com` und `raw.githubusercontent.com` zeigen in diesem Container auf `0.0.0.0`. Die lokale SDK-Sandbox bleibt aus.
- Begründung: `Agent.create` über den Allowlist-Proxy erreichte nur `api2.cursor.sh` und `api.cursor.com`. Der anschließende Modellstrom blieb dort in `RetriableError`. Dieselbe Sitzung auf der Bridge rief die MCP-Werkzeuge auf. Die Lumi-Namen bleiben im Laufcontainer unroutbar.
- Erwogene Alternative: Den Modellstrom weiter nur durch den CONNECT-Proxy zu schicken.
- Auswirkung: `cube-sdk-normal-4`, `cube-sdk-leer-1` und `cube-sdk-widerspruch-1` sind synthetische SDK-Läufe. `cube-2026-12-07-1` bleibt der ungewertete Probelauf. Der verdeckte Satz `demo-pruefsatz-2026-12-08` ist keine festgeschriebene Würfelvorschrift.
- Journal: [2026-12-08_03](sitzungen/2026-12-08_03.md)
