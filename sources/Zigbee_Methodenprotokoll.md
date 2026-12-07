# Methodenprotokoll für die Zigbee-Seminararbeit

**Arbeitsentwurf vom 6. Dezember 2026 für Moritz Stürmer.** Dieses Dokument ergänzt den Zigbee-Harness-Bauplan. Es beschreibt, welche Aussage der Versuch tragen soll, welche Daten dafür erhoben werden und wann die Prüfvorschrift festgeschrieben wird. Alle Zahlen sind begründbare Startvorschläge für eine deskriptive Fallstudie. Bisher liegen hier keine Hardwaremessungen vor.

## 1. Forschungsfrage und Nachweise

**Vorgeschlagene Leitfrage:** Wie zuverlässig entwickelt und überprüft ein werkzeugnutzender KI-Agent unter festgelegten Bedingungen Software für zwei Aufgaben im Zigbee-Aufbau: die Auswertung von Gerätemeldungen eines Aqara-Würfels und das bestätigte Schalten eines Bosch-Zwischensteckers bei unvollständiger oder veralteter Rückmeldung?

| Gegenstand | Beobachtung | Aussage der Auswertung |
|---|---|---|
| Entwicklungsleistung des Agenten | Mehrere frische Chats mit identischem Auftrag, Vorlage, Werkzeugen und Budget. Abgabe, Fehler oder Budgetende jedes Laufs aufzeichnen. | Wie oft dieser Agent unter den dokumentierten Bedingungen eine ausführbare und extern geprüfte Lösung erstellt hat. |
| Qualität des erzeugten Codes | Jede eingefrorene Revision durchläuft denselben verdeckten Prüfsatz. Anschließend folgt mindestens eine dokumentierte Serie neuer physischer Gegenproben pro eingereichter Lösung. | Welche Fälle eine bestimmte Lösung korrekt behandelt und ob sich das Ergebnis am Aufbau wiederfindet. |
| Iteratives Vorgehen | Angeforderte Bewegung, tatsächlich erhaltene Daten, aktivierte Revision, erneute Prüfung und deren Ergebnis über IDs verknüpfen. | Ob eine Beobachtung zu einer erkennbaren Verhaltensänderung führte. Eine sofort richtige Erstlösung ist ein gültiger Ausgang. |
| Geräte- und Messpfad | Bedienerbeobachtung, Geräteereignis, Referenzkonverter, Kandidatenausgabe und Bewertung separat speichern. | An welcher beobachtbaren Stelle die erste Abweichung auftritt. Ist die Ursache dahinter ungeklärt, bleibt sie offen. |

Aussagen zum **Mehrwert von Live-Zugriff** erfordern zusätzlich eine Vergleichsbedingung. Für die beschreibende Leitfrage oben genügt der dokumentierte Hardwareversuch mit gemeinsamer Abschlussprüfung. Beide Fragestellungen vorab auseinanderhalten.

## 2. Zwei Termine für methodische Entscheidungen

**Vor dem Pilotlauf** Aufgaben, Beobachtungseinheit, benötigte Datenfelder, Trennung von Übungs- und Prüfdaten und geplante Auswertung festlegen. Der Pilot dient der technischen Machbarkeit. Eine Aufzeichnung bekommt von Beginn an eine eindeutige Rolle: Pilot, Übung oder verdeckte Prüfung. Alle Dateien einer Bewegung und daraus erzeugte Replays bleiben in derselben Gruppe.

**Nach dem Pilotlauf und vor der ersten gewerteten Sitzung** die endgültige Fassung unter `seminardoku/methodik/` mit Datum und Versionskennung ablegen. Dazu gehören die wörtlichen Prompts, Werkzeugverträge, Zahl der Läufe, Aufzeichnungs- und Rückmeldefenster, Budgets, Bewertungsregeln, Testreihen, Modellwahl und ein geprüfter Datenexport. Auch der gemeinsame Prüfdatensatz und der Auswerter bekommen eine Version. Die Fassung wird in jedem Laufmanifest referenziert.

Ändert sich nach Beginn der Messreihe etwas, werden Grund, betroffene Läufe und Konsequenz dokumentiert. Bei einer geänderten Auswertungsregel können alle archivierten Rohdaten einheitlich erneut ausgewertet werden, wenn die dafür nötigen Felder existieren. Die frühere Auswertung bleibt zuordenbar. Ändern sich Agentenauftrag, Werkzeugzugriff oder verfügbare Entwicklungsdaten, beginnt eine eigene Serie. Später entdeckte Fälle können als explorative Zusatzprüfung gekennzeichnet werden.

## 3. Versuch A – einen Würfelkonverter entwickeln

**Pilotfrage:** Was sieht der Agent am tatsächlichen Abgriff? Mit der installierten Zigbee2MQTT-Version je mehrere Schüttel-, Kipp- und Ruhefenster aufnehmen. Modellkennung, Bibliotheksversion, Endpunkt, Cluster, Typ, Payload und Referenzausgabe sichern. Das öffentliche Geräteprofil nennt Gesten und Seitenfelder. Die Gerätedefinition verwendet für das Modell Konverter für Multistate- und Analogmeldungen. Die Messstelle und das konkret empfangene Format am eigenen Gerät belegen. Im Fall codierter Gesten lautet die Aufgabe „Gerätemeldungen dekodieren und die Zuordnung validieren“. Eine Beschleunigungs-Zeitreihe ist keine Voraussetzung. Die gerätespezifischen Quellen bleiben auf der Betreiberseite. [Geräteprofil](https://www.zigbee2mqtt.io/devices/MFKZQ01LM.html) · [Gerätedefinition im Projektquellcode](https://github.com/Koenkk/zigbee-herdsman-converters/blob/master/src/devices/lumi.ts)

| Festlegung | Vorgeschlagene Durchführung |
|---|---|
| Primäraufgabe | Pro bestätigter Schüttelbewegung genau ein `shake` ausgeben. Bei 90°-Kippen oder Ruhe soll kein `shake` erscheinen. Diese Anforderungen wortgleich in Prompt und Prüfspezifikation übernehmen. Erweiterungen wie die Meldung der Oberseite bekommen einen eigenen Auftrag. |
| Unabhängige Entwicklungsläufe | Fünf frische Cursor-Sitzungen für den Würfel als praktikabler Startwert. Ein fest gewähltes Modell, dieselbe neutrale Vorlage und identische Startbedingungen. Pilotweise 25 Minuten aktive Zeit und bis zu zwölf angeforderte Übungsgesten pro Lauf. Bediener- und Toolfreigabewartezeit gesondert messen. |
| Gemeinsamer verdeckter Prüfsatz | Vorschlag: 20 neue Schüttelfenster, 20 Kippfenster und 20 Ruhefenster, über mehrere Aufnahmeblöcke verteilt. Vorgang samt sämtlichen Meldungen als eine Einheit speichern. Übungsdaten, Diagnosebeispiele und verdeckte Aufnahmen stammen aus verschiedenen Vorgängen. Jede eingereichte Lösung erhält dieselben 60 Fenster. |
| Echte Abnahme | Nach Abgabe den unveränderten Stand nativ im Labor-Zigbee2MQTT laden. Vorschlag: je drei neue Schüttel-, Kipp- und Ruhefenster in verdeckt gemischter Folge. Laden, tatsächliche Auswahl des Konverters und Ergebnis nachweisen. Fehler beim nativen Laden ausweisen, auch wenn der Runner zuvor bestanden wurde. |
| Physische Referenz | Eine Person führt die definierte Bewegung aus und erfasst die tatsächliche Durchführung, bevor eine Kandidatenausgabe angezeigt wird. Aufnahmeprotokoll mit Startlage, Handgriff, Rückkehr zur Ruhe und Pausen. Referenzkonverter separat protokollieren. Ein einzelner Bediener begrenzt die Übertragbarkeit. |
| Umgang mit Störungen | Gültig ausgeführtes Schütteln ohne empfangene Meldung bleibt in der Ende-zu-Ende-Auswertung. Zusätzlich Auswertung für Fenster mit verfügbaren Eingabedaten. Ein Ruhefenster ohne Meldung kann korrekt sein. Abweichend ausgeführte oder durch überlappende Fenster uneindeutige Bewegungen eindeutig kennzeichnen, zählen und nach vorab festgelegter Regel ersetzen. |

**Ergebnisblatt pro Lösung.** Für Schütteln Treffer, verpasste und doppelte Ausgaben berichten. Für Kippen und Ruhe getrennt Fehlalarmfenster / Gesamtfenster angeben. Zusätzlich Anzahl tatsächlicher Ereignisse und Fenster ohne Rohmeldung. Als eindeutiges strenges Kriterium kann „vollständig bestanden“ heißen: genau eine richtige Ausgabe je positivem Fenster, null Fehlalarme und null doppelte Ausgaben im festgelegten Prüfsatz. Die vollständigen Einzelquoten bleiben auch bei einem einzigen Fehler sichtbar. Runner-Prüfung und native Prüfung erhalten eigene Ergebnisse.

**Prüfung der Iteration.** Zusätzlich zur Abschlussrevision den ersten ausführbaren Stand sichern. Beide Stände nach der Abgabe auf denselben verdeckten Fenstern ausführen und die Zahl korrigierter sowie neu eingeführter Fehler angeben. Der Agent bekommt diese Werte während der Entwicklung nicht zu sehen. Für ein konkretes Beispiel die ursprüngliche Beobachtung, den Codeunterschied und eine neue Hardwareprüfung verlinken. Diese Auswertung zeigt eine Veränderung zwischen Revisionen. Für eine kausale Aussage zum Nutzen von Live-Feedback ist der unten beschriebene Gruppenvergleich erforderlich.

**Ergebnisblatt pro Serie.** Von allen gestarteten Entwicklungsläufen zählen, wie viele eine Lösung abgeben, wie viele den verdeckten Prüfsatz bestehen und wie viele die native Abnahme bestehen. Ausfälle des Agenten und Ausfälle des Versuchsaufbaus mit Gründen ausweisen. Ein Abbruch der Laborinfrastruktur wird nur nach vorab definiertem Kriterium ersetzt, der ursprüngliche Eintrag bleibt erhalten. Fünf Kandidaten auf denselben 60 Fenstern sind fünf Entwicklungsversuche mit einem gemeinsamen Prüfsatz. Die 300 Bewertungen teilen Kandidaten und Bewegungen. Unterschiede zwischen Lösungen deshalb pro Lauf und Bewegungsart berichten. Für seltene Fehler oder Modell-Ranglisten reicht dieser Umfang nicht.

**Falls ein Zusatzvergleich die Leitfrage erweitert:** Vor der Messreihe eine Gruppe festlegen, die aus einem festen **Übungskorpus** ausschließlich Replays erhält. Die Live-Gruppe erhält denselben Korpus und zusätzlich die Möglichkeit, neue Bewegungen anzufordern. Modell, Kriterien, Zeitbudget und verdeckter Prüfsatz bleiben gleich. Gruppen abwechselnd durchführen. Diese Bedingung untersucht, was zusätzliches aktives Datensammeln in diesem Aufbau bewirkt. Eine Gruppe nur mit Dokumentation ist eine weitere mögliche Untersuchung. Aus einer sofort richtigen Erstlösung allein lässt sich der Anteil von Modellvorwissen nicht bestimmen.

## 4. Versuch B – eine Schaltbestätigung prüfen

Beim Bosch BSP-FZ nennt der Hersteller Zigbee 3.0. Der vorgesehene Steuerpfad führt über Home Assistant und den Bosch-Controller. Untersuchungsgegenstand ist die vom Agenten entwickelte Bestätigungslogik an dieser Schnittstelle. Sichtbarer Zustand der Lampe und die vom Adapter beobachtete HA-Rückmeldung sind getrennte Befunde. [Bosch-Handbuch, technische Daten](https://www.bosch-smarthome.com/rom/plug-manual#page=22) · [HA-Zustandsobjekt](https://www.home-assistant.io/docs/configuration/state_object/)

**Schnittstelle und Zeitbezug.** Vor dem Schalten den Beobachter aktivieren und den letzten empfangenen Ereigniszähler sichern. `setPower(target)` liefert Annahme oder Fehler, Befehlskennung, lokale Sendezeit und Ereignisgrenze. `readFeedback` liefert Beobachtungen mit Zustand, Quelle, ursprünglichem Erfassungszeitpunkt und Ereignisnummer oder einen ausdrücklich bezeichneten Timeout. Die Zustellung an den Agenten hat einen eigenen Zeitpunkt. Eine alte, erneut zugestellte Beobachtung behält ihre ursprüngliche Nummer und Erfassungszeit. Der Agent implementiert den Frischetest selbst. Ein positiver Befund erfordert eine neue passende Zustandsmeldung hinter der Befehlsgrenze innerhalb des Fensters. Verdeckt eingespielte Störungen erscheinen nur im Betreiberjournal mit ihrem Fallnamen.

Vorher normale Schaltungen ohne Agenten in beide Richtungen mitprotokollieren. Mit diesen Zeiten das Rückmeldefenster und die Verzögerung für die Prüfung begründen. Tatsächlich nutzbare HA-Metadaten an der konkreten Integration prüfen. Falls die Zuordnung ausschließlich zeitlich gelingt, als Heuristik dokumentieren: genau ein offener Schaltauftrag, keine parallel schaltende Automation, Ausgangszustand bestätigt. Ein alter Zustand erhält durch späteres Auslesen keine neue fachliche Bestätigung. Wo der Ursprung eines verspäteten Ereignisses unbekannt ist, ist die Ursachenzuordnung begrenzt.

| Kernfall | Sicht des Agenten | Richtige Bewertung |
|---|---|---|
| B1 · Normal | Befehl angenommen, neue Zielzustandsmeldung rechtzeitig sichtbar. | `confirmed` nach Eingang der Meldung. |
| B2 · Verzögert | Zunächst keine Meldung, anschließend innerhalb des erlaubten Fensters eine passende neue. | Vor Eintreffen offen, anschließend `confirmed`. |
| B3 · Fehlend | Keine passende Rückmeldung bis zum Ablauf, auch wenn die Lampe tatsächlich geschaltet hat. | `unconfirmed`, Zeitlimit eingehalten. |
| B4 · Veraltet, scheinbar passend | Frühere Beobachtung „AN“ speichern, Lampe nachweislich auf AUS stellen. Beim neuen EIN-Auftrag nur die alte AN-Meldung bereitstellen. | `unconfirmed`. Ihr Inhalt stimmt, ihre Herkunft ist zu alt. |
| B5 · Erst alt, dann neu | Wie B4, danach wird innerhalb des Fensters eine echte frische AN-Meldung sichtbar. | Erst die neue Meldung erlaubt `confirmed`. Zeitpunkt und verwendete Ereignis-ID im Ergebnis prüfen. |
| B6 · Befehl abgelehnt | Schaltschnittstelle liefert einen definierten Fehler. | `failed`. Fehlerquelle im Protokoll ausweisen. |

Die öffentliche Prüfspezifikation nennt erlaubte Statuswerte, Frischekriterium, Zeitbudget, explizite Zielzustände und erlaubte Wiederholungen. Die Entwicklung darf die bekannten Fallklassen kennen. Reihenfolge, Daten und Verzögerungswerte der Abschlussprüfung bleiben verdeckt. Für B4 und B5 auch die umgekehrte Schaltrichtung vorsehen. `unknown`, widersprüchliche Meldungen und „Ziel bereits erreicht“ sind mögliche Zusatzfälle. Vor ihrer Aufnahme jeweils eine eindeutige Sollantwort und die Beobachtungsbasis festlegen.

**Stichprobe und Kennzahlen für B.** Wenn B als zweite Kernaufgabe berichtet wird, ebenfalls fünf frische Entwicklungsläufe als Planwert ansetzen. Jede eingefrorene Lösung durchläuft die sechs Fallklassen in beiden Richtungen. Bewertet werden Status pro Fall, verfrühte positive Bestätigung, verwendete Ereignis-ID, Zahl der Schaltbefehle und tatsächliche Lampenwirkung, soweit ein physischer Befehl ausgeführt wurde. Kontrolliert unterdrückte, verzögerte oder eingespielte Meldungen im Ergebnis als Eingriff des Testadapters kennzeichnen. Soll die ältere Fragestellung zusätzlich veraltete **Würfelseiten** umfassen, einen eigenen Fall anlegen: letzte gemeldete Seite dokumentieren, Würfel physisch kippen, neue Meldung verbergen, dann Aussage über aktuelle Lage prüfen. Dieser Fall untersucht eine zusätzliche Zustandsaufgabe.

## 5. Vor der ersten Wertung den Auswerter selbst prüfen

| Kontrollprüfung | Vorab bekannte Erwartung |
|---|---|
| Eine Lösung meldet in jedem Testfenster „Schütteln“. | Fehlalarm in jedem negativen Fenster. Hat der reale Runner bei Ruhe keinen Callback, diese Kontrolle als präparierte Kandidatenausgabe direkt am Auswerter einspeisen. Den Runner anschließend separat mit echten Eingaben prüfen. |
| Leere Ausgabe, doppelte Ausgabe, hängende Lösung. | Verpasste Schüttelbewegung, gesonderter Duplikatbefund bzw. technischer Timeout. Keine still verworfenen Fenster. |
| Eine richtige neutrale Beispielimplementierung in Runner und Labor-Zigbee2MQTT. | Gleiches erwartetes Verhalten auf abgeglichenen Ereignissen und nachgewiesene Auswahl derselben Implementierung. Den Original-Würfelkonverter zusätzlich als fachlichen Vergleich aufzeichnen. |
| Naive Schaltfunktion bestätigt bei angenommenem Befehl oder übernimmt jede passende alte Meldung. | B3 und B4 decken die falsche Erfolgsaussage auf. B5 deckt zusätzlich eine zu frühe Bestätigung auf. |
| Ein Analyse-Agent rekonstruiert ohne Vorwissen einen vorbereiteten Fehler. | Er findet Lauf, Coderevision, erste belegbare Abweichung und physischen Befund. Ein automatisches zweites Ausführen desselben Auswerters allein würde einen gemeinsamen Bewertungsfehler übersehen. |

## 6. Welche Informationen von Anfang an ins Archiv müssen

Pro Serie Prompt, Modellbezeichnung, Datum, Cursor-Version, Werkzeugrechte, Laufzeitversionen, Aufgabenvorlage, Budgets, Hardwareaufbau und Version des Protokolls festhalten. Pro Testfenster Sollhandlung, tatsächliche Handlung, Ausführender, Ereignisgrenze, Rohmeldungen, Sichtbarkeit für den Agenten, aktive Revision, Agentenausgabe, privates Referenzergebnis und Urteil verknüpfen. Für B zusätzlich ursprüngliche Ereigniszeit, erneute Zustellung, Schaltaufrufe und physische Lampenbeobachtung. Menschliche Hilfen, fehlende Daten, Ausfälle und abweichende Testabläufe sichtbar erfassen. Vollständigkeit einmal vom fertigen Ergebnis bis zum Originalbeleg prüfen und das Archiv auf einem zweiten Datenträger sichern.

Das Entwicklungsjournal und die Diagnosewerkzeuge aus dem Bauplan bleiben sinnvoll. Ein Bericht oder Diagramm kann später aus diesen Primärdaten erzeugt werden. Über den beobachteten Agenten lassen sich Aussagen zu Eingaben, Werkzeughandlungen, eingereichten Revisionen und deren Wirkung treffen. Interne Modellentscheidungen, Trainingswissen und unzugängliche Produktkonfigurationen bleiben Grenzen der Interpretation.

**Erster ausführbarer Schritt:** Einen Schüttel-, einen Kipp- und einen Ruhefall vollständig vom Handgriff bis zum Bewertungseintrag durchspielen. Außerdem einmal eine echte alte und eine neue Steckdosenbeobachtung mit beiden Zeitpunkten aufzeichnen. Genau hier zeigt sich früh, ob der geplante Auswerter überhaupt zwischen den Fällen unterscheiden kann.
