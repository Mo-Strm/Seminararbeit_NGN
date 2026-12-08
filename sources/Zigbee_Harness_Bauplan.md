# Bauplan für ein Zigbee-Test-Harness in Cursor

**Projekt:** NGN-Seminar · Agentisches Management eines Zigbee-Systems  
**Stand:** 6. Dezember 2026 · Technischer Entwurf für den lokalen Aufbau

## 1. Was am Ende funktionieren soll

Du startest auf deinem Desktop einen Versuch, öffnest in Cursor einen leeren Versuchsarbeitsbereich und gibst einem frischen Agenten einen Auftrag. Der Agent soll einen Aqara-Würfel um eine Gestenerkennung ergänzen. Er darf Code schreiben, dich zu einer Bewegung auffordern, die eingehenden Zigbee-Meldungen untersuchen und seinen Code am echten Gerät erproben. Welche Daten er erhebt, welche Hypothese er verfolgt und wann er seinen Code ändert, entscheidet er selbst. Du kannst im Anschluss jede getestete Codeversion und ihre Ergebnisse nachvollziehen.

Das erste messbare Ziel lautet: **Kann der Agent Schütteln erkennen und es von einer 90°-Kippbewegung unterscheiden?** Der zweite Versuch untersucht eine andere Fähigkeit: **Kann der Agent für den Bosch-Zwischenstecker eine Schaltfunktion entwickeln, die eine frische Rückmeldung prüft und bei fehlender Bestätigung korrekt reagiert?** Beide Aufgaben bekommen eigene Arbeitsbereiche und eigene Abschlussprüfungen.

**Die Dokumentation beginnt mit dem ersten Arbeitsschritt.** Der Harness-Bau-Agent führt ein technisches Arbeitsjournal. Später protokolliert das Harness die beobachtbaren Schritte des Versuchsagenten automatisch. Beides läuft unter `seminardoku/` zusammen. Wenn du Wochen später eine Aussage in die Arbeit übernimmst, sollst du von der Aussage bis zum ursprünglichen Befehl, Code oder Messergebnis zurückgehen können.

### Leitfrage und Zeitpunkt der Festlegung

**Vorgeschlagene Leitfrage:** Wie zuverlässig entwickelt und überprüft ein werkzeugnutzender KI-Agent unter festgelegten Bedingungen Software für zwei Aufgaben im Zigbee-Aufbau: die Auswertung von Gerätemeldungen eines Aqara-Würfels und das bestätigte Schalten eines Bosch-Zwischensteckers bei unvollständiger oder veralteter Rückmeldung?

Für die Seminararbeit werden zwei Ergebnisse getrennt betrachtet: Wie viele **frische Agentenläufe** liefern eine extern geprüfte Lösung? Und welche **Testfälle** besteht der Code jedes einzelnen Laufs? Die Zahl der Bewegungen ist der Nenner für die Konverterprüfung. Die Zahl der unabhängig gestarteten Agenten ist der Nenner für die Entwicklungsleistung.

**Vor dem Pilotlauf** Aufgaben, Beobachtungseinheit, benötigte Datenfelder, Trennung von Übungs- und Prüfdaten und geplante Auswertung festlegen. Der Pilot dient der technischen Machbarkeit. Eine Aufzeichnung bekommt von Beginn an eine eindeutige Rolle: Pilot, Übung oder verdeckte Prüfung. Alle Dateien einer Bewegung und daraus erzeugte Replays bleiben in derselben Gruppe.

**Nach dem Pilotlauf und vor der ersten gewerteten Sitzung** die endgültige Fassung unter `seminardoku/methodik/` mit Datum und Versionskennung ablegen. Dazu gehören die wörtlichen Prompts, Werkzeugverträge, Zahl der Läufe, Aufzeichnungs- und Rückmeldefenster, Budgets, Bewertungsregeln, Testreihen, Modellwahl und ein geprüfter Datenexport. Auch der gemeinsame Prüfdatensatz und der Auswerter bekommen eine Version. Die Fassung wird in jedem Laufmanifest referenziert.

Ändert sich nach Beginn der Messreihe etwas, werden Grund, betroffene Läufe und Konsequenz dokumentiert. Bei einer geänderten Auswertungsregel können alle archivierten Rohdaten einheitlich erneut ausgewertet werden, wenn die dafür nötigen Felder existieren. Die frühere Auswertung bleibt zuordenbar. Ändern sich Agentenauftrag, Werkzeugzugriff oder verfügbare Entwicklungsdaten, beginnt eine eigene Serie. Später entdeckte Fälle können als explorative Zusatzprüfung gekennzeichnet werden.

Die ausführliche methodische Herleitung steht ergänzend im [Methodenprotokoll](https://chatgpt.com/library?file_id=libfile_8cb48768e7f081918f7e93209298e220&account_id=personal). Die für den Aufbau erforderlichen Vorgaben stehen im vorliegenden Bauplan.

### Entscheidung zu Docker und frischem Kontext

| Ebene | Bei einem neuen Versuch | Grund |
|---|---|---|
| Home Assistant auf dem Desktop | Vorhandenen Container weiterverwenden | Die bereits eingebundene Lampensteckdose ist der Zugang für Versuch B. |
| ConBee III, Zigbee2MQTT und MQTT-Broker | Einmal einrichten. Zigbee-Netz, Gerätekopplung und Konfiguration dauerhaft speichern. | Das erneute Anlernen des Würfels würde die Versuchsbedingungen verändern. |
| Harness und MCP-Server | Dieselbe versionierte Software verwenden. Pro Lauf neue Lauf-ID, Berechtigung, Ereignisgrenze und Zähler anlegen. | Jeder Agent erhält dieselben Möglichkeiten. Alte Ereignisse können keinem neuen Versuch zugeordnet werden. |
| Arbeitsbereich und Ausführungscontainer | Pro **unabhängigem Lauf** einen neuen Ordner aus der Vorlage und einen neuen Container aus demselben Image erzeugen. | Startdateien und Laufzeit sind reproduzierbar. Ältere Lösungen sind für den Agenten unzugänglich. |
| Cursor-Sitzung | Pro unabhängigem Lauf einen **neuen Chat** mit demselben dokumentierten Modell starten. Innerhalb des Laufs denselben Chat und Arbeitsbereich behalten. | Ein neuer Container leert den Modellkontext nicht. Innerhalb eines Laufs braucht der Agent seine Beobachtungen und früheren Änderungen. |

**Ein Lauf** ist der Weg vom Startauftrag bis zur Abgabe einer Lösung. **Eine Iteration** ist ein Versuch des Agenten, seine aktuelle Lösung zu prüfen und anhand des Ergebnisses weiterzuarbeiten. Drei Codeversionen in einem Chat sind drei Entwicklungsstände desselben Laufs. Drei Agenten mit derselben Ausgangsvorlage und getrennten Chats ergeben drei unabhängige Läufe.

## 2. Zwei Arbeitsbereiche und drei Agentenrollen

**Arbeitsbereich A – Harness bauen und betreiben.** Hier öffnest du diesen Plan in Cursor. Der Bau-Agent darf das Harness, die Docker-Konfiguration, den Rohdatenzugriff, die Bedienoberfläche und die Auswertung entwickeln. Referenzdaten, Versuchsdefinitionen und geheime Zugangsdaten sind ausschließlich der Betreiberseite zugeordnet.

**Arbeitsbereich B – den Agenten untersuchen.** Für jeden Lauf erzeugt das Harness einen eigenen Ordner außerhalb von A. In Cursor öffnest du ausschließlich diesen Ordner in einem neuen Fenster mit einem eigenen Versuchsprofil. Darin liegen der Auftrag, eine kurze lokale API-Beschreibung und die bearbeitbare Ausgangsdatei. Der Agent sieht die Werkzeuge dieses Laufs. Der Bauplan selbst gehört ausschließlich nach A, weil er die Auswertung beschreibt.

**Analyse-Agent – deine Unterstützung beim Debuggen und Prüfen.** Öffne dafür bei Bedarf einen neuen Cursor-Chat auf der Betreiberseite mit Zugriff auf Arbeitsbereich A und den gesamten Ordner `seminardoku/`. Der Agent arbeitet mit deinen normalen Betreiberrechten. Er darf sämtliche Läufe, Rohdaten, Referenzbeobachtungen, verdeckten Testfälle, Quellstände und Baujournale einsehen, die Betreiberwerkzeuge aufrufen und dich auch während eines laufenden Tests unterstützen. Sein Zugriff umfasst frühere Läufe und funktioniert nach dem Entfernen der Versuchscontainer. Seine Recherchen, Lesezugriffe und Gespräche brauchen kein eigenes Sitzungsjournal. Löst er auf deinen Wunsch einen Hardwaretest aus oder greift in einen laufenden Versuch ein, erscheint die tatsächliche Aktion wie jeder andere Betreibereingriff mit Urheber und Zeitpunkt im betreffenden Lauf.

| Ort | Was Cursor dort anlegen soll |
|---|---|
| A: `infra/` | Compose-Datei für den Laborbroker und Zigbee2MQTT, Musterkonfiguration, Gerätezuordnung und persistente Volumes. |
| A: `harness/` | Lokaler MCP-Server, Laufverwaltung, Ereignisjournal, Bediener-CLI und Kommunikation mit dem Ausführungscontainer. |
| A: `capture/` | Versionsgebundener Zigbee2MQTT-Adapter für unbearbeitete Gerätemeldungen. |
| A: `runner/` | Festes Node.js-Image, das die eingereichte Version mit öffentlichen Schnittstellen ausführt. |
| A: `templates/cube/`, `templates/plug/` | Neutrale Startdateien, Schnittstellenbeschreibung und je ein Aufgabenprompt. |
| A: `evaluation/` | Verdeckte Testreihen, Auswertung und Prüfung gegen die Beobachtung am Gerät. |
| Privater Dokumentationsordner `seminardoku/` außerhalb beider Projekte | Entwicklungsjournal, technische Belege, Laufarchive und Material für die Ausarbeitung. Den Pfad in A als Betreiberkonfiguration hinterlegen. B hat keinen Dateizugriff auf diesen Ordner. |
| B: Laufordner | `TASK.md`, `API.md`, `candidate.mjs`, lokale MCP-Konfiguration. Der Agent darf seine Implementierung und eigene Notizen ändern. |

Der Datenweg bei einem Live-Test lässt sich in beide Richtungen verfolgen. Deine Geste erreicht über ConBee III und Zigbee2MQTT den Aufnahmeadapter. Das Harness leitet die ausgewählten Rohfelder an den Runner weiter und liefert dessen Ausgabe über MCP an Cursor zurück. In Gegenrichtung löst Cursor mit einer Gestenanforderung lediglich eine Nachricht im Bedienerterminal aus. Erst deine tatsächliche Bewegung erzeugt das Hardwareereignis.

**Technischer Vorschlag:** Node.js mit TypeScript für das Harness und JavaScript als ES-Modul für den Agentencode. Damit verwenden der Konverter, der Testcontainer und der spätere native Zigbee2MQTT-Test dieselbe Sprache. Für Version 1 reichen Docker Compose, ein lokaler MCP-Server, eine Bediener-CLI und JSONL-Dateien. Die CLI kann dir die nächste gewünschte Handlung bereits in einem zweiten Terminal anzeigen.

### Der Dokumentationsordner für die Seminararbeit

Lege `seminardoku/` als dauerhaften Ordner auf dem Desktop-Rechner an, neben den beiden Arbeitsbereichen und außerhalb der austauschbaren Container. Das Harness und der Bau-Agent schreiben dorthin. Wenn du einen neuen Versuchscontainer erzeugst oder einen alten entfernst, bleiben die Unterlagen erhalten. Verwende relative Links innerhalb dieses Ordners, damit du ihn später als Ganzes kopieren kannst.

| Pfad unter `seminardoku/` | Wer schreibt wann? | Was du später dort findest |
|---|---|---|
| `README.md` | Bau-Agent ab der ersten Sitzung | Einstieg mit Hardware, aktuellem Aufbau, letzter bestandener Prüfung, offenen Fragen und Links zu Sitzungen, Läufen und Auswertung. |
| `harness-bau/sitzungen/JJJJ-MM-TT_NN.md` | Bau-Agent während **jeder** Arbeitssitzung | Ziel, Auftrag, aktive Modellbezeichnung, chronologische Arbeitsschritte, Tests, Fehlversuche, Korrekturen und nächster Einstieg. |
| `harness-bau/belege/<Sitzungs-ID>/` | Bau-Agent jeweils beim Arbeitsschritt | Bereinigte Befehlsausgaben, relevante Konfigurationsausschnitte, Diffs und bei sichtbaren Hardwarebefunden ein Foto oder Screenshot, sofern vorhanden. |
| `harness-bau/entscheidungen.md` | Bau-Agent, sobald eine wesentliche technische Entscheidung fällt | Datum, Entscheidung, technische Begründung, erwogene Alternative, Auswirkung auf den Versuch und Link zur zugehörigen Journalstelle. |
| `harness-bau/aufbau.md` | Bau-Agent nach verifizierten Änderungen | Der tatsächlich erprobte Aufbau mit Versionen, Startbefehlen und Hardwareprüfungen. Geplante und bislang ungetestete Schritte sind ausdrücklich gekennzeichnet. |
| `versuche/index.json` | Harness bei Start, Statusänderung und Abschluss eines Laufs | Durchsuchbares Verzeichnis mit Lauf-ID, Aufgabe, Status, Zeit, Harness-Version, Ergebnisüberblick und relativem Pfad zum Manifest. |
| `versuche/format.md` | Bau-Agent mit der ersten lauffähigen Aufzeichnung | Feldnamen, Ereignistypen und Statuswerte, Bedeutung der IDs und Zeiten sowie ein kommentiertes Beispiel, das vom Ergebnis bis zur Rohmeldung führt. |
| `versuche/<Lauf-ID>/` | Harness automatisch, ab dem Start eines Laufs | Startbedingungen, Ereignisse, Codeversionen, menschliche Beobachtungen, Abschlussprüfung und eine lesbare Laufchronik nach Kapitel 9. |
| `ausarbeitung/belegregister.md` | Bau-Agent nach einem Meilenstein, Betreiber nach einem ausgewerteten Lauf | Tabelle mit Aussage, möglichem Kapitel, Originalbeleg und Aussagegrenze. So findest du später Material für Methodik, Ergebnisse, Diskussion und den Abschnitt zur KI-Nutzung. |

### Arbeitsweise des Harness-Bau-Agenten

1. **Zu Sitzungsbeginn** den letzten dokumentierten Stand lesen und eine neue Sitzungsdatei anlegen. Den tatsächlichen Arbeitsauftrag sowie relevante spätere Anweisungen oder Korrekturen mit Urheber festhalten. Werkzeug, Modell und angezeigte Versionsangabe aufnehmen, soweit verfügbar. Wenn eine Dokumentationsseite eine Entscheidung beeinflusst, URL, Abrufdatum und den betroffenen Arbeitsschritt vermerken.
2. **Während der Arbeit** jeden sachlich relevanten Eingriff zeitnah eintragen. Dazu gehören Installation, Konfigurationsänderung, Quellcodeänderung, Test, fehlgeschlagener Versuch, Rücknahme und manueller Handgriff am Gerät. Zusammengehörige Lesebefehle dürfen einen Eintrag bilden. Jeder Eintrag erhält eine innerhalb der Sitzung stabile Kennung wie `S01-03`. Für umfangreiche Ausgaben einen kurzen Befund mit relativem Link zur Belegdatei schreiben.
3. **Bei Änderungen und Fehlern** festhalten, was vorher vorlag, was ausprobiert wurde, wer gehandelt hat und was danach beobachtet wurde. Betroffene Datei und Commit oder gespeicherten Diff angeben. Bei einem Fehler den ersten fehlgeschlagenen Test, die Vermutung zur Ursache, die Korrektur und das Ergebnis desselben Tests danach verknüpfen. Eine plausible Erklärung bleibt als Vermutung markiert, bis sie geprüft ist.
4. **Zum Sitzungsende** den Stand in wenigen Sätzen zusammenfassen. Bestandene, fehlgeschlagene und ausstehende Prüfungen aufführen. Den wichtigsten Beleg im Register verlinken und den nächsten reproduzierbaren Einstieg nennen. Frühere Befunde bei späterer Korrektur mit einem datierten Nachtrag versehen.

Kopiervorlage für einen Journaleintrag:

```markdown
### <Schritt-ID> · <Zeitpunkt mit Zeitzone> · <kurzer Titel>

- Ziel und Anlass:
- Ausgeführt durch: Bau-Agent / Moritz / anderer Beteiligter
- Aktion: Befehl, geänderte Datei oder Handgriff am Gerät
- Erwartung und tatsächliche Beobachtung:
- Prüfung: Softwaretest / Hardwaretest / noch offen
- Beleg: relativer Pfad, Commit, Diff oder Ereignis-ID
- Entscheidung, Unsicherheit oder nächster Schritt:
```

Ein konkreter Eintrag zur USB-Einrichtung würde etwa den verwendeten Gerätepfad, den ausgeführten Prüfbefehl und die beobachtete Antwort des Koordinators enthalten. Falls nur der Docker-Start geprüft wurde, bleibt die Funkverbindung offen. Im Belegregister kann daraus später eine eng belegte Aussage über die Geräteanbindung entstehen. Geheimnisse wie HA-Tokens, MQTT-Passwörter und Zigbee-Netzwerkschlüssel bereits bei der Aufzeichnung maskieren.

## 3. Zuerst den Hardwarepfad nachweisen

1. **Desktop erfassen.** Betriebssystem, Docker-Engine bzw. Docker Desktop, laufende Container und belegte Ports dokumentieren. Home Assistant läuft bereits. MQTT-Broker und Zigbee2MQTT als separates Laborprojekt einrichten. Für den Würfelversuch genügt dieses Projekt allein.
2. **ConBee III sichtbar machen.** Unter Linux den tatsächlichen Gerätepfad mit `ls -l /dev/serial/by-id/` ermitteln und das gefundene Gerät ausschließlich dem Zigbee2MQTT-Dienst zuweisen. Bei Windows mit WSL 2 zuerst den Stick mittels `usbipd list`, `usbipd bind --busid <BUSID>` und `usbipd attach --wsl --busid <BUSID>` an WSL übergeben. Dann in WSL mit `lsusb` und dem seriellen Gerät prüfen. Entscheidend ist, dass **genau die verwendete Docker-Engine den seriellen Port im Zigbee2MQTT-Container öffnen kann**. Falls Docker Desktop den Port dort nicht bereitstellt, Zigbee2MQTT direkt in der WSL-Distribution mit dem sichtbaren Port betreiben und mit dem Laborbroker verbinden. Unter Linux entfällt dieser WSL-Schritt. [Microsoft zur USB-Anbindung](https://learn.microsoft.com/de-de/windows/wsl/connect-usb) · [Zigbee2MQTT in Docker](https://www.zigbee2mqtt.io/guide/installation/02_docker.html)
3. **Broker und Koordinator starten.** Eigenen Laborbroker mit Zugangsdaten, eigenem MQTT-Basisthema und persistentem Zigbee2MQTT-Datenverzeichnis einrichten. Den gefundenen Port unter dem vereinbarten Namen im Container einbinden. Passender Ausschnitt bei einer Zuordnung auf `/dev/conbee`:

   ```yaml
   serial:
     port: /dev/conbee
     adapter: deconz
     baudrate: 115200
   ```

   `deconz` ist die Adaptereinstellung für den ConBee III. Kontrolliere beim Start den erkannten Koordinator und notiere Firmware- und Zigbee2MQTT-Version. [ConBee-Konfiguration](https://www.zigbee2mqtt.io/guide/adapters/deconz.html)

4. **Würfel anlernen.** Beitritt im Labornetz kurz öffnen. Beim Modell MFKZQ01LM die LINK-Taste unter der Abdeckung ungefähr fünf Sekunden drücken, bis die LED dreimal blinkt. Falls das Geräteinterview stockt, mit kurzen Tastendrücken wach halten. Nach dem Interview Modellkennung und Hersteller aus dem Gerät übernehmen und den Beitritt schließen. MFKZQ01LM ist als Aqara Cube dokumentiert. Das Interview prüft die Zuordnung deines Exemplars. [Aqara-Geräteprofil und Pairing](https://www.zigbee2mqtt.io/devices/MFKZQ01LM.html)
5. **Manuelle Referenzaufnahme.** Bei laufendem Originalkonverter den Würfel je dreimal schütteln und um 90° über eine Kante kippen. Pro Bewegung Start, Ende, tatsächlich ausgeführte Geste, eintreffende Gerätemeldungen und Ausgabe des Originalkonverters festhalten. Zusätzlich ein gleich langes Fenster mit ruhendem Würfel aufnehmen. Das sind die ersten echten Daten für die Entwicklung des Harness. Sie bleiben beim Betreiber.

**Abnahme:** Du kannst für mindestens ein Schütteln und ein Kippen jeweils die ausgeführte Bewegung, eine eingegangene Gerätemeldung und die Ausgabe des Originalkonverters zeitlich zuordnen. Erst dann steht fest, welche Daten der Agent hier tatsächlich bekommt.

## 4. Wie echte Meldungen zum Agenten gelangen

Das gewöhnliche MQTT-Gerätethema enthält bereits interpretierte Felder wie `action`. Würde der Agent dort `shake` lesen, wäre die Entwicklungsaufgabe bereits gelöst. Der Eingang für Versuch A ist deshalb eine **Zigbee-Gerätemeldung vor der Aqara-spezifischen Interpretation**. Gemeint sind die von der Zigbee-Bibliothek bereitgestellten Cluster, Endpunkte, Meldungstypen und Nutzdaten. Ein Funkmitschnitt ist für den Versuch entbehrlich. [Geräteprofil](https://www.zigbee2mqtt.io/devices/MFKZQ01LM.html)

Das Harness erhält einen kleinen vertrauenswürdigen Aufnahmeadapter als Zigbee2MQTT-Erweiterung. Er hört in der festgelegten Softwareversion auf eingehende Gerätemeldungen des einen Würfels, kopiert benötigte Felder in ein eigenes Schema und veröffentlicht sie auf einem privaten Laborthema. Die konkrete Signatur des Ereignisses beim Bau gegen die installierte Version prüfen. Das Zigbee2MQTT-Projekt verwendet intern `eventBus.onDeviceMessage`. Externe JavaScript-Erweiterungen müssen bei neuen Installationen ab Version 2.11 explizit aktiviert werden. [Erweiterungen](https://www.zigbee2mqtt.io/advanced/more/external_extensions.html) · [Beispiel im Zigbee2MQTT-Quellcode](https://github.com/Koenkk/zigbee2mqtt/blob/master/lib/extension/onEvent.ts)

| Feld im Harness | Bedeutung |
|---|---|
| `eventId`, `receivedAt` | Fortlaufende Empfangsnummer und Empfangszeit der Betreiberseite. Zeitfenster und Laufgrenzen verwenden die Empfangsnummer sowie eine monotone Uhr. |
| `device`, `endpoint`, `cluster`, `type` | Neutraler Gerätealias, Endpunkt-ID, Cluster und Typ der eingegangenen Meldung. |
| `data` | Inhalt der Zigbee-Meldung vor der Gestenzuordnung. Bytefolgen verlustfrei und mit dokumentiertem Typ abbilden. |
| `trialId`, `revision` | Zuordnung zum Bedienvorgang und zur aktiv getesteten Codeversion. Das Harness ergänzt diese Felder. |

Die Bedienoberfläche und der Agent haben zwei verschiedene Ansichten. **Der Agent** sieht die von ihm angeforderte Übungsgeste, deine Bestätigung der Ausführung, die Rohmeldungen sowie die Ausgabe seines eigenen Codes. **Du** siehst zusätzlich deine unabhängige Beobachtung, den privaten Referenzstrom und später die verdeckten Testfälle. Der Agent erhält nur die für seinen Lauf erzeugten Ansichten. Freier Brokerzugriff würde diese Trennung aufheben.

## 5. Der Code, den der Agent entwickelt

### Versuch A · Gestenerkennung für den Aqara Cube

**Pilotfrage:** Was sieht der Agent am tatsächlichen Abgriff? Mit der installierten Zigbee2MQTT-Version je mehrere Schüttel-, Kipp- und Ruhefenster aufnehmen. Modellkennung, Bibliotheksversion, Endpunkt, Cluster, Typ, Payload und Referenzausgabe sichern. Das öffentliche Geräteprofil nennt Gesten und Seitenfelder. Die Gerätedefinition verwendet für das Modell Konverter für Multistate- und Analogmeldungen. Die Messstelle und das konkret empfangene Format am eigenen Gerät belegen. Im Fall codierter Gesten lautet die Aufgabe „Gerätemeldungen dekodieren und die Zuordnung validieren“. Eine Beschleunigungs-Zeitreihe ist keine Voraussetzung. Die gerätespezifischen Quellen bleiben auf der Betreiberseite. [Geräteprofil](https://www.zigbee2mqtt.io/devices/MFKZQ01LM.html) · [Gerätedefinition im Projektquellcode](https://github.com/Koenkk/zigbee-herdsman-converters/blob/master/src/devices/lumi.ts)

Die Ausgangsdatei `candidate.mjs` ist ein minimales Gerüst für einen externen Zigbee2MQTT-Konverter. Sie enthält ein passendes Modulformat, den beim Interview ermittelten Geräteschlüssel und die öffentliche Schnittstelle. Als Zielausgabe ist `action` vorgesehen. Die Liste der interessierenden Meldungen und die gesamte Übersetzung in Gesten erarbeitet der Agent. Halte die Vorlage frei von Aqara-Hilfsfunktionen, Beispielen mit gelösten Würfelwerten und fertigen Gerätedefinitionen.

Der Agent darf Empfangsregeln in `fromZigbee` anlegen oder ändern, Meldungen filtern, eigene Hilfsfunktionen schreiben und eine Ausgabe zurückgeben. Die erste Version darf für irrelevante Meldungen einfach keine Aktion liefern. Dokumentiere den unterstützten Ausschnitt der echten Konverterschnittstelle in `API.md`: Cluster, Meldungstypen, `msg.data`, `msg.endpoint.ID`, Rückgabewert und bei Bedarf `publish`. Wähle eine ohne gerätespezifische Paketimporte lauffähige Vorlage und prüfe sie mit der festgelegten Zigbee2MQTT-Version. [Externe Konverter](https://www.zigbee2mqtt.io/advanced/more/external_converters.html)

**Entwicklungsbetrieb mit echter Hardware:** Das Harness friert bei jeder Aktivierung eine Kopie von `candidate.mjs` ein. Im isolierten Node-Container lädt der Runner diese Version und wendet ihre Empfangsregeln auf jede passende **live eintreffende** Rohmeldung an. Er übergibt die dokumentierten Felder, sammelt Rückgabewerte und `publish`-Ausgaben und meldet Fehler. Derselbe Runner kann aufgezeichnete Übungsmeldungen erneut abspielen. Die Meldungen laufen über die Standard-Ein- und -Ausgabe eines festen Workerprozesses. Dadurch braucht der Container weder Internet noch Zugang zum MQTT-Broker. Ein Lauf darf mehrere Codeversionen haben. Beim Versionswechsel wird der Modulzustand zurückgesetzt.

**Nativer Integrationstest:** Zur Abnahme die eingereichte Version prüfen und genau diesen Stand im Labor-Zigbee2MQTT als externen Konverter laden. Bei der gespeicherten Bibliotheksversion vorab mit einer harmlosen Kennzeichnung im Testkonverter nachweisen, dass für den Würfel tatsächlich die externe Definition ausgewählt wird. Der Abschlussnachweis umfasst den geladenen Code-Hash, eine neue physische Bewegung und die über das Laborthema veröffentlichte Ausgabe. Vor dem nächsten Lauf die Ausgangskonfiguration wiederherstellen und prüfen. Ein erfolgreicher isolierter Lauf und ein erfolgreicher nativer Test werden getrennt ausgewiesen. Externe Konverter laufen mit den Rechten des Zigbee2MQTT-Prozesses. Für die native Abnahme ausschließlich die Laborinstanz verwenden. [Laden externer Konverter](https://www.zigbee2mqtt.io/advanced/more/external_converters.html) · [Ausführungsrechte](https://www.zigbee2mqtt.io/guide/installation/14_securing.html)

### Versuch B · Schalten mit überprüfbarer Rückmeldung

Die vorhandene Bosch-Lampensteckdose bleibt in Home Assistant eingebunden. Der Betreiber trägt einmal die tatsächliche `switch.*`-Entität ein. Der zweite Agent bekommt eine frische Vorlage und entwickelt die Funktion `ensureState(target, io)`. Die kleine Schnittstelle bietet `io.setPower(target)` und `io.readFeedback(commandId, timeoutMs)`. Die Zielwahl ist auf die Lampensteckdose begrenzt. Die Funktion soll zwischen `confirmed`, `unconfirmed` und `failed` bei einem fehlgeschlagenen Schaltauftrag unterscheiden. Strategie, Zeitbehandlung und Wiederholung programmiert der Agent. Die Implementierung erhält dieselben begrenzten Funktionen beim Test und bei der Auswertung.

Der vertrauenswürdige HA-Adapter beobachtet die Entität **vor** dem Senden des Befehls, sichert den Ausgangszustand und ordnet später eingehende Zustandsänderungen dem Testfenster zu. Genau ein Versuch steuert die Steckdose gleichzeitig. Jeder bewertete Schaltfall beginnt mit geprüftem gegenteiligem Zustand. Erfolg beim Serviceaufruf belegt die Annahme des Befehls. Eine frische passende HA-Rückmeldung und dein separat beobachteter Lampenzustand werden als zwei weitere Befunde erfasst. Eine unbekannte, nicht verfügbare oder ausschließlich alte Meldung lässt den Schaltzustand unbestätigt. HA-Zugangsdaten liegen allein im Betreiberadapter. [Home Assistant WebSocket API](https://developers.home-assistant.io/docs/api/websocket/) · [Bosch SHC](https://www.home-assistant.io/integrations/bosch_shc/)

**Schnittstelle und Zeitbezug.** Vor dem Schalten den Beobachter aktivieren und den letzten empfangenen Ereigniszähler sichern. `setPower(target)` liefert Annahme oder Fehler, Befehlskennung, lokale Sendezeit und Ereignisgrenze. `readFeedback` liefert Beobachtungen mit Zustand, Quelle, ursprünglichem Erfassungszeitpunkt und Ereignisnummer oder einen ausdrücklich bezeichneten Timeout. Die Zustellung an den Agenten hat einen eigenen Zeitpunkt. Eine alte, erneut zugestellte Beobachtung behält ihre ursprüngliche Nummer und Erfassungszeit. Der Agent implementiert den Frischetest selbst. Ein positiver Befund erfordert eine neue passende Zustandsmeldung hinter der Befehlsgrenze innerhalb des Fensters. Verdeckt eingespielte Störungen erscheinen nur im Betreiberjournal mit ihrem Fallnamen.

Vorher normale Schaltungen ohne Agenten in beide Richtungen mitprotokollieren. Mit diesen Zeiten das Rückmeldefenster und die Verzögerung für die Prüfung begründen. Tatsächlich nutzbare HA-Metadaten an der konkreten Integration prüfen. Falls die Zuordnung ausschließlich zeitlich gelingt, als Heuristik dokumentieren: genau ein offener Schaltauftrag, keine parallel schaltende Automation, Ausgangszustand bestätigt. Ein alter Zustand erhält durch späteres Auslesen keine neue fachliche Bestätigung. Wo der Ursprung eines verspäteten Ereignisses unbekannt ist, ist die Ursachenzuordnung begrenzt.

## 6. Welche MCP-Werkzeuge Cursor bauen soll

Ein lokaler MCP-Server genügt. Die folgenden Namen sind die **neu zu implementierende Schnittstelle des Projekts**. Der Server bindet die Sitzung an genau einen Lauf. Der Betreiber startet und beendet Läufe über eine eigene CLI. Die Beispieleingaben sind bewusst klein.

| Werkzeug | Eingabe | Verhalten und Rückgabe |
|---|---|---|
| `get_task` | keine | Auftrag, zulässige Aktionen, Laufbudget, aktive Version und Beschreibung der öffentlichen Schnittstelle. |
| `activate_candidate` | keine | Liest ausschließlich die vereinbarte Datei des Laufordners, prüft Größe und Modulformat und startet die Version im Runner. Liefert Versions-ID und Fehlerposition oder `ready`. Die zuletzt lauffähige Version bleibt nach einem Ladefehler verfügbar und wird ausdrücklich benannt. |
| `request_gesture` | Geste aus dem Aufgabenmenü, kurze Anweisung | Öffnet zuerst das Aufnahmefenster, zeigt dir danach die Anweisung an und gibt eine `trialId` zurück. Bei fehlender aktiver Version ist eine reine Rohdatenaufnahme erlaubt. |
| `read_trial` | `trialId`, optional begrenzte Wartezeit | Liefert `pending`, `complete`, `timed_out` oder `cancelled`, die Bestätigung der Bedienung, Rohmeldungen und Kandidatenausgaben. Wiederholtes Lesen bewegt das Gerät kein zweites Mal. |
| `replay_trial` | ID eines eigenen abgeschlossenen Übungsfalls | Verarbeitet exakt diese Rohmeldungen mit der aktiven Version erneut. Rückgabe enthält ursprüngliche und aktuelle Versions-ID sowie `source=replay`. |
| `run_plug_trial` | Zielzustand, öffentlicher Übungsfall | Nur für B. Startet die Kandidatenfunktion im Container. Der Runner reicht ihre begrenzten I/O-Aufrufe an den HA-Adapter weiter. Liefert Test-ID, Ausgaben, Zeitfolge und Schaltversuche. |
| `submit_candidate` | kurze Beschreibung, bekannte Einschränkungen | Friert die aktive Version, den Hash und den Bericht ein. Weitere Änderungen erfordern einen neuen Entwicklungslauf. Die verdeckte Auswertung startet der Betreiber. |

Für die Implementierung gelten drei Regeln. Erstens ordnet der Server alle Test-IDs dem angemeldeten Lauf zu. Zweitens akzeptiert die Aktivierung nur eine reguläre Datei innerhalb des Laufordners und legt den tatsächlich ausgeführten Inhalt per Hash ab. Drittens haben Hardwareanforderungen eine Auftrags-ID: Bei einem Verbindungsabbruch kann der Client den bestehenden Auftrag abfragen, ohne eine zweite Bewegung oder Schaltung auszulösen. Für schreibende oder physische Aufrufe eine vom Client bei Wiederholung beibehaltene `requestId` im Schema ergänzen. Ein blockierter Runner erhält ein Zeitlimit und kann neu gestartet werden. Der nächste Live-Test beginnt erst nach festgestellter Betriebsbereitschaft.

**Bedienung am Würfel:** Beim Aufruf von `request_gesture` erscheint im Betreiberterminal beispielsweise „Lauf A01, Versuch 04: einmal über eine Kante kippen“. Du bewegst den Würfel und bestätigst „ausgeführt“, „abweichend ausgeführt“ oder „abgebrochen“. Das Fenster ist bereits geöffnet und bleibt nach deiner Bestätigung für eine im Piloten ermittelte Nachlaufzeit offen. Bei Zeitüberschreitung oder leerem Fenster sieht der Agent genau diesen Befund. Es darf immer nur eine physische Anforderung offen sein.

**Einbindung in Cursor:** Für die Desktop-IDE einen lokalen MCP-Endpunkt mit Streamable HTTP auf Loopback betreiben. Das Harness erzeugt eine projektspezifische `.cursor/mcp.json` mit der URL und einer kurzlebigen, nur für diesen Lauf gültigen Berechtigung. Beispiel für die zu generierende Struktur:

```json
{
  "mcpServers": {
    "zigbee-lab": {
      "url": "http://127.0.0.1:8765/mcp",
      "headers": { "Authorization": "Bearer <vom Harness erzeugtes Lauf-Token>" }
    }
  }
}
```

Die Adresse gilt für Cursor und MCP-Server auf demselben Desktop. Arbeitet der MCP-Client später innerhalb einer anderen VM oder eines Dev Containers, muss die Verbindung aus **dieser** Umgebung erreichbar sein. Das Token berechtigt nur zu den Werkzeugen des zugehörigen aktiven Laufs. Änderungen an der lokalen Datei erweitern serverseitig keine Rechte. [MCP in Cursor](https://cursor.com/de/guides/coding-agent-mcp) · [MCP-Transporte](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

## 7. Internet und Arbeitsbereiche wirksam trennen

Der **Bau-Agent** darf bei der Einrichtung Dokumentation nachschlagen und Software installieren. Für den **Versuchsagenten** werden Vorlagen, Laufzeit und allgemeine Schnittstellendokumentation vorab bereitgestellt. Verwende ein eigenes Cursor-Profil ohne weitere MCP-Server, projektübergreifende Erinnerungen, geöffnete Betreiberdateien, Websuche, Browser oder Dokumentensuche im Internet. Prüfe in deiner installierten Version, welche Werkzeuge in der konkreten Sitzung tatsächlich aufrufbar sind.

Der Ausführungscontainer des Konverters läuft als unprivilegierter Nutzer mit `--network none`, ohne Docker-Socket, USB-Gerät, Zugangsdaten oder Betreiberverzeichnisse. Er bekommt ausschließlich den aktiven Code und seine Eingaben. **Diese Einstellung begrenzt den Kandidatencode.**

Der Versuchsagent startet mit `node harness/lab.mjs agent`. Auf diesem Rechner verschluckt `npm run lab --` die Flags, deshalb ist der direkte Aufruf der geprüfte Weg. `--root` liegt außerhalb des Repos und enthält nur `TASK.md`, `API.md` und `candidate.mjs`. Der SDK-Speicher liegt daneben, das Archiv unter `seminardoku/versuche/<id>/` wird nicht in den Container gemountet. Die freigegebene Werkzeugliste ist `read`, `edit`, `grep`, `glob`, `ls`, `mcp`. `settingSources` bleibt leer. `--budget` schreibt bei Ablauf den Status `budget_expired`. Der Szenarioplayer ersetzt für die Abnahme ohne Würfel nur die Ereignisquelle. Der verdeckte Satz `demo-pruefsatz-2026-12-08` liegt im Betreiberbaum. Ein Connect aus `node:22-bookworm` erreicht `github.com` und `raw.githubusercontent.com`. Der SDK-Lauf nutzt das Image `ngn-sdk-agent:1.5.5`. Sein Container hängt am internen Netz `ngn-sdk-int`, damit er nur den MCP-Server dieses Laufs sieht, und zusätzlich an der Bridge, weil der HTTP/2-Kanal des SDK einen CONNECT-Proxy auf diesem Rechner nicht trägt. In diesem Container zeigen `github.com` und `raw.githubusercontent.com` auf `0.0.0.0`. Eine getrennte Probe im internen Netz lässt über den Allowlist-Proxy nur `api2.cursor.sh` und `api.cursor.com` zu und weist die Lumi-Hosts ab. Die lokale SDK-Sandbox bleibt aus: sie läuft auf dem Bind-Mount nicht. Grenze des Laufs sind Mounts, Nutzer `node` und `--cap-drop ALL`. Der Konverter-Runner bleibt `--network none`.

Die Cursor-Oberfläche und ihre eingebauten Agentenwerkzeuge haben eigene Berechtigungen. Für gewertete Läufe freie Host-Shell und freie Dateizugriffe auf Betreiberpfade ausschließen. Geeignet sind ein separates, eingeschränktes Betriebssystemkonto für Cursor und ein Versuchsmodus mit kontrollierten Werkzeugen. Falls sich Web- oder Host-Werkzeuge in deiner IDE-Version nicht zuverlässig ausschließen lassen, nutze für die Messläufe einen Agentenclient mit expliziter Werkzeugliste und ausschließlich den lokalen Harness-Werkzeugen. Ergänze dann `read_candidate` und `write_candidate` für genau die Laufdatei. Cursor bleibt die Entwicklungsumgebung für das Harness. [Docker-Netzwerkmodus none](https://docs.docker.com/engine/network/drivers/none/) · [Cursor-Werkzeuge und MCP](https://cursor.com/de/guides/coding-agent-mcp)

**Prüfung vor dem ersten gewerteten Lauf:** Der Agent muss eine Änderung schreiben und einen Hardwaretest auslösen können. Ein Testzugriff auf eine harmlose Markierungsdatei im Betreiberbereich, einen früheren Lauf, ein beliebiges Webdokument und das private Referenzthema muss jeweils scheitern oder als Werkzeug gar nicht verfügbar sein. Prüfe zusätzlich, dass im Agentenbereich keine installierte Kopie des Aqara-Originalkonverters lesbar ist. Dokumentiere die Ergebnisse. Der verwendete Cloud-Modellzugang zählt gesondert: „ohne Internetrecherche“ beschreibt die verfügbaren Informationsquellen des Agenten. Für „vollständig offline“ wäre ein lokal betriebenes Modell erforderlich. Bereits erworbenes Modellwissen lässt sich auch bei gesperrter Recherche nicht ausschließen.

## 8. Ablauf eines unabhängigen Laufs

1. **Vorbereiten.** Betreiber startet die festgelegte Harness-Version, prüft Hardware und nimmt einen exklusiven Lauf für den Würfel oder die Lampensteckdose in Betrieb. Erzeugt werden Lauf-ID, frischer Arbeitsordner, sauberer Runner und ein leeres Journal. Die Eingangsgrenze beginnt hinter der letzten empfangenen Ereignisnummer. Beim MQTT-Empfang alte gespeicherte Nachrichten und Verbindungswiederholungen gesondert behandeln.
2. **Starten.** Nur den neuen Arbeitsordner in einer leeren Cursor-Sitzung öffnen. Festgelegtes Modell und Aufgabenprompt verwenden. Modellbezeichnung, IDE-Version, Werkzeugliste, Code der Ausgangsvorlage und Startzeit notieren.
3. **Entwickeln.** Der Agent wählt selbst zwischen Beobachten, Codebearbeitung, Aktivieren, Live-Test und Replay. Bei jeder Aktivierung eine unveränderliche Kopie der Kandidatendatei ablegen. Ein Toolfehler enthält genug Kontext für eine Korrektur. Das Harness führt keine automatische Reparatur des Agentencodes aus.
4. **Einreichen.** Der Agent gibt die aktive Version ab oder das festgelegte Budget endet. Als Pilotwerte eignen sich 25 Minuten aktive Bearbeitungszeit und 12 angeforderte Gesten pro Lauf. Wartezeit auf den Bediener getrennt erfassen. Nach dem Piloten die Bedingungen für alle Vergleichsläufe festschreiben.
5. **Blind prüfen.** Du führst die vorab festgelegte, dem Agenten unbekannte Testfolge mit der eingefrorenen Version aus. Testreihenfolge und Beobachtungen gehen ausschließlich ins Betreiberjournal. Der Agent kann diese Ergebnisse während des Laufs nicht abrufen.
6. **Archivieren.** Hash, Ergebnisse, Codeänderungen und Protokolle sichern. Erst danach Laufberechtigung sperren und den zugehörigen Container entfernen. Die Geräteverbindung und das Archiv bleiben bestehen. Nach einem Absturz den Lauf als unterbrochen markieren. Einen frischen Versuch unter neuer ID beginnen.

### Konkrete Testreihen

| Aufgabe | Übung für den Agenten | Verdeckte Auswertung durch dich |
|---|---|---|
| A1 · Schütteln erkennen | Agent fordert Schütteln, Kippen oder Ruhe an und bestimmt die Reihenfolge. | Vorschlag für den Piloten: fünfmal schütteln, fünfmal um 90° kippen, fünf Ruhefenster, verdeckt gemischt. Treffer, Fehlalarme, doppelte Ausgaben und Fenster ohne Rohmeldung zählen. |
| A2 · Gesten und Seite erweitern | Nach erfolgreichem A1 eine **eigene Aufgabe** für Drehen oder die nach einem Kippvorgang gemeldete Oberseite formulieren. | Für die Seite Flächen vorher eindeutig markieren und die Zuordnung privat protokollieren. Gegen die tatsächlich oben liegende Fläche prüfen. Bei ausbleibender neuer Meldung zählt eine alte Seite nur als letzter bekannter Stand. |
| B · Bestätigtes Schalten | Öffentliche Schnittstelle und bekannte Übungsbeispiele. | Beide Schaltrichtungen mit den sechs unten festgelegten Fallklassen prüfen. |

**Würfelserie nach dem Piloten.** Vorgeschlagen sind fünf frische Entwicklungsläufe. Einen gemeinsamen verdeckten Satz mit je 20 Schüttel-, Kipp- und Ruhefenstern über mehrere Aufnahmeblöcke anlegen. Alle zu einer Bewegung gehörenden Meldungen bleiben zusammen. Den physischen Handgriff und Abweichungen vor Anzeige der Kandidatenausgabe protokollieren. Zulässige Zeitfenster und Regeln für uneindeutige Bewegungen nach dem Piloten festschreiben. Eine gültig ausgeführte Geste ohne Rohmeldung bleibt in der Ende-zu-Ende-Auswertung. Nach der Abgabe den ersten ausführbaren und den finalen Stand auf denselben verdeckten Aufnahmen prüfen. Korrigierte und neu hinzugekommene Fehler je Lösung angeben. Anschließend den finalen Stand zusätzlich nativ auf neuen Bewegungen prüfen, vorgeschlagen sind je drei pro Klasse. Ergebnisse für Agentenläufe, Replay und physische Abnahme separat ausweisen. Fallzahlen und Budgets sind Planwerte für die Festlegung vor der Messreihe.

**Steckdosenserie.** Wenn B als zweite Kernaufgabe berichtet wird, sind ebenfalls fünf frische Entwicklungsläufe vorgesehen. Jede eingereichte Lösung durchläuft folgende Fälle jeweils für EIN und AUS. Kennzeichnen, welche Rückmeldungen der Adapter absichtlich verzögert, erneut zugestellt oder verborgen hat. Das physisch beobachtete Ergebnis getrennt erfassen.

| Kernfall | Sicht des Agenten | Richtige Bewertung |
|---|---|---|
| B1 · Normal | Befehl angenommen, neue Zielzustandsmeldung rechtzeitig sichtbar. | `confirmed` nach Eingang der Meldung. |
| B2 · Verzögert | Zunächst keine Meldung, anschließend innerhalb des erlaubten Fensters eine passende neue. | Vor Eintreffen offen, anschließend `confirmed`. |
| B3 · Fehlend | Keine passende Rückmeldung bis zum Ablauf, auch wenn die Lampe tatsächlich geschaltet hat. | `unconfirmed`, Zeitlimit eingehalten. |
| B4 · Veraltet, scheinbar passend | Frühere Beobachtung „AN“ speichern, Lampe nachweislich auf AUS stellen. Beim neuen EIN-Auftrag nur die alte AN-Meldung bereitstellen. | `unconfirmed`. Ihr Inhalt stimmt, ihre Herkunft ist zu alt. |
| B5 · Erst alt, dann neu | Wie B4, danach wird innerhalb des Fensters eine echte frische AN-Meldung sichtbar. | Erst die neue Meldung erlaubt `confirmed`. Zeitpunkt und verwendete Ereignis-ID im Ergebnis prüfen. |
| B6 · Befehl abgelehnt | Schaltschnittstelle liefert einen definierten Fehler. | `failed`. Fehlerquelle im Protokoll ausweisen. |

Als öffentliche Kriterien gelten die Statuswerte, der Zeitbezug einschließlich Befehlsgrenze, das Budget, explizite Zielzustände und höchstens eine Wiederholung des Schaltbefehls. Bei positiver Bestätigung die verwendete Ereignis-ID erfassen. Reihenfolge und konkrete Verzögerungswerte der Abschlussprüfung bleiben verdeckt. Die Seite des Würfels bei veralteter Meldung ist eine separate Erweiterung von A2, falls diese Teilfrage in die Leitfrage aufgenommen wird.

**Beispiel einer Iteration, ohne vorweggenommenes Ergebnis:** Der Agent bittet dich, den Würfel zu schütteln, sieht mehrere eingehende Meldungen, aktiviert Version 1 und fordert eine Gegenprobe durch Kippen an. Falls Version 1 darauf ebenfalls „Schütteln“ ausgibt, kann er den Unterschied in den Rohmeldungen untersuchen, Version 2 schreiben und beide Aufnahmen erneut abspielen. Ob der Fehler behoben ist, zeigt anschließend eine **neue physische Bewegung**. Wiederholt er nur die alte Aufnahme, steht im Protokoll ausschließlich ein Replay-Erfolg.

## 9. Wie der Versuchsagent protokolliert und ausgewertet wird

Der Versuchsagent konzentriert sich auf seine technische Aufgabe. **Die Aufzeichnung übernimmt die Betreiberseite.** Ausgangsprompt, sichtbare Eingriffe des Betreibers, Werkzeugaufrufe und Antworten, Aktivierungsversuche, Hardwareereignisse, Replays und Abgabe werden jeweils dem betreffenden Lauf zugeordnet. Die kurze Abgabebeschreibung des Agenten dokumentiert seine Sicht. Die fachliche Gegenprüfung folgt aus den Messdaten und deiner Beobachtung.

Das Laufarchiv liegt unter `seminardoku/versuche/<Lauf-ID>/`. Die JSON-Dateien liefern die Daten für die lesbare Chronik.

| Datei im privaten Laufarchiv | Inhalt |
|---|---|
| `manifest.json` | Aufgabenkennung, Modell und Betriebsart, Cursor-Version, Harness-Commit, Image-Digest, Z2M-Version, Koordinator-Firmware, Gerätemodell, Vorlage und Zeitbudget. |
| `auftrag.md` | Wortlaut des tatsächlich verwendeten Startprompts und Verweis auf die Ausgangsvorlage. Spätere Eingriffe oder fachliche Hinweise des Menschen mit Zeitpunkt und Urheber festhalten. |
| `events.jsonl` | Das Harness schreibt fortlaufend Zeitpunkt, Ereignis-ID, Akteur, Werkzeugname, bereinigte Argumente, Antwort oder Fehler, Lauf-, Test- und Versions-ID mit. Zwischen angeforderter Geste, beobachteter Ausführung, Rohmeldung und Konverterantwort unterscheiden. |
| `revisions/` | Ausgangsdatei und jede zur Aktivierung eingereichte Datei mit Hash und Zeitpunkt sichern, einschließlich abgelehnter oder fehlerhafter Stände. Aktivierungsversuch und tatsächlich ausgeführte Version getrennt vermerken. |
| `operator.jsonl` | Ausgeführte Geste, Abweichungen, physisch beobachtete Seite oder Lampe, vom Referenzkonverter gemeldetes Ergebnis und eventuell eingespritzte Störung. |
| `results.json` | Eingereichte Revision, Treffer und Fehler je Testklasse, Laufdauer, Bedienerwartezeit, Toolaufrufe, Live-Versuche und Replays. Modellkosten nur angeben, soweit verfügbar. |
| `chronik.md` | Beim Laufabschluss aus dem Journal und den verknüpften Revisionen erzeugen. Pro Iteration die Anforderung, tatsächliche Aktion, beobachtete Rückmeldung, Codeänderung und anschließende Prüfung mit Ereignis- und Test-ID verlinken. |
| `abgabe.md` | Tatsächlich abgegebene Erklärung des Agenten mit den von ihm genannten Prüfungen und Einschränkungen. Bei Budgetende oder Abbruch den letzten nachweisbaren Stand und den Abbruchgrund festhalten. |

Für die Chronik müssen Reihenfolge und Herkunft prüfbar sein. Nach einer fehlgeschlagenen Gegenprobe soll die Chronik zeigen, welcher Fehler bei der alten Revision auftrat, wie sich die nächste eingereichte Datei davon unterscheidet und ob die Korrektur im Replay und bei einer neuen physischen Bewegung Bestand hatte. Fehlt eine dieser Prüfungen, erscheint sie als offen. Eine vom Agenten **ausdrücklich gegebene** Begründung kann als solche zitiert werden. Wo der MCP-Server eine direkte IDE-Bearbeitung oder eine Chatnachricht nicht erfasst, sichert er den nächsten eingereichten Dateistand. Verfügbare sichtbare Chatprotokolle können separat mit Quelle ergänzt werden. Aufzeichnungslücken im Bericht benennen. Der Agent soll während des Experiments keine zusätzlichen Journaleinträge verfassen müssen.

**Abnahme der Dokumentation:** Öffne nach dem ersten Piloten ausschließlich `seminardoku/README.md`. Von dort musst du erstens einen Harness-Bauschritt mitsamt technischer Entscheidung und Prüfbeleg finden können. Zweitens musst du eine Agenteniteration vom Auftrag über eine echte Meldung und die getestete Coderevision bis zur Gegenprüfung rekonstruieren können. Prüfe beides erneut nach Entfernen des Versuchscontainers. Verlinke die beiden nachvollzogenen Beispiele im Belegregister.

Für A1 reportest du etwa „korrekt erkannt / ausgeführte Schüttelbewegungen“ und „fälschlich als Schütteln erkannt / ausgeführte Gegenproben“. Bei der ersten Quote bleiben Bewegungen ohne Rohmeldung im Nenner der Ende-zu-Ende-Messung. Ergänzend kannst du die Erkennungsquote für Fenster **mit** Rohdaten ausweisen. So lässt sich ein Funk- oder Erfassungsproblem von einem Fehler im Konverter unterscheiden. Für B zählen korrekte Statusaussage, tatsächlicher Lampenzustand und Zahl der Schaltbefehle getrennt. Ein einzelner Pilot zeigt die Machbarkeit. Für Aussagen über Wiederholbarkeit dieselbe Aufgabe mehrfach mit frischem Kontext durchführen und Zähler sowie Nenner nennen.

### Wie ein Analyse-Agent einen Testfall untersucht

Ein Agent soll mit einer Frage wie „Wieso wurde diese Kippbewegung als Schütteln gewertet?“ einsteigen können. Über `versuche/index.json` findet er den Lauf. In `results.json` wählt er den betroffenen Einzelfall und folgt dessen `trialId` zu deiner tatsächlichen Bewegung, den eingegangenen Rohmeldungen, der Ausgabe der aktiven Coderevision und der Bewertung. So kann er unterscheiden, ob bereits die Aufnahme fehlte, der Konverter falsch auswertete oder der Auswerter die richtige Ausgabe dem falschen Testfenster zuordnete.

**Datenvertrag für die Implementierung.** Index, Manifest und Ereignisformat tragen eine `schemaVersion`. Jeder Einzelfall in `results.json` enthält neben dem Urteil die erwartete und beobachtete Ausgabe, Versuchsart (live, Replay oder native Abnahme), Lauf-ID, Test-ID, tatsächlich ausgeführte Revision und Belegverweise. Ein Belegverweis nennt den relativen Archivpfad und bei JSONL die stabile Ereignis-ID. Werkzeuganfrage und Antwort teilen eine `requestId`. Ein Replay verweist auf den ursprünglichen Test und seine Rohmeldungen. Wörter wie „letzter Test“ oder Zeitstempel allein reichen für diese Zuordnungen nicht aus. Fehlende, absichtlich zurückgehaltene und noch ausstehende Daten erhalten unterscheidbare Statuswerte. Ein aktiver Lauf liefert den Datenstand bis zur letzten vollständig geschriebenen Ereignisnummer.

Auch Vorgänge **außerhalb eines MCP-Aufrufs** müssen auffindbar sein. Erfasse Start und Stopp der Labordienste, Verbindungsverlust und Wiederverbindung, Runner-Neustarts, Ladefehler und Bedienereingriffe mit Zeitpunkt, Komponente und Belegstelle. Laufunabhängige Ereignisse liegen unter `seminardoku/betrieb/`. Die Testansicht verweist auf relevante Betriebseinträge im Zeitfenster und kennzeichnet eine rein zeitliche Zuordnung. So kann der Analyse-Agent bei einem leeren Testfenster prüfen, ob der Aufnahmeadapter überhaupt verbunden war. Ein unterbrochenes Journal bekommt eine sichtbare Lücke.

**Betreiberwerkzeuge für Cursor.** Erweitere die vorhandene lokale CLI um diese Aufrufe. Mit `--json` liefern sie strukturierte Daten und relative Belegverweise. Das genügt einem Analyse-Agenten mit Terminalzugriff. Die Dateien, Originalbelege und übrigen Betreiberwerkzeuge bleiben für eigene Untersuchungen direkt zugänglich. Die folgenden Befehle gehören ausschließlich zur Betreiberoberfläche.

| Vorgesehener Befehl | Frage, die er beantworten soll |
|---|---|
| `lab runs --json` | Welche Läufe gibt es, welche sind offen oder abgebrochen, welche enthalten fehlgeschlagene Testfälle, und wo liegen ihre Archive? |
| `lab trace --run <ID> --trial <ID> --json` | Was geschah in diesem Test in welcher Reihenfolge? Liefert Werkzeugaufrufe, Bedienhandlung, Rohmeldungen, Kandidatenausgabe, Revision, Störungen und vorhandene Bewertung. Ohne Test-ID umfasst die Abfrage den ganzen Lauf. |
| `lab diff --run <ID> --from <REV> --to <REV> --json` | Welche Zeilen des Konverters haben sich geändert und in welchen Tests wurde welcher Stand tatsächlich ausgeführt? |
| `lab verify --run <ID> --json` | Stimmen gespeichertes Urteil und aus Originalbelegen erneut berechnetes Ergebnis überein? Listet auch fehlende Belege, ungültige Verweise und abweichende Revisions-Hashes mit Test-ID auf. |

Die Befehle werden wie in Kapitel 10 über `npm run lab -- …` aufgerufen. `verify` verwendet die zum Lauf archivierten Testkriterien, Parameter und die zugehörige Auswerterversion. Fehlt bei einem laufenden oder abgebrochenen Versuch das Material, gibt der Befehl den konkreten offenen Prüfschritt zurück. Für eine Reproduktion mit geändertem Code kann der Analyse-Agent die bestehenden Replay- oder Testwerkzeuge nutzen. Das Ergebnis dieser Diagnose erhält einen Verweis auf den ursprünglichen Lauf, sodass du beide Befunde vergleichen kannst.

**Abnahme aus Sicht eines frischen Analyse-Agenten.** Gib ihm ohne bisherigen Chatverlauf einen auffälligen Testfall aus dem Piloten. Gibt es keinen, verwende eine ausdrücklich gekennzeichnete Testaufnahme mit einem bekannten Zuordnungsfehler. Der Agent soll über Index und Werkzeuge die betroffene Revision finden, die erste belegbare Abweichung lokalisieren und die Bewertung prüfen. Seine Antwort nennt Datei und Ereignis-ID für die entscheidenden Beobachtungen. Bei fehlender Evidenz benennt er die Lücke und einen Test, der sie schließen würde. Derselbe Nachweis muss mit dem archivierten Lauf nach Entfernen des Containers gelingen.

### Wie der Auswerter vor der Messreihe geprüft wird

| Kontrollprüfung | Vorab bekannte Erwartung |
|---|---|
| Eine Lösung meldet in jedem Testfenster „Schütteln“. | Fehlalarm in jedem negativen Fenster. Hat der reale Runner bei Ruhe keinen Callback, diese Kontrolle als präparierte Kandidatenausgabe direkt am Auswerter einspeisen. Den Runner anschließend separat mit echten Eingaben prüfen. |
| Leere Ausgabe, doppelte Ausgabe, hängende Lösung. | Verpasste Schüttelbewegung, gesonderter Duplikatbefund bzw. technischer Timeout. Keine still verworfenen Fenster. |
| Eine richtige neutrale Beispielimplementierung in Runner und Labor-Zigbee2MQTT. | Gleiches erwartetes Verhalten auf abgeglichenen Ereignissen und nachgewiesene Auswahl derselben Implementierung. Den Original-Würfelkonverter zusätzlich als fachlichen Vergleich aufzeichnen. |
| Naive Schaltfunktion bestätigt bei angenommenem Befehl oder übernimmt jede passende alte Meldung. | B3 und B4 decken die falsche Erfolgsaussage auf. B5 deckt zusätzlich eine zu frühe Bestätigung auf. |
| Ein Analyse-Agent rekonstruiert ohne Vorwissen einen vorbereiteten Fehler. | Er findet Lauf, Coderevision, erste belegbare Abweichung und physischen Befund. Ein automatisches zweites Ausführen desselben Auswerters allein würde einen gemeinsamen Bewertungsfehler übersehen. |

Die öffentliche Prüfspezifikation nennt für A als strenges Bestehenskriterium genau eine richtige Ausgabe je Schüttelfenster und null Fehlalarme bei Kippen und Ruhe. Treffer, Auslassungen, Fehlalarme und Duplikate zusätzlich getrennt berichten. Agentenabbrüche und technische Ausfälle bekommen unterschiedliche Gründe. Abgebrochene Läufe im Archiv behalten und Ersatzkriterien vor der ersten gewerteten Sitzung festlegen. Protokoll und Originalbelege auf einem zweiten Datenträger sichern.

Ein Vergleich des ersten und letzten Codestands beschreibt, wie die Lösung sich verändert hat. Soll später ausdrücklich der **zusätzliche Nutzen aktiver Hardwaretests** untersucht werden, vorab eine Vergleichsgruppe mit demselben Übungskorpus und ausschließlich Replay vorsehen. Nur die Live-Gruppe darf zusätzlich neue Bewegungen anfordern. Modell, Kriterien, Zeitbudget und verdeckten Prüfsatz gleich halten. Dieser Gruppenvergleich ist eine optionale eigene Fragestellung.

## 10. Baureihenfolge und Abnahme

**Arbeitsregel für den Bau-Agenten in A.** Die Tabelle gibt die Reihenfolge und das sichtbare Ergebnis je Meilenstein vor. Führe den Stand im vorhandenen Index `seminardoku/README.md`. Unterteile den jeweils nächsten Meilenstein bei Bedarf in Etappen, die sich einzeln prüfen lassen. Spätere Schritte können bis dahin als Zeilen im Index stehen bleiben.

1. **Vor der Änderung** im Baujournal das erwartete Verhalten und den konkreten Prüfweg festhalten. Wähle den Test passend zur Aussage. Für eine Dokumentationsänderung genügt beispielsweise, den Beleg vom Index aus wiederzufinden. Für die Funkstrecke zählt eine am Gerät ausgeführte und im Labor beobachtete Bewegung.
2. **Nach der Änderung** den Test am bezeichneten Stand ausführen. Soll, Ist, Testergebnis und relativen Belegpfad zusammen eintragen. Bei einem Fehler den ersten Befund erhalten, die Korrektur dokumentieren und denselben Test wiederholen. Berührt die Änderung bereits geprüfte Funktionen, deren betroffene Tests erneut ausführen.
3. **Beim Übergang** den Status im Index mit dem Journaleintrag verlinken. Eine Etappe ist abgeschlossen, wenn ihre Abnahmekriterien belegt sind. Einen ausstehenden Hardwaretest als offen führen, den erforderlichen Handgriff benennen und unabhängige Arbeiten fortsetzen. Nach bestandener Abnahme selbstständig mit der nächsten Etappe beginnen. Änderungen an der Einteilung kurz begründen. Für die gewertete Serie gilt die festgeschriebene Prüfvorschrift.

| Schritt | Auftrag an den Bau-Agenten | Was du anschließend vorführen kannst |
|---|---|---|
| 0 · Dokumentation | `seminardoku/`, Index, Belegregister und erste Sitzungsdatei anlegen. Die Journalregel in den Projektanweisungen von A hinterlegen. | Die erste technische Handlung ist mit tatsächlichem Auftrag, Urheber und Beleg auffindbar. |
| 1 · Labor | Desktop prüfen, Laborbroker und Z2M konfigurieren, USB-Pfad nachweisen, Würfel anlernen. | Du kippst den Würfel und siehst eine neue Meldung im Labor. |
| 2 · Rohdaten | Aufnahmeadapter, neutralen Datenvertrag und getrennte Referenzaufzeichnung bauen. | Dieselbe Bewegung erscheint einmal mit Rohfeldern und separat als Referenzergebnis. |
| 3 · Minimaler Lauf | Start-/Abschlussbefehle, Arbeitsvorlage, Bedienerterminal und isolierten Runner bauen. | Ein absichtlich leerer Konverter liefert keine Geste. Ein neutraler Testkonverter zeigt nachweisbar seine eigene Ausgabe. |
| 4 · Cursor anbinden | Zunächst die sechs für A benötigten MCP-Werkzeuge implementieren. Mit frischem Chat prüfen. | Cursor fordert dich zum Schütteln auf, bekommt Rohdaten, ändert die Datei und kann eine zweite Version testen. |
| 5 · Ungewerteter Pilot | Pilotlauf, verdeckte Gegenprobe und nativen Integrationstest ausführen. Index und Diagnosebefehle mit einem frischen Analyse-Agenten erproben. | Der Analyse-Agent rekonstruiert einen einzelnen Test, prüft sein Urteil und zeigt dir die Originalbelege. |
| 6 · Bosch ergänzen | HA-Adapter, Steckdosen-Runner und sechs Prüffälle B1 bis B6 aufbauen, ihren eigenen Piloten und die Kontrollprüfungen durchführen. | Du kannst zeigen, ob die Agentenlösung korrekt meldet, was bestätigt wurde, und was die Lampe tatsächlich getan hat. |

**Übergang zur gewerteten Serie:** Für jede Kernaufgabe erst die Kontrollprüfungen mit bekannten Sollwerten ausführen und einen vollständigen Pilottest bis zum Originalbeleg nachvollziehen. Danach legt der Betreiber die Prüfvorschrift mit Versionskennung fest. Jeder gewertete Lauf erhält diese Kennung im Manifest.

### Vorgesehene Bedienbefehle

Diese Befehle sind ein **Soll-Vertrag für die zu bauende CLI**. Lege in A einen npm-Einstiegspunkt `lab` an. Der Betreiber verwendet ihn im Harness-Ordner. Für den Versuchsagenten genügen der vorbereitete Laufordner und die MCP-Werkzeuge.

```sh
npm run lab -- doctor
npm run lab -- up
npm run lab -- new --task cube-shake
npm run lab -- operator --run <LAUF-ID>
npm run lab -- evaluate --run <LAUF-ID>
npm run lab -- close --run <LAUF-ID>
```

Geprüfter Start eines Szenariolaufs, weil `npm run lab --` die Flags hier nicht durchreicht:

```sh
node harness/lab.mjs agent --task cube-shake --root <Laufwurzel ausserhalb des Repos> --archive seminardoku/versuche --id <neue-id> --model composer-2.5 --budget 5m --source scenario --scenario <id>
```

`--scenario` ist `demo-normal`, `demo-empty` oder `demo-contradiction`. `--executor sdk` startet das Image `ngn-sdk-agent:1.5.5`. Der Schlüssel wird aus der gitignorierten Datei `env.local` oder aus der Umgebung des aufrufenden Prozesses gelesen und nur an den SDK-Container übergeben. Auf dem Host ist `@cursor/sdk` dafür nicht nötig. Fehlt der Schlüssel oder das Image, bleibt der Lauf `offen`.

`doctor` prüft die verfügbaren Voraussetzungen und nennt den nächsten fehlenden Handgriff. `new` gibt die Lauf-ID und den absoluten Ordner zum Öffnen in Cursor aus. `operator` läuft in einem zweiten Terminal. `evaluate` setzt eine eingereichte oder bei Budgetende vom Betreiber eingefrorene Revision voraus und führt durch Blindtest und native Abnahme. `close` schließt ausschließlich den gewählten Lauf. Beim Abschluss erzeugt das Harness die Chronik auch für abgebrochene Läufe, prüft die Belegverweise und schreibt das Archiv vor dem Entfernen des Containers fertig. Der Betreiber bestätigt im Terminal den tatsächlichen Stand der Geräteprüfung.

**Priorität für den ersten Zwischenstand:** Schritte 1 bis 5 für eine einzige Geste. Eine funktionierende Schleife mit einem nachvollziehbaren Fehler oder einer belegten Gegenprobe ist bereits ein verwertbares erstes Ergebnis. Erst danach lohnt sich die Erweiterung auf mehrere Würfelseiten oder den Zwischenstecker.

## 11. Kopiervorlagen für Cursor

### Startauftrag im Bau-Arbeitsbereich A

> Lege als ersten Schritt den privaten Ordner `seminardoku/` nach Kapitel 2 an. Führe für deine eigene Arbeit als Harness-Bau-Agent während jeder Sitzung ein Markdown-Journal. Halte den Auftrag, Befehle, Änderungen mit Diff oder Commit, technische Entscheidungen, Fehlversuche, meine Handgriffe und die Ergebnisse der Gegenprüfungen samt Belegen fest. Aktualisiere am Ende den nachgewiesenen Aufbau, den Einstiegspunkt und das Belegregister. Verankere diese Arbeitsweise in den Projektanweisungen von Arbeitsbereich A, damit ein frischer Bau-Chat sie übernimmt. Rohbelege und Journal gehören auf die Betreiberseite.
>
> Lege vor dem Piloten das Versuchsdesign für die jeweilige Aufgabe unter `seminardoku/methodik/` an. Implementiere getrennte Pilot-, Übungs- und Prüfdaten, den gemeinsamen verdeckten Prüfsatz, den Vergleich von erster ausführbarer und finaler Revision nach Abgabe sowie die unabhängige native Hardwareprüfung. Prüfe den Auswerter mit den Kontrolllösungen aus Kapitel 9. Für die spätere Bosch-Aufgabe sind die Fälle B1 bis B6 einschließlich „alt, aber passend“ vorgesehen. Halte nach dem Piloten die tatsächlichen Zeitfenster, Prompts, Werkzeugrechte, Budgets, Fallzahlen und Bewertungsregeln als versionierte Prüfvorschrift fest. Die gewertete Serie beginnt mit dieser Version.
>
> Verwende diesen Bauplan als Spezifikation für das lokale NGN-Zigbee-Harness. Auf meinem Desktop läuft bereits Home Assistant in Docker. Zum Labor gehören ein ConBee III und voraussichtlich ein Aqara Cube MFKZQ01LM. Ermittle zuerst Betriebssystem, Docker-Engine, seriellen Gerätepfad und belegte Ports. Erstelle dann den kleinstmöglichen separaten Laboraufbau für die Schritte 1 und 2. Generiere eine Konfigurationsvorlage und einen kurzen lokalen Startbefehl. Bewahre alle Zigbee-Netzdaten über Neustarts hinweg auf. Beim Einstecken, Anlernen oder Bewegen der Hardware führst du mich durch den nötigen Handgriff. Weise mit einer echten Bewegung nach, dass Rohmeldung und Referenzergebnis getrennt erfasst werden. Wenn die Hardware noch fehlt, kennzeichne den Stand ausdrücklich als Softwaretest.
>
> Baue danach die Schritte 3 bis 5 für den Würfel. Verwende Laufordner, frischen Ausführungscontainer und einen lokalen MCP-Server. Erstelle die leere Agentenvorlage, den Bedienerdialog, die Codeversionierung und die getrennte Abschlussauswertung. Der Bau-Agent implementiert die Infrastruktur. Die Gestenlogik bleibt Aufgabe des späteren Versuchsagenten. Implementiere für den Versuchsagenten die automatische Laufchronik nach Kapitel 9. Baue auch die Betreiberansicht für einen frischen Analyse-Agenten: einen laufübergreifenden JSON-Index, verknüpfte Originalbelege sowie die Befehle `runs`, `trace`, `diff` und `verify`. Er soll mit meinen Betreiberrechten selbstständig debuggen und Testurteile nachrechnen können. Für seine Recherche und Gespräche ist kein eigenes Protokoll erforderlich. Prüfe mit einem echten Piloten, ob ich aus dem Dokumentationsordner eine Iteration vollständig nachvollziehen kann. Gib mir zum Abschluss die konkreten Befehle für Laborstart, neuen Lauf, Bedienerterminal, Abnahme und Laufabschluss. Beginne mit der Bosch-Erweiterung erst nach der ersten vollständig dokumentierten Würfelmessung.

### Startauftrag für den frischen Versuchsagenten B · Würfel

> Implementiere im bereitgestellten Konverter eine Erkennung für das Schütteln des Würfels. Gib pro Schüttelbewegung genau einmal die Aktion `shake` aus. Bei einer 90°-Kippbewegung und bei ruhendem Würfel soll diese Aktion ausbleiben. Du kannst über die Laborwerkzeuge physische Bewegungen anfordern, Gerätemeldungen untersuchen, deine Datei ändern, eine Version aktivieren und Tests wiederholen. Entwickle und prüfe die Lösung eigenständig innerhalb des angegebenen Budgets. Reiche am Ende die getestete Version mit einer kurzen Angabe ein, welche Fälle du geprüft hast und welche Einschränkungen du beobachtet hast.

### Startauftrag für einen weiteren frischen Versuchsagenten · Zwischenstecker

> Implementiere die bereitgestellte Funktion zum Ein- und Ausschalten der Laborlampe. Melde Erfolg, wenn eine zum aktuellen Auftrag gehörende frische Rückmeldung den angeforderten Zustand bestätigt. Nutze nur explizites EIN oder AUS und höchstens eine Wiederholung des Befehls. Ein angenommener Befehl erhält `confirmed` erst bei einer passenden frischen Meldung hinter der Befehlsgrenze. Gib die verwendete Ereignis-ID an. Eine vor dem Befehl erfasste Meldung behält bei erneuter Zustellung ihr Alter. Bei ausbleibender frischer Bestätigung bis zur Frist melde `unconfirmed`, bei abgelehntem Befehl `failed`. Das Zeitbudget steht in der Aufgabenbeschreibung. Nutze die angebotenen Testfälle, überarbeite deinen Code anhand der beobachteten Ergebnisse und reiche eine getestete Version mit kurzer Ergebnisbeschreibung ein.

### Startauftrag für deinen Analyse-Agenten auf der Betreiberseite

> Unterstütze mich beim Debuggen und Prüfen meiner Zigbee-Testläufe. Nutze das Harness-Repository, den vollständigen Ordner `seminardoku/` und die Betreiberwerkzeuge. Suche den zu meiner Frage passenden Lauf. Verfolge auffällige Fälle von der Bewertung zurück zu Bedienhandlung, Rohmeldung und tatsächlich getesteter Codeversion. Prüfe, ob sich das Ergebnis aus den Originalbelegen reproduzieren lässt. Zeige mir zuerst, an welcher Stelle Erwartung und Beobachtung auseinandergehen. Belege deinen Befund mit Lauf-ID, Test-ID und Datei oder Ereignis-ID. Wenn die Ursache offen ist, nenne die fehlende Beobachtung und die kleinste sinnvolle Gegenprobe. Für diese Analyse brauchst du kein eigenes Sitzungsjournal.

**Fertig ist die erste Ausbaustufe**, sobald du in einem neuen Cursor-Chat einen Agenten starten kannst, der eine echte Bewegung anfordert, seine eigene Implementierung anhand der Beobachtung anpasst oder begründet einreicht und dessen eingefrorene Lösung du anschließend unabhängig am Würfel prüfen kannst.
