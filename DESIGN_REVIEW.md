# HomeWally · Design-Review

**Alle 28 Einzelbereiche umgesetzt** · [Zusatzreview Sprachbutton und Sprachbox](#zusatzreview-sprachbutton-und-sprachbox) · [Konsistenzprüfung K1–K5](#bereichsübergreifende-konsistenzprüfung) · Geräteabnahme offen · Lokal auf `main` · [Arbeitsplan](#arbeitsplan) · [Alle 28 Bereiche](#reihenfolge-und-fortschritt) · Ursprünglicher Ausgangspunkt 0.16.1 auf `57f2de7`

Eine Familie soll am Wand-Tablet im Vorbeigehen erkennen, was ansteht, für wen es gilt und was sie direkt tun kann. Auf dem Smartphone muss dasselbe mit einer Hand funktionieren. Wir prüfen, ob der gemeinsame Rahmen Orientierung gibt und jede Wapp ihren eigenen Charakter behält.

Maßstab sind das [Designsystem](DESIGN_SYSTEM.md), die [Tablet-Referenz](docs/design/tablet-kopf.png) und die [Smartphone-Referenz](docs/design/mobile-navigation.png). Die Bilder legen die Struktur fest. Die To-do-Pinnwand bleibt frei beweglich. Für [Einkauf](DESIGN_SYSTEM.md#ausnahme-einkauf) schützen wir den bestehenden Arbeitsablauf. Wenn eine Regel der Bedienung im Weg steht, dokumentieren wir den Konflikt und entscheiden gemeinsam über eine Anpassung.

## Arbeitsplan

**Stand 22. Dezember 2026** · 28 von 28 Bereichen umgesetzt, davon 26 im Browser nachgeprüft, Standby teilweise geprüft und Android simuliert. Die Noten beschreiben den jeweiligen Ausgangszustand.

### Erledigt

- [x] **Grundlage.** Gemeinsame [Gestaltungsregeln](DESIGN_SYSTEM.md) für Tablet und Smartphone, Farbrollen, eigenständige Wapps und die Ausnahme für den Einkauf festgelegt. Die Umstellung der 23 Wapps und der Einstellungen (`902451a`) sowie der Umbau des Wapps Store (`963177d`) sind die Grundlage der Einzelreviews.
- [x] **00 · [Globaler Rahmen](#00-globaler-rahmen).** R1–R5 umgesetzt. Personenwahl, aktive Tabs, Platz für Hauptaktionen, Tastaturfokus und Touch-Flächen nachgeprüft (`98996b7`).
- [x] **15 · [Medikamente](#15-medikamente).** M1–M4 umgesetzt. Teilnehmerkreis, Doppeltipp, Zuordnung und Auswertung geprüft. Tageskassette nach Person gruppiert, Plan und Vorrat zusammengeführt, Verlauf in den Dialog verlegt (`976817d`, `ccd4db0`).
- [x] **01 · [Dashboard](#01-dashboard).** D1–D3 umgesetzt. Widget-Inhalte im Editor gesperrt, Medikamentenfächer, WG-Zettel, Timer und To-dos überarbeitet. Seitenverwaltung, Verschieben, Neustart und Sicherung geprüft (`976817d`, `ba75bbe`).
- [x] **01 · [Feste Tablet-Matrix](#sichtbare-widgets-beim-formatwechsel).** Quer- und Hochformat mit eigenen Positionen je Rastergröße umgesetzt. Überzählige Widgets bleiben auf weiteren Bildschirmen derselben Seite erreichbar. Getrennte Anordnungen nach Drehen und Neuladen geprüft.
- [x] **13 · [WG](#nachprüfung-der-wg-tafel).** W1–W5 umgesetzt. Statuswahl, gemeinsame Zettel, Vorräte, Abmachungen, Rückgängig und Widget mit unterschiedlicher Belegung geprüft (`70588a8`).
- [x] **02 · [Wetter](#nachprüfung-wetter).** WX1–WX6 umgesetzt. Datenstand, Tageswechsel, Ortswahl, Stundenkurve, Detaildialoge und Widgets auf Tablet und Smartphone geprüft (`ef2f349`).
- [x] **03 · [To-dos](#nachprüfung-to-dos).** T1–T6 umgesetzt. Eigene Anordnungen je Person und Format, gefiltertes Löschen, Wiederöffnen, Rückgängig und vier Widgetgrößen geprüft (`7555783`).
- [x] **04 · [Müll](#nachprüfung-müll).** MU1–MU6 umgesetzt. Tageskarten, Terminübersicht, Tonnenverwaltung, Kalenderimport, Verschieben und drei Widgetgrößen nachgeprüft (`8a3865e`).
- [x] **05 · [Timer](#nachprüfung-timer).** Variante B und Widgets umgesetzt. Ablauf, Platzgrenze, Startoptionen, Bedienung und Verlauf nachgeprüft. Zusammen mit den beiden Absicherungen für Medikamente in `2a953a8`.
- [x] **06 · [Einkauf](#nachprüfung-einkauf).** E1–E5 und Widgetvariante B lokal umgesetzt und im Browser nachgeprüft. Rollenwechsel mit lokalem Adapter simuliert.
- [x] **07 · [Kalender](#nachprüfung-kalender).** K1–K6 und Variante A einschließlich „Termine“ und „Familie heute“ lokal umgesetzt und im Browser nachgeprüft.
- [x] **08 · [Geburtstage](#nachprüfung-geburtstage).** G1–G6 und Variante A mit gemeinsamem Tageskopf, Jahresausblick und beiden Widgettypen lokal umgesetzt und im Browser nachgeprüft.
- [x] **09 · [Essen](#nachprüfung-essen).** ES1–ES6 und Variante A mit Tagesfokus, Wochenleiste, Rezeptbuch, Einkaufsvorschau und drei Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **10 · [Putzplan](#nachprüfung-putzplan).** P1–P6 und Variante A mit Tagesliste, einmaliger Übergabe, geschützter Rücknahme und vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **11 · [Reminder](#nachprüfung-reminder).** RM1–RM6 und Variante A mit Fristenansicht, bestätigtem Folgedatum, gezielten Einstiegen und vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **12 · [Haustiere](#nachprüfung-haustiere).** HT1–HT6 und Variante A mit Tagesliste, geschütztem Abschluss, Tierakten und vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **14 · [Ausgaben](#nachprüfung-ausgaben).** AU1–AU6 und Variante A mit Zahlungswegen, Teilzahlungen, Taschengeld und drei Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **16 · [Gesundheit](#nachprüfung-gesundheit).** Variante A und GE1–GE6 einschließlich Kalender, persönlicher Akte und vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **17 · [Zyklus](#nachprüfung-zyklus).** Variante A und ZY1–ZY6 einschließlich Kalender, Tagesprotokoll und drei Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **18 · [Vorsorge / Notfall](#nachprüfung-vorsorge).** Variante A und VN1–VN6 einschließlich vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft. Fachliche Prüfung der Leitfäden offen.

### Nachprüfung der Integrationen

**Geprüfter Stand** · Die sechs Commits von `8a3865e` bis einschließlich `861e460` wurden auf Auswirkungen auf die sieben bereits bearbeiteten Bereiche geprüft. Beim Abgleich waren `main` und `origin/main` identisch. Die nachfolgenden Korrekturen kommen zu diesem Stand hinzu.

| Änderung | Auswirkungen auf die bisherigen Reviews |
| --- | --- |
| `92ba9e7` · Spezifikation | Vorgaben für lokale Integrationen und Sicherungen berücksichtigt. |
| `49f8203` · Müll-Abo und Rezeptimport | Bei „Meine Tonnen“ stehen auf dem Smartphone beide ICS-Aktionen zusammen. „+ Tonne“ hat eine eigene Zeile. Enthält ein manuell aktualisiertes Abo bekannte und ungeklärte Termine, öffnet sich die Zuordnung beim ersten Versuch. Abbrechen lässt die Termine unverändert. Der Hintergrundabgleich ergänzt weiterhin nur eindeutig zugeordnete Einzeltermine. URL und Zeitpunkt des letzten Abgleichs bleiben auf dem Gerät, auch beim Einspielen älterer Sicherungen. |
| `8b88dc0` · BMP-Scan und weitere Importe | Im Medikamentenplan hatte „BMP scannen“ den Verlauf verdrängt. Beide Nebenaktionen bleiben erreichbar, bei Platzmangel im Mehr-Menü mit Text. „Verlauf“ bleibt ein Dialog. Beim Schließen bleibt „Plan & Vorrat“ aktiv. Bei mehrdeutiger Personenzuordnung erscheint vor dem Scan ein Hinweis. Bereits vorhandene Einträge werden je Person geprüft. |
| `3160f3c` · Geräteanbindungen und Benachrichtigungen | Neue Android-Einstiege und Erinnerungen bei der Geräteabnahme prüfen. Die Tablet-Matrix blieb unverändert. |
| `a466897` · WebUntis und `861e460` · Android-Korrekturen | Keine direkten Layoutänderungen an den sieben geprüften Bereichen. Native Funktionen bleiben Teil der Geräteabnahme. |

Für Rahmen, Dashboard, WG, Wetter und To-dos ergab der Vergleich keinen weiteren Layoutkonflikt. Die direkte Widget-Änderung in `8b88dc0` betrifft die noch offene Wapp Vorsorge / Notfall.

**Nachweis** · `npm.cmd run check` mit 870 Tests in 117 Dateien, `npm.cmd run build` und `npm.cmd run test:ui` bestanden. Im lokalen Edge-Build zusätzlich die Aktionen von „Plan & Vorrat“ und „Meine Tonnen“ in acht Formaten von 360 bis 1440 px geprüft. Beide Planaktionen und alle geprüften Verwaltungsaktionen waren mindestens 44 × 44 px groß. Verlauf geöffnet und zum Plan zurückgekehrt, Personenauswahl und Duplikathinweis mit Testdaten geprüft. Ein simuliertes Misch-Abo zeigte direkt die Vorschau. Nach Abbruch waren die Termine unverändert. Die vollständigen früheren Einzelreviews wurden dabei nicht wiederholt. Android-Hardware und ein echtes kommunales Abo bleiben offen.

**Medikamente · lokale Absicherung nach `16d5858`.**

- **BMP-Import.** [Der Import](src/lib/bmp.ts) überspringt Einträge mit unterschiedlichen Mengen je Tageszeit. Im Browser wurde aus einem gemischten Testplan nur der einheitliche Eintrag angelegt. Der Dialog zeigte für den übersprungenen Eintrag Name, Tageszeiten und Originalmengen zur manuellen Prüfung. Bereits importierte Pläne bleiben unverändert und müssen mit dem Original abgeglichen werden.
- **Android-Erinnerungen.** [Die Planung](src/lib/localNotifications.ts) verwendet den dauerhaften Teilnehmerkreis über [visibleMedications](src/lib/meds.ts), nicht die aktuelle Ansicht. [Die App](src/App.tsx) plant auch bei Änderung des Kreises neu. Den Wechsel vom ganzen Haushalt zu einer Person mit Testdaten geprüft. Auf Android noch nachweisen, dass die [Brücke](android/app/src/main/java/io/github/indigodev/homewally/NotificationsPlugin.java) bereits geplante Hinweise ausgeschlossener Personen entfernt und die übrigen erhält.

### Noch zu entscheiden und zu prüfen

- [x] **19 · Schule.** Variante A und SCH1–SCH7 einschließlich Widgets und „Fächer & Noten“ umgesetzt und [nachgeprüft](#nachprüfung-schule).
- [x] **20 · Training.** Variante A und TR1–TR7 einschließlich Widgets umgesetzt und [nachgeprüft](#nachprüfung-training).
- [x] **21 · Studium.** Variante A und ST1–ST7 einschließlich Widgets umgesetzt und [nachgeprüft](#nachprüfung-studium).
- [x] **22 · [Abfahrten](#22--abfahrten).** Variante A und AB1–AB7 einschließlich Widgets umgesetzt und [nachgeprüft](#nachprüfung-abfahrten).
- [x] **23 · [Spiele](#23--spiele).** Variante A und SP1–SP7 einschließlich Widgets umgesetzt und [nachgeprüft](#nachprüfung-spiele).
- [x] **24 · Standby.** A umgesetzt, vertiefte Nachprüfung separat.
- [x] **25 · Android.** A umgesetzt, Geräteabnahme separat.
- [x] **26 · [Wapps Store](#26--wapps-store).** A und WS1–WS5 mit Installationsanzeige umgesetzt.
- [x] **27 · [Einstellungen](#nachprüfung-einstellungen).** A und ES1–ES6 umgesetzt und im Browser nachgeprüft.

- [x] **Wiedereinstieg.** `16d5858` enthält die Korrekturen zu Medikamenten und Müll-Abos nach `861e460`.
- [x] **Konsistenzprüfung.** Gemeinsame Navigation, Rückwege, Dialoge und Widgets bereichsübergreifend verglichen. [K1–K5](#nachprüfung-k1k5) freigegeben, umgesetzt und lokal nachgeprüft.
- [ ] **Abnahme.** Auf dem Android-Wand-Tablet Lesbarkeit aus Armeslänge, Gestenränder, System-Zurück und Bewegungsqualität prüfen. Dashboard-Seiten wechseln, ein Medikamentenfach öffnen, zur selben Seite zurückkehren und die WG-Tafel aufrufen. Gestalterische Freigaben und endgültige Bewertungen je Bereich festhalten.

### Bereichsübergreifende Konsistenzprüfung

**Ausgangsbefund und Entwürfe.** Lokal mit synthetischen Daten: 24 Module × fünf Größen (1280×800, 1024×768, 740×360, 390×844, 360×740) und 24 × zwei Größen × acht Stile × zwei Modi (hell DE, dunkel EN). In allen 888 Messungen genau ein Kopf und ein Einstellungszugang, keine Seitenüberbreite über 2 px. Einstellungen auf Tablet und Telefon geöffnet und zur jeweiligen Wapp zurückgekehrt. Mit genau 2 und 20 aktiven Modulen jeweils letzten Eintrag und Rückweg zum Dashboard geprüft. Keine vollständige Prüfung aller Unteransichten oder externer Wapps.

**Standby:** [Ohne Auswahl](docs/design/consistency/leer.png) keine Fotos im Widget, nach Auswahl [zwei Testbilder](docs/design/consistency/fotos.png) in fünf Widget-Instanzen. Reihenfolge geändert, [Diashow](docs/design/consistency/standby.png) geöffnet, mit Escape zurück, Auswahl entfernt: wieder keine Bilder. Android, Energiesparen und Aufwecken am Gerät bleiben offen.

| Priorität | Beobachtung und Risiko | Empfehlung zur Freigabe |
| --- | --- | --- |
| K1 · hoch | Minenfeld, Bildschirmschoner nach 2 Minuten, 245 Sekunden inaktiv: Bei Standardrückkehr nach 3 Minuten landet man [ohne Runde auf dem Dashboard](docs/design/consistency/idle3.png). Der automatische Wechsel umgeht den Spielschutz. | Nur für laufende und pausierte Runden den automatischen Wechsel aussetzen. [Pause erhalten](docs/design/consistency/idle0.png) wie im Kontrolllauf ohne Rückkehrtimer. Kein automatisches Weiterspielen. Spielzeitlimit, Personenfilter und reguläre Rückkehr außerhalb der Runde separat prüfen. |
| K2 · hoch | [Zwei Termine verdecken die Frist](docs/design/consistency/overlap.png). Beide Bannergruppen starten bei 14 px. Im [Vollbild](docs/design/consistency/hidden.png) sind selbst neue Termine nicht erreichbar, können aber bereits als gesehen gelten und nach zwei Minuten verschwinden. | Ein gemeinsamer, höhenbegrenzter Stapel, Termine zuerst. [A: Frist direkt bedienbar](docs/design/consistency/stackA.png), [B: aufklappbar](docs/design/consistency/stackB.png). A bei Platz, B bei Platzmangel. Im Standby neutralen Hinweis ohne Namen und Titel zeigen, Details erst nach Aufwecken; verdeckte Meldungen nicht still verwerfen, Ton nicht doppelt auslösen. |
| K3 · mittel | Bei 740×360 und zwei Personen ist der [Stundenplan](docs/design/consistency/timetable.png) innen 70 px zu breit. | [Pläne untereinander](docs/design/consistency/timetableA.png), sobald zwei nicht mehr passen. Mehr vertikales Scrollen, dafür lesbare Wochentage. |
| K4 · mittel | Bei 360 px werden [Timer](docs/design/consistency/timer.png) und [englischer Putzplan](docs/design/consistency/cleaning.png) gekürzt. | [Dekoratives Symbol ausblenden](docs/design/consistency/timerA.png) und [kurzen englischen Titel](docs/design/consistency/cleaningA.png) verwenden. Verlauf, Minuten und Personenwahl behalten. |
| K5 · mittel | [Agenda-Datum](docs/design/consistency/calendar.png) 38 px hoch, einzelne Ganztagstermine nur 20–21 px. Auch „Mehr“, Schul- und Zeitblöcke sind interaktiv. | [Agenda auf 44 px](docs/design/consistency/calendarA.png). Für dichte Raster eine Tagesliste mit großen Einzelzielen erreichbar machen, keine überlappenden Trefferflächen und keine verfälschten Zeitspannen. |

**Abgrenzung:** Die 10 px am Dashboard gehören zum Seitenhinweis. Einkauf: 30-px-Minus und 40-px-Umschalter dokumentiert, Arbeitsfläche einschließlich „Liste / Vorrat“ bleibt unverändert. Die A/B-Bilder sind lokale Vorschauen, keine Nachweise einer Umsetzung.

### Nachprüfung K1–K5

**Freigabe und Umsetzung am 22. Dezember 2026.** Größen- und Stilmatrix wiederholt: keine abgeschnittenen Titel mehr in den geprüften Startansichten, keine zusätzliche Überbreite außer dem vorgesehenen Dashboard-Seitenhinweis.

| Punkt | Ergebnis im lokalen Browser |
| --- | --- |
| K1 | Mit 0 und 3 Minuten Rückkehrzeit nach 245 Sekunden Inaktivität [pausierte Runde](docs/design/consistency/after-idle3.png) vorgefunden. Nach bewusstem Fortsetzen waren die geöffneten Felder erhalten. Nach Rundenende wieder regulärer Dashboard-Wechsel. Spielzeitbegrenzung bleibt unabhängig. |
| K2 | [Kompakt](docs/design/consistency/after-stackB.png) und [aufgeklappt](docs/design/consistency/after-stackA.png): Zwei Termine und die Frist liegen getrennt und sind einzeln bedienbar. Im [Vollbild](docs/design/consistency/after-hidden.png) nur neutraler Hinweis für diese Meldungen. Ein dort neu eingetroffener Termin war [nach 125 Sekunden und Aufwecken](docs/design/consistency/after-awake.png) weiterhin vorhanden. Keine neue Ansage persönlicher Termindetails im Standby. |
| K3 | [Zwei Stundenpläne bei 740 × 360](docs/design/consistency/after-timetable.png) umbrechend statt 70 px Überbreite. |
| K4 | [Timer mit 85 Minuten](docs/design/consistency/after-timer.png) und [Cleaning](docs/design/consistency/after-cleaning.png) bei 360 px vollständig lesbar. |
| K5 | [Agenda](docs/design/consistency/after-calendar.png) mit 44 px hohem Datum. Tageskopf und „Mehr“ öffnen die [Tagesliste](docs/design/consistency/after-list.png), dort Datum für die Zeitansicht, Termine und direkte Schulzugänge. Monatszugriff bei 1280, 740 und 360 px mit mindestens 44 × 44 px gemessen. Kleine Rastereinträge bleiben als Direktzugriff erhalten, ohne die Zeitdarstellung zu vergrößern. |

Der UI-Smoke prüft zusätzlich Rundenerhalt, Rückkehr zur Kalenderwoche und Zielgrößen der Agenda. **Offen:** physisches Android-Wand-Tablet einschließlich System-Zurück, Launcher, Energiesparen, Aufwecken und Lesbarkeit. Die Browser-Simulation ersetzt diese Abnahme nicht.

### Voranalyse der letzten acht Bereiche

Gemeinsame Prüfpfade einmal festlegen, dann je Bereich Entwurf, Freigabe, Umsetzung und Nachprüfung abschließen. Die folgenden Punkte sind Prüfaufträge aus der Code-Sichtung, noch keine bestätigten Fehler.

| Reihenfolge | Gemeinsamer Prüfpfad |
| --- | --- |
| 20 Training → 21 Studium | Personenwahl und Funktionsreihenfolge bei Einstieg aus Kalender und Widgets; protokollierte Aktivität von Plan bzw. Fristen unterscheiden. Im Studium Fokuszeit beim Wechsel prüfen. |
| 22 Abfahrten | Gleiche Uhr und Beispieldaten in Wapp und Widget. Live-Stand, Ausfall und veraltete Daten unterscheiden; aus Karte und Bearbeitung zur gewählten Route zurück. |
| 23 Spiele → 24 Standby | Auswahl, Vollbild, Unterbrechung und Rückkehr mit erhaltener Position. Laufendes Spiel, Bilderrahmen und energiesparendes Abdunkeln getrennt prüfen. |
| 26 Wapps Store → 27 Einstellungen | Vom Katalog über Vorschau und Berechtigungen zur Einrichtung und zurück. Aktivierung, personenbezogene Optionen und Entfernen mit Datenfolgen unterscheiden. |
| 25 Android zuletzt | Dieselben Übergänge mit System-Zurück, Home, Launcher und Aufwachen am Gerät nachstellen. Browserprüfung ersetzt die Geräteabnahme nicht. |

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
| 01 | [Dashboard](#01-dashboard) | Informationshierarchie, Widgets und feste Tablet-Matrix | Nachprüfung · Browser bestanden, Gerät offen |
| 02 | [Wetter](#02-wetter) | Bewährter Charakter und Informationsdichte | [WX1–WX6 umgesetzt und nachgeprüft](#nachprüfung-wetter) |
| 03 | [To-dos](#03-to-dos) | Bewegliche Zettel, Zuständigkeiten und Übersicht | [T1–T6 umgesetzt und nachgeprüft](#nachprüfung-to-dos) |
| 04 | [Müll](#04-müll) | Plastische Tonnen, Wischen und Terminübersicht | [MU1–MU6](#nachprüfung-müll) und [ICS-Abo](#nachprüfung-der-integrationen) nachgeprüft · Gerät offen |
| 05 | [Timer](#05-timer) | Direkte Zeitwahl, laufende Timer und Verlauf auf Abruf | [TM1–TM6 nachgeprüft](#nachprüfung-timer) · Gerät offen |
| 06 | [Einkauf](#06-einkauf) | Liste und Vorrat, schnelle Bedienung im Laden | [E1–E5 und B nachgeprüft](#nachprüfung-einkauf) · Gerät offen |
| 07 | [Kalender](#07-kalender) | Zeitliche Orientierung und Personenfarben | [K1–K6 und A nachgeprüft](#nachprüfung-kalender) · Gerät offen |
| | **2 · Alltag und Haushalt** | | |
| 08 | [Geburtstage](#08-geburtstage) | Nächster Anlass und Jahresausblick | G1–G6 · A · [nachgeprüft](#nachprüfung-geburtstage) |
| 09 | [Essen](#09-essen) | Wochenplanung, Rezepte und Einkauf | ES1–ES6 · A · [nachgeprüft](#nachprüfung-essen) |
| 10 | [Putzplan](#10-putzplan) | Zuständigkeiten und Rotation | P1–P6 · A · [nachgeprüft](#nachprüfung-putzplan) |
| 11 | [Reminder](#11-reminder) | Fristen und erkennbare Objekte | [Nachprüfung](#nachprüfung-reminder) · RM1–RM6 im Browser geprüft |
| 12 | [Haustiere](#12-haustiere) | Individueller Charakter und Pflegeaufgaben | HT1–HT6 · A · [nachgeprüft](#nachprüfung-haustiere) |
| 13 | [WG](#13-wg) | Anwesenheit und Mitteilungen | [Nachprüfung](#nachprüfung-der-wg-tafel) · W1–W5 im Browser geprüft |
| 14 | [Ausgaben](#14-ausgaben) | Gemeinsamer Stand und finanzielle Zusammenhänge | AU1–AU6 · A · [nachgeprüft](#nachprüfung-ausgaben) |
| | **3 · Persönliche und sensible Bereiche** | | |
| 15 | [Medikamente](#15-medikamente) | Eindeutige nächste Einnahme und Tagesstruktur | [BMP-Mengen und Teilnehmerkreis abgesichert](#nachprüfung-der-integrationen) · Gerät offen |
| 16 | [Gesundheit](#16-gesundheit) | Diskretion und persönliche Akte | GE1–GE6 · A · [nachgeprüft](#nachprüfung-gesundheit) |
| 17 | [Zyklus](#17-zyklus) | Privatsphäre und zeitliche Darstellung | ZY1–ZY6 · A · [nachgeprüft](#nachprüfung-zyklus) |
| 18 | [Vorsorge / Notfall](#18-vorsorge--notfall) | Handlungsfähiges Cockpit und schneller Zugriff | VN1–VN6 · A · [nachgeprüft](#nachprüfung-vorsorge) |
| | **4 · Planung und persönliche Entwicklung** | | |
| 19 | [Schule](#19--schule) | Stundenplan, Zusatzfunktionen und Widgets | SCH1–SCH7 · A · [nachgeprüft](#nachprüfung-schule) |
| 20 | [Training](#20--training) | Direkter Einstieg und Motivation | TR1–TR7 · A · [nachgeprüft](#nachprüfung-training) |
| 21 | [Studium](#21--studium) | Veranstaltungen, Fristen und Fortschritt | ST1–ST7 · A · [nachgeprüft](#nachprüfung-studium) |
| 22 | [Abfahrten](#22--abfahrten) | Nächste Verbindung und Zeit zum Aufbrechen | AB1–AB7 · A · [nachgeprüft](#nachprüfung-abfahrten) |
| | **5 · Sonderfälle** | | |
| 23 | [Spiele](#23--spiele) | Auswahl, Spielstart und Übergang ins Spiel | SP1–SP7 · A umgesetzt · [nachgeprüft](#nachprüfung-spiele) |
| 24 | [Standby](#24--standby) | Atmosphäre, Vollbild und Rückkehr | A umgesetzt · Teilprüfung |
| 25 | [Android](#25--android) | Launcher und Gerätebedienung | A umgesetzt · lokal simuliert |
| 26 | [Wapps Store](#26--wapps-store) | Entdecken, Ausprobieren und Verwalten | A umgesetzt · nachgeprüft |
| 27 | [Einstellungen](#27--einstellungen) | Verständlichkeit und schrittweise Freigabe von Optionen | A umgesetzt · [nachgeprüft](#nachprüfung-einstellungen) |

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

## Erste gemeinsame Prüfrunde

**Ausgangsbefunde auf `98996b7`.** Medikamente und WG wurden vorgezogen. Die Nummern im Plan bleiben stabil. Den aktuellen Stand der Entscheidungen und Nachprüfungen zeigt der [Arbeitsplan](#arbeitsplan).

### Vergleichsdaten und Prüfumfang

Lokaler Produktionsbuild in Edge, fiktive Familie, Montag, 21. Dezember 2026 um 11:40 Uhr. Die Hauptbilder zeigen Wally hell. Die Tablet- und Handyaufnahmen lassen sich jeweils in voller Größe öffnen.

- **Dashboard** · Für den direkten Vergleich acht Widgets in dieser Reihenfolge verwenden. Uhr, Medikamente und WG jeweils 2 × 1, Termine 2 × 2, To-dos und Einkauf jeweils 1 × 2, Familie und Timer jeweils 2 × 1. Das [Standardraster ohne eingerichteten Wetterort](docs/design/review-98996b7/dashboarddefault.png) wurde getrennt betrachtet.
- **Medikamente** · Mia und Ben nehmen teil. Morgens ist Mias Eintrag bestätigt. Offen sind Bens Augentropfen um 12:30 Uhr, Mias Magnesium mit knappem Vorrat um 18:30 Uhr und Bens Abendkapsel um 21:30 Uhr. Hinzu kommen ein Bedarfseintrag und bewusst ein Testfall für Lina außerhalb des Teilnehmerkreises. Im Testdatensatz heißt dieser „Test außerhalb“. Die Wapp zählt folgerichtig vier geplante Einnahmen für Mia und Ben.
- **WG** · Mia, Ben und Lina nehmen teil. Finn gehört zum Haushalt, aber nicht zur WG. Drei verschiedene Status, zwei Zettel, davon einer angepinnt, vier Vorräte, davon zwei knapp, und eine Regel. Zusätzlich ein frischer Start ohne Status und ein Durchlauf mit 17 Zetteln.
- **Messung** · Für jeden Bereich sieben Formate von 360 × 740 bis 1440 × 900 einschließlich 844 × 390, acht Stile, Hell und Dunkel. Das ergibt 336 Geometrieprüfungen. Kein Dokument war breiter als der Bildschirm. Innerhalb der WG-Tafel gab es trotzdem horizontalen Überlauf. Die Bewertungen beziehen sich auf die getesteten Aufgaben, nicht auf eine vollständige Freigabe aller Kombinationen.
- **Grenzen** · Die Testprofile hatten keine externen Datenverbindungen. Einzelne englische Ansichten, leere und umfangreiche Daten, Wechsel der Ausrichtung und reduzierte Bewegung wurden geprüft. Offen bleiben echte Android-Hardware, Betrachtungsabstand, Sprachsteuerung, Synchronisation, vollständiger Offline-Neustart und systematische Kontrastprüfung.

## 01 Dashboard

**Zielbild.** Im Vorbeigehen erkenne ich die nächste Aufgabe und die betroffene Person. Von der Übersicht komme ich direkt zur richtigen Stelle. Beim Anordnen der Widgets bleiben die Inhalte unverändert.

<a href="docs/design/review-98996b7/dashboard1280.png"><img src="docs/design/review-98996b7/dashboard1280.png" width="72%" alt="Dashboard mit Uhr, Medikamenten, WG, Terminen und Haushaltswidgets auf dem Tablet"></a>
<a href="docs/design/review-98996b7/dashboard390.png"><img src="docs/design/review-98996b7/dashboard390.png" width="21%" alt="Dieselbe Reihenfolge auf dem Smartphone"></a>

**Beibehalten.** Der ruhige Aufbau trägt. Bei 1280 × 800 und 1440 × 900 passt das Vergleichsraster ohne Scrollen. Mobil bleiben Uhr, Medikamente und WG auf den ersten Blick sichtbar. Die Köpfe führen in die richtigen Wapps. Beide Wapps bieten vier Größen in der Galerie. Vergrößern des Medikamentenwidgets, Tausch von Uhr und WG, Formatwechsel und Hinzufügen eines neunten Widgets gelangen.

**Überdenken.** Der dringendste Fehler steckt im Übergang zur Wapp. Das Widget zeigt **1/5**, die Wapp **1/4**. Die kleinere Zahl ist hier richtig. Der Eintrag von Lina erscheint außerdem bei den Terminen und im Kalender. Die konkreten Prüfungen stehen unter [M1](#15-medikamente).

| Befund | Empfehlung und Nachprüfung |
| --- | --- |
| D1 · Im [Bearbeitungsmodus](docs/design/review-98996b7/dashboard-key.png) mit Tab bis zur ersten Medikamentenzeile gehen und Enter drücken. Das Protokoll wächst von einer auf zwei Einnahmen. Die Sperre per `pointer-events` erfasst die Tastatur nicht. | Widget-Inhalt während der Bearbeitung über `inert` sperren. Entfernen, Größe und Anordnung bleiben erreichbar. Tastatur und Touch dürfen dabei keine Fachdaten ändern. |
| D2 · Im [Größenvergleich](docs/design/review-98996b7/dashboardsizes.png) bleiben in der 1 × 2-Kachel bei 1280 px nur 5 px pro Medikamentenname. In 2 × 1 werden bei 390 und 1280 px alle drei angezeigten Namen gekürzt. | Die schmale Kachel nach der verfügbaren Breite aufbauen. Eine nächste Einnahme mit Name, Person und Zeit, darunter die Anzahl weiterer Einträge. Keine Aktion an einem unlesbaren Namen. Die große Variante darf mehrere Zeilen zeigen. |
| D3 · Im [mobilen Editor](docs/design/review-98996b7/dashboard-mobile-edit.png) rutscht „Fertig“ allein in die nächste Zeile. Entfernen misst 30 × 30 px, die Größenwahl ist 34 px hoch. Der gefüllten WG-Kachel fehlt ein fokussierbarer Einstieg. | „Widget“ und „Fertig“ zusammenhalten, Zurücksetzen nachrangig anbieten. Mindestens 44 × 44 px und per Tab erreichbare, benannte Wapp-Einstiege vorsehen. |

**Potenzial.** Bei 1024 × 768 braucht dasselbe Raster rund 460 px zusätzlichen Scrollweg. Ein knapper Hinweis auf weitere Widgets am unteren Rand wäre hilfreicher als eine starre Verkleinerung aller Inhalte. Im Standardraster lassen sich die beiden identischen Aufforderungen zum Einrichten des Wetterorts zusammenfassen.

**Entscheidungsvorschlag.** Raster und freie Anordnung erhalten. Die Medikamentenkachel führt zur passenden Einnahme. Erst in der Wapp wird sie bestätigt. Das WG-Widget zeigt die wichtigste Nachricht und öffnet die Tafel.

### Gestalterische Nachprüfung des Dashboards

**Stand vor der festen Matrix.** Bei der ersten Umsetzung der Dashboard-Seiten konnten hohe Widgets über die Bildschirmkante reichen. Die folgenden Bilder dokumentieren diesen Zwischenstand. Der [Formatvergleich](#sichtbare-widgets-beim-formatwechsel) zeigt das Ergebnis nach der Umstellung.

<a href="docs/design/dashboard/tablet.png"><img src="docs/design/dashboard/tablet.png" width="72%" alt="Überarbeitetes Dashboard mit Tageskassette, WG-Nachricht, To-do-Zetteln und Timer im Ring"></a>
<a href="docs/design/dashboard/pages.png"><img src="docs/design/dashboard/pages.png" width="21%" alt="Mobiles Dashboard mit den Seiten Übersicht und Haushalt"></a>

- **D2 · Größen und Wiedererkennung.** Die [vier Größen von Medikamenten und WG](docs/design/dashboard/sizes.png) zeigen unterschiedliche Ausschnitte. Bei Medikamenten steht die nächste offene Einnahme im Mittelpunkt. Die schmale Variante stellt Namen unter Person und Uhrzeit. Die breiten Varianten übernehmen die vier Fächer der Tageskassette. Ein Tipp auf ein belegtes Fach öffnet den passenden Tagesabschnitt ohne Buchung. WG übernimmt die Zettelfarbe und priorisiert die angeheftete Nachricht. Timer und hohe To-do-Kachel zeigen Ring und Zettel.
- **D3 · Bearbeitung.** Im [mobilen Editor](docs/design/dashboard/editor.png) bleiben „Widget“ und „Fertig“ zusammen. Entfernen und Größenmenü haben eigene 44 px große Bedienflächen unter der Vorschau. Die Verwaltung liegt unter „…“. Bei nur einer Seite entfällt die Reiterleiste.
- **Seiten und Platz.** Das vorhandene Raster bleibt die erste Seite. Weitere Seiten lassen sich frei benennen und sortieren. Im [Größenmenü](docs/design/dashboard/transfer.png) kann ein Widget die Seite wechseln. Die Anordnung auf der Zielseite bleibt unabhängig. Wenn weitere Kacheln unter dem sichtbaren Bereich liegen, erscheint am unteren Rand ein Pfeil. Pro Seite fragt nur ein Wetterwidget nach einem fehlenden Ort.
- **Lokale Browserprüfung mit Testdaten.** Bei 360, 390, 1024, 1280 und 1440 px in allen acht Stilen, jeweils hell und dunkel, lagen die geprüften Medikamentenzeilen, Fächer, WG-Nachrichten und Personenleisten innerhalb ihrer Kacheln. Bei 390 und 1280 px wurden Seiten angelegt, gewechselt, umbenannt, umsortiert und gelöscht, Widgets verschoben und die Startseite nach Neuladen geprüft. Größenmenü zusätzlich per Tastatur geprüft.

### Sichtbare Widgets beim Formatwechsel

**Nach der Umstellung.** Das [Raster](src/dashboard/geometry.ts) zeigt am Tablet nur vollständige Widgets. Die acht Vergleichswidgets passen bei 1024 × 768, 1280 × 800 und 1440 × 900 in sechs Spalten und drei Zeilen. Bei 768 × 1024 stehen vier Spalten und fünf Zeilen zur Verfügung. In allen vier Fällen beträgt der vertikale Scrollweg 0 px, auch mit sichtbaren Seitenreitern. Bei 390 × 844 bleibt der Scrollweg wie zuvor.

<a href="docs/design/dashboard/landscape.png"><img src="docs/design/dashboard/landscape.png" width="60%" alt="Alle acht Widgets im Querformat bei 1024 × 768"></a>
<a href="docs/design/dashboard/portrait.png"><img src="docs/design/dashboard/portrait.png" width="34%" alt="Dieselben Widgets im Hochformat bei 768 × 1024"></a>

**Bedienprobe.** Uhr und Medikamente im Querformat getauscht, im Hochformat Uhr und WG. Beide Varianten blieben nach erneutem Drehen und Neuladen erhalten. Mit 16 Widgets waren per Wischgeste alle Kacheln auf zwei [Bildschirmen derselben Seite](docs/design/dashboard/overflow.png) erreichbar. Im Editor funktionierten die Pfeile. Bei 390 px erschienen dieselben Widgets in einem durchgehend scrollbaren Raster.

**Vorheriger Stand zum Vergleich**

Messung zu `ba75bbe` in Edge mit dem unveränderten [Vergleichsraster](#vergleichsdaten-und-prüfumfang) aus acht Widgets in Wally hell. Im zweiten Durchgang kam eine leere Seite hinzu. Die Reiter sind dann sichtbar, alle acht Widgets bleiben auf der ersten Seite. Die Maße geben CSS-Pixel an.

| Bildschirm | Spalten | Zeilenhöhe bei einer Seite | Ganz / teilweise sichtbar | Scrollweg bei einer Seite | Scrollweg mit Reitern |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1280 × 800 | 6 | 170 | 8 / 0 | 0 | 0 |
| 1024 × 768 | 4 | 219 | 4 / 2 | 461 | 411 |
| 768 × 1024 | 4 | 146 | 8 / 0 | 0 | 0 |
| 390 × 844 | 2 | 159 | 3 / 1 | 830 | 901 |

Die Zahl der ganz und teilweise sichtbaren Widgets blieb in beiden Durchgängen gleich. Bei 1024 × 768 benötigten die acht Widgets fünf Rasterzeilen. Drei passten auf den Bildschirm. Zwei hohe Widgets reichten über die dritte Zeile hinaus.

## 15 Medikamente

**Zielbild.** Für wen steht was in welcher Menge und zu welcher Uhrzeit an? Eine bewusste Bestätigung darf genau den sichtbaren Eintrag verändern.

<a href="docs/design/review-98996b7/meds1280.png"><img src="docs/design/review-98996b7/meds1280.png" width="72%" alt="Medikamentenkassette für Mia und Ben mit vier Tageszeiten und einer offenen Mittagsdosis"></a>
<a href="docs/design/review-98996b7/meds390.png"><img src="docs/design/review-98996b7/meds390.png" width="21%" alt="Auf dem Smartphone ist der Name des nächsten Fachs verdeckt"></a>

**Beibehalten.** Die Tageskassette übersetzt die vertraute Bewegung des Öffnens gut ins Digitale. Der Fachwechsel allein ließ Protokoll und Vorrat unverändert. Eine einzelne Bestätigung reduzierte den Testvorrat von 16 auf 15. „Rückgängig“ stellte Protokoll und Vorrat wieder her. Zukünftige Einträge im Tageskarussell waren gesperrt. Der Verlauf ließ sich auch als erste Funktion öffnen.

### Vor der gestalterischen Freigabe klären

| Befund und Reproduktion | Vorschlag und Abnahmekriterium |
| --- | --- |
| **M1 · Teilnehmerkreis.** Bei „Alle“ mit den Teilnehmern Mia und Ben zeigt das [Widget](src/dashboard/widgets/MedsWidget.tsx) auch Linas Eintrag. Ein Tipp auf dessen Zeile erzeugte einen Protokolleintrag und senkte den Vorrat von 10 auf 9. Der [Kalender](src/lib/meds.ts) zeigt den ausgeschlossenen Testeintrag ebenfalls. | Den zulässigen Kreis zentral bestimmen und vor Anzeige und Änderung prüfen. Dasselbe Szenario muss in Widget, Terminvorschau, Kalender und Wapp ohne Linas Eintrag auskommen. Gerätezuordnung und eingeschränkte Auswahl gesondert testen. |
| **M2 · Zwei Bestätigungen.** Frisch öffnen, ohne ein Fach zu wählen. Zweimal an derselben Stelle auf „Einnahme bestätigen“ tippen, mit rund 190 ms Pause. Bei 1280 und 390 px wechselte die Schaltfläche nach Bens Eintrag sofort zu Mia. [Beide waren anschließend bestätigt](docs/design/review-98996b7/meds-double390.png). Der Hinweis bezog sich nur auf die letzte Änderung. | Das bestätigte Fach stabil stehen lassen. Die nächste Einnahme erst nach gezielter Auswahl aktivieren. Auch ein schneller Doppeltipp darf nur den ursprünglich sichtbaren Eintrag verändern. Eine reine Zeitverzögerung reicht dafür nicht. |
| **M3 · Neuer Eintrag verschwindet.** Mit zwei Teilnehmern, ohne Medikamente und mit „Alle“ starten. Im Editor die Vorgabe „Keine bestimmte Person“ belassen und täglich morgens speichern. Im Speicher liegt ein Eintrag, in [Plan und Tagesansicht](docs/design/review-98996b7/meds-unassigned.png) erscheint keiner. | Bei einem eingeschränkten Teilnehmerkreis vor dem Speichern eine gültige Person verlangen oder eine ausdrücklich sichtbare gemeinsame Zuordnung anbieten. Bereits unzugeordnete Einträge in der Verwaltung auffindbar machen. |
| **M4 · Rückwirkende Bewertung.** Heute einen täglichen Eintrag für Ben anlegen und die einzige Einnahme bestätigen. Die Anzeige meldet [1/1 und zugleich 7 %](docs/design/review-98996b7/meds-new-confirm.png). Die Berechnung in [adherenceSummary](src/lib/meds.ts) wendet den heutigen Plan auf alle 14 Tage an. | Nur tatsächlich geplante Zeiträume auswerten. Vor dem Startdatum und vor dem Fälligkeitstermin keine Versäumnisse zählen. Fehlt eine belastbare Historie, die vorhandenen Einträge zeigen und die Quote weglassen. |

### Funktionale Nachprüfung von Dashboard und Medikamenten

Die Bilder und Befunde oben zeigen den Stand vor der Korrektur. Die Nachprüfung erfolgte lokal mit Testdaten im Browser bei 390 und 1280 px.

- **D1 und Tastaturzugang aus D3** · Beim Bearbeiten sind Widget-Inhalte für Touch und Tastatur gesperrt. Im Normalbetrieb öffnen Enter und Leertaste die Wapp einer fokussierten Kachel, einschließlich WG.
- **M1** · Widget, Terminvorschau, Kalender und Wapp berücksichtigen den Teilnehmerkreis. Eine Widget-Zeile öffnet das zugehörige Fach. Erst die Bestätigung in der Wapp verändert Protokoll und Vorrat.
- **M2** · Das bestätigte Fach bleibt offen. Zwei Tipps im Abstand von rund 190 ms erzeugten einen Eintrag. „Rückgängig“ stellte Protokoll und Vorrat wieder her.
- **M3** · Bei eingeschränktem Kreis ist eine gültige Person erforderlich. Ältere unzugeordnete Einträge lassen sich unter „Alle“ im Plan zuordnen. Sind nur solche Einträge vorhanden, erscheinen sie direkt.
- **M4** · Eine protokollierte von einer fälligen Einnahme ergibt 100 %. Ohne fällige oder bestätigte Einnahmen entfällt die Quote. Nach Planänderungen bleiben protokollierte Einnahmen erhalten. Frühere Versäumnisse lassen sich ohne den alten Plan nicht zuverlässig ermitteln.

Die spätere [gestalterische Nachprüfung](#gestalterische-nachprüfung-des-dashboards) dokumentiert D2 und die Bedienelemente aus D3. Die folgende Gegenüberstellung zeigt die ursprünglichen Befunde und die Umsetzung für Medikamente.

### Aufteilung und Bedienung

- **Optimieren.** Bei 390 px bleiben im Wally-Stil für „Mittags“ 9 px von benötigten 54 px. Bei 390 und 430 px ist die aktive Beschriftung in allen 16 Stil-Modus-Kombinationen gekürzt. Bei [360 × 740](docs/design/review-98996b7/meds360.png) stehen vier Fächer untereinander. Die Bestätigung beginnt bei y = 695 px, die untere Navigation bereits bei y = 677 px. Ein kompaktes Raster mit zwei Spalten und einem eigenen Platz für den Status soll die nächste Einnahme samt Bestätigung ohne Scrollen zeigen.
- **Überdenken.** Unter der Kassette folgen Tagesfortschritt, 14-Tage-Auswertung, Vorratswarnung, Tageskarussell, Bedarf und Plan. Auf 390 px beginnt der Plan erst bei y = 1677 px. Bei vielen Einträgen wächst bereits das offene Fach über den Bildschirm hinaus.
- **Potenzial.** „Heute“ bündelt Kassette, einen knappen Fortschritt und nur relevante Vorratswarnungen. „Plan & Vorrat“ erhält einen direkten Zugang. Die Rückschau gehört in „Verlauf“. Andere Tage bleiben über die Datumsauswahl erreichbar. Die Pfeile dafür von 36 auf mindestens 44 px vergrößern.

**Umgesetzt nach dem Review.** „Heute“ und „Plan & Vorrat“ sind die beiden sortierbaren Basisfunktionen. Der abschaltbare Verlauf öffnet die 14-Tage-Auswertung im Dialog gemäß [DS-17](DESIGN_SYSTEM.md#4-funktionen-werkzeuge-verwaltung-und-einstellungen). Eine frühere Startansicht „Verlauf“ fällt auf „Heute“ zurück.

Die gemeinsame Tageskassette gruppiert im offenen Fach nach Person. Tageszeit, Inhalt und Status haben getrennte Plätze. Ein vollständiges Fach schließt optisch, die bestätigten Einträge bleiben zum Prüfen und Rückgängigmachen stehen. Die Datumsnavigation wechselt die Kassette per Taste oder Wischgeste zwischen drei vergangenen und sieben kommenden Tagen. „Heute“ führt direkt zurück. Nachtragen ist nur für vergangene Tage erreichbar, die Vorschau bleibt schreibgeschützt.

<a href="docs/design/medications/tablet.png"><img src="docs/design/medications/tablet.png" width="72%" alt="Zwei Personen im selben Fach auf dem Tablet"></a>
<a href="docs/design/medications/phone.png"><img src="docs/design/medications/phone.png" width="21%" alt="Vier Fächer und die erste Bestätigung bei 360 Pixel Breite"></a>

Weitere Referenzen mit Beispieldaten zeigen [Plan und Vorrat](docs/design/medications/plan.png) und den [Verlauf im dunklen Glas-Stil](docs/design/medications/history.png).

## 13 WG

**Zielbild.** Wer ist gerade da und welche Nachricht soll ich vor dem Gehen sehen? Der aktuelle Status und der erste wichtige Zettel gehören gemeinsam in den ersten Blick.

<a href="docs/design/review-98996b7/flatshare1280.png"><img src="docs/design/review-98996b7/flatshare1280.png" width="72%" alt="Drei Personen, zwei Zettel und darunter Vorräte und Regeln auf der WG-Tafel"></a>
<a href="docs/design/review-98996b7/flatshare390.png"><img src="docs/design/review-98996b7/flatshare390.png" width="21%" alt="Die Statusauswahl nimmt auf dem Smartphone fast den gesamten Einstieg ein"></a>

**Beibehalten.** Auf dem Tablet passen drei Personen und zwei aktuelle Zettel gut zusammen. Pins und farbige Zettel geben der WG einen eigenen Charakter. Der Test umfasste Statuswechsel, Notiz anlegen, bearbeiten, anpinnen und löschen, Vorrat und Regel hinzufügen sowie Toilettenpapier auf die Einkaufsliste übernehmen. Ein ungespeicherter Entwurf überstand den Formatwechsel. Abbrechen erhielt den ursprünglichen Text.

| Befund | Empfehlung und Nachprüfung |
| --- | --- |
| W1 · Im [frischen Zustand](docs/design/review-98996b7/flatshare-first.png) zeigt die Tafel ohne Statusangabe alle drei Personen als „Zuhause“. Auch das [Widget](src/dashboard/widgets/FlatshareWidget.tsx) zählt fehlende Angaben als anwesend. „WG-Vorlagen laden“ verdrängt den Wapp-Titel. | Fehlende Angaben als „Unbekannt“ behandeln. Erst ein gewählter Status zählt. Vorlagen direkt bei der leeren Pinnwand oder den Vorräten anbieten. |
| W2 · Die drei Personenkarten bieten ständig 15 Statusknöpfe an. Bei 390 px nimmt der Bereich 471 px Höhe ein. Bei 360 × 740 beginnt die erste Nachricht unterhalb der Navigation. Die Statusknöpfe sind 38 px hoch, der Pin misst 29 × 24 px. | Pro Person zunächst Avatar, Name und Status als eine gut treffbare Taste zeigen. Antippen öffnet die fünf beschrifteten Möglichkeiten für diese Person. Der angepinnte Zettel soll bei drei Personen bis einschließlich Autor sichtbar sein. Auf großen Flächen kann die direkte Auswahl bleiben. |
| W3 · Bei [360 px](docs/design/review-98996b7/wg360-unten.png) ist die untere Karte rund 375 px breit. Je nach Stil läuft der innere Bereich um 37–55 px über, bei 390 px um 7–25 px. Teile der Löschknöpfe liegen außerhalb der sichtbaren Fläche. | Das einspaltige [Raster](src/flatshare/flatshare.css) und seine Eingabefelder müssen schrumpfen können. Artikel umbrechen, Aktionen mit mindestens 44 px im sichtbaren Bereich halten. Ein Test nur auf Dokumentbreite übersieht den Fehler. |
| W4 · Ein Tipp auf das Kreuz entfernte den Zettel unmittelbar. Es gab weder Rückfrage noch Undo. Vorräte und Regeln zeigen ebenfalls dauerhafte Löschknöpfe und offene Eingaben. | Löschen in die Bearbeitung verlagern und Rückgängig anbieten. Vorräte und Regeln in der Übersicht knapp zusammenfassen. Die Verwaltung öffnet sich erst auf Wunsch. |
| W5 · Auf einem Ben zugeordneten Gerät wurde bei einem vorhandenen Zettel ohne persönlichen Absender im [Editor](src/flatshare/FlatshareModule.tsx) Ben vorausgewählt. Unverändertes Speichern schrieb Ben als Autor in die Daten. | Geräteperson nur bei neuen Notizen vorschlagen. Beim Bearbeiten bleibt „Alle“ erhalten, bis jemand die Auswahl ausdrücklich ändert. Bei einem persönlichen Zettel darf sich der Autor beim Bearbeiten auf einem fremden Gerät ebenfalls nicht ändern. |

**Potenzial.** Auf dem Smartphone reicht eine kompakte Anwesenheitsleiste über der Pinnwand. Eine kleine Zeile „2 Vorräte knapp“ bringt direkt zur Einkaufshilfe. Die Hausregeln bleiben erreichbar, ohne bei jedem Besuch alle Eingabefelder zu zeigen.

**Entscheidungsvorschlag.** Die WG bleibt eine gemeinsame Tafel. Die wichtigsten Zettel bekommen mobil mehr Raum, den aktiven Status ändert man direkt an der jeweiligen Person.

### WG im Direktvergleich

Lokaler Browserlauf auf `d42ff3a` mit denselben drei Bewohnern und zwei Nachrichten. Die Entwürfe sind statische Layoutproben im Browser. Die umgesetzten Ansichten folgen in der [Nachprüfung](#nachprüfung-der-wg-tafel).

| 390 × 844 · vor dem Umbau | 390 × 844 · Vorschlag |
| --- | --- |
| <img src="docs/design/wg/current-390.png" width="300" alt="Statusauswahl mit 15 Knöpfen und angeschnittenem Zettel"> | <img src="docs/design/wg/proposal-390.png" width="300" alt="Drei Statuszeilen, zwei vollständige Nachrichten und knappe Vorräte"> |

**Smartphone.** Die Statuswahl belegt bei 360 und 390 px Breite vor dem Umbau 471 px, im Entwurf 172 px. Die erste Nachricht beginnt bei y = 260 statt 664 px. Bei [360 × 740](docs/design/wg/proposal-360.png) sind beide Zettel samt Absender im ersten Blick lesbar. Ein Tipp auf die Personenzeile soll die beschrifteten Möglichkeiten öffnen. Der zusätzliche Tipp beim Wechsel spart zwölf ständig sichtbare Schaltflächen bei drei Personen.

**Tablet.** [Vor dem Umbau](docs/design/wg/current-tablet.png) und [Vorschlag](docs/design/wg/proposal-tablet.png) bei 1280 × 800. Oben steht der Status jeder Person. Links bleiben die farbigen Zettel mit Pin, Datum und Autor. Rechts stehen knappe Vorräte mit Einkaufsaktion und die Abmachungen. Die vollständigen Listen und Eingaben öffnen sich auf Wunsch. Im Hochformat folgt dieser Bereich unter den Nachrichten.

**Funktionale Nachprüfung.** Auf einer frischen Tafel meldeten Wapp und kleines Widget alle drei Personen als zuhause, obwohl kein Status gespeichert war. Bei 360 px betrug die innere Überbreite 49 px, bei 390 px 19 px. Das Kreuz entfernte eine Testnotiz sofort. Statuswechsel, Notizentwurf beim Drehen, Speichern, Bearbeiten und Anpinnen funktionierten. Der Einkauf bestätigte die Übergabe. W5 trat beim erneuten Speichern einer gemeinsamen Notiz auf.

**Vorschlag aus der ersten Prüfrunde.** „Zuhause“ und „Besuch da“ zählen aktuell als anwesend. „Lernen / Ruhe“ sagt wenig über den Aufenthaltsort aus. Vorschlag für die kompakte Anzeige im Widget ist „1 zuhause gemeldet“. Bei fehlenden Angaben „Kein Status“ zeigen und ein Zurücksetzen ermöglichen. Vor Freigabe mit vier oder mehr Personen, langen Namen, Status ohne Angabe, Gerätezuordnung und eingeschränktem Bewohnerkreis prüfen.

### Nachprüfung der WG-Tafel

<a href="docs/design/wg/tablet.png"><img src="docs/design/wg/tablet.png" width="72%" alt="Die WG-Tafel im Querformat mit Statusleiste, zwei Zetteln und Übersicht rechts"></a>
<a href="docs/design/wg/phone.png"><img src="docs/design/wg/phone.png" width="21%" alt="Auf 360 Pixeln sind beide Nachrichten samt Autor und Datum sichtbar"></a>

- **W1 · Status.** Ohne Meldung zeigen Tafel und Widget „Kein Status“. Die [Auswahl](docs/design/wg/status.png) erlaubt auch das Zurücksetzen. Nur „Zuhause“ und „Besuch da“ zählen für die Zahl der zuhause gemeldeten Personen im eingestellten Bewohnerkreis. Vorlagen stehen auf der leeren Tafel.
- **W2 · Einstieg.** Bei 360 × 740 und 390 × 844 in Wally hell belegen drei Statuszeilen 172 px. Die erste Nachricht beginnt bei y = 261 bzw. 260 px. Beide Testzettel sind vollständig lesbar. Ab vier Bewohnern lässt sich die Personenleiste auf dem Smartphone seitlich verschieben. Im Querformat bei 1024 × 768 und 1280 × 800 passt die Beispieltafel ohne Scrollen. Im [Tablet-Hochformat](docs/design/wg/portrait.png) folgen die Zusatzinformationen unter der Pinnwand.
- **W3 · Breite.** Die innere Überbreite beträgt bei 360 und 390 px jeweils 0 px. Für die Tafel wurden fünf Breiten von 360 bis 1280 px in acht Stilen, jeweils hell und dunkel, geprüft. Ein Durchlauf mit drei Personen und zwei Zetteln auf Deutsch, ein weiterer mit acht langen Namen und 17 Zetteln auf Englisch. Keine Überlagerung mit der Statusleiste. Pin und Einkauf sind mindestens 44 × 44 px groß.
- **W4 · Verwaltung.** Bis zu drei knappe Vorräte mit Einkaufsaktion und zwei Abmachungen sind direkt sichtbar. Die vollständigen Listen öffnen sich im Dialog. Anlegen, Ändern, Löschen und Rückgängig für alle drei Arten von Einträgen sowie Übergabe an den Einkauf im Browser geprüft.
- **W5 · Absender.** Ein gemeinsamer Zettel blieb auf Bens Gerät nach dem Speichern bei „Alle“. Für eine neue Nachricht war Ben vorausgewählt. Ein Entwurf blieb beim Drehen erhalten.
- **[Widget](docs/design/wg/widgets.png).** Die kleinste Kachel zeigt die Zahl der zuhause gemeldeten Personen und ihre Avatare. Größere Kacheln zeigen Status und vorrangig die angeheftete Nachricht in ihrer Zettelfarbe. Bei wenig Höhe haben lesbare Nachrichten Vorrang vor weiteren Namen.

Offen bleiben der Praxistest am Android-Wand-Tablet und die Spracheingabe am Gerät.

## Bewertung der ersten Prüfrunde

Vorläufige Einzelnoten von 1 bis 5. Die Befunde zur Protokollierung und zum Teilnehmerkreis haben Vorrang vor jeder gestalterischen Note.

| Kriterium | Dashboard | Medikamente | WG |
| --- | --- | --- | --- |
| Orientierung | 4 · Uhr und Gruppen klar | 3 · aktives Fach teils unlesbar | 3 · Status ohne Angabe irreführend |
| Fokus | 4 · nächste Aufgaben oben | 3 · Kassette klar, Rückschau konkurriert | 3 · Statuswahl verdrängt Nachrichten |
| Einfachheit | 4 · direkter Einstieg | 2 · mehrere Darstellungen desselben Tages | 3 · Verwaltung ständig offen |
| Eigenständigkeit | 5 · frei kombinierbares Raster | 5 · verständliche Tageskassette | 4 · Zettel und Anwesenheit ergänzen sich |
| Konsistenz | 2 · andere Teilnehmer als in der Wapp | 2 · neuer Eintrag fehlt im Plan | 4 · Bewohner und Autoren stimmen im Test überein |
| Raumnutzung | 3 · schmale Kacheln verlieren Inhalte | 2 · Bestätigung bei 360 px außerhalb | 2 · Überbreite und lange Statusliste |
| Interaktion | 2 · Eingaben im Editor verändern Fachdaten | 1 · Doppeltipp verändert zweite Person | 2 · kleine Ziele und direktes Löschen |
| Ästhetik | 4 · ruhige Komposition | 4 · klare Fachformen und Objekte | 3 · viele parallele Symbole und Kreuze |

**Übergreifend.** Neben der jeweiligen Wapp immer den Weg aus dem Widget, den Bearbeitungsmodus und die Rückkehr prüfen. Innenflächen separat auf Überlauf testen. Beim nächsten Durchgang sind dieselben Fälle für Teilnehmerwechsel, Doppeltipp, Tastatur, lange Namen, leere Daten und 360 px die Abnahmekriterien.

## 02 Wetter

**Ziel.** Beim Vorbeigehen erkennen, ob es gleich regnet. Für einen Ausflug morgen mit wenigen Handgriffen den Nachmittag prüfen. Der Ort und der Zeitpunkt müssen bei jedem Schritt eindeutig sein.

**Ausgangslage auf `70588a8`.** Gleiche fiktive Berliner Wetterlage am 10. Juni um 11:30 Uhr. Wally hell auf [1280 × 800](docs/design/weather/normal1280.png) und [390 × 844](docs/design/weather/normal390.png). Kein Abruf echter Standort- oder Wetterdaten.

<a href="docs/design/weather/normal1280.png"><img src="docs/design/weather/normal1280.png" width="72%" alt="Aktuelle Wetterkarte und Stundenkurve über sechs Detailkarten und der teilweise sichtbaren Wochenliste"></a>
<a href="docs/design/weather/normal390.png"><img src="docs/design/weather/normal390.png" width="21%" alt="Mobil sind Wetter und Stunden sichtbar, die Woche liegt unter allen sechs Detailkarten"></a>

**Beibehalten.** Himmelsfarbe, Wettersymbol, Temperatur und der Satz zum nächsten Regen beantworten die erste Frage sofort. Die Balken zeigen, wann der Regen einsetzt und wie lange er voraussichtlich bleibt. Die Kurve stellt Temperatur, Regen und Wind für dieselbe Stunde gegenüber. Auf breiten Geräten erlaubt die Ortsleiste einen schnellen Vergleich. Das [Hauptwidget in vier Größen](docs/design/weather/widget.png) greift diese Darstellung gut auf.

### Befunde und Prioritäten

| Befund | Empfehlung und Nachprüfung |
| --- | --- |
| **WX1 · Datenstand, hohe Priorität.** Wenn alle gespeicherten Tage abgelaufen sind, erscheint beim Öffnen eine [technische Fehlerseite](docs/design/weather/expired390.png). In [Forecast](src/weather/Forecast.tsx) wird vor der Prüfung auf einen vorhandenen Tag bereits `day.date` gelesen. Mit [Daten vom Vortag](docs/design/weather/old390.png) und fehlgeschlagener Aktualisierung steht dort „Stand 11:29 · offline · keine Warnungen“. | Alte Daten beim Einstieg abfangen, Aktualisierung ermöglichen. Datum und Alter sichtbar kennzeichnen. Ohne aktuelle Warnabfrage den Warnstatus als unbekannt ausweisen. In der [Ortssuche](src/weather/Places.tsx) einen [Netzfehler](docs/design/weather/search.png) von einer leeren Trefferliste unterscheiden. |
| **WX2 · Tagesgrenze, hohe Priorität.** In der [24-Stunden-Kurve ab heute](docs/design/weather/late.png) liefert „Morgen, 01:00“ 2,5 mm und 75 % als Tageswerte. Über [Morgen → 01:00](docs/design/weather/tomorrow.png) stehen beim selben Zeitpunkt 0,0 mm und 10 %. Die Stundenwerte stimmen überein. | Tagesdaten und Kurven der Detailkarten vom Datum der gewählten Stunde ableiten. Die laufende 24-Stunden-Kurve beim Überschreiten von Mitternacht stehen lassen. Beide Wege müssen dieselben Werte ergeben. |
| **WX3 · Ortskontext.** Ein Tipp auf das Heimatort-Widget „Berlin 21°“ öffnete den zuletzt gewählten Ort Hamburg mit 14°. Nach Neuladen mit sieben Orten lag der [aktive Ort](docs/design/weather/reload.png) auf dem 390-px-Display außerhalb des sichtbaren Bereichs. | Ein Wetterwidget öffnet den angezeigten Ort. Beim normalen Wapp-Aufruf bleibt der zuletzt gewählte Ort erhalten. Den aktiven Ort immer ins sichtbare Feld holen. |
| **WX4 · Spezialwidgets.** Auf [1280 × 800](docs/design/weather/dashboard-detail1280.png) überschneiden sich im Windwidget Beschreibung und Verlauf. Bei Sonne wird der Sonnenuntergang abgeschnitten. Auf [390 × 844](docs/design/weather/dashboard-detail390.png) kollidieren weitere Beschriftungen. Das mittlere Wochenwidget trägt „7 Tage“, zeigt laut [Renderer](src/dashboard/widgets/WeatherCockpitWidgets.tsx) aber nur drei. | Bei 1 × 1 je ein Kernwert und eine passende Grafik, etwa Windrichtung mit Geschwindigkeit oder Sonnenlauf mit nächstem Ereignis. Im mittleren Wochenwidget „3 Tage“ oder „Ausblick“. Bei jeder Größe auf Überlappungen innerhalb der Kachel prüfen. |
| **WX5 · Morgen planen.** Bei 390 px beginnt die Woche bei y = 2294 px. Nach [Tipp auf Morgen](docs/design/weather/afterday.png) bleibt die Woche im Blick, die geänderte Kurve liegt weit oberhalb. Bei 1280 × 800 sind nur vier Tage vollständig sichtbar, bei 1024 × 768 zunächst keiner. | Woche und Stunden zusammenführen. Aktueller Himmel bleibt ausdrücklich „Jetzt“. Auswahl von Tag und Stunde steuert die Detailwerte. „Jetzt“ bringt zum aktuellen Zeitpunkt zurück. |
| **WX6 · Bedienung.** Stundenspalten sind 38 px breit, Warnungen 30 px hoch. In der Ortsverwaltung messen Ortsnamen 25–26 px und Aktionen 38 px in der Höhe. | Mindestens 44 × 44 px je Ziel. Horizontale Zeitachsen mit erkennbarer Fortsetzung, Pfeilen und Tastaturzugang. Aktive Auswahl auch beim Drehen sichtbar halten. |

### Layoutprobe zur Diskussion

<a href="docs/design/weather/demo1280.png"><img src="docs/design/weather/demo1280.png" width="72%" alt="Entwurf mit sieben Tagen unter der Stundenkurve und sechs kompakten Messwerten"></a>
<a href="docs/design/weather/demo390.png"><img src="docs/design/weather/demo390.png" width="21%" alt="Entwurf mit Ortsmenü, Wetter, drei Tagen und Stundenkurve"></a>

**Tablet.** Oben bleibt das bestehende Paar aus Wetterkarte und Stundenkurve. Darunter stehen sieben Tage nebeneinander und sechs kompakte Messwerte mit ihren eigenen Grafiken. Bei 1280 × 800 sank der zusätzliche vertikale Scrollweg von 258 auf 0 px. Für die kompakten Werte würde ein Tipp die ausführliche Darstellung mit Verlauf öffnen. Warnungen haben Vorrang, auch wenn dadurch gescrollt werden muss.

**Smartphone.** Ortsmenü und Aktualität teilen sich eine Zeile. Zwischen Wetterkarte und Kurve liegen drei direkt wählbare Tage mit Pfeil zu den weiteren Tagen. So bleiben auch bei [360 × 740](docs/design/weather/demo360.png) alle drei Bereiche im Blick. Die sechs Detailkarten folgen darunter. Der Preis für die kürzere Ortszeile ist ein zusätzlicher Tipp zum Ortswechsel.

Die Bilder zeigen die ursprüngliche statische Layoutprobe im lokalen Browser. Die [umgesetzte Version](#nachprüfung-wetter) folgt unten. Die Messwerte gelten für die gezeigten Beispieldaten ohne Warnungen.

### Bewertung vor dem Umbau

| Kriterium | Note | Begründung |
| --- | --- | --- |
| Orientierung | 4 | Aktuelles Wetter sofort lesbar, aktiver Ort bei langer Liste teils unsichtbar |
| Fokus | 4 | Nächster Regen klar, Planung für morgen mobil weit entfernt |
| Einfachheit | 3 | Alle Detailgrafiken liegen vor der mobilen Wochenwahl |
| Eigenständigkeit | 5 | Wetterhimmel, Regenbalken und Temperaturkurve erklären die Wetterlage zusammen |
| Konsistenz | 2 | Ort beim Widget-Einstieg und Tageswerte über Mitternacht weichen ab |
| Raumnutzung | 3 | Tablet zeigt die Woche nur teilweise, Smartphone erfordert lange Wege |
| Interaktion | 3 | Stunden direkt wählbar, kleine Ziele und Rückweg zur Kurve erschweren den Wechsel |
| Ästhetik | 4 | Klare Hierarchie oben, zu dichte Spezialwidgets |

**Prüfumfang.** Lokaler Edge-Build mit simulierten Daten und blockierten externen Aufrufen. 256 Geometrieprüfungen der Wapp über acht Formate von 360 × 740 bis 1440 × 900 einschließlich 844 × 390 und 768 × 1024, acht Stile, zwei Modi und zwei Belegungen (DE mit drei Orten, EN mit sieben langen Ortsnamen und drei Testwarnungen). Keine horizontale Überbreite der Arbeitsfläche. Auswahl von „Morgen, 15:00“ überstand den Formatwechsel. Umbenennen, Heimatort ändern, Löschen nach Bestätigung und Warnungsdialog mit Escape funktionierten. Widgets separat stichprobenartig im Browser geprüft. Offen bleiben echte Wetterdienste, GPS, andere Zeitzonen, vollständiger Tastaturdurchlauf und Android am Gerät.

### Nachprüfung Wetter

<a href="docs/design/weather/tablet.png"><img src="docs/design/weather/tablet.png" width="72%" alt="Wetter auf dem Tablet mit Stundenkurve, sieben Tagen und sechs kompakten Messwerten"></a>
<a href="docs/design/weather/phone.png"><img src="docs/design/weather/phone.png" width="21%" alt="Wetter auf dem Smartphone mit Ortsmenü, drei Tagen und Stundenkurve"></a>

- **WX1 · Verlässliche Angaben.** [Ältere Daten](docs/design/weather/cached.png) tragen Datum und Uhrzeit. Bei fehlender oder veralteter Warnabfrage bleibt der Warnstatus ausdrücklich ungewiss. Bei [abgelaufener Vorhersage](docs/design/weather/expired.png) bleiben Ortswahl und Aktualisierung erreichbar. Eine fehlgeschlagene Ortssuche lässt sich von einer Suche ohne Treffer unterscheiden.
- **WX2 · Tageswechsel.** Bei „Morgen, 01:00“ ergeben die laufende 24-Stunden-Kurve und die direkte Tageswahl im Test beide 0 mm und 10 % für morgen. Die Kurve bleibt beim Überschreiten von Mitternacht stehen. „Jetzt“ bringt Auswahl und Zeitleiste zurück.
- **WX3 · Ortswechsel.** Der normale Einstieg zeigt den zuletzt gewählten Ort. Alle neun Wetterwidgets führen zum Heimatort. Im Test öffneten Tipp und Eingabetaste Berlin, obwohl zuvor Hamburg ausgewählt war. Nach dem Drehen bleibt auch der siebte Ort erreichbar.
- **WX4 · [Widgets](docs/design/weather/widgets.png).** Wind, Niederschlag, Luft, Sonne, UV und Luftqualität verwenden dieselben kompakten Grafiken wie die Wapp. Das mittlere Wochenwidget heißt „Ausblick“. Das große Wetterwidget zeigt nur vollständige Tageszeilen. Auf schmalen Flächen rücken Himmel und Vorhersage untereinander.
- **WX5 · Vorhersage.** Auf 1280 × 800 und 1440 × 900 passen Wetterhimmel, Kurve, sieben Tage und sechs Werte in allen acht Stilen ohne vertikales Scrollen auf den Bildschirm, wenn keine Warnungen vorliegen. Bei 1024 × 768 bleiben die sieben Tage im Blick. Auf dem [kleinen Smartphone](docs/design/weather/phone360.png) stehen drei Tage vor der Kurve, weitere Tage sind horizontal erreichbar. Warnungen haben Vorrang. Die Messwerte darunter öffnen jeweils einen [Detaildialog](docs/design/weather/wind.png).
- **WX6 · Bedienung.** Wischen, Pfeile und Tastatur bedienen die Zeitachsen. Die [Auswahl für morgen um 15 Uhr](docs/design/weather/selected.png) blieb beim Wechsel von 390 auf 1280 und zurück auf 360 px erhalten. Alle sechs Detaildialoge ließen sich bei 360 px öffnen und mit Escape schließen. Stunden, Warnungen und Ortsaktionen haben mindestens 44 px große Touch-Ziele.

**Prüfumfang.** Lokaler Edge-Build mit simulierten Daten. Je 256 Kombinationen für die Wapp, die Spezialwidgets und das Hauptwidget über acht Formate, acht Stile, zwei Modi und zwei Testbelegungen in Deutsch und Englisch. Die dauerhafte UI-Prüfung deckt auch die Tageswahl, den Winddialog und die Rückkehr zu „Jetzt“ ab. Echte Wetterdienste, GPS, abweichende Ortszeitzonen und die Bedienung am Android-Gerät bleiben für die Geräteabnahme offen.

## 03 To-dos

**Ziel.** Beim Vorbeigehen sehen, wer sich heute worum kümmert. Ein Zettel lässt sich direkt abhaken, an eine vertraute Stelle schieben oder durch Vergrößern hervorheben. Nach einem Personen- oder Formatwechsel soll man ihn zuverlässig wiederfinden.

**Ausgangslage auf `ef2f349`.** Vier fiktive Familienmitglieder, acht offene und vier erledigte Aufgaben, darunter eine gemeinsame und eine überfällige Aufgabe. Gleicher Inhalt in Wally hell, jeweils beim ersten Öffnen.

<a href="docs/design/todos/normal1280.png"><img src="docs/design/todos/normal1280.png" width="72%" alt="Tablet mit acht offenen Zetteln in zwei Reihen und Platz zum Verschieben"></a>
<a href="docs/design/todos/normal390.png"><img src="docs/design/todos/normal390.png" width="21%" alt="Smartphone mit acht offenen Zetteln in zwei Spalten"></a>

**Beibehalten.** Die freie Fläche ist Arbeitsraum. Punktmuster, farbige Oberkante, Avatare und Datumsmarken geben den Zetteln Charakter. Der Familienfilter zeigt auch gemeinsam zugewiesene Aufgaben. [Verschieben und Vergrößern](docs/design/todos/freely.png) per Maus und Strg + Mausrad blieben nach Neuladen erhalten. Abhaken und Rückgängig funktionierten mit einem einzelnen Tipp in Wapp und Widget. Kalender und Erinnerung bleiben in den Einstellungen.

### Funktionale Befunde

| Priorität und Beobachtung | Empfehlung |
| --- | --- |
| **T1 · Unbeabsichtigtes Löschen.** Bei „Mia · Erledigt · 1“ entfernte [Alle entfernen](docs/design/todos/clear.png) nach Bestätigung vier von vier erledigten Zetteln. [Die Ansicht](src/todos/TodoBoard.tsx) zählt gefiltert, [clearDone](src/lib/todos.ts) löscht familienweit. Beim Bearbeiten löscht bereits ein Tipp den einzelnen Zettel ohne Rückgängig. | Zuerst korrigieren. Im Dialog Person und Anzahl nennen. Ausschließlich die beim Öffnen bestätigten IDs löschen, die noch erledigt sind. Bei gemeinsamen Aufgaben auf die Wirkung für alle hinweisen. Einzelnes Löschen rückgängig machen können. |
| **T2 · Versteckte Aufgaben.** Nach „Bruno ausführen“ abhaken, „Tisch decken“ anlegen und Bruno wieder öffnen standen [neun offene Zettel, acht sichtbar](docs/design/todos/covered.png). Beide lagen exakt auf (14, 14). Ein Tipp traf den oberen. | Alten Platz wiederverwenden, wenn frei. Sonst den nächsten freien Platz wählen und den zurückgeholten Zettel kurz hervorheben. Selbst gewählte Überlappungen respektieren. |
| **T3 · Filter und Format.** „Aufräumen“ bei Mia veränderte auch die Positionen von fünf ausgeblendeten Zetteln. Beim Drehen von 1280 × 800 auf [768 × 1024](docs/design/todos/freely768.png) blieben manuell platzierte Zettel außerhalb des Blickfelds. Bei acht automatisch platzierten Zetteln waren nach dem Wechsel auf [390 × 844](docs/design/todos/rot390.png) nur zwei vollständig zu sehen. Bei Mia lagen [beide Treffer außerhalb](docs/design/todos/blank.png). [Canvas](src/todos/Canvas.tsx) platziert nur bei fehlenden Koordinaten neu. | Freie Positionen je Format erhalten. Personenwechsel bringt Treffer in Sichtweite. Aufräumen immer auf die aktuelle Ansicht begrenzen und rückgängig machen können. |
| **T4 · Falscher Einstieg.** Ein neuer Zettel im Tab „Erledigt“ war gespeichert, aber [unsichtbar](docs/design/todos/newhidden.png). Nach Rückkehr über das Widget mit offenen Aufgaben erschien erneut [Erledigt](docs/design/todos/tabback.png). | Nach dem Anlegen den neuen Zettel zeigen. Wenn eine geänderte Zuordnung ihn ausblendet, einen direkten Weg zu „Alle“ anbieten. Über das Widget gezielt „Offen“ aufrufen. |
| **T5 · Widget meldet falschen Erfolg.** Der [Doppelklick](docs/design/todos/double.png) auf „Bruno ausführen“ zeigte „erledigt“, der Zettel blieb offen. Das [Widget](src/dashboard/widgets/TodosWidget.tsx) löst nach 350 ms zweimal einen Statuswechsel aus. | Ab dem ersten Tipp sperren, den gewünschten Zielzustand einmal setzen und erst die tatsächliche Änderung bestätigen. Rückgängig stellt den vorherigen Zustand wieder her. |
| **T6 · Bedienung.** Die Häkchen messen am Tablet 32 px, bei 390 px Breite 24 px, bei [360 px](docs/design/todos/normal360.png) knapp 22 px. Enter auf dem Häkchen öffnete die Bearbeitung. Eine Tastaturalternative für Größe und Position fehlt. | Mindestens 44 × 44 px Trefferfläche unabhängig von der Zettelgröße. Häkchen und Bearbeitung getrennt fokussieren und mit der Aufgabe benennen. Größenwahl und Verschieben auch über Zettelaktionen und Tastatur anbieten. |

### Gestaltung zur Diskussion

**Pinnwand.** Drei Wege sind denkbar. A behält ein gemeinsames Koordinatensystem und ergänzt „Alles zeigen“. Das bewahrt räumliche Beziehungen, verkleinert aber Schrift und Bedienelemente. B ordnet bei jedem Formatwechsel automatisch neu und verliert die gewählte Position. **Empfehlung C** übernimmt das Prinzip der Dashboard-Seiten. Jede Breitenklasse bekommt eine eigene Anordnung auf dem Gerät. Beim ersten Wechsel werden freie Plätze gesucht, beim Zurückdrehen stehen die Zettel wieder am vertrauten Ort. Manuelles Verschieben, Skalieren und Überlagern bleiben möglich. Bei [vielen Zetteln](docs/design/todos/many1024.png) wächst die automatische Anordnung nach unten. Die Daten der Aufgabe bleiben gemeinsam.

**Personenwahl.** „Alle“ ist die Familienpinnwand. Eine einzelne Person bekommt ihre Zettel beim ersten Aufruf kompakt zusammengestellt. Änderungen der Anordnung dort lassen die Familienansicht unberührt. Gemeinsam zugewiesene Zettel bleiben dieselbe Aufgabe. Bei Mehrfachfiltern genügt eine temporäre Anordnung. So entstehen keine gespeicherten Varianten für jede mögliche Kombination.

<a href="docs/design/todos/blank.png"><img src="docs/design/todos/blank.png" width="27%" alt="Ist-Zustand bei Mia nach Formatwechsel mit zwei Treffern außerhalb der sichtbaren Fläche"></a>
<a href="docs/design/todos/demoMia.png"><img src="docs/design/todos/demoMia.png" width="27%" alt="Layoutprobe mit Mias beiden Zetteln nebeneinander"></a>
<a href="docs/design/todos/demo390.png"><img src="docs/design/todos/demo390.png" width="27%" alt="Layoutprobe mit acht Zetteln, lesbareren Terminen und größeren Avataren"></a>

**Smartphone.** Links der heutige Zustand bei Mia, mittig die vorgeschlagene Ansicht und rechts „Alle“. Zwei Spalten bleiben der Ausgangspunkt. Die Schrift und die Avatare bekommen eine Untergrenze. Termine bleiben lesbar, auch wenn der Zettel verkleinert wird. In der [Bearbeitung](docs/design/todos/edit390.png) „Ohne Termin“ statt des doppeldeutigen „Offen“ verwenden und Speichern und Abbrechen zusammenhalten.

**Erledigt.** Als Tab beibehalten, solange die Familie dort Aufgaben direkt wieder öffnet. Diese Handlung unterscheidet den Bereich von einem reinen Verlauf. Keine zusätzliche Chronik, Statistik oder dauerhafte zweite Übersicht neben der Pinnwand.

**Widget.** Bei [1280 × 800](docs/design/todos/dashboard1280.png) kürzt das mittlere Widget alle acht Titel, auf dem [Smartphone](docs/design/todos/dashboard390.png) bleibt teilweise ein Buchstabe. Vorschlag für die vier Größen in der Reihenfolge des Bildes unten. S zählt offene und fällige Aufgaben. M zeigt zwei lesbare Zettel. T behält zwei bis drei untereinander. L zeigt vier in zwei Spalten. Die Gesamtzahl bleibt sichtbar. Dringlichkeit bestimmt die Reihenfolge, die tatsächliche Höhe die Zahl vollständiger Zettel. Große Trefferflächen ermöglichen direktes Abhaken. Ein Tipp auf die übrige Fläche öffnet die offenen Aufgaben.

<a href="docs/design/todos/demowidgets.png"><img src="docs/design/todos/demowidgets.png" width="84%" alt="Widget-Probe mit Anzahl, zwei kurzen Zetteln, drei übereinander und vier im Raster"></a>

Diese Bilder zeigen die ursprünglichen statischen Layoutproben. Die [umgesetzte Version](#nachprüfung-to-dos) folgt unten.

### Bewertung vor der Entscheidung

| Kriterium | / 5 | Begründung |
| --- | ---: | --- |
| Orientierung | 4 | Zuständigkeit und Termin direkt am Zettel. Der Zähler kann sichtbaren Inhalt versprechen, den man erst suchen muss. |
| Fokus | 4 | Die Aufgabe führt. Fälliges kann außerhalb des Bildschirms liegen. |
| Einfachheit | 4 | Kurzer Weg zum Anlegen und Abhaken. Der Umfang von Sammelaktionen ist unklar. |
| Eigenständigkeit | 5 | Verschieben, Größe und Überlagerung haben einen praktischen Nutzen. |
| Konsistenz | 2 | Filter, Sammelaktionen und Einstieg über das Widget widersprechen sich. |
| Raumnutzung | 3 | Gute erste Platzierung, deutliche Lücken beim Formatwechsel. |
| Interaktion | 2 | Direkte Bedienung funktioniert grundsätzlich. Löschumfang, Doppeltipp und Tastatur sind kritisch. |
| Ästhetik | 4 | Ruhige, gut erkennbare Zettel. Kleine Schrift und stark gekürzte Widget-Titel stören. |

**Prüfumfang.** Lokaler Edge-Build mit isolierten Testprofilen und blockierten externen Aufrufen. 256 Geometrieprüfungen der Pinnwand über acht Formate von 360 × 740 bis 1440 × 900 einschließlich 844 × 390, acht Stile, zwei Modi und zwei Belegungen (DE mit acht, EN mit 32 offenen Zetteln). Bei frischer Platzierung keine horizontale Überbreite. Leerzustand, Einzelzettel, Formatwechsel, Bearbeiten, Löschen, Wiederöffnen, Rückgängig, Tastatur und alle vier Widgetgrößen separat geprüft. Echte Zweifingergeste, Android-Systemränder und System-Zurück, Familien-Sync, Kalenderübergabe und gesprochene Befehle bleiben für die Nachprüfung offen.

### Nachprüfung To-dos

<a href="docs/design/todos/tablet.png"><img src="docs/design/todos/tablet.png" width="72%" alt="Umgesetzte Familienpinnwand mit acht frei verschiebbaren Zetteln"></a>
<a href="docs/design/todos/phone.png"><img src="docs/design/todos/phone.png" width="21%" alt="Umgesetzte mobile Pinnwand mit zwei Spalten"></a>

**Entscheidung.** Variante C. „Alle“ und jede einzelne Person behalten ihre eigenen Anordnungen auf dem jeweiligen Gerät. Hochformat, Querformat und Smartphone haben getrennte Plätze und Größen. Ein besonders niedriges Querformat bekommt eine eigene Anordnung, damit es die des Wand-Tablets nicht überschreibt. Mehrfachauswahl bleibt temporär. Ein gemeinsamer Zettel ist weiter eine Aufgabe. „Erledigt“ bleibt zum Wiederöffnen direkt zugänglich. Die Übersicht und Bearbeitung folgen dem gemeinsamen Rahmen.

| Fall | Nachprüfung |
| --- | --- |
| T1 · Löschen | Bei [Mia mit einem erledigten Zettel](docs/design/todos/confirm.png) blieben drei von vier erledigten Zetteln erhalten. Nur die bestätigten IDs kommen infrage. Inzwischen wieder geöffnete Aufgaben werden übersprungen. Einzelnes Löschen ließ sich rückgängig machen. |
| T2 · Wiederöffnen | Nach „Tisch decken“ kehrte [„Bruno ausführen“](docs/design/todos/reopened.png) an einen freien Platz zurück. Beide Häkchen waren getrennt erreichbar. Bei einem freien alten Platz bleibt die Position erhalten. |
| T3 · Anordnung | Nach dem Drehen waren bei [Mia](docs/design/todos/mia.png) beide Treffer sichtbar. Die persönliche Anordnung überstand Aufräumen mit Rückgängig, Formatwechsel und Neuladen. Die Familienpositionen blieben erhalten. Test mit zwei ausgewählten Personen ohne gespeichertes Kombinationslayout. |
| T4 · Einstieg | Anlegen aus „Erledigt“ zeigte den neuen offenen Zettel. Das Dashboard öffnete „Offen“ auch nach vorherigem Besuch von „Erledigt“. Bei geänderter Zuständigkeit wechselt die Wapp bei Bedarf auf „Alle“, damit der gespeicherte Zettel direkt sichtbar bleibt. |
| T5 · [Widgets](docs/design/todos/widgets.png) | S zählt, M zeigt zwei, T je nach Höhe zwei bis drei und L vier der dringendsten Zettel. Doppelklick ergab genau einen Abschluss, Rückgängig öffnete den Zettel erneut. [Smartphone-Vergleich](docs/design/todos/widgets-phone.png). |
| T6 · Bedienung | Die Häkchen messen 44 × 44 px, auch auf [360 × 740](docs/design/todos/phone360.png). Enter auf dem Häkchen erledigte die Aufgabe ohne Editor. Verschieben und Skalieren funktionieren per Geste, Pfeiltasten und +/− sowie in [Position und Größe](docs/design/todos/position.png). |

**Prüfumfang.** Lokaler Edge-Build mit fiktiven Daten. Je 256 Geometrieprüfungen für Pinnwand und Widgets über acht Formate, acht Stile, zwei Modi und zwei Sprachen. Bei frischer Platzierung keine horizontale Überbreite. Acht Testzettel waren auf allen drei Smartphone-Breiten vollständig im Blick. Lange Texte haben eine begrenzte Vorschau und lassen sich im Editor vollständig lesen. Mit 32 Zetteln wächst die Pinnwand nach unten. Zweifingergeste, Ziehen und Tippen mit simulierten Touch-Eingaben geprüft. Die dauerhafte UI-Prüfung umfasst Tastaturverschieben, Abhaken und Rückgängig. Sicherung und Trennung der lokalen Positionen von geteilten Aufgabendaten sind automatisiert geprüft. Android-Gerät, Live-Synchronisierung zwischen Geräten und gesprochene Befehle bleiben für die Geräteabnahme offen.

## 04 Müll

**Ausgangspunkt des Reviews · `7555783`.** Welche Tonne muss als Nächstes raus, wann und wer kümmert sich darum? Stehen mehrere Tonnen an, muss sofort erkennbar sein, welche noch fehlt. Die große Tonne und das ruhige Wischen sind das stärkste Element dieser Wapp.

### Stand vor dem Umbau

<a href="docs/design/waste/normal1280.png"><img src="docs/design/waste/normal1280.png" width="72%" alt="Aktuelle Tablet-Ansicht mit gelbem Deckel und Terminliste"></a>
<a href="docs/design/waste/normal390.png"><img src="docs/design/waste/normal390.png" width="21%" alt="Aktueller Müllkalender auf 390 px"></a>

**Beibehalten.** Deckel, Körper und Symbol machen die echte Tonne erkennbar. Zuständigkeit und Hinweis gehören direkt dazu. Ein Haushaltskalender braucht keinen Personenfilter. Wischen, Pfeile und die Terminliste steuern dieselbe Auswahl. Im Test führte eine Wischbewegung von der gelben Tonne zum Altpapier. Die [Auswahl Restmüll](docs/design/waste/later.png) blieb beim Drehen erhalten. Auf dem Tablet lohnt sich die Übersicht rechts.

**Vereinfachen.** „Nächste Abholungen“ steht zweimal über der Karte. Auf 390 px verbraucht die zusätzliche Zeile mit Zusammenfassung und Navigation rund 100 px Höhe. Die erste anstehende Abholung startet bei „4 / 16“, weil drei vergangene Tage mitzählen. Die Farbe des Deckels wiederholt sich in Rahmen, Leuchten, Markierungen und Datumsfeld. „+ Tonne“ und „ICS importieren“ bekommen dauerhaft viel Platz, obwohl sie vor allem beim Einrichten helfen.

### Befunde und Abnahmekriterien

| Fall | Beobachtung im aktuellen Stand | Ziel für die Nachprüfung |
| --- | --- | --- |
| MU1 · Bedienung, hoch | Bei [zwei Tonnen auf 360 × 740](docs/design/waste/pair360.png) stand Altpapier schon draußen. Die offene Aktion für die gelbe Tonne begann bei y = 785 px und blieb auch nach vertikalem Wischen unerreichbar. Bei [844 × 390](docs/design/waste/normal844.png) lag schon die erste Aktion unter dem Bildschirm. | Zwei Tonnen im Hochformat mit eigenen, mindestens 44 px großen Aktionen. Flaches Querformat mit Tonne neben den Angaben. Bei [vielen Tonnen](docs/design/waste/many390.png) darf die Tagesliste vertikal scrollen, der Tageswechsel bleibt horizontal erreichbar. |
| MU2 · Datum und Status, hoch | [Altpapier heute und gelbe Tonne morgen](docs/design/waste/today.png) wurden gemeinsam als „Heute“ angekündigt. Ein [rein vergangener Termin](docs/design/waste/past390.png) trug ohne Bestätigung ein Häkchen und „Abgeholt“. | Pro Datum getrennt gruppieren. Vergangen, rausgestellt und tatsächlich abgeholt unterscheiden. Ohne kommenden Termin einen ehrlichen Leerzustand zeigen. |
| MU3 · Kalenderimport, hoch | Eine Testdatei mit einem Restmülltermin [ersetzte den zweiwöchigen Rhythmus](docs/design/waste/ics.png) und aktivierte die pausierte Tonne. Der zweite Import meldete erneut einen hinzugefügten Termin, obwohl keiner hinzukam. Die Zuordnung nimmt die erste Tonne derselben Art. | Vorab Zuordnung und Auswirkungen zeigen. Unklare Treffer klären, Pausen erhalten, Rhythmus nur nach ausdrücklicher Auswahl ersetzen. Beim erneuten Import nur echte Änderungen zählen und Singular korrekt bilden. |
| MU4 · Verschieben, hoch | „+1d“ verschob den [11. auf den 12. Juni](docs/design/waste/shift.png) sofort. „Rausgestellt“ blieb am alten Datum gespeichert. Bei bereits belegtem Folgetag wurden [zwei Abholungen derselben Tonne zu einer](docs/design/waste/merge.png). | Über „…“ einen Termin mit altem und neuem Datum verschieben. Konflikt vor dem Speichern zeigen, Status mitnehmen und Rückgängig anbieten. |
| MU5 · Übersicht und Reichweite | Ein Termin [in 26 Tagen](docs/design/waste/short390.png) fehlte in der [Liste](docs/design/waste/shortlist.png), ein Termin [in 46 Tagen](docs/design/waste/far390.png) auch auf der Karte. Liste und Karussell verwenden 21 bzw. 35 Tage. Beim Blättern bis zum [letzten Termin](docs/design/waste/last.png) lag die Auswahl rund 99 px unter dem sichtbaren Listenende. | Den nächsten bekannten Termin auch bei großen Abständen zeigen. Karte, Übersicht und Widgets aus denselben Abholtagen ableiten. Gewählte Zeile nachführen und jederzeit zur nächsten Abholung zurückkehren können. |
| MU6 · Dashboard, hoch | [S meldete „Rausgestellt“](docs/design/waste/dashpair390.png), obwohl die gelbe Tonne noch fehlte. M schnitt die zweite Zeile ab. [Ohne nahen Termin](docs/design/waste/dashfar.png) zeigten M und L nur den Kopf. [Pausierte Tonnen](docs/design/waste/dashpaused.png) wirkten wie ein leerer Haushalt. [Deaktivierte Zuständigkeiten](docs/design/waste/dashhidden.png) ließen Avatare sichtbar. Nach Besuch von „Meine Tonnen“ öffnete die Kachel wieder die Verwaltung. | Den ganzen nächsten Tag berücksichtigen. Gleiche Freigabe für „Rausstellen“ in Widget und Wapp, Zuständigkeiten respektieren. Unterschiedliche Leerzustände für fehlende, pausierte und terminlose Tonnen. Vom Widget zur gezeigten Abholung springen. |

Relevante Stellen im Code sind [Zusammenfassung und Tageskarten](src/waste/WasteModule.tsx), [Import und Verschiebungen](src/lib/waste.ts) und [Widget](src/dashboard/widgets/WasteWidget.tsx).

### Entscheidung zum Aufbau

| Variante | Vorteil | Abwägung |
| --- | --- | --- |
| A · Vier Tabs behalten | Direkter Zugang zu Liste, Monat und Verwaltung. Wenig Umgewöhnung. | Auf dem Smartphone konkurrieren weiterhin vier Ziele mit den Aktionen. Auf dem Tablet erscheint dieselbe Liste an zwei Stellen. |
| **B · Abholungen und Monat** | **Empfehlung.** Wischen für den nächsten Tag, synchronisierte Übersicht zum gezielten Springen, Monat für die längerfristige Planung. „Meine Tonnen“ bleibt als benannter Button erreichbar. | Zum Import und Anlegen kommt nach der Einrichtung ein Tipp hinzu. Auf kleinen Geräten öffnet „Alle Termine“ die Übersicht. |
| C · Nur Abholungen | Maximale Fläche für die Tonnen. | Der Monat wäre nur über eine weitere Aktion erreichbar. Das erschwert den Vergleich mehrerer Wochen. |

**Variante B als statische Layoutprobe.** Die folgenden Bilder verwenden die vorhandenen HomeWally-Komponenten und Beispieldaten. Sie zeigen den Vorschlag vor der Umsetzung. Die [Nachprüfung](#nachprüfung-müll) zeigt das Ergebnis.

<a href="docs/design/waste/demo1280.png"><img src="docs/design/waste/demo1280.png" width="72%" alt="Entwurf B mit großer Tonne und Terminübersicht"></a>
<a href="docs/design/waste/demo390.png"><img src="docs/design/waste/demo390.png" width="21%" alt="Entwurf B mit einer Tonne und Alle Termine"></a>

- **Ein Abholtag pro Karte.** „Morgen“ und das genaue Datum einmal zeigen. Eine Tonne darf groß sein. Bei zwei Tonnen zuerst die offene Aufgabe und „1 von 2 draußen“ zeigen. Während des Abhakens bleibt die Reihenfolge stabil. Bei mehr Tonnen die Zahl der noch offenen Aufgaben sichtbar halten.
- **Blättern.** Die Karte folgt dem Finger und rastet ruhig ein. Pfeile und Zähler unter der Karte zählen nur kommende Tage. Beim Vorblättern bleibt der tatsächlich nächste Tag in der Übersicht gekennzeichnet. Auf dem Smartphone führt „Zur nächsten Abholung“ zurück. Vergangenes bleibt über den Monat erreichbar.
- **Farbe.** Echte Farben auf Deckel und Körper, dezente Schatten für Tiefe. Stilakzent für Aktion und Auswahl, Personenfarbe am Avatar, Häkchen und Text für den Status.
- **Verwaltung.** „Meine Tonnen“ öffnet die [Tonnenübersicht](docs/design/waste/bins390.png) als Dialog. Anlegen, Pausieren und Kalenderimport gehören dorthin. Der [Designer](docs/design/waste/editor390.png) öffnet sich in derselben Ebene mit Rückweg zur Übersicht. Beim ersten Start bleiben Schnellstart und Import direkt erreichbar. Die [Monatsansicht](docs/design/waste/month390.png) bleibt ein eigener Tab.

### Zwei Tonnen am selben Tag und Widgets

Links der Ausgangszustand auf 360 px, daneben der Vorschlag mit denselben Tonnen. Rechts der Widgetvergleich mit denselben Daten.

<a href="docs/design/waste/pair360.png"><img src="docs/design/waste/pair360.png" width="23%" alt="Ist-Zustand mit unerreichbarer gelber Tonne"></a>
<a href="docs/design/waste/demo360.png"><img src="docs/design/waste/demo360.png" width="23%" alt="Entwurf mit beiden Tonnen und beiden Aktionen"></a>
<a href="docs/design/waste/dashpair390.png"><img src="docs/design/waste/dashpair390.png" width="23%" alt="Bestehende Müllwidgets"></a>
<a href="docs/design/waste/demowidgets.png"><img src="docs/design/waste/demowidgets.png" width="23%" alt="Widgetentwürfe mit gemeinsamem Tagesstatus"></a>

**S** zeigt beide Miniaturtonnen, Zeitpunkt und gemeinsamen Fortschritt. **M** bietet zwei vollständige Aktionen. **L** ergänzt die folgenden Termine. Wenn die Anzahl die sichtbaren Plätze übersteigt, führt eine kurze Angabe wie „2 weitere“ zum vollständigen Tag. Die vorhandene direkte Rückmeldung zwischen Widget und Wapp bleibt erhalten.

### Bewertung Müll vor der Umsetzung

| Kriterium | Punkte | Begründung |
| --- | --- | --- |
| Orientierung | 3/5 | Die Tonne ist eindeutig. Der Start bei 4 von 16 und das vermischte Datum irritieren. |
| Fokus | 3/5 | Die Einzelkarte funktioniert gut. Bei mehreren Tonnen kann genau die offene Aufgabe verschwinden. |
| Einfachheit | 3/5 | Liste und Verwaltung beanspruchen dauerhaft Platz. |
| Eigenständigkeit | 5/5 | Zweifarbige Tonnen, Deckel und Wischen passen zum Alltag. |
| Konsistenz | 2/5 | Wapp und Widgets weichen bei Terminen, Personen und Status voneinander ab. |
| Raumnutzung | 2/5 | Gute Tablet-Aufteilung, erhebliche Höhenprobleme auf kleinen Bildschirmen. |
| Interaktion | 2/5 | Blättern funktioniert gut. Verschieben und Import können bestehende Daten unerwartet verändern. |
| Ästhetik | 4/5 | Anschauliche Objekte. Mehrere farbige Hervorhebungen lenken von der Tonne ab. |

**Prüfumfang.** Lokaler Edge-Build mit fiktiven Daten am 10. Juni 2026. 256 Geometrieprüfungen der Hauptansicht über acht Formate, acht Stile, zwei Modi und zwei Belegungen (Deutsch mit vier Tonnen, Englisch mit acht Tonnen und langen Texten). Keine horizontale Überbreite der Seite. Die Höhenprobleme blieben unabhängig davon bestehen. Zusätzlich Touch-Simulation, Drehen, Umschalten, leere und pausierte Haushalte, Einzeltermine, lokaler ICS-Test und Stichproben der Widgets S, M und L. Offen bleiben echte Android-Hardware, kommunale Originaldateien, Live-Synchronisierung, Sprachbedienung sowie Kalender- und Erinnerungsabgleich. Die statischen Entwürfe sind keine Funktionsprüfung.

### Nachprüfung Müll

**Variante B ist umgesetzt.** „Abholungen“ und „Monat“ sind die beiden Tabs. Eine einzelne Tonne steht auf [Tablet](docs/design/waste/single-tablet.png) und [Smartphone](docs/design/waste/single-phone.png) im Mittelpunkt. Auf dem Tablet folgt die Übersicht rechts der Auswahl. Auf dem Smartphone öffnet „Alle Termine“ dieselbe Übersicht. Bei mehr als zwei Tonnen scrollt die Liste innerhalb des Tages. Der Kalender zeigt vergangene Termine ohne erfundene Bestätigung.

<a href="docs/design/waste/tablet.png"><img src="docs/design/waste/tablet.png" width="72%" alt="Zwei Tonnen und gemeinsame Terminauswahl im Tablet-Build"></a>
<a href="docs/design/waste/phone.png"><img src="docs/design/waste/phone.png" width="21%" alt="Beide Aktionen auf 360 × 740 px erreichbar"></a>

| Fall | Nachprüfung |
| --- | --- |
| MU1 · Bedienung | Beide Tonnen und Aktionen passen auch ins [flache Querformat](docs/design/waste/landscape.png). Bei acht Tonnen war auch die letzte Aktion nach vertikalem Wischen erreichbar. Simuliertes horizontales Wischen wechselte [zum Altpapier](docs/design/waste/swiped.png). [Meine Tonnen](docs/design/waste/manage.png), Editor und Löschbestätigung belegen jeweils nur eine Dialogebene. |
| MU2 · Datum und Status | Jeder Tag hat eine eigene Karte. Die erste Abholung startet bei 1. Tests trennen heute, morgen, vergangene und pausierte Einträge. |
| MU3 · ICS | Die [Vorschau](docs/design/waste/preview.png) wartete vor dem Ersetzen des Rhythmus auf Bestätigung. Nach dem Import blieb Restmüll pausiert. Derselbe Import ergab anschließend keine neuen Termine. Unbekannte oder mehrdeutige Zuordnungen erfordern eine Auswahl. |
| MU4 · Verschieben | Im Browser wanderte die Markierung vom 11. auf den 12. Juni und per Rückgängig wieder zurück. Bei [belegtem Ziel](docs/design/waste/conflict.png) blieb Speichern gesperrt. Tests prüfen auch weiter entfernte Ziele, Kalender, Vorabend-Erinnerung, Sicherung und veraltete Rücknahmen. |
| MU5 · Übersicht | Tag aus der Liste ausgewählt, Smartphone auf Tablet gedreht, letzten Termin und Rückkehr zur nächsten Abholung geprüft. Der gemeinsame Ausblick zeigt 35 Tage, dazu die nächste bekannte Abholung weiter entfernter Tonnen und spätere Verschiebungen. |
| MU6 · Dashboard | [S, M und L](docs/design/waste/widgets.png) unterscheiden „1 von 2 draußen“ von [vollständig rausgestellt](docs/design/waste/complete.png). Abhaken aus M aktualisierte den Tagesstatus. Im Bearbeitungsmodus waren die Widget-Aktionen gesperrt. Der Widget-Einstieg führte nach vorherigem Monatsbesuch zurück zur nächsten Abholung. Ohne Zuständigkeiten waren keine Avatare sichtbar. |

**Prüfumfang.** Je 256 Geometrieprüfungen der Tageskarte und der drei Widgets zusammen mit zwei gleichzeitig fälligen Tonnen. Acht Formate, acht Stile, zwei Modi und beide Sprachen im lokalen Edge-Build. Keine abgeschnittenen Aktionen in dieser Matrix. Der dauerhafte Browser-Test prüft zusätzlich die zweite Aktion, eine Terminkollision und den Wechsel in den Designer. Für die Geräteabnahme bleiben Android-Hardware, eine reale kommunale Datei, Live-Synchronisierung und gesprochene Befehle offen.

## 05 Timer

**Ausgangslage · 22. Dezember 2026 · `16d5858`.** In der Küche muss man im Vorbeigehen sehen, was als Nächstes klingelt. Am Handy will man diesen Timer sofort pausieren oder verlängern. Ohne laufenden Timer führt die Zeitwahl. Der Verlauf bleibt eine Nebenaktion im Kopf, die gemeinsame Wapp ohne Personenfilter.

### Erster Blick

Wally hell, identische Testdaten: Nudeln laufen noch 07:12, Tee pausiert bei 01:25. **15:00 ist die Vorgabe für einen neuen Timer**, nicht die Restzeit. Auf dem Tablet lässt sich das durch den Vergleich erkennen. Auf dem Smartphone sieht man zunächst nur die Vorgabe.

<a href="docs/design/timer/before1280.png"><img src="docs/design/timer/before1280.png" width="72%" alt="Tablet: große Zeitwahl links, zwei laufende oder pausierte Timer und Vorlagen rechts"></a>
<a href="docs/design/timer/before390.png"><img src="docs/design/timer/before390.png" width="21%" alt="Smartphone: Die erste Restzeit liegt unter der Navigation"></a>

**Beibehalten.** Der Drehregler reagierte beim Ziehen über rechts, unten und links mit 15, 30 und 45 Minuten. Bild auf erhöhte die Vorgabe von 15 auf 20 Minuten. Zahlenfeld und Schritttasten ergänzen die Geste. Pause, Verlängern, Weiter und vorzeitiger Abschluss funktionierten bei einem kurzen Timer. Küche, Fokus und Alltag bieten je sechs passende Vorlagen.

### Befunde und Abnahmekriterien

| Fall | Beobachtung | Vorschlag zur Nachprüfung |
| --- | --- | --- |
| TM1 · Alarm, hoch | Zwei Stellen markieren abgelaufene Timer als fertig. Im simulierten Ablauf schrieb die [Wapp](src/timer/TimerModule.tsx) nach ihrem 500-ms-Takt den Verlauf, ohne die Benachrichtigung auszulösen. Der [globale Timer](src/timer/store.ts) fand danach keinen neuen Abschluss. In umgekehrter Reihenfolge kam der Vibrationsaufruf. | Nur eine Stelle soll abschließen und benachrichtigen. Die Ansicht aktualisiert nur die Anzeige. Bei geöffneter Wapp, auf dem Dashboard und nach Rückkehr genau ein Protokolleintrag je Timer und die erlaubte Rückmeldung. Ton, Ansage und Ruhezeit am Gerät prüfen. |
| TM2 · Bestehender Timer geht verloren, hoch | Erst Tee, dann achtmal Nudeln gestartet. Nach dem neunten Start blieben acht Nudeltimer. Tee verschwand ohne Warnung oder Abschluss, weil [addTimer](src/timer/store.ts) die Liste abschneidet. | Bei acht belegten Plätzen den nächsten Start verständlich ablehnen, keinen Timer verdrängen. Auch Vorlagen, Wiederholen und Sprachsteuerung dürfen dann keinen Erfolg melden. |
| TM3 · Sichtbarkeit | Das [Namensfeld](src/timer/timer.css) übernimmt in einer Spalte eine Höhe von 200 px. Auf [360 × 740 nach dem Start](docs/design/timer/started.png) endet der Knopf bei y = 695, der sichtbare Inhalt bei 671. Bei 390 × 844 beginnt die erste Pause-Taste bei y = 885, auch beim Einstieg übers Widget. | Name einzeilig, Schritttasten in einer Reihe. Die beiden Testtimer mit Restzeit und Bedienung sowie den Start vollständig zeigen. Bei vielen Timern den angewählten Timer in Sicht bringen. |
| TM4 · Start und Grenzen | „Direkt starten“ war aus. Trotzdem lief „Tee ziehen“ sofort los. [Die Wapp](src/timer/TimerModule.tsx) erzwingt auch beim Wiederholen den Start. Der Regler reicht per Zeiger bis 60, das Zahlenfeld bis 180. Bei laufenden 180 Minuten ergab „+5m“ 3:05:00, gespeichert waren weiterhin 180 Minuten Gesamtdauer. | Vorlagen und Wiederholen sollen die Einstellung beachten. „Timer starten“ und ausdrückliche Sprachbefehle bleiben direkt. Die 60-Minuten-Skala erklären, über eine Stunde eindeutig anzeigen. Am 180-Minuten-Limit für laufende und pausierte Timer dieselbe Grenze anwenden. |
| TM5 · Aktionen und Verlauf | Pause ist 42 px hoch. Im [Verlauf](docs/design/timer/history.png) messen Wiederholen und Löschen 34 × 34 px. Einzeln löschen wirkt sofort. „Verlauf leeren“ öffnet einen zweiten Dialog. Von 32 Testeinträgen sind nur 30 sichtbar, die Sammelaktion betrifft alle. | Mindestens 44 × 44 px. Abschließen und Abbrechen eindeutig benennen. Einzelnes Löschen rückgängig machen, alle gespeicherten Zeilen mit Datum zugänglich machen, Leeren in derselben Dialogebene bestätigen. |
| TM6 · Widget, hoch | Bei pausiertem Tee und laufenden Nudeln führt die kürzere Pause. Kommt die fertige Pizza dazu, steht „Fertig!“ bei Tee und 01:25. Pizza fehlt in allen drei Größen. [Die Sortierung](src/dashboard/widgets/TimerWidget.tsx) trennt Status und zugehörigen Namen. | Name und Zustand zusammenhalten. Ohne offenen Abschluss führt der nächste tatsächlich laufende Timer. Nach dem Antippen muss der angezeigte Timer in der Wapp sichtbar sein. |

### Entwurf der Wapp

**A · Nur das Feld verkleinern** spart Platz, lässt die neue Zeit aber vor der laufenden stehen. **B · Empfehlung:** Auf dem Smartphone zuerst die Timer, danach der Regler. Ohne Timer entfällt die Liste. Auf dem Tablet bleibt der Regler links, rechts bekommt jeder Timer eine Zeile. Pause oder Weiter und „+5 Min.“ bleiben direkt erreichbar. „…“ bündelt Abschließen und Abbrechen. Das kostet dort einen Tipp, trennt aber die beiden Aktionen von den häufigen Zeitkorrekturen.

<a href="docs/design/timer/demo1280.png"><img src="docs/design/timer/demo1280.png" width="72%" alt="Entwurf: links der Regler, rechts zwei kompakte Timerzeilen und die Küchenvorlagen"></a>
<a href="docs/design/timer/demo390.png"><img src="docs/design/timer/demo390.png" width="21%" alt="Entwurf: beide Timer mit Aktionen über dem Regler und dem Startknopf"></a>

**Messung der statischen Layoutprobe.** Bei 390 px beginnt „Pause“ bei y = 118 statt 885. Auf [360 × 740](docs/design/timer/demo360.png) endet der Start bei y = 601 statt 695. Im [flachen Querformat](docs/design/timer/demo844.png) stehen Zeitwahl und Timer nebeneinander. Bei 1024 × 768 sinkt der zusätzliche Scrollweg mit den beiden Timern von 254 auf 0 px. Ab drei Timern mobil prüfen, ob eine Zusammenfassung mit „Alle Timer“ die Zeitwahl besser erreichbar hält als eine durchgehende Liste.

### Entwurf der Widgets

| Heute · S, M und L | Vorschlag · dieselben drei Timer |
| --- | --- |
| <img src="docs/design/timer/widgets390.png" width="300" alt="Fertigmeldung steht beim pausierten Tee, Pizza fehlt"> | <img src="docs/design/timer/widgetdemo.png" width="300" alt="Pizza ist fertig, die Nudeln laufen, der Tee pausiert"> |

**S** nennt die fertige Pizza und zählt weitere Timer. **M** hält die fertige Pizza im Kopf und zeigt im Ring die laufenden Nudeln samt Endzeit. **L** ergänzt den pausierten Tee mit Restzeit. Ein Tipp soll die Wapp öffnen, ohne den Alarm zu quittieren. Nach der Rückkehr bleibt die Dashboard-Seite erhalten.

### Vorläufige Bewertung vor der Entscheidung

| Kriterium | / 5 | Begründung |
| --- | ---: | --- |
| Orientierung | 3 | Mobil dominiert eine noch nicht gestartete Zeit. |
| Fokus | 2 | Die laufende Zeit und ihre Aktionen liegen zu weit unten. |
| Einfachheit | 4 | Regler, Schritttasten und Vorlagen sind direkt verständlich. |
| Eigenständigkeit | 5 | Drehregler und Ringe verbinden Zeitwahl und Countdown. |
| Konsistenz | 2 | Startoption, Zeitgrenze und Widget-Status widersprechen der Bedienung. |
| Raumnutzung | 2 | Viel Leerfläche im Namensfeld, Umbrüche bei den Aktionen. |
| Interaktion | 2 | Gute Gestenalternativen, aber kleine Ziele und unbemerkter Timerverlust. |
| Ästhetik | 4 | Ruhige Grundform, ungleich verteilte Inhalte in den Karten. |

**Prüfumfang.** Lokaler Produktionsbuild, isolierte Browserprofile und kontrollierte Testzeit. 256 Geometrieprüfungen der Ist-Ansicht: acht Formate von 360 × 740 bis 1440 × 900, acht Stile, hell und dunkel, Deutsch mit zwei und Englisch mit acht langen Timern. Keine horizontale Überbreite der Seite oder Timer-Scrollfläche. Auf allen drei Smartphone-Breiten lag die erste Pause-Taste in jeder Kombination außerhalb des ersten Blicks. Widgetvergleich und Layoutproben in Wally hell. Die Entwürfe sind keine Funktionsprüfung. Android-Hardware, Hintergrundbetrieb bei gesperrtem Bildschirm, hörbarer Alarm, Sprachbedienung und Live-Synchronisierung sind nicht abgenommen.

### Nachprüfung Timer

**Variante B ist umgesetzt.** Auf dem Tablet stehen die Timer neben der Zeitwahl, mobil davor. Zwei Timer sind direkt sichtbar, weitere lassen sich aufklappen. Fertige Timer bleiben bis zum Schließen sichtbar.

<a href="docs/design/timer/tablet.png"><img src="docs/design/timer/tablet.png" width="72%" alt="Umgesetzte Zeitwahl mit zwei Timerzeilen und sechs Vorlagen"></a>
<a href="docs/design/timer/phone.png"><img src="docs/design/timer/phone.png" width="21%" alt="Nudeln und Tee über der Zeitwahl auf 390 Pixeln"></a>

- **TM1 und TM2.** Nur die zentrale Ablaufprüfung schließt Timer automatisch ab. Simulierter Ablauf in der geöffneten Wapp: ein Protokolleintrag und ein Vibrationsaufruf. Der neunte Start ließ alle acht Einträge unverändert und meldete den Platzmangel. Die Sprachsteuerung meldet in diesem Fall keinen Erfolg.
- **TM3.** 256 Geometrieprüfungen mit je zwei Timern über acht Formate, acht Stile, beide Modi und zwei Belegungen (Deutsch, [Englisch mit langen Namen und Stundenanzeige](docs/design/timer/phone360.png)). Start und Countdown-Aktionen blieben sichtbar, die geprüften Ziele mindestens 44 × 44 px groß.
- **TM4 und TM5.** Bei ausgeschaltetem Direktstart warteten Vorlage und Wiederholung auf „Starten“. Der ausdrückliche Start lief sofort. Verlängerung endet auch laufend bei 180 Minuten. Einzelnes Löschen und Rückgängig, Abbruch des Leerens mit nur einem offenen Dialog und Wiederholen im Browser geprüft. Der Verlauf zeigt alle gespeicherten Einträge mit Datum.
- **TM6.** [S, M und L](docs/design/timer/widgets.png) benennen die fertige Pizza. M und L zeigen die laufenden Nudeln im Ring, L zusätzlich den pausierten Tee. Der Einstieg über M zeigte Pizza und Nudeln ohne Quittieren.

**Gerät offen.** Hörbarer Alarm, Sprache und Ruhezeit, Android im Hintergrund und bei gesperrtem Bildschirm sowie Live-Synchronisierung bleiben separat zu prüfen.

## 06 Einkauf

**Ist-Zustand · `2a953a8` · 22. Dezember 2026.** Beim Planen will der Haushalt sehen, was schon auf der Liste steht. Im Laden zählt, wie viel von welchem Artikel noch fehlt. Der erste Blick funktioniert: am Tablet stehen Produkt und gewählte Menge direkt nebeneinander, mobil führt die gruppierte Liste. Die Acht zählt verschiedene Artikel, nicht Stücke.

<a href="docs/design/shopping/normal1280.png"><img src="docs/design/shopping/normal1280.png" width="72%" alt="Wally hell, 1280 × 800: links acht Artikel, rechts Vorrat mit markierten Produkten"></a>
<a href="docs/design/shopping/normal390.png"><img src="docs/design/shopping/normal390.png" width="21%" alt="390 × 844: dieselben acht Artikel in vier Abteilungen"></a>

**Beibehalten.** Kein Personenfilter, kein globales Plus, keine neue Funktionszeile. Die Abteilungsfarben verbinden Liste und [Vorrat](docs/design/shopping/pantry.png). Dort erhöht ein Tipp die Menge, Minus korrigiert sie. In der Liste bedeutet ein Tipp dagegen „alles davon gekauft“. Der Hinweis erklärt diesen Wechsel. Bei 390 px passen alle acht Artikel, bei 1280 px reicht die letzte Kachel bis über den unteren Rand der linken Scrollfläche. Das [Vollbild](docs/design/shopping/fullscreen.png) zeigt auch den langen Namen vollständig und führt mit Escape zurück. Kein Anlass, die [geschützte Arbeitsfläche](DESIGN_SYSTEM.md#ausnahme-einkauf) umzubauen.

### Funktionsrisiken und Gegenmaßnahmen

| Fall | Befund | Empfehlung und Kriterium für die Nachprüfung |
| --- | --- | --- |
| **E1 · Löschumfang, hoch** | Neun gespeicherte Positionen, darunter Handseife aus der WG. Nach Deaktivieren der WG zeigt die [Wapp](src/shopping/ShoppingModule.tsx) acht. Der Dialog bestätigt acht, [Leeren](src/lib/shoppingActions.ts) entfernt **alle neun**. Rückgängig stellte alle neun wieder her. | Nur die beim Öffnen sichtbaren und beim Bestätigen noch unveränderten Positionen entfernen. Unbekannte, geänderte und neue Einträge erhalten. Keine Namen gesperrter Inhalte verraten. WG wieder aktivieren: Die Seife muss auch ohne Rückgängig noch da sein. Rücknahme darf neue Mengen nicht überschreiben. |
| **E2 · Lesezugriff, hoch** | **Codebefund, kein Live-Test:** [Sitzung](src/lib/hooks.ts) merkt sich „Vorrat“. Bei Rollenwechsel entfällt der Vorrat samt Umschalter. Bis 760 px blendet [CSS](src/shopping/shopping.css) bei `shop-show-pantry` auch die Liste aus. Damit droht eine leere Ansicht ohne Rückweg. | Ohne Schreibrecht ausschließlich „Liste“ als gültige Ansicht zulassen. Wechsel im offenen Vorrat und nach Wiedereinstieg prüfen, auch beim Drehen. Kein schreibendes Widget, Lesestatus auch in S verständlich. |
| **E3 · Widget-Einstieg und Reihenfolge** | Bei 390 px: Vorrat → Übersicht → Kopf von M öffnet wieder Vorrat. Nach Abhaken und Rückgängig stehen Äpfel im [Widget](src/dashboard/widgets/ShoppingWidget.tsx) hinter Tomaten und Bananen. Die Wapp sortiert innerhalb der Abteilung nach `addedAt`, das Widget nicht. | Nur den gezielten Widget-Aufruf zur Liste führen. Normaler Wapp-Wechsel merkt sich weiterhin den Bereich. Gleiche Sortierung in beiden Ansichten, nach Rückgängig wieder Äpfel zuerst. Zurück zur selben Dashboard-Seite. |
| **E4 · Abhaken im Widget** | M, T und L haben bei 1280 px nur 34 px hohe Ziele. „Äpfel abhaken“ verschweigt die Menge 6. Der schmale Ausschnitt kürzt „Haferdrink ungesüßt“. Tippen entfernt die ganze Position. | Vollständige Namen und Mengen, mindestens 44 × 44 px, zugänglicher Name wie in der Wapp. Unklare oder abgeschnittene Zeilen nicht zum Abhaken anbieten. Doppeltipp, Rückgängig, Tastatur und gesperrte Inhalte im Dashboard-Editor prüfen. |
| **E5 · Treffsicherheit und Gesten** | Bei 390 px messen Leeren und Vollbild je 38 × 36 px, der Umschalter ist 40 px hoch. Bei 360 px misst Minus je nach Dichte 30, 24 oder 21 px im Quadrat. Daneben erhöht ein Tipp die Menge. Mehrere Abteilungen lassen sich über [langes Drücken](src/lib/hooks.ts) kombinieren. | Separater Barrierefreiheitsentscheid, kein Redesign. Nur kollisionsfreie Trefferflächen vergrößern. Kein unsichtbares Überdecken der Plus-Fläche. Wo das nicht passt, eine alternative Mengenbedienung gesondert abstimmen. Mehrfachwahl auch ohne Halten zugänglich machen. Umschalter, Dichte, sichtbare Artikel und Scrollpositionen als Vergleich festhalten. |

**Übergreifend.** E1 betrifft die Grenze zwischen Wapps: [Kataloge](src/modules/shoppingProviders.ts) hängen von der Aktivierung ab, die Einkaufsliste bleibt gespeichert. Auch Sprachaktion, Sicherungsimport und Familien-Sync auf denselben Löschumfang prüfen. Keine pauschale Auflösung ausgeblendeter Produktnamen. Die [Galerievorschau](src/dashboard/previewData.ts) verwendet `cheese`, der [Katalog](src/lib/shopping.ts) kennt etwa `gouda`, aber keine ID `cheese`. Für die Vorschau eine echte ID verwenden und alle fünf Positionen nachweisen.

### Entwurf für den Sonderfall beim Leeren

| Ist · neun gespeichert, acht sichtbar | Vorschlag · nur die acht sichtbaren entfernen |
| --- | --- |
| <img src="docs/design/shopping/clear.png" width="300" alt="Alle acht Artikel werden entfernt, obwohl die Aktion neun betrifft"> | <img src="docs/design/shopping/demoClear.png" width="300" alt="Acht sichtbare Artikel entfernen, ein nicht verfügbarer Artikel bleibt erhalten"> |

Der Zusatz erscheint nur im Konfliktfall. Abbrechen ändert nichts. Nach der Bestätigung bleibt Rückgängig erreichbar. Alternative: Leeren bei unvollständigem Katalog ganz sperren. Das schützt die Daten, blockiert aber auch den Einkauf der sichtbaren Artikel.

### Entwürfe für die vier Widgets

**A · Dichte Darstellung behalten.** Die vorhandenen Artikel bleiben innerhalb der Kachel scrollbar, mit größeren Zielen und lesbaren Mengen. Vorteil: Jeder Artikel bleibt direkt abhakbar. Nachteil: Auf dem Smartphone konkurrieren zwei vertikale Scrollbereiche und die letzte Zeile kann angeschnitten bleiben.

**B · Vollständige Auswahl, empfohlen.** S zählt und zeigt Produktbilder. M zeigt hier vier von acht, T mobil fünf mit Hinweis auf drei weitere, am Tablet alle acht. L ergänzt bei ausreichender Höhe die Abteilungsnamen. Lange Namen dürfen umbrechen. Die tatsächliche Höhe entscheidet, nicht eine feste Zeilenzahl. Der Kopf und „weitere“ öffnen die Liste, nur eine vollständige Artikelzeile hakt ab. Der Preis ist ein zusätzlicher Tipp für Artikel außerhalb des Ausschnitts.

**Tablet · Ist und statischer Entwurf B** · Gleiche acht Artikel in S, M, T und L.

<a href="docs/design/shopping/widgets1280.png"><img src="docs/design/shopping/widgets1280.png" width="49%" alt="Ist: M und L zeigen dieselben kompakten Artikel, T kürzt den Haferdrink"></a>
<a href="docs/design/shopping/demo1280.png"><img src="docs/design/shopping/demo1280.png" width="49%" alt="Entwurf: M zeigt vier, T alle acht, L gruppiert sie nach Abteilungen"></a>

**Smartphone · Ist und statischer Entwurf B** · Erster Ausschnitt der scrollbaren Dashboard-Seite.

<a href="docs/design/shopping/widgets390.png"><img src="docs/design/shopping/widgets390.png" width="30%" alt="Ist: schmale Artikelzeilen, Haferdrink unten angeschnitten"></a>
<a href="docs/design/shopping/demo390.png"><img src="docs/design/shopping/demo390.png" width="30%" alt="Entwurf: zwei Spalten in M, fünf volle Zeilen und drei weitere in T"></a>

### Vorläufige Bewertung Einkauf

| Kriterium | / 5 | Begründung |
| --- | ---: | --- |
| Orientierung | 4 | Liste und Menge klar, Widget führt teils zum falschen Bereich. |
| Fokus | 5 | Im Laden steht das Abhaken im Mittelpunkt, beim Planen der direkte Vergleich. |
| Einfachheit | 4 | Ein Tipp genügt. Die Mehrfachwahl der Abteilungen ist schwer zu entdecken. |
| Eigenständigkeit | 5 | Produktbilder und Abteilungsfarben verbinden beide Arbeitsschritte. |
| Konsistenz | 2 | Löschumfang, Reihenfolge und Widget-Einstieg weichen von der Anzeige ab. |
| Raumnutzung | 4 | Gute Aufteilung, große Kachel nutzt den zusätzlichen Platz kaum. |
| Interaktion | 3 | Direkte Mengenwahl und Rückgängig helfen, kleine Ziele begünstigen Fehlgriffe. |
| Ästhetik | 4 | Ruhige Gruppen in der Liste, unregelmäßige Zeilen und gekürzte Namen im Widget. |

**Prüfumfang.** Lokaler Chrome-Produktionsbuild mit isolierten fiktiven Daten, externen Seitenaufrufen gesperrt und reduzierter Bewegung. Je 256 Geometrieproben für Wapp und Dashboard: acht Formate von 360 × 740 bis 1440 × 900 einschließlich 844 × 390 und 768 × 1024, acht Stilattribute, beide Modi, DE mit acht und EN mit 32 Positionen. Keine horizontale Überbreite des Dokuments. Vollbildtaste in allen Wapp-Proben unter Sollgröße, in jeder Dashboard-Probe mindestens ein gekürzter Artikelname und ein zu kleines Artikelziel. Kein vollständiger Kontrast- oder Bediennachweis.

**Bedienprobe.** Einstieg über Wapps und Widget, leere Liste, Milch trotz Obstfilter gesucht, Menge 2 → 3 → 2, Suche beim Drehen erhalten. Eigenen Artikel abgebrochen und anschließend angelegt. Symbolauswahl geöffnet und geschlossen. Vollbild, Abbruch des Leerens, Einzel- und Sammelrücknahme sowie Doppelklick im Widget mit anschließender Rücknahme geprüft. Die Entwürfe sind nur statische Browserbilder. Offen: Entscheidung E1–E5 und A/B, tatsächlicher Rollenwechsel, Live-Sync, Sprachbedienung, Barcode, Offline-Neustart, vollständige Tastatur- und Geräteabnahme. Keine Änderung der App.

### Nachprüfung Einkauf

**Entscheidung: E1–E5 und Variante B.** Die Aufteilung und der mobile Umschalter bleiben erhalten. Dieselben acht Artikel in Wally hell:

<a href="docs/design/shopping/tablet.png"><img src="docs/design/shopping/tablet.png" width="72%" alt="Liste und Vorrat nach der Korrektur"></a>
<a href="docs/design/shopping/phone.png"><img src="docs/design/shopping/phone.png" width="21%" alt="Acht sichtbare Artikel auf dem Smartphone"></a>

- **E1.** [Acht sichtbare Artikel entfernt](docs/design/shopping/confirmed.png). Die WG-Handseife blieb gespeichert, Rückgängig stellte die anderen acht wieder her. Ein Mengenwechsel durch den lokalen Familienadapter machte die veraltete Bestätigung unwirksam. Der Sprachbefehl erhält nicht verfügbare Einträge ebenfalls. Die Rücknahme überschreibt keine neu eingetragene Menge.
- **E2.** Im Vorrat bei 390 px vom Editor zum Leser gewechselt. Liste sichtbar, Vorrat und Umschalter nicht vorhanden. Auch nach dem Wiedereinstieg aus den [schreibgeschützten Widgets](docs/design/shopping/reader.png) blieb die Liste sichtbar.
- **E3 und E4.** Das Widget öffnet die Liste. Nach Doppelklick und Rückgängig waren Äpfel wieder vor Tomaten und Bananen. [Tablet](docs/design/shopping/widgets.png): vier vollständige Artikel in M, acht in T und L, in L nach Abteilungen gruppiert. [Smartphone](docs/design/shopping/widgetsPhone.png): T zeigt fünf Artikel und nennt drei weitere. Die Galerie verwendet Gouda.
- **E5.** Leeren, Vollbild und Zoom haben größere Bedienflächen. Am Ende der [Abteilungsleiste](docs/design/shopping/pantryAfter.png) ermöglichen „Mehrfachauswahl“ und [„Mengen ändern“](docs/design/shopping/quantities.png) die Bedienung ohne langes Drücken oder Treffen des kleinen Minus. Zwei Abteilungen ausgewählt, sechs Äpfel auf fünf reduziert. Der Dialog korrigiert bis eins; Entfernen bleibt eine bewusste Aktion außerhalb des Dialogs. Die originalen Minus-Tasten bleiben wegen der angrenzenden Hinzufügen-Fläche kleiner als 44 px. Keine unsichtbare Überlagerung der Kachel.

**Umfang.** Je 256 Geometrieproben wie oben mit der fertigen Wapp und den Widgets. Keine horizontale Überbreite des Dokuments, keine angeschnittenen sichtbaren Widget-Artikel. Leeren, Vollbild und sichtbare Widget-Artikel mindestens 44 × 44 px. Dauerhafter Browserlauf mit unbekannter Artikel-ID, Rückgängig, Mengenansage im zugänglichen Namen und Widget-Einstieg. Der Rollenwechsel lief separat im lokalen Entwicklungsbuild ohne externes Backend. Android, echte Synchronisierung, gesprochene Befehle, Barcode und Offline-Neustart bleiben offen.

## 07 Kalender

**Ziel.** Dienstag, 22. Dezember 2026, 10:15 Uhr. Wer muss um elf wohin? Am Tablet die Woche im Blick behalten, unterwegs beide parallelen Termine lesen und einen weiteren für heute anlegen. Wally hell, vier fiktive Personen, zwölf lokale Einträge einschließlich einer wöchentlichen Serie. Lokaler Produktionsbuild, keine externen Kalender.

<a href="docs/design/calendar/normal1280.png"><img src="docs/design/calendar/normal1280.png" width="72%" alt="Tablet: Wochenraster mit zwei parallelen Terminen am Dienstag"></a>
<a href="docs/design/calendar/normal390.png"><img src="docs/design/calendar/normal390.png" width="21%" alt="Smartphone: Die Paralleltermine sind nur als Farbstreifen erkennbar"></a>

**Erster Blick.** Heute und die aktuelle Uhrzeit finde ich sofort. Wer um elf zum Zahnarzt muss, kann ich selbst auf dem Tablet nicht ablesen. Auf dem Smartphone bleiben zwei schmale Farbflächen. Erst die [Agenda](docs/design/calendar/agenda.png) zeigt Zahnarzt und Elterngespräch getrennt mit Namen der Termine; rechts sind Avatare beschnitten. Der Reiter liegt zunächst außerhalb des sichtbaren Ausschnitts.

**Beibehalten.** Wochenraster am Tablet, Zeitlinie, Personenfarben, Heute und Schnellanlage. Der Filter „Mia“ zeigte den Zahnarzt, nicht das Elterngespräch; gemeinsame Termine behielten die anderen Beteiligten. [Einstellungen](docs/design/calendar/settings.png) trennen Quellen, Ansicht und Ferien. Beide Widgetköpfe öffneten den Kalender.

**Bewertung des Ist-Zustands** · Orientierung **4** – heute klar markiert. Fokus **3** – Plus sichtbar, Zieldatum unklar. Einfachheit **3** – lesbare Liste erst nach Ansichtswechsel. Eigenständigkeit **4** – Zeitlinie und Personenstreifen helfen. Konsistenz **2** – Heute aktiv, Anlage teils im Vormonat. Raumnutzung **2** – schmale Spalten verlieren Inhalte. Interaktion **2** – winzige Ziele, unklarer Löschumfang. Ästhetik **3** – ruhig am Tablet, viele Textfragmente mobil.

### Funktionsrisiken und Empfehlungen

1. **K1 · Serien schützen – höchste Priorität.** [Zwei offene Dialoge](docs/design/calendar/delete.png), Frage nach einem einzelnen „lokalen Termin“. Nach Bestätigung fehlte der komplette Datensatz „Schwimmtraining“ einschließlich aller Folgetermine bis 26. Januar. Auch Bearbeiten öffnet den Seriendatensatz. Detail und Editor müssen den Umfang vorab benennen: nur dieses Vorkommen oder ganze Serie. Für Einzeländerungen vorhandene Ausnahmen und Überschreibungen mit ursprünglichem Vorkommensdatum nutzen. Serienlöschung in einem eigenen Schritt desselben Dialogs ausdrücklich bestätigen. Bei zwischenzeitlicher Änderung neu prüfen. Verschobene Vorkommen und Abbruch nachtesten.
2. **K2 · Datum vor der Anlage eindeutig machen.** Am 22.12. öffnete „+“ in der Woche den 21.12., im [Monat](docs/design/calendar/month.png) den 30.11., im [Jahr](docs/design/calendar/year.png) den 01.01.; [drei Tage](docs/design/calendar/days.png) und Agenda den 22.12. Ursache: Rasteranfang statt Zieldatum. Explizit gewählten Tag bevorzugen, sonst heute im angezeigten Zeitraum, sonst ersten Tag der bezeichneten Periode ohne Randtage. Datum im Editor sichtbar lassen; direkt gewählte Uhrzeit und Personen erhalten. Keine falsche Speicherung behauptet: Anlage jeweils abgebrochen.
3. **K3 · Paralleltermine lesbar und erreichbar machen.** Bei 390 px maß der Zahnarzt 17 × 18 px, das Elterngespräch 17 × 38 px. Keine überlappenden unsichtbaren Trefferflächen. Mobil A bevorzugen; am Tablet bei Platzmangel eine lesbare gemeinsame Aktion „2 parallel“ mit Tagesliste. Zeitraster und expliziten Tageszugang erhalten.
4. **K4 · Monat, Jahr und Agenda an die Breite anpassen.** Im Monat sind „+4 weitere“ und Uhrzeiten abgeschnitten, im Jahr ist bereits die dritte Spalte unvollständig. Monat mit Anzahl statt Textresten und erreichbarer Tagesliste, Jahr mit passenden Spalten und Monatszugang, Agenda mit Platz für Teilnehmer und umbrechenden Titeln. Vor/zurück auch ohne Wischen erreichbar machen. Ansichtsreihenfolge und gespeicherte Startansicht nicht verändern.
5. **K5 · Termine: Morgen darf nicht verschwinden.** [M/T/L am Tablet](docs/design/calendar/events1280.png), [mobil](docs/design/calendar/events390.png), [XL unten](docs/design/calendar/eventsXL.png). XL mobil: 663 px Inhalt bei 345 px Breite, horizontal verborgen. Beide morgigen Termine stehen außerhalb des sichtbaren Widgets. Zwei Spalten nur bei ausreichend Platz, sonst untereinander. In T Zeit über Titel statt „P…“, M nur ganze Zeilen und Restzahl nach Tag. Vollständige Liste weiter erreichbar halten.
6. **K6 · Familie heute: vollständige Personenzeilen.** [Tablet](docs/design/calendar/family1280.png), [Smartphone](docs/design/calendar/family390.png), [L/XL](docs/design/calendar/familyXL.png). In M verblasst Finn am Rand; in T fehlt Platz für die Titel. Vollständige Zeilen und „+1 weitere Person“ statt halbem Avatar, zusätzliche Personen weiter erreichbar. Personenanzahl von weiteren Terminen pro Person unterscheiden. Schulzeit, Aufgaben und Gerätefilter erhalten.

### Entwürfe und Entscheidung

![Statische Skizzen: Wochenleiste mit Tagesliste, Zeitraster mit Listenzugang, Serienauswahl und kompakte Widgets](docs/design/calendar/entwurf.png)

**A – Empfehlung für die schmale Woche.** Sieben Tage bleiben direkt wählbar, darunter stehen alle Termine des gewählten Tages mit Uhrzeit und Beteiligten. Beide 11-Uhr-Termine sind ohne weiteren Tipp lesbar. Nachteil: Freie Zeitfenster über mehrere Tage erkennt man schlechter. Dafür bleibt die separate Mehrtagesansicht als Raster erhalten.

**B – Alternative.** Zeitraster im Vordergrund, parallele Einträge bündeln und Tagesliste auf Abruf. Die Skizze zeigt den Dreitagesausschnitt. B bewahrt den räumlichen Vergleich, braucht aber einen zusätzlichen Schritt für Details. Die Skizzen sind keine implementierten Ansichten oder maßstäblichen Abnahmen.

**Übergreifend und Potenzial.** Tagesliste aus der Agenda ableiten statt einen weiteren Ansichtsmodus einzuführen. Gerätebeschränkungen und aktive Filter beim Wechsel nicht stillschweigend aufheben. Widget-Restzahlen bei langen Namen und Textvergrößerung anhand der verfügbaren Fläche bestimmen.

### Nachprüfung Kalender

**Entscheidung: K1–K6 mit Variante A.** Gleiche Beispieldaten wie beim Ist-Vergleich. Die schmale Woche verwendet die bestehende Agenda für einen Tag. Kein zusätzlicher Startmodus. Das Tablet behält sein Zeitraster.

<a href="docs/design/calendar/tablet.png"><img src="docs/design/calendar/tablet.png" width="72%" alt="Wochenraster am Tablet mit gebündelten Parallelterminen"></a>
<a href="docs/design/calendar/phone.png"><img src="docs/design/calendar/phone.png" width="21%" alt="Wochenleiste mit sechs lesbaren Terminen am Dienstag"></a>

- **K1.** [Einzeltermin oder Serie](docs/design/calendar/series.png) direkt im Detail wählen. Schwimmtraining vom 22. auf den 23. verschoben, dann nur dieses Vorkommen entfernt. Gespeichert blieb die Serie mit Ausnahme für das ursprüngliche Datum 22.12. Am 29.12. war das Training weiterhin sichtbar. [Ganze Serie löschen](docs/design/calendar/seriesConfirm.png) öffnete genau einen Dialog; abgebrochen. Ein geänderter Quelldatensatz sperrt die veraltete Aktion. Dauer ganztägiger Termine, Zeitzone und Wiederholungsregel bleiben Serieneigenschaften. Sprachbefehle löschen keine Serien mehr; die Antwort verweist auf den Kalender.
- **K2.** „+“ öffnete in allen fünf Reitern den 22.12., nach Auswahl von Mittwoch den 23.12. Nach Scrollen in den Januar war der 01.01.2027 vorbelegt, nach „Heute“ wieder der 22.12.2026. „Probefahrt“ aus der Monats-Tagesliste am 22.12. gespeichert.
- **K3 und K4.** [„2 parallel“ am Tablet](docs/design/calendar/parallel.png) öffnet die Tagesliste. Gebündelt werden enge, gleichzeitig überlappende Termine ohne Schulband. Bei gestaffelten Überschneidungen oder Schulfächern bleibt das Raster erhalten. [Mehrtagessicht](docs/design/calendar/daysAfter.png), [Monat](docs/design/calendar/monthAfter.png), [Jahr](docs/design/calendar/yearAfter.png) und [Agenda](docs/design/calendar/agendaAfter.png) nach der Einzelabsage. Die Vor-/Zurück-Tasten ergänzen die Gesten. Kleine Zeitblöcke und einzelne Ziffern im Jahresraster können weiterhin unter 44 px bleiben; über Tageskopf bzw. Monatstitel gibt es größere Zugänge.
- **K5.** [Termine Tablet](docs/design/calendar/eventsTablet.png), [mobil](docs/design/calendar/eventsPhone.png), [L/XL mobil](docs/design/calendar/eventsXLAfter.png). Beide morgigen Termine sind in XL sichtbar. Bei weniger Platz öffnet die Restzahl die [vollständige Liste](docs/design/calendar/eventsAll.png).
- **K6.** [Familie Tablet](docs/design/calendar/familyTablet.png), [mobil](docs/design/calendar/familyPhone.png), [L/XL](docs/design/calendar/familyXLAfter.png). Die Restzahl zählt Personen statt Termine. [Alle vier Personen](docs/design/calendar/familyAll.png) sind auch aus M erreichbar.

**Umfang.** 768 lokale Geometrieproben: Woche und beide Widgettypen, acht Stile × zwei Modi, DE/EN und acht Formate von 360 × 740 bis 1440 × 900 einschließlich Querformat. Geprüft wurden horizontale Überbreiten, sichtbare Widgetzeilen und Bedienflächen von Wochenleiste, Agenda, Restzahlen und Pfeilen. Kein Ersatz für eine Sichtabnahme jeder Kombination. Offen bleiben Android, reale Kalenderquellen und Synchronisationskonflikte, gesprochene Befehle sowie die vollständige Geräteabnahme mit Schulstunden und Gesten.

## 08 Geburtstage

**Ziel.** Wem gratulieren wir heute, wann ist die Feier und wie alt wird die Person im gewählten Jahr? Lokaler Produktionsbuild, Wally hell, 22. Dezember 2026, acht fiktive Geburtstage. Anna und Ben haben heute Geburtstag, Clara morgen. Anna hat noch eine Feier vom 24.12.2025 gespeichert, Ben feiert heute um 16 Uhr.

<a href="docs/design/birthdays/tablet.png"><img src="docs/design/birthdays/tablet.png" width="72%" alt="Tablet: Anna steht allein im Mittelpunkt, Ben unter Dezember"></a>
<a href="docs/design/birthdays/phone.png"><img src="docs/design/birthdays/phone.png" width="21%" alt="Smartphone: drei Bedienzeilen und zwei unterschiedlich gewichtete heutige Geburtstage"></a>

**Erster Blick.** Anna fällt sofort auf. Ben hat genauso heute Geburtstag, steht aber neben den kommenden Anlässen. „Dezember · 3“ zählt nur die übrigen drei. Auf dem Smartphone belegt das Plus eine eigene Zeile. Die Feier vom Vorjahr wirkt wie der nächste Termin.

**Beibehalten.** Persönlicher Charakter, Monatsgruppen, [Suche](docs/design/birthdays/search.png), verdeckte Geschenkideen, [optionale Jahresansicht und Kalenderfreigabe](docs/design/birthdays/settings.png). Die Regel für den 29. Februar bleibt: Jonas erscheint 2027 am 28. Februar. [Leerzustand](docs/design/birthdays/empty.png) und [Import](docs/design/birthdays/import.png) bieten einen direkten Einstieg; im Web nur die tatsächlich verfügbare vCard-Quelle erklären.

**Bewertung des Ist-Zustands.** Orientierung **3** – zweite Person leicht zu übersehen. Fokus **3** – eine Person dominiert unabhängig von der Zahl der Geburtstage. Einfachheit **3** – Jahresliste mobil weit entfernt. Eigenständigkeit **4** – festlich und persönlich. Konsistenz **2** – Alter wechselt beim Öffnen. Raumnutzung **3** – großzügiges Tablet, eigener Plus-Streifen mobil. Interaktion **2** – Geschenkaktionen klein und ohne Rücknahme. Ästhetik **3** – viele wiederholte Heute-Hinweise und farbige Marken.

### Funktionsrisiken und Empfehlungen

1. **G1 · Feierdatum und Uhrzeit.** Die [Feier von 2025](docs/design/birthdays/time.png) steht ohne Jahr in Vorschau und Widget. Beginn 16:00, Ende 15:00 ließ sich speichern. Dabei entfiel die Endzeit; mit demselben Datensatz auf den Testtag gelegt zeigte der Kalender 16:00–18:00. Vergangene Feiern nur im Detail mit Jahr und „Vergangen“ anzeigen, nie automatisch fortschreiben oder löschen. Ende ohne Beginn und Ende vor oder gleich Beginn erklären und Speichern sperren. Bei bewusst leerem Ende die zweistündige Kalenderdauer vorab nennen.
2. **G2 · Jahresbezug erhalten.** [2027: Liste „wird 31“, Detail „Heute! · wird 30“](docs/design/birthdays/yearDetail.png). Die Detailansicht berechnet immer das nächste Vorkommen. Den gewählten Geburtstag mit Jahr, Alter und passendem Anlass aus Jahresliste, Raster und Mehrfachauswahl übernehmen. Geburtstag und einmalige Feier getrennt behandeln. Auch vergangene Jahre und Schaltjahre prüfen.
3. **G3 · Geschenke und Löschumfang.** [Archivieren und Entfernen](docs/design/birthdays/gifts.png) liegen als 30 × 30 px große Nachbarn zusammen. Ein Tipp auf × entfernte den Töpferkurs sofort. Das Archiv bewahrt nur Titel und Jahr. Ziele auf mindestens 44 px vergrößern, beide Aktionen mit vollständiger Rücknahme absichern, Geschenknamen nicht im Toast verraten. [Geburtstag löschen](docs/design/birthdays/delete.png) öffnete zwei Dialoge gleichzeitig. Stattdessen Editorzustand erhalten und nur eine Bestätigung zeigen, die Feier, Ideen und Archiv einschließt. Bei zwischenzeitlich geändertem Datensatz erst erneut prüfen.
4. **G4 · Alle am selben Tag gleich gewichten.** Den frühesten Tag gruppieren, jede Person einzeln erreichbar machen. Danach nur verbleibende Anlässe zeigen, Monatszahlen eindeutig beschriften. Mobil Suche und Plus nebeneinander, Import im bestehenden Menü. Stilakzent statt eines zweiten Navigationsakzents.
5. **G5 · Jahresausblick mobil.** Auf [390 × 844](docs/design/birthdays/yearPhone.png) begann die Namensliste bei y = 3766 px. Zwölf Monatsziele mit Anzahl und direktem Sprung zu Namen, Raster auf Abruf. [Tablet](docs/design/birthdays/year.png) mit Raster und paralleler Liste erhalten. Suchtreffer und gewähltes Jahr beim Zurückkehren bewahren.
6. **G6 · Widgets und Einstieg.** [Alle sechs Varianten](docs/design/birthdays/widgets.png), [mobil](docs/design/birthdays/widgetsPhone.png), [L und persönliches M](docs/design/birthdays/pinned.png). S zeigt nur Anna, M führt Ben unter „Demnächst“, T kürzt Namen, L schneidet Jonas an. Gemeinsamen Tag samt Anzahl priorisieren, vollständige Zeilen und Restzahl nach Platz. Persönliche Widgets ohne doppelte Namen und Altersangaben. [Maximilians Countdown](docs/design/birthdays/countdown.png) öffnete [Annas Übersicht](docs/design/birthdays/landing.png) statt seiner Details. Personenwidget und [Kalendereinstieg](docs/design/birthdays/calendar.png) per stabiler ID gezielt öffnen. Bei fehlender Person keine andere einsetzen.

### Entwürfe und Entscheidung

![Statische Varianten für gemeinsame oder getrennte Tageskarten, Jahresausblick und Widgets](docs/design/birthdays/entwurf.png)

**A – Empfehlung.** Ein gemeinsamer Tageskopf, darunter gleichwertige Personenzeilen. Datum und „Heute“ nur einmal. Bei einem Geburtstag bleibt die Einzelkarte erhalten. **B – Alternative.** Gleich große Einzelkarten mit eigenem Heute-Hinweis; stärker voneinander getrennt, aber mehr Platzbedarf. Der mittlere Entwurf zeigt bewusst 2027, die Tages- und Widgetentwürfe 2026.

**Entscheidung.** G1–G6 mit Variante A freigegeben.

### Nachprüfung Geburtstage

Lokaler Produktionsbuild mit denselben acht fiktiven Geburtstagen und festem Testdatum wie im Ist-Vergleich. Externe Browseranfragen blockiert.

<a href="docs/design/birthdays/afterTablet.png"><img src="docs/design/birthdays/afterTablet.png" width="54%" alt="Gemeinsamer Tageskopf mit Anna und Ben"></a>
<a href="docs/design/birthdays/afterPhone.png"><img src="docs/design/birthdays/afterPhone.png" width="21%" alt="Suche neben Plus und gleichwertige Geburtstage"></a>
<a href="docs/design/birthdays/afterYearPhone.png"><img src="docs/design/birthdays/afterYearPhone.png" width="21%" alt="Monatssprünge und Jahresliste auf dem Smartphone"></a>

- **G1 und G2.** [Annas Detail 2027](docs/design/birthdays/afterYearDetail.png) zeigt „wird 31“. Die Feier vom 24.12.2025 ist als vergangen markiert und fehlt in den Vorschauen. Ende vor oder gleich Beginn und Ende ohne Beginn sperren Speichern. Bei leerem Ende wird die Kalenderdauer von zwei Stunden erklärt. Jahresliste, Mehrfachauswahl, Vorjahr, 29. Februar 2028 und Rückkehr zur gefilterten Liste geprüft.
- **G3.** Archivieren und Entfernen mit [Rückgängig](docs/design/birthdays/afterUndo.png) geprüft. Der Hinweis nennt keine Geschenkinhalte. Rücknahme gilt acht Sekunden für die letzte Aktion im offenen Detail. Die [Löschbestätigung](docs/design/birthdays/afterDelete.png) ersetzt den Editor, Abbrechen erhält den Entwurf. Eine simulierte Änderung aus einem zweiten Tab sperrte die Bestätigung.
- **G4 und G5.** Anna und Ben sind getrennt erreichbar und erscheinen nicht erneut unter Dezember. Auf 390 × 844 beginnt die Namensliste bei **470 statt 3766 px**. Mobil führen Monatstasten zu den Namen, das Raster lässt sich einblenden. Auf dem [Tablet](docs/design/birthdays/afterYear.png) stehen Raster und Liste nebeneinander.
- **G6.** [Alle sechs Widgetvarianten](docs/design/birthdays/afterWidgets.png) und [Smartphone](docs/design/birthdays/afterWidgetsPhone.png): gemeinsamer Tag, ganze Zeilen und Restzahl. Maximilians Countdown und Bens Kalenderfeier öffneten jeweils die richtige Person. Bei fehlender ID wurde kein fremdes Detail geöffnet.

**Nachweis.** `npm run check` (883 Tests), `npm run build` und `npm run test:ui` bestanden. 768 Geometrieproben (Tagesansicht, geöffnetes Jahresraster und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN). Nach Korrektur von 6 px Überbreite bei 360 px keine erfassten Überbreiten, zu kleinen geprüften Bedienelemente oder überlaufenden Widgetzeilen. Keine vollständige Funktionsabnahme von Import, Sprache, Familien-Sync oder Android-Kontakten. Echte Android-Geräteabnahme bleibt offen.

## 09 Essen

**Ziel.** Was essen wir als Nächstes, wer kocht und was fehlt noch? Am Wand-Tablet soll die Familie das im Vorbeigehen sehen. Am Telefon soll sie ein Gericht einplanen oder nur die Zuständigkeit ändern können, ohne das Rezept neu zu wählen.

**Ist-Zustand.** Lokaler Produktionsbuild, isoliertes Chrome-Profil, externe Anfragen blockiert. Wally hell, Dienstag 22. Dezember 2026, 17:15 Uhr. Vier fiktive Personen, 25 Rezepte, Mittagspasta von Ben, abends Mias Kartoffelsuppe. Die Suppe steht auch am Donnerstag im Plan.

<a href="docs/design/meals/tablet.png"><img src="docs/design/meals/tablet.png" width="70%" alt="Tablet: Dienstag im Karussell, Nachbartage angeschnitten"></a>
<a href="docs/design/meals/phone.png"><img src="docs/design/meals/phone.png" width="24%" alt="Smartphone: zwei Pfeilpaare, ein Tag und gekürzter Rezeptname"></a>

**Erster Eindruck.** Das Karussell zeigt den heutigen Tag deutlich, aber nicht die Woche. Am Tablet nehmen zwei blasse, angeschnittene Nachbartage viel Platz ein. Am Telefon stehen zwei gleich beschriftete Pfeilpaare übereinander. Trotz hoher Karten ist der Pastaname abgeschnitten. Um 17:15 dominiert noch das Mittagessen.

**Beibehalten:** Gerichtssymbole, kochende Person, Freitext für „Bei Oma“, [Rezeptvarianten](docs/design/meals/recipesTablet.png), [abhakbare Zutaten und Schritte](docs/design/meals/detailTablet.png). **Optimieren:** weniger Filter vor den Treffern, gut lesbare Namen und eindeutige Gesamtzeit. **Überdenken:** sofortiges Ersetzen und ungeprüftes Übertragen. **Potenzial:** Tabletfläche für Zutaten und nächste Tage verwenden. **Übergreifend:** dieselbe Mahlzeit in Plan, Kalender und Widget öffnen. Die geschützte Einkaufsarbeitsfläche einschließlich „Liste / Vorrat“ bleibt unverändert.

**Bewertung vor Umsetzung.** Orientierung **3** – heute deutlich, Woche schwer überblickbar. Fokus **2** – nächste Mahlzeit nicht hervorgehoben. Einfachheit **2** – Filtern verdrängt die Gerichte. Eigenständigkeit **4** – persönliche Rezeptkarten und Kochschritte. Konsistenz **2** – wechselnde Zeitangabe und verlorener Tag beim Einstieg. Raumnutzung **2** – große Karten, wenig sichtbare Planung. Interaktion **2** – abgeschnittene Aktionen, uneindeutiges Speichern. Ästhetik **3** – anschauliche Speisen, konkurrierende Rahmen und Farben.

### Befunde, Funktionsrisiken und Empfehlungen

1. **ES1 · Wochenplan und Vorschläge.** Wochen- und Tageswechsel trennen: eine Wochennavigation mit sieben direkt anwählbaren Tagen, Belegung auch ohne Farbe zeigen. Beim [leeren Plan](docs/design/meals/empty.png) direkt zum Planen einladen. „Woche füllen“ trug am Dienstag auch am vergangenen Montag ein Gericht ein. Bei voller Woche kam erneut die Erfolgsmeldung. Stattdessen freie Abende ab heute vorab zeigen, nur bestätigte freie Plätze belegen, Änderungen seit Öffnen berücksichtigen und nur tatsächlich eingefügte Einträge rückgängig machen.
2. **ES2 · Gericht und Person.** Auf [360 × 740](docs/design/meals/smallPicker.png) blieben in Wally hell 28 px Rezeptliste, die Fußzeile ragte 43 px über den Dialog hinaus. Auch [quer](docs/design/meals/pickerLandscape.png) passt keine ganze Karte. Die [Auswahl](docs/design/meals/picker.png) zeigt für die Suppe 10 statt [35 Minuten insgesamt](docs/design/meals/detail.png). Ben wählen und „Schließen“ behielt Mia; erneuter Tipp auf dieselbe Suppe speicherte Ben, entfernte aber die Plan-Notiz „Ohne Pfeffer“. Empfehlung: Mahlzeit eindeutig benennen, Personenauswahl kompakt, Suche direkt, Filter und Freitext auf Abruf, [keine Treffer](docs/design/meals/noResults.png) erklären. Änderungen gemeinsam speichern oder abbrechen, Notizen erhalten, Entfernen rücknehmbar machen. Bei zwischenzeitlicher Änderung nicht überschreiben.
3. **ES3 · Rezeptbuch und Planintegrität.** Die [Löschbestätigung](docs/design/meals/delete.png) öffnete einen zweiten Dialog und nannte beide Verwendungen nicht. Nach Löschen blieben zwei Verweise auf `soup` gespeichert, [sichtbar war ein leerer Plan](docs/design/meals/deleted.png). [Zufallsplanung](docs/design/meals/fill.png) übersprang den scheinbar freien Dienstag. Empfehlung: ein Dialog mit Anzahl und Folgen, betroffene Mahlzeiten bei Bestätigung als Freitext mit Name, Person und Notiz erhalten. Bereits fehlende Rezepte als reparierbar kennzeichnen. [Editor](docs/design/meals/editor.png) bei Abbruch erhalten. Im [Rezeptbuch](docs/design/meals/recipes.png) öffnete Enter auf dem 32 × 32 px großen Herz das Rezept. Nach Bearbeiten und Speichern blieb ein abgewähltes Lieblingsrezept markiert (`favorite` und `favoriteIds`). Favoriten abwärtskompatibel vereinheitlichen, Karten- und Nebenaktionen trennen, mindestens 44 px. Filter bündeln und die [Kochansicht quer](docs/design/meals/landscape.png) weniger durch Kopf und Fuß einengen.
4. **ES4 · Einkauf vorab prüfen.** Im isolierten [Wochenbeispiel](docs/design/meals/weekShop.png) war die Suppe zweimal geplant. Die [Übertragung](docs/design/meals/shopResult.png) bündelte Kartoffeln und Milch korrekt nach Artikel, übergab aber je 1 ohne Angabe des Bedarfs. Ein zweiter Tipp erhöhte beide auf 2. Im Rezept wurden auch [abgehakte Kartoffeln](docs/design/meals/checked.png) übertragen, die Meldung lag hinter dem Dialog. Empfehlung: eine prüfbare Auswahl in Essen, Rezeptbedarf etwa „2 × 800 g“ getrennt von Stückzahlen anzeigen. Vorhandene und abgehakte Zutaten abwählbar und zunächst nicht ausgewählt, keine automatische Umrechnung in Packungen. Mehrfachtipps sperren, Schreibrechte vor Übernahme prüfen, Teilerfolge und Fehler sichtbar melden. Kein Umbau von Einkauf.
5. **ES5 · Widgets S/M/L.** [Tablet](docs/design/meals/widgets.png) und [Telefon](docs/design/meals/widgetsPhone.png): S zeigte um 17:15 Mittagspasta, mobil war der Avatar unten angeschnitten. M und L kürzten den Namen trotz freier Höhe. Bei alleiniger Samstagsplanung meldeten [alle Größen](docs/design/meals/emptyWidgets.png) am Dienstag „Noch keine Mahlzeiten geplant“, weil nur vier Tage betrachtet werden. „Woche füllen“ öffnet nur die Wapp. Empfehlung: nächste sieben Tage, Tag und Mahlzeit nennen, S auf die nächste Mahlzeit ausrichten, M/L mit ganzen Zeilen und Restzahl. Leertext zeitlich begrenzen und „Plan öffnen“ anbieten. Vorschlag für Plan und Widgets ohne gespeicherte Essenszeiten: ab 10 Uhr Mittag, ab 15 Uhr Abend priorisieren, frühere Mahlzeiten im Plan erreichbar lassen. Das ist eine Anzeigepriorität, keine automatische Erledigung.
6. **ES6 · Kontext bewahren.** Sowohl das [Donnerstagswidget](docs/design/meals/future.png) als auch der [Donnerstagstermin](docs/design/meals/calendarDetail.png) öffneten Dienstag; beim Widget sogar [zwei leere Felder](docs/design/meals/landing.png). Datum und Mahlzeit übergeben, auch über Wochengrenzen. Bei entferntem Gericht den richtigen Tag statt eines Ersatzrezepts zeigen. Das in den [Einstellungen](docs/design/meals/settings.png) ausgeblendete Frühstück blieb im [Kalender](docs/design/meals/calendar.png) sichtbar. Empfehlung: vorhandene Frühstückspläne behalten, bei deaktiviertem Frühstück in allen Vorschauen und im Kalender ausblenden; beim Einschalten [wieder anzeigen](docs/design/meals/breakfast.png).

**Messumfang.** 256 Geometrieproben der [Gerichtsauswahl mit Frühstück](docs/design/meals/breakfastPicker.png) und vier Personen: acht Formate × acht Stile × zwei Modi × DE/EN. In 96 Fällen war der Listenbereich niedriger als eine Rezeptkarte (360 × 740, 740 × 360 und 844 × 390). Bei 360 px überlief der Dialog in 26 von 32 Fällen. Die erste Personenauswahl „Offen“ blieb in allen 256 Fällen unter 44 px Höhe. Stichproben der übrigen Ansichten, keine vollständige Funktionsmatrix. [URL-Import](docs/design/meals/import.png) nur geöffnet, keine externe Übernahme. Live-Sync, Sprache und Android-Gerät offen.

### Entwürfe und Entscheidung

![A Tagesfokus mit Wochenleiste, B Wochenliste, Widget, Gerichtsauswahl und Einkaufsvorschau](docs/design/meals/entwurf.png)

**A – Empfehlung.** Die nächste Mahlzeit steht im Mittelpunkt, sieben Tage bleiben direkt erreichbar. Das Tablet ergänzt Folgegerichte und Kochinformationen. **B – Alternative.** Eine Liste zeigt die ganze Woche mit freien Plätzen, dafür weniger Rezeptdetails auf den ersten Blick. Die Varianten sind Alternativen für den Wochenplan, keine zusätzliche Startansicht.

![Tablet-Entwurf A mit Wochenleiste, Tagesplan, Ausblick und Zutaten](docs/design/meals/entwurfTablet.png)

**Entscheidung.** Variante A „Tagesfokus mit Wochenleiste“ und ES1–ES6 freigegeben. Die beiden Bilder oben sind Entwürfe, die folgenden Aufnahmen zeigen die Umsetzung.

### Nachprüfung Essen

<a href="docs/design/meals/afterTablet.png"><img src="docs/design/meals/afterTablet.png" width="70%" alt="Tablet mit Wochenleiste, heutigem Abendessen, Folgetagen und Zutaten"></a>
<a href="docs/design/meals/afterPhone.png"><img src="docs/design/meals/afterPhone.png" width="24%" alt="Smartphone mit Wochenleiste und Tagesplan"></a>

- **ES1 · Planung.** Im [leeren Plan](docs/design/meals/afterEmpty.png) direkt ein Gericht wählen. [Abendvorschläge](docs/design/meals/afterFill.png) ließen Montag und das belegte Dienstagabendessen aus. Rücknahme stellte den Ausgangsplan wieder her. Regressionstests sichern zusätzlich zwischenzeitlich belegte und nachträglich bearbeitete Plätze ab.
- **ES2 · Auswahl.** [360 × 740](docs/design/meals/afterSmall.png) und [844 × 390](docs/design/meals/afterLandscape.png): erste Karte vollständig sichtbar, Gesamtzeit 35 Minuten. Wechsel von Mia zu Ben behielt „Ohne Pfeffer“. In der Folgewoche auf Englisch leere Suche, Freitext, Entfernen und Rücknahme geprüft.
- **ES3 · Rezepte.** Enter auf dem Herz im [Rezeptbuch](docs/design/meals/afterRecipes.png) änderte nur den Favoriten. [Eine Bestätigung](docs/design/meals/afterDelete.png) nannte beide Verwendungen. [Nach dem Löschen](docs/design/meals/afterDeleted.png) blieben Gericht, Person und Notiz im Plan. Alte Favoriten werden beim Einlesen in die gemeinsame ID-Liste übernommen.
- **ES4 · Einkauf.** [Wochenbedarf](docs/design/meals/afterWeekShop.png) zeigt zweimal 800 g Kartoffeln und zweimal 200 ml Milch, ohne Packungsgrößen anzunehmen. Beim erneuten Öffnen war nichts vorausgewählt. Aus dem [Einzelrezept](docs/design/meals/afterChecked.png) wurde nur Milch übernommen, die abgehakten Kartoffeln nicht. [Rückmeldung im Dialog](docs/design/meals/afterToast.png). Einkaufsarbeitsfläche unverändert.
- **ES5/ES6 · Einstieg.** [Tablet](docs/design/meals/afterWidgets.png), [Telefon](docs/design/meals/afterWidgetsPhone.png) und [leere Widgets](docs/design/meals/afterEmptyWidgets.png): um 17:15 Uhr zuerst Abendessen. Die Pizza öffnete Mittwochabend, die einzige Mahlzeit am Samstag den Samstag und der [Kalendereintrag](docs/design/meals/afterCalendar.png) Donnerstagmittag. Zeitgrenzen, sieben Tage und Aus-/Einblenden des Frühstücks zusätzlich per Regressionstest geprüft.

**Nachweis.** `npm run check` (887 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. 768 lokale Geometrieproben: Plan, Auswahl und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN. In allen 256 Auswahlproben war die erste Rezeptkarte vollständig sichtbar. Keine Überbreiten oder zu kleinen geprüften Schaltflächen. Die ausgeblendeten Aktionen des kompakten Mehr-Menüs vergrößerten die gemessene Scrollhöhe der Werkzeugleiste, sichtbare Aktionen überlappten den Plan nicht.

**Offen.** Bei Live-Sync Schreibrechte während der Einkaufsvorschau wechseln und eine unterbrochene Übertragung auf Teilerfolg prüfen. URL-Import und Sprachsteuerung nicht end-to-end geprüft. Android-Geräteabnahme einschließlich Bildschirmtastatur und System-Zurück steht aus.

## 10 Putzplan

**Ziel.** Wer ist heute dran, was ist noch zu tun und wer übernimmt danach? Am Tablet soll das ohne Öffnen des Editors erkennbar sein. Am Smartphone soll eine Person mit einer Hand die Arbeit fortsetzen oder für diesen Durchgang übergeben können.

**Ist-Zustand.** Lokaler Produktionsbuild `f7068be`, isoliertes Chrome-Profil, externe Anfragen blockiert, reduzierte Bewegung. Wally hell, Dienstag, 22. Dezember 2026, 17:15 Uhr. Vier fiktive Personen, sechs Aufgaben, vier frühere Abschlüsse. Das Bad ist seit zwei Tagen fällig, Mia hat den Spiegel bereits abgehakt. Heute stehen außerdem der offene Flur und Bens Küche an.

<a href="docs/design/cleaning/tablet.png"><img src="docs/design/cleaning/tablet.png" width="70%" alt="Tablet: drei fällige Karten mit viel Leerfläche neben der Checkliste"></a>
<a href="docs/design/cleaning/phone.png"><img src="docs/design/cleaning/phone.png" width="24%" alt="Telefon: dritte Aufgabe nur teilweise im Bild"></a>

**Erster Eindruck.** Das Bad fällt sofort auf. Wer danach dran ist, bleibt verborgen. Die kurze Flurkarte ist auf dem Tablet so hoch wie die gesamte Bad-Checkliste. Rechts wiederholt die Familienliste den Personenfilter. Am Telefon konkurrieren drei gleich betonte Abschlussknöpfe, der dritte liegt teilweise unterhalb des sichtbaren Bereichs.

**Beibehalten:** Bereichssymbole, Checklisten, [Startpaket](docs/design/cleaning/starter.png), [Personentafel](docs/design/cleaning/people.png) und freiwilliger [Punktemodus](docs/design/cleaning/points.png). **Optimieren:** kompakte Grundzeilen mit Fortschritt, größere Ziele. **Überdenken:** unmittelbarer Regelwechsel beim Tausch und Rücknahme beliebiger historischer Einträge. **Potenzial:** nächste Person mit Datum zeigen. **Übergreifend:** dieselbe Aufgabe, Sortierung und zulässige Personengruppe in Wapp, Widget, Kalender und Sprache.

**Bewertung vor Umsetzung.** Orientierung **3** – Fälligkeit klar, nächste Person fehlt. Fokus **3** – klare Gruppen, zu viele gleichrangige Hauptaktionen. Einfachheit **3** – direkte Checklisten, rätselhafte Kurzzeichen. Eigenständigkeit **4** – Raumsymbole und Personentafel. Konsistenz **2** – Filter und Widgetreihenfolge weichen ab. Raumnutzung **2** – Leerflächen neben abgeschnittenen Titeln. Interaktion **2** – kleine Ziele und riskante Rücknahme. Ästhetik **3** – sympathische Symbole, viele farbige Rahmen.

### Befunde, Funktionsrisiken und Empfehlungen

1. **P1 · Heute und nach Person.** [Mia](docs/design/cleaning/filtered.png) sieht Bad und offene Aufgabe, der Tab zählt weiterhin drei. [Nach Person](docs/design/cleaning/filteredPeople.png) bleibt Mia markiert, zeigt aber alle. Empfehlung: beide Ansichten nach derselben Auswahl filtern, offene Aufgaben getrennt ausweisen, passende Zähler. Überfälliges von heute trennen. „Diese Woche“ umfasst technisch die nächsten sieben Tage, daher „Nächste 7 Tage“. Fortschritt, Hinweise und nächste Zuständigkeit an der Aufgabe zeigen. 44 px für alle Aktionen und Tastaturalternative zum Ziehen.
2. **P2 · Zuständigkeit und Rotation.** Im [Tauschdialog](docs/design/cleaning/swap.png) wurde aus „abwechselnd“ über „Offen“ und zurück zu Mia dauerhaft „fest“. Im Editor bedeutet eine leere Wechselgruppe intern alle. Empfehlung: „Nur dieses Mal“ als Standard, Regeländerung ausdrücklich wählen. Ursprüngliche Reihe behalten, Vertretung gutschreiben und nächsten regulären Platz vor Bestätigung anzeigen. Aktuelle Person und Reihenfolge gemeinsam prüfen; „Alle“ explizit kennzeichnen. Bei Smart Fairness nur eine bedingte Vorschau zeigen, da weitere Abschlüsse die Reihenfolge ändern können.
3. **P3 · Abschluss und Rücknahme – hohe Priorität.** [Abschluss](docs/design/cleaning/completed.png) wechselte zu Ben am 29. Dezember. [Rückgängig](docs/design/cleaning/undo.png) brachte Mia und den 20. Dezember zurück, nicht aber den Spiegel-Haken. Rücknahme des älteren Bad-Eintrags im [Verlauf](docs/design/cleaning/log.png) setzte trotz neuerem Abschluss Lea und den 12. Dezember ein. Zweimaliges Abschließen des Flurs am selben Tag erzeugte zwei Protokolleinträge. Empfehlung: je Durchgang einmal buchen, vorzeitigen Abschluss und offene Schritte kenntlich machen. Nur den letzten unveränderten Abschluss dieser Aufgabe inklusive Checkliste zurücknehmen. Alte oder zwischenzeitlich geänderte Einträge vor Überschreiben schützen. Bei Sync Aufgaben und Protokolle getrennt prüfen, bei Konflikten nicht still überschreiben.
4. **P4 · Teilnehmerkreis und Punkte – hohe Priorität.** Obwohl nur Ben und Lea [teilnahmen](docs/design/cleaning/scope.png), blieb Mia am Bad und [erhielt den Abschluss](docs/design/cleaning/credit.png). Die [Einstellungen](docs/design/cleaning/settings.png) versprechen nur ausgewählte Personen. Codebefund: Sprachabschluss nutzt den ganzen Haushalt, Kalender übernimmt die gespeicherte Person. Empfehlung: eine gemeinsame Teilnehmerprüfung, ungültige Zuordnungen als „Neu zuweisen“ zeigen und vor Buchung nachfragen. Historie nicht umschreiben. [Fairness](docs/design/cleaning/fairness.png) optional lassen, Zeitraum genau zählen: heute plus 29 bzw. 89 frühere Tage statt aktuell 31/91 Tagen. „Gesamt“ bezieht sich auf den gespeicherten Verlauf, lokal auf 250 Einträge begrenzt. Ohne Daten keine scheinbar perfekte Bilanz.
5. **P5 · Editor und Termine.** Auf [360 px](docs/design/cleaning/small.png) und [quer](docs/design/cleaning/landscape.png) verdrängen zehn Symbole und Farben die Planung. [Umsortieren](docs/design/cleaning/editorSteps.png) verschob den Haken vom Spiegel auf den [ungeputzten Boden](docs/design/cleaning/reordered.png). Ein [leeres Datum](docs/design/cleaning/date.png) ließ sich speichern, das Bad verschwand aus der fälligen Gruppe. [Löschen](docs/design/cleaning/delete.png) öffnete zwei Dialoge. Empfehlung: Datum, Rhythmus und Zuständigkeit zuerst, Gestaltung auf Abruf. Gültiges Datum verlangen, Haken nur eindeutig passenden Schritten zuordnen, geänderte Entwürfe vor veralteten Schreibvorgängen schützen. Löschbestätigung statt zweitem Dialog, Abbruch erhält Entwurf. [„+1d“](docs/design/cleaning/snooze.png) machte aus Sonntag Montag, nicht Mittwoch: Zieldatum nennen, „Auf morgen“ separat anbieten und Verschieben rücknehmbar machen.
6. **P6 · S/M/T/L und Direkteinstieg.** [Alle vier Größen](docs/design/cleaning/four.png) sortieren bei gleichem Datum nach Punkten, die Wapp nach Titel. [Mobil](docs/design/cleaning/fourPhone.png) ist im hohen Widget vom Bad fast nur „B“ zu erkennen. [Mit Fairness](docs/design/cleaning/fourFair.png) verliert S den Titel, L lässt trotz zweier weiterer Aufgaben viel Fläche frei. Der Tipp auf die Küche im Widget öffnete den [Listenanfang](docs/design/cleaning/widgetLanding.png), der [Kalendertermin Flur](docs/design/cleaning/calDetail.png) ebenfalls [ohne Fokus](docs/design/cleaning/calLanding.png). Empfehlung: S nennt Aufgabe, Person und Frist; M/T/L zeigen ganze, höhenabhängige Zeilen mit Restzahl. Schmale Formate stapeln Angaben, Punkte verdrängen keine Aufgabe. Gleiche Sortierung, direkter Einstieg zur gewählten Aufgabe ohne Abschluss; bei veraltetem Ziel verständlicher Hinweis. [Leere Widgets](docs/design/cleaning/emptyWidgets.png) führen zur [Einrichtung](docs/design/cleaning/empty.png).

**Messumfang.** 768 Geometrieproben: Aufgabenliste, Editor und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN mit denselben deutschen Aufgabentiteln. In allen 256 Listenproben gab es zu kleine Schritt-, Personen-, Abschluss- und Nebenaktionen. Bei 390 × 844 in Wally hell: Schritte 28 px hoch, Mia 32 px, Abschluss und Nebenaktionen 38 px. Mindestens ein gekürzter Titel in M und T jeweils 256/256, L 160/256. Kein genereller Seitenüberlauf daraus abgeleitet. `npm run check` (887 Tests), `npm run build` und `npm run test:ui` bestanden im Ausgangsstand. Sprache und Sync nur im Code untersucht; Live-Sync, reale Spracheingabe und Android-Gerät offen.

### Entwürfe und Entscheidung

![Putzplan: aufklappbare Liste A, kompakte Liste B mit separater Aufgabe und Übergabe](docs/design/cleaning/entwurf.png)

**A – Empfehlung.** Eine Aufgabe direkt in der Tagesliste aufklappen. Beim Abhaken bleiben die übrigen Aufgaben im Blick. **B – Alternative.** Die kompakte Liste zeigt mehr Termine, öffnet die Checkliste aber separat. Keine zusätzliche Startansicht.

![Tablet-Entwurf A mit Ausblick, Verlauf und Widgets S, T, M und L](docs/design/cleaning/entwurfTablet.png)

**Entschieden:** A und P1–P6. Die Checkliste bleibt in der Tagesliste, damit beim Arbeiten kein zusätzlicher Dialog den übrigen Plan verdeckt.

### Nachprüfung Putzplan

<a href="docs/design/cleaning/afterTablet.png"><img src="docs/design/cleaning/afterTablet.png" width="70%" alt="Tablet: Bad aufgeklappt, darunter beide heutigen Aufgaben, rechts Ausblick und Verlauf"></a>
<a href="docs/design/cleaning/afterPhone.png"><img src="docs/design/cleaning/afterPhone.png" width="24%" alt="Telefon: Checkliste, Vorschau und beide heutigen Aufgaben"></a>

**P1–P2.** Überfällig und heute sind getrennt. Der [Filter Mia](docs/design/cleaning/afterFilter.png) bleibt beim Wechsel zur [Personenansicht](docs/design/cleaning/afterPeople.png) erhalten. Bei der [einmaligen Übergabe](docs/design/cleaning/afterSwap.png) erhielt Lea den Abschluss für das Bad. Wie angekündigt blieb Ben am 29. Dezember als Nächster dran.

**P3–P4.** Nach [Bestätigung der offenen Schritte](docs/design/cleaning/afterConfirm.png) und Rücknahme war der Spiegel wieder abgehakt. Bei [Teilnahme nur von Ben und Lea](docs/design/cleaning/afterScope.png) war der Abschluss bis zur Auswahl gesperrt; anschließend erhielt Ben den Eintrag. Regressionstests decken Doppelbuchung am selben Tag, veralteten Aufgabenstand, ältere Abschlüsse, Rücknahme nach Neuladen, Sprachzuordnung und die Grenzen der [Fairnesszeiträume](docs/design/cleaning/afterFairness.png) ab. Alte Einträge ohne gesicherten Schrittstand bleiben lesbar, aber nicht rücknehmbar.

**P5.** Im [Editor auf 360 px](docs/design/cleaning/afterEditor.png) sind alle fünf Rhythmen sichtbar. [Löschen](docs/design/cleaning/afterDelete.png) zeigte nur einen Dialog. Nach Abbruch blieb der Entwurf erhalten, der Haken folgte dem Spiegel beim Umsortieren. Quer auf 740 × 360 sperrte ein leeres Datum das Speichern; der 26. Dezember ließ sich speichern. [Auf morgen](docs/design/cleaning/afterMore.png) setzte den 23. Dezember statt des Folgetags der alten Frist.

**P6.** [Tablet](docs/design/cleaning/afterWidgets.png) und [Telefon](docs/design/cleaning/afterWidgetsPhone.png) zeigen Aufgabe, Person und Frist auch bei eingeschalteter Fairness. Im Tablet-Test öffneten S, M, T und L jeweils die angetippte Aufgabe (Bad, Flur, Pflanzen, Kinderzimmer), mobil T die [Küche](docs/design/cleaning/afterLanding.png). Der [Kalendereinstieg](docs/design/cleaning/afterCalendar.png) klappte den Flur auf, das [leere Widget](docs/design/cleaning/afterEmptyWidgets.png) führte zur Einrichtung.

**Nachweis und Grenzen.** 768 Geometrieproben wie im Ausgangsstand, ohne gemeldete Unterschreitung von 44 px bei den geprüften Schaltflächen oder Überlauf der geprüften Widgetcontainer. Das garantiert keine vollständige Anzeige beliebig langer Titel. `npm run check` (891 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Offen: echtes Android-Gerät, Spracheingabe und parallele Änderungen per Live-Sync. Die lokale Sperre verhindert keine gleichzeitigen Offline-Abschlüsse auf zwei Geräten. Vor Geräteabnahme denselben Durchgang offline doppelt abschließen, synchronisieren und Verlauf, Zuständigkeit, Frist und Rücknahme gemeinsam prüfen.

## 11 Reminder

**Ziel.** Am Wand-Tablet soll ein Blick reichen: Welches Fahrzeug braucht jetzt welche Prüfung, wer kümmert sich und bis wann? Am Telefon muss sich nach dem Werkstattbesuch das nächste Datum von der Bescheinigung übernehmen lassen, ohne versehentlich die andere TÜV-Frist zu verändern.

**Ist-Zustand.** Lokaler Produktionsbuild einschließlich Putzplan, isoliertes Chrome-Profil ohne externe Anfragen, Wally hell, reduzierte Bewegung. 22. Dezember 2026, 17:15 Uhr. Vier fiktive Personen, vier Objekte, sechs Fristen, ein alter Abschluss. Wohnwagen und Familienauto haben beide eine Hauptuntersuchung.

<a href="docs/design/reminders/tablet.png"><img src="docs/design/reminders/tablet.png" width="70%" alt="Tablet: vier gleich betonte Karten unter Jetzt kümmern, rechts Objekte und letzter Abschluss"></a>
<a href="docs/design/reminders/phone.png"><img src="docs/design/reminders/phone.png" width="24%" alt="Telefon: die vierte Frist ist nur teilweise sichtbar"></a>

**Erster Eindruck.** Fahrzeug und Prüfung sind gut erkennbar. Aber die zwei Tage überfällige Gasprüfung, der heutige TÜV und die Vertragsfrist in 18 Tagen haben dieselbe kräftige Hauptaktion. Rechts steht eine Rücknahme für 2024, bevor klar ist, was sie heute ändern würde.

**Beibehalten:** Objektsymbole, genaues Datum neben dem Countdown, [Objektakten](docs/design/reminders/objects.png), [Vorlagen](docs/design/reminders/wizard.png), optionale Kosten und [ruhiger Zustand](docs/design/reminders/calm.png). **Optimieren:** Dringlichkeit, kompakte Zeilen, erreichbare Aktionen. **Überdenken:** ungeprüfte Terminfortschreibung und dauerhaft ausgeblendete Hinweise. **Potenzial:** nächste Frist direkt beim Abschluss bestätigen. **Übergreifend:** dieselbe Frist, Person und Reihenfolge in App, Widget, Kalender, Banner und Sprache.

**Bewertung vor Umsetzung.** Orientierung **3** – Objekt klar, Prioritäten vermischt. Fokus **2** – vier gleich starke Abschlussaktionen. Einfachheit **3** – Vorlagen helfen, unvollständige Auswahl geht verloren. Eigenständigkeit **4** – die Objektakte verbindet mehrere Fristen sinnvoll. Konsistenz **2** – Filter und Direkteinstieg weichen ab. Raumnutzung **2** – abgeschnittene Widgettitel trotz Leerraum. Interaktion **2** – kleine Ziele und ungeschützte Rücknahme. Ästhetik **3** – verständliche Symbole, konkurrierende Rahmen und Akzente.

### Befunde, Funktionsrisiken und Empfehlungen

1. **RM1 · Fristen ordnen.** „Überfällig“, „Heute“, „Im Vorlauf“ und „Später“ trennen. Die erste dringende Frist aufklappen, übrige mit Objekt, Titel, Person und Datum zeigen. Nur die offene Zeile bekommt eine Hauptaktion. Auf dem Tablet Ausblick daneben, mobil darunter. [Objekte](docs/design/reminders/objectsPhone.png) als zweite Ansicht mit nächster Frist und weiteren Terminen behalten. Für Titel, Aktionen und Auswahl mindestens 44 × 44 px, sichtbaren Tastaturfokus und keine Avatar-Ringe.
2. **RM2 · Abschluss und Verlauf – hohe Priorität.** Die Gasprüfung vom 20.12.2026 sprang beim [Abschluss](docs/design/reminders/done.png) auf den 22.12.2028. Sofortiges Rückgängig funktionierte. Ein erneuter Abschluss am selben Tag verschob sie jedoch auf den 22.12.2030. Rücknahme des ältesten Eintrags im [Verlauf](docs/design/reminders/history.png) setzte die Frist trotz neuerer Einträge auf den [20.12.2024](docs/design/reminders/old.png). Empfehlung: bisheriges Fortschreibungsmodell als Vorschlag erhalten, konkretes Folgedatum vor dem Buchen prüfen und korrigieren lassen. Einmalige Termine als beendet kennzeichnen. Je Durchgang nur einmal buchen, veraltete und inaktive Ziele ablehnen. Nur letzten unveränderten Abschluss zurücknehmen; bei fehlendem Nachweis Verlauf lesbar lassen. Bei Sync Frist und Protokoll gemeinsam auf Konflikte prüfen.
3. **RM3 · „Später“ am Wand-Tablet – hohe Priorität.** Nach „Später“ am 22.12. blieb die täglich fällige Gasprüfung in derselben Sitzung [am Folgetag ohne Banner](docs/design/reminders/tomorrow.png). Das Widget zeigte bereits drei Tage Verzug. [Nach Neuladen](docs/design/reminders/restart.png) erschien sie wieder. `LifeReminderBanner` hält ausgeblendete IDs zusätzlich zum gerätelokalen Zeitplan ohne Ablauf fest. Empfehlung: nur bis zum nächsten berechneten Hinweis ausblenden. Zieldatum und früheste Uhrzeit nennen, Ruhezeiten wahren. [Zwei Banner](docs/design/reminders/bannerPhone.png) verdecken mobil einen großen Teil der App. Einen Hinweis mit Restzahl zeigen; „Prüfen“ öffnet die Frist, ohne sie zu erledigen oder wie „Später“ zu behandeln. In der geöffneten Akte keine [nachrückenden Banner](docs/design/reminders/bannerOpen.png) über dem Inhalt.
4. **RM4 · Personen und Sprache – hohe Priorität.** [Mia](docs/design/reminders/filter.png) sieht zwei dringende Fristen inklusive Haushalt, der Tab zählt vier. [Objekte](docs/design/reminders/filterObjects.png) ignoriert die Auswahl. Trotz [Beschränkung auf Mia und Ben](docs/design/reminders/settings.png) bleibt [Leas Vorsorge](docs/design/reminders/scope.png) sichtbar. Im [Editor](docs/design/reminders/member.png) steht „Haushalt“, obwohl die Frist Ben vom Wohnwagen erbt. Empfehlung: Vererbung ausdrücklich benennen, persönliche und gemeinsame Fristen unterscheiden, Zähler und Akten passend filtern. Nicht mehr zugelassene Personen nicht anzeigen oder still dem Haushalt zuordnen; betroffene Fristen in der Verwaltung zur Neuzuordnung kenntlich machen. Auch Widget, Banner, Kalender und Sprache berücksichtigen. Codebefund: `findReminderByQuery` nimmt bei „TÜV“ den ersten Treffer. Vor einer Änderung bei mehreren Treffern das Objekt klären, niemals raten.
5. **RM5 · Einrichtung und Bearbeitung.** Das [leere Widget](docs/design/reminders/emptyWidgets.png) führt zum [Leerzustand](docs/design/reminders/empty.png), dort dominiert ein [Startpaket](docs/design/reminders/starter.png) mit Beispieldaten. Besser „Eigenes Objekt anlegen“ zuerst und Vorschläge vor Übernahme prüfen. Im [Auto-Assistenten](docs/design/reminders/wizard3.png) blieben drei Vorlagen angehakt. Bei [leerem TÜV-Datum](docs/design/reminders/missing.png) blieb Speichern aktiv, [nur zwei Fristen](docs/design/reminders/saved.png) wurden angelegt. Beim [Vertrag](docs/design/reminders/cost.png) entfernte `39,9x` den bisherigen Betrag von 39,90 € ohne Warnung. Alle gewählten Zeilen und Beträge vor Speicherung validieren, Fehler am Feld erklären, Entwurf bewahren. [Mobil](docs/design/reminders/small.png) und [quer](docs/design/reminders/landscape.png) Titel und Termin vor die Objektwahl setzen. [Löschen](docs/design/reminders/delete.png) öffnete zwei Dialoge. Stattdessen eine Bestätigung mit Auswirkung, bei [Objektlöschung](docs/design/reminders/objectDelete.png) inklusive Anzahl betroffener Fristen.
6. **RM6 · Widgets und Einstieg.** [Tablet](docs/design/reminders/widgets.png) und [Telefon](docs/design/reminders/widgetsPhone.png): S meldet „4 bald dran“ ohne Objekt und Datum, M zeigt teils nur „W…“, T verliert den ersten Titel ganz, L lässt unter gekürzten Zeilen viel Platz. Tipp auf Zahnreinigung in L und Öffnen des [Kalendertermins](docs/design/reminders/calendar.png) führten zum [Listenanfang](docs/design/reminders/calLanding.png) ohne Fokus. Empfehlung: S zeigt die nächste konkrete Frist, M/T/L so viele vollständige Einträge wie hineinpassen plus Restzahl. Bei Platzmangel Angaben stapeln, Zähler nachordnen. Gleiche Sortierung wie in der Wapp. Stabile Frist-ID aus Widget, Kalender und Banner übernehmen, Zeile fokussieren, ungültiges Ziel melden und nie automatisch abschließen.

**Messumfang.** 768 Geometrieproben: Liste, Editor und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN mit denselben deutschen Testtiteln. In allen 256 Listenproben mindestens ein zu kleiner Titel-, Abschluss- und Bearbeitungsknopf; auf 390 × 844 in Wally hell 19, 36 und 36 px Höhe. Editorchips dort 42 px. Mindestens ein gekürzter Zeilentext: S 152/256, M/T/L jeweils 256/256. Das misst Textkürzung, nicht Seitenüberlauf. Tageswechsel simuliert; keine echte Spracheingabe, kein Live-Sync, kein Android-Gerät.

### Entwürfe und Entscheidung

![A nach Frist, B nach Objekt, rechts Folgedatum, Banner und unvollständige Einrichtung](docs/design/reminders/vergleich.png)

**A – Empfehlung:** Fristen zuerst. Die Familie sieht sofort, was heute zählt. **B – Alternative:** Objektakten zuerst. Das erleichtert die Vorbereitung eines Werkstattbesuchs, braucht aber mehr Platz für spätere Termine. Beide nutzen die vorhandenen Ansichten, keine zusätzliche Startoption.

![Entwurf A auf dem Tablet und Anordnung der Inhalte in S, M, T und L](docs/design/reminders/tabletA.png)

**Entscheidung:** Variante A „Fristen zuerst“ und RM1–RM6 freigegeben und lokal umgesetzt.

### Nachprüfung Reminder

<a href="docs/design/reminders/afterTablet.png"><img src="docs/design/reminders/afterTablet.png" width="70%" alt="Fristen nach Dringlichkeit, daneben der Ausblick"></a>
<a href="docs/design/reminders/afterPhone.png"><img src="docs/design/reminders/afterPhone.png" width="24%" alt="Mobil ist nur die überfällige Gasprüfung aufgeklappt"></a>

**RM1 und RM2.** Überfällig, heute und im Vorlauf sind getrennt. Nur die offene Frist zeigt die Abschlussaktion. Im [Abschlussdialog](docs/design/reminders/afterConfirm.png) ließ sich der vorgeschlagene 22.12.2028 auf den 01.12.2028 ändern, nicht auf heute. [Rückgängig](docs/design/reminders/afterDone.png) stellte den 20.12.2026 wieder her. Einmalige Fristen enden beim Abschluss. Der [Verlauf](docs/design/reminders/afterHistory.png) bleibt lesbar, alte Einträge ohne Nachweis bieten keine Rücknahme. Regressionstests decken Neuladen, Doppelabschluss am selben Tag, veraltete Entwürfe und Rücknahme nach Bearbeitung ab.

**RM3.** Der [einzelne Hinweis](docs/design/reminders/afterBanner.png) nennt die nächste frühestmögliche Anzeige. Die zurückgestellte Gasprüfung erschien [am Folgetag](docs/design/reminders/afterTomorrow.png) ohne Neuladen. „Frist prüfen“ öffnete den [heutigen TÜV](docs/design/reminders/afterBannerOpen.png) ohne weiteres Banner und ohne den TÜV zurückzustellen. Nach Verlassen darf eine ungeklärte Frist deshalb wieder erscheinen.

**RM4.** [Liste](docs/design/reminders/afterFilter.png) und [Objekte](docs/design/reminders/afterObjects.png) folgen der Personenauswahl. Für ausgeschlossene Zuordnungen gibt es eine [explizite Neuzuordnung](docs/design/reminders/afterAssign.png). Kalender und Sprachsuche wurden mit eingeschränktem Teilnehmerkreis getestet. „TÜV“ allein trifft bei zwei Fahrzeugen keine Auswahl. Die Sprachsteuerung fordert vor dem Abschluss eine Bestätigung mit Objekt, Frist und ggf. Folgedatum an. Erst ein erneuter Aufruf für unveränderte Einträge nach weiterer Nutzereingabe kann buchen.

**RM5.** Vom [Leerzustand](docs/design/reminders/afterEmpty.png) geht es direkt zum eigenen Objekt. Ein [fehlendes Datum](docs/design/reminders/afterMissing.png) sperrt die gesamte Auswahl. Im [Editor](docs/design/reminders/afterEditor.png) stehen Titel und Termin zuerst. [39,9x](docs/design/reminders/afterCost.png) ließ sich nicht speichern, der korrigierte Betrag schon. [Löschen](docs/design/reminders/afterDelete.png) verwendet nur einen Dialog.

**RM6.** [Tablet](docs/design/reminders/afterWidgets.png) und [Telefon](docs/design/reminders/afterWidgetsPhone.png) zeigen konkrete Fristen und die Zahl der übrigen Einträge. S, M, T und L öffneten die gewählte Zeile. [Mobil](docs/design/reminders/afterLanding.png) und aus dem [Kalender](docs/design/reminders/afterCalendar.png) öffnete sich die Zahnreinigung statt der ersten Frist.

**Nachweis und Grenzen.** 768 Geometrieproben wie im Ausgangsstand. Bei den geprüften Tasten keine Unterschreitung von 44 px, bei den geprüften Widgetzeilen und Testtiteln kein gemessener Überlauf. Auf 390 × 844 waren die erste Titelzeile 64 px, Abschluss, Bearbeiten und Editorchips je 44 px hoch. `npm run check` (896 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Offen: echtes Android-Gerät, tatsächlicher Sprachdialog einschließlich Ablehnung und paralleler Live-Sync. Vor Gerätefreigabe dieselbe Frist auf zwei Geräten offline abschließen, synchronisieren und Folgedatum, Verlauf und Rücknahme gemeinsam prüfen. Die lokale Tagessperre verhindert diesen Konflikt nicht.

## 12 Haustiere

**Ziel.** Beim Wechsel zwischen zwei Familienmitgliedern muss sofort klar sein: Hat Luna ihr Abendfutter schon bekommen? Was fehlt noch für Bruno und Pico? Am Telefon soll die Tierarztpraxis erreichbar sein, ohne eine Akte bearbeiten zu müssen.

**Ist-Zustand.** Lokaler Produktionsbuild auf `e482be8`, isoliertes Chrome-Profil ohne externe Anfragen. Wally hell, reduzierte Bewegung, 22.12.2026 um 17:15 Uhr. Vier fiktive Personen, drei Tiere, sechs Aufgaben und ein Abschluss vom Vortag.

<a href="docs/design/pets/tablet.png"><img src="docs/design/pets/tablet.png" width="70%" alt="Tablet: fünf gleich betonte Erledigt-Aktionen und rechts Tierakten und Verlauf"></a>
<a href="docs/design/pets/phone.png"><img src="docs/design/pets/phone.png" width="24%" alt="Telefon: der Tierfilter bricht um, Picos Wasser ist unterhalb des sichtbaren Bereichs"></a>

**Erster Eindruck.** Die Tierarten erkennt man sofort. Aber „Jetzt kümmern · 5“ umfasst eine überfällige Aufgabe, drei heutige und eine Jahreskontrolle in sechs Tagen. Auf dem Telefon bleiben genau die beiden gleich benannten Fütterungen nebeneinander im Blickfeld, während Picos Wasser fehlt.

**Beibehalten:** Tierartsymbole, Namen, artspezifische Angaben und Pflegevorschläge. **Optimieren:** Tagesüberblick, Filter, Lesbarkeit und Touch-Ziele. **Überdenken:** zweite Buchung, historische Rücknahme und still verlorene Vorlagen. **Potenzial:** ein sichtbarer Tagesnachweis statt eines flüchtigen Hinweises. **Übergreifend:** gleiche Reihenfolge und eindeutige Zuordnung in Liste, Akte, Widget, Kalender und Sprache.

**Bewertung vor Umsetzung.** Orientierung **3** – Tiere klar, Dringlichkeit vermischt. Fokus **2** – fünf gleich starke Aktionen. Einfachheit **3** – gute Vorlagen, fehlende Prüfung. Eigenständigkeit **4** – passende Tierakten und Symbole. Konsistenz **2** – Zähler, Zuständigkeiten und Reihenfolge widersprechen sich. Raumnutzung **2** – verdeckte Aufgaben trotz freier Widgetfläche. Interaktion **2** – kleine Ziele und riskante Rücknahme. Ästhetik **3** – freundliche Figuren, viele konkurrierende Rahmen und Verläufe.

### Befunde, Funktionsrisiken und Empfehlungen

1. **HT1 · Tagespflege.** Überfällig und heute zählen zusammen vier, Vorlauf und spätere Termine separat zeigen. Eine offene Zeile mit der Hauptaktion im Stilakzent, sonst Tier, Aufgabe, Zuständigkeit und Zeitpunkt. Tierfarbe nur am harmonisierten Symbol. Zeile per Tipp oder Tastatur öffnen und wieder schließen; Bearbeiten getrennt halten. Tablet mit Akten rechts, mobil kompakte Liste. [Luna-Filter](docs/design/pets/filter.png): zwei Karten, Tab weiterhin fünf, fremde Akten rechts. Auswahl und Zähler synchronisieren, Filter beim Wechsel behalten, leere Auswahl erklären. Ziele mindestens 44 × 44 px.
2. **HT2 · Abschluss und Übergabe – hohe Priorität.** Nach [Lunas Fütterung](docs/design/pets/done.png) ließ sich der morgige Eintrag sofort erneut buchen. [Zwei Protokolle am 22.12.](docs/design/pets/history.png), nicht zwei Tage Fortschreibung. Die älteste Rücknahme setzte den 23. auf den [21.12.](docs/design/pets/undo.png) zurück. Pro Aufgabe und Tag nur eine Buchung, getrennte Aufgaben für Morgen- und Abendfütterung weiter erlauben. Heute erledigt mit Zeitpunkt und nächstem Termin zeigen; Zuständigkeit ist kein Nachweis der ausführenden Person. Vorzeitigen Abschluss und Einmaltermin ausdrücklich bestätigen. Nur letzten unveränderten Abschluss zurücknehmen, ältere Einträge lesbar lassen. Konflikte nach parallelen Offline-Buchungen auf zwei Geräten separat prüfen.
3. **HT3 · Anlegen und Löschen – hohe Priorität.** Vom [Leerzustand](docs/design/pets/empty.png) zum [Hund](docs/design/pets/dog.png): bei angehaktem Vorschlag [Datum entfernt](docs/design/pets/missing.png). Erfolgsmeldung für drei Aufgaben, Wurmkur mit [1. Januar 1900](docs/design/pets/saved.png); [nach Neuladen](docs/design/pets/restart.png) nur noch zwei. Titel und echte Kalenderdaten aller gewählten Zeilen vor dem gemeinsamen Speichern prüfen, Fehler am Feld, Entwurf erhalten. Tier ohne Aufgaben bewusst zulassen. Eigenes Tier vor Beispielen anbieten. Aufgabe löschen entfernte sofort eine von sechs, [Tier löschen](docs/design/pets/deletePet.png) öffnete zwei Dialoge. Jeweils eine Bestätigung mit Folgen und Rückweg in den Entwurf. Im [Querformat](docs/design/pets/landscape.png) Fußaktionen erreichbar halten.
4. **HT4 · Tierakten und Kontakte.** [Tablet](docs/design/pets/profiles.png) und [Telefon](docs/design/pets/profilePhone.png): Bruno zeigt Chip und Police offen, Lunas gespeicherte Telefonnummer ohne Praxisnamen fehlt. Die Übersicht braucht Tierporträt, nächste Pflege und Kontakt statt Kennnummern. Telefonnummer auch ohne Praxisnamen anzeigen, Anruf nur auf bewussten Tipp. Kennnummern, Policen und Notizen erst in der einzelnen Akte aufdecken. Das reduziert Einblicke, ist aber keine Zugriffssperre. Zurück zur vorherigen Auswahl.
5. **HT5 · Zuständigkeit und Sprache – hohe Priorität.** [Editor](docs/design/pets/editor.png) zeigt „Alle“, die Karte erbt Mia von Bruno. Vererbung ausdrücklich benennen, Personenwahl im Kopf und `PersonPicker` im Editor. Die [Einstellungen](docs/design/pets/settings.png) bieten bislang nur den Kalender. Ein im Testprofil gesetzter [Teilnehmerkreis nur für Mia](docs/design/pets/scope.png) schränkt die Ansicht nicht ein. Optionalen Kreis wie bei Reminder anbieten und in Akten, Pflege, Verlauf, Widgets, Kalender und Sprache anwenden. Ausgeschlossene Zuordnungen bewusst neu vergeben, nicht still dem Haushalt zuschlagen. Codebefund: `findPetCareTaskByQuery` nimmt bei „Abendfütterung“ den ersten exakten Titeltreffer. Bei Mehrdeutigkeit nach dem Tier fragen, bei Widerspruch nichts buchen.
6. **HT6 · Widgets und Direkteinstieg.** [Tablet](docs/design/pets/widgets.png) und [Telefon](docs/design/pets/widgetsPhone.png): S nennt „5 bald fällig“ trotz Verzug. M kürzt auf „Br…“, T verliert den ersten Titel vollständig. Bei Gleichstand steht Pico im Widget vor Bruno, in der Liste dahinter. Picos Wasser öffnete aus [Widget](docs/design/pets/landing.png) und [Kalender](docs/design/pets/calendar.png) den [Listenanfang](docs/design/pets/calLanding.png). S zeigt die erste Aufgabe, M/T/L stapeln vollständige Zeilen nach Platz mit Restzahl. Keine Avatar-Ringe. Gleiche Sortierung, gezielter Einstieg per Aufgaben-ID mit Fokus, ungültige Ziele melden. Kein automatisches Abhaken.

**Messumfang.** 768 Proben: Liste, Editor und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN mit gleichen deutschen Testtiteln. In jeder Listenprobe unterschritten Titel, Erledigt, Bearbeiten und Filter die Zielgröße, in jeder Editorprobe die Auswahlchips. Auf 390 × 844 in Wally hell: 19, 36, 36, 42 und 42 px Höhe. Mindestens ein gekürzter Widgettitel in S 252/256, M und T je 256/256, L 210/256. Gemessen wurde Textbreite, nicht Seitenüberlauf. Kein echter Sprachdialog, Live-Sync oder Android-Gerät.

### Entwürfe und Entscheidung

![Tagesliste und Tiergruppen mit denselben Aufgaben, daneben Tagesnachweis und Datumsfehler](docs/design/pets/vergleich.png)

**A – Empfehlung:** Tagesliste zuerst. Alle vier jetzt relevanten Aufgaben sind gemeinsam sichtbar, die Tierakte bleibt für Details erreichbar. **B:** Nach Tier gruppieren. Praktisch, wenn eine Person ein Tier komplett versorgt; bei mehreren Tieren muss die Familie dringende Aufgaben über mehrere Gruppen hinweg suchen. Keine zusätzliche Startoption.

![Entwurf A mit Tierakten am Wand-Tablet und den vier Widgetgrößen](docs/design/pets/tabletA.png)

**Entscheidung:** Variante A „Tagesliste zuerst“ und HT1–HT6 freigegeben und lokal umgesetzt.

### Nachprüfung Haustiere

<a href="docs/design/pets/afterTablet.png"><img src="docs/design/pets/afterTablet.png" width="70%" alt="Tagesliste neben den drei Tierakten mit nur einer offenen Aktion"></a>
<a href="docs/design/pets/afterPhone.png"><img src="docs/design/pets/afterPhone.png" width="24%" alt="Brunos Krallen, beide Fütterungen und Picos Wasser auf einen Blick"></a>

**HT1.** Alle vier heute relevanten Aufgaben sind bei 390 × 844 sichtbar. Die Jahreskontrolle zählt zum Vorlauf. Der [Luna-Filter](docs/design/pets/afterFilter.png) zeigt eine heutige Aufgabe und eine Akte. 30 Aufgaben mit langen Titeln auf 360 px ohne horizontalen Listenüberlauf. Aus der rechten Spalte öffnete sich Picos Akte mit Fokus, von dort gezielt „Wasser wechseln“.

**HT2.** [Heute erledigt](docs/design/pets/afterDone.png) zeigte Lunas Fütterung um 17:15, Ben als zuständig und den nächsten Termin am 23.12. Kein zweiter Haken für morgen. Im [Verlauf](docs/design/pets/afterHistory.png) war nur die aktuelle Buchung umkehrbar. Rücknahme stellte den 22.12. wieder her. Die [einmalige Jahreskontrolle](docs/design/pets/afterConfirm.png) endete nach Bestätigung. Beim simulierten Tageswechsel kehrte die App nach Inaktivität zum Dashboard zurück. Picos Wasser war am 23.12. ohne Neuladen wieder buchbar.

**HT3.** Im [Leerzustand](docs/design/pets/afterEmpty.png) kommt das eigene Tier zuerst. [Fehlendes Datum](docs/design/pets/afterMissing.png) sperrte Speichern. Nach Korrektur blieben [alle drei Aufgaben](docs/design/pets/afterRestart.png) beim Neuladen erhalten. Bewusstes Abwählen aller Vorschläge legte nur die Akte an. [Aufgabe](docs/design/pets/afterDeleteTask.png) und [Tier](docs/design/pets/afterDeletePet.png) haben eine einzelne Löschbestätigung. Nach Abbruch blieb der geänderte Titel erhalten. Die [Fußaktionen im Querformat](docs/design/pets/afterLandscape.png) bleiben beim Scrollen sichtbar.

**HT4 und HT5.** [Tierakten](docs/design/pets/afterProfiles.png) zeigen die Nummer auch ohne Praxisnamen. Chip und Police stehen in den [aufgeklappten Details](docs/design/pets/afterProfilePhone.png). Der [Editor](docs/design/pets/afterEditor.png) nennt die geerbte Person. Bei [Ben](docs/design/pets/afterPerson.png) blieb nur Lunas Akte. [Teilnehmerkreis](docs/design/pets/afterSettings.png) auf Mia beschränkt: [nur Bruno](docs/design/pets/afterScope.png) in Pflege und Widget, danach Luna über [Neuzuordnung](docs/design/pets/afterAssign.png) an Mia vergeben. Automatisierte Tests prüfen mehrdeutige Fütterungen, widersprüchliche Namen und ausgeschlossene Aufgaben. Sprachabschlüsse vor Fälligkeit und Einmalaufgaben werden zur Bestätigung in die Wapp geleitet.

**HT6.** [Tablet](docs/design/pets/afterWidgets.png) und [Telefon](docs/design/pets/afterWidgetsPhone.png) zeigen konkrete Aufgaben und Restzahlen. Die jeweils letzte sichtbare Zeile in S/M/T/L fokussierte auf dem Tablet Brunos Krallen, Lunas Fütterung, Picos Wasser und Lunas Jahreskontrolle. Auch der [Kalender](docs/design/pets/afterCalLanding.png) fokussierte Picos Wasser. Ohne Aufgaben führte das Widget zu den Akten, ohne Tiere zur Einrichtung.

**Nachweis und Grenzen.** 768 Geometrieproben wie zuvor. Keine gemessenen Unterschreitungen bei den geprüften Tasten oder Überläufe der geprüften Widgettexte und Zeilen. Auf 390 × 844: Titelbereich 67 px, Abschluss, Bearbeiten, Filter und Editorchips je 44 px. Gemeinsame Widgetdarstellung auch mit der Reminder-Matrix in DE/EN nachgeprüft. `npm run check` (899 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Keine Garantie für beliebig lange Widgettitel. Offen: Android-Gerät einschließlich Telefonübergabe, echter Sprachdialog und Live-Sync. Auf zwei Geräten denselben Durchgang offline buchen, synchronisieren, Verlauf und nächste Fälligkeit vergleichen. Die lokale Sperre kann parallele Offline-Buchungen nicht verhindern. Bereits vor der Korrektur verlorene Vorschläge werden nicht rekonstruiert.

## 14 Ausgaben

**Ziel.** Lea sieht am Wand-Tablet, an wen sie ihren Anteil zahlt. Mia kann am Telefon eine Teilzahlung eintragen und vor dem Speichern prüfen, was danach offen bleibt. Taschengeld und Bonus sind davon unabhängige Beträge.

**Ist-Zustand.** Lokaler Produktionsbuild, Arbeitsbaum auf `e482be8`, isoliertes Chrome-Profil ohne externe Anfragen, Wally hell, reduzierte Bewegung, 22.12.2026 um 12:45 Uhr. Mia hat 90 € für drei Personen ausgelegt, Ben 48 € für die Reise zu zweit. Lea erhält heute 5 € und 2,50 € Bonus, Ben am Freitag 10 €.

<a href="docs/design/finance/tablet.png"><img src="docs/design/finance/tablet.png" width="70%" alt="Tablet mit zwei getrennten Gruppen und Saldenbalken"></a>
<a href="docs/design/finance/phone.png"><img src="docs/design/finance/phone.png" width="24%" alt="Telefon: Bearbeiten bricht um, die zweite Bilanz ist nicht sichtbar"></a>

**Erster Eindruck.** Die Gruppen sind sofort erkennbar. Aus „90,00 €“, drei Salden und drei Balken muss man selbst ableiten, dass Ben und Lea je 30 € an Mia zahlen können. Im Urlaub läuft die Zahlung in Gegenrichtung. Die Balken sind je Gruppe anders skaliert und zeigen keinen Fortschritt.

**Bewertung des Ausgangszustands.** Orientierung 3/5 (Gruppen klar, Richtung indirekt), Fokus 2/5 (Gruppe anlegen konkurriert mit Buchen), Einfachheit 3/5 (wenige Felder, keine Anteilsvorschau), Eigenständigkeit 3/5 (Gruppensymbole helfen, Balken kaum), Konsistenz 2/5 (Filter und Vorschlag widersprechen sich), Raumnutzung 2/5 (Umbruch und doppelte Auszahlungskarte), Interaktion 2/5 (kleine Ziele und ungeprüfte Überzahlung), Ästhetik 3/5 (ruhige Flächen, viele gleich gewichtete Akzente).

**Beibehalten:** getrennte Gruppen, Centrechnung, Verlauf und Funktionsreihenfolge. **Optimieren:** Aktionen und Rückkehr. **Überdenken:** automatische Vorauswahl und doppelte Auszahlung. **Potenzial:** den Restbetrag bereits vor dem Buchen zeigen. **Übergreifend:** Einstellungen müssen auch auf Dashboard und Kalender gelten.

### Befunde, Risiken und Gegenmaßnahmen

1. **AU1 · Gruppenübersicht.** Letzte Ausgabe mit Zahler und Betrag, darunter Ausgleichsvorschläge oder „Ausgeglichen“. Keine Verrechnung zwischen Gruppen. Salden und Verwaltung in Details, „+ Ausgabe“ direkt an der Gruppe. [Leerzustand](docs/design/finance/empty.png) mit direktem Einstieg in die [Gruppenerstellung](docs/design/finance/newGroup.png). Alle Aktionen mindestens 44 × 44 px; die vier Gruppenaktionen sind am Telefon nur 36 px hoch.
2. **AU2 · Ausgleich – hohe Priorität.** [Nur Lea](docs/design/finance/filter.png) zeigte −30 €, [Ausgleichen](docs/design/finance/proposal.png) wählte aber Ben → Mia. 40 € statt 30 € wurden für Ben gespeichert; [Leas Saldo](docs/design/finance/over.png) blieb unverändert. Vorschläge aus der vollständigen Gruppe berechnen, danach auf beteiligte Personen filtern. Genau das gewählte Paar übernehmen, Teilbetrag und Restsaldo zeigen. Überzahlung oder Richtungswechsel ausdrücklich bestätigen, bei geändertem Stand neu prüfen. Nur protokollieren, kein Geld transferieren.
3. **AU3 · Aufteilung und Verlauf – hohe Priorität.** Nach Beschränkung der Gruppe auf Mia und Ben blieb [Lea vorausgewählt](docs/design/finance/former.png), weil sie im Altbeleg vorkommt. Für neue Ausgaben nur aktuelle Gruppenmitglieder vorwählen, alte Belege unverändert lesbar halten. Im [Editor](docs/design/finance/editor.png) die Centverteilung vorab zeigen: bei 10 € für drei Personen 3,34 / 3,33 / 3,33 €. Nach Bearbeiten und Abbrechen zurück zum [Verlauf](docs/design/finance/history.png) statt zum Listenanfang.
4. **AU4 · Taschengeld und Bonus.** [Leas 7,50 €](docs/design/finance/allow.png) sind zweimal buchbar dargestellt. Ein Tipp erfasste 5 € und den Bonus korrekt; [danach](docs/design/finance/paid.png) steht „Auszahlen“ für Ben drei Tage vor Fälligkeit bereit. Eine Zeile je Person mit Gesamtbetrag, Bestandteilen und Termin, nur heute Fälliges und Überfälliges zählen. Vorzeitige Erfassung bestätigen. [Zeitachse](docs/design/finance/timeline.png) erhalten. Codebefund: × löscht einen offenen Bonus sofort. Löschen bestätigen, Auszahlung und Rücknahme an die tatsächlich gezeigten Einträge binden.
5. **AU5 · Teilnehmer und Abschalten – hohe Priorität.** [Nur Ben eingestellt](docs/design/finance/settings.png), dennoch blieb [Leas Auszahlung verfügbar](docs/design/finance/scope.png). Bei [deaktiviertem Taschengeld](docs/design/finance/disabled.png) zeigten [Dashboard](docs/design/finance/off.png) und [Kalender](docs/design/finance/calendar.png) weiterhin die Pläne. Einstellung eindeutig auf Taschengeld und Bonus beziehen, in Liste, Zählern, Verlauf und Einstiegen anwenden. Deaktivierte Funktion auch bei Sprachnavigation respektieren. Keine historischen Buchungen löschen oder Gruppenanteile neu berechnen.
6. **AU6 · Widgets S/M/L.** [Tablet](docs/design/finance/widgets.png) und [Telefon](docs/design/finance/widgetsPhone.png): S zeigt „!“ und 7,50 €, M/L betonen 5 € plus separatem Bonus. Tipp auf Lea öffnete die [Gruppen](docs/design/finance/landing.png). [Bonus ohne Plan](docs/design/finance/bonus.png): S meldet 0 € Gesamtausgaben, M/L bleiben unter dem Kopf leer. **Risiko:** Bei einer simulierten ausgelassenen Splid-Buchung zeigen [alle Größen](docs/design/finance/partial.png) 90 € als Gesamtausgaben, obwohl die [Gruppe](docs/design/finance/partialGroup.png) ausdrücklich warnt. Unvollständige Summen nicht als Gesamtstand ausgeben. S zeigt die dringlichste Position, M danach einen Ausgleich, L weitere Zeilen nach Platz. Einheitliche Endbeträge, gezielt zur Person oder Gruppe, nie direkt buchen.

**Messumfang.** Gruppen, Editor und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN. In 256/256 Gruppenproben mindestens eine zu kleine Aktion. In 76/256 Dashboardproben war mindestens eine Widgetliste höher als der verfügbare Listenbereich, in 92/256 Editorproben war vertikales Scrollen nötig. Das allein belegt keine unerreichbaren Inhalte. Keine echte Splid-Verbindung, Sprachaufnahme, Android- oder parallele Sync-Abnahme.

### Entwürfe und Entscheidung

![A Zahlungswege und B Personensalden, daneben Teilzahlung und Taschengeld](docs/design/finance/vergleich.png)

**A – Empfehlung:** Zahlungswege zuerst. Lea wählt ihre Zeile und sieht bei 20 € Teilzahlung sofort die verbleibenden 10 €. **B:** Personensalden zuerst. Gut zum Prüfen der eigenen Bilanz, die Gegenperson erscheint erst im nächsten Schritt. Keine weitere Startoption.

![Entwurf A am Wand-Tablet mit den drei Widgetgrößen](docs/design/finance/tabletA.png)

**Entscheidung:** Variante A „Zahlungswege“ und AU1–AU6 freigegeben und lokal umgesetzt.

### Nachprüfung Ausgaben

<a href="docs/design/finance/afterTablet.png"><img src="docs/design/finance/afterTablet.png" width="70%" alt="Tablet: Haushalt und Winterurlaub nebeneinander mit getrennten Zahlungswegen"></a>
<a href="docs/design/finance/afterPhone.png"><img src="docs/design/finance/afterPhone.png" width="24%" alt="Telefon: beide Gruppen und alle drei Zahlungsvorschläge ohne Scrollen"></a>

**AU1.** Im selben Szenario sind beide Gruppen auf 390 × 844 vollständig sichtbar. Auf dem Tablet stehen sie nebeneinander, damit Namen und Beträge näher beieinander bleiben. [Salden und Verwaltung](docs/design/finance/afterDetails.png) lassen sich aufklappen. Beim Löschen einer Gruppe war nur ein Dialog offen, Abbruch kehrte zum Editor zurück. Im [Leerzustand](docs/design/finance/afterEmpty.png) öffnete die Aktion direkt die Gruppenerstellung.

**AU2.** [Leas Filter](docs/design/finance/afterFilter.png) zeigte nur Lea → Mia. Bei 40 € erschien die [Warnung](docs/design/finance/afterWarning.png). Abbruch behielt die Eingabe. [20 € Teilzahlung](docs/design/finance/afterPart.png) wurden für Lea an Mia gespeichert, [10 € blieben offen](docs/design/finance/afterBalance.png). Bei einer simulierten Änderung des Belegs von 90 auf 120 € über ein Storage-Ereignis wies der Editor das [veraltete Speichern](docs/design/finance/afterStale.png) ab. Es blieben zwei Belege. Die Wapp erfasst Zahlungen, sie überweist kein Geld.

**AU3.** [Brot für 10 €](docs/design/finance/afterEditor.png) ergab vor dem Speichern 3,34 / 3,33 / 3,33 €. Bearbeiten und Escape führten zurück zum [Verlauf](docs/design/finance/afterHistory.png). Nach Einschränkung auf Mia und Ben war Lea trotz Altbeleg nicht mehr in der [neuen Ausgabe](docs/design/finance/afterFormer.png) ausgewählt.

**AU4.** [Taschengeld](docs/design/finance/afterAllow.png) zählt eine fällige Person statt zwei. Leas [Auszahlung](docs/design/finance/afterPaid.png) erfasste 5 € und 2,50 € Bonus gemeinsam, Rückgängig öffnete beide wieder. [Vorzeitige Erfassung für Ben](docs/design/finance/afterEarly.png) und [Bonus löschen](docs/design/finance/afterRemove.png) verlangen Bestätigung. Geänderte Auszahlungs- oder Bonusdaten verhindern eine veraltete Rücknahme.

**AU5.** Bei [Teilnahme nur für Ben](docs/design/finance/afterSettings.png) blieben [Liste](docs/design/finance/afterScope.png) und [Verlauf](docs/design/finance/afterTimeline.png) auf ihn beschränkt. Bei abgeschaltetem Taschengeld verschwanden die Pläne aus [Widgets](docs/design/finance/afterOff.png) und [Kalender](docs/design/finance/afterCalendar.png), die Gruppenschulden blieben erhalten. Mit aktiver Funktion fokussierte „Ausgaben öffnen“ aus Leas Kalendertermin [ihren Plan](docs/design/finance/afterCalLanding.png).

**AU6.** [Tablet](docs/design/finance/afterWidgets.png) und [Telefon](docs/design/finance/afterWidgetsPhone.png): S/M/L zeigen für Lea einheitlich 7,50 €. M ergänzt Ben → Mia, L zeigt beide Gruppen und Bens nächsten Termin. Direkteinstieg zu [Lea](docs/design/finance/afterLanding.png) und [Winterurlaub](docs/design/finance/afterTarget.png) ohne Buchung. [Bonus ohne Plan](docs/design/finance/afterBonus.png) zeigte in allen Größen 2,50 € und führte zur Bonuszeile. Bei [unvollständigem Splid-Stand](docs/design/finance/afterPartial.png) erschien die Warnung statt der vermeintlichen Gesamtsumme.

**Nachweis und Grenzen.** 768 Geometrieproben wie zuvor. Keine gemessenen Unterschreitungen der 44 px bei sichtbaren Gruppenaktionen, Zahlungszeilen, Personenchips und Widgetzeilen. Keine gemessenen Überläufe der geprüften Widgetlisten und Texte. In 92/256 Editorproben weiterhin vertikales Scrollen. `npm run check` (902 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Offen: Android-Gerät und System-Zurück, echter Sprachdialog, echter Splid-Abgleich und paralleler Familien-Sync. Die lokale Prüfung erkennt bereits eingetroffene Änderungen, nicht gleichzeitige Offline-Buchungen auf zwei Geräten.

## 16 · Gesundheit

**Ausgangslage · A und GE1–GE6 freigegeben.** Die [Profilwahl](docs/design/health/gatePhone.png) und die [Gesundheitswidgets](docs/design/health/widgets.png) zeigen vor der Auswahl keine medizinischen Angaben. Im [Kalenderdetail](docs/design/health/event.png) stehen dagegen Name, Anlass, Praxis und Privatnotiz. In der [Dashboard-Agenda](docs/design/health/agenda.png) erscheint Mias Sprechstunde sogar neben den auf Ben eingeschränkten Widgets. Alle Beispiele sind fiktiv.

**[A/B im Vergleich](docs/design/health/vergleich.png) · [Tablet und Widgets S/M/T/L](docs/design/health/tabletA.png).** Empfehlung A: Nach der Profilwahl steht eine dokumentierte starke Allergie knapp über dem heutigen Termin. Ohne solchen Hinweis beginnt A direkt mit dem Termin. B stellt immer den Tagesplan voran, verschiebt den Hinweis aber bei vielen offenen Einträgen aus dem Blickfeld. Die Bilder sind Entwürfe, keine Nachprüfung.

| Vorschlag | Risiko und Gegenmaßnahme |
| --- | --- |
| GE1 · Kalender und Agenda · kritisch | Bereits bei der Übergabe an den Kalender nur „Privater Termin“ und Zeit ausgeben, ohne Person, Fachrichtung, Ort oder Notiz. Zum Öffnen Profil wählen. Kalender aus bedeutet kein Eintrag. Auch ein neutraler Zeitblock verrät die Belegung. |
| GE2 · Teilnehmer und Sprache · kritisch | Teilnehmerkreis und aktive Bereiche in Akte, Kalender, Widgets und Sprachantworten einheitlich prüfen. Veraltete IDs dürfen den Kreis nicht auf alle erweitern. Vor der Profilwahl keine medizinischen Auskünfte, auch nicht bei Namensnennung. Die Profilwahl ist kein Zugriffsschutz. |
| GE3 · Impfpass · kritisch | [Auffrischen](docs/design/health/boost.png) mit bisherigem Enddatum, aber ohne Intervall erzeugte zehn weitere Jahre. Ein fehlendes Datum erscheint teils als „Dauerhafter Schutz“. Stattdessen Datum und Erinnerung vor dem Speichern prüfen, fehlende Folgeangaben offenlassen. Bestehende Daten nicht still umdatieren. |
| GE4 · Vorsorge und Termine | Abschlussdatum und nächste Erinnerung vor Bestätigung zeigen. Das hinterlegte Intervall beibehalten: [zwölf Monate](docs/design/health/completed.png) waren im Test korrekt konfiguriert. Auch andere Intervalle und Monatsenden nachprüfen. Vergangene offene Termine als „Status klären“ kennzeichnen, nicht automatisch erledigen. |
| GE5 · Persönliche Akte | [Heute](docs/design/health/phone.png) vor Archiv und ausführlichen Stammdaten zeigen. Erledigtes im Verlauf erhalten. Kontakte direkt erreichbar machen, „Akte schließen“ führt zur diskreten Profilwahl. |
| GE6 · Smartphone und Widgets | [Zerhackte Termintitel](docs/design/health/appointmentsPhone.png) durch Status in eigener Zeile entlasten. Lange Namen begrenzen, vollständige Namen zugänglich halten, mindestens 44 × 44 px je Aktion. Auch bei wenig Platz alle zugelassenen Profile erreichbar halten. |

**Prüfumfang.** 1.024 lokale Geometrieproben: acht Formate, acht Stile, hell/dunkel, DE/EN, jeweils Übersicht, Termine, Impfpass und Widgets. Nach Freigabe dieselben Fälle wiederholen, besonders bei [deaktivierten Bereichen](docs/design/health/settings.png), Teilnehmerwechsel und ausgeschaltetem Kalender. Sprachlogik nur im Code beurteilt; echter Sprachdialog, Android-Gerät und paralleler Familien-Sync offen.

### Nachprüfung Gesundheit

- **GE1–GE2.** Der [Kalenderdialog](docs/design/health/eventAfter.png) zeigt nur „Privater Termin“ und Zeit. Der Einstieg führt zur Profilwahl. Bei Beschränkung auf Ben, veralteter Teilnehmer-ID oder deaktivierten Bereichen erschien Mias Termin weder im Kalender noch in der Dashboard-Agenda. Der ausgeschaltete Kalender ist zusätzlich im Provider-Test abgedeckt. Der Sprachfilter akzeptiert nur die geöffnete, zugelassene Akte; abweichende oder mehrdeutige Namen geben keine Details frei.
- **GE3–GE4.** [Auffrischung](docs/design/health/boostAfter.png) erst nach Speichern übernommen. Ohne Intervall blieb der [Folgetermin leer](docs/design/health/vaccinesAfter.png). Bestehende, früher errechnete Fristen müssen mit den Unterlagen abgeglichen werden. [Vorsorge](docs/design/health/checkupAfter.png) abgebrochen und unverändert wiedergefunden, danach bestätigt: 22.12.2026 → 22.12.2027. Drei Monate ab 30. November und sechs Monate separat getestet.
- **GE5–GE6.** [Tablet](docs/design/health/tabletAfter.png), [Smartphone](docs/design/health/phoneAfter.png), [Termine mit Verlauf](docs/design/health/appointmentsAfter.png) und [Widgets](docs/design/health/widgetsAfter.png). Starker Hinweis und heutiger Termin im Blick, Profil schließen und alle fünf Personen über die Widget-Profilwahl erreichbar. 1.024 Geometrieproben wiederholt: keine gemessenen horizontalen Überläufe oder zu kleinen geprüften Aktionen. Der heutige Testtermin blieb auch im kurzen Querformat sichtbar.

`npm run check` (905 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Die Profilwahl verhindert versehentliches Anzeigen, ersetzt aber keine Authentifizierung. Offen: Android-Gerät, Telefonübergabe, echter Sprachdialog und paralleler Familien-Sync.

## 17 · Zyklus

**Ziel.** Vor der Profilwahl nichts Persönliches zeigen. Danach soll sofort erkennbar sein: Was habe ich heute eingetragen, wo stehe ich im Verlauf, was ist nur geschätzt?

**Ist-Zustand · 22. Dezember, fiktives Profil Mia.** [Tablet 1280 × 800](docs/design/cycle/tablet.png) · [Smartphone 390 × 844](docs/design/cycle/phone.png). Das Rad beantwortet „Welcher Tag?“, nicht aber „Was habe ich eingetragen?“. Die dokumentierte Stimmung und Erschöpfung sind erst im [Tagesdialog](docs/design/cycle/checkin.png) zusammen lesbar. Auf dem Smartphone füllt die Prognose den ersten Bildschirm.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Tag und Person erkennbar, Schätzung und Beobachtung nicht klar getrennt. |
| Fokus | 3/5 · Rad dominiert, aktueller Eintrag fehlt. |
| Einfachheit | 3/5 · Direktes Antippen, aber unklarer Speicherzeitpunkt. |
| Eigenständigkeit | 4/5 · Wiedererkennbares Rad, bei langen Verläufen irreführender Umlauf. |
| Konsistenz | 2/5 · Profilwahl, Dashboard und Kalender behandeln dieselbe Person unterschiedlich. |
| Raumnutzung | 2/5 · Viel freie Breite, heutige Kalenderzelle häufig unter dem sichtbaren Bereich. |
| Interaktion | 2/5 · Kleine Auswahlflächen, Escape verwirft Änderungen nicht. |
| Ästhetik | 3/5 · Ruhige Karten, konkurrierende Phasenfarben und doppelte Legenden. |

**Beibehalten:** [bewusster Einstieg](docs/design/cycle/gate.png), lokaler Verlauf ohne Familien-Sync, Kalender standardmäßig aus. **Optimieren:** Heute samt Bearbeitung vor die Schätzung. **Überdenken:** Ein Umlauf des Rads ist kein Nachweis für einen neuen Beginn. **Potenzial:** [A und B im Vergleich](docs/design/cycle/vergleich.png) · [Tablet A und Widgets](docs/design/cycle/tabletA.png). A zeigt Tagesprotokoll und Woche direkt, daneben den Monat auf breiten Geräten. B behält ein kleineres Rad, braucht aber mehr Höhe. **Übergreifend:** Keine Rückschlüsse über gemeinsam sichtbare Ausgaben. **Entscheidung:** A und ZY1–ZY6 freigegeben und umgesetzt.

| Vorschlag | Befund und empfohlene Absicherung |
| --- | --- |
| ZY1 · Profil und Widgets | Mit [einem zugelassenen Profil](docs/design/cycle/single.png) oder [Gerätezuordnung](docs/design/cycle/owner.png) zeigen Widgets Zyklustag und Phase, M/L auch den Namen. Bei [ungültiger Auswahl](docs/design/cycle/orphan.png) öffnet sich der unzugeordnete Altbestand. S/M/L und Vorschau nur als Profilzugang, im Diskretionsmodus neutral „Privat“. Ungültige Auswahl sperrt das Protokoll, Altbestand weder löschen noch automatisch zuordnen. |
| ZY2 · Kalender und Agenda | Bei eingeschalteter Kalenderanzeige und Diskretionsmodus sah man trotz Teilnehmerkreis nur Ben [Mias Zyklus](docs/design/cycle/detail.png) und [ihren Avatar in der Agenda](docs/design/cycle/agenda.png). Im Diskretionsmodus gar nicht veröffentlichen. Sonst bei aktivierter Freigabe nur neutralen privaten Hinweis für zugelassene Profile ohne Person, Quellbezeichnung oder verräterische Aktion. Auch Kalender-Sprachauskunft prüfen. Bereits das wiederkehrende Datum kann Rückschlüsse erlauben. |
| ZY3 · Schätzungen | [Tag 33](docs/design/cycle/late.png): „Heute“ neben dem vier Tage zurückliegenden 18. Dezember, Marker erneut am Ringanfang. Vergangene Schätzung als solche zeigen, keinen neuen Beginn oder sichere Phase ableiten. [Ohne Daten](docs/design/cycle/empty.png) keine Vorgaben als persönliche Mittelwerte ausgeben. Basis und Unsicherheit kennzeichnen, keine Verhütungsaussage. |
| ZY4 · Schalter und Datenschutztext | [Trotz abgeschalteter Anzeige](docs/design/cycle/hidden.png) bleiben Eisprung und fruchtbares Fenster in Rad, Legende oder Hinweis erkennbar. Überall ausblenden. „Verlassen dieses Gerät niemals“ durch „Kein Familien-Sync; in manueller Sicherung enthalten“ ersetzen: [Backup](src/lib/backup.ts) exportiert Protokolle und Einstellungen. |
| ZY5 · Tagesprotokoll | Blutung am 23. Dezember blieb nach Escape gespeichert und verschob die angezeigte mittlere Dauer von vier auf drei Tage. Profil und vollständiges Datum zeigen, Entwurf erst beim Speichern übernehmen, Abbruch ohne Änderung. Künftige Tage nur ansehen; bestehende Zukunftseinträge nicht still löschen, aus heutiger Berechnung ausschließen und Korrektur erlauben. |
| ZY6 · Verlauf und Touch | Woche und heutiger Eintrag zuerst, Monatsansicht auf dem Tablet daneben, mobil aufklappbar. Profil direkt schließen. Einträge, Heute und Schätzungen nicht nur farblich unterscheiden, Datumsnamen für Screenreader, mindestens 44 × 44 px. |

**Messung.** 768 lokale Geometrieproben (acht Formate × acht Stile × hell/dunkel × DE/EN × Profil, Tagesdialog und Dashboard). 176/256 Profilproben zeigten die heutige Monatszelle nicht vollständig im sichtbaren Scrollbereich. In 256/256 Dialogproben unterschritt mindestens eine Stimmungs- oder Symptomtaste 44 px. Keine gemessene horizontale Überbreite der geprüften Widgetcontainer. Kein echter Sprachdialog, keine Android-Geräteabnahme. Die Entwürfe sind keine Nachher-Bilder.

### Nachprüfung Zyklus

- **ZY1–ZY2.** [Widgets S/M/L](docs/design/cycle/afterWidgets.png) führen auch bei Einzelprofil und Gerätezuordnung zur Profilwahl. Eine veraltete Teilnehmer-ID öffnete keinen Altbestand. Ohne Freigabe, im Diskretionsmodus oder bei ausgeschlossenem Profil erschien kein Hinweis. Bei Freigabe zeigten [Kalenderdetail](docs/design/cycle/afterDetail.png) und [Agenda](docs/design/cycle/afterAgenda.png) nur „Private Erinnerung“ ohne Person. Laut [Sprachlogik](src/voice/answers.tsx) kann eine allgemeine Terminanfrage den neutralen Hinweis vorlesen, eine personenbezogene Anfrage ordnet ihn niemandem zu. Wiederkehrende Daten können Rückschlüsse erlauben.
- **ZY3–ZY4.** [Überfällige Schätzung](docs/design/cycle/afterLate.png) ohne neue Phase, [leeres Protokoll](docs/design/cycle/afterEmpty.png) ohne persönliche Prognose. Bei ausgeschalteter Fruchtbarkeitsanzeige blieben Eisprung und fruchtbare Tage verborgen. Kein Familien-Sync; manuelle Sicherungen enthalten die Daten.
- **ZY5–ZY6.** Im [Tagesdialog](docs/design/cycle/afterDialog.png) verwarf Escape die Änderung, Speichern übernahm sie. Ein künftiger Alt-Eintrag ließ sich samt Notiz auf einen freien, nicht auf einen belegten Tag verschieben. Neue Zukunftseinträge waren gesperrt. [Tablet](docs/design/cycle/afterTablet.png) · [Smartphone](docs/design/cycle/afterPhone.png) · [Monat aufgeklappt](docs/design/cycle/afterMonth.png). In 768 wiederholten Geometrieproben keine gemessene Überbreite oder geprüfte Taste unter 44 × 44 px. Der heutige Tag war in der Wochenzeile aller 256 Profilproben sichtbar.

`npm run check` (906 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Die Profilwahl ist keine Zugriffssperre. Offen: echte Android-Geräteabnahme und gesprochene Kalenderabfrage.

## 18 · Vorsorge / Notfall

**Ziel.** Bei einem Stromausfall sofort Nummern, Leitfaden und Familienplan finden. Im Alltag erkennen, was wirklich vorhanden ist und was zuerst geprüft werden muss.

**Ist-Zustand · 22. Dezember 2026.** [Tablet 1280 × 800](docs/design/prepping/tablet.png) · [Smartphone 390 × 844](docs/design/prepping/phone.png) · [Widgets](docs/design/prepping/widgets.png). Fünf fiktive Personen, Ziel zehn Tage. Vier Kennzahlen stehen vor der Soforthilfe. Die 112 beginnt auf dem Smartphone bei y = 1.647 px, der sichtbare Inhalt endet bei 775 px. Auf dem Tablet passt die Nummer ohne Warnung gerade noch ins Bild. „3 Tage“ bezieht sich allein auf Wasser mit überschrittenem MHD.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Bereiche klar, Bedeutung von „46 % vorbereitet“ unklar. |
| Fokus | 2/5 · Im Notfall stehen die Kennzahlen im Weg. |
| Einfachheit | 2/5 · Der Nachkauf führt trotz Fehlmenge zur leeren Liste. |
| Eigenständigkeit | 4/5 · Bebilderte Szenarien und Hausplan verbinden Wissen und lokale Angaben. |
| Konsistenz | 2/5 · Warnungen und ausgeschaltete Funktionen erscheinen je nach Oberfläche unterschiedlich. |
| Raumnutzung | 2/5 · Vier Karten untereinander mobil, abgeschnittener Titel im hohen Widget. |
| Interaktion | 2/5 · Unbestätigte Bestandsänderung und Kontaktlöschung, kleine Filter und Zuweisungen. |
| Ästhetik | 3/5 · Anschauliche Objekte, aber viele gleich gewichtete Balken, Rahmen und Abzeichen. |

**Beibehalten:** Sechs Offline-Leitfäden, [Inventar](docs/design/prepping/inventory.png) nach Typ, Ort und Status, [Checkliste](docs/design/prepping/checklist.png) und [frei sortierbare Startansicht](docs/design/prepping/settings.png). **Optimieren:** konkrete Prüfanlässe statt Sammelwert. **Überdenken:** Bestandsdaten dürfen nicht aus einer Vorlage oder einem Tastendruck entstehen. **Potenzial:** [A/B mobil](docs/design/prepping/vergleich.png) · [Tablet A und Widgets](docs/design/prepping/tabletA.png). **Übergreifend:** Warnungen unabhängig vom Inventar behandeln. **Entscheidung:** A (Soforthilfe vor Vorräten) und VN1–VN6 freigegeben. B verkürzt den Weg zur täglichen Vorratsprüfung, verschiebt aber die Leitfäden nach unten.

| Vorschlag | Beobachtung, Risiko und Gegenmaßnahme |
| --- | --- |
| VN1 · Soforthilfe | Nummern für Deutschland klar kennzeichnen, Plan von jeder Ansicht erreichbar machen, keine automatische Anwahl. Leitfäden kompakt vor die Bestandsliste. [Abgehakte Schritte](docs/design/prepping/scenario.png) bleiben beim erneuten Öffnen erhalten: alten Stand kenntlich machen, neuen Vorfall mit bestätigtem Zurücksetzen beginnen. Die [Sprachzuordnung](src/voice/command.ts) öffnet bei Stromausfall nur die Wapp; gezielt zum Leitfaden führen. Inhalte vor fachlicher Freigabe mit offiziellen Quellen abgleichen. |
| VN2 · Tatsächliche Bestände | [„Erneuert (+1 J.)“](docs/design/prepping/rotated.png) machte aus 30 L mit Datum 19.12.2026 sofort 100 L bis 22.12.2027. Die [Grundausstattung](docs/design/prepping/starter.png) erzeugte zehn Artikel einschließlich 50 L Wasser mit Datum. Stattdessen Zielvorlage ohne Ist-Mengen oder erfundene MHD; beim Ersetzen tatsächliche Menge und Datum erfassen, erst nach Bestätigung schreiben. Alte Daten nicht umdeuten, zur Prüfung auffordern. |
| VN3 · Reichweite und Nachkauf | [100 Flaschen ohne Volumen](docs/design/prepping/water.png) werden zu 100 L und zehn Tagen. Nur eindeutige Volumina umrechnen, ungeklärte Mengen und überschrittene MHD separat zur Prüfung zeigen, keine Haltbarkeitsgarantie. [Berechnung](src/lib/prepping.ts) gewichtet Bestand und Checkliste 60:40; durch konkrete Lücken ersetzen. „1 nachkaufen“ ergab [null Treffer](docs/design/prepping/low.png), da MHD den Mengenstatus verdrängt. Beide Filter unabhängig zählen und verlinken. |
| VN4 · Warnungen und Widgets | Lokale [NINA-Testwarnung](docs/design/prepping/alert.png): S/M addieren zwei MHD und eine Warnung zu „3“. [T/L](docs/design/prepping/warning.png) zeigen bei vollem Artikelbestand nur grünen Vorratsstatus, [leere Widgets](docs/design/prepping/emptyWidgets.png) verschweigen die Warnung ganz. Alle Größen: eigene Warnzeile mit Region und direktem Einstieg, danach Vorratsaufgabe. [Offline](docs/design/prepping/offline.png), Laden, veralteten Stand und erfolgreich leere Antwort unterscheiden. [Abruf](src/lib/nina.ts) bei dauerhaft offener App regelmäßig und nach Rückkehr erneuern, Zeitstempel anzeigen, ungültige Antworten nicht als Entwarnung werten. |
| VN5 · Familienplan | [Kontakte und Dokumentenort](docs/design/prepping/plan.png) stehen offen im Cockpit. Ein Tipp löschte den Testkontakt. Details erst im direkt zugänglichen Plan, Kontakt bearbeiten und Löschen bestätigen. Offline verfügbar heißt nicht ausschließlich lokal: [Familien-Sync](src/lib/familyDomainBridge.ts) kann Plan und Szenariofortschritt übertragen, [Backups](src/lib/backup.ts) enthalten sie. Beim Bearbeiten transparent machen. |
| VN6 · Funktionsgrenzen und Bedienung | [Inventar und Checkliste ausgeschaltet](docs/design/prepping/disabled.png): Kennzahlen bleiben, Bestandsklick zeigt keine Liste, der [Kalender](docs/design/prepping/calendar.png) zeigt weiter den Artikel. Abgeschaltete Bereiche in Cockpit, Widgets und Kalender ausblenden, Daten erhalten. Filter und Personenzuweisung mindestens 44 × 44 px, direkte Personenwahl statt Durchschalten. Einkauf unverändert lassen. |

**Nachweise.** 1.024 lokale Geometrieproben: acht Formate × acht Stile × hell/dunkel × DE/EN × drei Startansichten und Dashboard. In 192/256 Cockpitproben war die 112 nicht vollständig sichtbar, in 128/256 bereits die erste Szenariokarte nicht. In jeweils 256/256 Inventar- und Checklistenproben mindestens ein Button unter 44 × 44 px, in 12/256 Dashboardproben vertikale Überbreite im Widget. Keine gemessene horizontale Überbreite der geprüften Container. Bearbeitung abgebrochen und gespeichert, eigene Aufgabe ergänzt, Widget geöffnet, bei 60 Artikeln 40 MHD-Treffer. Warnungen ausschließlich simuliert. Offen: Live-Aktualität, Android, echter Offline-Kaltstart, Sprachdialog, Scanner, paralleler Sync und fachliche Prüfung der Leitfäden. Keine Anrufe ausgelöst.

### Nachprüfung Vorsorge

- **VN1 · Gemeinsamer Rahmen.** [Tablet](docs/design/prepping/afterTablet.png) mit erhabenem Segment, [Smartphone](docs/design/prepping/afterPhone.png) mit neutraler Unterstreichung. Die orange Linie im ersten Entwurf war ein Darstellungsfehler. Beide Entwürfe verwenden nun Aufnahmen der echten Tab-Leiste. Auch künftig zentrale Tabs in Entwürfen übernehmen, nicht nachzeichnen. In der Wapp bleiben `ModuleHeader`, `WappToolbar` und `ViewTabs` maßgeblich. Gespeicherte Schritte nach Abbruch erhalten und nach Bestätigung zurückgesetzt.
- **VN2–VN3.** Vorlage mit zehn Zielmengen ohne fiktiven Bestand und ohne MHD. Abbruch ließ 30 L unverändert, Speichern übernahm 45 L. Wasser mit überschrittenem MHD oder unbekanntem Volumen zählt nicht zur Reichweite. [Nachkaufen](docs/design/prepping/afterLow.png) findet den Artikel auch bei gleichzeitigem MHD-Hinweis. Frühere automatische Einträge bitte am tatsächlichen Bestand prüfen.
- **VN4.** [Alle Widgetgrößen](docs/design/prepping/afterWidgets.png) zeigen die simulierte Warnung unabhängig vom Bestand, auch bei leerem Inventar. Einstieg zur [regionalen Meldung](docs/design/prepping/afterWarning.png) und zu beiden MHD-Treffern geprüft. Bei ungültiger Folgeantwort blieb die vorige Warnung als veraltet gekennzeichnet.
- **VN5–VN6.** [Familienplan](docs/design/prepping/afterPlan.png) aus dem Kopf erreichbar. Kontakt geändert, Löschung abgebrochen und anschließend bestätigt. Direkte Zuweisung an Kim geprüft. Bei ausgeschaltetem Inventar kein MHD-Eintrag im Kalender. Bei der Wiederholung der 1.024 Proben keine gemessenen Überläufe der geprüften Container oder zu kleinen geprüften Tasten. 112 und erste Szenariokarte in allen 256 Übersichtsfällen ohne NINA vollständig sichtbar.

`npm run check` (907 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Die technischen Änderungen sind keine fachliche Freigabe der Leitfäden. Externe und Geräteprüfungen wie oben bleiben offen.

## 19 · Schule

**Ziel.** Was haben Mia und Ben gerade, wann kommen sie aus der Schule und was müssen sie mitnehmen? Den Rest der Woche vergleichen, ohne die Übersicht zu verlassen.

**Ist-Zustand · Dienstag, 22. Dezember 2026, 09:12 Uhr.** [Tablet](docs/design/school/tablet.png) · [Smartphone](docs/design/school/phone.png) · [Widgets S/M/T/L](docs/design/school/widgets.png) · [XL](docs/design/school/xlBoth.png). Fiktive Pläne, Wally hell. Dienstag ist korrekt markiert. Auf dem Tablet sind beide Pläne vollständig sichtbar. Mobil steht Bens laufende Doppelstunde am unteren Rand, sein Unterrichtsende fehlt im ersten Bild. Im kleinen Widget ist es genau umgekehrt: beide Schlusszeiten, kein Fach.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 4/5 · Tag, Personen und Doppelstunden gut erkennbar. |
| Fokus | 3/5 · Das aktuelle Fach fällt auf, die Schlusszeit muss man aus der letzten belegten Zeile ablesen. |
| Einfachheit | 3/5 · Hausaufgaben lassen sich direkt abhaken. In den Arbeiten konkurrieren Filter, Symbole und Aktionen. |
| Eigenständigkeit | 5/5 · Fachfarben, zusammenhängende Stunden, Pausen und Zeitfortschritt machen den Plan gut lesbar. |
| Konsistenz | 2/5 · Ausgeschaltete Funktionen wirken nicht durchgängig auf andere Ansichten. |
| Raumnutzung | 3/5 · Gute Tabletaufteilung, mobil wiederholtes „Frau …“ statt lesbarer Namen. |
| Interaktion | 2/5 · Kleine Aktionen, sofortige Löschung und keine fokussierbaren Bearbeitungszellen. |
| Ästhetik | 3/5 · Ruhiges Wochenraster, deutlich mehr Rahmen und Abzeichen in den Zusatzansichten. |

**Beibehalten:** Wochenraster, [Einzelansicht](docs/design/school/single.png), [Einrichtung](docs/design/school/empty.png) und [frei sortierbare Funktionen](docs/design/school/settings.png). **Optimieren:** laufendes Fach und Schlusszeit zusammen zeigen. **Überdenken:** Was wirkt für ein Kind, was für alle? **Potenzial:** [A · Tageszeilen über der Woche](docs/design/school/phoneA.png) gegen [B · Tagesablauf mit separater Woche](docs/design/school/phoneB.png). **Übergreifend:** Kalender, Widget und Wapp müssen dieselben Funktionsgrenzen beachten.

**Empfehlung A** · [Tablet](docs/design/school/tabletA.png) · [Widgets](docs/design/school/widgetsA.png). Beide Kinder sind vor dem ersten Scrollen vergleichbar, die Woche bleibt direkt zugänglich. Mobil rutscht dafür die letzte Stunde weiter nach unten. B macht den restlichen Tag besser lesbar, verlangt aber einen zusätzlichen Schritt für morgen. Entwürfe im lokalen Browser mit unverändertem Originalkopf und echten `ViewTabs`, keine neue Startansicht.

**Messung.** Acht Größen × acht Stile × hell/dunkel × DE/EN. In 96 von 256 Stundenplanproben lag die Unterkante mindestens einer laufenden Stunde unter dem sichtbaren Planrand. In Lehrer, Aufgaben, Noten und Schulmitteln gab es jeweils in 256 von 256 Proben mindestens eine Taste unter 44 px Breite oder Höhe. In 160 Dashboardproben war der Widgetinhalt höher als der Innenbereich. Das misst Platzbedarf, nicht automatisch unerreichbare Inhalte.

| Vorschlag | Befund, Risiko und Gegenmaßnahme |
| --- | --- |
| SCH1 · Tageszeilen | Pro Kind laufendes Fach, nächste Stunde, Schlusszeit und aktivierte Packhinweise. Pausen, Doppelstunden und Unterrichtsende ausdrücklich unterscheiden. Lehrernamen nur bei Platz anzeigen, vollständig im Detail. |
| SCH2 · Widgets | S zeigt Fach und Schluss, M/T dazu Packhinweise, L/XL den Verlauf. [Leerer Folgetag](docs/design/school/emptyDay.png): „Morgen frei“ erhalten und nächsten belegten Tag nennen, sofern bekannt. Ferien und individuelle freie Tage beachten. Beim [Öffnen des persönlichen Widgets](docs/design/school/opened.png) erschienen beide Pläne. Das angezeigte Kind übernehmen, ohne die allgemeine Startreihenfolge zu ändern. |
| SCH3 · Funktionsgrenzen | **Hohe Priorität:** Trotz abgeschalteter Noten ließ sich bei einer Arbeit [eine Note wählen](docs/design/school/gradeOff.png) und [speichern](docs/design/school/savedOff.png). Bei ausgeschalteten Aufgaben blieb die [Arbeit im Kalender](docs/design/school/calendar.png), bei deaktiviertem Packen der [Hinweis im Widget](docs/design/school/xl.png). Anzeige und Schreibwege sperren, Daten bei Reaktivierung erhalten. |
| SCH4 · Zuordnung | Nach Entfernen von Mias Stundenplan blieb ihre Arbeit [im Kalender](docs/design/school/oldCalendar.png), nicht in der Aufgabenliste. Dauerhafte Schulteilnahme von temporärer Ansicht unterscheiden. [Packhinweise](docs/design/school/pack.png) gelten je Fach für alle: „Testmappe“ unter Mia erschien auch bei Ben. Gemeinsame Wirkung explizit beschriften, keine stillschweigende Umverteilung. |
| SCH5 · Löschen und Noten | Arbeit und Zeugnis verschwanden jeweils nach einem Klick. Die Note blieb mit Verweis auf die gelöschte Arbeit bestehen. Löschung mit Name und Folgen bestätigen, Note als eigenständigen Eintrag behalten und Verknüpfung lösen. [Noten und Zeugnisse](docs/design/school/grades.png) nach Abbruch, Löschen und Neuladen gegenprüfen. |
| SCH6 · Bedienung | [Stundenplan bearbeiten](docs/design/school/editing.png): Übermalen blieb nach Tabwechsel und Neuladen erhalten, keine fokussierbare Zelle. Entwurf mit Speichern/Abbrechen, Wechsel bei Änderungen absichern, Tastatur zusätzlich zum Streichen. [Lehrer](docs/design/school/teachers.png), [Aufgaben](docs/design/school/tasks.png) und [Schulmittel](docs/design/school/supplies.png) auf 44 × 44 px bringen, Nebenaktionen bündeln. |

**Gegenprobe:** Hausaufgabe abhaken, neue Aufgabe mit Escape verwerfen und anschließend speichern funktionierten. Keine echten Schuldaten oder externen Schulzugänge verwendet.

### SCH7 · Fächer & Noten statt separatem Lehrer-Tab

**Freigegebener Nutzervorschlag · Entwürfe.** [Tablet](docs/design/school/subjects.png) · [Smartphone](docs/design/school/subjectsPhone.png) · [Fächer verwalten](docs/design/school/manage.png). Fünf statt sechs Tabs. Die bisherige Lehreransicht zeigt Frau Weber doppelt, die Notenübersicht nur Mathe. Stattdessen alle belegten Fächer je Kind zeigen, auch ohne Note. Die zentrale Personenwahl genügt. Bei „Alle“ nach Kind gruppieren, nie stillschweigend dem ersten Kind zuordnen.

- **Alltag:** „+ Note“ übernimmt Kind und Fach. Test und Arbeit getrennt benennen, vorhandene Arbeiten direkt verknüpfen statt doppelt zählen. Mündliche Noten und Referate erhalten. Bei vielen Einträgen letzte Noten zeigen, Verlauf aufklappen.
- **Verwaltung:** Fächer aus dem Stundenplan übernehmen, weitere ergänzen. Raum je Kind und Fach statt nur an der Lehrkraft hinterlegen. Lehrkräfte wiederverwenden, mehrere je Fach erlauben. Klassenleitung auch ohne Fach, Kontaktnotizen und bisherige Räume erhalten. Ausblenden eines Fachs darf weder Plan noch Historie löschen.
- **Halbjahr:** Der bisherige Schnitt umfasst alle Jahre. Zeitraum pro Kind explizit wählen, alte Einträge ohne sichere Zuordnung erhalten. Test und Arbeit zunächst wie bisher schriftlich werten, Gewichtung kenntlich machen. Halbjahresnote manuell ins zugehörige Zeugnis eintragen, nicht aus dem Schnitt ableiten oder nochmals mitrechnen. Keine zweite Zeugnisablage.
- **Übergang:** Lehrkräfte und Noten getrennt schaltbar lassen. Ohne Noten heißt der Tab „Fächer“, ohne beide entfällt er. Frühere Reihenfolge am ersten aktivierten der beiden Plätze zusammenführen. Alte Sicherungen, Sync, Spracheinstiege sowie Wechsel zwischen Kindern und Halbjahren ausdrücklich nachprüfen. Keine Noten in Widgets.

### Nachprüfung Schule

**Variante A · SCH1–SCH7.** [Tablet](docs/design/school/afterTablet.png) · [Smartphone](docs/design/school/afterPhone.png) · [Widgets](docs/design/school/afterWidgets.png) · [XL](docs/design/school/afterXL.png). Beide Tageszeilen mit Fach und Schulschluss waren in allen 256 Kombinationen vor dem Scrollen sichtbar. Dafür lag eine laufende Stunde im Wochenraster in 160 statt 96 Proben teilweise unter dem sichtbaren Rand. Das Raster bleibt scrollbar. Im Widget-Beispiel mit zwei Kindern benötigte keine der 256 Dashboardproben zusätzlichen vertikalen Platz (vorher 160). Längere Inhalte bleiben scrollbar.

- **Fächer & Noten:** [Tablet](docs/design/school/afterSubjects.png) · [Mobil](docs/design/school/afterSubjectsPhone.png) · [Verwaltung](docs/design/school/afterManage.png). Raumwechsel nach Neuladen erhalten. Verknüpfte Arbeit nur einmal gewertet; nach bestätigtem Löschen blieb die Note eigenständig erhalten. Zeugnislöschung abgebrochen und anschließend bestätigt. Manuelle Halbjahresnoten zählen nicht zum Schnitt. Alte Noten ohne Zeitraum bleiben ohne Zuordnung.
- **Bedienung:** [Planentwurf](docs/design/school/afterEditor.png) per Tastatur geändert, verworfen und gespeichert. [Aufgaben](docs/design/school/afterTasks.png), Kalenderfilter, [Funktionsschalter](docs/design/school/afterSettings.png) und persönlicher Widget-Einstieg geprüft. In den vermessenen Schulansichten keine sichtbare Taste unter 44 × 44 px. Sprachbefehle öffnen Ansichten, lesen aber keine Noten vor.
- **Datenschutz:** Der bestehende [Familienadapter](src/lib/familyDomainBridge.ts) übergibt bei freigegebenem Schulbereich auch Noten und Zeugnisse. Das Abschalten der Notenansicht ist keine Sync-Sperre. Fachräume und Halbjahre lokal mit fiktiven Daten über Backup und Adapter geprüft, nicht über ein Live-Backend. Vor einer Freigabe den Teilnehmerkreis prüfen und den Umfang in der Familienfreigabe ausdrücklich benennen.

**Offen:** Bedienung auf echter Android-Hardware, Spracheingabe am Gerät sowie Import und Vertretungen mit einem externen Schulzugang.

## 20 · Training

**Ziel.** Am Wand-Tablet sehen, wer heute noch trainiert. Mobil die richtige Einheit mit Dauer und Notiz öffnen, ohne sie versehentlich abzuhaken. Bewegung sichtbar machen, ohne Körperwerte öffentlich zu zeigen.

**Ist-Zustand · Dienstag, 22. Dezember 2026, 09:12 Uhr.** [Tablet](docs/design/training/tablet.png) · [Smartphone](docs/design/training/phone.png) · [Widgets S/M/L](docs/design/training/widgets.png) · [Einrichtung](docs/design/training/empty.png) · [Einstellungen](docs/design/training/settings.png). Wally hell, fiktive Daten. Lea war Montag Rad fahren, Ben hat Dienstag Krafttraining erledigt. Leas gleichnamige Einheit steht noch aus. Der Ring sagt trotzdem „3 von 6“. Auf 1280 × 800 sind die Titel in den sieben Spalten kaum erkennbar. Mobil stehen erst zwei Statistiken und der Montag vor der offenen Einheit.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Heute markiert, nächste offene Einheit nicht hervorgehoben. |
| Fokus | 2/5 · Vierwochenquote vor der heutigen Aufgabe. |
| Einfachheit | 3/5 · Vorlagen helfen, doch die Zuordnung bleibt implizit. |
| Eigenständigkeit | 4/5 · Wochenring, Trainingsarten und Aktivitätsraster prägen die Wapp. |
| Konsistenz | 1/5 · Ring, Plan, Kalender und Widget widersprechen sich. |
| Raumnutzung | 2/5 · Titel auf Tablet abgeschnitten, viel Leerraum in L. |
| Interaktion | 2/5 · Antippen verändert sofort den Verlauf, kleine Bearbeitungstasten. |
| Ästhetik | 3/5 · Ruhige Grundflächen, viele gleich gewichtete Karten und Symbole. |

**Messung.** Je 256 Browserproben (acht Größen × acht Stile × hell/dunkel × DE/EN). In 92 Planproben überstieg mindestens ein Titel seine Breite, in 96 lag die offene Einheit nicht vollständig im sichtbaren Bereich, in zwei war der Plan horizontal zu breit. Plan und Gewicht hatten jeweils in allen 256 Proben mindestens eine Taste unter 44 × 44 px. In acht Dashboardproben überstieg der Widgetinhalt die verfügbare Höhe.

**A · Heute plus Woche (empfohlen):** [Tablet](docs/design/training/tabletA.png) · [Smartphone](docs/design/training/phoneA.png) · [Widgets](docs/design/training/widgetsA.png). Gemeinsamer Kopf und Personenwahl bleiben. Stilakzent für die nächste offene Einheit; Zeilen mit Person, Dauer und Status statt sieben schmaler Spalten. Auf Tablet Wochenring daneben, mobil Verlauf unter dem Plan. **B · Tagesauswahl:** [Tablet](docs/design/training/tabletB.png) · [Smartphone](docs/design/training/phoneB.png). Mehr Ruhe bei vielen Einheiten pro Tag, dafür sind andere Tage erst nach Auswahl vergleichbar. Statische Entwürfe mit korrigierter Zählung, keine Änderung am Produkt.

| Vorschlag | Befund, Risiko und Gegenmaßnahme |
| --- | --- |
| TR1 · Einstieg | „Einheit öffnen“ zeigt Dauer, Notizen und Person. Erst „Erledigt“ protokolliert, mit Rückgängig. Zurück führt an dieselbe Stelle. Bei mehreren offenen Einheiten Auswahl, bei Ruhetag nächste Einheit nennen. Kein zusätzlicher Timer. |
| TR2 · Woche und Motivation | Wochenring und Aktivitätsraster behalten, Minuten und aktive Tage vor „Zuverlässigkeit“ stellen. Die Quote rechnet den heutigen Plan vier Wochen zurück, auch bei neuen Plänen. Ohne historische Sollwerte nur echte Aktivitäten zeigen. Ohne Plan statt „0/0“ freie Einheiten zählen; ohne Daten Vorlagen zuerst. |
| TR3 · Zählung | **Hoch:** [Statistik](src/lib/training.ts) zählt den gleichen Titel für zwei Personen, Karten prüfen die Plan-ID. Einheit über Person, Plan-ID und Datum genau einmal zählen. Freie und importierte Einheiten nicht allein anhand des Titels anrechnen. [Freitag ließ sich schon Dienstag abhaken](docs/design/training/future.png). Zukunft nur planen, vergangene Tage nachtragen lassen. |
| TR4 · Teilnehmer und Widgets | **Hoch:** Nur [Lea freigegeben](docs/design/training/restricted.png), trotzdem zeigte das [Widget](docs/design/training/widgets.png) Bens Messwerte und „Fertig“ entfernte seinen Eintrag. Auch [im Kalender](docs/design/training/calendar.png) blieb sein Schwimmen. Dauerhaften Teilnehmerkreis überall vor Anzeige und Schreiben anwenden. [Persönliches Widget](docs/design/training/personal.png) öffnete wieder „Alle“. S zeigt nächste offene Einheit, M öffnet sie, L ergänzt Tagesliste und Woche. Keine Körperwerte oder direkten Löschaktionen. |
| TR5 · Persönliche Messwerte | **Hoch:** [„Alle“](docs/design/training/weightPhone.png) verbindet Leas 71 und Bens 82 kg zu „+11 kg“. Vor Anzeige und Eingabe eine Person wählen, Ziele und Verläufe trennen, Änderungen neutral darstellen. Altwerte ohne Zuordnung erhalten, nicht automatisch verteilen. [Sync-Adapter](src/lib/familyDomainBridge.ts) enthält auch Messwerte; Filter sind keine Zugriffssperre. Umfang bei Freigabe erklären, Sync-Regeln nicht still ändern. |
| TR6 · Schreiben und Löschen | Erneute Eingabe für Ben am selben Tag ersetzte 82 kg durch 81 kg und entfernte unbemerkt 19 % Körperfett. Bestehende Messung vorbefüllen, fehlende Felder erhalten, Ersetzen und Löschen bestätigen. Freie Logs und Messungen verschwanden mit einem Klick. Planlöschung hat bereits eine Bestätigung. |
| TR7 · Bedienung | Bearbeiten aktuell 30 × 30 px. Aktionen mindestens 44 × 44 px, zugänglich per Tastatur, sekundäre Aktionen bündeln. In [Editor](docs/design/training/edit.png), Vorlagen und freiem Training Person oder „Allgemein“ ausdrücklich wählen. Bei „Alle“ erzeugte die erste Vorlage drei unzugeordnete Einheiten. |

**Gegenprobe vor dem Umbau:** Lea auswählen, abhaken, zurücknehmen, freies Training erfassen, „Pilates“ anlegen und Planlöschung abbrechen funktionierten.

### Nachprüfung Training

**Freigegeben und umgesetzt: A · Heute plus Woche, TR1–TR7.** [Tablet](docs/design/training/afterTablet.png) · [Smartphone](docs/design/training/afterPhone.png) · [Einheitsdetails](docs/design/training/afterDetail.png) · [Widgets S/M/L](docs/design/training/afterWidgets.png) · [Vorlagen](docs/design/training/afterEmpty.png).

- **Plan und Fortschritt.** Der Ring zeigt im selben Beispiel 2 von 6 statt 3 von 6. Leas Krafttraining bleibt offen, obwohl Ben seine gleichnamige Einheit erledigt hat. Öffnen ändert nichts. Abschluss und Rückgängig, Zukunftssperre sowie getrenntes Löschen von Plan und Protokoll geprüft. Freie Einheiten zählen zur Aktivität, nicht zum Plansoll.
- **Personen.** Das persönliche Widget öffnet Leas Ansicht. Bei Freigabe nur für Lea erscheint Bens Schwimmen nicht im Kalender. Das Widget auf Bens Gerät zeigt dann auch Leas Training nicht. Keine Körperwerte oder direkten Abschlussaktionen im Widget. Die Sprache öffnet nur den Plan oder die nächste Einheit.
- **[Messwerte](docs/design/training/afterWeight.png) · [mobil](docs/design/training/afterWeightPhone.png) · [Einstellungen](docs/design/training/afterSettings.png).** Die Gewichtskorrektur erhält den Körperfettwert. Leas und Bens Ziele blieben nach Neuladen getrennt. Der Backup-Rundlauf erhält persönliche und frühere globale Ziele, ohne Altwerte einer Person zuzuschreiben.
- **Messung.** Je 256 Browserproben für Plan, Gewicht und Dashboard wie oben. Keine abgeschnittenen Plantitel, zu kleinen geprüften Tasten oder horizontalen Überläufe. Die nächste Aktion blieb sichtbar. Im niedrigen L-Widget entfällt die Wochenleiste; auch bei 740 × 360 im Stil Flow kein Höhenüberlauf mehr.

**Restrisiko:** Der Teilnehmerfilter ist keine Zugriffssperre. Bei aktiviertem Familien-Sync für Training werden auch Gewicht und Körperfett übertragen. Live-Sync und Health Connect auf einem echten Android-Gerät bleiben offen, insbesondere ein Wechsel der freigegebenen Person während des Imports.

## 21 · Studium

**Ziel.** Vor dem Aufbruch sehen, wer wann in welchen Raum muss und was noch abzugeben ist. Am Smartphone eine Frist öffnen oder eine Lernphase starten, ohne durch einen Personenwechsel den Eintrag jemand anderem zuzuordnen.

**Ist-Zustand · Dienstag, 22. Dezember 2026, 09:12 Uhr.** [Tablet](docs/design/study/tablet.png) · [Smartphone](docs/design/study/phone.png) · [Widgets](docs/design/study/widgets.png) · [Leerzustand](docs/design/study/empty.png) · [Einstellungen](docs/design/study/settings.png). Wally hell, fiktive Daten. Leas nächster Kurs beginnt um 10 Uhr in H 3. Das M-Widget zeigt stattdessen die um 9 Uhr beendete Statistik. Auf dem Smartphone stehen drei Kennzahlen vor dem Kurs. Bens Portfolio ist um 12 Uhr fällig, Leas Laborbericht seit gestern offen. Beides fehlt im Plan.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Uhr und nächster Kurs stimmen, die Person fehlt im Hinweis. |
| Fokus | 2/5 · Semesterwerte vor Tagesaufgaben, überfällige Arbeit verschwindet. |
| Einfachheit | 3/5 · Drei Funktionen, aber Fortschrittsanzeige ändert unbemerkt den Status. |
| Eigenständigkeit | 4/5 · Wochenplan, Hörsaal, Semesterverlauf und Fokuszeit passen zusammen. |
| Konsistenz | 1/5 · Wapp, Kalender und Widgets zeigen unterschiedliche Personenkreise. |
| Raumnutzung | 2/5 · Schmale Kursspalten neben leeren Tagen, mobil kaum Plan im ersten Bild. |
| Interaktion | 2/5 · Kleine Ziele, falscher Wochentag und wechselnde Zuordnung beim Lernen. |
| Ästhetik | 3/5 · Gut erkennbare Kursfarben, viele gleich gewichtete Flächen. |

**Messung.** Je 256 Kombinationen für Plan, Fristen, Fokus und Dashboard (acht Größen, acht Stile, hell/dunkel, DE/EN). In allen drei Wapp-Ansichten je 256 Proben mit mindestens einer Taste unter 44 × 44 px. In 64 Planproben war die Live-Zeile nicht vollständig im ersten Blickfeld, in 96 Fokusproben der Startknopf. In 32 Plan- und 92 Dashboardproben überschritt mindestens ein Titel seine Breite. In 80 Dashboardproben war der Widgetinhalt höher als der verfügbare Platz.

**A · Tagesagenda mit Wochenvorschau (empfohlen).** [Tablet](docs/design/study/tabletA.png) · [Smartphone](docs/design/study/phoneA.png) · [Widgets S/M/L](docs/design/study/widgetsA.png). Nächster oder laufender Kurs im Stilakzent, überfällige Abgaben direkt darunter. Kurse und Fristen folgen in zeitlicher Reihenfolge. Wochenvorschau mit möglichen Kollisionen derselben Person rechts, mobil darunter. Tagesauswahl per Taste, „Heute“ führt zurück. Eine Zeile öffnet Details, Zurück erhält Tag, Filter und Position. **B · Tag zuerst wählen.** [Tablet](docs/design/study/tabletB.png) · [Smartphone](docs/design/study/phoneB.png). Gut für wechselnde Blocktage, aber überfällige Aufgaben rutschen mobil nach unten und spätere Konflikte sind nicht direkt sichtbar. Statische Entwürfe, keine Produktänderung.

**Beibehalten:** gemeinsamer Kopf, Personenwahl, Start nach Funktionsreihenfolge, Wochen- und Einzeltermine. **Optimieren:** Tagesagenda und Widgets. **Überdenken:** stilles Abschließen und wechselnde Timerzuordnung. **Potenzial:** Konflikte vor dem Aufbruch erkennen. **Übergreifend:** dieselben Zeit-, Personen- und Funktionsfilter für alle Einstiege.

| Empfehlung | Befund, Risiko und Gegenmaßnahme |
| --- | --- |
| ST1 · Plan | „Plan · Fristen · Fokus“ statt abgeschnittener Tabs. Tagesagenda wie A, vergangene Kurse einklappbar. Den ersten Kurs oder eine Frist direkt öffnen. Ohne Daten Kursanlage und Import anbieten. Auf allen Größen Tastaturbedienung und 44 × 44 px sichern. |
| ST2 · Fristen | **Hoch:** Der Laborbericht fehlt in der [Fristliste](docs/design/study/deadlines.png), obwohl er gespeichert ist. Antippen der 75 % [erledigt das Portfolio](docs/design/study/progress.png) sofort. Überfällig, heute, später und erledigt trennen. Uhrzeit berücksichtigen, ohne Uhrzeit bis Tagesende offen. Fortschritt getrennt vom ausdrücklichen Abschluss mit Rückgängig; bestehende Erledigungen erhalten. |
| ST3 · Teilnehmer und Widgets | **Hoch:** [Widget](docs/design/study/restricted.png) und [Kalender](docs/design/study/calendar.png) zeigen Bens Portfolio trotz Beschränkung auf Lea. Auch separat bei deaktivierten Fristen reproduziert. Das Widget zeigt zudem 45 Minuten trotz ausgeschaltetem Fokus. Freigabe vor Anzeige und Änderung anwenden, bei leerer Schnittmenge keine fremden Daten zeigen. Persönlicher Einstieg behält die Person und öffnet das passende Ziel. S: nächste Aktion und Warnung, M: zusätzlich nahe Frist, L: Tagesauszug. Kalender bei Änderungen an Zeit, Titel, Person und Freigabe aktualisieren. |
| ST4 · Fokus | **Hoch:** [Lea startet AuD](docs/design/study/focus.png), [Wechsel zu Ben](docs/design/study/switch.png), 25 Minuten werden für Ben mit Leas Kurs gespeichert (beschleunigter Sekundentakt). Neuladen setzt 21:27 auf 25:00 zurück. Person und Kurs beim Start festlegen, Zielzeit bzw. pausierte Restzeit lokal erhalten, beim Abschluss Berechtigung erneut prüfen und nur einmal buchen. Pausen nie zählen, Abbruch bewusst bestätigen. |
| ST5 · Kurseditor | **Hoch:** Die Woche endet laut Kopf am 26., obwohl Sonntag der 27. sichtbar ist. Sein [Plus öffnet Montag](docs/design/study/sunday.png); Sonntag fehlt im Wähler. Echte Tagesdaten verwenden, Endzeit und Zeitraum prüfen. Nach Kurslöschung blieb die Kurs-ID am Portfolio. Verknüpfungen nach Hinweis lösen, Fristen und Lernzeit erhalten. |
| ST6 · Semester und Zeit | 30/30 ECTS sind 20 geplante Punkte für Lea und 10 für Ben, kein persönlicher Abschluss. Pro Person geplante ECTS und tatsächliche Lernzeit unterscheiden, Semesterverlauf nachordnen. Zeitgleiche Klausur und Vorlesung derselben Person markieren. Eine Abgabe nicht wie im [Kalenderprovider](src/lib/study.ts) als pauschalen 90-Minuten-Termin behandeln. |
| ST7 · Import und Datenschutz | **Hoch, Codebefund:** Der [ICS-Import](src/lib/academicIcs.ts) ignoriert einzelne reguläre Kurstermine, leitet aus zwei passenden Terminen eine wöchentliche Serie ab und prüft Dubletten ohne Person. Vor dem Speichern Person, konkrete Daten, Zuordnung und ausgelassene Einträge zeigen. Der [Familien-Sync](src/lib/familyDomainBridge.ts) umfasst auch Fristnotizen und Lernprotokolle. Umfang erklären, nicht still ändern. Sprachzugriff nur zur Navigation. |

**Gegenprobe vor dem Umbau:** Dienstag für Lea angelegt, umbenannt, Löschen abgebrochen; Editor und Kurs blieben erhalten.

### Nachprüfung Studium

**Freigegeben und umgesetzt: A · Tagesagenda mit Wochenvorschau, ST1–ST7.** [Tablet](docs/design/study/afterTablet.png) · [Smartphone](docs/design/study/afterPhone.png) · [Leerzustand](docs/design/study/afterEmpty.png) · [Widgets S/M/L](docs/design/study/afterWidgets.png).

- **Plan und Semester.** Um 09:12 steht Leas Kurs um 10:00 in H 3 an erster Stelle, auch im Widget. Die Woche endet am Sonntag, 27. Dezember. Der Plan markiert Leas gleichzeitige Klausur und Vorlesung, zeigt 20 bzw. 10 geplante ECTS statt eines gemeinsamen Abschlusses. Sonntagskurs mit ungültiger Endzeit gesperrt, korrigiert, angelegt und nach abgebrochener Löschung erneut geöffnet. Die Speichertaste blieb bei 360 × 740, 390 × 844 und 740 × 360 erreichbar.
- **[Fristen](docs/design/study/afterDeadlines.png).** Der überfällige Laborbericht bleibt sichtbar. 100 % Vorbereitung ließen das Portfolio offen. Erledigen und Rückgängig separat geprüft. Nach Zuordnung des Entwurfsstudios zu Lea blieb Bens Portfolio bei Ben, ohne Kursverweis. Abgaben mit Uhrzeit belegen eine Minute im Kalender statt 90.
- **Personen und Navigation.** [Leas Widget](docs/design/study/afterPersonal.png) öffnete ihren Kurs ohne Bens Plan. Bens Portfolio war bei Beschränkung auf Lea sowie separat bei deaktivierten Fristen in Kalender und Widgets ausgeblendet. Bei Freigabe öffnete der Kalender direkt das Portfolio. Sprache navigiert nur, ohne Timerstart oder Abschluss.
- **[Fokus](docs/design/study/afterFocus.png).** Nach drei Minuten pausiert, neu geladen und bei 22:00 fortgesetzt. Nach Wechsel zu Ben und Neuladen nach Ablauf erhielt nur Lea 25 Minuten für AuD. Der laufende Timer ist lokaler Sitzungszustand (`fc.study.focus`), kein zusätzlicher Sync-Bereich. Der Backup-Rundlauf bewahrt abgeschlossene Lernzeiten und offene Fristen mit 100 % Fortschritt, übernimmt aber keinen laufenden Timer.
- **[ICS-Vorschau](docs/design/study/afterImport.png).** Eine lokale Datei mit Blockkurs und Abgabe blieb bis zur Bestätigung ohne Schreibwirkung. Der Kurs wurde für Lea nur am 27. Dezember gespeichert. Wiederholungen verwenden konkrete Daten im Importfenster. Die Zuordnung nach Titel bleibt eine Heuristik; bei Bedarf nach dem Import korrigieren.
- **Messung.** Je 256 Kombinationen für Plan, Fristen, Fokus und Dashboard. Keine zu kleinen geprüften Tasten, abgeschnittenen Beispieltitel oder gemessenen Überläufe. Nächster Kurs und Fokus-Startknopf im ersten Blickfeld.

**Offen:** Echte Android-Abnahme beim Standby und Aufwachen, externe Hochschul-Feeds und Live-Sync. Die Teilnehmerauswahl begrenzt die Anzeige, nicht den Zugriff anderer Geräte auf bereits synchronisierte Studieninhalte.

## 22 · Abfahrten

**Ziel.** Vor der Haustür entscheiden: Welche Fahrt erreiche ich noch, wann muss ich los und komme ich rechtzeitig an? Ein Ausfall muss auch ohne Farbe und ohne Öffnen der Wapp verständlich sein.

**Ist-Zustand · `bc55108`, Dienstag, 22. Dezember 2026, 07:40 Uhr.** [Tablet](docs/design/departures/tablet.png) · [Smartphone](docs/design/departures/phone.png) · [Widgets S/M/L](docs/design/departures/widgets.png) · [Leerzustand](docs/design/departures/empty.png). Lokales Chrome, Wally hell, fiktive Fahrten, simulierte Antworten und Kartenkacheln, externe Anfragen blockiert. Sechs Minuten Fußweg zum Marktplatz: 07:43 ist zu knapp, 07:47 fällt aus, 07:51 ist erreichbar. Das S-Widget findet den richtigen Bus, nennt aber elf Minuten bis zur Abfahrt statt fünf bis zum Aufbruch. Die Route „Schule“ empfiehlt trotz Ausfall 07:57. Die passende Alternative fährt dann schon seit sechs Minuten.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Haltestelle und Richtung klar, Aufbruch und Abfahrt leicht zu verwechseln. |
| Fokus | 2/5 · Zwei unbrauchbare Fahrten vor der erreichbaren; Ausfall als Hauptroute. |
| Einfachheit | 3/5 · Direkte Bearbeitung, aber Anbieterwahl und zwei verschiedene Plus-Aktionen im Kopf. |
| Eigenständigkeit | 4/5 · Gehzeit, Linien, Umstiege und Karte machen die Tafel alltagstauglich. |
| Konsistenz | 1/5 · Dieselbe ausgefallene Verbindung erscheint im Widget ohne Warnung. |
| Raumnutzung | 3/5 · Gute Tablet-Spalten; mobil verdrängen weitere Haltestellen die erste Route. |
| Interaktion | 2/5 · Alternative öffnet ihre Karte, ist aber nur 36 px hoch. |
| Ästhetik | 3/5 · Gut erkennbare Linien; blasse Hinweise und viele gleich gewichtete Zeitangaben. |

**Messung.** Je 256 Kombinationen für Wapp und Dashboard (acht Formate zwischen 360 und 1440 px, acht Stile, hell/dunkel, DE/EN). In allen 256 Wapp-Proben mindestens eine Taste unter 44 × 44 px. In 64 lag die erste erreichbare Zeile nicht vollständig im ersten Blickfeld. In 96 Wapp- und 38 Dashboardproben war mindestens eine Richtung zu breit, in acht Dashboardproben der Widgetinhalt zu hoch. [Karte der Alternative](docs/design/departures/map.png), [Route](docs/design/departures/route.png) und [Haltestelle](docs/design/departures/stop.png) geöffnet und jeweils zur Tafel zurückgekehrt.

**A · Aufbruch zuerst (empfohlen).** [Tablet](docs/design/departures/tabletA.png) · [Smartphone](docs/design/departures/phoneA.png) · [Widgets S/M/L](docs/design/departures/widgetsA.png). Die erste erreichbare Fahrt steht einmal hervorgehoben oben. Darunter bleiben Ausfall, zu knappe Fahrten und Alternativen sichtbar. Die Route zeigt ihre tatsächlichen Start- und Ankunftszeiten. Mobil folgt die erste Route vor weiteren Haltestellen. **B · Chronologische Tafel.** [Tablet](docs/design/departures/tabletB.png) · [Smartphone](docs/design/departures/phoneB.png). Leichter mit dem Aushang zu vergleichen, aber bei mehreren Ausfällen muss man die passende Zeile suchen. Beide Varianten sind statische Entwürfe, keine Umsetzung.

| Empfehlung | Risiko und Gegenmaßnahme |
| --- | --- |
| AB1 · Aufbruch und Abfahrt | **Hoch.** Bei neun Minuten Gehzeit und elf Minuten bis zur Abfahrt lautet die Anzeige „Jetzt! (11m)“. [Gehzeit](src/lib/departures.ts) vor dem Runden abziehen, Restzeit und Uhrzeit des Aufbruchs von der Abfahrt trennen. Keine Empfehlung für vergangene oder zu knappe Fahrten. |
| AB2 · Zielzeit | **Hoch.** Die [Routenkarte](src/departures/DeparturesModule.tsx) zieht die Dauer der ersten Fahrt von der Zielzeit ab. Bei ÖPNV stattdessen nur tatsächlich angebotene, nicht ausgefallene Verbindungen vergleichen. 07:51 → 08:12 passt für 08:15. In den geladenen Treffern keine passende Fahrt? Das ausdrücklich sagen, nicht auf den ganzen Tag schließen. Gehzeit nicht doppelt zählen. Auto/Rad als Schätzung, ohne Verkehrsdaten entsprechend kennzeichnen. |
| AB3 · Datenstand | **Hoch.** Beim [Teilausfall](docs/design/departures/partial.png) steht oben grün 07:42, obwohl der Schulbus noch von 07:40 stammt. Reine Planzeit wurde als „pünktlich“ ausgegeben. Je Halt und Route letzten Erfolg führen, alte Antworten nach Wechsel verwerfen, funktionierende Quellen weiter aktualisieren. Plan, Echtzeit, Laden, [Fehler](docs/design/departures/offline.png) und veraltete Daten trennen. Bei veralteten Daten keinen Aufbruch empfehlen. |
| AB4 · Widgets und Sprache | **Hoch.** [Ausfall](docs/design/departures/cancelWidgets.png), [zu kurze Gehzeit](docs/design/departures/missedWidgets.png) und [ausgefallene Route](docs/design/departures/routeWidgets.png) erscheinen als normale Fahrten. Beim Laden, [offline](docs/design/departures/offlineWidgets.png) und bei [leerer Antwort](docs/design/departures/emptyWidgets.png) dieselbe Meldung. Eine gemeinsame Auswahl für Wapp, [Widgets](src/dashboard/widgets/DeparturesWidget.tsx) und [Sprache](src/voice/answers.tsx). S zeigt Aufbruch und Bus, M zusätzlich Störung oder Alternative, L auch Route. Keine falsche Ersatzfahrt bei unbekanntem Sprachziel. |
| AB5 · Personen | **Mittel.** [Bens Gerät](docs/design/departures/personal.png) zeigt Leas Schulbus, weil der erste Eintrag gewinnt. Auf dem Wandgerät „Alle“, auf persönlichen Geräten eigene und gemeinsame Einträge, eigene zuerst. Gleiche Auswahl für Ansage und Widget; beim Öffnen zur gewählten Karte. Keine fremde Fahrt als Ersatz. Filter sind kein Zugriffsschutz. |
| AB6 · Bedienung | **Mittel.** Ein Plus mit beschrifteter Wahl „Haltestelle“ oder „Route“, Anbieterwahl in den bestehenden Einstellungen. Lange Ziele umbrechen, Alternativen und Bearbeitung mit mindestens 44 × 44 px. Nach Karte und Bearbeitung Fokus, Person und Scrollposition wiederherstellen. |
| AB7 · Standort und Speicherung | **Hoch, Codebefund.** [Haltestellen-](src/departures/StopEditor.tsx) und [Routensuche](src/departures/RouteEditor.tsx) verwenden bei fehlgeschlagener Ortung ungefragt den ersten Wetterort. Nur nach ausdrücklicher Auswahl verwenden. Der erste Routenstart bleibt als separater Standardort auch nach Routenlöschung in [Backup](src/lib/backup.ts) und bei aktivem [Sync](src/lib/familyDomainBridge.ts). Künftig nur auf Wunsch speichern, vorhandenen Standard sichtbar und separat löschbar machen. Bestehende Routen erhalten, Schlüssel lokal belassen. |

### Nachprüfung Abfahrten

**Freigegeben und umgesetzt: A · Aufbruch zuerst, AB1–AB7.** [Tablet](docs/design/departures/afterTablet.png) · [Smartphone](docs/design/departures/afterPhone.png) · [Widgets S/M/L](docs/design/departures/afterWidgets.png) · [Leerzustand](docs/design/departures/afterEmpty.png). Gleiche lokale Fahrpläne und Uhr wie bei der Bestandsaufnahme.

- **Aufbruch und Ziel.** Um 07:40 zeigen Tafel und Widgets für Linie 15 den Aufbruch um 07:45 und die Abfahrt um 07:51. Die Route nutzt die Verbindung 07:51 → 08:12 für das Ziel 08:15. 07:47 bleibt als Ausfall, 08:32 als zu spät sichtbar. Grenzfall knapp unter sechs Minuten Gehzeit und Ziel nach Mitternacht zusätzlich automatisiert geprüft. Eine Zielzeit bezieht sich auf ihr nächstes lokales Vorkommen, die Auswahl nur auf geladene Fahrten.
- **Datenstand.** Beim [Teilausfall](docs/design/departures/afterPartial.png) um 07:42 bleibt der Schulbus ohne Aufbruchsempfehlung mit Stand 07:40 sichtbar. Die zweite Haltestelle aktualisiert sich unabhängig. Nach Wiederverbindung erscheint der Schulbus wieder. Reine Planzeit, verzögerte Antwort, leere Treffer, Netzfehler, [Ausfall](docs/design/departures/afterCancel.png) und zu knappe Gehzeit sind unterscheidbar.
- **Personen und Sprache.** [Ben](docs/design/departures/afterPersonal.png) sieht den Westbahnhof und die Bürostrecke. Sein Widget öffnete die Tafel ohne Leas Schulbus, die Routentaste im großen Haushaltswidget fokussierte die Schulroute. Die lokal abgefangenen Ansagetexte nannten 07:45 als Aufbruch, 07:51 als Abfahrt und für Ben die RE 4. Bei unbekanntem oder fremdem Ziel keine Ersatzroute.
- **Ortung und Standardstart.** Nach simulierter fehlgeschlagener Ortung lösten [Haltestelle](docs/design/departures/afterStop.png) und [Route](docs/design/departures/afterRoute.png) erst nach Auswahl des Wetterorts die Umgebungssuche aus. Ohne Zustimmung kein neuer Standardstart. Nach expliziter Speicherung in den [Einstellungen](docs/design/departures/afterSettings.png) separat gelöscht, beide Routen blieben erhalten. Der Personenfilter begrenzt die Anzeige, nicht den Zugriff auf synchronisierte Daten.
- **Bedienung.** Je 256 Kombinationen für Wapp und Dashboard. Keine gemessenen Überläufe der geprüften Karten, Beispieltexte oder Widgetinhalte, keine geprüfte Taste unter 44 × 44 px. Die erste erreichbare Fahrt lag im ersten Blickfeld. Nach Schließen der [Karte](docs/design/departures/afterMap.png) erhielt die gewählte Alternative wieder den Fokus. Speichertasten und Kartendetails bei 360 × 740, 390 × 844 und 740 × 360 erreichbar.

**Offen:** Reale Verkehrs- und Kartendienste, Standortberechtigungen und System-Zurück auf Android, gesprochene Audioausgabe sowie Live-Sync. Der lokale Browserlauf verwendete ausschließlich simulierte Anbieterantworten.

## 23 · Spiele

**Ziel.** Ein Spiel am Motiv erkennen, für die richtige Person und Stufe starten und bei einer Unterbrechung weder Zeit noch die Runde verlieren. Rekorde müssen auch im kleinen Widget fair vergleichbar sein.

**Ist-Zustand · `064dffa`.** [Tablet](docs/design/games/tablet.png) · [Smartphone](docs/design/games/phone.png) · [Gast ohne Rekorde](docs/design/games/guest.png) · [Widgets S/M/T/L](docs/design/games/widgets.png) · [Widgets mobil](docs/design/games/widgetsPhone.png). Lokales Chrome, externe Anfragen blockiert, reduzierte Bewegung, fiktive Familie. Lea, Ben und Mira führen mit je zwei Spitzenplätzen. Lea hat im Minenfeld auf Schwer 1:58 erreicht, Ben auf Leicht 0:29. Die Auswahl stellt beides ohne Stufenangabe nebeneinander.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Motive schnell erkennbar, „Alle“ steht beim Spielen als Gast für die falsche Rolle. |
| Fokus | 2/5 · [Start mobil](docs/design/games/startPhone.png): Design und Podium vor der Hauptaktion. |
| Einfachheit | 3/5 · Einheitlicher [Start](docs/design/games/start.png), aber [Regeln](docs/design/games/rules.png) hinter kleinem Info-Symbol. |
| Eigenständigkeit | 5/5 · Zwölf individuelle Motive und wählbare Spielwelten erhalten. |
| Konsistenz | 2/5 · Bei Gleichstand widersprechen sich Medaillen, Widget und Rangtext. |
| Raumnutzung | 2/5 · [Im Querformat](docs/design/games/landscape.png) nehmen Navigation und zwei Leisten dem Spielfeld Platz. |
| Interaktion | 2/5 · Keine gemeinsame Pause, Rückkehr verliert Position und Fokus. |
| Ästhetik | 4/5 · Starke Illustrationen, aber viele konkurrierende Hinweise und wiederholte Überschriften. |

**Messung.** Je 256 Kombinationen für Auswahl mit Rekorden, Minenfeld-Start und Dashboard (acht Formate 360–1440 px, acht Stile, hell/dunkel, DE/EN). Auswahl und Start jeweils in 256 Fällen mit mindestens einer Taste unter 44 × 44 px. Beim Start 172 Fälle mit horizontalem Überlauf, in 160 war die Unterkante von „Spielen“ nicht direkt sichtbar. Im Dashboard in allen 256 Proben mindestens ein gekürzter Beispieltext über die vier Größen hinweg. Separat alle zwölf Startseiten geprüft: bei 390 × 844 und 740 × 360 jedes Mal Scrollen nötig, bei 1280 × 800 nie. Minenfeld bei 390 × 844: Taste beginnt bei y = 1003 px.

**A · Spielauswahl zuerst (empfohlen).** [Tablet](docs/design/games/tabletA.png) · [Smartphone](docs/design/games/phoneA.png) · [Rekorde](docs/design/games/scoresA.png) · [Rekorde mobil](docs/design/games/phonescoresA.png). Alle zwölf Motive passen auf das Beispieltablet. Der zweite Tab zeigt Rang und einzelne Wettbewerbe. **B · Rang vor kompakter Liste.** [Tablet](docs/design/games/tabletB.png) · [Smartphone](docs/design/games/phoneB.png). Gut zum Lesen der Namen, aber kleinere Motive und mehr Gewicht auf Wettbewerb. Gemeinsame Entwürfe: [Start](docs/design/games/startA.png) · [Start mobil](docs/design/games/phonestartA.png) · [Pause](docs/design/games/pauseA.png) · [Pause mobil](docs/design/games/phonepauseA.png) · [Widgets](docs/design/games/widgetsA.png). Statische Entwürfe, keine Produktänderung.

| Empfehlung | Risiko und Gegenmaßnahme |
| --- | --- |
| SP1 · Auswahl | **Mittel.** Bei erstem Rekord ändert die Rangspalte das Raster. Stabile Auswahl und eigener Tab „Rekorde“, Gast statt „Alle“, Restzeit nur bei Limit. Beim Zurückgehen Tab, Position und Fokus erhalten: im Versuch fiel die Scrollposition von 1081 auf 0 px. |
| SP2 · Start | **Mittel.** Person, Solo/Duell, Stufe und passende Bestwerte vor „Spielen“. Taste auch quer erreichbar halten, Anleitung und Design aufklappbar. Person für die Runde festhalten, Zweispieler-Modus ohne Einzelrekord erhalten. |
| SP3 · Vergleichbare Rekorde | **Hoch.** „Spielen“ bei [Minenfeld · Schwer](docs/design/games/scores.png) öffnete Leicht. [Die Auswahl](src/games/GamesModule.tsx) übergibt nur die Spiel-ID. Exakte Stufe, Bahnenzahl oder Billardvariante bis zum Start übernehmen, beide Werte aus derselben Kategorie lesen. Bestehende Rekordschlüssel und Backup erhalten. |
| SP4 · Rang und Widgets | **Mittel.** Das [Ranking](src/games/leaderboard.ts) zählt korrekt, M/L verteilen trotzdem Gold, Silber und Bronze. Gleiche Werte erhalten denselben Rang, auch auf Startseite und Einzeltafeln. S zeigt geteilte Führung, M eine Auswahl, T/L weitere Ergebnisse mit eindeutiger Stufe. Bei Platzmangel Anzahl statt abgeschnittener Namen; Widget öffnet Rekorde, leer die Auswahl. Sprachansage für Gleichstände beibehalten. |
| SP5 · Spielzeit | **Hoch.** Vor „Spielen“ stieg der Verbrauch von 420 auf 430 Sekunden. Bei 1794 von 1800 Sekunden ersetzte die [Sperre](docs/design/games/locked.png) das Spiel bei 1804. Nur aktive sichtbare Runden zählen, auch kurze Teilintervalle. Vor Ablauf warnen, pünktlich sperren, keine unfertigen Rekorde. [Gerätelimit](docs/design/games/settings.png) und Öffnungszeiten weiter durchsetzen; keine Verlängerung durch Pause oder Sprachstart. |
| SP6 · Vollbild und Pause | **Hoch.** [Laufende Runde](docs/design/games/play.png): Escape pausiert nicht, „Alle Spiele“ verwirft die Runde. Navigation nur im Spiel ausblenden. Pause, Zurück und Hintergrund stoppen Spieluhren, Physik, Eingaben und Ton; Feld abdecken, bewusst fortsetzen. Bei Abbruch bestätigen, auch bei Spielwechsel per Sprache. Kein Versprechen einer Wiederherstellung nach Prozessende. |
| SP7 · Eingaben | **Hoch, Codebefund.** [Billard](src/games/Pool.tsx) und [Minigolf](src/games/Minigolf.tsx) behandeln `pointercancel` wie Loslassen und können einen gültigen Zug ausführen. Abbruch verwirft die Geste. Beschriftete Steuerung mit 44-px-Zielen, Tastatur- und Tippalternativen für Ziehen und Markieren, vergrößerbare enge Raster. Bestehende Ton-, Ruhezeit-, Haptik- und Bewegungseinstellungen respektieren. |

### Nachprüfung Spiele

**Variante A · SP1–SP4.** [Tablet](docs/design/games/afterTablet.png) · [Smartphone](docs/design/games/afterPhone.png) · [Gast](docs/design/games/afterGuest.png) · [Rekorde](docs/design/games/afterScores.png) · [Widgets S/M/T/L](docs/design/games/afterWidgets.png). Die Auswahl bleibt unabhängig von der Rangliste. Gleiche Ergebnisse teilen sich den Platz. Der Start aus einem Rekord übernimmt die genaue Kategorie, etwa „Minenfeld · Schwer“. Im Duell entfällt der Einzelrekord. Beim Zurückkehren bleiben Tab, Scrollposition und Fokus erhalten.

**SP5–SP7.** Nur sichtbare, aktive Spielzeit zählt, einschließlich Sekundenbruchteilen. Vorbereitung und [Pause](docs/design/games/afterPause.png) verbrauchen keine Zeit. [Warnung](docs/design/games/afterWarning.png), [Sperre](docs/design/games/afterLocked.png) und Tageswechsel mit simulierter Uhr geprüft. Die [Runde](docs/design/games/afterPlay.png) bleibt während der Pause erhalten. Über die Sprachsteuerungsbrücke einen Wechsel von Lea zu Ben angefordert: Abbrechen erhielt Leas geöffnetes Minenfeld, Bestätigen öffnete Bens Paddel-Duell. [Zielsteuerung](docs/design/games/afterAim.png), abgebrochene Ziehgesten und [Rasterzoom](docs/design/games/afterZoom.png) geprüft.

**Nachweis.** Alle zwölf Spiele bei 390 × 844, 740 × 360 und 1280 × 800 ohne Scrollen [gestartet](docs/design/games/afterStart.png), auch [quer](docs/design/games/afterLandscape.png), pausiert und nach Bestätigung verlassen. In der wiederholten Browser-Matrix für Auswahl, Start und Dashboard keine Beanstandungen bei den geprüften Größen und Überläufen. Vergrößerte Minenfeld-Zellen in 13 Stichproben mindestens 45 px. `npm run check` (935 Tests, 120 Dateien), `npm run build` und `npm run test:ui` bestanden.

**Offen:** Auf Android System-Zurück, Home, native Unterbrechungen, Gestenränder, Ton und Haptik prüfen. Nach Beenden des App-Prozesses ist die laufende Runde nicht wiederherstellbar.

## 24 · Standby

**Ist-Zustand ohne Fotos.** [Tablet](docs/design/standby/ist1280.png) · [Mobil](docs/design/standby/ist390.png) · [Quer](docs/design/standby/ist740.png) · [Vollbilduhr](docs/design/standby/clock.png). Die Uhr funktioniert ohne Bilder. Der Einstellungsbereich zeigt von 1709 px nur 591 px, mobil 255 von 1539 px und quer 51 von 1327 px. Je 15 gerenderte Schaltflächen unterschreiten in mindestens einer Richtung 44 px.

**Statische Entwürfe.** [A · Vorschau zuerst](docs/design/standby/A.png) macht das Ergebnis vor dem Start sichtbar. [B · Sammlung zuerst](docs/design/standby/B.png) verkürzt den Weg zum Import. Die fünf Minuten sind ein Beispiel, keine Änderung des Standardwerts.

- **ST1 · A.** Mobil eine Scrollfläche, auf dem Tablet Vorschau und Sammlung nebeneinander. Aktuellen Modus und Startzeitpunkt nennen.
- **ST2 · Bedienung.** Optionen nach Bedarf öffnen, mindestens 44 × 44 px, Sortieren auch ohne Ziehen. Auswahl und Reihenfolge erhalten.
- **ST3 · Foto-Widget, hohes Risiko.** [Codebefund](src/dashboard/widgets/PhotosWidget.tsx): Bei leerer Auswahl erscheinen alle lokalen Fotos im Wechsel. Stattdessen „Fotos auswählen“ anbieten; bei Auswahl die Reihenfolge des Rahmens verwenden.
- **ST4 · Rückkehr.** Manuell Bedienung beim Start kurz zeigen, bei Tastaturfokus sichtbar halten. Automatisch mit einem Tipp zurück, ohne die darunterliegende Aktion auszulösen. Spiel bleibt pausiert.
- **ST5 · Energie, hohes Risiko.** [Getrennte Zeitgeber](src/App.tsx) erlauben einen Rahmenstart trotz Schlafzustand. Abdunkeln priorisieren, Bildwechsel im Schlaf stoppen und beim Aufwachen keinen zweiten automatischen Bildschirm verlangen. Manuell gestartete Anzeige erhalten.

**A · ST1–ST5 lokal umgesetzt.** [Tablet](docs/design/standby/after1280.png) · [Mobil](docs/design/standby/after390.png) · [Quer](docs/design/standby/after740.png). In der Startansicht ohne Fotos in allen drei Formaten keine sichtbare Taste unter 44 × 44 px. Vollbilduhr geöffnet und per Escape verlassen. Noch offen: Fotoauswahl und Widget, Sortieren, Fokus und Spielpause im Zusammenspiel, Android-Dimmung, Ruhezeit und Aufwecken per Geräusch.

## 25 · Android

**Quelltextprüfung, keine Geräteabnahme.** Im [Launcher](src/apps/AppsModule.tsx) stehen bis zu zwei Rollenhinweise vor der Suche. Geräteinfo und Systemeinstellungen konkurrieren mit dem App-Start. Das [1×1-Widget](src/dashboard/widgets/AppWidget.tsx) hat einen Buchstabenersatz, aber das [Dashboard](src/dashboard/Dashboard.tsx) verwirft Startfehler.

**A · Raster behalten:** `Android  [Gerät ⋯]` → `[Apps suchen]` → `[Alle | Kategorien]  [Verwalten]` → Originalsymbole mit Namen. **B · Liste:** `[Symbol] Name … [⋯]` je Zeile. B erleichtert lange Namen, zeigt aber weniger Apps.

- **AN1:** A, Suche mobil über die volle Breite, auf Tablet neben den Tabs. Ansichtsreihenfolge erhalten.
- **AN2:** Geräteinfo, System und optionale Standardrollen bündeln. Keine automatische Änderung einer Android-Rolle.
- **AN3:** Verwalten als explizite Alternative zum langen Drücken. System-Apps schützen, Deinstallation nur im Android-Dialog, Abbruch nicht als Erfolg melden.
- **AN4:** Ladefehler mit Wiederholen von Aktionsfehlern trennen. Startfehler auch beim Widget als Toast anzeigen. Verknüpfung nicht automatisch löschen oder nach Anzeigename ersetzen.
- **AN5:** Zurück schließt erst Dialog, Verwaltung und Suche, dann Rückkehr zum Dashboard. Nach App-Wechsel Filter und Position erhalten. Auf Hardware mit Systemgesten, Tastatur, Rollenwechsel, Paketänderung und Widget prüfen. PWA ohne Android-Aktionen belassen.

**Nachprüfung · A und AN1–AN5 lokal umgesetzt.** [Tablet](docs/design/android/after1280.png) · [Mobil](docs/design/android/after390.png) · [Quer](docs/design/android/after740.png). Acht simulierte Apps mit Buchstaben statt nativer Symbole, kein horizontaler Überlauf im Raster. Nach „Kamera“ gesucht, Verwaltung geöffnet, bei System-App keine Deinstallation angeboten. Drei simulierte Zurück-Ereignisse schlossen Menü, Verwaltung und Suche; alle acht Apps wieder sichtbar. Keine native Geräteabnahme. `npm run check` (935 Tests), Build und UI-Smoke bestanden.
## 26 · Wapps Store

**Ist:** [Tablet](docs/design/store/ist1280.png) · [Mobil](docs/design/store/ist390.png) · [Timer](docs/design/store/detail.png). Lokal bei 1280 × 800 und 390 × 844 keine sichtbaren Katalogbuttons unter 44 × 44 px. Escape aus dem Detail erhielt die Suche „Timer“. [A · Themenreihen](docs/design/store/A.png) bewahrt die Orientierung, [B · Raster](docs/design/store/B.png) vermeidet horizontales Blättern. Statische Entwürfe.

- **WS1:** A behalten, „Nicht installiert“ unabhängig von Kategorie kombinierbar machen. Bei knapper Höhe Filter zusammenfassen.
- **WS2:** Suche und Kategorie beim Statuswechsel erhalten, Filter gemeinsam zurücksetzen. Rückkehrposition und Fokus erhalten.
- **WS3:** Demo mit Beispieldaten von Installation und Öffnen trennen. Widget-Vorschau als Beispiel kennzeichnen.
- **WS4:** Fehler beim Speichern von Berechtigungen nicht als Installationsfehler melden. Auswahl für erneuten Versuch erhalten, keine zusätzlichen Rechte gewähren.
- **WS5:** Entfernen je Typ erklären. Eingebaute Wapps werden deaktiviert, bei Paketen entfernt `uninstallBundledWapp` auch den Widget-Zustand. Keine pauschale Wiederherstellungszusage. Pflicht-Wapps schützen.

**Nachprüfung · A und WS1–WS5 umgesetzt.** [Tablet](docs/design/store/after1280.png) · [Mobil](docs/design/store/after390.png) · [Installation](docs/design/store/progress.png). Im lokalen Testprofil „Medikamente“ aus „Nicht installiert“ gewählt. Während der Installation war die Taste gesperrt, anschließend erschien „Wapp öffnen“. Die Animation zeigt Aktivität, keinen gemessenen Download. Bei reduzierter Bewegung entfällt die Mindestdauer von 850 ms. „Timer“ blieb beim Tabwechsel erhalten. Paketfehler und erneute Rechtevergabe nicht im Browser simuliert.

## 27 · Einstellungen

**Ist-Zustand.** Lokales Chrome, Wally hell, DE, drei fiktive Personen, externe Anfragen blockiert. Sieben Bereiche in drei Formaten geprüft, nicht sämtliche Wapp-Plugins. [Tablet](docs/design/settings/ist1280.png) · [Smartphone](docs/design/settings/ist390.png) · [Querformat](docs/design/settings/ist740.png). Orientierung 2/5, Raumnutzung 2/5, Bedienung 2/5, visuelle Konsistenz 4/5. Die Gruppierung am Tablet hilft, mobil verschwinden die Überschriften. Bei 390 × 844 passen zwei der 17 Ziele vollständig in die 348 px breite Leiste (Inhalt 2470 px).

**Befunde.** Der Familieninhalt ist mobil 537 statt 348 px breit, am Tablet 918 statt 842 px. Nach Scrollen ans Ende von Design starten [Töne](docs/design/settings/sounds.png) und [Sicherung](docs/design/settings/backup.png) mobil jeweils 371 px unterhalb des Anfangs, quer 344 px. Damit verschwinden Hauptschalter und wichtige Hinweise. In Töne bzw. Gerät unterschreiten fünf bzw. vier sichtbare Button-Rechtecke 44 px in mindestens einer Richtung.

**Statische Entwürfe.** [A · Übersicht mobil](docs/design/settings/A.png) und [Tablet mit Seitenleiste](docs/design/settings/tabletA.png): Bereiche über Gruppen und Suche finden. [B · Direkteinstieg mit Auswahl im Titel](docs/design/settings/B.png): ein Schritt weniger zur Familie, andere Ziele bleiben versteckt. Kompakter Personeneditor für beide Varianten, keine Entfernung vorhandener Funktionen.

| Empfehlung | Funktionsrisiko und Gegenmaßnahme |
| --- | --- |
| ES1 · A | **Mittel.** Übersicht nur beim allgemeinen Einstieg auf kleinen Geräten. Wapp-Zahnrad, Kalender-Unterseiten und Ersteinrichtung direkt öffnen. Nur verfügbare Bereiche und ihre Beschreibungen durchsuchen, keine Nutzerdaten. Externe Module nach tatsächlicher `miniapp:`-ID statt `ext:` sortieren. |
| ES2 · Orientierung | **Hoch.** Neue Bereiche oben beginnen, beim Rückweg Fokus, Suchbegriff und Position der Übersicht wiederherstellen. „Fertig“ schließt; Zurück nimmt zuerst die aktuelle Ebene zurück. Keine zusätzlichen Dialogstapel. |
| ES3 · Familie | **Hoch.** Personenauswahl mit Avatar-Tabs, Farbe und Avatar umbrechen. Kalenderanzahl, Demo-Markierung, Reihenfolge und Löschbestätigung erhalten. Änderungen über stabile Personen-ID zuordnen. |
| ES4 · Bedienung | **Mittel.** Mindestens 44 × 44 px, lange Beschriftungen umbrechen. Hauptschalter vor Detailoptionen, verborgene Werte erhalten. Ruhezeiten nicht an den allgemeinen Sound-Schalter koppeln. |
| ES5 · Speichern | **Hoch.** [Sprachsteuerung](src/settings/VoiceTab.tsx) hält Schlüssel zunächst lokal im Formular, Anbieterwechsel ersetzt den Entwurf. Ungespeicherte Änderungen kenntlich machen und vor Verwerfen schützen. Keine automatische Übermittlung; veraltete Prüfergebnisse nach Änderungen entfernen. |
| ES6 · Daten | **Hoch.** Sicherung zuerst, Demo und Zurücksetzen separat aufklappbar. [Import](src/lib/backup.ts) kann auch nach Dateiprüfung fehlschlagen; Fehler im [Formular](src/settings/BackupTab.tsx) auffangen, ebenso beim Entfernen der Demo. Rückmeldung als Overlay, Bestätigungen und Sicherungsformat erhalten. |

### Nachprüfung Einstellungen

**ES1–ES2 · Übersicht und Rückkehr.** [Mobil](docs/design/settings/afterIndex.png) · [Tablet](docs/design/settings/after1280.png). Der allgemeine Einstieg zeigt bis 760 px eine durchsuchbare Übersicht, bei leerer Familie die Einrichtung. Der direkte Einstieg aus Einkauf öffnete ohne Umweg Einkauf. Nach der Rückkehr aus „Sprachsteuerung“ blieben Suchbegriff und Tastaturfokus erhalten. Nach Wechsel von Design zu [Töne](docs/design/settings/aftersounds.png) und Sicherung jeweils 0 statt 371 px Startversatz auf dem Smartphone.

**ES3–ES4 · Familie und Bedienung.** [Smartphone](docs/design/settings/after390.png) · [Querformat](docs/design/settings/after740.png). Ben umbenannt, zurück zu Lea gewechselt und deren unveränderten Namen geprüft. In 64 Kombinationen (acht Stile, hell DE/dunkel EN, 360, 740, 820 und 1280 px) kein horizontaler Überlauf im Familieneditor und keine sichtbaren Tasten unter 44 × 44 px. Die sieben zuvor betrachteten Bereiche bei 390 × 844, 740 × 360 und 1280 × 800 erneut geprüft. Der UI-Smoke misst jetzt auch den inneren Familienbereich und prüft den Einstieg in die Sicherung.

**ES5–ES6 · Eingaben und Daten.** [Verwerfen](docs/design/settings/afterDiscard.png) nach Anbieterwechsel und „Fertig“ abgebrochen, der Testentwurf blieb erhalten. Über Escape bewusst verworfen. Keine Übermittlung an einen Anbieter. [Sicherung](docs/design/settings/afterbackup.png): ungültige Datei abgewiesen, Zurücksetzen abgebrochen, anschließend mit synthetischen Daten und simuliertem Dateidialog exportiert. Beim Einspielen einer geänderten Kopie einen Speicherfehler ausgelöst. Die Fehlermeldung erschien, der bisherige Name blieb gespeichert.

**Offen:** Android-System-Zurück und Bildschirmtastatur am Gerät, externe Wapps mit eigenen Einstellungen sowie die abschließende bereichsübergreifende Prüfung. Keine persönlichen Sicherungen oder echten Zugangsdaten verwendet.

## Zusatzreview Sprachbutton und Sprachbox

**22. Dezember 2026 · Variante A und S1–S5 freigegeben, umgesetzt und [lokal nachgeprüft](#nachprüfung-sprachbutton-und-sprachbox).** Globales Bedienelement, keine zusätzliche Wapp. [Sprachbutton](src/voice/VoiceButton.tsx) · [Layout](src/voice/voice.css) · [Android-Rückweg](src/App.tsx). Lokaler Browser mit simuliertem Android-Wortdienst und Gespräch, ohne Mikrofonzugriff, echte Schlüssel oder externe Verbindungen.

**Ist-Zustand.** Der runde Button bleibt mit 54 px mobil bzw. 60 px am Tablet gut erreichbar. Die helle Karte lässt den Kontext sichtbar. Allerdings sieht das Mikrofon bei manueller Aktivierung, lokalem Warten auf „OK Wally“ und laufendem Gespräch fast gleich aus. Gerade am gemeinsam genutzten Wandgerät lässt sich so kaum erkennen, ob ein Gespräch läuft oder nur das Aktivierungswort erkannt werden kann.

![Manuell, Aktivierungswort und Gespräch beenden](docs/design/voice/symbole.png)

**Ausdrücklicher Wunsch:** Das frühere Fünf-Balken-Symbol aus dem Stand vor `1ef9606` wiederverwenden, einschließlich der sanft zeitversetzten Bewegung. [Ist](docs/design/voice/idle.png) · [Waveform-Entwurf](docs/design/voice/wave.png). Die Bewegung signalisiert Bereitschaft, keinen gemessenen Audiopegel.

![Von links: Ist, A und B](docs/design/voice/vergleich.png)

**Empfehlung A – schwebende Gesprächskarte.** [Telefon](docs/design/voice/draftA.png) · [Tablet](docs/design/voice/draftTablet.png). Status und Schließen bleiben oben, nur der Inhalt scrollt, Eingabe und Senden bleiben unten. Das Stoppsymbol sitzt genau dort, wo man gestartet hat. **B – [unteres Blatt](docs/design/voice/draftB.png)** bietet größere Schrift, verdeckt aber die mobile Navigation und verschiebt den Gesprächsabbruch. Die Bilder sind Entwürfe, keine Funktionsnachweise.

| Punkt | Befund und Gegenmaßnahme |
| --- | --- |
| S1 · Status | [Heute](docs/design/voice/before.png) bleibt selbst bei „Wally spricht“ das Mikrofon sichtbar. Manuell: Mikrofon. Android mit erfolgreich gestartetem Aktivierungswort: alte Waveform. Ruhezeit: pausiert kennzeichnen. Verbindungsaufbau und Gespräch: Stopp. Keine laufende Welle bei Fehler, Worttest oder pausiertem Dienst. Bewegung bei reduzierter Bewegung abschalten. |
| S2 · hoch · Gespräch beenden | Simuliertes Android-Zurück aus dem Kalender öffnete das Dashboard, die Karte blieb offen und das Sitzungssignal war nicht abgebrochen. Zuerst die Sprachsitzung beenden, erst beim nächsten Zurück navigieren. Escape, Schließen und Stopptaste über denselben Abbruch führen; Fokus zurückgeben. |
| S3 · Bedienung | Schließen misst 34 × 34 px. Nach Scrollen lag die Oberkante bei [740 × 360](docs/design/voice/long740.png) bei −112 px, bei [360 × 420](docs/design/voice/long360.png) bei −188 px. [Tablet](docs/design/voice/long1280.png) bietet mehr Platz. Fixer Kopf mit mindestens 44 × 44 px Schließen, scrollbarer Inhalt, lange Wörter umbrechen (Stresstest: 1240 px innere Überbreite). |
| S4 · Text und Fehler | [Ohne Mikrofon](docs/design/voice/typing.png) bleibt Text möglich, aber das Beispiel wird abgeschnitten. Nach Verbindungsabbruch erschienen [zwei Fehler und zwei Einstellungswege](docs/design/voice/error.png). Kurze Eingabehilfe, „Senden“, Textmodus klar benennen. Nur den aktuellen Fehler mit passender Aktion zeigen. „Nochmal sprechen“ darf nicht als erfolgreicher Neustart des Wortdienstes erscheinen. |
| S5 · hoch · Entwurf | Nach 30 Sekunden ohne Aktivität leert `close()` auch ungesendeten Text. Mikrofon und Verbindung trotzdem pünktlich schließen, ungesendeten Entwurf nur flüchtig für den Wiedereinstieg halten. Bei bewusstem Schließen oder Hintergrundwechsel verwerfen. Nie automatisch senden oder einen Entwurf löschen, bevor der Sender bereit ist. |

### Nachprüfung Sprachbutton und Sprachbox

**S1 · Bereitschaft und Gespräch.** [Fünf Balken](docs/design/voice/after-idle.png) nach erfolgreichem Android-Startaufruf, bei reduzierter Bewegung statisch. [Ruhezeit](docs/design/voice/after-quiet.png) mit Pausenzeichen, verspätetes Aktivierungsereignis ignoriert. Bei [Startfehler](docs/design/voice/after-failed.png) keine Welle und kein versehentlicher Gesprächsstart beim Loslassen nach langem Druck. Die Anzeige ist eine Dienstbestätigung, kein Audiopegel.

**S2–S3 · Gesprächskarte A.** [Antwort](docs/design/voice/after-speaking.png) · [Tablet](docs/design/voice/after-long1280.png) · [Querformat](docs/design/voice/after-long740.png) · [geringe Höhe](docs/design/voice/after-long360.png). Simuliertes Android-Zurück beendete die Sitzung, erhielt den Kalender und gab den Fokus an den Sprachbutton zurück. Schließen nach Scrollen 44 × 44 px und im sichtbaren Bereich. Langes Testwort ohne horizontale Überbreite. 48 Kombinationen aus acht Stilen, hell DE/dunkel EN und drei Größen (360 × 740, 740 × 360, 1280 × 800) mit simulierter Antwort ohne Überlauf oder zu kleine Sprachziele.

**S4–S5 · Eingabe.** [Textmodus](docs/design/voice/after-typing.png) und [Verbindungsfehler](docs/design/voice/after-error.png) getrennt. Bis zur Sendebereitschaft bleibt „Senden“ gesperrt. Nach 30 Sekunden Inaktivität wurde die Verbindung abgebrochen; beim manuellen Neustart war der Entwurf ohne automatischen Versand vorhanden. Ablauf nach zwei Minuten, bewusstes Schließen, Seitenwechsel in den Hintergrund und Aktivierung per Wort verwarfen ihn. Adaptertests prüfen geschlossene Sendekanäle für beide Anbieter.

**Offen:** Echte Android-Aufnahmefreigabe, Worterkennung, Audiowechsel, System-Zurück, Bildschirmtastatur und Live-Anbieter. Die lokale Simulation ersetzt diese Abnahme nicht.
