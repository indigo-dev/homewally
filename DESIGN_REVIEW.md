# HomeWally · Design-Review

**Stand** · Version 0.16.1 · Ausgangspunkt `57f2de7` · **Aktuell** · [00 Globaler Rahmen](#00-globaler-rahmen) · **Danach** · 01 Dashboard

Eine Familie soll am Wand-Tablet im Vorbeigehen erkennen, was ansteht, für wen es gilt und was sie direkt tun kann. Auf dem Smartphone muss dasselbe mit einer Hand funktionieren. Wir prüfen, ob der gemeinsame Rahmen Orientierung gibt und jede Wapp ihren eigenen Charakter behält.

Maßstab sind das [Designsystem](DESIGN_SYSTEM.md), die [Tablet-Referenz](docs/design/tablet-kopf.png) und die [Smartphone-Referenz](docs/design/mobile-navigation.png). Die Bilder legen die Struktur fest. Die To-do-Pinnwand bleibt frei beweglich. Für [Einkauf](DESIGN_SYSTEM.md#ausnahme-einkauf) schützen wir den bestehenden Arbeitsablauf. Wenn eine Regel der Bedienung im Weg steht, dokumentieren wir den Konflikt und entscheiden gemeinsam über eine Anpassung.

## Ablauf je Bereich

1. **Zielbild festlegen.** Wer öffnet die Wapp in welcher Situation? Welche Frage muss der erste Blick beantworten? Welche Handlung, welche hilfreiche Zusatzinformation und welches prägende Element gehören dazu?
2. **Ist-Zustand zeigen.** Echte App mit fiktiven, reproduzierbaren Daten öffnen. Zuerst dieselbe Aufgabe in Wally hell auf 1280 × 800 und 390 × 844 zeigen. Den ersten Eindruck festhalten, bevor wir einzelne Bedienelemente erklären.
3. **Aufgabe durchspielen.** Aus der Navigation und gegebenenfalls direkt aus Widget, Kalender oder Sprachsteuerung einsteigen. Personen und Funktionen wechseln, hinzufügen, bearbeiten, abschließen, abbrechen und zurückkehren. Prüfen, ob Auswahl, Position und Arbeit erhalten bleiben. Jede aktivierbare Startfunktion, Details, Verwaltung und Einstellungen einbeziehen.
4. **Bewerten und diskutieren.** Beobachtungen, Messwerte und gestalterische Urteile unterscheiden. Unter **Beibehalten**, **Optimieren**, **Überdenken**, **Potenzial** und **Übergreifend** die wichtigsten Punkte sammeln. Bei größeren offenen Entscheidungen Varianten mit gleichen Inhalten vergleichen.
5. **Entscheiden und nachprüfen.** Vereinbarte Änderungen mit Begründung festhalten, umsetzen und denselben Ablauf erneut testen. Abweichungen bewusst freigeben oder offen lassen. Gemeinsame Änderungen an den betroffenen Wapps einschließlich Einkauf gegenprüfen. Anschließend den Status aktualisieren.

### Bewertungsmaßstab

| Kriterium | Leitfrage |
| --- | --- |
| Orientierung | Verstehe ich in den ersten drei Sekunden, wo ich bin und was zählt? |
| Fokus | Sind Kern und Hauptaktion sofort erkennbar und erreichbar? |
| Einfachheit | Welche Entscheidung, Zeile oder Zwischenansicht können wir weglassen? |
| Eigenständigkeit | Welches Detail macht diese Wapp wiedererkennbar und erleichtert die Aufgabe? |
| Konsistenz | Funktionieren Personenwahl, Wechsel, Aktionen und Rückkehr wie erwartet? |
| Raumnutzung | Bleibt der Kern ohne Seitenscrollen sichtbar und ergänzt mehr Platz sinnvollen Kontext? |
| Interaktion | Sind Gesten, Alternativen, Touch-Ziele, Fokus und Rückmeldung verständlich? |
| Ästhetik | Wirkt das Ergebnis ruhig, modern, lesbar und passend zum Thema? |

**1** · Aufgabe scheitert. **2** · Deutliche Hürde. **3** · Nutzbar mit spürbarer Reibung. **4** · Ziel weitgehend erreicht. **5** · Überzeugend im geprüften Alltag. Fehlende Evidenz als „offen“ kennzeichnen. Jede Note kurz begründen. Einzelne Bedien- oder Datenschutzprobleme bleiben unabhängig von den übrigen Noten sichtbar.

### Prüfprogramm

- **Bildschirme** · 1440 × 900, 1280 × 800, 1024 × 768, Smartphone mit 360, 390 und 430 px Breite. Querformat, geringe Höhe und Wechsel bei laufender Arbeit einschließen.
- **Darstellung** · Acht Stile in Hell und Dunkel, Deutsch und Englisch, lange Texte und Namen. Stilakzent, Personen- und Kategoriefarben, echte Objektfarben und Status gemeinsam prüfen. Lesbarkeit aus Armeslänge und ohne Farberkennung beurteilen.
- **Daten** · Leer, wenige und viele Einträge, leere Trefferliste, Laden, Fehler und Offlinebetrieb, soweit relevant. Haushalt, Familie, eingeschränkter Teilnehmerkreis und vertrauliche Profile unterscheiden.
- **Bedienung** · Touch-Ziele ab 44 × 44 CSS-Pixel, Tastatur, Fokus, Gestenalternativen, reduzierte Bewegung, Rückmeldung und Zurück. PWA und Android einschließlich Systemrändern, System-Zurück und Launcher getrennt belegen.
- **Technik** · [Abnahme und Regelmatrix](DESIGN_SYSTEM.md#9-entwurf-und-abnahme) anwenden. Nach Änderungen `npm.cmd run check` und `npm.cmd run build` ausführen. Für UI-Änderungen den Browsercheck `npm.cmd run test:ui` um gezielte Bedienwege und Bildvergleiche ergänzen.

## Reihenfolge und Fortschritt

Statusfolge · **Offen → Im Review → Entschieden → Nachprüfung → Abgenommen**. Pro Bereich notieren wir Version, Belege, Bewertung, Entscheidungen, offene Punkte und Ergebnis der Nachprüfung.

| Nr. | Bereich | Schwerpunkt | Status |
| --- | --- | --- | --- |
| | **1 · Grundlagen und Referenzen** | | |
| 00 | [Globaler Rahmen](#00-globaler-rahmen) | Navigation, Kopf, Personen, Tabs, Aktionen und Abstände | Nachprüfung · Browser bestanden, Gerät offen |
| 01 | Dashboard | Informationshierarchie und Zusammenspiel der Widgets | Offen |
| 02 | Wetter | Bewährter Charakter und Informationsdichte | Offen |
| 03 | To-dos | Bewegliche Zettel, Zuständigkeiten und Übersicht | Offen |
| 04 | Müll | Plastische Tonnen, Wischen und Terminübersicht | Offen |
| 05 | Timer | Direkte Zeitwahl, laufende Timer und Verlauf auf Abruf | Offen |
| 06 | Einkauf | Liste und Vorrat, schnelle Bedienung im Laden | Offen |
| 07 | Kalender | Zeitliche Orientierung und Personenfarben | Offen |
| | **2 · Alltag und Haushalt** | | |
| 08 | Geburtstage | Nächster Anlass und Jahresausblick | Offen |
| 09 | Essen | Wochenplanung, Rezepte und Einkauf | Offen |
| 10 | Putzplan | Zuständigkeiten und Rotation | Offen |
| 11 | Reminder | Fristen und erkennbare Objekte | Offen |
| 12 | Haustiere | Individueller Charakter und Pflegeaufgaben | Offen |
| 13 | WG | Anwesenheit und Mitteilungen | Offen |
| 14 | Ausgaben | Gemeinsamer Stand und finanzielle Zusammenhänge | Offen |
| | **3 · Persönliche und sensible Bereiche** | | |
| 15 | Medikamente | Eindeutige nächste Einnahme und Tagesstruktur | Offen |
| 16 | Gesundheit | Diskretion und persönliche Akte | Offen |
| 17 | Zyklus | Privatsphäre und zeitliche Darstellung | Offen |
| 18 | Vorsorge / Notfall | Handlungsfähiges Cockpit und schneller Zugriff | Offen |
| | **4 · Planung und persönliche Entwicklung** | | |
| 19 | Schule | Stundenplan und weitere Funktionen | Offen |
| 20 | Training | Direkter Einstieg und Motivation | Offen |
| 21 | Studium | Veranstaltungen, Fristen und Fortschritt | Offen |
| 22 | Abfahrten | Nächste Verbindung und Zeit zum Aufbrechen | Offen |
| | **5 · Sonderfälle** | | |
| 23 | Spiele | Auswahl, Spielstart und Übergang ins Spiel | Offen |
| 24 | Standby | Atmosphäre, Vollbild und Rückkehr | Offen |
| 25 | Android | Launcher und Gerätebedienung | Offen |
| 26 | Wapps Store | Entdecken, Ausprobieren und Verwalten | Offen |
| 27 | Einstellungen | Verständlichkeit und schrittweise Freigabe von Optionen | Offen |

Nach Phase 1 prüfen wir gemeinsam, welche wiederkehrenden Befunde den Rahmen betreffen. Am Ende wiederholen wir die wichtigsten Wapp-Wechsel und vergleichen die freigegebenen Ansichten mit denselben Daten.

## 00 Globaler Rahmen

**Nachprüfung · R1 bis R5 im Browser bestanden.** [Entscheidungen und aktuelle Aufnahmen](#entscheidungen-und-nachprüfung) stehen am Ende. Die folgenden Befunde und Noten dokumentieren den Ausgangspunkt aus dem lokalen Produktionsbuild 0.16.1 in Edge mit der fiktiven Familie Mia, Ben, Lina und Finn.

**Zielbild.** Ich sehe sofort, welche Wapp geöffnet ist, für wen die Ansicht gilt und was ich als Nächstes tun kann. Wenn ich zur nächsten Wapp wechsle, bleibt mein Familienkontext erhalten. Private Inhalte öffne ich bewusst. Die Bedienung lässt dem eigentlichen Inhalt möglichst viel Platz.

**Erstes Urteil.** Der Rahmen trägt. Auf dem Tablet sind drei Entscheidungen sehr gut zu unterscheiden. Grün zeigt Finn, die neutrale Erhebung zeigt „Offen“ und der Stilakzent führt zu „Neuer Zettel“. Auf dem Handy funktioniert die gleiche Aufteilung, solange die zweite Zeile genug Platz hat. Der größte Gewinn liegt jetzt darin, bei Enge konsequent zu entscheiden, was sichtbar bleiben muss.

### Direktvergleich

**Tablet · 1280 × 800 · Wally hell**

![To-dos mit grün ausgewähltem Finn, erhabenem Tab Offen und farbiger Hauptaktion](docs/design/review-0.16.1/todos-tablet.png)

**Smartphone · Wally hell** · Links Finn nach direktem Einstieg bei 390 px, mittig der aktive Tab „Erledigt“ bei 360 px, rechts der Kalender mit langem Namen bei 360 px.

<a href="docs/design/review-0.16.1/phone-finn.png"><img src="docs/design/review-0.16.1/phone-finn.png" width="30%" alt="Finn und seine beiden offenen Zettel"></a>
<a href="docs/design/review-0.16.1/phone360-done.png"><img src="docs/design/review-0.16.1/phone360-done.png" width="30%" alt="Alle entfernen beschneidet den aktiven Tab Erledigt"></a>
<a href="docs/design/review-0.16.1/long-cal-menu.png"><img src="docs/design/review-0.16.1/long-cal-menu.png" width="30%" alt="Links abgeschnittene Avatare und stark gekürzter Kalenderzeitraum"></a>

### Beibehalten

- **Feste Orientierung.** Auf dem Tablet bleiben Übersicht, Kalender und Store-Plus an ihrem Platz, während die mittlere Liste mit 20 Wapps scrollt. Auf dem Smartphone bleiben alle vier Web-Ziele in einer Zeile. Die Auswahl von unten wächst sinnvoll von [zwei](docs/design/review-0.16.1/few.png) auf [zwanzig Wapps](docs/design/review-0.16.1/sheet.png). Das letzte Ziel ist erreichbar.
- **Person und Funktion bleiben unterscheidbar.** Der Wechsel zu „Erledigt“ behält Lina und Finn. Die Auswahl ist auch nach einem Abstecher in den gemeinsamen Einkauf wieder da. Bei acht langen Namen wechselt der Tablet-Kopf bei 1024 px ins Menü. Die Mehrfachauswahl ist dort über eigene Tasten möglich. [Aurora dunkel](docs/design/review-0.16.1/glass-menu.png) zeigt das Menü auf einer deckenden Fläche.
- **Passender Personenbezug.** Einkauf, Müll und Timer kommen ohne Filter aus. Bei [Medikamente](docs/design/review-0.16.1/scope.png) zeigt das Menü nur die beiden freigegebenen Personen. [Gesundheit](docs/design/review-0.16.1/health.png) wartet auf eine bewusste Profilwahl.
- **Hauptaktion am richtigen Ort.** Bei To-dos öffnet das obere Plus einen neuen Zettel und das untere den Store. Die zugänglichen Namen unterscheiden beide Aktionen. Der [Timer](docs/design/review-0.16.1/timer.png) hält „Verlauf“ im Kopf und „Timer starten“ direkt an der Zeitwahl. Dieses Beispiel zeigt, wie der Rahmen unterschiedliche Arbeitsweisen zulässt.

### Überdenken und optimieren

Die Befunde aus dem ersten Durchgang sind nach ihrer Auswirkung auf die Bedienung geordnet.

| Befund | Beobachtung und Auswirkung | Vorschlag und Kriterium für die Nachprüfung |
| --- | --- | --- |
| R1 · Aktiver Tab verschwindet | Im [Müllkalender bei 1280 px](docs/design/review-0.16.1/waste-large-last.png) „Meine Tonnen“ wählen, auf [390 px wechseln](docs/design/review-0.16.1/waste390switch.png). Der aktive Tab liegt komplett rechts außerhalb des sichtbaren Ausschnitts. Die Ansicht zeigt keine aktive Markierung mehr. | Bei Größenänderung, Funktionswechsel und verändertem Platz für Aktionen den ausgewählten Tab vollständig ins Sichtfeld rücken. Andere Bereiche dürfen dabei nicht mitscrollen. |
| R2 · Kopf wird zu eng | Bei 360 px und „Maximilian-Jonathan“ beginnt das Kalendermenü 26 px links außerhalb des Bildschirms. Die ersten Avatare sind abgeschnitten. Vom Wochenzeitraum bleibt „21. …“. Bereits mit Finn fehlt der Monat. | Menü an den Bildschirmrändern begrenzen. Den Personennamen früher auf Avatar und kurze Beschriftung verdichten. Einen kompakten, verständlichen Zeitraum erhalten. Bei 360 px bleiben Datum, Avatar, vollständiger Name im Menü und Auswahl erreichbar. |
| R3 · Nebenaktionen verdrängen Funktionen | Bei [360 px mit „Aufräumen“](docs/design/review-0.16.1/phone360-finn.png) fehlt ein Teil von „Erledigt“. Nach dem Wechsel nimmt „Alle entfernen“ dem aktiven Tab weitere Breite. Von dessen 99 px fehlen 23 px. Die rote Sammelaktion zieht viel Aufmerksamkeit auf sich. | Bei Platzmangel zuerst seltene Nebenaktionen in ein lokales Menü „Weitere Aktionen“ verschieben. Auch bei zwei Tabs sollen beide Bezeichnungen und das Plus sichtbar bleiben. Bei vielen Funktionen nur die Tabs horizontal scrollen lassen und den Überlauf erkennbar machen. |
| R4 · Wapp-Auswahl verliert den Fokus | Bei geöffneter Wapp-Auswahl führt die Tab-Taste zum Personenknopf hinter der Auswahl. Escape stellt den Fokus korrekt wieder her. Nach 390 → 1024 → 390 px erscheint die zuvor offene Auswahl erneut. | Beim Öffnen Fokus in die Auswahl setzen und dort halten. Beim Wechsel zur Seitenleiste schließen. Beim Abbrechen wieder „Wapps“ fokussieren. Durch Tab und Umschalt+Tab darf kein Element im Hintergrund erreichbar sein. |
| R5 · Berührungsflächen | In der Tablet-Ansicht von To-dos sind die Personensegmente 38 px und die Tabs 40 px hoch. Der Schließen-Knopf der mobilen Wapp-Auswahl misst 40 × 40 px. Alle drei unterschreiten DS-11. | Mindestens 44 × 44 px bedienbare Fläche, möglichst innerhalb des bestehenden Innenabstands. Danach erneut prüfen, wo die Leiste ins Menü wechselt. |

**Potenzial.** Bei 390 px maß das Haus-SVG im Wally-Stil 16 × 16 px in einer 76 × 46 px großen Taste. Die mobile Referenz legte größere Symbole bei gleicher Leistenhöhe nahe.

**Für das To-do-Review vormerken.** Bei [direktem Einstieg auf dem Handy](docs/design/review-0.16.1/phone-finn.png) sind beide Zettel von Finn sichtbar. Nach dem [Verkleinern der Tablet-Ansicht](docs/design/review-0.16.1/todos-390.png) liegt der zweite zunächst außerhalb des Ausschnitts. Bei Nr. 03 prüfen, wie die Pinnwand weitere Zettel erkennbar macht und gleichzeitig selbst gewählte Positionen schützt.

### Vorläufige Bewertung

| Kriterium | Note | Begründung |
| --- | --- | --- |
| Orientierung | 4/5 | Feste Ziele und klarer Titel. Der unsichtbare aktive Tab kostet beim Formatwechsel Orientierung. |
| Fokus | 4/5 | Die Hauptaktion ist meist eindeutig. „Alle entfernen“ konkurriert auf dem Handy mit ihr. |
| Einfachheit | 4/5 | Der Rahmen lässt unnötige Personenfilter weg. Seltene Werkzeuge nehmen mobil zu viel Platz ein. |
| Eigenständigkeit | 4/5 | Pinnwand und Timer behalten ihre eigene Mechanik. Die einzelnen Wapps bewerten wir separat. |
| Konsistenz | 4/5 | Der Wechsel zwischen Familie, Haushalt und vertraulicher Ansicht ist nachvollziehbar. |
| Raumnutzung | 3/5 | Gute Tablet-Aufteilung. Kalenderkopf und Funktionszeile sind mobil bei Enge zu wenig anpassungsfähig. |
| Interaktion | 3/5 | Direkte Auswahl und Rückkehr funktionieren weitgehend. Fokusführung und Berührungsflächen brauchen Korrekturen. |
| Ästhetik | 4/5 | Personenfüllung, neutraler Tab und Akzent bilden eine ruhige Hierarchie. Die mobilen Navigationssymbole wirken klein. |

### Prüfumfang vor der Korrektur

- **Browser** · Tablet 1440 × 900, 1280 × 800 und 1024 × 768, geringe Höhe 844 × 390, Smartphone 360 × 740, 390 × 844 und 430 × 932. Zusätzlich Übergang bei 640 px. Die To-do-Geometrie wurde für 360, 390, 430 und 1280 px mit allen acht Stilattributen in Hell und Dunkel gemessen. Keine horizontale Überbreite der mobilen Navigationsleiste. Die zu niedrigen Personensegmente und Tabs traten bei 1280 px in allen 16 Kombinationen auf.
- **Bedienwege** · Dashboard, Kalender, To-dos, Einkauf, Timer und Medikamente in vier Kombinationen geöffnet. Wally hell auf Tablet und Smartphone, Aurora dunkel auf Tablet und Minimum dunkel auf Smartphone. Alle 24 Zielansichten über die jeweils aktive Wapp bestätigt, ohne horizontale Überbreite des Dokuments. Die Einstellungen öffneten sich jeweils deckend. Zusätzliche Stichproben bei Müll und Gesundheit, englische To-do-Oberfläche bei 360 px.
- **Übergreifend** · Der ursprüngliche Projektlauf `npm.cmd run test:ui` endete zweimal beim Edge-Start. Die obigen Befunde stammen aus separaten Playwright-Läufen. Im damaligen Prüfskript fehlten die mobilen Ziele. Fehlgeschlagene Wechsel wurden übersprungen und nur Höhen unter 42 px gemeldet.
- **Offen** · Physischer Wand-Tablet-Test aus Armeslänge, Android mit fünftem Ziel, System-Zurück und Gestenrändern, weitere Sprach- und Kontrastfälle sowie Bewegungsqualität bei aktivierten Animationen. Die Browserläufe nutzten reduzierte Bewegung. Aufnahmen und Messungen sind keine vollständige Geräteabnahme.

### Entscheidungen und Nachprüfung

1. **Rahmen beibehalten.** Auf dem [Tablet](docs/design/review-frame/after-tablet.png) bleiben die integrierte Personenleiste mit Personenfüllung und der neutral erhabene Tab. Auf dem Smartphone bleiben Personenmenü, Unterstreichung und feste untere Navigation.
2. **Platz priorisieren.** Bei Enge wandern Nebenaktionen in „Weitere Aktionen“. Tabs und Hauptaktion behalten ihren Platz. Eine laufende Suche bleibt sichtbar. Im leeren Müllkalender genügt der Import im Einstieg.
3. **Gemeinsam korrigieren und nachprüfen.** Die Regeln stehen im [Designsystem](DESIGN_SYSTEM.md#2-aufbau-und-orientierung). Der Browserlauf prüft den gemeinsamen Rahmen vor den Einzelreviews.

<a href="docs/design/review-frame/after-360.png"><img src="docs/design/review-frame/after-360.png" width="30%" alt="Offene Zettel mit beiden Tabs, weiteren Aktionen und Plus bei 360 Pixeln"></a>
<a href="docs/design/review-frame/after-delete.png"><img src="docs/design/review-frame/after-delete.png" width="30%" alt="Erledigt mit geöffnetem Menü für Alle entfernen"></a>
<a href="docs/design/review-frame/after-cal.png"><img src="docs/design/review-frame/after-cal.png" width="30%" alt="Vollständiger Wochenzeitraum und zur ausgewählten Person gescrolltes Menü"></a>

| Befund | Nachprüfung im lokalen Build |
| --- | --- |
| R1 | [Meine Tonnen](docs/design/review-frame/after-waste.png) bleibt nach 1280 → 390 px vollständig sichtbar. Die Leiste kann weiterhin von Hand gescrollt werden. Der aktive Tab ragt um 0 px aus dem Ausschnitt. |
| R2 | Bei 360 px bleiben Tagesspanne, Monat und Jahr lesbar. Das Menü beginnt 12 px vom linken Rand entfernt. „Maximilian-Jonathan“ ist vollständig lesbar und als Auswahl zugänglich. |
| R3 | „Offen · 2“ und „Erledigt · 1“ passen mit dem Plus bei 360 px. „Aufräumen“ und „Alle entfernen“ öffnen sich über „…“. Der Abbruch der Löschbestätigung erhält den Zettel. |
| R4 | In der [Wapp-Auswahl](docs/design/review-frame/after-sheet.png) läuft der Fokus vom Schließen-Knopf rückwärts zur letzten Kachel und vorwärts zurück. Escape fokussiert „Wapps“. Nach 390 → 1024 → 390 px bleibt die Auswahl geschlossen. |
| R5 | Personensegmente und Tabs sind auf dem Tablet 44 px hoch. Der Schließen-Knopf misst 44 × 44 px. Die SVG-Symbole unten messen 22 × 22 px. Die Leiste bleibt ohne zusätzlichen Systemrand 63 px hoch. |

**Prüfprotokoll.** Der [UI-Test](scripts/ui-smoke.mjs) startet mit isolierten Beispieldaten, prüft das erreichte Ziel und beide Maße der Touch-Flächen. Vier Kombinationen mit je sieben Ansichten und den Einstellungen bestanden. Die separate To-do-Messung mit 360, 390, 430 und 1280 px ergab in allen 64 Kombinationen aus Breite, Stil und Modus vollständig sichtbare Tabs und keine Überbreite der Navigation. Bei 1024 px und acht langen Namen wechselt der Kopf weiterhin ins Menü. Bei aktivierter Bewegung blieben die Mehrfachauswahl beim Tabwechsel und die beiden Plus-Aktionen korrekt. Im Einkauf funktionierten Vorrat, Mengenänderung, Vollbild und Abhaken bei 360 und 1280 px.

**Abnahme am Gerät bleibt offen.** Die [fünf Android-Ziele](docs/design/review-frame/after-android.png) passten in der Browsersimulation bei 360 px in allen acht Stilen. Das simulierte Zurück-Ereignis schloss die Auswahl im Kalender. Gestenränder, Lesbarkeit aus Armeslänge und Bewegungsqualität auf einem echten Wand-Tablet sind noch zu prüfen. Die Aufnahmen dokumentieren die Nachprüfung. Die gestalterische Freigabe und die endgültigen Noten bleiben offen. Die Pinnwandpositionen gehören in Review 03.
