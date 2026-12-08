# Wie entwickelt ein KI-Agent einen Konverter für Zigbee-Geräte?

Seminararbeit von Moritz Stürmer im Seminar *Angewandte agentische KI am Beispiel Netzmanagement (NGN)*, Universität Würzburg, Wintersemester 2026/27.

Die Arbeit untersucht, wie zuverlässig ein KI-Agent mit begrenzten Werkzeugen Software für reale Zigbee-Geräte entwickeln und selbst überprüfen kann. Die erste Aufgabe ist ein Konverter für den Aqara Cube. Einmal Schütteln soll genau eine Aktion `shake` auslösen. Beim Kippen um 90° und in Ruhe soll der Konverter keine Aktion ausgeben.

## Ein Hardwarepilot zum Nachlesen

Der Agent startet über das Cursor-SDK in einem eigenen Container. Er fordert eine Bewegung an, die der Versuchsleiter am Würfel ausführt. Über Zigbee2MQTT erhält der Agent die Rohmeldungen aus dem zugehörigen Zeitfenster. Er kann seinen Konverter ändern und dieselbe Aufnahme mit einer neuen Codeversion erneut auswerten. Das Versuchsarchiv hält fest, welche Meldungen und welche Codeversion zu jeder Ausgabe gehörten.

Im zweiten Hardwarepiloten forderte der Agent Schütteln, Kippen und Ruhe an. Seine Lösung deutete den Rohwert `2` als Schütteln. Ein früherer Referenzversuch hatte bei einer bestätigten Schüttelbewegung den Wert `0` aufgezeichnet. Zudem erschien im Pilotlauf dasselbe Geräteereignis in mehreren Aufnahmefenstern. Der Fall zeigt, warum jede ausgeführte Bewegung für die spätere Bewertung eindeutig zugeordnet werden muss. [Chronik des Hardwarepiloten](seminardoku/versuche/cube-hw-pilot-2026-12-08-2/chronik.md) · [Eingereichter Konverter](seminardoku/versuche/cube-hw-pilot-2026-12-08-2/revisions/39b735887e46.mjs) · [Referenzaufnahme](seminardoku/harness-bau/belege/2026-12-07_03/s03-09-schuetteln.txt)

## Stand am 8. Dezember 2026

Drei synthetische SDK-Läufe und zwei ungewertete SDK-Pilotläufe mit dem echten Würfel sind dokumentiert. Die am Ende der Pilotchronik aufgeführten automatischen Treffer beziehen sich auf synthetische Demofälle. Die unabhängige Prüfung der eingereichten Lösung mit neuen Würfelbewegungen steht noch aus. [Synthetische Versuche](seminardoku/harness-bau/belege/2026-12-08_03/s08-03-sdk-laeufe.json) · [Laufarchiv](seminardoku/versuche/)

Als Nächstes wird die Prüfvorschrift für die gewertete Würfelserie festgelegt. Eine zweite, geplante Aufgabe untersucht, ob der Agent beim Schalten eines Bosch-Zwischensteckers eine aktuelle Bestätigung von einer veralteten oder fehlenden Rückmeldung unterscheiden kann. [Methodenentwurf](sources/Zigbee_Methodenprotokoll.md) · [Technischer Versuchsaufbau](seminardoku/harness-bau/aufbau.md)
