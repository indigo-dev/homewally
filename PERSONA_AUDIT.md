# HomeWally · Persona-Audit (Ist vs. Soll)

Dieses Dokument hält die **qualitative Prüfung** aller 28 realen HomeWally-Bereiche gegen ihre unabhängig (blind) erstellten funktionalen Soll-Personas unter `specs/personas/<id>.md` fest. Grundlage und Bewertungsmaßstab stehen in [specs/personas.md](specs/personas.md); das Vorgehen ist im Skill [persona-audit](.agents/skills/persona-audit/SKILL.md) verankert.

> **Stand:** **28 / 28 Bereiche qualitativ geprüft** · Nach den Wellen 1, 2A, 2B und 3 sind für Studium und Haustiere erneut Punkte offen. Die Nachprüfung hat für diese beiden Wapps Vorrang vor den historischen Einzelbefunden.

## Nachprüfung Studium und Haustiere

**29.12.2026 · Analyse, keine Produktänderung.** [Tab-Empfehlungen, Bilder und Abnahmekriterien ST8–ST11 und HT7–HT10](DESIGN_REVIEW.md#studium-und-haustiere-im-alltag). Lokaler Edge-Browser, Wally hell, 1280 × 800 und 390 × 844, fiktive Daten im isolierten Profil, Berliner Zeit. Geprüft wurden sichtbare Ergebnisse und gespeicherte Daten. Die Zeiten im Szenario sind simuliert. Automatisierte Eingaben belegen keine menschliche Bearbeitungsdauer.

### Studium nach den Umsetzungswellen

**Urteil zur [Persona Studium](specs/personas/study.md)** · Der Tagesplan ist gut. Die Fristenübersicht kann eine arbeitsreiche Woche verschleiern. Der Semesterabschluss in den Einstellungen gefährdet Daten anderer Studierender.

| Kern-Erwartung | Ergebnis und Beobachtung |
| --- | --- |
| Termine und Fristen | **Trifft** · Auf einen Blick sind Kurs und Abgabe im Plan erkennbar. Im Familienkalender stehen die Fristen. Die Veranstaltung selbst bleibt im Studienplan. |
| Mehrwöchiger Horizont | **Teilweise** · Gruppiert, aber die benannten Wochen entsprechen rollierenden Zeiträumen. „Später“ fasst ab Tag 15 alles zusammen. |
| Zuordnung | **Teilweise** · Nur passende Kurse der Person werden angeboten. Die offene Abgabe bleibt beim Abschluss erhalten, verliert aber den Kursverweis. |
| Wechselnder Rhythmus | **Teilweise** · 14-tägig und Blockdaten sind vorhanden. Einzelne Ausfälle, Raumwechsel und Pausen in laufenden Serien fehlen. |
| Genaue Frist und Status | **Trifft** · Uhrzeit und Zuordnung gespeichert. Bei 25 % Vorbereitung ließen sich Erledigung und Rücknahme unabhängig davon ausführen, auch mit reduzierter Bewegung. |
| Semesterwechsel | **Verfehlt** · Die beiden Zugänge wirken unterschiedlich. Der Abschluss löscht Kurse im jeweiligen Personenkreis ohne Semestergrenze. Termineinstellungen sind weiter gemeinsam, auch wenn sie jetzt im [Sync-Adapter](src/lib/familyDomainBridge.ts) enthalten sind. |

| Prüfszenario | Beobachteter Ablauf |
| --- | --- |
| 1 · Aufbruch | **Trifft** · Dienstag 08:15, ohne weiteren Tipp „Algorithmen“, 09:00–10:30, H 3 und Übungsblatt um 12:00. |
| 2 · Seminar | **Teilweise** · Am Telefon über Fristen, Plus, Typ, Titel, Datum, Uhrzeit, Person, Kurs und Speichern. „Hausarbeit“ am 19.01. um 18:00 für Lea und AuD war nach Neuladen vorhanden. Das Ziel unter 30 Sekunden bleibt im Nutzertest zu prüfen. |
| 3 · Ballung | **Verfehlt** · Drei Abgaben und eine Klausur vom 4. bis 7. Januar 2027 wurden am 29.12. als zwei Gruppen mit je zwei Einträgen angezeigt. |
| 4 · Semesterwechsel | **Teilweise** · Bei Lea im Plan blieb Bens Statistik erhalten. Anschließend ließ sich ein 14-tägiges Tutorium ab 05.01. speichern. In einem separaten Test mit nur Lea als Teilnehmerin entfernte der Abschluss über Einstellungen beide Kurse und Bens erledigtes Protokoll. Die Bestätigung nannte Anzahlen, keine Personen. |

**Nicht-Erwartungen.** Hochschulverwaltung **Verletzt** wegen automatischer ECTS-Kalkulation mit Neuanlagewert 5. Wissensverwaltung **Eingehalten** durch knappe Notizen. Lernzeitkontrolle **Eingehalten** bei freiwilligem Fokus ohne Zielzwang. Campuspflicht **Eingehalten** durch lokale Eingabe. Schullogik **Eingehalten** durch freie Zeiten.

**Vertrauen und Priorität.** Zuerst ST8 gegen personenübergreifendes Löschen, dann ST9 und ST10 für planbare Kalenderwochen und Ausfälle. ST11 entlastet den Einstieg. Konflikthinweise **Übernehmen**, ICS-Vorschau und Fokus **Behalten (optional)**, automatische ECTS-Vorgabe **Zurückbauen**. Prüfungsnoten gehören weiterhin auf keine Gemeinschaftsfläche.

### Haustiere nach den Umsetzungswellen

**Urteil zur [Persona Haustiere](specs/personas/pets.md)** · Gut für Tierakten und wiederkehrende Pflege. Für die verlässliche Übergabe bei mehreren täglichen Gaben fehlen die Zuordnung zum Tagesabschnitt, eine sichere Korrektur und das Ende einer befristeten Routine.

| Kern-Erwartung | Ergebnis und Beobachtung |
| --- | --- |
| Individuelle Profile | **Trifft** · Luna und Milo mit unterschiedlichen Mengen und Hinweisen. Der Assistent bietet artspezifische Felder und Vorschläge. |
| Tagesstatus | **Verfehlt** · Der Tageszähler unterscheidet keine Morgen- und Abendgabe. Zuständigkeit, ausgewählter Filter und tatsächlich handelnde Person können auseinanderfallen. |
| Gesundheit und Stammdaten | **Teilweise** · Tierarzt, Chip und Gewicht auffindbar. Letzte Impfung nur bei vorhandener Buchung im Verlauf. Keine eigene Notdienstnummer oder strukturierte Unverträglichkeit. |
| Seltene Intervalle | **Trifft** für die Planung · Die jährliche Impfung am 12.01. erschien im Ausblick. Vorlauf und Wiederholung sind konfigurierbar. Zustellung auf einem Gerät bleibt offen. |
| Sitter-Übersicht | **Teilweise** · Mengen, Tabus aus Notizen und Kontakt sind pro Tier gebündelt. Die konkrete Aufgabenanweisung, Tagesbuchungen und direkte Rückmeldung fehlen im Dialog. |
| Einfache Bedienung | **Teilweise** · Aufgeklappt genügt ein Tipp, sonst zwei. Große Ziele helfen. Ein erneuter Haken kann die andere Tagesgabe verbuchen. |

| Prüfszenario | Beobachteter Ablauf |
| --- | --- |
| 1 · Fütterung | **Teilweise** · Doppelklick um 07:00 ergab eine Buchung. Um 07:45 zeigte die aufgeklappte Karte nach Neuladen „1/2 Heute“ und „Erledigt“. Die Uhrzeit stand unter den vier Aufgaben außerhalb des ersten Blickfelds. Bei „Alle“ wurde die Zuständige Lea ohne Nachfrage eingetragen. Mit Filter Ben fehlte der Eintrag. |
| 2 · Fünf Tage | **Verfehlt** · Morgens Lea, abends Ben über die Personenauswahl. Nach zehn Buchungen vom 29.12. bis 02.01. war die Aufgabe [am sechsten Tag wieder fällig](docs/design/studium-haustiere-2026-12-29/day6.png). „Fünf Tage“ war nur als Notiz erfassbar. Im separaten Fehlversuch wurden zwei einzelne Abschlüsse um 08:15 und 08:16 ohne Person gespeichert. Die Rücknahme des zweiten scheiterte auch nach Prüfung des Speichers. |
| 3 · Tierarzt | **Teilweise** · Tierakten und „Weitere Angaben“ zeigen Chip und Gewicht. 16,4 kg ersetzten 16 kg. Die letzte Impfung vom 12.01.2026 musste separat über „…“ und „Verlauf“ gesucht werden. Das Datum in der Akte ist die nächste Fälligkeit. |
| 4 · Vertretung | **Teilweise** · „…“ und „Sitter-Info“ zeigten getrennt 120 g für Luna und 70 g für Milo. Zur Buchung muss die Betreuung in die normale Wapp zurück. Die Ansicht ist keine isolierte Freigabe. |

**Nicht-Erwartungen.** Jeweils **Eingehalten** für Hardwarezwang, Diagnosen oder Therapieempfehlungen, soziale Netzwerke, verpflichtende Mikrodokumentation und überladene Finanzverwaltung. Die optionalen Versicherungsfelder verdrängen die Tagesaufgaben nicht.

**Vertrauen und Priorität.** Zuerst HT7 zur Korrektur und eindeutigen Buchung. Danach HT8 und HT9 für die Übergabe, zuletzt HT10 für Tab-Reihenfolge und Plus. Artspezifische Felder und Praxisanruf **Übernehmen**, Kalender und Vorlauf **Behalten (optional)**. Der [Sprachabschluss](src/voice/VoiceButton.tsx) übergibt im Code nur die Aufgaben-ID. Für die Urheberzuordnung darf auch dort eine Zuständigkeit nicht als Bestätigung dienen. Eine leere Teilnehmerliste führte in beiden Wapps zur Einrichtung.

---

## Bewusste Produktentscheidungen & Wellen 1 + 2A + 2B + 3 (Umgesetzt)

- **Bewusste Produktgrenzen (in Personas verankert):**
  - **Kein PIN-/Passwortschutz:** Bewusst ausgeklammert ([specs/personas.md](specs/personas.md)); stattdessen Fokus auf `<ConfirmDialog>`, Undo-Toasts, gerätelokale Profile (`deviceMemberId`) und ruhige visuelle Diskretion.
  - **Timer als Einzel-Timer (`timer`):** Bewusst genau ein aktiver Timer am Drehrad ([specs/personas/timer.md](specs/personas/timer.md) + Store-Taglines angepasst).
  - **Vorsorge ohne persönliche Notfallkontakte (`prepping`):** Persönliche Kontaktlisten bewusst gestrichen ([specs/personas/prepping.md](specs/personas/prepping.md)); offizielle Notrufnummern (112, 110, 116 117) und Hausinfos bleiben der Offline-Kern.
  - **Android als voller Launcher (`apps`):** Bewusst als vollwertiger Android-Launcher inkl. System-Einstellungen, Hardware-Diagnose und Dashboard-App-Kacheln verankert ([specs/personas/apps.md](specs/personas/apps.md)).
  - **Schule mit optionalen Noten (`timetable`):** Bewusst geöffnet für optionale Noten & Fächer (`grades`, ab Werk aus; [specs/personas/timetable.md](specs/personas/timetable.md)).
  - **Einkauf „Vorrat“ als Schnellwahl-Katalog (`shopping`):** Arbeitsfläche in `ShoppingModule` bewusst unverändert (`AGENTS.md`-Ausnahme); Persona & Store-Tagline beschreiben „Vorrat“ ehrlich als Schnellwahl-Katalog ([specs/personas/shopping.md](specs/personas/shopping.md)).
- **Umgesetzte Welle-2A-Umbauten:**
  - **Training (`training`):** Gewicht & Körperfett komplett aus UI, Einstellungen, Sync, Health Connect & Demo-Daten entfernt (Abwärtskompatibilität für alte Backups bleibt erhalten); echtes Workout-Logging ergänzt (optional Distanz `km`, Gefühl, Notiz, Datum zum Nachtragen, „Letztes Mal“-Referenz im Detaildialog) sowie 1-Tipp-Planpause bei Krankheit/Urlaub (inkl. Widget & Kalender).
  - **Abfahrten (`departures`):** Pendelstrecken, Live-Verkehrsanbieter (OSRM/TomTom/Google), API-Keys und Kartendesign hinter einem optionalen Master-Toggle (`commuteRoutesEnabled`, Standard aus; bei vorhandenen Routen automatisch an) gebündelt; deutliche Verspätungen (`>= 3 Min.`) in `StopCard` & `DeparturesWidget` farblich hervorgehoben; gleiche Haltestelle mehrfach mit eigenem Linien-/Richtungsfilter anlegbar (`stopId`).
  - **WG (`flatshare`):** Als „WG-Tafel“ geschärft (inkl. Store-Tagline) mit smarten Live-Brücken zu **Putzplan** (fällige Aufgaben + 1-Tipp-Sprung) und **Ausgaben** (diskreter Ausgleichsstatus ohne Schulden-Bloßstellung + 1-Tipp-Sprung), wenn die jeweiligen Wapps aktiv sind; `lastBuyerId` beim Nachfüllen von WG-Basics befüllt und angezeigt.
  - **Ausgaben (`finance`):** Echtes **Taschengeld-Guthabenkonto** je Kind (`allowanceTxs`, Gutschrift fälliger Raten aufs Guthaben + freie Ein-/Auszahlungen mit Notiz, Datum, laufendem Kontostand und Undo, voll im Backup & Familien-Sync); Aufgaben-Bonus (`choresEnabled`) hinter einem optionalen Master-Toggle in den Einstellungen (Standard aus).
  - **Wetter (`weather`):** Ruhiges, API-Key-freies **Regenradar** (`RainRadar.tsx` + `src/lib/rainRadar.ts`) auf Basis von DWD-Daten über Bright Sky (Deutschland und Grenzregionen) + Leaflet mit gerundetem Zuhause-Marker (~1 km), Rückblick + Vorhersage, Play/Pause, Zeitleisten-Slider und sauberem Offline-Fallback.
- **Umgesetzte Welle-3-Abschlüsse (alle verbleibenden Hoch- & Mittel-Punkte):**
  - **Übersicht (`dashboard`):** Undo-Toast (`restoreWidget`) beim Entfernen einer Kachel, gerätelokaler Schalter „Diskrete Kacheln am Wand-Tablet“ (`wallDiscreet` in `DeviceTab` für neutrale Medikamenten-Kachel und maskierte Finanzbeträge) sowie ehrlicher Veraltet-/Offline-Hinweis in `EventsWidget` & `ClockWidget` (`canShowWeather` / `weatherIsStale`).
  - **Kalender (`calendar`):** „Nur als belegt anzeigen“ (`busyOnly`) je abonniertem Kalender (`CalendarsTab`) und für lokale Termine (`EventEditor`, inkl. Sync), `CLASS:PRIVATE`/`CONFIDENTIAL`-Unterstützung in `ics.ts` sowie klappbare Zeitzonen-Auswahl im `EventEditor`.
  - **Mein Tag (`myday`):** Wiederkehrende Routinen (`daily`, `weekdays`, `weekends` inkl. Sync), Ein-Zeilen-Schnelleingabe direkt im Heute-Tab, diskrete `meds`-Anzeige unter „Alle“ und sauberer Akteur-Fallback ohne stilles `members[0]`.
  - **Schule (`timetable`):** A-/B-Wochen (`cellsB` auf `Timetable` mit ISO-KW-Parität und Editor-Umschaltung), manuelle Einzeltag-Ausnahmen (`dayOverrides` für Ausfall, geänderte Endzeit & Sonder-Tage inkl. Widget-/Tageswirkung), abhakbare Vorabend-Packliste (`packChecked`) und Nach-Schulschluss-Fokus auf den nächsten Schultag.
  - **Geburtstage (`birthdays`):** Konfigurierbare Vorlauf-Erinnerungen (`leadDays` 0/3/7/14 Tage in `localNotifications.ts` & Einstellungen) sowie optionaler Anlasstyp (`Geburtstag`, `Jubiläum`, `Festtag`).
  - **Pinnwand, Gesundheit, Store & Standby (`pinboard`, `health`, `store`, `frame`):** `<ConfirmDialog>` beim Löschen von Dauer-Infos (`FactEditor`) + dezentes Zettel-Alter (`Note.tsx`), „Nur Jahr“-Impfdatum in `health`, Live-Vollbild-Design-Vorschau (`previewStyle`) + Herkunfts-Badge im Store sowie präzisierte `frame`-Persona (lokal/Ordner/WebDAV ohne Cloud-Foto-Sync).
  - **Feinschliff (`settings`, `games`, `waste`, `finance`, `shopping`):** Sicherungs-Zeitstempel in `BackupTab`, Bestenlisten-Reset mit `<ConfirmDialog>` in `GamesSettingsPlugin`, einmaliges „Termin auslassen“ mit Undo im `ShiftDialog`, individuelle Betrags-Aufteilung (`shares`) in `finance` sowie lokale `bought`-Fortführung im Familien-Einkauf (ohne `ShoppingModule` anzufassen).
- **Umgesetzte Welle-2B-Verbesserungen (Alltags-Kernlücken in 6 Wapps):**
  - **Essen (`meals`):** Geplante Mahlzeiten per 1-Klick verschieben oder tauschen (`moveOrSwapMeal` inkl. atomarem Undo), editierbares Notizfeld im Slot-Picker sowie 1-Tipp-Schnellchips („Reste“, „Auswärts“, „Brotzeit“).
  - **Putzplan (`cleaning`):** Aufgaben pausieren & wieder fortsetzen (`active` inkl. atomarem Undo und aufklappbarer „Pausiert“-Sektion), Snooze auf ein beliebiges Wunschdatum im `•••`-Menü sowie sachliche, punktefreie 30-Tage-Übersicht pro Person (wenn Sterne/Fairness aus sind).
  - **Reminder (`reminders`):** Echtes Vertagen auf ein Zieldatum (`deferUntil`, behält das echte Fälligkeitsdatum und löscht sich beim Erledigen) mit Schnellwahl (Morgen, Wochenende, Wunschdatum) sowie Android-Benachrichtigungen mit `leadDays`, `nudgeHour`, `nudgesEnabled` und `deferUntil` in `localNotifications.ts`.
  - **Haustiere (`pets`):** Neues Intervall `twiceDaily` (2× täglich, bleibt nach 1. Gabe am selben Tag fällig und rückt erst nach der 2. auf morgen weiter), echte Urheber-Zuordnung (`selected ?? deviceMemberId` + `<PersonPicker>` im Bestätigungsdialog) sowie kompakte **Sitter- & Notfall-Übersicht** in der Toolbar.
  - **Medikamente (`meds`):** PRN-Einnahmen mit sofortigem Undo-Toast (`removeMedLog`, stellt exakt den abgezogenen Vorrat wieder her) und tagesübergreifender „Zuletzt eingenommen“-Anzeige (verschwindet um Mitternacht nicht mehr), optionales **Kur-Enddatum** (`endDate` auf `MedSchedule`, stoppt tägliche Fälligkeiten & Benachrichtigungen nach Kurende) sowie optionales **Haltbarkeitsdatum / MHD** (`expiresAt` auf `MedStock` mit Vorwarnung & Ablaufhinweis).
  - **Studium (`study`):** Gemeinsame Semester-Metadaten (`termStart`, `termEnd`, `termName`, `termType`, `targetCredits`) werden im Familien-Sync (`createStudyAdapter`) sauber mitgeführt, **14-tägiger Kurs-Rhythmus** (`intervalWeeks: 2`), nach Zeithorizont gruppierte Fristen (**Überfällig**, **Heute**, **Diese Woche**, **Nächste Woche**, **Später**, **Erledigt**) sowie ein personen-gescopeter **Semester-Abschluss** hinter `<ConfirmDialog>` (räumt Kurse & erledigte Fristen auf, behält offene Abgaben & Lernzeiten).
- **Umgesetzte Welle-1-Korrekturen:**
  - **Kalender (`calendar`):** `expandDavCalendarEvents` und `expandNativeCalendarEvents` setzen `sourceModuleId: 'calendar'`, und `Dashboard.tsx` zeigt sie im `EventsWidget` an (kein stilles Wegfiltern mehr).
  - **Müll (`waste`):** `defaultWasteSettings().showInCalendar` auf `false` umgestellt; Vorabend-Erinnerung in den Einstellungen unabhängig vom Kalender nutzbar; `localNotifications.ts` respektiert `remindEveningBefore: false`.
  - **Standby (`frame` & `weather`):** `DEFAULTS.fit` auf `'contain'` umgestellt (kein Porträt-Beschnitt ab Werk); `PhotoFrame` respektiert Ruhezeiten (`useWakeLock(!quiet)` + sanfte Nacht-Dimmung `.pf-quiet`) und bietet einen Pause/Fortsetzen-Button (plus Leertaste); `FrameWeather` blendet veraltete/gestrige Wetterdaten konsequent aus.
  - **Timer (`timer`):** Schutz vor versehentlichem Überschreiben laufender Timer (`<ConfirmDialog>`), Undo-Toast beim Abbrechen (`restoreActiveTimer`), globales wapp-übergreifendes Ablauf-Banner (`TimerAlertBanner` in `App.tsx`) inkl. Überfälligkeits-Zähler sowie Android-Hintergrund-Benachrichtigung in `localNotifications.ts`.
  - **Gesundheit (`health`):** `<ConfirmDialog>`-Löschschutz in allen 5 Editoren (`HealthEditors.tsx`) sowie direkte Anzeige von Termin-Notizen (`a.notes`) auf offenen und erledigten Terminkarten (`HealthModule.tsx`).
  - **Spiele (`games`):** `submitResult` speichert keine `GUEST`-Ergebnisse mehr in Familien-Bestenlisten; direkter Stummschalt-Button (`🔊`/`🔇`) im Spiele-Kopf, vor Rundenstart und im Pause-Menü.
  - **Zyklus (`cycle`):** `showFertileWindow` standardmäßig auf `false` (echtes Opt-in), sachlich-neutrale `phaseHints` (DE/EN) und freies Notizfeld (`notes`) im Check-in-Dialog wieder aktiviert.
  - **Essen (`meals`):** `MealShopping.tsx` nutzt `addNamedToShoppingSink` als Fallback, damit auch Rezept-Sonderzutaten (`ext:meals:*`) im Familien-Einkauf ankommen.
  - **Reminder (`reminders`):** `buildCurrentLocalNotifications` wendet `scopedReminders()` an und zeigt auf dem Sperrbildschirm keine rohen `notes` im Klartext.
  - **Geburtstage (`birthdays`):** Automatischer Spoiler-Schutz für das eigene Gerät (`deviceMemberId === birthday.memberId`) auf Hero-Karte, Listenkarte und Detaildialog.

---

## Bewertungsmaßstab

- **Kern-Erwartungen & Prüfszenarien:** `Trifft` · `Teilweise` · `Lücke` · `Verfehlt`
- **Ausdrückliche Nicht-Erwartungen:** `Eingehalten` · `Grenzwertig` · `Verletzt`
- **Positive Überraschungen:** `Übernehmen` (in Persona ergänzen) · `Behalten (optional)` · `Zurückbauen` (Ballast entfernen)
- **Gesamturteil-Skala:** `Stark` · `Gut mit gezielten Lücken` · `Spannungsfeld / Nachschärfen nötig` · `Schwach / Umbau nötig`

---

## Querschnitts-Erkenntnisse (Über alle 28 Bereiche)

Die blinde Persona-Prüfung deckt fünf klare Muster auf, die in klassischen Design- oder Code-Reviews unsichtbar geblieben sind:

1. **Wand-Tablet-Diskretion & Kinderschutz (größtes Querschnitts-Defizit):** `health` und `cycle` zeigen nach außen den richtigen Weg, doch am gemeinsam genutzten Flur-Tablet fehlt ein optionaler Verwalter-/PIN-Schutz (gegen versehentliches Umbauen/Löschen in `dashboard`, `settings`, `apps`, `pinboard`-Facts, `finance`, `games`) sowie konsistente Diskretion für sensible Details (`meds` offen in Widget/Kalender/Mein Tag, `birthdays`-Spoiler auf Hero-Karten, fehlender „Belegt“-Modus in `calendar`, ungeschütztes `cycle`-Profil-Gate, offene Erwachsenen-Ausgaben in `finance`, synchronisiertes Gewicht/Körperfett in `training`).
2. **Konkrete Funktions- & Sync-Bugs durch Szenario-Checks aufgedeckt:**
   - **Timer:** `TimerModule.tsx` ruft `setSingleTimer()` auf und löscht laufende Paralleltimer still (obwohl Store, Widget & Voice bis zu 8 unterstützen); zudem fehlen globales Ablauf-Banner und Smartphone-Hintergrund-Benachrichtigungen.
   - **Kalender:** `expandDavCalendarEvents()` und `expandNativeCalendarEvents()` erzeugen Termine mit `memberIds: []`, die von Kalender und Dashboard still weggefiltert werden.
   - **Standby:** `PhotoFrame.tsx` setzt bedingungslos `useWakeLock(true)` (hebelt die Nachtruhe aus), schneidet Porträts per Default `fit: 'cover'` ab und bietet keinen Pause-Knopf.
   - **Wetter:** Store-Tagline verspricht ein „Regenradar“, das gar nicht existiert; `FrameWeather` im Standby ignoriert Veraltung.
   - **Essen:** Kein Verschieben/Tauschen zwischen Tagen; im Familien-Einkauf scheitern Sonderzutaten (`ext:meals:*`).
   - **Vorsorge:** Persönliche Notfallkontakte (`plan.contacts`) existieren bereits im Datenmodell & Sync, sind aber nirgends in der UI anzeig- oder bearbeitbar.
   - **Gesundheit:** Alle 5 Editoren löschen ohne `<ConfirmDialog>`; Termin-Notizen erscheinen nicht auf der Terminkarte.
   - **Reminder:** Android-Benachrichtigungen ignorieren `leadDays`, `nudgeHour` und `builtInMembers.reminders`; gezieltes Vertagen auf ein Datum fehlt.
   - **Studium:** `termStart`/`termEnd` werden nicht mitsynchronisiert, sodass wöchentliche Kurse auf Zweitgeräten still entfallen können.
   - **Haustiere:** `completePetCareTask` blockt mehrfache Tagesgaben (Füttern/Medikamente morgens & abends) und loggt statt der real ausführenden Person den Standard-Zuständigen.
   - **Spiele:** `GUEST`-Ergebnisse werden dauerhaft in `fc.games.records` gespeichert und können Familienkronen kapern.
3. **Bewusste Produkt-Richtungsentscheidungen (Scope-Drift / Metaphern-Spannung):**
   - `apps` (kuratierter Kinder-/Wand-Kiosk vs. ungefilterter Voll-Android-Drawer mit Systemeinstellungen & Hardware-Diagnose)
   - `flatshare` (reines WG-Brett vs. WG-Zentrale mit Putzplan & WG-Kasse)
   - `departures` (reine ÖPNV-Abfahrtstafel vs. Abfahrten & Auto-/Karten-Pendelrouten)
   - `training` (Wochenplan-Abhaken + Gewicht/Körperfett vs. Kraft-/Lauf-Fortschrittslogbuch)
   - `shopping` („Vorrat“ als Schnellwahl-Katalog vs. echter Hausbestands-Check – unter Wahrung der `ShoppingModule`-Ausnahme)
   - `timetable` (Schultag-Vorbereitung vs. Noten-/Zeugnis-Engine)
   - `waste` (`showInCalendar: true` ab Werk) · `cycle` (`showFertileWindow: true` ab Werk & Lebenshilfe-`phaseHints`)
4. **Starke HomeWally-DNA („Positive Überraschungen“ zum Übernehmen in Personas):** Visuelle Alltags-Metaphern (Pillen-Box & Pillen-Designer, 2-Farben-Mülltonnen, taktiles Timer-Drehrad, Zyklus-Rad, frei bewegliche Pinnwand mit lokalen Display-Layouts, 8 Standby-Uhren, „In X Min. losgehen“-Rechnung, Vollbild-Abfotografier-Einkaufsliste, 6 BBK-Offline-Szenarien, 12 werbefreie Offline-Spiele, BMP-Scan, vCard-Import, Live-ICS-Abo, Haushalts-Vorlagen).
5. **Solide technische Basis:** 0 JS-/Konsolenfehler und 0 horizontale Überläufe in allen 25 Web-Modulen + Einstellungen auf `1280 × 800` und `390 × 844` – das Fundament trägt, die Verbesserungen liefern direkten Produktwert.

---

## Übersicht & Fortschritt (28 / 28 geprüft)

### Kern- & Systembereiche (6)

| Bereich | Persona (Soll) | Status | Gesamturteil | Kurz-Befund |
| --- | --- | --- | --- | --- |
| [Übersicht (`dashboard`)](#übersicht-dashboard) | [dashboard.md](specs/personas/dashboard.md) | Geprüft | `Gut mit gezielten Lücken` | Starke Orientierung, Vorlagen & Mehrfach-Seiten, aber Umbau-Schutz, Wand-Diskretion und Offline-Hinweise fehlen teils. |
| [Kalender (`calendar`)](#kalender-calendar) | [calendar.md](specs/personas/calendar.md) | Geprüft | `Gut mit gezielten Lücken` | Starke Ansichten, Serien & Schulbänder; Diskretion, Arbeitsfilter sowie CalDAV/Android-Sichtbarkeit fehlen. |
| [Mein Tag (`myday`)](#mein-tag-myday) | [myday.md](specs/personas/myday.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Starker Wapp-Aggregator & Check-in, aber eigene wiederkehrende Routinen und Wand-Diskretion fehlen. |
| [Android (`apps`)](#android-apps) | [apps.md](specs/personas/apps.md) | Geprüft | `Schwach / Umbau nötig` | Ungefilterter Voll-Drawer mit Systemeinstellungen & Deinstallieren widerspricht der kuratierten Kiosk-Persona. |
| [HomeWally Store (`store`)](#homewally-store-store) | [store.md](specs/personas/store.md) | Geprüft | `Gut mit gezielten Lücken` | Ruhiges, sicheres Schaufenster, aber ohne Vollbild-Design-Test und sichtbare Herkunfts-Badges. |
| [Einstellungen (`settings`)](#einstellungen-settings) | [settings.md](specs/personas/settings.md) | Geprüft | `Gut mit gezielten Lücken` | Klare Themen & Vorlagen, doch ohne Admin-Schutz, Backup-Zeitstempel und mit Sync-Jargon. |

### Optionale Wapps (22)

| Wapp | Persona (Soll) | Status | Gesamturteil | Kurz-Befund |
| --- | --- | --- | --- | --- |
| [Pinnwand (`pinboard`)](#pinnwand-pinboard) | [pinboard.md](specs/personas/pinboard.md) | Geprüft | `Stark` | Blitzschnelle Magnettafel mit starken maskierbaren Dauer-Infos; auf Zetteln fehlen Urheber/Alter, Dauer-Infos fehlt Löschschutz. |
| [Vorsorge (`prepping`)](#vorsorge-prepping) | [prepping.md](specs/personas/prepping.md) | Geprüft | `Stark` | Nüchterne BBK-Checkliste, starke Offline-Szenarien und Einkaufs-Rückfluss; persönliche Notfallkontakte fehlen trotz Datenfeld in der UI. |
| [Müll (`waste`)](#müll-waste) | [waste.md](specs/personas/waste.md) | Geprüft | `Stark (Regel-Verletzung)` | Visuell herausragend und extrem zuverlässig, spammt ab Werk aber den Familienkalender zu und koppelt Erinnerungen daran. |
| [Abfahrten (`departures`)](#abfahrten-departures) | [departures.md](specs/personas/departures.md) | Geprüft | `Stark im Kern, Scope-Drift` | Verlässliche ÖPNV-Live-Tafel mit Fußweg & Offline-Schutz, aber voller Auto-/Karten-Routenplaner samt API-Key-Settings. |
| [Essen (`meals`)](#essen-meals) | [meals.md](specs/personas/meals.md) | Geprüft | `Gut mit gezielten Lücken` | Starke Einkaufs-Brücke und ruhiger Start, aber Umplanen zwischen Tagen fehlt, Woche zeigt nur 3 Tage & Sync-Bug bei Sonderzutaten. |
| [Putzplan (`cleaning`)](#putzplan-cleaning) | [cleaning.md](specs/personas/cleaning.md) | Geprüft | `Gut mit gezielten Lücken` | Ruhige Priorisierung und starke Rotation, aber Pausieren/Abwesenheit fehlt und Fairness ist an Sterne-Punkte gekoppelt. |
| [Reminder (`reminders`)](#reminder-reminders) | [reminders.md](specs/personas/reminders.md) | Geprüft | `Gut mit gezielten Lücken` | Starke Objekt-Vorlagen und ruhige Eskalation; Datums-Vertagen, Suche/Bereichsfilter sowie Vorlauf- & Diskretionsschutz mobil fehlen. |
| [Geburtstage (`birthdays`)](#geburtstage-birthdays) | [birthdays.md](specs/personas/birthdays.md) | Geprüft | `Gut mit gezielten Lücken` | Runde Geburtstags-Wapp mit Jahreskalender & Import, aber Spoiler-Schutz greift kaum, Festtage und Vorlauf-Wecker fehlen. |
| [Spiele (`games`)](#spiele-games) | [games.md](specs/personas/games.md) | Geprüft | `Gut mit gezielten Lücken` | 12 starke, werbefreie Offline-Spiele mit toller Pause-Logik, aber In-Game-Mute, Rekord-Reset und Gast-Schutz fehlen. |
| [Medikamente (`meds`)](#medikamente-meds) | [meds.md](specs/personas/meds.md) | Geprüft | `Gut mit gezielten Lücken` | Starke Pillen-Box & BMP-Scan, aber fehlende Kuren-Enddaten, Haltbarkeit, PRN-Undo und echte Wand-Tablet-Diskretion. |
| [Gesundheit (`health`)](#gesundheit-health) | [health.md](specs/personas/health.md) | Geprüft | `Gut mit gezielten Lücken` | Vorbildliche Außen-Diskretion & Gesundheitspass, aber starre Datumsfelder, fehlender PIN- & Löschschutz, versteckte Notizen. |
| [Studium (`study`)](#studium-nach-den-umsetzungswellen) | [study.md](specs/personas/study.md) | Nachgeprüft | `Nachschärfen nötig` | Guter Tagesplan. Kalenderwochen und Umfang des Semesterabschlusses korrigieren. |
| [Einkauf (`shopping`)](#einkauf-shopping) | [shopping.md](specs/personas/shopping.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Blitzschnelle Kachel-Liste und Top-Offline-Sync, aber „Vorrat“ ist nur ein Katalog und Familien-Sync beschneidet Komfort. |
| [Schule (`timetable`)](#schule-timetable) | [timetable.md](specs/personas/timetable.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Starker Plan & Widget, aber ohne A-/B-Wochen, manuelle Tagesausnahmen & abhakbare Packliste – dafür mit Notensystem. |
| [Zyklus (`cycle`)](#zyklus-cycle) | [cycle.md](specs/personas/cycle.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Lokal & diskret gedacht, aber ohne PIN-Schutz, ohne Freitext-Notizen und mit aktivem Fruchtbarkeits-Default. |
| [Training (`training`)](#training-training) | [training.md](specs/personas/training.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Starkes Wochenplan-Karussell & Heatmap, aber kein echtes Kraft-/Lauf-Logbuch und heikler Gewicht-/Körperfett-Tab im Sync. |
| [Ausgaben (`finance`)](#ausgaben-finance) | [finance.md](specs/personas/finance.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Rechnerisch saubere Gruppen-Ausgaben, aber kein Taschengeld-Guthabenkonto, kein Kinderschutz, nur Gleichsplit & Bonus-System. |
| [Haustiere (`pets`)](#haustiere-nach-den-umsetzungswellen) | [pets.md](specs/personas/pets.md) | Nachgeprüft | `Nachschärfen nötig` | Gute Tierakten. Zweite Gabe, Korrektur und Übergabe noch unzuverlässig. |
| [WG (`flatshare`)](#wg-flatshare) | [flatshare.md](specs/personas/flatshare.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Starkes WG-Brett für Präsenz, Zettel, Basics und Regeln – aber Putzplan und WG-Kasse liegen unverbunden in anderen Wapps. |
| [Standby (`frame`)](#standby-frame) | [frame.md](specs/personas/frame.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Wohnliche Bühne & tolle Uhren, aber Ruhezeit-WakeLock-Bug, Porträt-Beschnitt im Default, kein Pause-Knopf & kein Foto-Sync. |
| [Wetter (`weather`)](#wetter-weather) | [weather.md](specs/personas/weather.md) | Geprüft | `Spannungsfeld / Nachschärfen nötig` | Top lesbar mit 2h-Nowcast & DWD-Warnungen, doch das im Store und der Persona versprochene Regenradar fehlt komplett. |
| [Timer (`timer`)](#timer-timer) | [timer.md](specs/personas/timer.md) | Geprüft | `Schwach / Umbau nötig` | Tolles Drehrad, verfehlt aber parallele Timer (`setSingleTimer`), globale Ablauf-Banner, Hintergrund-Alarme und Löschschutz. |

---

## Detail-Audits · Kern- & Systembereiche

### Übersicht (`dashboard`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Die Übersicht löst ihr Kernversprechen als ruhiger Orientierungspunkt mit freier Zusammenstellung, Live-Vorschau-Galerie, Mehrfach-Seiten und Haushalts-Vorlagen sehr stark ein. Für das echte Wand-Tablet im halböffentlichen Raum fehlen jedoch ein Schutz vor versehentlichem Umbau, eine konsistente Diskretionslinie für sensible Kacheln und ehrliche Offline-Hinweise bei Kalender- und Uhr-Wetterdaten.

**Kern-Erwartungen:**
- **Erfassbar in unter drei Sekunden:** `Trifft` — Ruhige Kachelköpfe (`<Head>`), klare 6×3-Tablet-Matrix (`gridGeometry.ts`) bzw. 2-Spalten-Mobilraster und gezielte Zeit-Abos ohne visuelles Flackern.
- **Freie Zusammenstellung nach Lebenslage:** `Trifft` — Visuelle Widget-Galerie (`WidgetGallery.tsx`), 5 Größen (`s`–`xl`), Drag & Drop, mehrere Seiten (`PageEditor.tsx`) und 8 Ein-Klick-Vorlagen (`TemplatesTab.tsx`); deaktivierte Wapps blenden ihre Kacheln sauber aus.
- **Ruhige, verlässliche Aktualität:** `Teilweise` — Unaufdringliche Hintergrund-Aktualisierung (`refreshMinutes` + `visibilitychange`), aber `Dashboard.tsx` ignoriert `status` und `lastUpdated` aus `useEvents()`, sodass ausgefallene Kalender lautlos alte Daten oder „Nichts geplant“ zeigen; auch `ClockWidget` zeigt die Temperatur ohne Staleness-Prüfung.
- **Direkter Weg ins Detail und zurück:** `Trifft` — Ein Tipp springt zielgenau ins zugehörige Modul inkl. Kontext-Deeplink (z. B. Medikamenten-Slot, nächste Mahlzeit, konkrete Aufgabe); Änderungen erscheinen sofort wieder auf der Übersicht.
- **Gute Lesbarkeit zu jeder Tageszeit:** `Trifft` — 8 Stile × Hell/Dunkel/Auto, Bilderrahmen-/Uhr-Bildschirmschoner nach Inaktivität sowie Android-Dimmen/Auto-Standby (`App.tsx`).
- **Aufgeräumter Leerzustand:** `Trifft` — Entspannte Leerzustände in den Kacheln („Nichts geplant“, „Noch frei“) und klare Einrichtungshilfe auf leeren Seiten.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Nachrichten- oder Börsen-Cockpit:** `Eingehalten` — Keine News-Ticker, Börsenkurse oder Social-Feeds (lediglich 8 optionale Wetter-Cockpit-Kacheln in der Galerie, davon `wxQuality` im Standardlayout).
- **Kein Bastelprojekt mit Einrichtungs-Studium:** `Eingehalten` — Sofort nutzbar dank Standardlayout, 8 Haushalts-Vorlagen und Live-Vorschau in der Galerie.
- **Keine überladene Eingabe-Oberfläche:** `Eingehalten` — Keine Formulare auf der Übersicht; Interaktion beschränkt sich auf schnelles Abhaken mit Undo (z. B. `MyDayWidget`) und Modulsprung.
- **Keine ungefragte Tipps- oder Werbeflut:** `Eingehalten` — Keine Banner, Werbung oder Gamification-Hinweise.
- **Keine Zwangsinhalte:** `Eingehalten` — Jede Kachel (auch Stundenplan oder Uhr) ist entfernbar; Vorlagen wie „Fokus“ oder „Leer starten“ enthalten keine Familien-Pflichtblöcke.

**Geräteperspektive, Vertrauen & Diskretion:**
Wand-Tablet (feste Seiten-Matrix mit Feder-Swipe und pro Rastergröße gespeicherten Positionen) und Smartphone (vertikal scrollbares 2-Spalten-Raster) sind gut ausdifferenziert; das Layout bleibt sinnvoll gerätelokal (`fc.dashboard`). Bei der Diskretion entsteht jedoch ein Bruch: Während `CycleWidget` und `HealthWidget` sensible Inhalte vorbildlich hinter Schloss/Profilwahl verbergen, zeigen `MedsWidget` (Präparatnamen, Dosierungen, Person), `FinanceWidget` (EUR-Ausgleichsbeträge), `EventsWidget` (alle Termintitel) und `MyDayWidget` im Familienmodus private Details im Klartext. Ebenso fehlt jeder Schutz vor versehentlichem Umbau: Ein 550-ms-Long-Press auf jede Kachel (`LONG_PRESS_MS` in `Dashboard.tsx`) oder der offene Stift `✎` im Kopf startet den Bearbeitungsmodus, in dem ein Tipp auf `−` Kacheln ohne Bestätigung und ohne Undo sofort löscht.

**Prüfszenarien:**
1. **3-Sekunden-Flur-Check:** `Trifft` — Uhrzeit, Wetter, nächste Termine und Familienstatus sind im Vorbeigehen direkt ablesbar.
2. **Anpassung an eine neue Phase:** `Trifft` — Über eine eigene Seite (`PageEditor`) oder Vorlagen/Galerie in wenigen Minuten umgestellt.
3. **Sprung ins Detail und zurück:** `Trifft` — Direkter Einstieg in den Fachbereich, geänderte Daten sind sofort aktuell.
4. **Unangemeldete Gäste im Flur:** `Teilweise` — Zyklus und Gesundheit bleiben diskret, aber Medikamente, Finanzen und Termintitel liegen offen.
5. **Morgen ohne Internet:** `Teilweise` — Lokale Daten funktionieren und `WeatherWidget`/`DeparturesWidget` melden veraltete Live-Daten ehrlich, `EventsWidget` und die Uhr-Temperatur (`ClockWidget`) verschweigen Ausfälle jedoch still.

**Positive Überraschungen:**
- **Mehrere Dashboard-Seiten mit Feder-Swipe (`PageEditor.tsx`):** `Übernehmen` — Ideal für getrennte Phasen (Alltag / Urlaub / Smart Home) ohne Umbau.
- **Visuelle Live-Widget-Galerie (`WidgetGallery.tsx`) & 8 Haushalts-Vorlagen (`TemplatesTab.tsx`):** `Übernehmen` — Nimmt der Einrichtung jede Hürde.
- **Uhr-Tipp → Bilderrahmen-Standby & Direkt-Abhaken mit Undo auf Kacheln:** `Behalten (optional)` — Hoher Alltagsmehrwert ohne die Fläche zu überfrachten.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Schutz vor versehentlichem Umbau ergänzen (Schalter „Übersicht sperren“ in Geräteeinstellungen, Long-Press-Edit abschaltbar, Undo-Toast beim Entfernen einer Kachel).
2. **`Hoch`:** Wand-Tablet-Diskretion vereinheitlichen (diskrete Darstellung für `MedsWidget` ohne Präparatnamen/Dosis, Betrags-Maskierung für `FinanceWidget`, optionaler Gast-/Diskret-Modus).
3. **`Mittel`:** Offline-/Fehlerstatus aus `useEvents()` dezent im `EventsWidget` ausweisen und die Temperatur in `ClockWidget` an `weatherIsStale()` koppeln.
4. **`Niedrig`:** `specs/personas/dashboard.md` bewusst um Mehrfach-Seiten und Haushalts-Vorlagen erweitern.

---

### Kalender (`calendar`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Der Kalender bietet starke Familien-Kernfunktionen: reibungslose Zeithorizonte inkl. Pinch-Zoom, saubere Konfliktdarstellung, verlässliche Serien mit Einzelausnahmen sowie eine vorbildliche Schul- und Wapp-Integration. Erhebliche Lücken bestehen jedoch bei der Diskretion (kein „Belegt“-Modus), beim Filtern von Arbeitskalendern, beim Schutz vor versehentlichem Löschen sowie bei einem technischen Integrationsfehler von CalDAV- und Android-Kalender-Importen.

**Kern-Erwartungen:**
- **Eindeutige Personenzuordnung auf einen Blick:** `Trifft` — Harmonisierte Personenfarben (`stripe`, `tint`, `AvatarStack`), integrierte Personenleiste (`MemberScopeBar` mit Einzel- und Mehrfachwahl) sowie automatische Zusammenführung gleicher Termine mehrerer Personen (`merge()` in `events.ts`).
- **Passende Zeithorizonte ohne Reibung:** `Trifft` — Übersicht (Monat mit aufgeklappter Woche, eine Zeile pro Person; am Smartphone kleiner Monat mit Wochenliste), Stunden für 1–7 Tage (per Stepper oder Pinch), Jahr und Agenda inkl. Feiertags- und Schulferien-Markierungen.
- **Sekundenschnelles Eintragen und Verschieben:** `Trifft` — Schneller Plus-Button oder Long-Press direkt ins Zeitraster mit 15-Minuten-Ziehen (`TimeGridView.tsx`); minimale Pflichtangaben (Titel, Datum, Person). Verschieben erfolgt allerdings über Detail → Bearbeiten (kein Drag & Drop bestehender Termine).
- **Echter Familienalltag statt Idealwelt:** `Trifft` — Ganz- und mehrtägige Einträge, wöchentliche/monatliche/jährliche Serien inkl. Enddatum (`until`), Auslasstage (`exdates`) und Einzel-Overrides (`occurrenceDraft`/`saveOccurrence` in `localEvents.ts`).
- **Sichtbare Konflikte:** `Trifft` — `layoutDay()` in `TimeGridView.tsx` platziert überlappende Termine und Schulbänder kollisionsfrei nebeneinander und fasst erst bei extremer Enge (`< 100 px`) in einen antippbaren Parallel-Block zusammen.
- **Brücke zu bestehenden Kalendern:** `Teilweise` — ICS-Abos (Google, Outlook, iCloud) mit Offline-Cache funktionieren gut (im Web allerdings nur über eigenen Cloudflare-Proxy). **Reale Lücke:** `expandDavCalendarEvents()` (`davClient.ts`) und `expandNativeCalendarEvents()` (`calendarBridge.ts`) erzeugen Termine mit `memberIds: []` ohne `sourceModuleId`, die von `CalendarModule.tsx` (Zeile 180–186) und `Dashboard.tsx` (Zeile 241) still weggefiltert werden; zudem fehlt eine Personenzuordnung für CalDAV/Android-Kalender.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Firmen-Konferenzplaner:** `Eingehalten` — Keine Ressourcenbuchung oder Einladungs-Protokolle (lediglich das Zeitzonen-Feld `timeZone` im `EventEditor.tsx` steht bei jedem Uhrzeit-Termin immer sichtbar im Formular statt unter „Erweitert“).
- **Kein Projektmanagement-Werkzeug:** `Eingehalten` — Keine Abhängigkeiten, Meilensteine oder Zeiterfassung.
- **Kein Formular-Zwang für Kleinkram:** `Eingehalten` — Nur Titel, Datum und Person sind Pflicht; Ort, Notizen und Wiederholung bleiben optional.
- **Kein ungefilterter Berufs-Ballast:** `Verletzt` — Es gibt weder pro Kalender einen „Nur belegt anzeigen“-Schalter noch Titel-Filter oder eine Auswertung von `CLASS:PRIVATE`/`CONFIDENTIAL` in `ics.ts`; abonnierte Arbeitskalender fluten die Familienansicht ungefiltert mit allen Meeting-Titeln.
- **Keine stillen Seriendestruktionen:** `Eingehalten` — `EventDetail.tsx` trennt eindeutig zwischen „Nur diesen Termin“ und „Gesamte Serie“ (mit `ConfirmDialog` und Stale-Prüfung); Einzeländerungen bleiben isoliert in `exdates`/`overrides`.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet spielen Mehrtags-/Wochenraster, Pinch-Zoom und Personenleiste ihre Stärken voll aus; am Smartphone weicht die enge Woche automatisch der Agenda und Monate komprimieren sauber auf Farbpunkte + Tagesliste. **Diskretion fehlt komplett:** Weder Überraschungen noch persönliche Facharzttermine lassen sich als „Belegt“ ohne Detailpreisgabe anzeigen. **Fehlertoleranz/Rollen:** Am Wand-Tablet kann jedes Kind beliebige lokale Termine anderer Personen (inkl. ganzer Serien) nach Bestätigung unwiderruflich löschen. Positiv bei Offline/Sync: Lokale Termine sind in `SYNC_DOMAINS` für Family Sync vorgesehen, ICS-Abos nutzen einen 12-Slot-Cache und zeigen Fehler per Warn-Badge `!` an der Person (kleiner Widerspruch: der Editor-Hinweis `calendar.local.localOnlyNote` behauptet auch bei aktivem Family Sync „nur lokal“).

**Prüfszenarien:**
1. **Termin am Telefon prüfen und eintragen:** `Trifft` — Freie Nachmittage in zwei Wochen sind schnell geprüft, Termin samt Ort und Begleitperson in unter 30 Sekunden angelegt.
2. **Wochenabgleich zu zweit:** `Trifft` — Überschneidungen und Schulzeiten springen sofort ins Auge; Personen lassen sich direkt anpassen.
3. **Ausnahme in einer Serie:** `Trifft` — Einzeltermin auslassen (`exdates`) oder 30 Minuten vorziehen (`overrides`) verändert ausschließlich die betroffenen Termine.
4. **Diskreter Termin trotz Planung:** `Verfehlt` — Keine „Privat / Belegt“-Option vorhanden; Titel und Details stehen offen für alle im Kalender und im Dashboard-Widget.
5. **Kurzfristige Verschiebung unterwegs:** `Teilweise` — Bei lokalen Terminen mit Family Sync zeitnah synchronisierbar; externe ICS-Feeds sind rein lesend und warten auf `refreshMinutes`, und CalDAV/Android-Kalender scheitern aktuell an der `memberIds: []`-Filterlücke.

**Positive Überraschungen:**
- **Schulstunden-Bänder & Termintyp „Schulfrei“ (`TimeGridView.tsx`, `EventEditor.tsx`):** `Übernehmen` — Verbindet Kalender und Stundenplan nahtlos und setzt Schulzeiten an schulfreien Tagen automatisch aus.
- **Einheitliche Wapp-Kalender-Integration (`registerCalendarProvider` für Müll, Essen, Geburtstage, Fristen):** `Übernehmen` — Macht den Kalender zur echten Haushalts-Drehscheibe, pro Wapp abschaltbar.
- **Tageswetter im Spaltenkopf (`DayWeather`) & Pinch-Zoom für Stundenhöhe/Tage:** `Behalten (optional)` — Sehr hilfreich beim schnellen Wochenabgleich am Wand-Tablet.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Filter-Bug in `expandDavCalendarEvents()` und `expandNativeCalendarEvents()` beheben (Personenzuordnung in den Einstellungen bzw. `sourceModuleId` ergänzen), damit CalDAV- und Android-Kalender sichtbar werden.
2. **`Hoch`:** Diskretion & Arbeitsfilter nachrüsten: „Nur als belegt anzeigen“ pro abonniertem Kalender, „Privat/Belegt“-Schalter für lokale Termine sowie `CLASS:PRIVATE`-Unterstützung in `ics.ts`.
3. **`Mittel`:** Zeitzonen-Auswahl im `EventEditor` nur bei Bedarf einblenden und den Hinweis `localOnlyNote` an den aktiven Family-Sync-Status anpassen.
4. **`Mittel`:** Versehentliches Löschen fremder Termine am Wand-Tablet abmildern (z. B. Undo-Toast nach dem Löschen oder optionaler Schutz für fremde Einträge).

---

### Mein Tag (`myday`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — In der Realität glänzt „Mein Tag“ als geschmackvoller Wapp-übergreifender Tages-Aggregator mit Fortschrittsring und wertschätzendem Morgen-/Abend-Check-in. Zwei tragende Säulen der Persona fehlen jedoch: Eigene wiederkehrende Tages-Routinen/Checks (z. B. Kinder-Morgenroutine) lassen sich gar nicht anlegen, und auf dem gemeinsamen Wand-Tablet startet der Bereich standardmäßig im Familien-„Alle“-Modus mit offen lesbaren Medikamenten und ohne Privatsphäre-Schutz.

**Kern-Erwartungen:**
- **Strikt auf eine Person zugeschnitten:** `Teilweise` — Per `MemberScopeBar` (`mode: 'family'` in `App.tsx`) auf eine Person eingrenzbar, startet am Wand-Tablet aber standardmäßig auf **„Alle“** und mischt die Punkte des gesamten Haushalts; erst bei gesetzter `deviceMemberId` ist der Blick von Beginn an persönlich.
- **Verbindung von Tagesablauf und Checks:** `Trifft` — Kombiniert heutige Termine, Wetter, Mahlzeiten und Geburtstage in der linken Spalte sauber mit abhakbaren Punkten (eigene Aufgaben + bis zu 10 Wapp-Quellen) rechts.
- **Wiederkehrende Checks ohne Pflegeaufwand:** `Verfehlt` — `MyDayTask` (`src/lib/myday.ts`) besitzt **kein Wiederholungsmodell** (weder täglich noch Schultage vs. Wochenende). Wiederkehrende Punkte entstehen nur indirekt über andere Wapps (Putzplan, Medikamente, Haustiere); eine eigene Morgen- oder Abend-Checkliste existiert nicht.
- **Wohlwollender Umgang mit Unerledigtem:** `Trifft` — Überfälliges bleibt ruhig sichtbar, und der Check-in-Kartenstapel (`DayCheckinModal.tsx`) bietet entspanntes „Auf morgen verschieben“, „Später heute“ oder „Heute ausblenden“ ohne Schuld- oder Streak-Druck. (In der Hauptliste fehlt allerdings ein schneller Ein-Tipp-Verschiebegriff direkt an der Zeile.)
- **Schnelles Ergänzen im Alltag:** `Teilweise` — Im Check-in-Modal gibt es eine schnelle Ein-Zeilen-Eingabe, in der Hauptansicht öffnet `+` jedoch immer das komplette `MyDayTaskEditor`-Modal (Text, Notiz, Datum, Tageszeit, Personen).
- **Klarheit für jedes Alter:** `Teilweise` — Fortschrittsring (`DayRing`), Haken-Animation und „Geschafft“-Rückmeldung sind klar und freundlich; im „Alle“-Modus mit 10 Wapp-Quellen, zwei Tabs („Heute“ / „Aufgaben“) und drei Check-in-Modi wird es für Grundschulkinder aber schnell unruhig.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein ausgewachsener Aufgaben- und Projektmanager:** `Grenzwertig` — Keine Projektbäume oder Zeitschätzungen, der zweite Tab `Aufgaben` (zeitlose, geplante und überfällige Listen in `MyDayModule.tsx`) entwickelt sich aber bereits Richtung allgemeiner To-do-Liste (immerhin in `MyDaySettingsTab` abschaltbar).
- **Kein druckerzeugender Gewohnheits-Tracker:** `Eingehalten` — Keine Streaks, keine Abbruch-Warnungen und keine Punktesysteme.
- **Keine Dauer-Benachrichtigungen:** `Eingehalten` — Keine ständigen Push- oder Ton-Erinnerungen durch „Mein Tag“.
- **Kein Ersatz für den Familienkalender:** `Eingehalten` — Bleibt sauber auf Gestern / Heute / Morgen (`dayOffset` −1 bis +1) mit kompaktem Terminkontext fokussiert.
- **Kein komplexes Tagebuch- oder Gesundheitssystem:** `Eingehalten` — Keine Stimmungseinträge oder Verlaufs-Pflichten; Gesundheit bleibt striktes Opt-in.

**Geräteperspektive, Vertrauen & Diskretion:**
Auf einem persönlichen Smartphone (mit `deviceMemberId`) wirkt „Mein Tag“ stimmig und persönlich; am Wand-Tablet verschiebt der Start auf „Alle“ die Rolle in Richtung Haushalts-Dashboard. **Diskretion (`Lücke`):** Während `health` vorbildlich als `confidential: true` markiert ist (strenges Opt-in, nie unter „Alle“ sichtbar), sind `meds` standardmäßig aktiv (`defaultSourceEnabled` liefert für alles außer `health` `true`) und legen Medikamentennamen und Dosierungen auch unter „Alle“ offen; eigene private `MyDayTask`-Checks lassen sich zudem weder als privat markieren noch gegen einfaches Umschalten in der `MemberScopeBar` absichern. Im „Alle“-Modus fällt `actorMemberId` beim Abhaken zudem still auf `members[0]` zurück. Sync & Offline sind über `SYNC_DOMAINS` (`myday`) sauber abgedeckt.

**Prüfszenarien:**
1. **Eigenständiger Schulmorgen (4 wiederkehrende Morgen-Checks):** `Verfehlt` — Mangels eigener wiederkehrender Checks/Routinen in `MyDayTask` nicht ohne zweckentfremdete Workarounds in anderen Wapps umsetzbar.
2. **Spontaner Tagespunkt beim Frühstück:** `Trifft` — Schnell über `+` für heute ergänzt, sofort im Fokus sichtbar und beim Abhaken sauber mit Undo-Toast erledigt.
3. **Unvollendeter Chaos-Tag am Abend:** `Trifft` — Im Abend-Check-in lässt sich ein Punkt mit einem Griff auf morgen schieben, der andere im Editor streichen – entspannt und stressfrei.
4. **Diskreter Routine-Check im geteilten Wohnraum:** `Lücke` — Nur `health` bleibt geschützt; Medikamente und persönliche Checks stehen offen lesbar, und jedes Profil ist am Wand-Tablet per einem Tipp einsehbar.
5. **Schneller Wechsel zwischen Geschwistern:** `Trifft` — Personenwechsel über die Kopfleiste ist sofort an Farbe und persönlicher Begrüßung erkennbar und wirkt sauber getrennt.

**Positive Überraschungen:**
- **Morgen-/Mittags-/Abend-Check-in als Wisch-Kartenstapel (`DayCheckinModal.tsx`):** `Übernehmen` — Sehr ruhiges, menschliches Ritual für Tagesstart und Tagesabschluss inkl. Blick auf morgen.
- **Wapp-übergreifende Tages-Aggregation aus 10 Quellen (`registerDayProviders.ts`) + Kontext-Chips:** `Übernehmen` — Verbindet den gesamten HomeWally-Alltag an einem Ort mit echtem Durchgriffs-Abhaken und Undo.
- **Pro-Person-Quellensteuerung & Medikamenten-Bündelung (`MyDaySettingsTab.tsx`):** `Behalten (optional)` — Sinnvoll zur individuellen Entschlackung.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Eigene **wiederkehrende Checks/Routinen** in `MyDayTask` ergänzen (täglich, Schultage/Wochentage, Wochenende), damit Morgen- und Abendroutinen direkt in „Mein Tag“ funktionieren.
2. **`Hoch`:** Diskretion am Wand-Tablet schließen: `meds` wie `health` behandeln (nicht unter „Alle“ im Klartext, sondern nur bei expliziter Einzelperson oder diskret ohne Präparatnamen) und optionalen Privat-Schutz für persönliche Checks ergänzen.
3. **`Mittel`:** Ein-Zeilen-Schnelleingabe direkt in der „Heute“-Ansicht ergänzen und im „Alle“-Modus verhindern, dass Abhaken still `members[0]` als Akteur bucht.
4. **`Niedrig`:** Persona `myday.md` bewusst um Wapp-Aggregation und Check-in-Ritual erweitern (und klar festlegen, ob der „Alle“-Modus am Wand-Tablet gewünscht ist).

---

### Android (`apps`)

**Gesamturteil:** `Schwach / Umbau nötig` — Zwischen Persona und Implementierung besteht ein fundamentaler Richtungsbruch: Statt einer bewusst kuratierten, kindersicheren Kiosk-Brücke für wenige Haushalts-Apps liefert `AppsModule.tsx` einen ungefilterten Android-Voll-App-Drawer mit Hardware-Diagnose-Tool, direktem Button zu den Android-Systemeinstellungen im Kopf sowie App-Info und Deinstallieren per Long-Press. Technisch sauber gelöst sind dagegen Plattform-Kapselung, Direktstart und die Android-Wand-Tablet-Integration.

**Kern-Erwartungen:**
- **Bewusste Kuratierung statt App-Flut:** `Verfehlt` — `AppsModule.tsx` listet über `getApps()` ungefiltert **alle** installierten Launcher-Apps (nur HomeWally selbst wird ausgeblendet). Eine Freigabe-/Whitelist oder ein Ausblenden sensibler Apps (Browser, Mail, Play Store, System-Tools) existiert weder im Modul noch in `AppsSettingsPlugin`.
- **Direktstart mit einem Tipp:** `Trifft` — Ein Tipp startet die App direkt über `launchApp(app)`; Standard-Launcher-Modus sowie `onAndroidHome`/`onAndroidBack` (`App.tsx`) sichern eine verlässliche Rückkehr zu HomeWally.
- **Sofortige Wiedererkennbarkeit:** `Trifft` — Native App-Icons (inkl. hochauflösender Icons per `getAppIcon`), klare App-Namen und wählbare Icon-Größen (`small`/`normal`/`large`).
- **Sauberer Umgang mit fehlenden Apps:** `Teilweise` — Im Modul bereinigt `onAppsChanged` deinstallierte Apps automatisch und `launchApp` zeigt bei Fehlern einen klaren `OverlayToast` (`apps.startFailed`). Auf dem Dashboard zeigt eine verwaiste `AppWidget`-Kachel beim Antippen zwar den Fehler-Toast, bietet aber keine direkte Bereinigung an.
- **Plattform-Ehrlichkeit:** `Trifft` — Sauber über `capabilities.appLauncher` (`platform === 'android'`) gekapselt: im Browser und unter iOS komplett aus Navigation, Settings und Widget-Galerie ausgeblendet.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein vollwertiger Android-Launcher mit Bastel-Optionen:** `Verletzt` — Enthält Voll-Drawer mit Kategorien-Heuristik, Suche, Icon-Größen-Wahl, Default-Launcher-/Assistant-Verwaltung, Statusbar-Steuerung und ein detailliertes Technik-Diagnose-Modal (`DeviceInfoModal.tsx` mit SoC, CPU-Kernen, ABI, Display-DPI/Hz, RAM/Speicher und 24h-Akku-Kurve).
- **Kein App-Store und keine Geräteverwaltung:** `Verletzt` — Long-Press auf jede App öffnet `App-Info` (`openAppInfo`) und **`Deinstallieren`** (`uninstallApp`); der Header-Button `Gerät` öffnet volle Hardware-Telemetrie.
- **Keine ungefilterte Voll-Liste als Daueransicht:** `Verletzt` — Genau diese ungefilterte Voll-Liste (`Alle` / `Kategorien`) ist die einzige Ansicht des Bereichs.
- **Kein ungeschützter Ausbruch aus dem Kiosk-Gedanken:** `Verletzt` — Direkt im `ModuleHeader` von `AppsModule.tsx` liegt für jeden antippbar der Button **`Systemeinstellungen`** (`openAndroidSettings()`), und Browser, Mail, Play Store sowie Privatkonten stehen ungeschützt in der App-Liste.
- **Keine Fernsteuerung anderer Geräte:** `Eingehalten` — Wirkt strikt lokal auf dem jeweiligen Android-Gerät; `launcher` ist korrekt in `EXCLUDED_LOCAL_DOMAINS` ausgeschlossen.

**Geräteperspektive, Vertrauen & Diskretion:**
Die reine Android-Kapselung ist tadellos, und die Wand-Tablet-Funktionen im Hintergrund (Default-Launcher, Statusbar ausblenden, Auto-Sleep/Dimmen bei Zeitablauf oder Raumstille in `PowerSavingGroup`) sind technisch stark. **Vertrauen, Kindersicherheit & Diskretion sind jedoch verfehlt:** Auf einem gemeinsamen Wand-Tablet gibt es keinerlei Trennung zwischen Familien-Nutzung und Geräte-Administration. Kinder und Gäste sehen alle installierten Privat- und System-Apps, können mit einem Tipp die Android-Systemeinstellungen öffnen und per Long-Press fremde Apps deinstallieren.

**Prüfszenarien:**
1. **Musik beim Kochen starten:** `Trifft` — Direktstart funktioniert zuverlässig; Rückkehr über Home-Taste klappt im Launcher-Betrieb sauber.
2. **Gezielte Kuratierung einrichten (genau 4 Alltags-Apps):** `Verfehlt` — Keine Freigabe-/Ausblend-Funktion vorhanden.
3. **Selbstständige Nutzung durch ein Kind:** `Verfehlt` — Freier Zugriff auf Browser, Mail, Play Store, `Systemeinstellungen` im Kopf und `Deinstallieren` per Long-Press.
4. **Entfernte App abfangen:** `Teilweise` — Im Drawer automatische Aktualisierung + Fehler-Toast; verwaiste Dashboard-App-Kacheln bieten beim Fehler-Toast kein direktes Entfernen.
5. **Aufruf auf nicht unterstützter Plattform (Web/iOS):** `Trifft` — Komplett ausgeblendet ohne tote Einträge oder Fehlermeldungen.

**Positive Überraschungen:**
- **Einzelne Android-Apps als 1×1-Kachel direkt aufs Dashboard legen (`AppWidget` + `AppPicker.tsx`):** `Übernehmen` — Erfüllt die Kiosk-Idee „wenige kuratierte Apps direkt griffbereit“ bereits heute viel besser als der Drawer.
- **Wand-Tablet-Energiesparmodus (Raumstille/Dimmen) & Default-Launcher-/Statusbar-Integration (`PowerSavingGroup`, `AppsSettingsPlugin`):** `Behalten (optional)` — Sehr nützlich für Wand-Tablets, gehört aber klar in den Geräte-Einstellungsbereich.
- **Hardware-Diagnose-Modal (`DeviceInfoModal.tsx`) & direkter `Systemeinstellungen`-Button im Haupt-Header:** `Zurückbauen` — Gehört nicht auf den offenen Familien-Kiosk-Bildschirm, sondern allenfalls tief in die Geräte-Einstellungen.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Grundsatzentscheidung treffen: Entweder eine echte **App-Freigabeliste / Ausblend-Funktion** in `AppsSettingsPlugin` nachrüsten (Kuratierung als Standard für den Kiosk-Betrieb) – oder, falls HomeWally bewusst ein vollständiger Android-Launcher bleiben soll, die Persona `apps.md` explizit neu ausrichten.
2. **`Hoch`:** Kiosk-Ausbrüche aus der offenen Alltagsoberfläche entfernen: `Systemeinstellungen` und `Gerät` aus dem `AppsModule`-Header sowie `App-Info`/`Deinstallieren` aus dem Long-Press-Menü in die (idealerweise geschützten) Android-Einstellungen verlagern.
3. **`Mittel`:** Bei verwaisten Dashboard-App-Kacheln (`Dashboard.tsx`) im Fehler-Toast direkt eine „Kachel entfernen“-Aktion anbieten.
4. **`Niedrig`:** Dashboard-App-Kacheln (`AppWidget`) als bewusste Stärke in `specs/personas/apps.md` aufnehmen.

---

### HomeWally Store (`store`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Der Store erfüllt das Versprechen eines ruhigen, werbefreien Schaufensters ohne App-Store-Hektik und trennt Wapps und Designs sauber. Deutliche Lücken bestehen beim risikofreien Ausprobieren direkt in der App (insbesondere für Designs an der echten Wand), bei fehlenden Offline-/Herkunfts-Hinweisen auf Karten sowie beim fehlenden Verwalter-Schutz am gemeinsamen Wand-Tablet.

**Kern-Erwartungen:**
- **Klare Trennung und Übersicht:** `Trifft` — Saubere Top-Tabs (`Wapps` / `Designs`), Statusfilter (`Entdecken` / `Installiert` / `Nicht installiert`), Suche, Kategorie-Filter, `★ Kern`-Badge sowie `✓`- und `Aktiv`-Markierungen (`WappsStore.tsx`, `StoreBrowse.tsx`, `DesignBrowse.tsx`).
- **Risikofreies Ausprobieren:** `Teilweise` — Optionale Built-in-Wapps bieten „Mit Beispieldaten testen“, öffnen dafür aber einen externen Browser-Tab zur Web-Demo (auf Android/Family-PWA sogar online über GitHub Pages) und für `.wapp`-Pakete fehlt der Test ganz (`WappDetail.tsx`). Designs zeigen zwar eine nette Miniatur-Vorschau (`DesignPreview`), lassen sich aber nicht testweise im Vollbild an der Wand anlegen und mit einem Tipp zurücksetzen (`DesignDetail.tsx`).
- **Verständliche Alltagssprache:** `Teilweise` — Kurztexte, Beschreibungen und Integrations-Hinweise (`Dashboard-Widget`, `Kalender`, `Familien-Sync`, `Sprachstart`) sind gut verständlich. Bei Wapps fehlt jedoch jeder klare Hinweis, ob Internet nötig ist (Designs zeigen „Sofort offline nutzbar“, Wapps nicht) und welche Daten bei integrierten Wapps betroffen sind.
- **Sauberes Verwalten:** `Teilweise` — Installieren, Entfernen und Berechtigungen funktionieren an einem Ort (Sortieren per Absprung in `MiniAppsTab.tsx`). Bei integrierten Wapps erklärt `WappUninstallDialog.tsx` klar, dass Inhalte erhalten bleiben; bei gebündelten `.wapp`-Paketen erwähnt `removePackageNote` den Verbleib der lokalen Daten (`fc.miniapp.<id>` wird nicht gelöscht) hingegen nicht.
- **Sichtbare Herkunft:** `Teilweise` — `official` („Offiziell“ vs. „Community“) existiert im Modell, ist auf den Übersichtskarten aber unsichtbar und erst im eingeklappten `<details>`-Block „Technische Details“ auffindbar (`WappDetail.tsx`).

**Ausdrückliche Nicht-Erwartungen:**
- **Kein App-Store-Jahrmarkt:** `Eingehalten` — Ruhige Regale ohne Werbung, Preise, Sterne-Spam oder datenbasierte Rankings (`discovery.ts` nutzt eine fixe redaktionelle Auswahl).
- **Kein Entwickler-Paketmanager:** `Eingehalten` — Version, Autor und Paketgröße bleiben standardmäßig in „Technische Details“ verborgen.
- **Kein ungefragtes Zumüllen:** `Eingehalten` — Weder `setBuiltInWappInstalled` noch `installBundledWapp` verändern das Dashboard oder die Startseite.
- **Keine Kollateralschäden:** `Eingehalten` — Gebündelte `.wapp`-Pakete laufen isoliert in einer Sandbox mit eigenem Speicher (`miniAppsStore.ts`).

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet wie am Smartphone skaliert der Store aufgeräumt; die Stärke der Wand – ein Design aus Armeslänge real zu beurteilen – verschenkt er aber mangels temporärem Vollbild-Test. Berechtigungen gebündelter Pakete (`WappInstallDialog.tsx`) sind vorbildlich laienverständlich einzeln schaltbar (inkl. `allowedHosts`), und Deinstallieren verlangt eine Rückfrage. Ein optionaler Haushalts-Verwalter-Schutz gegen Kinder/Gäste am Wand-Tablet fehlt allerdings, und eigene `.wapp`-Dateien aus dem Freundeskreis lassen sich aus Sicherheitsgründen bewusst nicht sideloaden (`catalog.ts`). Demo-Tests laufen spurlos in einer getrennten Demo-Session.

**Prüfszenarien:**
1. **Unverbindlich testen & verwerfen:** `Teilweise` — Spurlos für Built-in-Wapps über die externe Demo-URL, verlässt aber auf Android/PWA die App (Online-Pflicht) und fehlt für `.wapp`-Pakete.
2. **Design an der Wand beurteilen:** `Teilweise` — Interaktive Miniatur im Detail hilft, aber für den echten Wand-Eindruck muss man fest installieren, aktivieren und bei Nichtgefallen manuell zurückstellen.
3. **Ungenutzte Wapp aufräumen:** `Trifft` — Schnell über Filter „Installiert“ gefunden und mit Rückfrage entfernt (bei `.wapp`-Paketen Datenverbleib präzisieren).
4. **Fremde Erweiterung prüfen:** `Teilweise` — Für gebündelte Community-Pakete sind Berechtigungen & Sandbox sehr klar; direktes Einspielen einer selbst geteilten Erweiterung aus dem Freundeskreis existiert bewusst nicht, und die Herkunft ist auf Karten nicht sofort erkennbar.

**Positive Überraschungen:**
- **Live-Widget-Vorschau mit Beispieldaten (`WidgetPreview` in `WappDetail.tsx`):** `Übernehmen` — Macht den späteren Dashboard-Nutzen sofort greifbar.
- **Interaktive Design-Miniatur mit Hell/Dunkel- & Akzent-Umschalter (`DesignPreview`):** `Übernehmen` — Sinnvoller Vorab-Check direkt im Detail.
- **Warn-Hinweis bei fehlenden Wapp-Berechtigungen (`MiniAppsTab.tsx`):** `Übernehmen` — Erklärt eingeschränkte Funktionen sofort und verlinkt direkt in den Store.
- **QR-Code zum Teilen öffentlicher Web-Vorschauen (`StoreShare` / `DesignShare`):** `Behalten (optional)` — Dezenter Mehrwert im eingeklappten Bereich.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Temporären Vollbild-Testmodus für Designs ergänzen (z. B. schwebende „Übernehmen / Zurück“-Leiste) und für Wapps klären, ob ein schneller In-App-Test ohne App-Wechsel möglich ist.
2. **`Mittel`:** Herkunft („Offiziell“ vs. „Community“) sichtbar an Karte und Detail-Kopf ausweisen, Online-/Offline-Hinweis bei Wapps ergänzen und `removePackageNote` ehrlich zum Datenverbleib formulieren.
3. **`Niedrig`:** In `specs/personas/store.md` die bewusste Sicherheitsgrenze festhalten (nur geprüfte Store-Pakete statt unkontrolliertem Datei-Sideloading) und optionalen Kinderschutz im Verbund mit den Einstellungen abwägen.

---

### Einstellungen (`settings`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Die Einstellungen wirken überraschend aufgeräumt: klare Alltags-Gruppen, Suchfeld, konsequente Master-Toggles, Vorlagen und direkte Übernahme ohne Speicher-Hürden (im Live-Probe 34 Navigationseinträge bei 25 aktiven Modulen, ohne Überlauf). Schwächen liegen beim fehlenden Schutz kritischer Eingriffe am gemeinsamen Wand-Tablet, fehlender Anzeige der letzten Datensicherung, unklarem Geltungsbereich bei aktivem Sync sowie spürbarem Technik-Jargon bei Sync und Kalender-Quellen.

**Kern-Erwartungen:**
- **Klare Struktur nach Alltagsthemen:** `Trifft` — Vier klare Gruppen (`Inhalte`, `Aussehen & Klang`, `Gerät & Daten`, `Wapps`), Live-Suche über Titel & Beschreibungen sowie eine saubere 2-stufige Mobil-Navigation (`SettingsPanel.tsx`).
- **Sinnvolle Voreinstellungen:** `Trifft` — Master-Toggles und kaskadierende Unteroptionen (`SoundsTab`, `VoiceTab`, `CalendarsTab`, `GamesSettingsPlugin`, `PowerSavingGroup`) halten den Normalbetrieb schlank.
- **Klarer Geltungsbereich:** `Teilweise` — Einzelne Hinweise existieren (z. B. beim Geräte-Profil in `DeviceTab.tsx` oder den Ausschlüssen in `FamilyConnection.tsx`), aber es fehlt eine einheitliche, sofort sichtbare Kennzeichnung (`Haushalt` vs. `Dieses Gerät` vs. `Person`) über alle Tabs.
- **Ehrlicher Status & Sicherheitsnetze:** `Teilweise` — Sync-Status, Rollen und Konflikte sind klar sichtbar (`FamilyConnection.tsx`), und Löschen/Reset/Import verlangen `ConfirmDialog` mit Konsequenz-Text (`BackupTab.tsx`). **Lücke:** Es gibt keine Anzeige, wann zuletzt ein Backup erstellt wurde (Zeitstempel wird nicht gespeichert).
- **Kein doppeltes Pflegen:** `Teilweise` — Personen werden zentral in `FamilyTab.tsx` verwaltet und beim Entfernen sauber überall bereinigt (`store.tsx`). Ein zentraler Haushaltsname fehlt jedoch, und einzelne Themen verteilen sich ungünstig (z. B. „Ruhezeit“ unter `Töne`, „In Ruhezeit abschalten“ unter `Wapps → Android`; Geräte-Profil sowohl in `DeviceTab` als auch in `FamilyConnection`).

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Experten-Cockpit:** `Grenzwertig` — Während Basis-Tabs sehr zugänglich sind, tauchen in `FamilyConnection.tsx` („Firebase-Projekt“, „JSON-Datei“, `--cloud-admin`, `--cloud-compact`, „Epoche“, „Löschmarkierungen“) und `CalendarsTab.tsx` („Cloudflare Worker“, „CalDAV / VTODO / CardDAV“) teils deutliche Entwickler-/Admin-Begriffe auf.
- **Kein Cloud-Zwang:** `Eingehalten` — Vollständiger Lokalbetrieb ohne Konto und ohne lästige Sync-Fehlermeldungen („Lokal · Nicht verbunden“).
- **Keine stillen Überraschungen:** `Eingehalten` — Backup-Import warnt klar vor dem Überschreiben (`confirmImport`); Sync-Beitritt warnt vor dem Ersetzen lokaler Daten (`guestResetTitle`) und bietet direkt vorab einen Backup-Knopf plus Konflikt-Vorschau (`firstSync`).
- **Keine zerstückelte Bedienung:** `Eingehalten` — Fast alle Schalter wirken sofort; nur API-Keys und Proxy-URL haben bewusst „Speichern & testen“ mit Ungespeichert-Schutz (`discardKey`).

**Geräteperspektive, Vertrauen & Diskretion:**
Am Tablet bleiben Navigation und Inhalt ruhig nebeneinander, am Smartphone schaltet `SettingsPanel` (`useIsPhone(760)`) sauber auf Übersicht + Detail mit Android-Back. Geheimnisse sind gut geschützt: API-Keys, Proxy-Key und DAV-Passwörter liegen in Passwort-Feldern und werden nie ins Backup exportiert; ICS-Links zeigen nur den Hostnamen (`hostOf`), und Einladungs-QRs laufen nach 10 Minuten ab. **Wichtige Vertrauens-Lücke:** Am öffentlich zugänglichen Wand-Tablet gibt es keinen optionalen PIN-/Verwalter-Schutz für destruktive Aktionen (`App zurücksetzen`, `Backup importieren`, `Person entfernen`, `Sync trennen`) – ein simpler `ConfirmDialog` genügt dort im Familienalltag nicht immer.

**Prüfszenarien:**
1. **Neues Haushaltsmitglied anlegen:** `Trifft` — In `FamilyTab.tsx` mit wenigen Tipps erstellt und sofort in allen Wapps auswählbar.
2. **Backup erstellen und wiederherstellen:** `Trifft` — Export (`.json`) und Import mit klarer Überschreib-Warnung (Personen- und Kalenderanzahl) funktionieren sauber; lediglich die Anzeige „Letzte Sicherung am …“ fehlt.
3. **Gezielte Wapp-Option finden:** `Trifft` — Per Suche, Wapp-Gruppe oder direkt über das Zahnrad der jeweiligen Wapp schnell gefunden und sofort wirksam.
4. **Sync-Status prüfen & Gerät koppeln:** `Teilweise` — Status, QR-Kopplung und Vergleichscode funktionieren sicher ohne offenbleibende Zugangsdaten, aber die Texte enthalten teils unnötigen Technik-Jargon (Firebase, Epoche, Terminal-Befehle).

**Positive Überraschungen:**
- **Haushalts-Vorlagen (`TemplatesTab.tsx`) & Einrichtungs-Assistent (`OnboardingWizard.tsx`):** `Übernehmen` — Perfekt für die 10-Minuten-Ersteinrichtung ohne Datenverlust beim Wechseln.
- **Einstellungs-Suche (`settings-search` in `SettingsPanel.tsx`):** `Übernehmen` — Findet bei vielen aktiven Wapps sofort den passenden Bereich.
- **Geräte-Profil („Wem gehört dieses Gerät?“ in `DeviceTab.tsx`):** `Übernehmen` — Elegante Brücke zwischen gemeinsamem Wand-Tablet und privatem Smartphone.
- **Zahnrad-Direktsprung aus jeder Wapp:** `Übernehmen` — Spart spürbar Klicks im Alltag.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Optionalen Verwalter-/Kinderschutz (z. B. PIN) für kritische Eingriffe (`App zurücksetzen`, `Backup importieren`, `Sync trennen`, `Person entfernen`) am Wand-Tablet prüfen.
2. **`Mittel`:** Zeitstempel der letzten Sicherung speichern und in `BackupTab.tsx` anzeigen; Geltungsbereich (`Haushalt` vs. `Dieses Gerät`) klarer visuell auszeichnen.
3. **`Mittel`:** Technik-Vokabular in `FamilyConnection.tsx` und `CalendarsTab.tsx` weiter alltagssprachlich glätten und Admin-Details strikter hinter „Erweitert“ kapseln.

---

## Detail-Audits · Optionale Wapps

### Pinnwand (`pinboard`)

**Gesamturteil:** `Stark` — Die Pinnwand trifft das Kühlschrankmagnet-Gefühl auf dem Wand-Tablet wie auf dem Smartphone hervorragend: Zettel entstehen in Sekunden, sind aus Armeslänge lesbar, und die strukturierten Dauer-Merkhilfen mit Sichtschutz übertreffen die Erwartungen. Zwei konkrete Lücken trüben den Alltag: Aktive Zettel zeigen weder Autor noch Erstellungsdatum, und beim Löschen dauerhafter Merkhilfen fehlt ein Bestätigungs- oder Wiederherstellungsschutz.

**Kern-Erwartungen:**
- **Minimaler Aufwand:** `Trifft` — `+ Neuer Zettel` fokussiert sofort das Textfeld (`PinboardNoteEditor.tsx`), Enter speichert ohne Pflichtfelder oder Ordnerwahl.
- **Sofortige Lesbarkeit:** `Trifft` — Personen-Farbtönung (`noteStyle`), skalierbare Karten mit automatischer Schriftanpassung (`Note.tsx`) und kompaktes `PinboardWidget` mit Direkt-Abhaken.
- **Dauerhaftes von Flüchtigem trennen:** `Trifft` — Saubere Trennung zwischen aktiver Zettelfläche (`Aktiv`) und 4 dauerhaften Referenz-Tabs (`Größen & Maße`, `Codes & PINs`, `Haus & Technik`, `Sonstiges` via `pinboardFacts` mit eigener Suche).
- **Nachvollziehbarer Kontext (Wer & wie aktuell):** `Lücke` — `PinboardNote` kennt nur `memberIds` („Für wen?“), aber **keinen Urheber (`authorId`)**, und das gespeicherte `createdAt` wird auf Zetteln nirgends angezeigt. Alte und heutige Zettel ohne Fälligkeitsdatum sind visuell nicht unterscheidbar.
- **Gemeinsames Bearbeiten:** `Trifft` — Jeder kann Zettel öffnen, ergänzen, abhaken (`useCheckOff` + Undo) oder entfernen; Family Sync synchronisiert Notizen und Facts zuverlässig.
- **Sanfte Ordnung statt Chaos:** `Trifft` — Farbkodierung, Fälligkeits-Pills, `Aufräumen`-Button (`tidy()` mit Undo) und separates `Verlauf`-Modal (`HistoryModal.tsx`).

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Wissensmanagement-Wiki:** `Eingehalten` — Selbst die Dauer-Infos sind schlichte Titel-Wert-Notiz-Karten ohne Hierarchien oder Formatierungsballast.
- **Kein Projekt- oder Aufgabenmanager:** `Grenzwertig` — Bewusst flach ohne Teilaufgaben, trägt aber noch sichtbare To-do-Reste: Fälligkeitsdatum, Überfälligkeits-Rot, optionale Morgen-Erinnerung mit Ansage (`remindMorning` → `EventReminders`) und Wording „offene Aufgaben“ im Widget (`dashboard.openTasks`).
- **Kein Echtzeit-Messenger:** `Eingehalten` — Keine Chat-Chronik oder Benachrichtigungsflut.
- **Keine Endlos-Zeichenfläche:** `Grenzwertig` — Freie 2D-Fläche mit Drag & Pinch-Resize (`Canvas.tsx`), aber horizontal auf die Viewport-Breite begrenzt (`fitPosition`) und per `tidy()` jederzeit ordbar; nur vertikal können weit nach unten gezogene Zettel aus dem Sichtfeld scrollen.
- **Kein Archiv-Friedhof:** `Eingehalten` — Erledigtes liegt getrennt im `Verlauf`-Modal mit gesicherter „Alle löschen“-Aktion (`ConfirmDialog`).

**Geräteperspektive, Vertrauen & Diskretion:**
Herausragend gelöst ist die Geräteperspektive: Jede Displayklasse (`wide`, `portrait`, `phone` in `layout.ts`) hält eigene lokale Zettelpositionen (`boards`), sodass Family Sync Inhalte abgleicht, ohne das Wand-Tablet-Layout vom Smartphone aus zu zerschießen; alle Gesten haben Tastatur-/Button-Alternativen. Diskretion auf dem Flur-Tablet wird bei Dauer-Infos klug durch optionale Maskierung (`masked: true`, `••••••`) unterstützt, wobei maskierte Werte sogar aus der Suche ausgeschlossen sind. Bei der Fehlertoleranz gibt es jedoch ein Gefälle: Aktive Zettel sind doppelt abgesichert (Undo-Toast + `Verlauf`-Modal), während gelöschte Dauer-Infos (`FactEditor`) ohne `ConfirmDialog` und ohne Verlauf nach Ablauf des 5,2-s-Undo-Toasts unwiederbringlich weg sind.

**Prüfszenarien:**
1. **Schnellnotiz unter Zeitdruck:** `Trifft` — In wenigen Sekunden erfasst, sofort lesbar platziert und per sanfter Animation hervorgehoben (`reveal`).
2. **Dauer-Hinweis vs. Tageszettel:** `Trifft` — Dauer-Infos bleiben in den Referenz-Tabs dauerhaft getrennt und auffindbar; Tageszettel lassen sich per 1 Tipp abnehmen.
3. **Unterwegs abrufen und ergänzen:** `Trifft` — Mobil per Sync abrufbar und direkt im bestehenden Zettel aktualisierbar, ohne Duplikate.
4. **Versehentliches Entfernen abfangen:** `Teilweise` — Bei aktiven Zetteln sehr gut (Undo-Toast + `Verlauf`-Modal); bei dauerhaften `Facts` fehlt eine Löschbestätigung oder ein Papierkorb nach Ablauf des 5,2-s-Toasts.

**Positive Überraschungen:**
- **Frei bewegliche & skalierbare Zettelfläche mit gerätelokalen Layouts & „Aufräumen“:** `Übernehmen` — Echte Magnettafel-Qualität am Wand-Tablet ohne Chaos-Risiko (Persona entsprechend schärfen).
- **Strukturierte Dauer-Merkhilfen (`pinboardFacts`) mit Sichtschutz (`••••••`) & Suche:** `Übernehmen` — Ideales Zuhause für Größen, Hausdaten und geteilte Codes.
- **Optionale Fälligkeit & Kalender-Brücke:** `Behalten (optional)` — Praktisch als leichte Brücke, solange sie optional bleibt.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Löschschutz für Dauer-Infos (`FactEditor`) nachrüsten — mindestens `<ConfirmDialog>` vor dem endgültigen Löschen (analog zu `clearDone`), idealerweise optionaler Schutz/Sperre für wichtige Hausinfos.
2. **`Mittel`:** Aktualität & Urheberschaft sichtbar machen — dezenten Zeitstempel (z. B. „Heute“ / „vor 3 T.“) aus `createdAt` und optionales `authorId` (vorbelegt mit `deviceMemberId`) auf Zetteln anzeigen.
3. **`Niedrig`:** Wording-Reste der früheren To-do-Metapher (z. B. „offene Aufgaben“ im `PinboardWidget`) auf Pinnwand-Zettel vereinheitlichen und die Persona um freie Zettel-Platzierung & Merkhilfen ergänzen.

---

### Vorsorge (`prepping`)

> **Nachtrag 2026-12-31:** Die Wapp ist neu aufgebaut (Durchhalten, Im Ernstfall, Probealarm). Persönliche Notfallkontakte bleiben bewusst draußen. Nach dem Übernehmen gekaufter Vorräte lässt sich jetzt gleich das neue MHD eintragen. Die Punkte unten beschreiben den Stand davor.

**Gesamturteil:** `Stark` — Die Vorsorge-Wapp überzeugt mit einem wohltuend nüchternen, an BBK-Empfehlungen orientierten Konzept ohne Panikmache: 18 Themen-Slots, Lagerort-Ansicht, Ablauf-Rotation, Einkaufslisten-Rückfluss und 6 komplett offline nutzbare Notfall-Leitfäden greifen nahtlos ineinander. Eine konkrete Hauptlücke trübt jedoch den Ernstfall-Check: Persönliche Notfallkontakte (Nachbarn, Angehörige, Hausarzt, Versorger) existieren zwar im Datenmodell, lassen sich aber nirgends anzeigen oder pflegen.

**Kern-Erwartungen:**
- **Haushaltsgerechte Orientierung:** `Teilweise` — Ziel-Tage (3/7/10/14d) und Haushaltsgröße berechnen den Trinkwasser-Richtwert (`2 L × Personen × Tage`) automatisch; 18 BBK-Slots geben klare Struktur. Für Lebensmittel/Hygiene gibt es jedoch keine personenbasierten Richtwerte, und besondere Bedarfe (Kinder/Babys, chronische Medikamente, Haustiere) haben keine eigenen Schalter/Vorlagen (die Kategorie `familyCare` fehlt sogar in `CUSTOM_SLOT_CATEGORIES` in `PreppingModule.tsx`).
- **Klarer Soll-Ist-Überblick:** `Trifft` — Drei sachliche KPI-Karten (Wasser inkl. Tage-Reichweite, Checkliste, Handlungsbedarf) plus Gliederung nach 5 BBK-Themengruppen, Lagerort oder Aufmerksamkeit.
- **Funktionierende Rotation gegen Verschwendung:** `Trifft` — Ablauf-Vorwarnzeit (`14/30/60d`), eigene `Aufmerksamkeit`-Ansicht, direkte `Rotieren`-Aktion, optionale Kalender-Ablaufdaten und `PreppingWidget`-Hinweise. Einzig beim Einbuchen gekaufter Artikel (`boughtBanner`) wird noch nicht direkt nach dem neuen Ablaufdatum gefragt.
- **Praktisches Notfallwissen fürs Haus:** `Teilweise` — Haus-Orte (Wasserhahn, Sicherungskasten, Gas, Feuerlöscher, Erste Hilfe, Dokumentenmappe, Treffpunkte, Radiosender) und 6 abhakbare Offline-Szenarien (`PreppingDialogs.tsx`) sind erstklassig. **Klare Lücke:** `plan.contacts` (`PrepEmergencyPlan.contacts` in `src/lib/prepping.ts`) ist vollständig im Store & Sync vorhanden, aber **weder in der Übersicht noch im `HouseLocationsDialog` sichtbar oder bearbeitbar** (nur statisch 112/110/116 117).
- **Volle Offline-Verfügbarkeit:** `Trifft` — Sämtliche Bestände, Haus-Infos und alle 6 Szenario-Leitfäden liegen lokal vor; optionale Online-Dienste (NINA, OpenFoodFacts) fallen sauber mit klarer Offline-/Stand-Anzeige zurück.
- **Schnelle Bestandspflege:** `Trifft` — Direkte `−`/`+`-Stepper an jeder Vorratskarte (bei großen Wasserbeständen sogar in 6-L-Schritten) und 1-Tipp-Übergabe an den Einkauf.

**Ausdrückliche Nicht-Erwartungen:**
- **Keine Panikmache oder Endzeit-Kultur:** `Eingehalten` — Sachlicher Bevölkerungsschutz-Ton ohne Survival-/Bunker-Rhetorik.
- **Kein täglicher Kühlschrank-Inventarmanager:** `Eingehalten` — Klar auf Vorrat, Ausrüstung und Lagerorte beschränkt.
- **Keine grammgenaue Nährwert-Buchhaltung:** `Eingehalten` — Kein Kalorien- oder Makro-Zwang.
- **Kein Zwang zu Online-Barcode-Datenbanken:** `Eingehalten` — OpenFoodFacts-Scan ist rein optional; manuelle Pflege geht immer offline.
- **Kein künstlicher Perfektionsdruck:** `Eingehalten` — Keine entmutigenden „Nur 62 % sicher!“-Warnungen, sondern nüchterne Fortschritts- und Mengenwerte.

**Geräteperspektive, Vertrauen & Diskretion:**
Auf dem Wand-Tablet liefert das 2-Spalten-Dashboard einen ruhigen, im Ernstfall aus Armeslänge sofort nutzbaren Überblick; auf dem Smartphone brillieren die Lagerort-Ansicht im Keller und der optionale Barcode-Scan. Diskretion ist sehr vernünftig gelöst (Ablageort-Verweise statt sensibler Nummern oder Codes; ein knapper Hinweis an freien Notizen gegen sensible Verstecke wie Bargeldorte wäre noch das i-Tüpfelchen). Backup und Family Sync (`createPreppingAdapter`) sind integriert; ein kleines Sync-Risiko besteht darin, dass `checkedIds`, `slotNotes`, `scenarioChecked` und `plan` gemeinsam in einem Record (`state:meta`) liegen und parallele Offline-Änderungen verschiedener Geräte sich dort gegenseitig überschreiben können.

**Prüfszenarien:**
1. **Erste Bestandsaufnahme ohne Überforderung:** `Trifft` — Klarer Einstieg über 18 BBK-Slots und automatisches Wasser-Ziel (kleiner Komfortpunkt: Ziel-Tage/Personenzahl lassen sich nur in den Einstellungen statt direkt beim Start anpassen).
2. **Rotation vor Ablauf:** `Trifft` — Bald ablaufende Artikel erscheinen rechtzeitig in Widget und `Aufmerksamkeit`, lassen sich per `Rotieren` aktualisieren und direkt nachkaufen.
3. **Schnelle Entnahme im Alltag:** `Trifft` — Per `−`-Stepper sofort angepasst; entstehende Lücke erscheint direkt in `Aufmerksamkeit` und im Nachkauf-Dialog (`RestockShoppingModal`).
4. **Strom- und Netzausfall-Probe:** `Teilweise` — Hauptwasserhahn, Sicherungskasten und Stromausfall-Checkliste sind komplett offline sofort lesbar; **persönliche Notfallkontakte** (Nachbarn, Angehörige, Hausarzt, Störungsdienst) fehlen jedoch in der UI.

**Positive Überraschungen:**
- **Einkaufslisten-Brücke mit „Gekauft“-Rückfluss (`RestockShoppingModal` + `boughtBanner`):** `Übernehmen` — Schließt den Kreis vom Vorrat über den Einkauf zurück ins Regal.
- **6 abhakbare Offline-Szenario-Leitfäden (`SCENARIO_SEEDS`) mit Tricks & Warnungen:** `Übernehmen` — Sehr hoher praktischer Nutzwert im Ernstfall.
- **Lagerort-Ansicht (`Keller`, `Vorratsschrank`, `Rucksack` …):** `Übernehmen` — Perfekt für die reale Bestandsaufnahme vor dem Regal.
- **Optionale BBK/NINA-Warnungen (Master-Toggle aus) & optionaler Barcode-Scan:** `Behalten (optional)` — Sinnvolle Extras ohne Offline-Abhängigkeit.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** UI für das bereits vorhandene Datenfeld `plan.contacts` (persönliche Notfallkontakte) in `PreppingModule` und `HouseLocationsDialog` umsetzen, damit im Offline-Ernstfall Nachbarn, Angehörige, Hausarzt & Versorger griffbereit sind.
2. **`Mittel`:** Beim Einbuchen gekaufter Artikel im `boughtBanner` optional direkt ein neues Ablaufdatum erfassen lassen; `familyCare` in `CUSTOM_SLOT_CATEGORIES` freigeben und optionalen Haustier-/Medikamenten-Hinweis ergänzen.
3. **`Niedrig`:** `state:meta` im Sync-Adapter perspektivisch feingranularer splitten (z. B. `plan` getrennt von `checkedIds`/`scenarioChecked`), um parallele Offline-Änderungen konfliktfrei zu halten; Persona um Einkaufs-Rückfluss, Lagerort-Ansicht und Szenarien ergänzen.

---

### Müll (`waste`)

**Gesamturteil:** `Stark (mit klarer Regel-Verletzung)` — Mit plastischen Tonnen-Grafiken, Fokus-Karussell, Ein-Tipp-„Rausgestellt“-Status, Feiertags-Verschiebung und Live-ICS-Abo trifft die Wapp den Alltag fast perfekt. Einzig eine folgenschwere Voreinstellung trübt das Bild deutlich: Mülltermine fluten ab Werk den Familienkalender, und wer das abschaltet, verliert in den Einstellungen und im Web die Vorabend-Erinnerung.

**Kern-Erwartungen:**
- **Eindeutige Sofort-Antwort:** `Trifft` — Fokus-Karussell (`WasteCarousel`), Seitenleiste und `WasteWidget` zeigen sofort Tonnenart, vertraute reale Tonnenfarbe (inkl. zweifarbigem Deckel), Datum und klaren Countdown („Heute“, „Morgen“, „In 3 Tagen“).
- **Realistische Abfuhrmuster:** `Teilweise` — Wöchentlich, 14-tägig, 4-wöchentlich, monatlich, Einzeltermine (`dates`), einmalige Feiertagsverschiebungen (`ShiftDialog` + Undo) sowie `.ics`-Import und Live-ICS-Abo sitzen sehr gut. Es fehlen jedoch **saisonale Rhythmuswechsel** (z. B. Sommer-/Winter-Biotonne) und eine UI-Option zum einmaligen **Auslassen/Absagen** (obwohl `overrides[ymd] = null` im Datenmodell bereits existiert).
- **Status „Rausgestellt“ pro Termin:** `Trifft` — Pro Tonne und Termin im Karussell wie direkt im Dashboard-Widget per 1 Tipp quittierbar (`canMarkWaste` 0–2 Tage vorab), mit sauberem automatischem Reset nach der Abholung und Synchronisierung über `putout:`-Records.
- **Praxisnahe Erinnerungszeit:** `Teilweise` — Standard ist praxisnahe `19:00` Uhr am Vorabend (`remindTime`), aber die Erinnerung hängt im Web/PWA und im Einstellungs-UI (`HouseholdPlugins.tsx`) untrennbar an `showInCalendar: true`. Unter Android (`localNotifications.ts`) wiederum wird `remindEveningBefore: false` nicht ausgewertet.
- **Vorausschau auf die nächsten Wochen:** `Trifft` — 35-Tage-Vorschau inkl. weiter entfernter Sondertermine (`wasteDays`) plus vollständige Monatsansicht (`tab === 'month'`).

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Zwang zu Entsorger-Portalen:** `Eingehalten` — Komplett eigenständig mit Quick-Start-Set und manuellen Rhythmen nutzbar; ICS ist rein optional.
- **Kein Mülltrennungs-Lexikon / keine Öko-Statistik:** `Eingehalten` — Keinerlei Trenn-Ratgeber, Gewichts- oder CO₂-Ballast.
- **Keine Gamification oder Strafpunkte:** `Eingehalten` — Sachliche Routine ohne Punkte oder Ranglisten.
- **Kein Zuspammen des Familienkalenders:** `Verletzt` — `defaultWasteSettings()` setzt `showInCalendar: true` ab Werk (`src/lib/waste.ts:137`), sodass jede Leerung sofort ganztägige Termine plus Vorabend-Termine in den Familienkalender schreibt. Schaltet man dies ab, verschwinden in den Einstellungen auch die Vorabend-Erinnerungsoptionen.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Flur-Tablet glänzt die ruhige Fokus-Ansicht mit großformatigen Tonnen und 1-Tipp-Quittierung; am Smartphone greift die mobile Seitenleiste/Dialog-Liste samt OS-Vorabend-Benachrichtigung (Android). Hervorragende Fehlertoleranz: Strukturänderungen (Tonnen anlegen/bearbeiten/löschen) liegen geschützt im separaten „Tonnen“-Dialog mit `<ConfirmDialog>`, Verschieben bietet Undo. Datensparsamkeit ist vorbildlich (kein Standort-Tracking, keine Adressdaten; `bins` und `putOut` laufen über Family Sync, `icsUrl` bleibt lokal).

**Prüfszenarien:**
1. **Vorabend-Routine zu zweit:** `Trifft` — Sofort erkennbar, mit 1 Tipp im Widget oder Modul quittierbar und über Family Sync direkt beim Partner als „Rausgestellt“ sichtbar.
2. **Einmalige Feiertagsverschiebung:** `Trifft` — Über `•••` → `ShiftDialog` verschiebt sich exakt dieser eine Termin inkl. Undo und Badge (`shiftedFrom`), alle Folgewochen bleiben stabil.
3. **Neuen Jahresplan übernehmen:** `Trifft` — Über `.ics`-Datei-Import oder Live-ICS-Abo mit transparenter Vorschau-Zuordnung (`ImportDialog`) in unter einer Minute erledigt und in der Monatsansicht direkt prüfbar.
4. **Sonderabholung im Blick:** `Trifft` — Über Tonnentyp `Sperrmüll`/`Grünschnitt` mit `dates` sauber anlegbar; erscheint rechtzeitig (auch >35 Tage voraus) und verschwindet nach dem Termin.

**Positive Überraschungen:**
- **Plastische, zweifarbige Tonnen-Illustrationen (`WasteBinSvg`) & Tonnen-Designer:** `Übernehmen` — Deckel-/Korpusfarbe und Emblem bilden echte kommunale Tonnen sofort erkennbar ab (großer Gewinn für Kinder & Großeltern).
- **Live-ICS-Abo mit 12h-Hintergrund-Sync & sicherer Konflikt-Prüfung (`syncWasteFromIcs`):** `Übernehmen` — Erspart sogar den manuellen Jahreswechsel-Import, ohne bestehende Regeln still zu überschreiben.
- **Eigene Monatsansicht innerhalb der Müll-Wapp:** `Behalten (optional)` — Bietet die volle Jahres-/Monatsprüfung, ohne den Familienkalender belasten zu müssen.
- **Optionale Personenzuordnung (`assignMembers`, standardmäßig aus):** `Behalten (optional)` — Sauber über Master-Toggle für Haushalte mit festem Tonnendienst.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** `showInCalendar` in `defaultWasteSettings()` auf **`false`** setzen (Opt-in statt Default-Spam) und die **Vorabend-Erinnerung (`remindEveningBefore` / `remindTime`) vollständig von `showInCalendar` entkoppeln** (sowohl im Einstellungs-UI als auch für Web/PWA-Banner und Android-Benachrichtigungen).
2. **`Mittel`:** Einmaliges **„Termin auslassen“** (`overrides[ymd] = null`) im `ShiftDialog` freischalten sowie bei Bedarf einen optionalen **saisonalen Rhythmuswechsel** (Sommer/Winter) für Biotonnen prüfen.
3. **`Niedrig`:** Persona um die plastische Tonnen-Darstellung und das optionale Live-ICS-Abo ergänzen.

---

### Abfahrten (`departures`)

**Gesamturteil:** `Stark im Kern, Scope-Drift` — Als ÖPNV-Abfahrtstafel liefert die Wapp fast genau das gewünschte Erlebnis: klare „In X Min. losgehen“-Anzeige, realistische Fußweg-Filterung, freie Echtzeitdaten ohne API-Key-Zwang und vorbildliches Offline-/Stale-Verhalten. Gleichzeitig ist rund um den Kern ein ausgewachsener Tür-zu-Tür-Routenplaner für Auto, Fahrrad und ÖPNV samt interaktiven Leaflet-Karten und TomTom-/Google-API-Keys gewachsen, der klar gegen die Nicht-Erwartungen der blinden Persona steht.

**Kern-Erwartungen:**
- **Sofortige Lesbarkeit im Vorbeigehen:** `Trifft` — Die hervorgehobene Leit-Zeile (`dep-lead`) zeigt „In X Min. losgehen“, „Los um HH:MM“, Linie und Richtung groß und gut lesbar; das Dashboard-Widget bringt den nächsten erreichbaren Anschluss direkt auf den Startbildschirm.
- **Ehrliche Echtzeit-Daten:** `Trifft` — Transitous (`transitous.ts`) liefert Live-Daten ohne Konto/Key; `departureTime()` kennzeichnet Verspätungen (`+N`), `Echtzeit` und reine `Plan`-Zeiten transparent.
- **Konzentration auf das Wesentliche:** `Trifft` — Mehrere Stammhaltestellen mit eigenem Namen, Fußweg (`walkMin`), Verkehrsmittel-, Linien-, Richtungs- und Personenfilter; unerreichbare Abfahrten werden als `missed` abgesetzt und nicht mehr als erste Empfehlung gezeigt. (Kleine Einschränkung: Dieselbe Haltestelle lässt sich nicht zweimal für zwei unterschiedliche Richtungen anlegen, da `isDuplicate` in `StopEditor.tsx` identische `stop.id` blockiert.)
- **Unübersehbare Störungsklarheit:** `Teilweise` — Ausfälle stechen rot und fett hervor (`st-cancelled`) und erscheinen auch im Widget als Warnung. Spürbare **Verspätungen** (`+8`) werden auf der Haltestellen-Tafel jedoch nur als normaler kleiner Text im Untertitel gerendert – ohne Warnfarbe oder Badge (obwohl `.dep-delay.late` im CSS existiert, wird es in `StopCard` nicht genutzt).
- **Einfache Einrichtung ohne Fachjargon:** `Trifft` — Normale Namenssuche über Transitous sowie „In der Nähe“ (mit cleverem Fallback auf den Wetter-Ort bei verweigertem GPS); keinerlei technische Haltestellen-IDs nötig.
- **Verlässlicher Dauerbetrieb:** `Trifft` — `useDepartureFeed` aktualisiert selbstständig alle 60 Sekunden, reagiert sofort auf `visibilitychange` und `online`, und blendet veraltete Daten konsequent aus (`stale: true`), statt eingefrorene Countdown-Werte stehen zu lassen.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Tür-zu-Tür-Routenplaner:** `Verletzt` — `DeparturesModule` bietet gleichberechtigt gespeicherte **Pendelrouten** (`RouteEditor.tsx`, `RouteCard`) für ÖPNV-Umsteigeverbindungen (`v6/plan`), Auto und Fahrrad inkl. eingebetteter Mini-Karten (`RouteMiniMap`), interaktivem Leaflet-Kartenmodal (`RouteMapModal.tsx` mit Zoom, Fußweg-Etappen und Google-Maps-Link) sowie zwei zusätzlichen Dashboard-Widgets (`RoutesWidget`, `RouteMapWidget`).
- **Kein Ticket- oder Mobilitätsshop:** `Eingehalten` — Keine Tarife, Tickets oder Sharing-Angebote.
- **Kein Fernreise-Portal:** `Eingehalten` — Keine Reisebuchung, Wagenreihung oder Sparpreissuche.
- **Keine ungefilterte Datenflut:** `Eingehalten` — Gute Filter und Deckelung auf 10 Zeilen pro Tafel.
- **Keine Experten-Konfiguration:** `Grenzwertig` — Für ÖPNV-Abfahrten ist null Expertenwissen nötig. Öffnet man jedoch die Einstellungen der Wapp (`DeparturesSettingsPlugin`), bestehen diese fast ausschließlich aus Auto-Verkehrsanbietern (`OSRM` / `TomTom` / `Google`), API-Key-Eingabefeldern und Kartenstil-Auswahl (`MapStylePicker`).

**Geräteperspektive, Vertrauen & Diskretion:**
Herausragend zuverlässig im Dauerbetrieb: Bei WLAN-Ausfall oder veraltetem Cache (`> Intervall + 30 s`) ersetzt `feedNotice` die Countdown-Zeilen ehrlich durch einen Offline-/Aktualitätshinweis und fängt sich bei Netzrückkehr automatisch. Standortzugriff erfolgt datensparsam nur auf ausdrücklichen Klick („In der Nähe“) ohne Hintergrund-Tracking. Haltestellen, Routen und Heimatort werden sauber über `createDeparturesAdapter()` synchronisiert, während Verkehrs-API-Keys strikt lokal bleiben. Auf dem Wand-Tablet ist das Löschen durch `ConfirmDialog` geschützt, das Bearbeiten (`✎`) liegt allerdings offen an jeder Karte.

**Prüfszenarien:**
1. **Zwei-Sekunden-Flur-Check:** `Trifft` — Nächste erreichbare Linie, Richtung und „In X Min. losgehen“ stehen im Widget wie in `dep-lead` sofort im Blick; lediglich stärkere Verspätungen dürften visuell klarer herausstechen.
2. **Realistischer Fußweg:** `Trifft` — Bei 5 Min. Fußweg wird ein Bus in 2 Min. als `Verpasst` abgesetzt, während der Bus in 12 Min. direkt als „In 7 Min. losgehen“ an die Spitze rückt.
3. **Kurzfristiger Ausfall:** `Trifft` — Gestrichene Fahrten bleiben rot markiert (`Ausgefallen`) sichtbar, während die nächste erreichbare Alternative oben als Leit-Empfehlung steht.
4. **Neue Stammhaltestelle anlegen:** `Trifft` — Suche über den Klarnamen und Richtungsfilter klappen reibungslos (solange dieselbe Station nicht schon mit anderer Richtung existiert).
5. **WLAN-Ausfall am Morgen:** `Trifft` — Keine täuschenden Alt-Minuten: `useDepartureFeed` zeigt sofort den Offline-/Stand-Hinweis und aktualisiert beim `online`-Event automatisch nach.

**Positive Überraschungen:**
- **„In X Min. losgehen“-Rechnung statt roher Abfahrtsminuten (`evaluateWalkStatus`, `leaveIn`):** `Übernehmen` — Nimmt im Flur tatsächlich das letzte Kopfrechnen ab.
- **Wetter-Ort-Fallback bei „In der Nähe“ (`StopEditor.tsx`):** `Übernehmen` — Sehr nutzerfreundlich auf Wand-Tablets ohne GPS.
- **Gespeicherte Pendelrouten inkl. Auto-/Fahrrad-Fahrzeit & Live-Staukarte (`RouteCard`, `RouteMapModal`, `RoutesWidget`, `RouteMapWidget`):** `Behalten (optional)` *(Entscheidung nötig)* — Für Pendlerhaushalte mit Auto/Umstiegen sehr stark, verändert aber klar das ursprüngliche Produktversprechen der Wapp.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch` (Produktentscheidung):** Entweder die **Persona `departures` bewusst auf „Abfahrten & Pendelstrecken“ erweitern** (und die Wapp-Einstellungen klar nach „Haltestellen“ vs. optionalem Master-Toggle „Pendelrouten & Live-Verkehr“ gliedern, damit reine ÖPNV-Nutzer keine TomTom-/Google-API-Keys sehen) – **oder** Auto-/Karten-Routing in eine eigene Wapp auslagern.
2. **`Mittel`:** **Verspätungen visuell aufwerten** (`StopCard` & `DeparturesWidget`): Spürbare Verspätungen (z. B. ab +3 Min.) mit dem bereits vorhandenen `.dep-delay.late`-Stil farblich hervorheben, nicht nur Ausfälle.
3. **`Mittel`:** **Mehrfache Anlage derselben Haltestelle** mit unterschiedlichen Richtungs-/Linienfiltern erlauben (eigene Board-ID statt `stop.id` als Primärschlüssel in `StopEditor.tsx`).
4. **`Niedrig`:** Optionales Anpinnen/Sperren gegen versehentliches Öffnen des `✎`-Editors am Flur-Tablet prüfen.

---

### Essen (`meals`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Die Wapp löst das tägliche „Was essen wir heute?“ am Wand-Tablet samt Zutaten-Übernahme in den Einkauf sehr zuverlässig und bleibt frei von Diät- oder Werbe-Ballast. Zwei zentrale Planungs-Erwartungen bleiben jedoch spürbar zurück: Es gibt keine Funktion zum Verschieben oder Tauschen geplanter Gerichte, und die Wochenansicht zeigt Titel nur für drei Tage statt der ganzen Woche.

**Kern-Erwartungen:**
- **Woche auf einen Blick:** `Teilweise` — Heute und der zeitabhängige Haupt-Slot (`prioritySlot`) stechen klar hervor; optionaler Koch (`cookMemberId`) wird angezeigt. Die 7-Tage-Leiste (`meal-days`) zeigt aber nur anonyme Punkte (`●`/`○`) und darunter maximal den gewählten Tag plus 2 Folgetage (`MealsModule.tsx`), nicht alle 7 Wochentage mit Gerichtsnamen auf einen Blick. Zudem fehlt im `MealSlotPicker` ein Eingabefeld für Slot-Notizen (`notes`), obwohl diese auf den Karten gerendert werden.
- **Reibungsfreies Eintragen:** `Teilweise` — Sowohl Freitext (`customTitle`) als auch die Wahl aus eigenen/eingebauten Gerichten funktionieren ohne Pflichtfeld-Schikanen. Bei leeren Slots öffnet `MealSlotPicker` jedoch immer zuerst den Tab „Gericht wählen“ statt direktem Freitext, und typische 1-Tipp-Einträge wie „Reste“ oder „Auswärts“ fehlen.
- **Schmerzfreies Umplanen:** `Lücke` — Es gibt weder Verschieben noch Tauschen oder Kopieren eines geplanten Essens auf einen anderen Tag/Slot (`MealsModule.tsx`, `MealSlotPicker.tsx`). Umplanen bedeutet manuelles Neuanlegen am Zieltag und anschließendes Überschreiben bzw. Entfernen am Ursprungstag.
- **Zutaten direkt weiterverwenden:** `Trifft` — `MealShopping.tsx` bündelt Zutaten der gesamten Woche oder eines einzelnen Rezepts dedupliziert, erkennt bereits gelistete Artikel (`isItemOnShoppingSink`) und erlaubt das Abwählen vorhandener Grundzutaten. *(Achtung Sync-Bug: Bei aktivem Familien-Einkauf scheitert das Übernehmen nicht-standardisierter Zutaten `ext:meals:*`, da `MealShopping` nicht auf `addNamedToShoppingSink` ausweicht; zudem wird immer Menge `1` übergeben.)*
- **Unvollständigkeit ist normal:** `Trifft` — Frühstück ist ab Werk ausgeblendet (`showBreakfast: false`); leere Slots wirken ruhig und wertungsfrei.
- **Kurzer Hinweis im Haushaltsüberblick:** `Trifft` — `MealsWidget.tsx` zeigt heutige und kommende Mahlzeiten inkl. Koch-Avatar und Direkt-Sprung in Tag/Slot.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Kalorien-, Makro- oder Diät-Tracker:** `Eingehalten` — Nur sachliche Alltags-Tags (`veggie`, `vegan`, `quick`, `kids`), keinerlei Nährwerte oder Wertungen.
- **Kein schwerfälliges Rezept-CMS:** `Grenzwertig` — Für reine Freitext-Planung ohne Hürde, aber `RecipeEditor` und `RecipeDetailModal` bilden ein ausgewachsenes Rezeptbuch (Vorbereitungs-/Kochzeit, Portionen, Kategorien, Tags, Supermarkt-Kategorien pro Zutat, Zubereitungsschritte). Zwar ist nur der Name Pflicht, die Maske wirkt fürs schnelle Merken eines Hausgerichts aber schwer.
- **Keine penible Vorrats-Buchhaltung:** `Eingehalten` — Kein Bestandsabbuchen nach dem Kochen.
- **Keine aufdringliche KI-Planung oder Rezept-Werbung:** `Eingehalten` — Der optionale Zufalls-Wochenfüller (`🎲 dinnerSuggestions`) nutzt rein lokale Rezepte mit Vorschau und Undo.
- **Kein Zwang zu externen Diensten:** `Eingehalten` — Komplett lokal/offline nutzbar; URL-Import ist rein optional.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet überzeugt die 2-Spalten-Ansicht mit hervorgehobenem Tagesgericht samt Zutatenliste, auf dem Smartphone klappt sie sauber auf eine Spalte um (`<= 780 px`). Der Zugriff ist offen und fehlertolerant: Slot-Änderungen bieten 8-s-Undo-Toast, Rezept-Löschen fragt per `<ConfirmDialog>` nach und erhält bestehende Plan-Einträge als Freitext (`withoutRecipe`), und `stale`-Prüfungen verhindern stille Konflikte. Im Familien-Sync (`meals`-Domain) werden Plan und eigene Rezepte offlinefähig abgeglichen, aber Favoriten (`favoriteIds`) bleiben gerätelokal (`toSharedMealRecords`).

**Prüfszenarien:**
1. **Sonntagsplanung samt Zutaten:** `Teilweise` — Vier Abendessen plus gefilterte Zutaten-Übernahme gelingen zügig, solange kein Familien-Einkauf Sonderzutaten abweist und man mit der 3-Tage-Sicht zurechtkommt.
2. **Orientierung im Vorbeigehen:** `Trifft` — Dashboard-Widget und Tageskarte beantworten Heute/Morgen sofort aus Armeslänge.
3. **Spontane Planänderung um 17 Uhr:** `Lücke` — Kein Verschieben/Tauschen; das Gericht muss am neuen Tag neu herausgesucht (oder als Freitext neu getippt) und heute separat durch „Brotzeit / Reste“ ersetzt werden.
4. **Lieblingsgericht wiederverwenden:** `Trifft` — Favoriten-Filter, Suche und Rezept-Forking (`⑂`) machen das Wiederverwenden und leichte Abwandeln sehr einfach.
5. **Spontankauf unterwegs einplanen:** `Trifft` — Am Smartphone schnell als Freitext am Zieltag eintragbar und über `meals`-Sync zuverlässig auf dem Wand-Tablet sichtbar.

**Positive Überraschungen:**
- **24 Starter-Rezepte inkl. Kochmodus (abhakbare Zutaten & Schritte in `RecipeDetailModal`):** `Übernehmen` — Vermeidet leeren Erststart und hilft real beim Kochen am Küchen-Tablet.
- **Rezept-Forking (`⑂ Variante`):** `Behalten (optional)` — Sehr sauber, um eigene Familien-Varianten abzuleiten, ohne Standardrezepte zu verändern.
- **Schema.org-URL-Import & Android Share-Intent (`RecipeImportDialog`):** `Behalten (optional)` — Praktischer Schnellimport eigener Web-Rezepte ohne Abo-Zwang.
- **Zufalls-Wochenfüller (`🎲`) mit Vorschau & Undo:** `Behalten (optional)` — Passt direkt zur Alltagssituation „Ideenlosigkeit vor dem Einkauf“.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Aktion **„Verschieben / Tauschen“** direkt im `MealSlotPicker` (oder auf der Tageskarte) ergänzen, damit geplante Gerichte inkl. Koch und Notizen verlustfrei auf einen anderen Tag/Slot wandern können.
2. **`Hoch`:** `MealShopping.tsx` im Familien-Einkauf-Modus auf `addNamedToShoppingSink` erweitern, damit auch Rezept-Zutaten außerhalb des Kernkatalogs (`ext:meals:*`) zuverlässig synchronisiert werden.
3. **`Mittel`:** Kompakte **7-Tage-Wochenübersicht** (alle Wochentage mit Gerichtstitel statt nur Punkten) sowie ein simples Notizfeld und Schnell-Chips („Reste“, „Auswärts“) im `MealSlotPicker` anbieten; außerdem `favoriteIds` in `toSharedMealRecords` mitsynchronisieren.
4. **`Niedrig`:** `RecipeEditor` per Progressive Disclosure verschlanken (Zeiten, Kategorie, Tags und Schritte aufklappbar) und die Persona bewusst um den Kochmodus & Starter-Katalog ergänzen.

---

### Putzplan (`cleaning`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Die Wapp trifft den sachlichen, entspannten Ton sehr gut, verhindert Überfällig-Lawinen und punktet mit transparenter Rotation samt Live-Vorschau und Personen-Spalten. Drei konkrete Alltagslücken fallen jedoch auf: Es gibt kein UI zum Pausieren oder für Abwesenheiten, der sachliche Fairness-Abgleich existiert ab Werk nicht ohne Sterne-Punkte-System, und seltene Intervalle (>30 Tage) fehlen.

**Kern-Erwartungen:**
- **Alltagsnahe Intervalle:** `Teilweise` — Feste Wochentage (`weekday`) und flexible Abstände ab letzter Erledigung (`computeNextDueDate`) funktionieren sauber und ohne doppeltes Überfällig nach Verspätung. Die Auswahl ist aber auf 5 feste Stufen (`täglich / alle 3 Tage / wöchentlich / 14-tägig / monatlich`) begrenzt – echte „alle X Tage/Wochen“-Intervalle für seltene Aufgaben (z. B. 6 Wochen, vierteljährlich) fehlen.
- **Flexible, faire Zuständigkeiten:** `Trifft` — Feste Person (`fixed`), freie Rotationsgruppe (`rotation` + `rotationOrder`) und offener Pool (`open`) sowie einmalige Übergabe (`substituteId` per Dialog oder Drag-and-Drop) funktionieren reibungslos. Lediglich ein 2-Wege-Tausch in einem Schritt fehlt (erfordert zwei einzelne Übergaben).
- **Ruhige Priorisierung statt Überforderungs-Wand:** `Trifft` — 2-Spalten-Aufteilung (Überfällig/Heute vs. Woche/Später), ruhiger „Alles erledigt“-Banner, eingeklappte Karten und sanfte Überfällig-Optik vermeiden Stress. *(Hinweis: `showInCalendar: true` ist ab Werk aktiv – für manche Haushalte unnötiges Kalender-Rauschen.)*
- **Sachlicher Fairness-Überblick:** `Teilweise` — Ab Werk (`fairnessEnabled: false`) gibt es nur das rohe chronologische Protokoll, **keine** Summen-Übersicht pro Person. Erst das Aktivieren von `fairnessEnabled` schaltet die Übersicht frei – dann aber zwingend gebündelt mit 1–5-Sterne-Aufwandspunkten (`★`) und einer Prozent-Balance-Note (`balancePct %`).
- **Geringer Einrichtungs- und Pflegeaufwand:** `Teilweise` — Der 1-Klick-Starter-Plan macht den Start extrem schnell. **Große Lücke:** Es gibt **keine Pause-Funktion** für Aufgaben und keinen **Abwesenheits-/Urlaubsmodus** für Personen im UI (obwohl `task.active` im Datenmodell existiert); das `•••`-Menü erlaubt Verschieben nur um „+1 Tag“ bzw. auf „Morgen“.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Überwachungs- und Bestrafungssystem:** `Eingehalten` — Keine Beweisfotos, keine Pranger, keine Strafabzüge.
- **Kein schwerfälliges Projektmanagement:** `Grenzwertig` — Keine Zeiterfassung, aber das Starter-Kit befüllt Aufgaben mit Unteraufgaben-Checklisten (`steps`), und beim Abhaken einer Aufgabe mit offenen Einzelschritten zwingt `CleaningModule.tsx` in ein Bestätigungs-Modal (`unfinished`), statt 1-Tipp-Erledigung zuzulassen. Zudem bringt der Fairness-Modus eine 1–5-Sterne-Gewichtung mit.
- **Keine Lawine aus aufgestauten Pflichten:** `Eingehalten` — Jede Aufgabe besitzt genau ein `dueDate`; nach einer Auszeit staut sich nichts mehrfach auf.
- **Keine Putztipp-Redaktion / aufgezwungene Gamification:** `Eingehalten` — Keine Tipps/Werbung; Sterne-Punkte sind standardmäßig deaktiviert.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet überzeugt die ruhige 2-Spalten-Ansicht und der Personen-Swimlane-Überblick (`people`), am Smartphone erleichtern Personen-Filter im Kopf und eingeklappte Karten das schnelle Abhaken im Raum. Die Sprache bleibt angenehm neutral und wertschätzend; `stale`-Prüfungen, `<ConfirmDialog>` beim Löschen sowie 8-s-Toast-Undo plus dauerhaftes Verlaufs-Undo (`canUndoCleaning`) sichern gegen Fehltipps ab. Für Familien mit jüngeren Kindern fehlt am gemeinsamen Wand-Tablet ein Schutz vor versehentlichen Regel-Änderungen oder dem Abhaken fremder Dienste; zudem fehlen diskrete Abwesenheits-/Pause-Schalter. Synchronisierung (`cleaning`-Domain) läuft offlinefähig über Aufgaben und Protokolle.

**Prüfszenarien:**
1. **Faire Rotation nach verspäteter Erledigung:** `Trifft` — Bei flexiblem Rhythmus wechselt die Aufgabe sauber auf Person B und rechnet ab Erledigung weiter; bei festem Wochentag (Standard im Starter-Kit) springt sie auf den nächsten passenden Wochentag ohne Doppelfälligkeit.
2. **Spontaner Tausch bei Abwesenheit:** `Teilweise` — Einmalige Weitergabe (`substituteId`) funktioniert per Dialog oder Drag-and-Drop sauber ohne Störung der späteren Rotation; ein echter Tausch zwischen zwei Diensten braucht zwei separate Aktionen, und eine Urlaubspause lässt sich nicht direkt setzen.
3. **Seltene Routine ohne Dauer-Rauschen:** `Trifft` — „Monatlich, offen“ verschwindet nach Abhaken sauber in die Später-Gruppe (`> 7 Tage`) und taucht erst bei Fälligkeit wieder im Fokus auf (Intervalle > 1 Monat fehlen allerdings).
4. **Ruhiger Fairness-Abgleich:** `Teilweise` — Im Standardmodus (`fairnessEnabled: false`) nicht als Personen-Zusammenfassung vorhanden; bei aktiviertem Fairness-Modus zwar gut lesbar, aber direkt mit Sterne-Gewichtung und Prozent-Score gekoppelt.

**Positive Überraschungen:**
- **Live-Vorschau „Nächster Zyklus“ (`forecast`) vor dem Abhaken/Weitergeben:** `Übernehmen` — Zeigt sofort, wer danach wann dran ist, und macht die Rotation unmittelbar nachvollziehbar.
- **Personen-Spaltenansicht (`people` Swimlanes) mit Drag-and-Drop:** `Übernehmen` — Hervorragender Gemeinschaftsblick für WGs und Familien am Wand-Tablet.
- **Verlaufs-Undo (`canUndoCleaning`) inkl. Wiederherstellung von Datum & Zuständigkeit:** `Übernehmen` — Starke Fehlertoleranz auch nach Schließen des Toasts.
- **1-Klick-Starter-Plan (`seedCleaningStarter`):** `Übernehmen` — Beseitigt die typische Einrichtungshürde.
- **Unteraufgaben-Checklisten (`steps`) pro Aufgabe:** `Behalten (optional)` — Hilfreich für größere Dienste (z. B. Bad), sollte beim schnellen Abhaken aber optional bleiben und keinen Pflicht-Dialog erzwingen.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** **Aufgaben pausieren** (`task.active` im UI erreichbar machen) und unkomplizierte **Personen-Abwesenheit / Urlaub** (überspringt Person in Rotation ohne Grund-Angabe) sowie freies Datum beim Verschieben unter `•••` ergänzen.
2. **`Hoch`:** **Sachlichen Fairness-Überblick (Anzahl erledigter Aufgaben pro Person)** von der **optionalen Sterne-Gewichtung (`★`) trennen**, sodass der ruhige Monatsabgleich auch ohne Punkte-System sofort verfügbar ist.
3. **`Mittel`:** **Flexible Intervalle** um frei wählbare Abstände (z. B. alle X Wochen / vierteljährlich) erweitern und beim Abhaken trotz offener `steps` keinen harten Extra-Dialog erzwingen (sowie `showInCalendar` ggf. als Opt-in `false` prüfen).
4. **`Niedrig`:** Echten 1-Schritt-**Dienstetausch** zwischen zwei Personen prüfen und Persona um Zyklus-Vorschau & Personen-Spalten ergänzen.

---

### Reminder (`reminders`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Das Objekt- und Vorlagenmodell samt gestaffelter Vorlauf-Eskalation trifft das Kernproblem langfristiger Haushaltsfristen hervorragend und bleibt angenehm ruhig. Im Alltag bremsen jedoch das fehlende gezielte Vertagen auf ein Wunschdatum, fehlende Such-/Bereichsfilter sowie Lücken bei mobilen Vorlauf-Benachrichtigungen und der Diskretion sensibler Notizen.

**Kern-Erwartungen:**
- **Vorlaufzeit klar vom Stichtag getrennt:** `Trifft` — Stichtag (`dueDate`) und Vorlauf (`leadDays`) sind sauber getrennt; Countdowns und gestaffelte Banner-Eskalation (`14d → 7d → 2d → 1d` in `src/lib/reminders.ts`) greifen erst im Vorlauf, während der Kalender nur echte Stichtage zeigt. Kleines Detail: 7 Tage Vorlauf sind in der Auswahl (`14/30/60/90`) nicht wählbar.
- **Langfristige, flexible Wiederholungen:** `Teilweise` — Intervalle von `6m` bis `15y` plus `once` decken Langzeitfristen bestens ab. Es fehlt jedoch eine Wahl pro Eintrag zwischen „fest am Stichtag“ und „ab tatsächlicher Erledigung“ (`advanceDueDate` schaltet starr nach vorzeitig vs. fällig/überfällig; Korrektur nur manuell im Abschluss-Dialog).
- **Fokus auf das Aktuelle & schnelles Wiederfinden:** `Teilweise` — Dringendes (Überfällig, Heute, Vorlauf) steht klar vor „Später“ (`RemindersModule.tsx`), und Personenfilter sowie Objekt-Tab helfen. Es fehlen jedoch Suche und Bereichsfilter (z. B. alle Ausweise/Fahrzeuge); Gesundheitsfristen sind im Wizard bewusst ausgeklammert (`WIZARD_REMINDER_KINDS` schließt `health` aus).
- **Hilfreicher Kontext am Eintrag:** `Trifft` — Anbieter/Werkstatt, Notizen, Zuständigkeit (mit Vererbung vom Objekt) und optionale Kosten sind sauber per Progressive Disclosure im `ReminderItemEditor` untergebracht; einzig eine schnelle Abschlussnotiz direkt im Erledigt-Dialog fehlt.
- **Bewusstes Vertagen & sauberes Abschließen:** `Teilweise` — Abschließen mit prüf-/editierbarem Folgetermin, Verlauf und Undo-Toast ist exzellent. **Echtes Vertagen fehlt jedoch:** Im `LifeReminderBanner` gibt es nur 15-Minuten-Schlummern (`SnoozeButton`) oder Wegtippen bis zum starren nächsten Eskalationsschritt; in der Wapp selbst lässt sich nichts vertagen.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Dokumentenmanagement-System (DMS):** `Eingehalten` — Keine Datei-/PDF-Ablage, rein strukturierte Fristen.
- **Keine Tages-To-do-Liste / kein Terminkalender:** `Eingehalten` — Keine Uhrzeiten, keine Kurzzeit-Aufgaben.
- **Keine Finanz- oder Vertrags-Plattform:** `Eingehalten` — Keine Bankanbindung oder Werbung; optionale Kostenübersicht liegt sauber hinter einem deaktivierten Master-Toggle (`costsEnabled`).
- **Kein täglicher Alarm-Terror:** `Eingehalten` — Gestaffelte Kadenz, wählbare Uhrzeit (`nudgeHour`) und Ruhezeit-Respekt (`isQuietTime`) halten Hinweise angenehm ruhig.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet überzeugt die ruhige 2-Spalten-Aufteilung (`rm-split`), das kompakte `RemindersWidget` und der unaufdringliche `LifeReminderBanner`. Mobil auf dem Smartphone besteht jedoch eine klare Lücke: Android-Benachrichtigungen (`src/lib/localNotifications.ts`) planen Erinnerungen nur am harten `dueDate` um 09:00 Uhr – `leadDays` und `nudgeHour` werden dort ignoriert. **Diskretions-Lücke:** `buildCurrentLocalNotifications` ignoriert die Teilnehmer-Eingrenzung (`builtInMembers.reminders`) und gibt `notes` im Klartext auf dem Sperrbildschirm aus; zudem klappt `RemindersModule` die erste dringende Karte inkl. Notizen/Anbieter automatisch auf, und `expandReminderEvents` übernimmt Notizen in den gemeinsamen Kalender. Backup und Family Sync (`createRemindersAdapter`) sind vollständig und verlässlich gegen Doppelbuchungen gesichert.

**Prüfszenarien:**
1. **Vertragsfrist mit Vorlauf:** `Trifft` — Bleibt bis Beginn der Vorlaufzeit still unter „Später“ und rückt rechtzeitig nach vorn (einzig Android-Push greift erst am Stichtag).
2. **Mehrjährige Wartung fortschreiben:** `Trifft` — TÜV-Abschluss legt Folgetermin (+2 Jahre, anpassbar) verlässlich an, archiviert im Verlauf und erlaubt Undo.
3. **Gezielter Bereichs-Check vor dem Urlaub:** `Teilweise` — Über den Objekte-Tab auffindbar, aber ohne Suche/Kategoriefilter; Impffristen liegen getrennt in `health`.
4. **Vorwarnung bewusst verschieben:** `Verfehlt` — Gezieltes Vertagen von Mittwoch auf Samstag ist weder im Banner noch in der Wapp möglich.

**Positive Überraschungen:**
- **Objekt-Modell mit Vorlagen-Assistent (`ReminderWizard` + `ENTITY_PRESETS`):** `Übernehmen` — Sehr praxisnaher Einstieg (Auto, Haus, Ausweise, Verträge inkl. Fixdatum 30.11. für KFZ-Versicherung).
- **Optionale Fixkosten-Summe (`costsEnabled`, standardmäßig aus):** `Behalten (optional)` — Nützlicher Zusatz für Verträge/Versicherungen ohne Standard-Ballast.
- **Stichtag-only Kalender-Brücke & Abschluss-Log mit sicherem Undo:** `Übernehmen` — Stärkt Vertrauen und verhindert Kalender-Rauschen.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Diskretion & Mobil-Verlässlichkeit schließen — in `localNotifications.ts` zwingend `scopedReminders()` anwenden, sensible `notes` auf Sperrbildschirm/Kalender optional ausblenden und Vorlauf-Hinweise (`leadDays`/`nudgeHour`) berücksichtigen; am Wand-Tablet vertrauliche Notizen nicht ungefragt aufklappen.
2. **`Hoch`:** Echtes Vertagen („Morgen / Wochenende / Datum wählen“) im `LifeReminderBanner` und an fälligen Karten ergänzen.
3. **`Mittel`:** Schnelle Suche oder Bereichsfilter (z. B. nach Objekttyp) im Objekte-Tab sowie wahlweise Intervall-Verankerung („ab Stichtag“ vs. „ab Erledigung“) ergänzen.
4. **`Niedrig`:** Persona um das Objekt-Vorlagen-Modell und die bewusste Abgrenzung zu `health` (Impffristen) nachschärfen.

---

### Geburtstage (`birthdays`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Die Wapp überzeugt mit ruhiger Übersicht, starker Hero-Karte, 12-Monats-Jahreskalender, reibungsloser Pflege ohne Geburtsjahr-Zwang sowie vCard-/Kontakte-Import. Die schmerzhaftesten Lücken liegen beim realen Spoiler-Schutz für Haushaltsmitglieder am Wand-Tablet, bei fehlenden anderen Festtagen (Hochzeitstage/Jubiläen) und fehlenden Vorlauf-Benachrichtigungen.

**Kern-Erwartungen:**
- **Zeitliche Klarheit auf einen Blick:** `Trifft` — Hero-Karte, Countdown-Pills (`heute`, `morgen`, `in X Tagen`), Alter/Meilenstein-Markierung, Jahreskalender (`BirthdayYearCalendar`) und zwei Dashboard-Widgets (`BirthdaysWidget`, `BirthdayPersonWidget`) liefern sofortige Orientierung.
- **Rechtzeitiger Vorlauf statt Last-Minute-Panik:** `Teilweise` — Visuell über die sortierte Liste und 7-Tage-Hervorhebung gut sichtbar, aber Android-Benachrichtigungen (`src/lib/localNotifications.ts`) lösen erst am Geburtstag selbst um 09:00 Uhr aus – ohne konfigurierbaren Vorlauf (z. B. 7/14 Tage vorher).
- **Geschenke direkt am Anlass mitdenken:** `Teilweise` — Ideen anlegen, Status durchschalten (`idea` → `bought` → `wrapped`) und ins Vorjahres-Archiv (`pastGifts`, mit Undo) verschieben klappt flüssig. Es fehlen jedoch Zuständigkeit („Wer besorgt es?“), Favoriten-Markierung sowie Eingabe/Anzeige für das im Datenmodell vorhandene Feld `GiftIdea.note`.
- **Offen für alle Festtage:** `Lücke` — Datenmodell (`Birthday`), Texte (`wird X Jahre`) und Kalender-Export sind starr auf Geburtstage begrenzt; Hochzeitstage, Namenstage oder Weihnachten lassen sich nicht sauber abbilden.
- **Unkomplizierte Pflege ohne Pflichtballast:** `Trifft` — Name + Tag/Monat genügen; Geburtsjahr ist optional (inkl. korrekter 29.-Februar-Behandlung), Notizen und Gruppe sind freiwillig.
- **Zuverlässiger Spoiler-Schutz:** `Lücke` — Im Detail-Modal sind Geschenke zwar standardmäßig eingeklappt (`giftsOpen = false`), lassen sich aber mit einem einzigen Tipp ohne Hürde von jedem öffnen. Noch kritischer: Hero-Karte und Listenkarten zeigen offen Anzahl und Kaufstatus (`🎁 2 Geschenkideen · 1 gekauft · 1 verpackt`) – selbst wenn `deviceMemberId === birthday.memberId` ist.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Kontakt-/CRM-System:** `Eingehalten` — Schlanke Felder; optionaler `.vcf`/Kontakte-Import übernimmt nur Name und Datum.
- **Kein Shopping-/Werbeportal:** `Eingehalten` — Vollständig lokal, keine Links, Tipps oder Werbung.
- **Keine Party-/Eventmanagement-Software:** `Grenzwertig` — Optionale „Feier planen“-Box (`BirthdayCelebration`: Datum, Uhrzeit, Ort, Notiz, Kalender-Übernahme) ist schlank und ohne Gästeliste, bewegt sich aber am Rand der Nicht-Erwartung.
- **Keine unpersönliche Glückwunsch-Automatik:** `Eingehalten` — Kein automatischer Nachrichtenversand.
- **Kein Formular-Zwang:** `Eingehalten` — Kein Pflichtfeld bei Jahr, Preis, Budget oder Lieferdatum.

**Geräteperspektive, Vertrauen & Diskretion:**
Offline voll nutzbar, in Backup und `SYNC_DOMAINS` (`birthdays`) integriert; Undo beim Archivieren/Löschen von Geschenken und Stale-Check im Editor schützen vor Datenverlust. Auf dem Smartphone gelingt schnelles Suchen, Importieren und Abhaken gut; am Wand-Tablet ist die Vorlauf-Übersicht stark, doch der fehlende echte Spoiler-Schutz (offene Geschenk-Badges auf Karten, ungeschützter Aufklapp-Button) und fehlender Löschschutz durch Kinder stellen ein echtes Vertrauensrisiko für Überraschungen dar.

**Prüfszenarien:**
1. **Geistesblitz in zehn Sekunden:** `Trifft` — Person öffnen, Geschenke aufklappen, Titel ohne Preis/Jahr eintippen, sofort gespeichert und wiederauffindbar.
2. **Morgendlicher Vorbeigehen-Check:** `Trifft` — Hero-Karte und Dashboard-Widget zeigen heute/kommende Anlässe inkl. Alter aus Armeslänge.
3. **Doppelkauf vermeiden:** `Teilweise` — Statuswechsel auf „gekauft“ synchronisiert über Family Sync; ohne Zuständigkeits-Feld bleibt bei mehreren Ideen aber unklar, wer sich kümmert.
4. **Spoiler-Test am Wand-Tablet:** `Verfehlt` — Das Kind sieht auf der Hero-/Übersichtskarte bereits Anzahl/Status (`1 gekauft · 1 verpackt`) und kann im Detail-Modal mit einem Tipp alle konkreten Geschenke und Preise lesen.
5. **Eintrag ohne Geburtsjahr:** `Trifft` — Speicherung ohne Jahr funktioniert problemlos, erinnert jährlich und zeigt kein falsches Alter an.

**Positive Überraschungen:**
- **vCard- (`.vcf`) & Android-Kontakte-Import mit Dubletten- und Jahres-Abgleich (`planBirthdayImport`):** `Übernehmen` — Senkt die Einstiegshürde massiv.
- **Personen-Countdown-Widget (`BirthdayPersonWidget`) & Verknüpfung zu Mitgliedern/Haustieren:** `Übernehmen` — Sehr beliebt bei Kindern für die eigene Vorfreude.
- **12-Monats-Jahreskalender (`BirthdayYearCalendar`) mit Monatssprüngen:** `Übernehmen` — Hervorragende Langfrist-Übersicht auf dem Wand-Tablet.
- **Optionale Feier-Eintragung (`BirthdayCelebration`) mit Kalender-Eintrag:** `Behalten (optional)` — Im Familienalltag nützlich, solange sie ohne Gästelisten-Ballast bleibt.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** **Echten Spoiler-Schutz für Haushaltsmitglieder umsetzen:** Bei verknüpften `memberId`-Einträgen Geschenk-Badges/-Zähler auf Karten ausblenden, auf Geräten der betroffenen Person (`deviceMemberId === birthday.memberId`) Geschenke komplett verbergen und am Wand-Tablet hinter einer bewussten Erwachsenen-Hürde/PIN schützen.
2. **`Hoch`:** **Vorlauf-Erinnerungen ergänzen:** In `localNotifications.ts` bzw. Einstellungen konfigurierbaren Vorlauf (z. B. 7 oder 14 Tage vor dem Anlass) statt nur 09:00 Uhr am Geburtstag selbst.
3. **`Mittel`:** **Festtage/Jubiläen & Geschenk-Zuständigkeit ermöglichen:** Optionaler Anlasstyp (Geburtstag, Hochzeitstag, Jubiläum, Festtag) sowie Zuweisung („kümmert sich“), Favorit und sichtbare Geschenk-Notiz.
4. **`Niedrig`:** Persona bewusst um Kontakte-Import, Jahreskalender und optionalen Feier-Termin ergänzen.

---

### Spiele (`games`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Die Spiele-Ecke liefert 12 hochwertige, 100 % offline- und werbefreie Kurzspiele (inkl. vier echter 2-Spieler-Modi am Tablet), erstklassige Pausen- und Unterbrechungslogik sowie sinnvolle Bildschirmzeit-Grenzen. Drei konkrete Schwächen trüben den Alltag: Es gibt keinen direkten Stummschalt-Knopf im Spiel, Gast-Ergebnisse können dauerhaft Familienrekorde kapern, und alte Bestenlisten lassen sich nie zurücksetzen.

**Kern-Erwartungen:**
- **Sofort loslegen ohne Hürden:** `Trifft` — Kurze Runden, klare `GameStart`-Karten mit einklappbarer Kurzanleitung (`howToPlay`), direkte Spielerwahl im Header und vor jeder Runde (`PlayerPicker`).
- **Vielfalt für alle Altersstufen:** `Teilweise` — Starke Bandbreite aus Logik (`Minefield`, `TilePairs`), Match-3 (`Gems`), Wimmelbild (`LittleThings`) und Geschick/Physik (`Minigolf`, `Pool`, `Paddle`, `RocketDuel`, `Pinball`, `Bricks`, `Hopper`, `Flappy`). Es fehlen jedoch Wort- und klassische Gedächtnisspiele (Memory), und 7 von 12 Spielen bieten keine wählbare Schwierigkeitsstufe für jüngere Kinder.
- **Motivierende, faire Rekorde:** `Teilweise` — Familien-Rangliste mit Kronen (`leaderboard.ts`), persönlichen Bestwerten, „Herausfordern“-Direktstart und `GamesWidget` sind sehr motivierend. Es fehlen aber komplett Vergleichszeiträume (z. B. Monat/Saison) sowie jede Möglichkeit zum Zurücksetzen alter Bestenlisten. *Stand 2026-12-31: behoben, nach Regeländerungen beginnt eine frische Liste – Rekorde für diesen Monat und für immer, Zurücksetzen in den Einstellungen.*
- **Echte Gemeinschaft:** `Trifft` — Vier Spiele bieten direkten 2-Spieler-Modus am selben Gerät (`Paddle` Multi-Touch, `RocketDuel`, `Pool`, `Minigolf`); nach Solo-Runden führt „Zurück zum Start“ direkt zur schnellen Spielerwahl für die Revanche.
- **Alltagstauglich und rücksichtsvoll:** `Teilweise` — Pausen- und Unterbrechungsschutz (`RoundContext`, `useGameClock`, automatische Pause bei App-Wechsel/Sleep/Voice/Idle + Verlassen-Bestätigung) ist vorbildlich. Ein direkter **Stummschalt-Knopf im Spiel** fehlt jedoch komplett (man muss in `Einstellungen → Töne → Spieltöne`).
- **Offline-tauglich und reaktionsschnell:** `Trifft` — Vollständig lokal (Canvas/DOM), keine Konten, keine Ladezeiten; Rekorde synchronisieren optional per Family Sync (`games`).

**Ausdrückliche Nicht-Erwartungen:**
- **Kein werbefinanziertes Mobile-Gaming:** `Eingehalten` — Null Werbung, null Käufe, keine Streaks oder Manipulations-Timer.
- **Kein Online-Multiplayer mit Fremden:** `Eingehalten` — Rein lokaler Haushaltsrahmen ohne Fremdkontakte.
- **Keine Großproduktionen / Langzeit-Kampagnen:** `Eingehalten` — Alle 12 Titel sind fokussierte 1–5-Minuten-Runden ohne komplexe Steuerung.
- **Kein ruheloser Aufmerksamkeits-Magnet:** `Eingehalten` — Ruhige Übersicht ohne Blink-Animationen; optionale Tagesminuten und feste Öffnungszeiten bremsen Zeitfresser wirksam aus.
- **Keine unfairen oder frustrierenden Wertungen:** `Grenzwertig` — Punkteregeln je Spiel sind transparent, aber `GUEST`-Scores landen vollwertig inkl. Kronen in der Familien-Bestenliste (`leaderboard.ts`) und sind unlöschbar.

**Geräteperspektive, Vertrauen & Diskretion:**
Für Kinder ein sicherer, werbefreier Raum; `deviceMemberId` setzt standardmäßig den passenden Spieler auf dem eigenen Smartphone, während am Wand-Tablet der aktive Spieler vor jeder Runde sichtbar wählbar ist. Kleine Vertrauenslücken am Tablet: Einerseits kann `Gast` dauerhaft Platz 1 und Kronen von Kindern verdrängen; andererseits verlinkt der Spielzeit-Sperrbildschirm (`games-locked`) direkt auf `⚙ Einstellungen`, wodurch Kinder Tageslimits ohne PIN selbst aufheben können.

**Prüfszenarien:**
1. **Spontane Drei-Minuten-Runde:** `Trifft` — Spieler wählen, Spiel starten, Regeln sind sofort erfassbar, `Result`-Overlay meldet klar einen neuen persönlichen Bestwert (`★ Neuer Rekord`).
2. **Schneller Spielerwechsel am Tablet:** `Trifft` — Nach Rundenende führt `onAgain` direkt auf `GameStart` mit `PlayerPicker`, sodass der nächste Spieler mit einem Tipp übernimmt und sauber gewertet wird.
3. **Alltags-Unterbrechung:** `Trifft` — Pause-Button, `Escape`, Android-Back, Sleep, Screensaver, Voice und `visibilitychange` frieren Spieluhr und Aktion sofort sauber ein; Verlassen erfordert Bestätigung.
4. **Gast spielt mit:** `Verfehlt` — Gast kann zwar ohne Konto sofort spielen, aber `submitResult` speichert Gast-Ergebnisse regulär in `fc.games.records`, sodass `Gast` dauerhaft in der Familien-Bestenliste und Kronenwertung auftaucht.
5. **Leises Spielen am Abend:** `Teilweise` — Nach 21:00 Uhr greift die globale Nachtruhe (`sounds.ts`, 21–7 Uhr) automatisch; davor oder bei geänderter Ruhezeit fehlt jedoch ein schneller Stummschalt-Button direkt in der Spiele-Ecke.

**Positive Überraschungen:**
- **Optionale Tages-Spielzeit & Öffnungszeiten (`dailyMinutes`, `from`–`to`, sekundengenaue aktive Spielzeit in `usePlayTime`):** `Übernehmen` — Ideal für das Familien-Versprechen gegen endlose Bildschirmzeit.
- **Kronen-Gesamtwertung & „Herausfordern“-Direktstart aus der Bestenliste:** `Übernehmen` — Stärkt den asynchronen Familien-Wettstreit enorm.
- **4 wählbare visuelle Spiel-Themes je Spiel (`GameThemePicker` hinter `<details>`):** `Behalten (optional)` — Schöne Personalisierung ohne die Startkarte zu überladen.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** **Gast-Modus von Familien-Rekorden trennen:** Wenn `player === GUEST`, keine Speicherung in `fc.games.records` (oder klar getrennte Trainingsrunde ohne Platzierung/Kronen in der Familien-Bestenliste).
2. **`Hoch`:** **Schnellen Stummschalt-Button direkt in Spiele-Ecke & Pause-Menü ergänzen:** 1-Tipp-Toggle für Spieltöne (`soundSettings.games`), ohne die laufende Runde für die Einstellungen verlassen zu müssen.
3. **`Mittel`:** **Bestenlisten-Reset & optionale Saison/Zeitraum-Ansicht hinzufügen:** Bewusst geschütztes Zurücksetzen einzelner Boards oder aller Rekorde (z. B. in `GamesSettingsPlugin` mit `ConfirmDialog`) sowie ggf. Monats-/Allzeit-Ansicht.
4. **`Niedrig`:** Altersstufen in weiteren Arcade-Spielen (oder ein klassisches Gedächtnis-/Wortspiel) prüfen; Einstellungs-Button auf der Spielzeit-Sperrseite optional absichern.

---

### Medikamente (`meds`)

**Gesamturteil:** `Gut mit gezielten Lücken` — Die Wapp überzeugt im täglichen Einnahme-Alltag durch die visuelle 4-Fächer-Pillenbox, saubere Bestandsabbuchung und den praktischen BMP-Scan. Im direkten Abgleich mit der Persona fehlen jedoch drei zentrale Alltagsbausteine: befristete Kuren mit automatischem Enddatum, Haltbarkeitsdaten für die Hausapotheke sowie ein echter Schutz privater Medikamente auf gemeinsamen Geräten.

**Kern-Erwartungen:**
- **Unmissverständliches Bestätigen mit Zeitstempel:** `Teilweise` — Planmäßige Gaben lassen sich in einem Tipp quittieren, bis zu 3 Tage nachtragen und per Undo-Toast inkl. exakter Bestandsrückbuchung (`stockDeducted` in `src/lib/meds.ts`) rückgängig machen. Bei Bedarfsmedikamenten (PRN) fehlt jedoch eine Rückgängig-/Löschfunktion, es lässt sich keine frühere Uhrzeit nachtragen, und die Anzeige „zuletzt genommen“ berücksichtigt in `MedsModule.tsx` nur den heutigen Kalendertag (nach Mitternacht verschwindet z. B. eine 23:30-Uhr-Fiebersaftgabe).
- **Flexible Einnahmearten:** `Teilweise` — Dauermedikation (4 Tageszeiten, eigene Uhrzeiten, Wochentage) und Bedarfsmedikation (`prn`) funktionieren sauber. Befristete Kuren mit Start-/Enddatum oder Laufzeit existieren im Datenmodell (`MedSchedule`) überhaupt nicht und müssen manuell pausiert werden.
- **Mitlaufende Vorratskontrolle:** `Teilweise` — Bestand, Dosis pro Gabe, automatischer Abzug, Schnell-Nachfüll-Modal und Niedrigbestand-Warnung laufen zuverlässig (Warnschwelle in Einheiten, nicht Tagen). Ein Ablauf-/Haltbarkeitsdatum (MHD) für die Hausapotheke fehlt komplett (`MedStock`).
- **Personenzuordnung und klare Hinweise:** `Trifft` — Eindeutige Zuordnung zu Personen oder „Allgemein“, gut sichtbare Dosierung und Hinweise (`notes`) direkt im Pillenbox-Fach und im Plan.
- **Verlässlicher Überblick ohne Lärm:** `Trifft` — Ruhige Trennung zwischen offenen und erledigten Fächern, pausierte Mittel sind im Plan klar abgesetzt.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein medizinischer Berater:** `Eingehalten` — Keine Wechselwirkungen, Diagnosen oder Beipackzettel-Datenbank.
- **Kein Einkaufs- oder E-Rezept-Zwang:** `Eingehalten` — BMP-Scan und Einkaufslisten-Knopf sind rein optional; manuelles Anlegen geht ohne Zwang.
- **Keine klinische Patientenakte:** `Eingehalten` — Konzentriert auf Einnahme, Plan, Vorrat und kurze Adhärenz-Historie.
- **Kein penetranter Dauer-Alarm:** `Eingehalten` — Keine eskalierenden Haus-Alarme; Android-Benachrichtigungen respektieren Ruhezeiten (`localNotifications.ts`).

**Geräteperspektive, Vertrauen & Diskretion:**
Auf dem Wand-Tablet ist die 4-Fächer-Box mit großem Bestätigen-Button ergonomisch hervorragend; eine Doppelklick-Sperre im Toast verhindert versehentliches Durchklicken auf die nächste Person. Datenschutz und Diskretion sind am gemeinsamen Wand-Tablet jedoch eine klare Schwachstelle: Es gibt weder ein Privat-Flag pro Medikament noch eine Profilsperre/PIN. Alle Einträge stehen mit vollem Präparatnamen und Dosierung offen in der Wapp, im `MedsWidget`, standardmäßig im Hauptkalender (`showInCalendar: true`), in „Mein Tag“ (dort nicht als `confidential` markiert!) sowie im Familien-Sync (`SYNC_DOMAINS`) und in OS-Benachrichtigungen; Kinder können zudem fremde Gaben abhaken oder Vorräte verändern. Offline-Betrieb und Backup (`fc.meds`) sind vollständig und verlässlich.

**Prüfszenarien:**
1. **Schichtwechsel beim fiebernden Kind:** `Teilweise` — Tagsüber sind letzte PRN-Uhrzeit und Anzahl sofort ablesbar, aber bei Nachtwechsel (nach 0:00 Uhr) verschwindet der Zeitstempel, und eine verzögerte Eingabe lässt sich zeitlich nicht korrigieren.
2. **Dauermedikation mit Vorratswarnung:** `Trifft` — Bei 10 Tabletten, 1/Dosis und Schwelle 5 erscheint nach dem 6. Abhaken automatisch das Niedrigbestand-Banner (und Hinweis im Widget).
3. **Befristete Kur sauber abschließen:** `Verfehlt` — Kein Enddatum/Laufzeit konfigurierbar; die 7-Tage-Antibiotika-Kur bleibt ab Tag 8 dauerhaft als „offen“ fällig, bis sie manuell pausiert wird.
4. **Fehlklick ohne Bestandsfehler:** `Trifft` — Undo-Toast oder erneutes Tippen auf „Rückgängig“ stellt Tagesstatus und Restbestand exakt wieder her (bei PRN-Gaben jedoch kein Undo möglich!).
5. **Diskretion bei Besuch im Flur:** `Verfehlt` — Persönliche Medikamente lassen sich nicht als privat markieren und erscheinen offen in Wapp, Widget, Kalender und „Mein Tag“.

**Positive Überraschungen:**
- **Visuelle 4-Fächer-Pillenbox (`med-pillbox-tray`):** `Übernehmen` — Intuitivstes Bedienkonzept für den schnellen Blick am Wand-Tablet.
- **Medikamenten-Icons & eigener Pillen-Designer (`MedEditor.tsx`):** `Übernehmen` — Echtes Wiedererkennen nach Form und Farbe senkt Verwechslungsfehler spürbar (besonders bei mehreren Tabletten oder Pflege).
- **BMP-Scan (Bundeseinheitlicher Medikationsplan, `src/lib/bmp.ts`):** `Übernehmen` — Optionaler DataMatrix-/XML-Import inkl. Sicherheits-Rückfrage bei variabler Dosierung spart enorm Zeit.
- **Direkte Einkaufslisten-Verknüpfung & Schnell-Nachfüll-Dialog:** `Übernehmen` — Schließt den Nachkauf-Kreislauf ohne Zwang.
- **14-Tage-Adhärenz-Historie (abschaltbar):** `Behalten (optional)` — Sinnvoll als ruhige Rückschau, bereits sauber per Einstellung ausblendbar.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Diskretion & Privatsphäre nachrüsten — optionales Privat-Flag pro Medikament (oder diskreter Modus / Profilsperre), `showInCalendar` standardmäßig neutral oder aus, sowie `meds` in „Mein Tag“ und Benachrichtigungen diskret konfigurierbar machen.
2. **`Hoch`:** Befristete Kuren & PRN-Fehlertoleranz ergänzen — optionales Enddatum/Tagesdauer für Kuren einführen; bei PRN-Gaben Undo/Löschen, manuelle Uhrzeit und 24h-Rückblick über Mitternacht hinweg unterstützen.
3. **`Mittel`:** Ablaufdatum (MHD) für die Hausapotheke — optionales Haltbarkeitsfeld im Bestand (`MedStock`) mit ruhiger Ablaufwarnung ergänzen.
4. **`Niedrig`:** Persona bewusst um Pillen-Designer, Tages-Organizer und optionalen BMP-Import erweitern.

---

### Gesundheit (`health`)

> Erstbefund vor dem Umbau vom 31. Dezember 2026. Seitdem geschlossen: Startseite mit Figuren und freigegebenen Einträgen, Impf- und Besuchsverlauf (auch nur mit Jahr), Termine schreiben verknüpfte Vorsorgen und Impfungen fort, Telefon der Praxis, Notizen direkt am Termin, Freigabe pro Eintrag, Notfallkarte und freiwillige PIN pro Gerät. Offen: Ein verbundenes Gerät ohne PIN zeigt die Einträge weiterhin, die PIN verschlüsselt nichts.

**Gesamturteil:** `Gut mit gezielten Lücken` — „Gesundheit“ punktet mit herausragender Diskretion gegenüber Dashboard, Kalender und Sprachsteuerung sowie einem praxistauglichen Notfall-Gesundheitspass. Im Detail bremsen jedoch starre Datumszwänge bei historischen Impfungen, fehlende Bestätigungsdialoge beim Löschen, versteckte Termin-Notizen und die fehlende Verknüpfung zwischen Terminen und wiederkehrenden Vorsorgen den Alltag.

**Kern-Erwartungen:**
- **Klarer Impfüberblick pro Person:** `Teilweise` — Statusampel (überfällig/bald/gültig/keine Erinnerung), Praxis-Presets und Ein-Klick-Auffrischung funktionieren klar. Ungefähre historische Alt-Angaben (nur das Jahr) scheitern jedoch an `<input type="date" required>` und `YMD_RE` (`HealthEditors.tsx`, `src/lib/health.ts`); zudem überschreibt jede Auffrischung das bisherige Datum statt eine Impf-Historie zu behalten.
- **Vorsorge- und Arzttermine mit Wiederkehr:** `Teilweise` — Beide Bereiche sind sauber vorhanden, aber komplett getrennt: Vorsorgen (`HealthCheckup`) kennen nur feste Intervalle (6/12/24/36 Monate), keine Praxis-Telefonnummer/Adresse und kein Erledigt-Protokoll; Einzeltermine (`HealthAppointment`) haben kein Wiederkehr-Intervall und kein Telefonfeld.
- **Kurze Vor- und Nachbereitung:** `Teilweise` — Ein Notizfeld (max. 280 Zeichen) existiert im Termin-Editor, aber `a.notes` wird in der Terminliste (`HealthModule.tsx`) gar nicht angezeigt – im Arztgespräch muss man erst den Bearbeiten-Dialog öffnen, um seine Fragen abzulesen.
- **Wichtige Grunddaten griffbereit:** `Trifft` — Blutgruppe, Krankenkasse, Hausarzt inkl. direktem `tel:`-Anruflink, Notfallkontakt, Allergien (schwere prominent in der Seitenleiste) und Vorerkrankungen sind erstklassig aufbereitet.
- **Saubere Abgrenzung im Haushalt:** `Trifft` — Keine Vermischung mit täglicher Medikamentengabe, Vital-Tracking oder Sport.

**Ausdrückliche Nicht-Erwartungen:**
- **Keine elektronische Patientenakte (ePA):** `Eingehalten` — Kein PDF-Archiv oder Befund-Moloch; der enthaltene Notfall-/Gesundheitspass bleibt schlank.
- **Keine medizinische Beratung oder Diagnose:** `Eingehalten` — Bewusst vorsichtige Formulierungen („Keine Erinnerung“ statt Immunitäts-Behauptung).
- **Keine erzwungenen Praxis- oder Kassen-Schnittstellen:** `Eingehalten` — Rein lokal bzw. eigener Familien-Sync.
- **Kein täglicher Gesundheits-Tracker:** `Eingehalten` — Fokus klar auf langfristige Organisation.

**Geräteperspektive, Vertrauen & Diskretion:**
Nach außen hin setzt „Gesundheit“ den Goldstandard in HomeWally: Das `HealthWidget` zeigt nur Avatare/Namen, Kalendereinträge erscheinen neutral als „Privater Termin“ ohne Personen- und Detailangaben, „Mein Tag“ behandelt sie als `confidential` (Opt-in), und die Sprachsteuerung (`healthVoiceMember` in `src/voice/apply.ts`) gibt Gesundheitsinfos strikt nur für die gerade bewusst geöffnete Akte preis. Zwei Lücken bleiben jedoch: Erstens schützt kein PIN-Gate vor neugierigen Kindern oder Gästen am Wand-Tablet (ein Tipp auf einen Erwachsenen-Avatar legt Diagnosen, Versichertennummer und Facharztnotizen offen), und im Familien-Sync (`SYNC_DOMAINS`) lassen sich private Erwachsenen-Einträge nicht selektiv ausschließen. Zweitens löschen alle fünf Editoren (`HealthEditors.tsx`) Einträge sofort ohne `<ConfirmDialog>` – ein echtes Risiko für mehrjährige Gesundheitsdaten.

**Prüfszenarien:**
1. **Impfstatus vor dem Urlaub prüfen:** `Teilweise` — Status und letztes Impfdatum pro Kind sind in Sekunden ablesbar; eine vollständige Liste *aller bisherigen* Dosen existiert aber nicht (nur letztes Datum + Fälligkeit).
2. **Halbjährliche Zahnarzt-Vorsorge fortschreiben:** `Teilweise` — Bei einer Vorsorge (`HealthCheckup`) klappt das Fortschreiben per Bestätigungsdialog (+6 Monate) sauber, dokumentiert aber den abgeschlossenen Besuch nicht in einer Historie; ein normaler Zahnarzttermin (`HealthAppointment`) schreibt wiederum keine Vorsorge fort.
3. **Unvollständigen Alt-Eintrag ergänzen:** `Verfehlt` — Nur das Jahr für eine ältere Tetanus-Impfung oder das Auffrischungsjahr anzugeben ist unmöglich; exaktes `TT.MM.JJJJ` ist Pflichtfeld.
4. **Arztgespräch vorbereiten und nachbereiten:** `Teilweise` — Fragen lassen sich im Notizfeld speichern und nach dem Termin überschreiben, sind aber auf der Terminkarte nicht direkt sichtbar (nur im Edit-Modal).
5. **Vertrauliche Erwachsenen-Notiz schützen:** `Teilweise` — In Widget, Kalender und Sprache erscheinen keine Details; ein echtes Privat-Flag (gegenüber Mitlesern am Wand-Tablet oder im Familien-Sync) fehlt jedoch.

**Positive Überraschungen:**
- **Notfall- & Gesundheitspass (`HealthProfile`, Allergien mit Schweregrad, Hausarzt-`tel:`-Link):** `Übernehmen` — Enorm nützlich im Wartezimmer und Notfall; sollte bewusst in `specs/personas/health.md` verankert werden.
- **Kontextgebundene Sprach-Diskretion (`healthVoiceMember`):** `Übernehmen` — Vorbildlicher Schutz gegen versehentliches Auslesen fremder Akten per Stimme.
- **Impf- & Vorsorge-Presets (`VACCINE_PRESETS`, `CHECKUP_PRESETS`):** `Behalten (optional)` — Sehr angenehme Eingabehilfe ohne Bevormundung.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Lösch-Schutz (`<ConfirmDialog>`) in allen fünf Editoren nachrüsten, um versehentlichen Verlust langjähriger Impf- und Vorsorgedaten zu verhindern.
2. **`Hoch`:** Ungefähre Impfdaten (optionaler Modus „Nur Jahr“ für historische Impfungen/Auffrischungen) erlauben und Termin-Notizen direkt auf der Terminkarte (mindestens 2 Zeilen Vorschau) anzeigen.
3. **`Mittel`:** Vorsorge, Termin & Praxisdaten besser verzahnen (freie Monatsintervalle, optionales Telefonfeld an Termin/Vorsorge sowie kurze Erledigt-Historie bei Vorsorgen).
4. **`Mittel`:** Optionalen PIN-Schutz für Erwachsenen-Akten am Wand-Tablet (und ggf. Ausschluss privater Notizen im Sync) prüfen.

---

### Studium (`study`)

> Historischer Erstbefund vor den Umsetzungswellen. [Aktuelle Nachprüfung](#studium-nach-den-umsetzungswellen).

**Gesamturteil:** `Gut mit gezielten Lücken` — Tagesüberblick, Live-Status, Konflikterkennung, genaue Fristzeiten und die saubere Trennung mehrerer Studierender sitzen auf hohem Niveau. Klare Schwachstellen sind der fehlende Semesterwechsel-Abschluss, fehlende 14-tägige Rhythmen bzw. Einzelausfälle bei wöchentlichen Kursen, die ungruppierte Fristenliste sowie ECTS-/SWS-Ballast gegen die Persona.

**Kern-Erwartungen:**
- **Verbindung von Terminen und Deadlines:** `Trifft` — `StudyModule.tsx` vereint wiederkehrende und datumsgebundene Lehrveranstaltungen (`StudyCourse`) samt Raum/Online-Angabe mit Abgaben, Referaten und Klausuren (`StudyDeadline`) in Tagesplan, Wochenvorschau, Widget und Kalender-Export (`expandStudyEvents`). Zeitkonflikte zwischen Kursen und Prüfungen werden automatisch markiert.
- **Mehrwöchiger Fristen-Horizont:** `Teilweise` — Der Tab „Fristen“ zeigt alle kommenden Abgaben, wirft aber alles ab morgen in eine einzige flache Liste „Später“ (`later`). Eine Wochen-Gruppierung („Diese Woche“ / „Nächste Woche“ / „In 2–3 Wochen“) zur schnellen Erkennung von Abgaben-Ballungen fehlt; in der Plan-Ansicht erscheint hinter der aktuellen Woche nur die allernächste Frist (`later[0]`).
- **Eindeutige Kurs- und Modulzuordnung:** `Trifft` — Abgaben lassen sich einem Kurs derselben Person zuordnen (inkl. Kürzel-Anzeige); beim Löschen eines Kurses bleiben verknüpfte Abgaben sauber erhalten (`unlinkStudyCourse`).
- **Realität des Hochschulalltags abbilden:** `Teilweise` — Block- und Einzeltermine funktionieren gut über `scheduleMode: 'dates'`, ebenso Semester- und Kurs-Datumsbereiche (`startDate`/`endDate`). Es fehlen jedoch ein **14-tägiger Rhythmus** (muss mühsam Datum für Datum gepflegt werden), **einzelne Ausfälle/Ausnahmen** auf wöchentlichen Kursen sowie **vorlesungsfreie Pausen** innerhalb des Semesters.
- **Genaue Fristangaben:** `Trifft` — Datum und optionale Uhrzeit (`HH:MM`) werden minutengenau gegen `now` auf Überfälligkeit geprüft (`isOverdue`); Abhaken erfolgt mit `useCheckOff()` + Undo-Toast und klarer Trennung von offen und erledigt.
- **Reibungsloser Semesterwechsel:** `Lücke` — Es gibt nur ein globales Start-/Enddatum in den Einstellungen (`StudySettingsPlugin`), aber **keine Funktion zum Abschließen, Archivieren oder gesammelten Aufräumen** eines Semesters; alte Kurse und Abgaben müssen einzeln gelöscht werden.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Hochschulverwaltungsportal:** `Verletzt` — ECTS-Zielwerte (`targetCredits`), ECTS-Felder (mit Default `5`) je Kurs, geplante ECTS-Summen und eine SWS-Berechnung (`computeWeeklySws`) stehen prominent in der Seitenleiste und den Einstellungen.
- **Kein Wissens-, Notiz- oder Literaturprogramm:** `Eingehalten` — Nur ein schlichtes Notizfeld pro Deadline.
- **Keine Lernzeit-Kontrolle oder Produktivitäts-Bewertung:** `Grenzwertig` — Der optionale Fokus-Tab (`StudyFocusPanel.tsx`, standardmäßig aus) protokolliert Lernminuten (`StudySession`) und zeigt Wochen-Lernminuten auch auf der Hauptseite an; zwar ohne Streaks/Scores, aber funktional eine Dopplung zur `Timer`-Wapp.
- **Keine fragile Pflicht-Integration zu Campus-Systemen:** `Eingehalten` — Funktioniert vollständig lokal/offline; der ICS-Import (`StudyImport.tsx`) ist freiwillig.
- **Keine Schul-Logik:** `Eingehalten` — Freie Start-/Endzeiten, keine 45-Minuten-Stunden und keine Eltern-Kontrollmechanik.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet wie am Smartphone sind Tagesplan, Raumangaben und offene Fristen klar erfassbar; mehrere Studierende werden über Teilnehmerauswahl (`builtInMembers.study`), `ModuleHeader` und `deviceMemberId` sauber getrennt und ohne sensible Noten- oder Durchfalldaten dargestellt. Ein echter Vertrauens-Stolperstein beim Sync: `createStudyAdapter()` (`familyDomainBridge.ts`) synchronisiert zwar Kurse und Abgaben, aber **nicht** `studySettingsStore` (`termStart`/`termEnd`). Da wöchentliche Kurse ohne eigenes Von/Bis auf die lokalen Semestergrenzen zurückfallen (`courseOccursOnDate`), können bei zwei Geräten mit abweichenden Semesterdaten Kurse still verschwinden. Zudem teilen sich mehrere Studierende ein einziges globales Semesterdatum.

**Prüfszenarien:**
1. **Morgendlicher Aufbruch-Check:** `Trifft` — Die hervorgehobene „Nächste Veranstaltung“-Karte (`std-next`) zeigt sofort Startzeit, Raum/Online-Hinweis und Person; heutige Abgaben stehen direkt im Tagesplan und im Widget.
2. **Neue Abgabe direkt im Seminar erfassen:** `Trifft` — Über `+` im Fristen-Tab sind Titel, Kurs, Datum und genaue Uhrzeit (`18:00`) am Smartphone in unter 30 Sekunden angelegt.
3. **Abgaben-Ballung frühzeitig bemerken:** `Teilweise` — Alle Fristen sind zwar sichtbar, aber ohne Wochen-Gruppierung oder Ballungs-Indikator muss man die Daten der flachen „Später“-Liste selbst im Kopf den Kalenderwochen zuordnen.
4. **Wechsel ins neue Semester:** `Lücke` — Weder ein sauberer Semester-Abschluss noch ein 14-tägiger Kursrhythmus existieren; der Wechsel erfordert manuelles Einzellöschen alter Kurse und Einzelerfassung aller Zweiwochen-Termine.

**Positive Überraschungen:**
- **Automatische Zeitkonflikt-Erkennung (`studyDay`):** `Übernehmen` — Warnt sofort bei Überschneidungen von Lehrveranstaltungen und Prüfungen.
- **Vorschau-ICS-Import mit Duplikat-Schutz (`StudyImport.tsx`, `parseStudyIcs`):** `Behalten (optional)` — Sehr nützlich zum schnellen Befüllen aus Uni-Kalendern, ohne zur Pflicht zu werden.
- **Integrierter Fokus-/Pomodoro-Tab (`StudyFocusPanel.tsx`):** `Zurückbauen` — Redundant zur `Timer`-Wapp, blockiert bei zwei Studierenden über einen globalen Gerätespeicher und widerspricht der Abgrenzung zur Lernzeit-Erfassung.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** **Semesterwechsel-Assistent** (altes Semester abschließen/archivieren oder Kurse + erledigte Fristen sauber leeren) sowie **14-tägigen Rhythmus** und **Einzeltermin-Ausfälle** für wöchentliche Kurse ergänzen.
2. **`Hoch`:** Sync-Falle bei `termStart`/`termEnd` beheben (Semestergrenzen konsistent mitsynchronisieren oder pro Kurs/Person sauber absichern, damit Kurse auf keinem Gerät still entfallen).
3. **`Mittel`:** Fristen-Tab nach **Zeithorizont gruppieren** („Überfällig“, „Diese Woche“, „Nächste Woche“, „In 2–4 Wochen“, „Später“) und Ballungswochen visuell markieren.
4. **`Mittel`:** **ECTS/SWS-Metriken** aus der Hauptansicht/Kurs-Default entfernen (oder Persona bewusst anpassen) und prüfen, ob der doppelte **Fokus-Tab** zugunsten der `Timer`-Wapp zurückgebaut wird.

---

### Einkauf (`shopping`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Die Kern-Einkaufsliste mit Supermarkt-Abteilungen, 1-Tipp-Abhaken, Undo und robustem Offline-Journal funktioniert im Alltag hervorragend (beachte die verbindliche Ausnahme für die `ShoppingModule`-Arbeitsfläche in [AGENTS.md](AGENTS.md)). Es besteht jedoch ein klarer Begriffs- und Erwartungsbruch bei „Vorrat“ (faktisch ein Schnellwahl-Katalog ohne Hausbestands-Check) sowie spürbare Funktions-Einbußen im Familien-Sync-Modus und fehlende Artikel-Notizen.

**Kern-Erwartungen:**
- **Hürdenloses Erfassen:** `Teilweise` — Katalog-Artikel landen mit 1 Tipp (inkl. Menge durch Mehrfachtipp) auf der Liste. Es fehlt jedoch ein kurzes **Hinweis-/Notizfeld** pro Listeneintrag („ungesüßt“, „vom Markt“; `ListEntry` kennt nur `itemId`, `qty`, `addedAt`, `label?`), und unbekannte Artikel öffnen lokal erst ein Editor-Modal statt direkter 1-Zeilen-Eingabe.
- **Orientierung beim Einkaufen:** `Teilweise` — Die Liste gruppiert automatisch nach 11 deutschen Supermarkt-Abteilungen in Laufweg-Reihenfolge (`CATEGORY_DATA`). Es gibt aber keine Einkaufsorte/Läden (z. B. Supermarkt vs. Drogerie) und keinen Abteilungsfilter auf der Einkaufsliste selbst (nur im Katalog).
- **Pragmatischer Vorrats-Check:** `Teilweise` — Das Übernehmen von Grundartikeln ohne Abtippen klappt per 1 Tipp aus dem Bereich „Vorrat“ (`shopping.pantry`). Dieser ist aber **kein** Hausbestands-Check („im Haus / knapp / leer“), sondern lediglich ein permanenter Kachelkatalog (die Markierung `✓` zeigt nur „steht auf der Liste“, nicht „ist im Schrank“).
- **Verlässliches Abhaken und Rückgängigmachen:** `Trifft` — 1-Tipp-Abhaken mit 450-ms-Animation, 5-s-Undo-Toast (einzeln und nach „Liste leeren“), `<ConfirmDialog>` vor Komplett-Löschung und „⭐ Häufig“-Sektion (`bought >= 2`). *(Wermutstropfen: Im Familien-Sync-Modus ist `bought` leer, sodass „Häufig“ verschwindet.)*
- **Alltagstauglich im Funkloch:** `Trifft` — Lokal 100 % offline; im Familien-Sync garantiert das IndexedDB-Journal (`familyShopping.ts` / `fc.family.pilot`) lückenloses Offline-Abhaken, atomares Nachsenden und artikelbezogene Konfliktlösung.

**Ausdrückliche Nicht-Erwartungen:**
- **Keine akribische Lagerbuchhaltung:** `Eingehalten` — Kein MHD-, Gramm- oder Barcode-Zwang (Barcode-Scan ist rein optional).
- **Kein Kassenbuch und keine WG-Abrechnung:** `Eingehalten` — Keine Preise, Budgets oder Kassenzettel.
- **Keine Handels- und Werbeplattform:** `Eingehalten` — Keine Prospekte, Coupons oder Lieferdienste.
- **Kein Rezept-Zwang:** `Eingehalten` — Vollständig eigenständig nutzbar.

**Geräteperspektive, Vertrauen & Diskretion:**
Auf dem Wand-Tablet liegen Liste und Katalog großzügig nebeneinander (`2fr / 3fr`), am Smartphone wechselt der geschützte Umschalter („Liste / Vorrat“, `<= 760 px`) sauber zwischen einhändigem Abhaken und Nachlegen. Rollen (`reader`/`editor`/`admin`) und `<ConfirmDialog>` schützen vor versehentlichem Leeren; es fehlt aber jede Urheber-Info bei Einträgen (Kinderwünsche wie „3× Eis“ sind nicht erkennbar). Datenschutz ist stark (keine Tracking-/Handelspartner; OpenFoodFacts-Abfrage nur aktiv pro Scan), allerdings fallen im aktiven Familien-Sync `bought` („Häufig“), `editMode`, `hidden`, Barcode-Scan, Kategorie/Emoji eigener Artikel (alle `f-`-Artikel landen unter `Sonstiges`) sowie externe Wapp-Artikel (`acceptsExternal: () => !family`) weg.

**Prüfszenarien:**
1. **Spontane Notiz beim Kochen:** `Teilweise` — „Knoblauch“ und „2× Milch“ gelingen per Kachel in 2 Sekunden; für „Hafermilch“ (Alias auf `milk`) oder Zusätze wie „ungesüßt“ braucht es ein eigenes Produkt.
2. **Vorrats-Check vor dem Großeinkauf:** `Teilweise` — Reis und Spülmaschinentabs lassen sich ohne Abtippen aus „Vorrat“ übernehmen, aber den tatsächlichen Hausbestand („knapp/leer“) muss man weiterhin im Kopf oder im Schrank prüfen.
3. **Einkauf im Supermarkt ohne Netz:** `Trifft` — Zügiges Abhaken, sofortiges Undo und verlustfreier späterer Abgleich über das Offline-Journal funktionieren sehr verlässlich.
4. **Geteilter Einkauf an zwei Orten:** `Teilweise` — Paralleles Abhaken und Nachtragen synchronisiert sauber, jedoch ohne Laden-/Drogerie-Filter auf der aktiven Liste.

**Positive Überraschungen:**
- **Vollbild-Abfotografier-Liste (`FullscreenList` mit Auto-Dichte):** `Übernehmen` — Geniale, alltagsnahe Brücke vom Wand-Tablet zum Einkauf auch ganz ohne Cloud-Sync.
- **Mini-App-Katalog-Anbindung (`shoppingProviders`):** `Übernehmen` — Nahtlose Brücke aus Essen, Medikamenten und Schule direkt in den Einkauf (im Familien-Sync noch nachzuziehen).
- **Optionaler Barcode-Scanner (OpenFoodFacts):** `Behalten (optional)` — Praktisch zum schnellen Scannen leerer Packungen in der Küche, völlig zwanglos.
- **Symbol-Stil-Auswahl (`SymbolPicker`) & Pinch-to-Zoom-Dichte:** `Behalten (optional)` — Schöne Wand-Tablet-Individualisierung ohne Störung der Kernbedienung.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch` (Produktentscheidung):** Begriffs- und Metaphern-Spannung bei **„Vorrat“** klären – unter Wahrung der verbindlichen `ShoppingModule`-Arbeitsflächen-Ausnahme (`AGENTS.md`): Entweder die Persona ehrlich auf **„Schnellwahl-Katalog / Grundsortiment“** (statt Hausbestands-Check) schärfen oder einen rein optionalen, leichtgewichtigen „Knapp“-Hinweis prüfen.
2. **`Hoch`:** **Familien-Sync-Parität** in `shopping.ts` verbessern: lokale „Häufig“-Zählung (`bought`) auch im Familienmodus fortführen, freie Familien-Artikel (`f-`) optional einer Abteilung zuordnen und `acceptsExternal` (Essen/Medikamente) freischalten.
3. **`Mittel`:** Optionales **Kurznotiz-Feld** pro Listeneintrag (z. B. „ungesüßt“, „vom Markt“) ergänzen, idealerweise unaufdringlich im Mengen-/Bearbeitungs-Dialog.
4. **`Niedrig`:** Optionalen **Abteilungs-Filter** auch auf der Einkaufsliste (für gezielten Drogerie-/Bäcker-Stopp) prüfen.

---

### Schule (`timetable`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Der visuelle Wochenstundenplan, das Dashboard-Widget und der Mal-Editor treffen den Familienalltag hervorragend. Gleichzeitig fehlen zentrale Alltagserwartungen (A-/B-Wochen, manuelle Tagesausnahmen, kindgerechte Abhak-Packliste), während opt-in eine ausgewachsene Noten-, Zeugnis- und Lernplan-Verwaltung gegen die Persona-Grenzen verstößt.

**Kern-Erwartungen:**
- **„Heute“ und „Morgen“ im direkten Zugriff:** `Teilweise` — Das Dashboard-Widget (`TimetableWidget.tsx`) schaltet nach Schulschluss automatisch auf „Morgen“ inkl. Pack-Hinweisen um (`previewTomorrow = true`). In der Wapp selbst (`TimetableModule.tsx`) ruft `useSchoolDays` diesen Modus nicht auf: Nach Schulschluss steht dort nur „Schule aus“, ohne automatischen Fokus auf das morgige Packen.
- **Mehrere Kinder sauber trennbar und vergleichbar:** `Trifft` — Mehrfachauswahl über `ModuleHeader`, direkte Nebeneinander-/Untereinander-Ansicht (`shown.map`) mit eigener Endzeit-Zeile pro Kind sowie kompaktem Mehrkinder-Vergleich im Widget.
- **Wochenrhythmus plus Ausnahmen:** `Lücke` — `Timetable` (`src/types.ts`) kennt exakt ein festes Mo–Fr-Raster ohne A-/B-Wochen. Einmalige Ausnahmen gehen nur für komplette „schulfreie Tage“ über den lokalen Kalender (`schoolFree`) oder extern über WebUntis (Beta); einzelne Ausfälle, Vertretungen oder ein Wandertag lassen sich manuell nicht pro Datum eintragen.
- **Praktische Vorbereitung statt bloßer Fachnamen:** `Trifft` (Stand 30.12.2026) — Aufgaben/Klassenarbeiten (`SchoolTasksPanel.tsx`, opt-in) und darin die Karte „Für den nächsten Schultag einpacken“ (`SchoolPackCard`, opt-in) als abhakbare Liste je Kind, ohne Wochenenden, Ferien und freie Tage. Pack-Hinweise werden beim Fach in „Fächer & Noten“ gepflegt.
- **Kindgerecht ohne kindisch zu wirken:** `Trifft` — Klare Farbfelder, umschaltbar zwischen Fachname und Kürzel (`subjectDisplay`), ruhige sachliche Darstellung auch für Jugendliche.
- **Wenig Pflegeaufwand:** `Trifft` — Sehr flüssiger Mal-Editor (`Palette` + Ziehen über Zellen) mit Entwurfsmodus und Sicherheitsabfrage beim Verwerfen (`timetableDraft.ts`); Pausenzeiten lassen sich per Klick von Geschwistern übernehmen (`PeriodEditor`).

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Schulverwaltungs- oder Notensystem:** `Verletzt` — Zwar optional (`grades: false` per Default), aber `SchoolGradesPanel.tsx` und `schoolExtras.ts` liefern eine vollwertige Noten- und Zeugnisverwaltung inkl. 50/50-Gewichtung, Halbjahresauswahl, Notenschnitt und SVG-Trendverlauf.
- **Kein Zwang zu externen Schulportalen:** `Eingehalten` — Vollständig offline und manuell nutzbar; der ICS-Import ist rein optional.
- **Kein elterliches Kontroll- oder Belohnungssystem:** `Eingehalten` — Kein Punktesystem und keine Überwachungslogik.
- **Keine überladene Jahres- oder Projektplanung:** `Grenzwertig` — Im optionalen Aufgaben-Tab erzeugt `buildStudyPlan` automatisch mehrtägige Lernplan-Blöcke mit Fortschrittsbalken und Kalendereinträgen sowie 4-Stufen-Referatsmeilensteine.
- **Keine Dopplung des allgemeinen Haushaltskalenders:** `Eingehalten` — Strikter Schulfokus mit optionaler Weitergabe in den Kalender.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet überzeugt der schnelle Überblick über mehrere Kinder; der Stundenplan ist gegen versehentliches Verstellen gut geschützt, da Änderungen erst über „Bearbeiten“ + Entwurfs-Speichern greifen. Kritisch für Diskretion und Vertrauen: Ist der Noten-Tab aktiviert, liegen Noten und Zeugnisse ohne Sichtschutz auf dem gemeinsamen Flur-Tablet und werden über `createSchoolAdapter()` (`familyDomainBridge.ts`) automatisch auf alle Familiengeräte synchronisiert.

**Prüfszenarien:**
1. **Selbstständiges Ranzenpacken am Sonntagabend:** `Teilweise` — Am Wochenende springt der Wochenplan bereits auf Montag (`schoolWeek`), aber `SchoolPackPanel` bietet keine tagesbezogene Abhak-Checkliste fürs Kind; Pack-Hinweise sind standardmäßig deaktiviert und erscheinen im Modul nur als kleiner Fließtext in der Statuszeile.
2. **Abholzeiten zweier Kinder am Morgen abgleichen:** `Trifft` für den Regelfall (Endzeiten beider Kinder stehen im Widget und über jedem Plan), `Lücke` für die einmalig ausfallende letzte Stunde (manuell nicht als Tagesausnahme eintragbar).
3. **Einmaligen Wandertag eintragen:** `Verfehlt` — Ohne Umweg über ein „Schulfrei“-Kalenderereignis (das den Tag nur leert, aber keine Wandertags-Packhinweise abbildet) lässt sich ein einzelner Donnerstag nicht überschreiben, ohne den regulären Wochenplan zu verändern.
4. **Halbjahreswechsel anpassen:** `Trifft` — Fächer tauschen und AG hinzufügen gelingt per Pinsel-Editor in Sekunden; bestehende Pack-Hinweise und Fachzuordnungen bleiben erhalten.

**Positive Überraschungen:**
- **Pinsel-Editor mit Ziehen & Entwurfsschutz (`TimetableModule.tsx`, `timetableDraft.ts`):** `Übernehmen` — Extrem niedriger Pflegeaufwand und hoher Schutz vor Fehlbedienung.
- **Live-Schultagsstatus & Dashboard-Widget mit Abend-Umschaltung (`schoolDay.ts`, `TimetableWidget.tsx`):** `Übernehmen` — Trifft den Flur-Blick hervorragend.
- **Schulbedarf-Katalog mit Einkaufslisten-Sync (`SchoolSuppliesPanel.tsx`):** `Behalten (optional)` — Praktische Alltagshilfe vor dem Schreibwarenladen, sauber opt-in.
- **Optionaler ICS-Import:** `Behalten (optional)` — Nützlich als freiwillige Erweiterung, solange es den manuellen Kern nicht belastet.
- **Noten-, Zeugnis- & Trend-Engine (`SchoolGradesPanel.tsx`):** `Zurückbauen` *(oder strikt aus dem gemeinsamen Flur-Kontext lösen)* — Verletzt sowohl die Nicht-Erwartung als auch die Diskretionsregel der Persona.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Manuelle **Einzeltag-Ausnahmen** (Ausfall einzelner Stunden, geänderte Endzeit, Sonder-Tag wie Wandertag mit eigenem Hinweis) und **A-/B-Wochen** im Stundenplan ergänzen – inkl. Wirkung auf Endzeiten in Plan und Widget.
2. **`Hoch`:** **Vorabend-Packansicht** kindgerecht ausbauen: In `TimetableModule` nach Schulschluss automatisch den nächsten Schultag hervorheben und `pack` von einer reinen Textfeld-Konfiguration zu einer abhakbaren Pack-Checkliste für morgen weiterentwickeln (und im Default sichtbarer machen).
3. **`Mittel`:** Grundsatzentscheidung zu **Noten & Zeugnissen (`grades`)**: Entweder gemäß Persona zurückbauen oder – falls bewusst gewünscht – die Persona öffnen, Diskretionsschutz auf dem Wand-Tablet ergänzen und Sync optional/getrennt regeln.
4. **`Niedrig`:** Bei `tasks` prüfen, ob der automatische Lernplan-Generator (`buildStudyPlan`) standardmäßig eingeklappt/optionaler bleiben sollte, um die Aufgabenerfassung schlanker zu halten.

---

### Zyklus (`cycle`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Technisch zeigt „Zyklus“ viel Datenschutz-Bewusstsein (strikt lokal, neutrales Widget, Profil-Gate) und besticht visuell durch das interaktive Zyklus-Rad. Gleichzeitig untergraben vier konkrete Schwächen das Persona-Versprechen: kein echter Zugangsschutz (PIN) am Wand-Tablet, fehlendes Freitext-Notizfeld, voreingeschaltetes Fruchtbarkeitsfenster sowie leichte Lebenshilfe-Phasentexte.

**Kern-Erwartungen:**
- **Sekundenschnelles Erfassen und Korrigieren:** `Teilweise` — Starttag und Blutungsstärke sind in wenigen Tipps ohne Pflichtfelder erfasst; beim Korrigieren eines vergangenen Starttags lässt sich das Datum im Check-in jedoch nicht direkt verschieben (nur bei Zukunftseinträgen), sodass Löschen + Neu-Eintragen nötig ist.
- **Ehrliche Historie und realistische Prognose:** `Teilweise` — Durchschnittswerte (letzte 6 Zyklen), ehrliche Datenbasis-Hinweise (`basis`/`fallback`) und 6 Zyklus-Balken im Kalender-Tab sind sauber umgesetzt; eine explizite Schwankungsbreite (z. B. Min–Max-Spanne „26–33 Tage“) wird jedoch nicht ausgewiesen.
- **Freiwillige Zusatznotizen ohne Pflichtballast:** `Lücke` — Stimmung und 7 feste Symptome sind optional anklickbar, aber das im Datenmodell (`CycleDayLog.notes`) vorgesehene Freitext-Notizfeld fehlt im Check-in-Dialog (`CycleModule.tsx`) komplett (alte Notizen werden nur noch lesend angezeigt).
- **Sachlicher, respektvoller Umgang:** `Teilweise` — Grundton und Verhütungs-Disclaimer sind nüchtern, aber die eingeblendeten `phaseHints` unter dem Rad nutzen typische Ratgeber-Sprache.
- **Strenge Trennung pro Person:** `Teilweise` — Daten werden sauber pro `memberId` getrennt (`filterCycleLogs`), aber mangels Profilsperre kann jede Person am selben Gerät jedes andere Profil öffnen.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Verhütungs- oder Medizinprodukt:** `Eingehalten` — Klarer Hinweis (`estimateHint`), dass Schätzungen nicht zur Verhütung geeignet sind.
- **Kein erzwungener Kinderwunsch- oder Schwangerschaftsmodus:** `Verletzt` — In `defaultCycleSettings()` (`src/lib/cycle.ts`) ist `showFertileWindow: true` und `discreetMode: false` voreingestellt; Eisprung und fruchtbare Tage erscheinen also ungefragt ab dem ersten Start, statt strikt Opt-in zu sein.
- **Kein NFP-Spezialwerkzeug:** `Eingehalten` — Keine Basaltemperatur-, Zervixschleim- oder Wearable-Pflicht.
- **Keine Lebenshilfe- oder Esoterik-Sprache:** `Grenzwertig` — Unter dem Zyklus-Rad erscheinen standardmäßig Phasen-Ratschläge (`cycle.phaseHints` in `de.ts`, z. B. „Energie und Fokus steigen meist spürbar an – ideal für Neues“).

**Geräteperspektive, Vertrauen & Diskretion:**
Die Grundarchitektur ist vorbildlich privat: `cycle` liegt in `EXCLUDED_LOCAL_DOMAINS` (kein Familien-Sync), fehlt bewusst in „Mein Tag“, Voice und Benachrichtigungen, das `CycleWidget` zeigt ausschließlich einen neutralen Schloss-Einstieg, und die Kalenderfreigabe ist standardmäßig aus (und sonst nur neutral als „Private Erinnerung“). Dennoch entsteht auf dem gemeinsamen Wand-Tablet eine gravierende Vertrauenslücke: Das Profil-Gate schützt nur vor flüchtigen Blicken, nicht vor Neugier – ohne optionalen PIN-/Geräteschutz können Kinder, Eltern oder Gäste jedes Profil mit einem Tipp öffnen. Zudem landen Zyklusdaten im Klartext im allgemeinen HomeWally-Backup (`backup.ts`), und eine eigene „Alle meine Zyklusdaten löschen“-Funktion fehlt.

**Prüfszenarien:**
1. **Starttag in fünf Sekunden festhalten:** `Trifft` — Profil öffnen → Check-in → Blutung wählen → Speichern; schnell und ohne Pflichtabfragen.
2. **Arztfrage zuverlässig beantworten:** `Teilweise` — Letzter Periodenbeginn und Ø-Zykluslänge sind sofort ablesbar, die Schwankungsbreite (Min–Max) fehlt als Kennzahl und muss aus Balken geschätzt werden.
3. **Unregelmäßigen Zyklus korrigieren:** `Teilweise` — Historie und Prognose rechnen nach Änderung sauber neu, aber das Verschieben eines vergangenen Starttags erfordert manuelles Löschen des alten Tags plus Neueintrag.
4. **Diskretion am gemeinsamen Wand-Tablet:** `Teilweise` — Auf Startübersicht, Widget, Kalender (Standard) und per Sprache bleibt alles unsichtbar; sobald jedoch jemand die Zyklus-Wapp öffnet, liegen alle Profile ohne PIN zugänglich dahinter.
5. **Zwei Personen im selben Haushalt:** `Teilweise` — Daten und Prognosen sind logisch strikt getrennt, aber technisch ohne Zugangsschutz voneinander einsehbar.

**Positive Überraschungen:**
- **Interaktives, tastbares Zyklus-Rad (`CycleWheel.tsx`):** `Übernehmen` — Sehr ruhige, verständliche Orientierung inkl. Tastatur- und Drag-Bedienung.
- **Strikte Lokal-Only-Architektur + neutrales Widget + Profil-Gate:** `Übernehmen` — Starker Datenschutz-Grundstein für das Haushalts-Ökosystem.
- **Ein-Tipp-Stimmungs- & Symptom-Chips:** `Behalten (optional)` — Praktisch als freiwillige Ergänzung, sofern das Freitext-Notizfeld wieder nutzbar wird.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Defaults & Sprache schärfen — `showFertileWindow` standardmäßig auf `false` setzen (echtes Opt-in) und die Lebenshilfe-`phaseHints` entfernen oder rein sachlich-neutral formulieren.
2. **`Hoch`:** Zugangsschutz & Datenhoheit stärken — optionalen Profil-PIN (oder Geräte-Biometrie) für das Zyklus-Gate ergänzen sowie eine dedizierte Löschfunktion pro Profil (und Hinweis/Ausschlussoption beim Geräte-Backup) anbieten.
3. **`Hoch`:** Freitext-Notizfeld (`notes`) im Check-in wieder bearbeitbar machen.
4. **`Mittel`:** Min–Max-Zyklusspanne klar anzeigen und im Check-in auch für vergangene Einträge ein direktes Umhängen des Datums erlauben.

---

### Training (`training`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Die Wapp ist visuell hochwertig umgesetzt (schwebendes Tages-Karussell, 12-Wochen-Heatmap, ruhiges Wochen-Cockpit), folgt aber einer anderen Produkt-Metapher als die Persona: Statt eines flexiblen Trainings- und Fortschrittstagebuchs für Ausdauer, Kraft und Reha ist sie primär ein starrer Wochenplan-Abhak-Tracker mit optionalem Gewichts-/Körperfett-Modul.

**Kern-Erwartungen:**
- **Reibungsloses Loggen in wenigen Sekunden:** `Teilweise` — Geplante Einheiten lassen sich in einem Tipp abhaken (inkl. Undo-Toast). „Freies Training“ erfasst aber nur Kategorie, Titel und Minuten – weder Distanz (km), noch Notizen, noch ein Gefühl (wird still als `'good'` festgeschrieben), und es lässt sich nicht für vergangene Tage loggen (`todayKey` fest verdrahtet in `TrainingModule.tsx`).
- **Ehrlicher Fortschritt über Zeit:** `Teilweise` — Konstanz über 12 Wochen (`ConsistencyHeatmap`) und Wochenminuten sind stark dargestellt; die Entwicklung einzelner Leistungskennwerte (Distanz, Pace, Trainingsgewichte, Wiederholungen, Bestmarken) fehlt völlig.
- **Bezug zur letzten gleichen Einheit:** `Verfehlt` — Es gibt weder strukturierte Übungs-/Satz-/Gewichtsfelder noch eine Verlaufsliste vergangener Einheiten derselben Art; das Karussell blickt nur 7 Tage zurück (`CAROUSEL_PAST_DAYS = 7`), und Notizen hängen nur statisch am Plan-Eintrag, nicht am einzelnen Trainings-Log.
- **Frei definierbare Aktivitäten und realistische Ziele:** `Teilweise` — Nur 5 feste Kategorien (`strength`, `cardio`, `mobility`, `sport`, `hiit`), keine individuellen Wochen- oder Umfangsziele jenseits starrer Wochentags-Planeinträge; eine Krankheitspause erfordert das manuelle Pausieren jeder einzelnen Plan-Einheit.
- **Saubere Trennung pro Person:** `Teilweise` — Bei gesetztem Personenfilter sauber getrennt; im Standardzustand „Alle“ am Wand-Tablet vermischen `TrainingModule` und `TrainingWidget` jedoch alle Haushaltsmitglieder in einem gemeinsamen Wochenring, einer Minuten-Summe, einer Serie und einer gemeinsamen 12-Wochen-Heatmap.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein GPS-Tracker und kein Sensor-Labor:** `Eingehalten` — Kein Live-GPS, keine Zwangskopplung; Android Health Connect ist rein optional und lesend.
- **Keine Diät- oder Gewichtskontrolle:** `Verletzt` — Mit `TrainingWeight.tsx` ist ein kompletter Gewichts- und Körperfett-(%)-Tracker inkl. Zielgewicht und Ziel-Körperfett direkt in die Wapp eingebaut. Zwar ist das Feature standardmäßig aus (`weight: false`), widerspricht aber ausdrücklich der Persona-Anti-Zielsetzung.
- **Kein Haushalts-Wettkampf:** `Grenzwertig` — Keine Ranglisten oder Vergleiche zwischen Personen (gut!), aber ein `🔥 X Wochen Serie`-Badge im Wochenkopf; bei Unterbrechung verschwindet es immerhin still ohne rote Mahnung.
- **Kein Fitness-Streaming-Portal:** `Eingehalten` — Die drei Starter-Vorlagen sind simple, lokale Wochenplan-Presets ohne Video- oder KI-Ballast.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet überzeugt das Karussell für schnelles Abhaken nach dem Heim-Training; auf dem Smartphone fehlt jedoch der zentrale Mehrwert zwischen zwei Kraftsätzen oder nach einem Lauf (Werte vom letzten Mal ablesen, Distanz/Notiz eintragen). Kritisch für Vertrauen und Diskretion ist der optionale Gewicht-/Körperfett-Tab: Wie die Einstellungsnotiz selbst warnt, werden Gewicht und Körperfett bei aktiviertem Trainings-Sync (`SYNC_DOMAINS`) auf alle Familiengeräte übertragen und sind dort ohne Profilsperre für alle (auch Jugendliche oder Partner) einsehbar – und ein Ausblenden des Tabs stoppt den Sync nicht. Zudem kann am Wand-Tablet jeder fremde Einheiten abhaken oder löschen. Backup und Offline-Nutzung funktionieren verlässlich.

**Prüfszenarien:**
1. **Einheit in zehn Sekunden festhalten:** `Teilweise` — Aktivität und Dauer klappen über „Freies Training“ sehr schnell und aktualisieren den Wochenstand sofort, aber Distanz und kurze Notiz haben keine eigenen Felder.
2. **Kraftfortschritt beim nächsten Training ablesen:** `Verfehlt` — Weder Gewicht/Wiederholungen der letzten gleichartigen Einheit noch ein Fortschritts-Log sind strukturiert abrufbar oder dokumentierbar.
3. **Entwicklung über mehrere Wochen erkennen:** `Teilweise` — Regelmäßigkeit (12-Wochen-Heatmap) und Minuten pro Kategorie sind klar sichtbar, ein Kennzahl-Verlauf (z. B. Distanz oder Kraftwert) fehlt.
4. **Pause ohne Frust:** `Teilweise` — Nach zwei pausierten Wochen gibt es keine Schuld-Hinweise oder Fehlermeldungen, aber der aktive Wochenplan zeigt weiter `0/N` offen, solange nicht jede Einheit einzeln pausiert wird.
5. **Zwei unterschiedliche Sportler im selben Haushalt:** `Teilweise` — Im Personenfilter sauber getrennt, im Default „Alle“ am Wand-Tablet aber visuell und statistisch (Ring, Heatmap, Minuten) vermischt.

**Positive Überraschungen:**
- **Schwebendes Tages-Karussell (`TrainingCarousel.tsx`) mit Ein-Tipp-Abhaken:** `Übernehmen` — Sehr angenehme, ruhige Alltagsbedienung am Wand-Tablet und Smartphone.
- **12-Wochen-Konsistenz-Heatmap (`ConsistencyHeatmap`):** `Übernehmen` — Ehrliche, motivierende Langzeit-Rückschau ohne Druck.
- **Optionale Android Health-Connect-Anbindung (`src/native/healthConnect.ts`):** `Behalten (optional)` — Sinnvoller, freiwilliger Brückenbau für bestehende Sportuhren ohne Sensor-Zwang.
- **Starter-Vorlagen (`buildStarterPlan`):** `Behalten (optional)` — Guter Einstieg gegen leere Startseiten.
- **Gewichts- & Körperfett-Tab (`TrainingWeight.tsx`):** `Zurückbauen` *(oder bewusst auslagern/strikt privat trennen)* — Kollidiert direkt mit Nicht-Erwartung #2 und erzeugt unnötige Körperdaten-Sensibilität im Familien-Sync.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Produkt-Richtung klären (Logbuch vs. Wochenplan) & Einheiten-Protokoll ausbauen: Entscheiden, ob `training` um optionale Distanz, Übungs-/Satz-/Gewichtsnotizen pro *geloggter* Einheit (inkl. „Letztes Mal“-Anzeige und scrollbarem Verlauf >7 Tage) erweitert wird – oder ob die Persona bewusst auf „Wochenplan & Konsistenz“ fokussiert werden soll.
2. **`Hoch`:** Gewicht & Körperfett überdenken / datenschutzsicher abtrennen: Entweder gemäß Nicht-Erwartung #2 aus `training` entfernen oder (falls bewusst gewünscht) die Persona anpassen, strikt lokal/privat vom Trainings-Sync trennen und mit Profilschutz versehen.
3. **`Mittel`:** Personen-Aggregation im „Alle“-Modus entschärfen (getrennte Personen-Sektionen oder klare Einzelwahl statt vermischter Gesamt-Heatmap/Wochenring).
4. **`Mittel`:** Im „Freies Training“-Formular optionales Datum (Nachloggen), Notizfeld und Gefühl ergänzen sowie einen einfachen „Plan pausieren“-Schalter pro Person für Krankheit/Urlaub anbieten.

---

### Ausgaben (`finance`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Die Gruppen-Ausgaben rechnen exakt auf Cent-Basis, vermeiden Rundungsfehler und bleiben sauber vom Taschengeld getrennt. Dennoch klaffen deutliche Lücken zur Persona: Es fehlen prozentuale/individuelle Aufteilungen, ein echtes Taschengeld-Guthabenkonto mit Teilauszahlungen sowie jegliche Diskretion oder Kindersicherung am Wand-Tablet – während das eingebaute Fleißaufgaben-Bonus-System ausdrücklich gegen eine Nicht-Erwartung läuft.

**Kern-Erwartungen:**
- **Minimaler Erfassungsaufwand & flexible Aufteilung:** `Teilweise` — Schnelle Erfassung (Zweck, Betrag, Zahler, Beteiligte) mit `deviceMemberId`-Vorbelegung klappt in ~10 Sekunden. `Expense` und `ExpenseEditor` (`src/finance/FinanceExpenses.tsx`) unterstützen aber **ausschließlich Gleichverteilung** (`splitCents`); prozentuale oder individuelle Beträge fehlen komplett.
- **Glasklare, fehlerfreie Salden:** `Trifft` — Exakte Ganzzahl-Cent-Logik (`expenseBalances`, `suggestedSettlements`), minimale Ausgleichsvorschläge, klare Überzahlungs-Warnung (`paymentPreview`) und vollständige Gruppen-Historie.
- **Kindgerechter Taschengeld-Bereich:** `Teilweise` — Wiederkehrende Wochen-/Monatsraten (`AllowancePlan`) und visuelle Zeitleiste (`FinanceAllowanceLanes`) sind übersichtlich, aber es existiert **kein angespartes Guthabenkonto** und keine freie Ein-/Auszahlung (z. B. 4 € bar abheben).
- **Sauberes Ausgleichen und Korrigieren:** `Trifft` — Ein-Klick-Vorschlag bucht saubere Ausgleichszahlung (Historie bleibt erhalten), bestehende Ausgaben lassen sich im Verlauf direkt korrigieren oder löschen (mit Stale-Schutz), Salden aktualisieren sich fehlerfrei.
- **Unaufdringliche Orientierung:** `Lücke` — Gruppen trennen zwar Anlässe (z. B. Haushalt vs. Urlaub), aber es gibt keine Kategorien, keinen Zeitraum-/Monatsfilter und keine wiederkehrenden Haushaltsausgaben.
- **Reale Haushaltsstrukturen abbilden:** `Trifft` — Erwachsenen-Ausgaben (`expenses`) und Taschengeld (`allowance`, inkl. Teilnehmer-Auswahl über `builtInMembers.finance`) sind strikt getrennt und vermischen sich nie.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Online-Banking / Zahlungsdienst:** `Eingehalten` — Expliziter Hinweis `recordOnly`, reine Verrechnung.
- **Keine Buchhaltungs-/Steuersoftware:** `Eingehalten` — Keine Beleg-, Steuer- oder Depot-Funktionen.
- **Kein Kassenbon-Mikromanagement:** `Eingehalten` — Kein Einzelartikel-Zwang, kein Bon-Scan.
- **Kein vorwurfsvoller Ton & keine pädagogischen Belohnungsspielchen:** `Verletzt` — Im Ausgabenbereich sachlicher Ton, aber der Taschengeld-Bereich enthält ein komplettes Fleißaufgaben-Belohnungssystem (`chores`, `choreLogs`, „Bonus buchen“ mit Vorlagen wie Müll +1,50 €), was die Nicht-Erwartung direkt berührt.
- **Keine überladene Finanz-Expertensprache:** `Grenzwertig` — Alltagssprache ist überwiegend klar, aber der Splid-Sync-Dialog konfrontiert Web-Nutzer teils mit Technik-Begriffen (`Proxy`, `splidModeNoProxy`, unvollständige Fremdwährungs-Einträge).

**Geräteperspektive, Vertrauen & Diskretion:**
Rechnerisch absolut integer (Ganzzahl-Cents, Stale-Schutz, Backup & `SYNC_DOMAINS`-Sync `finance`). Kritischer Schwachpunkt ist der **völlig fehlende Schutz am gemeinsamen Wand-Tablet**: Es gibt weder einen Diskretionsmodus für Erwachsenen-Ausgaben noch eine Kindersperre/PIN. Jedes Kind und jeder Besuch kann sämtliche Haushaltsausgaben einsehen, Ausgaben ändern/löschen, eigene Taschengeld-Raten als „bezahlt“ abhaken oder sich selbst Bonus-Aufgaben gutschreiben.

**Prüfszenarien:**
1. **Zehn-Sekunden-Einkauf:** `Trifft` — In der Haushaltsgruppe über `+ Ausgabe` mit Betrag, Zweck und vorausgewählten Personen in wenigen Sekunden gebucht; Saldo und Ausgleichsvorschlag passen sofort.
2. **Ausgabe für eine Teilgruppe:** `Trifft` — Im `PersonPicker` lassen sich einzelne Beteiligte abwählen; Unbeteiligte bleiben unberührt.
3. **Taschengeld-Auszahlung am Samstag:** `Verfehlt` — Es gibt keinen laufenden Guthabenstand und keine Teilauszahlung (4 € bar abholen); nur feste Raten lassen sich pauschal abhaken, und Kinder könnten selbst Änderungen vornehmen.
4. **Fairer Monatsausgleich:** `Trifft` — Tipp auf den Ausgleichsvorschlag verbucht die Zahlung, setzt den Saldo auf 0 € und behält alle Einzelbuchungen im Verlauf.
5. **Tippfehler korrigieren:** `Trifft` — Über `Verlauf` → `Bearbeiten` lässt sich 125,00 € direkt auf 12,50 € ändern; alle Salden stimmen ohne Rundungsreste.

**Positive Überraschungen:**
- **Live-Import/Sync von Splid-Gruppen (`src/lib/splid.ts`):** `Behalten (optional)` — Praktisch für Haushalte/Urlaubsgruppen, die bereits Splid nutzen, sollte aber klar als optionale Erweiterung im Hintergrund bleiben.
- **Überzahlungs-Vorschau & Warnung (`paymentPreview`) + Undo bei Taschengeld-Auszahlung:** `Übernehmen` — Schützt zuverlässig vor Bedienfehlern.
- **Fleißaufgaben-/Bonus-Vorlagen (`chores`, `SporadicChoreModal`):** `Zurückbauen` *oder* `Behalten (optional)` — Nur nach bewusster Entscheidung: entweder als optionalen Toggle hinter den Taschengeld-Einstellungen verbergen und Persona anpassen, oder zurückbauen.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** **Diskretion & Kinderschutz einführen:** Optionaler Erwachsenen-/PIN-Schutz (oder Diskretionsmodus) für Ausgaben-Gruppen und Schreibaktionen im Taschengeld, damit Kinder ihren Stand sehen, aber nicht manipulieren können.
2. **`Hoch`:** **Taschengeld um echtes Guthabenkonto erweitern:** Laufendes Guthaben pro Kind (automatische Raten-Gutschrift + freie Ein-/Auszahlungen mit kurzem Zweck, z. B. „4 € bar für Buch“).
3. **`Mittel`:** **Flexible Aufteilung (prozentual / individuelle Beträge) & Zeitraum-/Kategorie-Überblick** ergänzen.
4. **`Mittel`:** **Grundsatzentscheidung zu Bonus-Aufgaben treffen:** Entweder hinter optionalem Toggle in den Einstellungen verbergen (und Persona anpassen) oder zugunsten eines klaren Taschengeldkontos zurückbauen.

---

### Haustiere (`pets`)

> Historischer Erstbefund vor den Umsetzungswellen. [Aktuelle Nachprüfung](#haustiere-nach-den-umsetzungswellen).

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Die Wapp glänzt als artgerechter Vorsorge- und Pflegekalender (Wurmkur, Impfung, Käfig, Aquarium, Terrarium) mit starken Tier-Steckbriefen. Ihr fehlt jedoch das zentrale Tages-Versprechen der Persona: schnelle Koordination mehrmaliger täglicher Routinen (Füttern morgens/abends, Gassi, mehrtägige Medikamentengabe mit echtem Urheber) sowie eine kompakte Sitter- und Notfall-Übersicht.

**Kern-Erwartungen:**
- **Mehrere Tiere individuell abbilden:** `Trifft` — `PetWizard` und `speciesFields()` passen Felder und Vorlagen sauber an 8 Tierarten an (Hund bis Fisch/Reptil/Pferd), ohne fachfremde Pflichtfelder.
- **Eindeutiger Tagesstatus gegen Doppelversorgung:** `Verfehlt` — `PET_INTERVALS` kennt minimal `daily` und blockt in `completePetCareTask` (`src/lib/pets.ts`) eine zweite Erledigung am selben Tag; es gibt weder Tageszeit-Slots (morgens/abends) noch Vorlagen für Füttern/Gassi. Zudem übergibt `PetsModule.tsx` `memberId = undefined`, sodass im Protokoll der Standard-Zuständige statt der real ausführenden Person landet.
- **Wichtige Gesundheits- und Stammdaten griffbereit:** `Teilweise` — Chip-/Ringnummer, Geburtsdatum, Gewicht (Einzeltext, kein Verlauf), Tierarzt inkl. `tel:`-Link und Futterhinweise sind vorhanden, aber im Steckbrief hinter zugeklappten `<details>` (`PetFacts`) versteckt. Eigene Felder für Allergien/Unverträglichkeiten, Notdienst, Impf-Historie und laufende Medikation (Dosierung/Dauer) fehlen.
- **Erinnerung an seltene, wichtige Intervalle:** `Trifft` — Intervall-Aufgaben (`weekly` bis `1y`) mit Vorlauf (`leadDays`), Dringlichkeits-Gruppen, Kalender-Export (`expandPetEvents`) und Dashboard-Widget (`PetsWidget`) funktionieren zuverlässig.
- **Kompakte Sitter-Übersicht:** `Lücke` — Keine gebündelte Vertretungs- oder Notfallansicht (Futter, Tabus, Routinen, Tierarzt auf einen Blick).
- **Einfache Bedienung für alle Altersgruppen:** `Teilweise` — Klare Touch-Ziele (`44px`) und Undo-Toast; aber zum Abhaken muss jede nicht-erste Karte erst aufgeklappt werden, und das Dashboard-Widget (`DeadlineList`) erlaubt kein direktes Abhaken.

**Ausdrückliche Nicht-Erwartungen:**
- **Keine IoT-/GPS-Hardware-Zentrale:** `Eingehalten` — Vollständig manuell und lokal/sync-basiert.
- **Keine Diagnose-/Therapie-KI:** `Eingehalten` — Keinerlei Symptom- oder Behandlungslogik.
- **Kein Haustier-Social-Network:** `Eingehalten` — Rein haushaltsintern, keine Feeds oder Stammbäume.
- **Keine Mikrodokumentation:** `Eingehalten` — Kein Zwang zu Leckerli- oder Minuten-Logs.
- **Keine überladene Finanz-/Versicherungsbuchhaltung:** `Eingehalten` — Nur optionale Stammdaten zu Versicherung/Policennummer, keine Kostenstatistiken.

**Geräteperspektive, Vertrauen & Diskretion:**
Offline voll nutzbar, in Backup und `SYNC_DOMAINS` (`pets`) integriert; `canUndoPetCare` und Stale-Dialoge schützen verlässlich vor Doppelbuchungen. Am Wand-Tablet leidet der Vorbeigehen-Check an fehlenden Tages-Routinen und fehlender Urheber-Erfassung; auf dem Smartphone sind Chipnummer und Futterhinweise beim Tierarzt erst nach Aufklappen von „Weitere Details“ lesbar. Einen Kinderschutz gegen versehentliches Ändern/Löschen von Steckbriefen oder Dosierungen gibt es nicht (nur `ConfirmDialog` beim Löschen), und für Sitter existiert kein begrenzter Gast-Einblick.

**Prüfszenarien:**
1. **Doppel-Fütterung verhindern:** `Teilweise` — Nur über selbst angelegte tägliche Einzelaufgaben („Füttern morgens“) lösbar; Uhrzeit erscheint unter „Erledigt heute“, aber nicht, *wer* tatsächlich gefüttert hat.
2. **Mehrtägige Medikamentengabe koordinieren:** `Verfehlt` — Weder Tageszeit-Slots noch befristete Kur-Dauer (z. B. 5 Tage) oder echter Geber-Stempel vorhanden.
3. **Unterwegs beim Tierarzt auskunftsfähig sein:** `Teilweise` — Chipnummer, Gewicht und Tierarzt lassen sich finden (hinter `Steckbriefe` → `Weitere Details`) und Gewicht überschreiben, aber es gibt keinen Gewichtsverlauf und keine gezielte Impf-Übersicht.
4. **Urlaubsvertretung einweisen:** `Lücke` — Futterhinweise liegen tief im Steckbrief, Unverträglichkeiten haben kein Feld, und es gibt keine gebündelte Sitter-Übersicht.

**Positive Überraschungen:**
- **Tierart-adaptiver Assistent & Spezialfelder (`PetWizard`, `speciesFields` für Aquarium, Terrarium, Vogel, Pferd):** `Übernehmen` — Echter Alltagsmehrwert für Haushalte mit Nicht-Standard-Tieren.
- **Kalender-Provider (`expandPetEvents`) & Tier-Verknüpfung in Geburtstagen (`petLookup`):** `Übernehmen` — Sinnvolle Vernetzung ohne Ballast.
- **Direkt anrufbare Tierarzt-Nummer (`tel:`-Link) & Undo-Sicherung:** `Übernehmen` — Praktisch im Ernstfall und fehlertolerant im Alltag.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** **Tages-Routinen (Füttern/Gassi/Medikation) ergänzen:** Schnelle 1-Tipp-Tageschecks mit Mehrfach-Slots (morgens/mittags/abends), befristeter Medikamenten-Kur und echter Erfassung der ausführenden Person (oder Persona bewusst auf „Pflege- & Vorsorgekalender“ zuschneiden).
2. **`Hoch`:** **Notfall- & Sitter-Ansicht sowie Allergien/Notdienst sichtbar machen:** Chipnummer, Allergien/Tabus, Futtermenge und Tierarzt/Notdienst prominent im Steckbrief (nicht hinter `<details>`) und als kompakte Sitter-Karte bündeln.
3. **`Mittel`:** **Gewichtsverlauf & Impf-Nachweis ergänzen:** Statt Überschreiben des Gewichts-Textfelds einfache Verlaufsliste; letztes Impfdatum direkt im Tier-Steckbrief ablesbar machen.
4. **`Niedrig`:** Direkt-Abhaken auf Karten/Widget ohne Aufklappen und optionaler Bearbeitungsschutz für Kinder.

---

### WG (`flatshare`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Handwerklich ist die WG-Wapp ein sehr angenehmes, luftiges und gleichberechtigtes „WG-Brett“ (Wer ist da?, WG-Zettel, gemeinsame Basics mit Einkaufs-Übergabe, Hausregeln). Gegen das breite Produktversprechen des Titels „WG“ verfehlt sie jedoch die beiden größten klassischen WG-Kernbedürfnisse – Putzplan-Rotation und WG-Kasse/Kostenausgleich –, weil diese in HomeWally unverbunden in den eigenen Wapps `cleaning` und `finance` leben.

**Kern-Erwartungen:**
- **Faire, flexible Aufgaben-Rotation (Putzplan):** `Verfehlt` — In `flatshare` gibt es keinerlei Putzplan, Rotation, Dienst-Tausch oder Abwesenheits-Pausierung (historisch früher enthalten laut Migrations-Code in `src/lib/backup.ts`, inzwischen vollständig in `cleaning` ausgelagert ohne Brücke aus `flatshare`).
- **Transparente WG-Kasse / Kostenaufteilung:** `Verfehlt` — Keine Ausgabenerfassung, keine Aufteilung und kein Saldenausgleich in `flatshare` (liegt getrennt in `finance`, ohne Verknüpfung oder Hinweis).
- **Gemeinsame Infos an einem Ort:** `Teilweise` — Hausregeln (`rules`) und angepinnte Zettel decken Absprachen, WLAN oder Gäste-Regeln ab, es fehlen aber dedizierte WG-Stammdaten (z. B. Vermieter, Mülltage), und auf dem Board sind vorab nur 2 Regeln sichtbar (Rest im `BoardManager`-Modal).
- **Saubere Übergabe bei Ein- und Auszug:** `Teilweise` — Teilnehmerwechsel über `MiniAppMembersPicker` / Familienmitglieder bereinigt Präsenz sauber (`pruneFlatshareMember`) und zerstört nichts; eine echte Auszugs-Abrechnung oder Turnus-Übergabe existiert mangels Kasse/Putzplan nicht.
- **Sachlicher Ton auf Augenhöhe:** `Trifft` — Freundlicher, neutraler, hierarchiefreier Ton ohne Schuldzuschreibung.

**Ausdrückliche Nicht-Erwartungen:**
- **Keine vollwertige Buchhaltungs- oder Banking-App:** `Eingehalten` — Kein Buchhaltungs- oder Bank-Ballast.
- **Kein Überwachungs- oder Strafsystem:** `Eingehalten` — Keine Strafgelder, Rankings oder „Schand-Listen“.
- **Keine Eltern-Kind-Hierarchie:** `Eingehalten` — Alle Mitbewohner agieren gleichberechtigt ohne Admin-Abnahmezwang.
- **Keine Vermischung mit Privatem:** `Eingehalten` — Bewohnerkreis über `MiniAppMembersPicker` eingrenzbar, rein WG-bezogene Board-Inhalte.
- **Kein eigener WG-Messenger:** `Eingehalten` — Kurze, anpinnbare Aushang-Zettel statt Chat-Verlauf.

**Geräteperspektive, Vertrauen & Diskretion:**
Layout und Ergonomie sind sowohl auf dem Wand-Tablet (Container-Queries, große Post-its, starkes `FlatshareWidget` in allen Größen) als auch auf dem Smartphone (horizontal scrollbare Präsenzleiste bei >3 Bewohnern) exzellent. Vertrauen wird gut unterstützt: WG-Zettel zeigen Urheber (`authorId`) und Datum, und Löschen von Zetteln, Vorräten und Regeln ist über konfliktsicheres Undo (`deleteBoardItem`, 7-s-Toast) abgesichert. Da keine Geldschulden angezeigt werden, entsteht vor Besuch am Flur-Tablet kein Finanz-Diskretionsbruch (nur der Status „✈️ Weg“ ist offen lesbar). Offline-Betrieb, Backup und Family Sync (`createFlatshareAdapter`) funktionieren zuverlässig. Kleine Code-Reste: `FlatshareNote.color` ist im Editor/Rendering ungenutzt (Karten nutzen die Personenfarbe) und `FlatshareSupply.lastBuyerId` wird beim Abhaken nie gesetzt oder angezeigt.

**Prüfszenarien:**
1. **Putzplan-Tausch ohne Diskussion:** `Verfehlt` — Kein Putzplan vorhanden (Nutzer muss separat `cleaning` aktivieren und finden).
2. **Gemeinsamer Einkauf & Ausgleich:** `Verfehlt` — Keine WG-Kasse/Kostenaufteilung vorhanden (nur Verbrauchs-Status `ok`/`low` + Übergabe an `shopping`; Ausgleich liegt separat in `finance`).
3. **Alltagsblick in der Küche:** `Verfehlt` (für Putz-/Müll-Zuständigkeit) — Präsenz, Aushänge und leere Basics sind in Sekunden ablesbar, aber nicht, wer für Küche oder Müll eingeteilt ist.
4. **Mitbewohner-Wechsel:** `Teilweise` — Neue Person ist sofort im Präsenz-Streifen, als Zettel-Autor und mit Zugriff auf alle WG-Regeln dabei; finanzieller Ausgleich und Rotations-Übernahme fehlen.

**Positive Überraschungen:**
- **WG-Anwesenheits-Status („Zuhause / Uni / Fokus / Weg / Gäste“):** `Übernehmen` — Perfekt für Klausurenphasen, Besuch und Alltagskoordination am Wand-Tablet & im Widget.
- **WG-Basics-Ampel (`ok`/`low`) mit 1-Tipp-Übergabe an den Einkauf:** `Übernehmen` — Trifft den realen Spülmittel-/Klopapier-Alltag ohne Verwaltungsaufwand.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch` (Produktentscheidung):** Entweder die Persona & Benennung bewusst auf **„WG-Brett“** (Präsenz, Aushang, WG-Basics, Hausregeln) fokussieren und klare Querverweise/Brücken zu `cleaning` (Putzplan) und `finance` (WG-Kasse) anbieten – **oder** kompakte Putzplan-/Kassen-Zusammenfassungen aus `cleaning`/`finance` direkt ins WG-Dashboard einbinden, damit „WG“ das intuitive Komplettversprechen einlöst.
2. **`Mittel`:** Klare Abgrenzung der WG-Notizen zur allgemeinen `pinboard`-Wapp schärfen (bei paralleler Nutzung entsteht sonst Doppelpflege).
3. **`Niedrig`:** Unbenutzte Alt-Felder bereinigen oder nutzen (`FlatshareSupply.lastBuyerId` beim Zurücksetzen auf `ok` setzen & anzeigen – „zuletzt gekauft von …“ passt super zur WG-Fairness! – und `FlatshareNote.color` entweder anbieten oder entfernen).

---

### Standby (`frame`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Optisch ist Standby als wohnlicher Bilderrahmen mit sanfter Überblendung, Passepartout-Modus und acht liebevollen Uhren eine echte Zierde fürs Wand-Tablet. Funktional klaffen jedoch drei spürbare Lücken gegen zentrale Alltagserwartungen: die Ruhezeit wird nachts nicht zuverlässig respektiert (`useWakeLock(true)`), ein Foto lässt sich beim Anschauen nicht pausieren, und es gibt keinen direkten Smartphone-zu-Wand-Tablet-Fotofluss.

**Kern-Erwartungen:**
- **Das Bild steht im Mittelpunkt:** `Trifft` — Tiefschwarzes Vollbild, ruhiger 1,6-s-Crossfade, optionale dezente Infos (Uhr, Datum, Wetter, Termine) und stilvoller Passepartout-Modus (`PhotoFrame.tsx`, `frame.css`).
- **Müheloses Bestücken & Ausmisten:** `Teilweise` — Lokal auf demselben Gerät gelingen Mehrfach-Auswahl (`addFiles`) und Ein-Tipp-Aktivieren/Deaktivieren sehr leicht (endgültiges Löschen ist allerdings hinter langem Drücken/Kontextmenü versteckt). **Lücke:** Da `photos` streng lokal bleibt (`EXCLUDED_LOCAL_DOMAINS`), lassen sich Lieblingsfotos nicht bequem am Smartphone auswählen und automatisch am Wand-Tablet anzeigen – nur manuelles WebDAV/Nextcloud oder ein extern befüllter Android-Ordner (`FrameSettingsPlugin`) dienen als technischer Umweg.
- **Ansehnliche Formate ohne Kopf-Abschneiden:** `Teilweise` — Mit `Ganzes Foto` (`contain` + weicher Blur-Hintergrund) und `Passepartout` (`mat`) existieren hervorragende Modi. **Aber:** Standardmäßig steht `DEFAULTS.fit` in `src/lib/frame.ts` auf `cover` („Füllen“) samt aktivem Zoom (`motion: true`) – gemischte Hochformat-Porträts werden am Querformat-Tablet ab Werk oben/unten beschnitten!
- **Sanft rein, sofort raus:** `Teilweise` — Automatischer Bildschirmschoner-Timer (Standard allerdings `0` = Aus), manueller Sofortstart (auch direkt aus dem Fotos-Widget) und schnelles Aufwachen per Tipp funktionieren flüssig. **Lücke:** Es gibt **keinen Pause-Knopf** zum Festhalten eines Bildes – im Bildschirmschoner-Modus beendet jeder Tipp sofort Standby (auch Wischen geht nicht), und im manuellen Modus läuft der Wechsel-Timer trotz eingeblendeter Steuerung weiter (`PhotoFrame.tsx`).
- **Rücksicht auf den Raum:** `Lücke` — `PhotoFrame.tsx` fordert bedingungslos `useWakeLock(true)` an. Durch den ref-gezählten Wake-Lock (`createWakeLockCounter`) bleibt der Bildschirm nachts auch während der Ruhezeit wach, solange nicht zusätzlich Android-Power-Saving (`sleepEnabled`, Standard `false`!) aktiviert wird; im Web/PWA gibt es überhaupt keine Ruhezeit-Dimmung oder Nacht-Rücknahme (im hellen Passepartout-Modus besonders grell).

**Ausdrückliche Nicht-Erwartungen:**
- **Keine komplette Fotomediathek:** `Eingehalten` — Bewusste Einzel-Auswahl (lokal skaliert auf max. 2560 px), kein Kamera-Auto-Upload; Ordner-/WebDAV-Sync bleibt optional in den Einstellungen verborgen.
- **Kein Bildbearbeitungsprogramm:** `Eingehalten` — Keine Filter, Sticker oder Collagen-Tools.
- **Keine Jahrmarkt-Diashow:** `Grenzwertig` — Übergänge sind wunderbar ruhig (kein Ton, respektiert `prefers-reduced-motion`), aber das fehlende Nacht-Verhalten verstößt gegen „kein grelles Dauerleuchten mitten in der Nacht“.
- **Kein Sperrbildschirm-Hindernis:** `Eingehalten` — Ein Tipp (oder Back/Escape) führt unmittelbar zurück in die aktive Nutzung.

**Geräteperspektive, Vertrauen & Diskretion:**
Am Wand-Tablet überzeugt Standby als ruhiger Dauerbetrieb (inkl. Burn-in-Drift bei Solo-Uhr), doch die Smartphone-Perspektive („auf der Couch bestücken“) läuft ins Leere, weil Fotos gerätelokal sind. Vertrauen & Diskretion sind solide: Es laufen nur bewusst gewählte Bilder, ein Tipp auf eine Kachel nimmt ein unpassendes Foto sofort als Veto aus der Wiedergabe, und eigene Fotos bleiben lokal. Zu beachten: Im Standby-Wetter (`FrameWeather`) fehlt eine Veraltungs-Prüfung, und aktivierte `Termine` zeigen im Raum ggf. auch persönlichere Einträge (Standard ist immerhin `false`).

**Prüfszenarien:**
1. **Gemischte Lieblingsfotos einspielen:** `Lücke` — Vom Smartphone direkt aufs Wand-Tablet geht ohne WebDAV/Ordner-Sync nicht; lokal am Tablet eingespielte Hochformat-Porträts werden im Standard (`cover`) beschnitten.
2. **Sofort starten, verweilen, aufwachen:** `Teilweise` — Starten und sofortiges Aufwachen klappen tadellos, aber Verweilen/Pausieren fehlt komplett (und im Screensaver-Modus fehlt auch Weiterblättern).
3. **Unpassendes Bild entfernen:** `Trifft` — Sofortiges Ausblenden aus der Show per Ein-Tipp; endgültiges Löschen per Long-Press + `ConfirmDialog` funktioniert, ist aber etwas versteckt.
4. **Ruhezeit respektieren:** `Verfehlt` — Im Web/PWA keine Reaktion auf die Ruhezeit; auf Android hält `PhotoFrame`s `useWakeLock(true)` den Bildschirm trotz `sleepInQuietHours` wach, sofern `sleepEnabled` nicht extra eingeschaltet wurde.

**Positive Überraschungen:**
- **8 gestaltete Digital-/Analog-Uhren (inkl. Wortuhr & Klappzahlen) mit Solo-Modus & Burn-in-Drift (`Clocks.tsx`):** `Übernehmen` — Wertet Standby enorm auf, auch ganz ohne Fotos.
- **Passepartout-Bilderrahmen (`mat`) & weicher Blur-Hintergrund (`contain`):** `Übernehmen` — Wohnliche Lösung gegen Verzerrung und schwarze Balken.
- **Fotos-Widget mit Direktstart ab aktuellem Bild (`PhotosWidget.tsx`):** `Übernehmen` — Stimmiger Übergang vom Dashboard in den Vollbild-Rahmen.
- **Freie Unsplash-Motive (`MotifBrowser`, feste Auswahl über picsum.photos):** `Behalten (optional)` — Netter Einstieg für leere Tablets, aber klar zweitrangig hinter eigenen Familienfotos.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Ruhezeit-Fehler beheben — `PhotoFrame` darf in der Ruhezeit keinen bedingungslosen `useWakeLock(true)` setzen; zusätzlich sanfte Nacht-Abdunkelung oder automatisches Pausieren von Standby in der Ruhezeit (auch im Web/PWA) vorsehen.
2. **`Hoch`:** Default-Fit auf `contain` (oder intelligente Hochformat-Schonung) umstellen, damit Porträts nicht ab Werk beschnitten werden, und eine simple Pause-Funktion beim Betrachten ergänzen.
3. **`Mittel`:** Smartphone→Wand-Tablet-Lücke bewusst entscheiden: Entweder einfachen lokalen/synchronisierten Foto-Transfer einführen oder in `specs/personas/frame.md` ehrlich dokumentieren, dass Bestückung direkt am Tablet bzw. per Ordner/WebDAV erfolgt.
4. **`Niedrig`:** Foto-Löschen neben Long-Press über ein klar erkennbares Optionen-Symbol zugänglicher machen.

---

### Wetter (`weather`)

**Gesamturteil:** `Spannungsfeld / Nachschärfen nötig` — Für den schnellen Morgenblick aus Armeslänge ist Wetter hervorragend gelungen: ruhig, werbefrei, kontraststark und dank 15-Minuten-Nowcast, UV-Schutzzeit, Pollen und amtlichen DWD-Warnungen sehr alltagstauglich. Dem steht jedoch eine eklatante Lücke gegenüber: Das sowohl in der Persona als auch in der eigenen HomeWally-Store-Tagline versprochene **Regenradar existiert schlicht nicht**.

**Kern-Erwartungen:**
- **Antwort in drei Sekunden:** `Trifft` — `WeatherModule` (`NowCard`, `Timeline`, `Week`) und das Dashboard-`WeatherWidget` zeigen aktuelle & gefühlte Temperatur, Tages-Min/Max, Stundenverlauf und 7-Tage-Überblick sofort lesbar.
- **Verständliches Regenradar:** `Verfehlt` — Es gibt **keine Radarkarte, keinen Ortsmarker und keinen abspielbaren Wolken-/Schauerverlauf** (`Forecast.tsx`, `src/lib/weather.ts`), obwohl sogar `de.ts` (Z. 372 & 2777) explizit „Regenradar“ verspricht. Vorhanden ist lediglich eine 2-Stunden-Niederschlags-Balkenleiste (`NowcastStrip`).
- **Alltagsrelevante Kennzahlen statt Zahlenwüste:** `Trifft` — Temperatur, gefühlte Kälte, 2h-Niederschlag, DWD-Warnungen, Stundenkurve und 7 Tage dominieren klar; Zusatzwerte sitzen ruhig in antippbaren Kacheln (`WeatherSummary.tsx`).
- **Ehrliche Aktualität:** `Trifft` — `WeatherModule.tsx` nennt `Stand HH:MM`, kennzeichnet `· Veraltet` (> 20 Min. oder Fehler), meldet `Warnstatus unbekannt` und sperrt Daten von gestern (`canShowWeather` → `weather.expired`). **Kleiner Bug außerhalb des Hauptmoduls:** `FrameWeather` (`src/weather/WeatherChip.tsx`) im Standby prüft nicht auf `weatherIsStale`/`canShowWeather` und kann offline veraltete Werte zeigen.
- **Fester Wohnort, optionaler Nebenblick:** `Teilweise` — Zuhause (`places[0]` mit 🏠) bleibt im Dashboard, Kalender und Standby immer fest (`useHomeWeather`). Im Wetter-Modul lässt sich per Pill schnell ein zweiter Ort prüfen, bleibt danach aber als `activeId` gespeichert statt automatisch zurückzuspringen; zudem löst die Open-Meteo-Suche reine Postleitzahlen nicht auf (`Places.tsx` bittet um Ortsnamen).

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Profi-Wetterdienst:** `Grenzwertig` — Auf der Hauptfläche angenehm schlicht, doch in den Detail-Modals (`WeatherTiles.tsx`) und acht separaten Cockpit-Widgets (`WeatherCockpitWidgets.tsx`) stecken klare Profi-Werte wie **Taupunkt**, **Luftdruck (hPa) mit 3-Std.-Tendenz**, Sichtweite, Beaufort-Skala sowie `PM2.5`, `PM10`, `NO₂` und `O₃` in µg/m³. Da sie eingeklappt bzw. optional sind, stören sie den Schnellblick aber nicht.
- **Keine Nachrichten- und Werbe-Schleuder:** `Eingehalten` — Komplett werbefrei und sachlich (Open-Meteo, Bright Sky / DWD, CAMS).
- **Kein Dauer-Tracking:** `Eingehalten` — Kein Hintergrund-GPS; einmalige Standortabfrage nur auf Klick, gespeicherte Koordinaten werden auf ~1 km gerundet (`round()` in `src/lib/weather.ts`; kleines Detail: `locateWeatherPlace` sendet vorab ungerundete Koordinaten ans Reverse-Geocoding).
- **Keine träge Karten-Akrobatik:** `Eingehalten` — Zwangsläufig mangels Karte.

**Geräteperspektive, Vertrauen & Diskretion:**
Vom breiten Wand-Tablet-Cockpit bis zum Smartphone (kompakter Orts-Picker + Sheet) und zum mitwachsenden Dashboard-Widget (`s`–`xl`) ist Wetter exzellent auf beide Geräte abgestimmt. Es ist für alle im Haushalt und Gäste offen und speichert keine exakte Wohnadresse (~1 km Rundung). Offline reagiert das Hauptmodul sehr ehrlich; im `WeatherWidget` verschwinden bei > 20 Min. Verbindungsabbruch allerdings alle Werte hinter „Ort · Veraltet“, während `FrameWeather` im Standby veraltete Werte gar nicht abfängt.

**Prüfszenarien:**
1. **Morgen-Blick im Vorbeigehen:** `Trifft` — In unter fünf Sekunden aus einem Meter Abstand ablesbar (Temperatur, gefühlt, Tagesverlauf, Regenhinweis, Warn-Chips).
2. **Regenfenster prüfen:** `Verfehlt` — Kein Regenradar vorhanden; nur die 2-Stunden-Nowcast-Leiste liefert eine rein zeitliche Einschätzung ohne Karte und Zugrichtung.
3. **Wochenende vergleichen:** `Trifft` — 7-Tage-Leiste (`Week`) vergleicht Samstag und Sonntag auf gemeinsamer Temperaturskala inkl. Sonnenstunden, Regen-% und mm; Antippen öffnet den jeweiligen Stundenverlauf.
4. **Offline-Ehrlichkeit prüfen:** `Trifft` — Im Wetter-Modul sauberer Zeitstempel, Veraltungs-Hinweis und Ablauf-Sperre für gestrige Daten (Nachbesserung nur im Standby-Chip nötig).

**Positive Überraschungen:**
- **15-Minuten-Regen-Nowcast („Regen ab etwa 15:30“):** `Übernehmen` — Beantwortet die Haustür-Frage oft schneller als ein Radar (ergänzt es, ersetzt aber keine Karte).
- **Amtliche DWD-Unwetterwarnungen über Bright Sky inkl. Verhaltenshinweisen:** `Übernehmen` — Seriös, auffällig und direkt alltagsrelevant.
- **UV-Schutzfenster („Sonnenschutz wichtig 11–16 Uhr“) & Pollenflug:** `Übernehmen` — Konkrete, handlungsleitende Familieninfos statt roher Zahlen.
- **8 Wetter-Cockpit-Widgets & Profi-Details (Taupunkt, Luftdruck-Tendenz, Einzel-Schadstoffe):** `Behalten (optional)` — Unaufdringlich in Modals/optionalen Widgets versteckt, sollte aber nicht weiter anwachsen.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** Regenradar-Widerspruch auflösen — Entweder ein schnelles, schlichtes Regenradar mit Ortsmarker & Play-Verlauf ergänzen ODER Store-Tagline/Beschreibung (`de.ts`) sowie `specs/personas/weather.md` ehrlich auf den 2-Stunden-Regen-Nowcast ausrichten.
2. **`Mittel`:** `FrameWeather` (`src/weather/WeatherChip.tsx`) mit `canShowWeather` / `weatherIsStale` absichern, damit im Standby niemals Wetter von gestern als aktuell hängt; Koordinaten vor dem Reverse-Geocoding auf ~1 km runden.
3. **`Niedrig`:** Ortssuche für deutsche Postleitzahlen ermöglichen (oder Suchfeld klarer auf „Ortsname“ begrenzen) und im `WeatherWidget` bei kurzer Offline-Phase ggf. den letzten Stand mit klarer Zeitmarke anzeigen.

---

### Timer (`timer`)

**Gesamturteil:** `Schwach / Umbau nötig` — Das taktile mechanische Drehrad mit Ratschen-Klicks und die Sprachansage sind haptisch und optisch hervorragend umgesetzt. Die Wapp verfehlt jedoch ihr zentrales Produktversprechen: In der Oberfläche lässt sich nur ein einziger Timer betreiben, ein Preset-Tipp überschreibt laufende Timer kommentarlos, über andere Wapps fehlt jedes sichtbare Ablauf-Signal, und auf Smartphones im Hintergrund gibt es keine OS-Benachrichtigung.

**Kern-Erwartungen:**
- **Mehrere parallele Timer ohne Verwechslung:** `Verfehlt` — `TimerModule.tsx` zeigt ausschließlich `orderedTimers(activeTimers)[0]` an, und jeder Start über Preset oder Formular ruft `setSingleTimer()` auf, was `activeTimers` auf `[item]` zurücksetzt und laufende Timer still löscht. Paradoxerweise unterstützt `timer/store.ts` bis zu 8 parallele Timer, `TimerWidget.tsx` zeigt mehrere an und die Sprachsteuerung ruft `addTimer()` auf – per Sprache gestartete Paralleltimer bleiben in der Timer-Wapp jedoch unsichtbar!
- **Sofortiger Start ohne Hürden:** `Trifft` (mit kleinem Reibungspunkt) — Zeit drehen und starten geht ohne Pflichtname; allerdings steht `autoStart` standardmäßig auf `false` (`DEFAULT_TIMER_SETTINGS`), sodass ein Antippen einer Schnellwahl („Tee 3 Min.“) den Timer erst vorlädt statt direkt zu starten. Außerdem gibt es keine eigenen Favoriten (nur feste Kategorien oder Wiederholung aus dem Verlauf).
- **Klare Fernlesbarkeit und Priorität:** `Teilweise` — Das große Drehrad (`2.55rem`) ist für einen Timer hervorragend aus zwei Metern ablesbar, versagt aber bei parallelen Zeiten mangels Anzeige weiterer Timer.
- **Flexible Bedienung während des Laufs:** `Trifft` — Laufende Zeiten lassen sich pausieren, fortsetzen, direkt am Drehrad oder per `−5 / −1 / +1 / +5` nachjustieren und am Ende per `↻` wiederholen.
- **Eindeutiges, beherrschbares Ablauf-Signal:** `Teilweise` — Beim Ablauf ertönt ein einzelner kurzer 2-Ton-Gong (`playSound('reminder')`) plus optional einmalige Sprachansage (`announceOnFinish`). Es gibt **kein globales Ablauf-Banner** über andere Wapps hinweg (in `App.tsx` fehlen Timer im `reminder-stack`), **keine wiederholte Erinnerung** und **keine Überfälligkeits-Anzeige** (`+02:30`), sondern nur ein statisches `✓`.
- **Unbedingte Zuverlässigkeit im Hintergrund:** `Teilweise` — Beim Wapp-Wechsel innerhalb der offenen App tickt `ensureTimerWatcher()` (`App.tsx`) zuverlässig weiter. Im Smartphone-Hintergrund oder bei ausgeschaltetem Bildschirm greift jedoch **keine native Android-Benachrichtigung** (`localNotifications.ts` plant nur `reminders`, `waste`, `meds`, `birthdays`) – sobald das System den WebView drosselt, geht der Alarm verloren.

**Ausdrückliche Nicht-Erwartungen:**
- **Kein Morgenwecker:** `Eingehalten`.
- **Kein Sport- oder HIIT-Intervalltrainer:** `Eingehalten` (lediglich ein optionaler „5 Min. Pause“-Button nach Pomodoro-Presets).
- **Keine Zeiterfassung oder Produktivitäts-Statistik:** `Grenzwertig` — Zwar hinter dem „Verlauf“-Button versteckt, zeigt der Kopf aber ein Tagesminuten-Badge (`todayMinutes min`) und das Verlaufsmodal summierte Zeiten/Sitzungszähler (`totalStats`) plus einen „Jetzt beenden“-Log-Button – ein Überbleibsel der alten `study-timer`-Mini-App.
- **Keine Smart-Home-Automatisierung:** `Eingehalten`.
- **Kein Pflichtfeld-Zwang beim Start:** `Eingehalten` — Leeres Namensfeld nutzt automatisch den Standardnamen „Timer“.

**Geräteperspektive, Vertrauen & Diskretion:**
Auf dem Wand-Tablet besteht hohes Versehens-Risiko: Ein einzelner Tipp auf `✕ Abbrechen` löscht einen laufenden 45-Minuten-Timer ohne Rückfrage, und ein Tipp auf irgendein Preset rechts überschreibt den laufenden Timer kommentarlos. Während der Ruhezeiten unterdrücken `playSound` und `speak` den Ton – ohne globales visuelles Banner verpufft das Timer-Ende in anderen Wapps dann komplett unbemerkt. Beim Familien-Sync überträgt `createTimerAdapter()` nur die abgeschlossenen Verlaufs-Sitzungen, **nicht** laufende Timer; das ist akustisch sinnvoll, wird in der UI aber nirgends erklärt.

**Prüfszenarien:**
1. **Drei parallele Zeiten beim Kochen:** `Verfehlt` — Sobald nach „Ofen (28 Min.)“ der zweite Timer „Nudeln (9 Min.)“ gestartet wird, löscht `setSingleTimer` den Ofen-Timer spurlos.
2. **Laufenden Timer spontan verlängern:** `Trifft` — Per `+5`-Button oder Drehen am laufenden Rad sofort erledigt (funktioniert aktuell aber nur für den einen Timer).
3. **Pünktliche Meldung trotz Wapp-Wechsel:** `Teilweise` — Bei geöffneter App ertönen einmaliger Gong und Sprachansage mit Namen („Nudeln“), aber es erscheint kein sichtbares Banner zum direkten Quittieren in der anderen Wapp; im Smartphone-Standby entfällt der Alarm mangels OS-Benachrichtigung.
4. **Wiederkehrende Haushaltszeit mit einem Griff starten:** `Teilweise` — „Stoßlüften (8 Min.)“ gibt es weder in den festen Presets noch als speicherbaren eigenen Favoriten; man kann es nur über den Verlauf wiederholen, sofern es dort noch steht (und bei Default `autoStart: false` sind es zwei Griffe).

**Positive Überraschungen:**
- **Taktiles mechanisches Drehrad mit Ratschen-Klick (`TimerDial`, `playDialTick`):** `Übernehmen` — Unverwechselbare, direkte Bedienung, die sich auf dem Wand-Tablet großartig anfühlt.
- **Sprachansage beim Ablaufen (`announceOnFinish`):** `Übernehmen` — Sehr alltagstauglich in der Küche mit nassen Händen.
- **Vorkonfigurierte Kategorien (Küche / Fokus / Familie):** `Behalten (optional)` — Gute Basis, sollte aber durch eigene Haushalts-Favoriten ergänzt werden.
- **Minuten-Statistik & Tages-Badge (`todayMinutes`, `totalStats`):** `Zurückbauen` — Legacy-Zeiterfassung statt Haushalts-Timer; ein reiner „Zuletzt genutzt“-Schnellstart genügt.

**Priorisierte Maßnahmen (zur Entscheidung):**
1. **`Hoch`:** **Echte Multi-Timer-Oberfläche** wiederherstellen (`addTimer` statt `setSingleTimer`, alle laufenden Timer sichtbar mit klarer Hervorhebung des als Nächstes ablaufenden Timers, Drehrad als fokussierte Schnell-Einstellung/Detail des ausgewählten Timers).
2. **`Hoch`:** **Globales Ablauf-Banner** in `App.tsx` (wapp-übergreifend sichtbar & quittierbar, mit Überfälligkeits-Zähler `+MM:SS`) sowie **OS-Benachrichtigungen** (`localNotifications.ts` / Android-Alarm) für zuverlässige Smartphone-Hintergrundalarme ergänzen.
3. **`Hoch`:** **Schutz vor versehentlichem Abbruch** (Bestätigung bei aktiv laufendem Timer oder Undo-Toast; niemals stilles Überschreiben durch Presets).
4. **`Mittel`:** **Eigene Schnellstart-Favoriten** ermöglichen (inkl. Direktstart-Default prüfen) und die Minuten-Statistik im Kopf zurückbauen.
