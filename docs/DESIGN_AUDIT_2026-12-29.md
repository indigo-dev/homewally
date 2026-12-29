# HomeWally · Design-Audit vom 29. Dezember 2026

**Ergänzung nach dem ersten Durchgang** — [Einstellungen mit 34 Bereichen, zehn weiteren Befunden und vier visuellen Entwürfen](SETTINGS_AUDIT_2026-12-29.md) · [Lokaler Vergleich in drei Größen](design/audit-2026-12-29/einstellungen.html). Zusammen 29 Befunde und die separate Entscheidung DR26-20. Die folgenden Zahlen und Prüfgrenzen beschreiben den ersten Durchgang.

**Entscheidungsrunde abgeschlossen.** [Alle 29 Befunde und ihre beschlossenen Maßnahmen](../DESIGN_REVIEW.md#entscheidungen-zum-audit-vom-29-dezember-2026) sind dokumentiert. Die [Nachprüfung](../DESIGN_REVIEW.md#nachprüfung-der-29-änderungen) dokumentiert die Umsetzung. Die folgenden 19 Befunde, Messwerte und zwei visuellen Entwürfe beschreiben den Ausgangszustand. DR26-20 ist die separate Navigationsfrage.

[Zurück zum Design-Review](../DESIGN_REVIEW.md) · [Farbtabelle](#farbmessung) · [Regelabdeckung](#regelabdeckung) · [Prüfumfang](#prüfumfang)

## Kritisch für Vertrauen und Daten

### DR26-01 · Die Terminkachel verrät Medikament und Dosis

**Hoch · Browser und Code · §2, §7, §9.** Auf dem [Wand-Tablet ist „Diskrete Kacheln“ eingeschaltet](design/audit-2026-12-29/discreet-setting.png). Bei aktivierter, zusammengefasster Kalenderanzeige steht trotzdem [„18:30 Magnesium (300 mg)“ unter Termine](design/audit-2026-12-29/discreet.png). Die Einstellung verspricht ausdrücklich, Namen auf der Übersicht auszublenden. Das betrifft einen zweiten Ausgabeweg auf derselben Seite. Die Demo enthält ausschließlich fiktive Einträge.

[Kalenderquelle](../src/lib/meds.ts#L743) erzeugt für eine einzelne Einnahme einen Klartexttitel. [Termine](../src/dashboard/widgets/EventsWidget.tsx#L20) übernimmt ihn, das [Medikamente-Widget](../src/dashboard/widgets/MedsWidget.tsx#L77) berücksichtigt die Diskretion. **Vorschlag und Abnahme** — sensible Einträge zentral vor der Ausgabe auf gemeinsamen Flächen behandeln. Bei eingeschalteter Option dürfen weder Name noch Dosis über sichtbaren Text, zugängliche Namen oder Vorschauen der Übersicht erscheinen. Einzel- und Gruppenmodus prüfen, auch nach Drehung. Umfang der neutralen Anzeige gemeinsam festlegen.

### DR26-02 · Letzte Person abwählen erweitert den Teilnehmerkreis

**Hoch · Browser und Code · §2, [Fachregeln](../specs/engineering.md#fachlogik-und-datenschutz).** Medikamente → Einstellungen → [nur Max](design/audit-2026-12-29/scope-one.png) → Max antippen. [„Alle“ wird aktiv](design/audit-2026-12-29/scope-all.png), der gespeicherte Eintrag für Medikamente entfällt. Nach „Fertig“ ist [auch Mamas Einnahme sichtbar und bestätigbar](design/audit-2026-12-29/scope-result.png). Separater Test mit explizitem `meds: []` beim Laden ergab ebenfalls den ganzen Haushalt.

[Auswahl](../src/settings/wappPlugins/shared.tsx#L10) und [Speicherung](../src/modules/miniAppsStore.ts#L180) behandeln leere Auswahl ausdrücklich als „Alle“. Das ist ein Konflikt mit der Vorgabe zur leeren Freigabe. Der Wechsel wird angezeigt, kann aber unbeabsichtigt passieren. Auch [Entfernen der letzten Person](../src/modules/miniAppsStore.ts#L192) löscht die Einschränkung laut Code. **Vorschlag und Abnahme** — Ausweitung auf alle nur nach bewusster Wahl von „Alle“. Leere Teilnahme als Einrichtungshinweis oder letzte Abwahl blockieren. Bestehende Haushalte ohne Einschränkung bei der Migration berücksichtigen. Wapp, Kalender und Widgets zusammen testen. Das ist keine Aussage über Backend-Berechtigungen.

### DR26-03 · Abhaken geht beim schnellen Wechsel verloren

**Hoch · Browser und Code · DS-18, §7.** Normale Bewegung, erster offener Zettel bzw. erster Artikel → sofort Übersicht → nach mindestens 850 ms gespeicherten Zustand lesen. Die Bestätigungsanimation war in beiden Fällen angelaufen.

| Aktion | Abstand der Klicks | Gespeichert nach Wechsel | Kontrolllauf ohne Wechsel |
| --- | ---: | --- | --- |
| Pinnwand | 132 ms | 1 erledigt → 1 | 1 → 2 |
| Einkauf | 117 ms | 9 Artikel → 9 | 9 → 8 |

[useCheckOff](../src/lib/useCheckOff.ts#L15) räumt vor dem 440-ms-Abschluss ausstehende Timer ab. [Einkauf](../src/shopping/ShoppingModule.tsx#L307) hat einen eigenen 450-ms-Timer. Auch mit reduzierter Bewegung waren dort nach 120 ms noch neun, nach 720 ms acht Artikel gespeichert. **Vorschlag und Abnahme** — Speicherung vom Lebenszyklus der Ansicht lösen, Person, Objekt und Berechtigung vor Abschluss prüfen. Mit und ohne reduzierte Bewegung nach 100 ms wechseln, doppelt tippen und zurückkehren. Genau ein Abschluss oder eine sichtbare Fehlermeldung. Bei reduzierter Bewegung ohne künstliche Wartezeit. Einkaufsoberfläche beibehalten.

## Bedienbarkeit nach Bildschirmgröße

| ID und Priorität | Beobachtung im Browser | Vorschlag und Abnahme |
| --- | --- | --- |
| **DR26-04 · hoch** | **Mein Tag** funktioniert [zweispaltig bei 1024](design/audit-2026-12-29/myday-1024.png). Bei [768](design/audit-2026-12-29/myday-768.png) liegen Eingabe und Aufgaben über Terminen. Bei [390](design/audit-2026-12-29/today-example.png) bzw. [360](design/audit-2026-12-29/myday-360.png) ist das innere Raster 36 bzw. 66 px zu breit. Der nächste Tag und Häkchen liegen teilweise außerhalb. Auch [Englisch mit langem Namen](design/audit-2026-12-29/en-390.png) zeigt Überschneidungen. | [Einspaltiges Raster](../src/myday/myday.css#L1063) nach Inhalt wachsen lassen, Aufgaben vor Zusatzkontext. Von 360 bis 900 px und bei Drehung müssen beide Pfeile, Schnelleingabe, Aufgaben und Termine getrennt erreichbar sein. [Entwurf für 390 px](design/audit-2026-12-29/draft-today.png) zeigt die Reihenfolge. §3, §5, DS-11. |
| **DR26-05 · hoch** | **Haustiere** mit drei Tieren auf [390 × 844](design/audit-2026-12-29/filter.png). Bei Scrollposition 0 ist die Filterzeile 2 px hoch, ihre Tasten sind 44 px hoch. Der Name ist nur als Strich sichtbar. | [Filterleiste](../src/pets/pets.css#L243) vor dem Zusammenschrumpfen im Flex-Container schützen. Alle Tierfilter müssen mit voller Höhe durch Wischen und Tippen erreichbar sein, auch nach Rückkehr. §5, DS-11. |
| **DR26-06 · hoch** | **Kalender** am Jahreswechsel, Agenda „28. Dez. – 24. Jan. 2027“. Bei [360](design/audit-2026-12-29/calendar-360.png) fehlen 35 px und bei [390](design/audit-2026-12-29/calendar-390.png) 19 px. Das Jahr verschwindet optisch, obwohl der zugängliche Name vollständig ist. | Vor dem [Ausblenden des Titelendes](../src/components/Header.tsx#L231) Personenwahl auf Symbol und Pfeil verkürzen und Nebenaktionen bündeln. Monat und Jahr auch bei Jahreswechsel sichtbar, aktiver Tab und Plus bedienbar. §2, DS-11. |
| **DR26-07 · mittel** | **Pinnwand** im flachen Querformat. [Neuen Zettel öffnen](design/audit-2026-12-29/editor.png), vier lange englische Namen, 844 × 390. Die 88 px hohe Eingabe steckt in einem 32 px hohen, abschneidenden Container. [Nach Eingabe](design/audit-2026-12-29/typed.png) ist etwa eine Zeile sichtbar. | [Zetteleditor](../src/pinboard/pinboard.css#L389) mit scrollbarem Mittelteil und Mindesthöhe fürs Schreiben. Platzhalter, aktuelle Zeile, Abbrechen und Speichern sichtbar bzw. erreichbar halten. Mit Bildschirmtastatur nachprüfen. §5. |
| **DR26-08 · mittel** | **Vorsorge** bei [768 × 1024](design/audit-2026-12-29/prepping-768.png). Drei starre Spalten kürzen „Wasservorrat“ und „Handlungsbedarf“ zu „Wasservo…“ und „Handlung…“. Die Einheit L steht allein. | [Raster](../src/prepping/prepping.css#L34) an verfügbare Breite anpassen. Drei Kennzahlen mit vollständigen Titeln und zusammenhängenden Werten prüfen, auch bei 1024 und 390 px. §5, DS-19. |
| **DR26-09 · mittel** | **Touch-Ziele** innerhalb der Wapps. [Training](design/audit-2026-12-29/training-390.png) hat anklickbare Punkte mit 6 × 6 bzw. 22 × 6 px, [Medikamenteneditor](design/audit-2026-12-29/med-edit.png) Farbtasten mit 28 × 28 px, Einkauf im Vorrat Minus mit 30 × 30 px. Der Essenslink in Mein Tag war bei 768 px nur 36 px hoch. | Nicht überlappende 44 × 44 px Trefferflächen. [Trainingspunkte](../src/training/TrainingCarousel.tsx#L644) ggf. rein als Anzeige, Pfeile erhalten. [Farbauswahl](../src/meds/meds.css#L585), [Minus](../src/shopping/shopping.css#L269) und [Essenslink](../src/myday/myday.css#L256) mit Randklicks prüfen. Der Liste/Vorrat-Umschalter hat bereits eine erweiterte Trefferfläche. DS-11, DS-14. |
| **DR26-10 · mittel** | **Kartendichte** bei 1440 × 900. Innenabstände oben/seitlich in [Putzplan](design/audit-2026-12-29/cleaning-large.png) 11/14, [Reminder](design/audit-2026-12-29/reminders-large.png) 12/14, Haustiere 6/12 px. Je 10 px Abstand, berechnetes `overflow-wrap: anywhere` am Container. [Medikamente → Plan & Vorrat](design/audit-2026-12-29/meds-large.png) reserviert vier Spalten à 313,5 px, zwei davon belegt. | DS-19 für [Putzplan](../src/cleaning/cleaning.css#L210), [Reminder](../src/reminders/reminders.css#L255), [Haustiere](../src/pets/pets.css#L85) und [Medikamente](../src/meds/meds.css#L320) nachziehen. 16–20 px innen, 14–18 px zwischen Karten, mindestens 340 px je regulärer Spalte soweit Platz, max. drei Spalten. Umbruch nur für variable Texte. |

## Farbmessung

**DR26-11 · hoch · §6, DS-03, DS-06.** Auf der Pinnwand haben „Alle“ und „Neuer Zettel“ in **acht von 16** Kombinationen dieselbe zu kontrastarme Vollfläche. Zusätzlich unterschreitet die Aurora-Hauptaktion in beiden Modi den Zielwert. Somit sind **zehn von 16** Kombinationen bei der Hauptaktion betroffen. Die personenbezogene Auswahl „Papa“ erreichte in allen 16 Kombinationen mindestens 4,51 zu 1. Diese Kontrolle betrifft genau eine Demo-Person.

Gemessen im lokalen Produktionsbuild mit 1280 × 800 px. Zahlen sind Kontrastverhältnisse zu 1, jeweils **hell / dunkel**. Zielwert für die gemessenen Schriftgrößen ist 4,5. „Alle“ und solide Primäraktionen wurden aus den tatsächlich berechneten Text- und Hintergrundfarben bestimmt. Die beiden rechten Spalten sind ergänzende Tokenvergleiche auf deckender Dialogfläche. Sie beschreiben keine beliebige Glasfläche.

| Stil | „Alle“ | „Neuer Zettel“ | Akzent-Schrift auf Sheet | Sekundärtext auf Sheet |
| --- | ---: | ---: | ---: | ---: |
| Wally | 4,70 / 7,35 | Verlauf¹ | 5,92 / 7,33 | 5,19 / 7,24 |
| Classic | **3,38 / 3,38** | **3,38 / 3,38** | 5,16 / 6,42 | **4,02** / 5,55 |
| Clear | **3,93 / 2,87** | **3,93 / 2,87** | 5,27 / 7,17 | 5,53 / 6,97 |
| Flow | **3,38 / 3,38** | **3,38 / 3,38** | 5,03 / 5,04 | 5,17 / 5,43 |
| Aurora | 5,09 / 10,44 | **Verlauf²** | 6,10 / 9,82 | 5,37 / 7,53 |
| Minimal | **3,76 / 3,10** | **3,76 / 3,10** | 5,02 / 5,64 | **4,10** / 5,37 |
| Robot | 14,43 / 14,43 | 14,43 / 14,43 | 5,15 / 13,97 | 5,07 / 6,09 |
| Minimum | 5,19 / 5,19 | 5,19 / 5,19 | 5,19 / 4,84 | 5,86 / 5,59 |

1. [Wally](../src/wally.css#L27) verwendet dunkle Schrift auf einem warmen Verlauf. Der schwächste der drei definierten Farbstopps erreicht 6,18 zu 1.
2. [Aurora](design/audit-2026-12-29/aurora-light.png) verwendet [weiße Schrift auf Violett bis Türkis](../src/themes.css#L778). An drei freien Hintergrundpunkten direkt über der Beschriftung wurden in beiden Modi bei y = 92 und x = 1155, 1190 und 1230 die Werte 3,86, 3,48 und 3,05 gemessen. Das sind Stichproben, keine exakten Minima.

**Vorschlag und Abnahme** — Kontrast der gefüllten Bedienelemente zentral über [Basistokens](../src/styles.css#L10) und [Stilpaare](../src/themes.css#L158) absichern. Verläufe separat prüfen. Text an jeder Position mindestens 4,5 zu 1. Bei Clear dunkel lässt sich das Blau beibehalten, dunkle Schrift erreicht rechnerisch 6,83 zu 1. [Ist](design/audit-2026-12-29/clear-dark.png) · [Entwurf mit dunkler Schrift](design/audit-2026-12-29/draft-contrast.png). Auch Sekundärtext in Classic und Minimal hell auf den tatsächlich genutzten Flächen prüfen.

| ID und Priorität | Beobachtung | Vorschlag und Abnahme |
| --- | --- | --- |
| **DR26-12 · mittel** | **Wally-Uhr** im [Dashboard](design/audit-2026-12-29/discreet.png). Die [Stilregel](../src/wally.css#L698) setzt „Dienstag“ mit 16,8 px auf einen Textverlauf. Die definierten Farbstopps ergeben auf Weiß 3,67, 2,26 und 2,15 zu 1. §6 nennt den Wochentag ausdrücklich. | Durchgehend `--accent-ink` für den Wochentag, auf der tatsächlichen Kachel in beiden Modi ≥ 4,5 zu 1. |
| **DR26-13 · mittel** | **Farbrollen und Kacheln**. [Vorsorge](design/audit-2026-12-29/prepping-768.png) übernimmt sechs Szenariofarben als [Kartenkante](../src/prepping/prepping.css#L497), auch ohne akuten Zustand. Im [Medikamentenplan](design/audit-2026-12-29/meds-large.png) färbt die [Personenfarbe](../src/meds/MedsModule.tsx#L762) den Hintergrund der [Präparatkachel](../src/meds/meds.css#L342). Diese misst 40 px mit Radius 13. [Tier-Icons](../src/pets/pets.css#L165) messen mobil 36 px. | Szenariofarbe im Objekt belassen, reale Präparate neutral hinterlegen, Person über Avatar kennzeichnen. Geometrie 40/12, 48/14 oder 64/18 px. Die Ausnahme für Zeitfenster bleibt erhalten. §6, DS-20. |

## Bedienmuster und Zustände

| ID und Priorität | Beobachtung | Vorschlag und Abnahme |
| --- | --- | --- |
| **DR26-14 · hoch** | Im [leeren Vorsorgebestand](design/audit-2026-12-29/empty-prepping.png) stehen „0 / 20 L“, „0 / 18“ und „Alles im grünen Bereich“ gleichzeitig. [Die Logik](../src/prepping/PreppingModule.tsx#L702) verwendet die Entwarnung gerade dann, wenn noch keine Bestandsdaten vorliegen. | Unbekannten Zustand als „Noch keine Vorräte erfasst“ kennzeichnen und zum Erfassen führen. Leerer Bestand, ungeprüfter Bestand und geprüfter Bestand ohne Warnungen müssen unterscheidbar sein. §3, §7. |
| **DR26-15 · mittel** | [Abfahrten](design/audit-2026-12-29/departures-390.png) hat die [Personenwahl in einer zweiten Zeile](../src/departures/DeparturesModule.tsx#L328). Auf 390 px ist „Mama“ angeschnitten. [Training](design/audit-2026-12-29/training-1280.png) hat [keine Tabs](../src/training/TrainingModule.tsx#L427), reserviert aber eine volle Funktionszeile für zwei Aktionen. | Gemeinsame Personenwahl im Kopf. Bei einer Funktion Hauptaktion dort unterbringen, Nebenaktionen bei Enge ins Menü. Bei 360, 768 und 1280 prüfen, dass Titel und alle Ziele erreichbar bleiben. §2. |
| **DR26-16 · mittel** | Einstellungen → Wapps → Verwalten öffnet [zwei Dialogebenen](design/audit-2026-12-29/manage-phone.png). Im DOM stehen „Einstellungen“ und „Schule verwalten“ gleichzeitig offen. Escape stellte den Fokus auf „Verwalten“ korrekt wieder her. | [Verwaltung](../src/settings/MiniAppsTab.tsx#L150) innerhalb der bestehenden Ebene öffnen. Ein Dialog, ein Rückschritt zur vorherigen Position, Fokus wie bisher erhalten. DS-09. |
| **DR26-17 · mittel** | Im [Putzplan](design/audit-2026-12-29/cleaning-large.png) sind zwei Verlaufstasten, die letzten drei Abschlüsse und eine personenbezogene Zählung gleichzeitig sichtbar. Die [Zählung erscheint auch bei deaktivierter Fairnessfunktion](../src/cleaning/CleaningModule.tsx#L559). Eine reine Anzahl ist keine Punktewertung. | Einen Zugang zum Verlauf erhalten und Rückblick dort zeigen. Aktuelle Zuständigkeit und nächster Wechsel bleiben direkt sichtbar. §4, DS-17. |
| **DR26-18 · niedrig** | Im [leeren Ausgabenbereich](design/audit-2026-12-29/empty-finance.png) öffnen [Plus im Kopf](../src/finance/FinanceModule.tsx#L125) und [„+ Gruppe“ im Inhalt](../src/finance/FinanceExpenses.tsx#L347) denselben neuen Gruppeneditor. | Ein Einstieg pro Aktion im Leerzustand, eindeutige Bezeichnung auch für Screenreader. §2, §7. |
| **DR26-19 · mittel, Ursache offen** | [Abfahrten ohne externe Dienste](design/audit-2026-12-29/departures-390.png). In zwei Durchläufen mit Größenwechseln und anschließendem Wechsel zu Ausgaben traten jeweils zwei unbehandelte Fehler auf. Stack in `maplibreLayer`, `Cannot read properties of null (reading '0')`. Eine vereinfachte Karte und Fehlerhinweise blieben sichtbar. Kein kompletter App-Ausfall beobachtet. | Kartenansicht mit und ohne Verbindung beim Drehen und Verlassen prüfen. Keine unbehandelte Ausnahme, verständlicher Datenstand und nutzbare Rückkehr. Die genaue Ursache ist noch ungeklärt. §7. |

### DR26-20 · Produktentscheidung zur Navigation

**Ausgangslage · §2.** Das damalige mobile Soll platzierte „Wapp hinzufügen“ unten. [Mit zwei](design/audit-2026-12-29/two.png) und [mit 22 aktiven Wapps](design/audit-2026-12-29/sheet.png) sitzt dort „Mein Tag“. „Wapps“ → „Wapp hinzufügen“ öffnet den Store in zwei Schritten. Auf dem Tablet liegt das Plus [am Ende der scrollenden Liste](../src/components/ModuleNav.tsx#L886), bei vielen Einträgen außerhalb des ersten Blickfelds.

**Entschieden.** „Mein Tag“ bleibt unten direkt erreichbar. Die Referenz und der Abnahmetest wurden entsprechend angepasst.

## Regelabdeckung

Die Übersicht ordnet die Regeln den Nachweisen zu. Ein bestandener automatischer Test belegt jeweils seinen eigenen Prüfumfang.

| Regeln | Befund oder positiver Nachweis |
| --- | --- |
| DS-01, DS-02 | Lint und Vertragsprüfungen bestanden. Native Dialoge und direkte Sprachausgabe ohne zentralen Baustein wurden dadurch nicht beanstandet. |
| DS-03, DS-06 | DR26-11 bis 13. Die untersuchte Personenauswahl hält den Kontrast ein. Neutrale Funktionstabs bleiben vom Wechsel getrennt. |
| DS-04, DS-05 | Personenmenü und Wapp-Auswahl in allen 16 Kombinationen deckend, [Beispiel Aurora](design/audit-2026-12-29/aurora-light-phone.png). Smoke-Test prüft Einstellungsfläche und schwebendes Rückgängig u. a. bei Einkauf und Pinnwand. |
| DS-07, DS-08, DS-10 | Vertragsprüfungen und [Medikamenteneinstellungen](../src/settings/wappPlugins/PersonalHealthPlugins.tsx#L29) als Stichprobe. Reihenfolge mit Basisfunktionen, Verlauf separat, Kalendermodus an eingeschaltete Anzeige gebunden. Keine vollständige Prüfung aller Abhängigkeiten. |
| DS-09 | DR26-16. [Vertragstest](../scripts/design-contracts.test.mjs#L280) sichert ausgewählte Dialoge ab, erfasst diesen Weg nicht. |
| DS-11 | DR26-04 bis 10 und 15. Kein horizontaler Überlauf des Dokuments. Die erfassten Personenknöpfe, mobilen Navigationsziele und Hauptaktionen hielten 44 px ein. [Lange Namen](design/audit-2026-12-29/long.png) im geöffneten Menü lesbar. |
| DS-12 | Ruhige Widgetköpfe im Testdashboard. Widgetwahl und Symbole durch Vertragsprüfungen ergänzt. DR26-01 und 12 betreffen den Inhalt. |
| DS-13, DS-14 | Kein wörtliches „++“ im Vertragstest. DR26-18 betrifft zwei Einstiege. Einkaufs-Arbeitsfläche als Ausnahme behandelt, DR26-03 und 09 betreffen Zuverlässigkeit und Touch. |
| DS-15, DS-16 | CSS-, Übersetzungs-, Sync- und Sprachdokumentationsprüfungen bestanden. Layout mit DE und gezielten EN-Stichproben. Kein Live-Sync-Test. |
| DS-17, DS-18 | Verlauf über Dialog bei Timer und Medikamenten im Smoke-Test. DR26-17 und 03 zeigen verbleibende Abweichungen. |
| DS-19, DS-20 | DR26-08, 10 und 13. Die regulären monochromen Reminder-Symbole sowie die neutralen Vorsorge-Kennzahlkacheln sind gute Referenzen. |

## Prüfumfang

- **Stand** `02f0307` mit bereits vorhandener lokaler Versionsänderung auf 0.30.1. Lokaler Produktionsbuild in Edge unter Windows, isolierte Testprofile, externe Anfragen im eigenen Test blockiert. Demo-Familie Papa, Mama, Lena und Max. Simulierter 29.12.2026 um 10 Uhr, Europe/Berlin. Anfängliche Hinweise für die Ansichtsprüfung per Snooze zurückgestellt.
- **216 Kombinationen** aus 27 Ansichten und acht Fenstergrößen bei Wally hell. Je Ansicht von groß nach klein gewechselt. 1440 × 900, 1280 × 800, 1024 × 768, 768 × 1024, 844 × 390, 430 × 932, 390 × 844 und 360 × 740 CSS-Pixel. Dokumentbreite, Innenflächen, Bedienelemente und Tabpositionen automatisiert untersucht, auffällige Fälle visuell und am Code nachgeprüft.
- **Ansichten** Übersicht, Kalender, Mein Tag, Schule, Pinnwand, Einkauf, Geburtstage, Medikamente, Müll, Zyklus, Essen, Training, Studium, Timer, Abfahrten, Ausgaben, Vorsorge, Putzplan, Reminder, Haustiere, Gesundheit, WG, Wetter, Standby, Spiele, Einstellungen und Store. Die Angaben betreffen die Einstiege, nicht jede Unteransicht.
- **Vertiefung** Pinnwand in acht Stilen × hell/dunkel auf 1280, 768 und 390 px. Zusätzliche Stichproben mit langen englischen Namen, leerem Fachbestand in elf Bereichen, Profilwechsel, Teilnehmerkreis, Querformat, Dialogrückkehr, konkurrierenden Meldungen, Abhaken mit und ohne reduzierte Bewegung. Die beiden Entwürfe entstanden nur im temporären Browserprofil. Sie sind keine geprüften Implementierungen.
- **Projektprüfungen bestanden** `npm.cmd run check` mit 991 Tests aus 123 Dateien, `npm.cmd run build` mit Hinweis auf große Bundles und `npm.cmd run test:ui` mit vier Kombinationen × zehn Ansichten plus Einstellungen. Die separaten Kartenfehler aus DR26-19 liegen außerhalb dieses Smoke-Tests.
- **Grenzen** Keine physische Android-Abnahme, kein Launcher, keine installierte PWA, keine echte Bildschirmtastatur, Haptik oder Sprachausgabe. Externe Wapps, Live-Dienste, alle Widgetgrößen, sämtliche Einstellungen und alle Unterbrechungspfade sind nicht vollständig durchgespielt. Kein vollständiger Bildvergleich gegen freigegebene Referenzaufnahmen. Die Bilder liegen wie im Projekt vorgesehen lokal im ignorierten Ordner `docs/design/audit-2026-12-29/`. Alle Befunde sind auch ohne die Bilder beschrieben.
- **Maßstab** [Designsystem §§1–10](../DESIGN_SYSTEM.md), [Personas](../specs/personas.md), [Engineering](../specs/engineering.md), [Plattformen](../specs/multiplatform.md), [bisheriges Review](../DESIGN_REVIEW.md) und [Persona-Audit](../PERSONA_AUDIT.md). §8 dient als Orientierung, die Einkaufsausnahme bleibt gewahrt.

**Nächster Schritt** — [Empfohlene Reihenfolge für die Umsetzung](../DESIGN_REVIEW.md#empfohlene-reihenfolge-für-die-umsetzung), beginnend mit Diskretion, Teilnehmerkreis und zuverlässigem Abhaken.
