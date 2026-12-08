# Methodik · Status

`sources/Zigbee_Methodenprotokoll.md` liegt seit dem 7. Dezember 2026 im Workspace. Es ist der Arbeitsentwurf vom 6. Dezember 2026. Die Leitfrage und die Fallzahlen stimmen mit dem Bauplan überein. Das Protokoll bezeichnet die Zahlen ausdrücklich als Startvorschläge und enthält selbst keine Hardwaremessungen.

Die festgeschriebene Prüfvorschrift für die gewertete Serie liegt noch nicht unter `seminardoku/methodik/`. Bis dahin gelten die Zahlen weiter als Planwerte. Aufnahmen davor sind Planung oder ungewerteter Pilot.

`demo-pruefsatz-2026-12-08.json` prüft nur die synthetischen Szenarien `demo-normal`, `demo-empty` und `demo-contradiction`. Dieselbe Kennung hängt an den SDK-Läufen `cube-sdk-normal-4`, `cube-sdk-leer-1` und `cube-sdk-widerspruch-1`. Sie ist keine Prüfvorschrift für den Würfel. `zustand-pruefsatz-2026-12-08.json` prüft die Modulinstanz der archivierten Revision `62e149790d38` an zwei Fenstern, einem leeren Fenster und der Zweitlesung. Auch das ist keine Würfelvorschrift.

Moritz hat am 7. Dezember 2026 `switch.3d_drucker` als geplante Zwischensteckdose benannt. Das ist eine Festlegung der Entität, keine beobachtete Lampenschaltung. In Home Assistant heißt das Gerät „3D Drucker“, Modell `PLUG_COMPACT`. Eine Automation mit dem Alias „3D Drucker Switch“ schaltet dieselbe Entität. Sie bleibt aktiv und ist bei Versuch B als möglicher zweiter Schaltweg zu beachten.
