# HomeWally – Technische Entwicklungs-Checklisten

Diese Datei bündelt die verbindlichen Detail-Checklisten zu [AGENTS.md](../AGENTS.md) und [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md).

---

## 1. Export, Import, Reset, Demo-Daten & Familien-Sync

Jedes Feature mit Nutzereinstellungen oder gespeicherten Daten muss durchgängig in Sicherung, Wiederherstellung, Demo-Modus und Familien-Sync integriert sein.

- **Key-Konvention:** Alle `persisted()`-Stores (`src/lib/persisted.ts`) – inklusive Wapp-Einstellungen (`fc.<id>.settings`) – tragen den Präfix `fc.`, damit `resetApp()` (`src/lib/demoData.ts`) sie automatisch mitlöscht.
- **Backup-Integration (`src/lib/backup.ts`):**
  1. `BackupData` um Daten- **und** Einstellungs-Store erweitern.
  2. `buildBackup()` exportiert den Store-Zustand.
  3. `parseBackup()` liest abwärtskompatibel (ältere Backups ohne das Feld bleiben importierbar).
  4. `applyBackup()` stellt via `.restore(...)` wieder her.
  5. Round-Trip- und Abwärtskompatibilitäts-Test in `src/lib/backup.test.ts` ergänzen; bei großen Datenbereichen `settings.backup.intro` in `src/i18n/de.ts` & `en.ts` aktualisieren.
- **Nie exportieren:** Geheime API-Schlüssel (Gemini/OpenAI/Traffic sowie `settings.proxyKey` – lokale Keys beim Import behalten), große Binärdaten in IndexedDB (lokale Fotos), gerätespezifische Hardware-Telemetrie (`fc.batteryHistory`), flüchtige UI-Zustände.
- **Demo-Daten (Pflicht für Built-in-Wapps außer reiner Hardware wie `apps`/`battery`):**
  - Realistische, sprachabhängige (`de`/`en`) Beispieldaten mit `demoId()` in `loadDemo()` (`src/lib/demoData.ts`).
  - `removeDemo()` entfernt alle Demo-Einträge rückstandslos, ohne Familiendaten zu verändern.
  - `demoSummary()` / `useDemoSummary()` berücksichtigen den Bereich; `src/lib/demoData.test.ts` prüft echte inhaltliche Assertions.
  - Externe `.wapp`-Pakete starten mit sinnvollen zweisprachigen Starter-Daten und speichern ausschließlich über `HomeWally.storage`.
- **Familien-Synchronisierung (Pflicht-Klassifikation für jede neue Built-in-Wapp):**
  - Jede Built-in-Wapp wird explizit in `SYNC_DOMAINS` (Standard für Haushalts-/Familien-Wapps) oder `EXCLUDED_LOCAL_DOMAINS` (nur Binärdaten, Hardware, geheime Links oder streng Persönliches wie `cycle`) eingeordnet (`scripts/design-contracts.test.mjs` prüft Vollständigkeit).
  - Für synchronisierte Domains:
    1. `backends/firebase/firestore.rules` (`validDomain`) + neue Regelversion/SHA-256 in `backends/firebase/template.v1.json` & `template.mjs` (inkl. Vorgänger-Hash in `knownPreviousRules`).
    2. `backends/firebase/domain-sync.mjs` (`EXTENDED_DOMAINS`) & `src/lib/familyDomains.ts` (`SYNC_DOMAINS`, `EXTENDED_SYNC_DOMAINS`, `DOMAIN_PREREQUISITES`, `DomainPayloadMap`).
    3. Adapter (`read`, `apply`, `subscribe`) + `DOMAIN_TO_MODULE` in `src/lib/familyDomainBridge.ts` (nie `demo`-Einträge, Foto-Data-URLs, API-Keys oder rein lokale UI-Koordinaten hochladen).
    4. Tests in `src/lib/familyDomains.test.ts` & `scripts/family-domain-live.test.mjs`, sowie `public/privacy.html` (DE & EN).

---

## Fachlogik und Datenschutz

- **Ein Vorgang, dieselben Regeln.** Wapp, Widget, Kalender, Sprache und Benachrichtigungen verwenden gemeinsame fachliche Funktionen für Zuordnung, Fälligkeit, Reihenfolge, Grenzen und erlaubte Aktionen. Bei gleicher Person, Zeit und Freigabe müssen sie zum selben Ergebnis kommen. Ein anderer Einstieg darf die Bestätigung nicht umgehen.
- **Daten anderer Wapps nur über Provider.** Die Wapp, der die Daten gehören, bietet sie in [`dataSources.tsx`](../src/modules/dataSources.tsx) mit einem neutralen Vertrag an (Wetter und Ort zu Hause, Termine, schulfreie Tage, Schulzeiten, Gerichte, Geburtstage, fälliger Putzplan, offener Kassenausgleich). Sie kennt ihre Konsumenten nicht, lädt selbst und bietet nie Veraltetes an. Der Konsument fragt mit `useHasSource`/`<FromSource>`, gestaltet die Anzeige selbst und läuft ohne die Daten normal weiter. Ist die Wapp aus, verschwinden Daten und zugehörige Schalter. Direkte Importe aus einer anderen Wapp sind nicht erlaubt; `design-contracts` prüft das für jeden Wapp-Ordner. Werkzeuge ohne eigene Daten, die mehrere Wapps brauchen, liegen neutral in `src/lib` (`icsFetch`, `locate`, `mapTiles`, `noteStyle`). Der Rahmen (Startseite, Sprache, Backup, Sync, Einstellungen) ist keine Wapp: Er bedient alle Wapps und darf ihre Daten direkt lesen. Die Gegenrichtung, in der Wapps Einträge in eine Sammelstelle geben (Kalender, „Mein Tag“, Einkauf), bleibt bei `calendarProviders`, `dayProviders` und `shoppingProviders`.
- **Sicht ist kein Recht.** Erst Geräteberechtigung, Teilnehmerkreis und aktivierte Funktionen bestimmen, dann filtern. „Alle“ umfasst nur zulässige Daten. Einen fehlenden Filter von einer explizit leeren Freigabe unterscheiden. Keine ausgewählten Fotos bedeutet keine Fotos. Eine veraltete Profil-ID darf weder alle noch die erste Akte öffnen.
- **Diskretion auf jedem Ausgabeweg.** Vor der Ausgabe auch Titel, Personen, Anzahlen und Zeitmuster auf mögliche Rückschlüsse prüfen. Das gilt für Widget und Vorschau, Kalender, Banner, Sprachantwort, Standby und Android-Benachrichtigungen. Ohne Freigabe nichts ableiten oder vorlesen. Backup und Familien-Sync folgen ihren eigenen Datenfreigaben aus §1, nicht dem sichtbaren Filter.
- **Kontext festhalten.** Beim Start Person, Ziel und Zeitraum eindeutig binden. Vor dem Schreiben Existenz, aktuellen Stand und Berechtigung erneut prüfen. Bei Konflikt nicht still auf ein anderes Ziel ausweichen. Beispiel: Eine Lernphase für Lea wird nach einem Filterwechsel nicht Ben gutgeschrieben.
- **Genau einmal ausführen.** Doppeltipp, wiederholten Sprachauftrag mit derselben Aufruf-ID und Wiederholung nach Verbindungsabbruch gegen denselben Vorgang absichern. Bewusst wiederholbare Aktionen wie eine Mengenerhöhung nicht pauschal entprellen. Rückgängig darf keine späteren fremden Änderungen überschreiben.
- **Änderungsumfang zeigen.** Vor folgenreichen Importen, Ersetzungen und Regelwechseln betroffene Personen, Daten und Zeitraum sowie übersprungene Einträge zeigen. Erst nach Bestätigung schreiben. Bei Kapazitätsgrenzen nichts still verdrängen. Erfolg erst nach tatsächlicher Übernahme melden; bei Teilerfolg benennen, was übernommen wurde und was offen bleibt.
- **Entwürfe schützen.** Bei Fehlern oder abgebrochenem Wechsel Eingaben erhalten. Vor unbeabsichtigtem Verwerfen warnen. Für sensible Entwürfe ausdrücklich festlegen, wann sie nur im Speicher bleiben und wann sie gelöscht werden. Nie automatisch absenden.

## 2. Sprachsteuerung & Sprachausgabe

- **TTS ausschließlich über `src/native/speech.ts`:** Immer `speak()` / `stopSpeaking()` verwenden – **niemals** `window.speechSynthesis` direkt aufrufen (durch ESLint gesperrt; Android WebView besitzt kein `speechSynthesis`).
- **Einstellungen & Ruhezeit:** `voice.speak` bei Sprachantworten und `soundSettings` (inkl. Ruhezeit in `src/lib/sounds.ts`) bei automatischen Ansagen beachten.
- **Gespräch und Aktivierungswort trennen:** Konfiguration ist keine Startbestätigung. Bereitschaft erst nach bestätigtem Start anzeigen, nicht bei Pause, Test oder Fehler. Texteingabe erst nach Übergabe an einen sendebereiten Kanal leeren. Beim Beenden Ressourcen freigeben und verspätete Antworten der alten Sitzung ignorieren.
- **Sprachbefehle (`src/voice/`):**
  - `src/voice/command.ts`: neue Intents, JSON-Schema, `ShowRequest` / `GAME_IDS` sowie `germanPrompt` / `englishPrompt` pflegen.
  - `src/voice/geminiLive.ts`, `openaiLive.ts`, `liveTools.ts`, `liveSession.ts`, `apply.ts`, `VoiceButton.tsx`, `answers.tsx`: Kontext, Ausführung, kurze natürliche Rückmeldung (`speech`) und möglichst Undo.
  - `src/voice/voice.test.ts`: Tests für Parsing, `GAME_IDS`/Prompt-Abdeckung und Ausführung.
- **Dokumentation & Nutzer-Übersicht:** `VOICE_COMMANDS.md` **und** `VOICE_COMMAND_GROUPS` in `src/settings/VoiceTab.tsx` (plattformspezifisch via `isNative`) zeitgleich aktualisieren (`scripts/voice-docs.test.mjs`).

---

## 3. Dual-Plattform: PWA (Browser) & Android-App (Capacitor)

- Plattform-Erkennung über `capabilities` (`src/native/platform.ts`) bzw. `isNative` (`src/native/launcher.ts`).
- Android-exklusive Funktionen (Launcher, Akku, App-Info/Deinstallation, Systemleisten, Wake-Word) im Web sauber ausblenden statt defekte UI zu zeigen.
- `android/app/src/main/AndroidManifest.xml`: notwendige `<uses-permission>` und nicht-zwingende `<uses-feature android:required="false" />` pflegen; Berechtigungs-Ablehnung verständlich abfangen (unter Android möglichst mit `openAppInfo()` / `openAndroidSettings()`).
- Native Wrapper unter `src/native/` defensiv typisieren und gegen Web-Aufrufe absichern; alle `@PluginMethod`-Einträge in `AppLauncherPlugin.java` konsistent halten (`scripts/design-contracts.test.mjs`).
- Bei Vollbild-/Theme-Änderungen `meta[name="theme-color"]` (PWA) und `setSystemBars` (Android) synchron halten.

---

## 4. Mehrsprachigkeit (i18n)

- Alle sichtbaren und gesprochenen Texte ausschließlich über `t(...)` (`src/i18n/`), niemals hartcodiert.
- Identische Schlüsselstruktur in `src/i18n/de.ts`, `src/i18n/en.ts` und weiteren registrierten Sprachen (`src/i18n/i18n.test.ts` erzwingt Parität).
- Daten, Zeiten, Zahlen, Sortierungen und Pluralformen über `locale()` / `t(..., { n })`.

---

## 5. Dashboard-Widgets & Größenstufen

- Sinnvolle Größenvarianten (`s` 1×1, `m` 2×1, `t` 1×2, `l` 2×2, `xl` 3×2) mit echtem Informations-Mehrwert pro Stufe prüfen; Normal- und Bearbeitungsmodus testen.
- **Inneres Padding:** Alle Widgets (außer Full-Bleed wie `PhotosWidget`) benötigen konsistentes inneres Padding (`padding: 2px 14px 12px`).
- **Einheitliches `<Head>` ohne Symbol links oben:** Dashboard-Widgets zeigen im Kopf links oben kein Symbol (nur Titel + optionales rechtes Meta-Badge); auch eingebettete Wetter-Cockpit-Kacheln blenden ihr Kopf-Symbol im Dashboard aus. In der Widget-Auswahl (`WidgetGallery.tsx`) werden für alle Wapp-Kategorien stilkonforme `<GlyphIcon />`-Symbole verwendet (`scripts/design-contracts.test.mjs`).
- **Initial-Bundle-CSS:** Widget-Styles gehören in `src/dashboard/dashboard.css`, nie nur in lazy Modul-CSS.
- **Vorschau & Registrierung:** Statische zweisprachige Vorschau in `src/dashboard/previewData.ts`; vollständige Registrierung in `src/lib/dashboard.ts`, `src/dashboard/widgets/index.tsx`, `src/i18n/*` und `src/lib/demoData.test.ts`.
- **Einstieg und Rückweg:** Mit denselben Testdaten in jeder angebotenen Größe den angezeigten Eintrag öffnen. Ziel, Person und Datum abgleichen, zur selben Dashboard-Seite zurückkehren. Im Bearbeitungsmodus darf die Inhaltsaktion nicht auslösen.
- Große Zahlen/Timer in die `--display`-Selektoren von `src/wally.css` und `src/themes.css` aufnehmen.

---

## 6. Layout, Animationen, Formulare & Pflicht-Bausteine

- **CSS-Schichten (`@layer`):** Reihenfolge `app`, `modules`, `themes` einhalten; Modul-CSS in `@layer modules`, Theme-Overrides in `src/themes.css` / `src/wally.css` (`@layer themes`).
- **Responsive-Muster (`scripts/responsive-css.test.mjs`):**
  - Ab `280 px` in `repeat(auto-fill/auto-fit, minmax(…))` immer `minmax(min(100%, 320px), 1fr)`.
  - Keine 1200 px breiten Einspalter im Querformat (2-Spalten-Split oder `max-width`).
  - 7-Tage-Wochen ab `1180 px` 7-spaltig (`repeat(7, minmax(0, 1fr))`).
  - Eigene mehrspaltige Modal-Raster in `@layer modules` mit eigener `@media (max-width: 520px)`-Einspalter-Regel.
- **Pflicht-Komponenten („Pit of Success“):**
  - Kopf & Filter: `<ModuleHeader>`, `<WappToolbar>`, `<ViewTabs>`
  - Bestätigungen & Hinweise: `<ConfirmDialog>` (nie `confirm`/`alert`/`prompt`), `<OverlayToast>` (schwebend oben mittig, nie inline im Dokumentfluss)
  - Einstellungen: `<Group>`, `<Row>`, `<Switch>`, `<OptionGroup>`, `<FeatureOrderList>`, `<PersonPicker>` (nie `<select>` für Personen, nie rohe `m.color` ohne `personSegmentColors`)
- **Formulare & Leerzustände:** Inputs mit großzügigem Padding (`10px 14px`), `1.5px solid var(--line-strong)` und Fokus-Highlight; zentrierte Empty States ohne doppelte Hinzufügen-Buttons und ohne `++`-Präfix.
- **Animationen:** Ruhige Übergänge (`160–320 ms`, GPU-freundlich), Hin- und Rückweg (`useModalClose()`), strikte `prefers-reduced-motion: reduce`-Unterstützung.

---

## 7. Spiele-Standards

- **Drei Feedback-Säulen:** Audio (`playSound()` respektiert Stummschaltung/Spiele-Ton/Ruhezeit), Haptik (`haptic()`), GPU-schonendes visuelles Feedback.
- **Progression & Highscores:** Schneller Einstieg in Stufe/Level 1 (30–60 s), danach ansteigend; Stufen-Spiele mit 3 klaren Stufen (*Leicht / Mittel / Schwer*), Arcade-/Duell-Spiele mit fortlaufenden Levels; eigener Bestwert + Familien-Highscore direkt auf `<GameStart>`.
- **Schiene & Reihum:** Jedes Spiel meldet seinen laufenden Stand mit `useLiveScore()`; die Schiene (`Rail.tsx`, Rechnung in `logic/rail.ts`) macht daraus Plätze und Überholmanöver. Bei Zeit und Schlägen sinkt das Gesicht. Nach der Runde führt `<Result>` direkt zur nächsten Person. Duelle nennen beide Namen (`useDuelNames()`).
- **Monat & Immer:** `submitResult()`/`submitWin()` schreiben den bleibenden Rekord und denselben Wert unter `<brett>@JJJJ-MM` in `fc.games.records`. Nur der laufende Monat bleibt stehen. Bleibende Rekorde ändert der Monatswechsel nie.
- **Geänderte Regeln:** Sind Ergebnisse nicht mehr vergleichbar, bekommt das Spiel ein neues Brett (z. B. `gems2`). Das alte bleibt in `leaderboard.ts` als `retired` lesbar und wird nie umgerechnet oder gelöscht.
- **Spielmoment:** Regeln und Auslöser liegen getestet in `src/games/logic/` (`moments.test.ts`), das Bild nur in der Komponente. Zeitlupe, Splitter und Nachlauf entfallen bei reduzierter Bewegung, das Ergebnis bleibt gleich. Ziehen hat immer eine Tipp-Alternative (`AimControls`).

---

## 8. Performance & Ressourcen-Effizienz (Wand-Tablet)

- Zeit-Abos minimal halten (`useToday()` für Mitternacht, `useMinute()` nur in kleinen Blatt-Komponenten).
- Listen/Raster mit `useMemo` / `React.memo` absichern; lokale UI-Zustände (Scroll, Pinch, Drafts) nicht in globale Contexts heben.
- Move-/Scroll-Handler über `requestAnimationFrame` bündeln, Persistenz erst bei `pointerup`/`touchend`; keine wiederholten Layout-Reads während Gesten.
- Haupt-Scrollcontainer mit `overscroll-behavior: contain` / `contain: layout style` isolieren; sparsam mit großflächigem `backdrop-filter`.
- Lazy-Module gestaffelt über `preloadWhenIdle` vorladen; keine großen Binärdaten beim Start synchron laden.
- Mitglieder-Löschung (`src/store.tsx`) bereinigt verwaiste Referenzen in neuen Stores sauber.

---

## 9. Tests, Dokumentation & Releases

- Neue Logik, Stores, Wrapper und Bugfixes mit gezielten Vitest-Tests absichern.
- Bei Änderungen mit mehreren Einstiegen denselben Vorgang über die betroffenen Wege prüfen. Für kritische Schreibvorgänge auch den gespeicherten Zustand nach Fehler, Wiederholung und erneutem Laden nachweisen. Bei Zeitbezug eine kontrollierte Uhr verwenden (z. B. Tageswechsel oder zwei konkurrierende Inaktivitätsfristen).
- Vor Fertigmeldung / Commit laufen `npm run check` (`typecheck`, `lint`, `format:check`, `test`) und `npm run build` fehlerfrei (unter Windows via `npm.cmd`).
- Benutzerrelevante Änderungen prägnant in `README.md` dokumentieren.
- **Releases (siehe auch [docs/RELEASE_CHECKLIST.md](../docs/RELEASE_CHECKLIST.md)):**
  - Ein normales *„commit und push“* pusht nur `main` und setzt **niemals** ein Release-Tag (`v*`).
  - Bei ausdrücklichem Release-Auftrag: Tags prüfen, bei Bedarf `package.json` + `package-lock.json` konsistent hochzählen und committen, annotiertes Tag `v<version>` erstellen, `main` + Tag pushen, GitHub-Actions-Lauf prüfen.
