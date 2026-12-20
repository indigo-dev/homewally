# HomeWally – Entwicklungs-Richtlinien & Feature-Checkliste

Diese Datei definiert verbindliche Qualitäts- und Architektur-Anforderungen für **jede** Änderung und jedes neue Feature in diesem Repository. Alle Punkte müssen vor Abschluss einer Aufgabe geprüft und umgesetzt sein – ohne dass der Nutzer erneut danach fragen muss.

**Vor jeder UI-Arbeit [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) lesen.** Die Richtlinie ist für Kern, integrierte und externe Wapps, Widgets und Einstellungen verbindlich. Die relevanten Entwurfsfragen aus Abschnitt 9 vor der Umsetzung beantworten und die Abnahmeliste danach prüfen. Frühere Layoutstudien dienen der Anschauung.

---

## 0. Leitprinzip: Einfachheit (Simplicity)

Unser oberstes Produkt- und Design-Credo für HomeWally und jede neue oder überarbeitete Wapp ist **Einfachheit**:

- **Vertrauter Rahmen, eigener Charakter.** Bedienorte, Personenwahl und Rückwege bleiben einheitlich. Pro Ansicht führt eine Aufgabe. Bewährte Mechaniken wie das freie Verschieben und Skalieren von To-do-Zetteln und das Blättern zwischen plastischen Tonnen bleiben erhalten. Die passende Darstellung wird für jede Funktion einzeln gewählt.

- **Einfach starten:** Jede Wapp beginnt schlank mit den wesentlichen Basis-Funktionen. Optionale Erweiterungen werden bewusst erst in den Einstellungen zugeschaltet statt Nutzer mit Funktionsfülle zu erschlagen.
- **Komplexität abstrahieren statt durchreichen:** Wir machen komplizierte Dinge einfach. Wir verlieren uns nicht in Detail-Reglern, unnötigen Filterleisten, Stat-Boxen oder überladenen Optionen – wir abstrahieren Komplexität weg und finden Lösungen, die Anspruchsvolles selbstverständlich und mühelos wirken lassen.
- **Raum & Luft lassen:** Wo Platz vorhanden ist (insbesondere auf Wand-Tablets), lassen wir bewusst Raum und Weißfläche, statt jede Ecke mit Kacheln, Zählern oder Zusatzleisten vollzupacken.
- **Blick auf das Wesentliche lenken:** Jede Ansicht führt das Auge ruhig und eindeutig auf das Wichtigste – das Nächste, was ansteht oder zu tun ist (z. B. der nächste Geburtstag prominent hervorgehoben, darunter klar geordnet die nächsten 12 Monate).
- **Zentrale Hauptschalter & Progressive Disclosure in allen Einstellungen (verbindlich):** Jede optionale Funktion und jeder Einstellungsbereich beginnt ganz oben mit der **zentralen Grundentscheidung** (Master-Toggle wie *Sprachsteuerung*, *Energiesparen*, *Ruhezeit*, *Erinnerungen*). Solange eine Funktion ausgeschaltet ist oder eine zwingende Voraussetzung fehlt (z. B. kein API-Schlüssel), bleiben sämtliche nachgelagerten Optionen ausgeblendet. Dasselbe gilt kaskadierend für Unter-Optionen (z. B. *Geräte-Stimme* nur bei aktivem Vorlesen, *OK-Wally-Test* nur bei aktivem Aktivierungswort, *Assistent-Hinweis* nur bei aktiver Sprachsteuerung) – wir zeigen dem Endanwender immer nur das, was für ihn gerade wirklich relevant ist.

---

## 1. Alle Designs (Stile) sowie Hell- und Dunkelmodus

**Farbrollen gemäß [Designrichtlinie, Abschnitt 6](DESIGN_SYSTEM.md#6-farbe-und-visuelle-hierarchie).** Der Stil bestimmt die Umgebung und den gemeinsamen Bedienakzent. Keine Wapp-spezifischen Akzente für Navigation, Aktionen, Kopfzeilen oder Widgets. Personen- und Kategoriefarben werden ausschließlich bei der Darstellung zentral harmonisiert (B). Reale Objekte behalten ihre gewählten Originalfarben und Farbkombinationen (A). Zustände zusätzlich durch Symbol oder Text vermitteln. Pro Ansicht führt eine inhaltliche Farbrolle.

HomeWally unterstützt **8 Stile** (`<html data-style="...">`: `wally`, `classic`, `clear`, `flow`, `aurora`, `minimal`, `robot`, `minimum`) und **2 Farbmodi** (`<html data-mode="light|dark">`).

- **Nur Design-Tokens verwenden:** Keine hartcodierten hellen/dunklen Hintergrund- oder Textfarben (`#fff`, `#000`, `rgba(0,0,0,...)`), außer gezielt mit geprüfter Kontrastwirkung in beiden Modi. Immer CSS-Custom-Properties nutzen: `--bg`, `--surface`, `--surface-2`, `--sheet`, `--tint-base`, `--line`, `--line-strong`, `--text`, `--muted`, `--accent`, `--accent-text`, `--today`, `--today-text`, `--ok`, `--danger`, `--radius`, `--shadow`.
- **Glas-Themes (`aurora`, `clear`, `flow`) besonders beachten:**
  - `--surface` ist in Glas-Themes halbtransparent. Dialoge, Modals, Sheets, Popover, Menüs und Vollbild-Overlays dürfen **niemals** durchsichtig über darunterliegendem Inhalt stehen.
  - Für solche Ebenen immer `var(--sheet, var(--surface))` (oder eine deckende Fläche) und ggf. `backdrop-filter` verwenden.
- **CSS-Kaskadenschichten (`@layer`) einhalten:** Die Reihenfolge `app`, `modules`, `themes` (in `index.html` definiert) respektieren. Modul-CSS gehört in `@layer modules`, Theme-Overrides in `src/themes.css` bzw. `src/wally.css` (`@layer themes`), damit Stile nicht durch ungeschichtete Regeln überschrieben werden.
- **Schriftarten & Typografie-Tokens durchgängig einhalten:** Jedes Design definiert eine eigene Grundschrift sowie ggf. `--display`- und `--mono`-Schriftarten (`src/themes.css` / `src/wally.css`). In Modulen, Widgets (insbesondere Uhr, Countdown, Wetter, Akku) und Formular-Controls niemals starre Fremd-Schriftarten hartcodieren; neue große Zahlen-, Zeit-, Temperatur- oder Überschrift-Klassen müssen in den jeweiligen Display-/Mono-Selektoren aller Stile eingetragen werden.
- **Icons & Glyphen:** In Nicht-`classic`-Stilen werden `.ui-glyph` ausgeblendet und `.ui-icon` (SVG mit `stroke: currentColor`) eingeblendet. Neue Icons über `src/components/Icon.tsx` bereitstellen, damit sie sich automatisch an Stil und Modus anpassen.
- **Aktive Filter und Kontrast.** Solide aktive Standard-Chips (`.chip.on`) verwenden `var(--accent)` und `var(--accent-text)`. In der integrierten Personenleiste gilt das für „Alle“. Ausgewählte Personensegmente verwenden die harmonisierte Personenfarbe als deckende Füllung mit kontrastgeprüfter Schrift. Getönte aktive Chips ohne `<Avatar>` (z. B. Verkehrsmittel, Fach oder Kategorie) müssen die Klasse `.tinted` tragen, damit `color: var(--text)` in allen Stilen und Modi erhalten bleibt.
- **Systemleisten & Vollbild:** Bei Änderungen an Vollbild-Overlays, Hintergründen oder Theme-Wechseln sicherstellen, dass `meta[name="theme-color"]` (PWA) und `setSystemBars` (Android in `src/App.tsx` / `AppLauncherPlugin.java`) farblich und beim Icon-Kontrast konsistent bleiben.
- **Wand-Tablet-Ergonomie (Landscape & Touch):** Großzügige Touch-Ziele, gute Lesbarkeit aus Armeslänge und konsistente Abstände (siehe auch Abschnitt 7 zu modulübergreifenden Layout-Richtlinien).

---

## 2. Export, Import, Reset, Demo-Daten & Persistenz

Jedes neue Feature mit Nutzereinstellungen oder gespeicherten Daten muss durchgängig in Sicherung, Wiederherstellung und Demo-Modus eingebunden sein.

- **Key-Konvention:** Alle `persisted()`-Stores (`src/lib/persisted.ts`) – inklusive Wapp-Einstellungs-Stores wie `fc.<id>.settings` – müssen den Präfix `fc.` tragen (z. B. `fc.birthdays`), damit der Werksreset (`resetApp()` in `src/lib/demoData.ts`) sie automatisch mitlöscht.
- **Vollständige Backup-Integration in `src/lib/backup.ts`:**
  1. `BackupData` um das neue Feld erweitern (Daten-Store **und** ggf. Einstellungs-Store).
  2. `buildBackup()` exportiert den Store-Zustand (oder das Feld liegt bereits in `AppConfig` / `config.settings`).
  3. `parseBackup()` liest das Feld abwärtskompatibel ein (ältere Backups ohne das Feld müssen fehlerfrei importierbar bleiben!).
  4. `applyBackup()` stellt den Store via `.restore(...)` wieder her.
- **Demo-Daten für jede Wapp (Pflicht):**
  - Jede neue Built-in-Wapp (Ausnahme: reine Android-Hardware-/Launcher-Wapps wie `apps`/`battery`) **muss** in `src/lib/demoData.ts` realistische, sprachabhängige (`de`/`en`) Beispieldaten mit `demoId()`-Markierung in `loadDemo()` anlegen.
  - `removeDemo()` muss sämtliche Demo-Einträge (inkl. Referenzen auf Demo-Mitglieder) rückstandslos entfernen, ohne eigene Daten der Familie zu verändern.
  - `demoSummary()` / `useDemoSummary()` müssen den neuen Demo-Bereich berücksichtigen, und `src/lib/demoData.test.ts` muss echte inhaltliche Assertions (keine pauschalen `true`-Platzhalter) prüfen.
  - Externe `.wapp`-Pakete starten direkt nach Installation mit sinnvollen, zweisprachigen Starter-Presets/Beispieldaten (oder einem klaren „Beispieldaten laden“-Weg) und speichern ausschließlich über `HomeWally.storage` (dadurch automatisch im HomeWally-Export/-Import enthalten).
- **Tests & Beschreibung:**
  - Round-Trip- und Abwärtskompatibilitäts-Test in `src/lib/backup.test.ts` ergänzen.
  - Bei größeren neuen Datenbereichen den Hinweistext `settings.backup.intro` in `src/i18n/de.ts` und `src/i18n/en.ts` aktuell halten.
- **Bewusste Ausnahmen (nie exportieren):**
  - Geheime Schlüssel (insbesondere Gemini-/OpenAI-/Traffic-API-Keys – lokale Keys müssen beim Import erhalten bleiben).
  - Große binäre Daten in IndexedDB (lokale Fotos).
  - Gerätespezifische Hardware-Telemetrie (z. B. `fc.batteryHistory`).
  - Flüchtige UI-/Sitzungszustände (aktiver Tab, Filterchips, Zoomstufen, Caches).
- **Familien-Synchronisierung (Pflicht für jede neue Built-in-Wapp):**
  - Jede neue Built-in-Wapp muss ausdrücklich festlegen, ob ihre Daten automatisch im Familien-Backend synchronisieren (Standard für alle Haushalts- und Familien-Wapps) oder bewusst rein lokal bleiben (nur für große Binärdaten wie Fotos, Hardware-/Gerätefunktionen, geheime API-/ICS-Links oder streng persönliche Bereiche wie `cycle`).
  - Synchronisierte Built-in-Wapps müssen vollständig angebunden sein:
    1. Domain in `backends/firebase/firestore.rules` (`validDomain`) ergänzen, neue Regelversion mit SHA-256 in `backends/firebase/template.v1.json` und `backends/firebase/template.mjs` (inkl. Vorgänger-Hash in `knownPreviousRules` für `--cloud-upgrade`) pinnen.
    2. Domain in `backends/firebase/domain-sync.mjs` (`EXTENDED_DOMAINS`) und `src/lib/familyDomains.ts` (`SYNC_DOMAINS`, `EXTENDED_SYNC_DOMAINS`, `DOMAIN_PREREQUISITES`, `DomainPayloadMap`) registrieren.
    3. Adapter (`read`, `apply`, `subscribe`) und Modulzuordnung (`DOMAIN_TO_MODULE` für automatischen Sync nur bei aktiver Wapp) in `src/lib/familyDomainBridge.ts` umsetzen – niemals `demo`-Einträge, Foto-Data-URLs, API-Schlüssel oder rein lokale UI-Koordinaten hochladen.
    4. Tests in `src/lib/familyDomains.test.ts` und `scripts/family-domain-live.test.mjs` ergänzen sowie `public/privacy.html` (DE & EN) + `node scripts/prepare-privacy.mjs` aktualisieren.

---

## 3. Sprachsteuerung & Sprachausgabe

Jedes neue benutzerrelevante Feature (Datenbereich, Kalenderart, Aktion, abfragbare Information, Erinnerung, **neues Modul, neue Unteransicht oder jedes neue Spiel**) muss auf Sprachsteuerung und Sprachausgabe geprüft und integriert werden.

- **Sprachausgabe (TTS) ausschließlich über `src/native/speech.ts`:**
  - Immer `speak()` / `stopSpeaking()` aus `src/native/speech.ts` nutzen – **niemals** `window.speechSynthesis` direkt aufrufen.
  - Hintergrund: Android WebView besitzt kein `speechSynthesis`; `speech.ts` nutzt unter Android automatisch das native `SpeechPlugin.java` und in der PWA die Web Speech API in der jeweiligen App-Sprache (`de` / `en`).
- **Einstellungen & Ruhezeit respektieren:**
  - Bei Sprachantworten die Nutzer-Einstellung `voice.speak` („Antworten vorlesen“) beachten.
  - Bei automatischen Ansagen/Erinnerungen `soundSettings` (inkl. Ruhezeit / Quiet Hours in `src/lib/sounds.ts`) respektieren.
- **Sprachbefehle (`src/voice/`) konsistent pflegen:**
  - `src/voice/command.ts`: neue Intent-/Command-Typen, JSON-Schema und Prompt-Beispiele ergänzen. **Neue Spiele und Ansichten** müssen in `ShowRequest` / `GAME_IDS` sowie in den deutschen und englischen Prompt-Listen (`germanPrompt` / `englishPrompt`) hinterlegt sein, damit jedes Spiel und jeder Bereich direkt per Sprache gestartet werden kann.
  - `src/voice/gemini.ts`: ggf. relevanten Kontext für Gemini mitgeben (keine unnötigen oder sensiblen Daten).
  - `src/voice/apply.ts` / `src/voice/VoiceButton.tsx`: Ausführung, Weiterleitung (z. B. `requestGame()`), natürliche, kurze gesprochene Rückmeldung (`speech`) sowie nach Möglichkeit Undo-Aktion implementieren.
  - `src/voice/answers.tsx`: visuelle Antwortkarte passend darstellen.
  - `src/voice/voice.test.ts`: Tests für Parsing (inkl. aller `GAME_IDS` / Prompt-Abdeckung), Ausführung und Sprachausgabe ergänzen.
- **Vollständige Dokumentation & Nutzer-Übersicht (Pflicht):**
  - **Repository-Dokumentation (`VOICE_COMMANDS.md`):** Im Repository existiert eine vollständige Übersicht aller Sprachbefehle (`VOICE_COMMANDS.md`). Jede neue, geänderte oder entfernte Sprachfunktion muss dort unmittelbar nachgepflegt werden.
  - **Übersicht in den Einstellungen (`src/settings/VoiceTab.tsx`):** Unter **Einstellungen → Sprachsteuerung → Alle Befehle** muss der Nutzer jederzeit eine vollständige, nach Kategorien gegliederte Übersicht aller verfügbaren Sprachbefehle (in allen App-Sprachen und plattformgerecht – Android-exklusive Befehle nur unter `isNative`) finden. Jede Erweiterung der Sprachsteuerung muss auch dort eingetragen werden.
- **Lokalisierung:** Alle gesprochenen Texte über `src/i18n/de.ts` und `src/i18n/en.ts` formulieren – natürlich klingend (keine Roh-IDs, ISO-Strings oder Sonderzeichen vorlesen lassen).

---

## 4. Dual-Plattform: PWA (Browser) & Android-App (Capacitor)

HomeWally läuft sowohl als **Web-App / installierte PWA** im Browser als auch als **native Android-App** (Capacitor 8, auch als Launcher/Kiosk). Beide Plattformen müssen immer gemeinsam mitgedacht werden.

- **Saubere Plattform-Erkennung:** Plattformabhängiges Verhalten über `isNative` aus `src/native/launcher.ts` steuern.
- **Android-exklusive Funktionen sauber kapseln:**
  - Features, die native Android-APIs voraussetzen (z. B. App-Launcher, Akku-Widget, App-Info/Deinstallation, native Systemleisten), dürfen in der PWA **nicht** als defekte/leere UI erscheinen – sie müssen im Web ausgeblendet oder sauber als nicht verfügbar behandelt werden.
  - Wenn ein neues Dashboard-Widget hinzukommt (auch Android-only), alle exhaustiven Typ-Mappings aktualisieren (`WidgetType` in `src/lib/dashboard.ts`, `src/dashboard/widgets/index.tsx`, `src/lib/demoData.test.ts`).
- **Web-APIs vs. Android WebView:**
  - **Berechtigungen (Android):** Für Standort, Mikrofon, Paket-Deinstallation usw. immer die nötigen `<uses-permission>`-Einträge und nicht-zwingende `<uses-feature android:required="false" />` in `android/app/src/main/AndroidManifest.xml` prüfen/ergänzen.
  - **Berechtigungs-Ablehnung:** Verständliche Fehlermeldungen für beide Plattformen (unter Android nach Möglichkeit mit direktem Knopf zu den App-Einstellungen über `openAppInfo()`).
  - **Native Plugins (`android/app/src/main/java/io/github/indigodev/homewally/`):** TypeScript-Wrapper unter `src/native/` defensiv typisieren und gegen Web-Aufrufe oder fehlende native Methoden absichern (`.catch(...)` / sinnvolle Fallbacks).
  - **PWA-Besonderheiten:** Datei-Export (Blob-Download), Safe-Areas, Offline-Verhalten, `manifest.webmanifest`, `index.html` und `theme-color` im Blick behalten.

---

## 5. Mehrsprachigkeit (alle vorhandenen Sprachen)

Jedes Feature muss in **allen** in `src/i18n/index.ts` registrierten Sprachen (aktuell `de` und `en` sowie jede künftig ergänzte Sprache in `LANGUAGES` / `MESSAGES`) vollständig und natürlich funktionieren.

- **Keine hartcodierten Texte:** Alle sichtbaren und gesprochenen Strings (Labels, Buttons, Tooltips, Fehlermeldungen, Bestätigungsdialoge, Sprachbefehls-Antworten, Katalog-Einträge wie Lebensmittel/Fächer, Widget-Titel/-Beschreibungen) ausschließlich über `t(...)` aus `src/i18n/` beziehen.
- **Vollständige Sprach-Parität:** Jeden neuen Schlüssel in allen Sprachdateien (`src/i18n/de.ts`, `src/i18n/en.ts`, …) zeitgleich mit identischer Struktur pflegen (`src/i18n/i18n.test.ts` prüft dies).
- **Locale-bewusste Formatierung:** Daten, Uhrzeiten, Wochentage, Zahlen, Sortierungen und Pluralformen (`Plural` / `Intl.PluralRules`) immer über `locale()` / `t(..., { n })` statt fester deutscher oder englischer Formate darstellen.
- **Sprachsteuerung & Demo-Daten:** Auch Voice-Prompts/Beispiele, TTS-Ansagen (`src/native/speech.ts`) und Demo-Daten (`src/lib/demoData.ts`) müssen die aktive App-Sprache sauber unterstützen.

---

## 6. Widgets & Größenstufen (Dashboard)

Bei jedem neuen Dashboard-Widget – sowie bei funktionalen Erweiterungen bestehender Widgets – muss von Anfang an geprüft werden, in welchen Größenstufen es sinnvoll vorliegen soll (`SIZES` in `src/lib/dashboard.ts`: `s` 1×1, `m` 2×1, `t` 1×2, `l` 2×2, `xl` 3×2).

- **Sinnvolle Größenvarianten anbieten:** Prüfen, ob neben einer kompakten Kachel (`s` 1×1) weitere Größen mit echtem Mehrwert sinnvoll sind (z. B. zusätzliche Details in `m` 2×1, Liste/Verlauf/Graph in `t` 1×2 oder `l` 2×2, Übersicht in `xl` 3×2).
- **Inhalt & Layout pro Größe anpassen:** Jede freigegebene Größe muss den verfügbaren Platz sinnvoll nutzen – kompakt ohne Überladung bei kleinen Größen, mehr Information/Visualisierung bei großen Größen, niemals einfach leer gestreckt oder abgeschnitten.
- **Normal- & Bearbeitungsmodus prüfen:** Jede Größenvariante muss sowohl im regulären Betrieb als auch im Dashboard-Bearbeitungsmodus (inkl. Größenmenü, Verschieben und Raster-Packen) stabil bleiben.
- **Inneres Padding für alle Widgets (Pflicht):** Jedes Dashboard-Widget (Ausnahme: reine Full-Bleed-Medien wie `PhotosWidget`) **muss** in **allen** Größenvarianten (`s`, `m`, `t`, `l`, `xl`) ein konsistentes inneres Padding auf seinem Inhalts-Container besitzen (Standard: `padding: 2px 14px 12px`, analog `.dw-body`). Inhalte, Zeilen, Balken oder Karten dürfen niemals bündig bis an den äußeren Widget-Rand laufen.
- **Konsistentes Wapp-Symbol links oben in `<Head>` (Pflicht):** Jedes Info- und Wapp-Widget zeigt in **allen** Größenvarianten (auch `s` 1×1 und im Leerzustand) immer die `<Head>`-Kopfzeile mit dem jeweiligen Wapp-Symbol links oben (`icon` + `iconName` passend zu `ModuleNav` / `src/components/Icon.tsx`). Das Symbol wird über `<GlyphIcon />` gerendert (im `classic`-Stil als Emoji, in allen modernen Stilen als identisches SVG-Linien-Icon bzw. im `wally`-Stil im getönten Squircle) und darf auf schmalen Kacheln niemals per `display: none` ausgeblendet, sondern höchstens behutsam kompakt skaliert werden (automatisch mitgeprüft in `scripts/design-contracts.test.mjs`).
- **Widget-CSS im Initial-Bundle (Pflicht):** Alle Dashboard-Widget-Klassen (`.w-*` / `.dw-*`) gehören in `src/dashboard/dashboard.css` – **niemals** nur in lazy geladene Modul-CSS-Dateien, damit Widgets schon beim ersten Dashboard-Start vollständig gestylt sind.
- **Widget-Galerie-Vorschau (Pflicht):** Jedes Widget muss statische, zweisprachige Vorschau-Daten über `preview` aus `src/dashboard/previewData.ts` (`DashPreview`) unterstützen, damit in der Widget-Galerie niemals leere Zustände oder Lade-Spinner erscheinen.
- **Familienbezug und Farben.** Personenbezogene Widgets zeigen `<Avatar />` / `<AvatarStack />` und respektieren den Teilnehmerkreis (`builtInMembers.<id>`). Den gemeinsamen Stilakzent verwenden. Große Kennzahlen und Timer in die `--display`-Selektoren (`src/wally.css` und `src/themes.css`) aufnehmen.
- **Vollständige Registrierung:** Bei neuen Widgets `WidgetType` & `DEFS` in `src/lib/dashboard.ts`, Renderer in `src/dashboard/widgets/index.tsx`, Vorschau in `src/dashboard/previewData.ts`, i18n-Einträge (`dashboard.widgets.<type>`) sowie echte Demo-Assertions in `src/lib/demoData.test.ts` aktualisieren.

---

## 7. Modulübergreifende Layout-, Höhen- & Überlauf-Richtlinien

**[Ausnahme Einkauf](DESIGN_SYSTEM.md#ausnahme-einkauf).** Bei einem allgemeinen Redesign kommen nur die globale Navigation und der gemeinsame Wapp-Kopf für eine Angleichung infrage. Die Arbeitsfläche in `ShoppingModule` einschließlich des mobilen Umschalters „Liste / Vorrat“ bleibt erhalten. Bei Änderungen an gemeinsamen Styles insbesondere `.segmented`, `.filterbar` und `.chip` auf unbeabsichtigte Auswirkungen im Einkauf prüfen.

**Große Layouts.** Die [Tablet Design Patterns](DESIGN_SYSTEM.md#tablet-design-patterns) und der [freigegebene Tablet-Kopf](docs/design/tablet-kopf.png) sind verbindlich. Eine gemeinsame Leiste mit Avatar und Namen je Person verwenden. Keine einzelnen Pillenrahmen oder Avatar-Ringe. Bei Enge ins kompakte Menü wechseln. Die aktive Funktion als neutrales, erhabenes Segment darstellen. Die Hauptaktion behält den Stilakzent.

**Smartphone.** Die [Mobile Design Patterns](DESIGN_SYSTEM.md#mobile-design-patterns) und der [Referenz-Screenshot](docs/design/mobile-navigation.png) sind für den Rahmen verbindlich. Den gemeinsamen Kopf mit Titel, gegebenenfalls aufklappbarer Avatar-Auswahl und Einstellungen in einer Zeile halten. Darunter bei mehreren Funktionen unterstrichene Tabs und rechts die lokale Hauptaktion. Unten eine feste, nicht scrollende Navigation mit Übersicht, Kalender, optionalem Android-Launcher, Wapp hinzufügen und Wapps. Beim aktiven Ziel Symbol und Text hervorheben. Die charakteristische Arbeitsfläche jeder Wapp erhalten. Änderungen am Rahmen mit den Mobilprüfungen in Abschnitt 9 der Designrichtlinie absichern.

**Erster Blick am Wand-Tablet.** Kern und Hauptaktion bei typischer Belegung ohne Seitenscrollen zeigen. Die Größe des Hauptobjekts begrenzen. Freien Raum für lesbare Gliederung und hilfreichen Kontext nutzen. Gelegentliche Werkzeuge wie der Timer-Verlauf bleiben auf Abruf. Zeitliche Folgen dürfen bewusst horizontal navigierbar sein, mit erkennbarer Fortsetzung und Alternative zur Wischgeste.

Die strengen Layout-Regeln des Dashboards (Höhe/Länge, Raster-Stabilität, saubere Grenzen) gelten **überall** in der gesamten App – also genauso im Wetter-Modul, Kalender, Einkaufsliste, To-dos, Stundenplan, Fotorahmen, Spielecke, Apps, Einstellungen und in jedem neuen Modul.

- **Höhen- & Längenkontrolle (kein Überlappen, kein Quetschen):**
  - Kopfzeilen, Filterleisten und Fußzeilen/Credits (z. B. `.wx-credit`) dürfen niemals von Kacheln, Listen oder Karten überlagert oder aus dem sichtbaren Bereich gedrückt werden.
  - Scrollbare Bereiche mit klaren Flex-/Grid-Grenzen (`min-height: 0`, `min-width: 0`, bei wachsendem Inhalt `flex: 1 0 auto` + Scroll-Container) aufbauen statt Inhalte abzuschneiden.
- **Stabile Abmessungen in allen Zuständen:** Umschalten in Bearbeitungsmodi, Einblenden von Toolbars/Bannern oder Hinzufügen von Einträgen darf keine Zeilenhöhen verzerren oder das Gesamtlayout springen lassen.
- **Toasts & Rückmeldungen immer als schwebendes Overlay oben mittig (Pflicht für alle Wapps):** Kurzfristige Bestätigungen, Undo-Hinweise und Status-Toasts (z. B. nach „Erledigen“, „Abhaken“, „Auf Einkaufsliste“ oder „Gespeichert“) dürfen **niemals** inline im Dokumentfluss über oder unter Listen gerendert werden (kein Herunterrutschen und Zurückspringen des Bildschirminhalts!). Immer die gemeinsame Portal-Komponente `<OverlayToast />` (`src/components/OverlayToast.tsx`, analog zu Kalendererinnerungen in `EventReminders.tsx`) verwenden: `position: fixed` oben mittig, deckendes `var(--sheet, var(--surface))`, weiche Einblend-Animation und `prefers-reduced-motion`-Unterstützung (automatisch mitgeprüft in `scripts/design-contracts.test.mjs`).
- **Sauberes Verhalten bei wenig & viel Inhalt:** Jede Ansicht muss mit 0 Einträgen, wenigen Einträgen und vielen Einträgen (durch kontrolliertes Scrollen, sinnvolle Skalierung/Kompaktstufen, Umbruch oder Ellipsis) gut aussehen.
- **Kein ungewolltes Abschneiden (Overflow):** Badges, Warnpunkte, Tooltips, Popover und Menüs dürfen nicht durch `overflow: hidden` an Eltern-Containern abgeschnitten werden; bei horizontal scrollbaren Leisten (z. B. Personen-Filter) klare Übergänge (Edge-Fade) verwenden.
- **Raum adaptiv nutzen (Kompakt bei Enge, Ruhe & Ästhetik bei viel Platz):** Alle Layouts in HomeWally nutzen den verfügbaren Platz gezielt aus – als allgemeines Designmuster über alle Module, Dialoge und Übersichten hinweg:
  - Bei **wenig Platz** (schmale oder niedrige Viewports) wird kein Raum verschenkt: klare, kompakte Anordnung ohne unnötige Leerräume.
  - Bei **viel Raum** (z. B. Wand-Tablet im Querformat) wird der Platz bewusst genutzt, um **Ruhe, Großzügigkeit und Ästhetik** hineinzubringen – etwa durch ausgewogene mehrspaltige Aufteilungen, spürbare Sektionstrennungen, großzügigeres inneres Padding und Luft zwischen Gruppen, statt Inhalte gedrungen aufeinanderzustapeln.
- **Verbindliche Responsive-Muster für jede neue Wapp (automatisiert mitgeprüft in `scripts/responsive-css.test.mjs`):**
  - **Keine ungeschützten breiten Raster-Spalten:** Bei `repeat(auto-fill/auto-fit, minmax(…))` ab `280 px` **immer** `minmax(min(100%, 320px), 1fr)` nutzen, damit schmale Phones (`360 px`) nie horizontal überlaufen.
  - **Keine 1200 px breiten Einspalter im Querformat:** Verläufe, Listen, Fokus-Ansichten und Formulare auf Wand-Tablets entweder als ruhigen **2-Spalten-Split** (`minmax(0, 1.2fr) minmax(0, 1fr)`, Umbruch unter `<= 860–1020px`) anlegen oder sinnvoll in der Breite begrenzen (`max-width`) statt Zeilen über die volle Bildschirmbreite zu strecken.
  - **Keine Waisen-Zeilen bei Wochenansichten:** 7-Tage-Raster im Querformat (`>= 1180px`) sauber 7-spaltig (`repeat(7, minmax(0, 1fr))`) statt 4+3 oder 5+2 mit leeren Restzellen darstellen.
  - **Gepinnte Toolbars & Umbruch auf schmalen Screens:** Modul-Toolbars stehen oberhalb eines eigenen `flex: 1; min-height: 0; overflow-y: auto`-Scroll-Containers; Header-, Navigations- und Aktionszeilen nutzen `flex-wrap: wrap` und `min-width: 0`.
  - **Modal-Raster im `@layer modules`:** Eigene mehrspaltige Modal-Raster (z. B. `grid-template-columns: repeat(3, minmax(0, 1fr))`) müssen immer eine eigene `@media (max-width: 520px)`-Einspalter-Regel mitbringen, da `@layer modules` über `@layer app` liegt.
- **Quer- und Hochformat:** Alle Module auf Wand-Tablets im Querformat (typisch 16:10 / 16:9) **und** auf schmaleren bzw. hochformatigen Viewports sauber nutzbar halten – ohne ungewollte horizontale Scrollbalken.

---

## 8. Weiche Animationen & Übergänge

Direkt bewegte Objekte folgen dem Finger unmittelbar. Große Objekte wie Tonnen können nach dem Loslassen bewusst langsamer einrasten. Bei reduzierter Bewegung entfällt die Nachlaufanimation.

HomeWally soll sich ruhig, hochwertig und flüssig anfühlen – **alle** sichtbaren Zustandswechsel und Übergänge müssen weich animiert sein (kein hartes Aufpoppen oder abruptes Wegspringen).

- **Alle Übergänge abdecken:** Modulwechsel, Umschalten in und aus Bearbeitungsmodi, Ein- und Ausblenden von Toolbars/Bannern/Hinweiszeilen, Öffnen und Schließen von Dialogen, Modals, Sheets, Popovern und Menüs sowie Hinzufügen, Entfernen und Umsortieren von Elementen (z. B. Widgets, Kacheln, Zettel).
- **Hin- und Rückweg animieren:** Nicht nur das Einblenden, sondern nach Möglichkeit auch das Ausblenden/Schließen sanft gestalten (z. B. `grid-template-rows: 0fr ↔ 1fr` + `opacity` für ein-/ausklappende Leisten, `Modal` mit `useModalClose()` für Dialoge, FLIP-Animationen für Rasteränderungen).
- **Ruhige, tablet-taugliche Kurven:** Kurze, präzise Dauern (typisch `160–320 ms`, `cubic-bezier(0.2, 0.8, 0.2, 1)` beim Einblenden, `ease-in` beim Ausblenden) und bevorzugt GPU-freundliche Eigenschaften (`opacity`, `transform`, `translate`, `scale`), damit auch günstigere Wand-Tablets ruckelfrei bleiben.
- **Barrierefreiheit (`prefers-reduced-motion: reduce`):** Jede Animation und Transition muss `prefers-reduced-motion: reduce` respektieren (sofortiger Übergang bzw. statische Alternative ohne Funktionsverlust).

---

## 9. Tests, Dokumentation (`README.md`) & Releases

- **Automatisierte Tests (Pflicht):**
  - Jede neue Funktion, Geschäftslogik, Store-Persistenz, Hilfsfunktion und Native-Bridge muss durch gezielte automatisierte Tests (Vitest) abgedeckt sein – inklusive Randfällen, ungültigen Eingaben, Fehlerpfaden und Abwärtskompatibilität.
  - Bei Bugfixes möglichst einen Regressionstest ergänzen, der den ursprünglichen Fehler ohne Fix nachstellt.
  - Bei UI- und Plattform-Features mindestens die zustandssteuernde Logik (Pure Helpers, Wrapper, Fallbacks) mit Tests absichern.
  - Vor jeder Fertigmeldung / jedem Commit muss `npm run check` (`typecheck`, `lint`, `format:check`, `test`) sowie `npm run build` fehlerfrei durchlaufen (in Windows PowerShell via `npm.cmd`).
- **Dokumentation (`README.md`) mit Augenmaß:**
  - Wichtige, benutzerrelevante neue Features, geänderte Workflows oder neue Build-/Setup-Schritte prägnant in `README.md` dokumentieren.
  - Nicht jedes kleine interne Detail aufführen – die `README.md` soll übersichtlich, aktuell und gut lesbar bleiben.
- **Releases & Versionierung (Pflicht bei „Release erstellen“):**
  - Ein normales *„commit und push“* pusht ausschließlich den Branch (`main` → PWA-Deploy) und setzt **niemals** ungefragt ein Release-Tag (`v*`).
  - Bei einem ausdrücklichen Release-Auftrag (*„mach ein release“*) immer:
    1. Bisherige Tags (`git tag` / `git ls-remote --tags origin`) und `package.json` prüfen.
    2. Falls die aktuelle `package.json`-Version bereits getaggt ist, zuerst die nächste passende Semver-Version wählen (**Patch** `x.y.(z+1)` bei Bugfixes/Feinschliff, **Minor** `x.(y+1).0` bei neuen Features/Wapps, oder ausdrücklich gewünschte Version) und `package.json` sowie `package-lock.json` konsistent hochzählen und committen (damit „Über HomeWally“, PWA, Git-Tag und Android-`versionName` exakt übereinstimmen).
    3. Ein annotiertes Git-Tag `v<version>` erstellen und `main` + Tag `v<version>` pushen (löst `Android (HomeWally)` inkl. automatischem `versionCode = github.run_number` und Google-Play-Upload aus).
    4. Den ausgelösten GitHub-Actions-Lauf prüfen und das Ergebnis melden.

---

## 10. Allgemeine Projekt-Standards

Jede als Einstieg wählbare Funktion muss die Hauptaufgabe sofort erkennbar machen. Kurze Werkzeuge und überschaubare Objektverwaltung in einer Dialogebene halten. Längere eigenständige Arbeitsabläufe erhalten eine eigene Ansicht. Inhalte in der Wapp pflegen, dauerhaftes Verhalten in den Einstellungen konfigurieren.

- **Audio-Feedback:** Bei passenden Nutzeraktionen (z. B. Abhaken, Anlegen, Löschen) konsistent `src/lib/sounds.ts` anbinden (respektiert Stummschaltung und Ruhezeit).
- **Modulare Wapp-Funktionen (Basis vs. Erweitert), modulare Einstellungen & Sortierung statt Default-View (Pflicht-Designmuster):**
  - **Basis vs. Erweitert:** Um Nutzer nicht zu überladen, startet jede Wapp mit klaren **Basis-Funktionen** (immer aktiv, können **niemals** deaktiviert werden) und optionalen **Erweiterten Funktionen**, die ausdrücklich in den Wapp-Einstellungen an- und ausgeschaltet werden können (z. B. Schule: *Stundenplan* = Basis; *Lehrer* = Erweitert, standardmäßig an; *Aufgaben & Arbeiten*, *Noten*, *Schulbedarf*, *Packliste* = Erweitert, standardmäßig aus).
  - **Reihenfolge bestimmt die Startansicht (keine separate Default-View-Auswahl):** Die Funktionen einer Wapp lassen sich in den Einstellungen genau wie Wapps umsortieren (`FeatureOrderList` in `src/settings/FeatureOrderList.tsx` mit Drag-Handle und Pfeilen). **Die erste aktive Funktion in der Reihenfolge ist automatisch die Startansicht** beim Öffnen der Wapp. Es gibt app-weit **keine** separate Default-View-Auswahl mehr (weder per Long-Press auf Tabs noch als eigenes Default-View-Dropdown in den Einstellungen).
  - **Modulare & klar getrennte Einstellungen:** Jedes Wapp-Feature besitzt eine eigene, klar gruppierte Einstellungssektion (nur sichtbar, wenn das Feature aktiv ist). Gibt es sowohl **allgemeine Einstellungen** (für alle) als auch **personenabhängige Einstellungen** (z. B. Schulform & Klingelzeiten pro Kind), stehen allgemeine Einstellungen immer im oberen allgemeinen Bereich und personenabhängige Einstellungen darunter klar getrennt in **Personen-Tabs** (mit `<Avatar />` + Name).
- **Hinzufügen-Buttons & Leerzustände (app-weite Pflichtregeln):**
  - **Kein doppeltes Plus (`++` / `+ +`):** Hinzufügen-Buttons dürfen niemals zwei Plus-Zeichen am Anfang zeigen (insbesondere niemals `+ {t('common.add')}` o. Ä., wenn der i18n-String bereits mit `+` beginnt; automatisiert geprüft in `scripts/design-contracts.test.mjs`).
  - **Keine doppelten Hinzufügen-Buttons in Leerzuständen:** Wenn eine Ansicht bereits den Standard-Hinzufügen-Button in der Kopf-/Toolbar (in der Regel rechts oben) besitzt, darf im Leerzustand (Empty State) und in Unter-Kopfzeilen **kein** zweiter/dritter identischer Hinzufügen-Button gerendert werden (Ausnahme: echte Schnellstart-/Starter-Set- oder Import-Aktionen, die nicht als Hinzufügen-Button in der Toolbar stehen).
- **Spiele-Feedback (Audio, Haptik & Visuell):** Jedes Spiel und jede Spiel-Erweiterung muss die drei Feedback-Säulen konsequent berücksichtigen:
  - **Audio:** Passende Spielgeräusche über `playSound()` aus `src/lib/sounds.ts` (respektiert Stummschaltung, Spiele-Sound-Toggle und Ruhezeit).
  - **Haptik:** Taktiles Feedback bei relevanten Interaktionen (Auswahl, Treffer, Match, Combo, Fehler/Punkt) über den zentralen Helper `haptic()` aus `src/lib/haptics.ts` (automatisch aktiv, sofern das Gerät Vibration unterstützt).
  - **Visuell:** Klare, GPU-schonende Effekte und Animationen (z. B. Canvas-Partikel, Blitze, Pulse, Wackeln bei Fehlern) für direkte Rückmeldung – ohne teure `ViewTransition`-Snapshots oder CSS-`filter` auf dutzenden Spielsteinen gleichzeitig.
- **Spiele-Progression, Runden-Richtwert & Startscreen-Highscores (Pflicht):**
  - **Progressiver Spielfortschritt:** Jedes Spiel muss eine spürbare Progressionskurve bieten – **schneller Einstieg mit raschem Erfolgserlebnis** in Runde/Stufe 1 (typisch 30–60 Sek.), danach **sukzessiv schwieriger, taktischer und länger**.
  - **Einheitlicher Runden-/Stufen-Richtwert:**
    - **Stufen-Spiele** (z. B. Minenfeld, Paare, Minigolf, Billard): **3 klare, progressive Stufen** (*Kurz/Leicht* → *Mittel* → *Lang/Schwer*, z. B. 3 / 6 / 9 Bahnen bzw. 6 / 10 / 15 Kugeln) mit direktem *„Nächste Stufe“*-Button nach einem Sieg.
    - **Arcade-/Duell-Spiele** (z. B. Edelsteine, Steinebrechen, Raketenduell, Schlägerduell Solo): **fortlaufende Level/Stages (1, 2, 3 …)** mit schnellem Level 1 und schrittweise steigender Schwierigkeit (mehr Zielpunkte/HP/Steine, stärkere KI, höhere Geschwindigkeit).
  - **Highscore immer direkt auf dem Startscreen:** Jeder Spiel-Startscreen (`<GameStart>` in `src/games/shared.tsx`) muss den eigenen Bestwert **und** den aktuellen Familien-Highscore (passend zur gewählten Stufe/Schwierigkeit via `recordKey`) direkt anzeigen – noch vor Spielbeginn.
- **Mitglieder-Löschung & Datenintegrität:** Wenn neue Daten auf Familienmitglieder referenzieren, beim Entfernen eines Mitglieds (`src/store.tsx`) verwaiste Referenzen sauber bereinigen.

---

## 11. Performance & Ressourcen-Effizienz (Wand-Tablet-Standard)

HomeWally läuft oft dauerhaft auf **günstigeren Android-Wand-Tablets** mit begrenzter CPU-/GPU-Leistung und im Browser-Kontext. Jede Änderung und jedes neue Feature muss aktiv auf flüssige Bildraten, kurze Start-/Wechselzeiten und sparsamen Ressourcenverbrauch ausgelegt sein:

- **Re-Render-Umfang minimal halten:**
  - Zeit-Abos so eng wie möglich kapseln (`useToday()` für Mitternachtswechsel; `useMinute()` nur in kleinen Blatt-Komponenten wie Uhrzeit oder Zeitlinie – **niemals** an der Wurzel ganzer Module oder Tabellen).
  - Wiederkehrende Filter-, Gruppierungs-, Sortier- und Layout-Berechnungen über Listen, Tage oder Raster konsequent mit `useMemo` / `React.memo` absichern.
  - Globale React-Contexts (`src/store.tsx`) schlank halten; hochfrequente oder lokale UI-Zustände (Scroll, Pinch, Hover, Drafts) nicht global verteilen.
- **Gesten, Animationen & Scrollen ohne Ruckeln:**
  - Kontinuierliche Eingaben (`touchmove`, `pointermove`, `wheel`, Scroll-Listener) mit `requestAnimationFrame` bündeln; innerhalb von Move-Handlern keine wiederholten synchronen Layout-Reads (`getBoundingClientRect()`, `offsetHeight`) auslösen.
  - Teure Zustandsänderungen und Persistenz (`localStorage` / Store-Updates) erst am Gesten-Ende (`touchend` / `pointerup`) festschreiben, während der Geste nur leichtgewichtigen Vorschau-State aktualisieren.
  - Scrollbare Hauptcontainer (z. B. `.tg-body`, `.agenda`) als eigene Compositing-Schicht isolieren (`overscroll-behavior: contain`, `transform: translateZ(0)`, gezieltes `contain: layout style`) und beim aktiven Scrollen/Pinch-Zoomen konkurrierende CSS-Transitions deaktivieren.
- **Sparsame GPU- & DOM-Nutzung:**
  - Auf teure Flächeneffekte wie großflächiges/verschachteltes `backdrop-filter: blur(...)`, `background-attachment: fixed` auf Scroll-Flächen sowie unnötige DOM-Explosionen (z. B. dutzende dynamisch montierte Detail-Kacheln bei jedem Render/Zoom) achten und kompakte Alternativen bevorzugen.
- **Schnelle Modulwechsel, Caching & Boot:**
  - Lazy-Module gestaffelt in Leerlaufphasen vorladen (`preloadWhenIdle` in `src/lib/lazy.ts`), niemals alle Chunks ungebremst gleichzeitig abfeuern.
  - Gehashte Build-Assets (`/assets/*`) im Service Worker (`public/sw.js`) Cache-First ausliefern; View Transitions (`src/lib/transition.ts`) niemals über Polling-Schleifen einfrieren, wenn ein Chunk noch lädt – die Navigation muss auf dem ersten Frame reagieren.
  - Beim App-Start keine großen Binärdaten (z. B. volle Foto-Blobs aus IndexedDB) vorab komplett einlesen und größere synchrone Parse-/Cache-Arbeit (`localStorage`, ICS) vom Render-Pfad entkoppeln.

---

## 12. Visueller Qualitätsanspruch & Personen-/Avatar-Standard

HomeWally ist ein sichtbares Wand-Tablet-Dashboard – jede neue Wapp, Unteransicht und Erweiterung muss auf **hochwertigem, modernem Webdesign-Niveau** umgesetzt werden (niemals schlichte Textlisten, nackte Formulare oder minimale „Pflichtübungen“):

- **Visuell & bildhaft statt textlastig (Pflichtprinzip für jede Wapp):**
  - **Bildhafte Repräsentationen & domänenspezifische Icon-Packs:** Einträge, Objekte und Kategorien dürfen nicht nur aus nacktem Text oder einem einzigen pauschalen Standard-Symbol bestehen – sie brauchen eine **aussagekräftige, bildhafte Darstellung**, die Bedeutung und Unterschied sofort auf einen Blick vermittelt (z. B. das SVG-Icon-Pack für Medikamente mit Kapseln, Gelkapseln, Tabletten, Brause, Tropfen, Spray, Inhalator, Salbe, Pflaster usw. inkl. individueller Farbe; illustrierte Mülltonnen in Tonnenfarbe; Wetter-Symbole; Lebensmittel-Symbole; farbige Fach-/Kategorie-Embleme).
  - **Visuell zuerst erfassbar:** Klare Hierarchie, aussagekräftige Icons/Embleme, dezente Farbcodierung (`color-mix(...)` auf Design-Tokens), taktile Karten mit Akzentbalken, Fortschrittsringe/-balken, SVG-Charts/Heatmaps, Kalenderblätter oder illustrierte Schnell-Kacheln.
  - **Aus Armeslänge intuitiv:** Status, Typ, Dringlichkeit, Fortschritt und Kategorien auf einen Blick (am Wand-Tablet auch für Kinder und ältere Familienmitglieder) erkennbar machen – Text unterstützt das Bild, ersetzt es nicht. Wo sinnvoll, sollen Nutzer aus einem kuratierten Icon-/Farb-Pack das passende Symbol selbst zuordnen können (mit intelligentem, automatischem Standard-Symbol als Fallback).
  - **Wapps-Store-Cover-Bild (Pflicht für jede Wapp):** Jede neue Built-in-Wapp **muss** ein eigenes, hochwertiges 3:2-Cover-Bild unter `wapps/_covers/<id>.jpg` (typisch 380×252 px, sauber komprimiertes JPEG im Stil der bestehenden Cover, automatisch abgesichert durch `src/wapps/catalog.test.ts`) besitzen – niemals fehlende oder Platzhalter-Grafiken. Externe `.wapp`-Pakete definieren ebenfalls ein aussagekräftiges Icon bzw. Vorschau-Cover für den Store.
  - **Customizing, Individualisierung & liebevolle Spielereien (HomeWally-DNA):** HomeWally lebt ausdrücklich von durchdachten, vermeintlich „unnützen“ Detail-Spielereien, die ein hohes Maß an Individualisierung, Wiedererkennung und Freude am Wand-Tablet schaffen (z. B. der **Tonnen-Designer** im Müllkalender für komplett farbige vs. schwarze Tonnen mit farbigem Deckel, der **Tabletten- & Kapsel-Designer** bei Medikamenten mit Form/Struktur/Zweifarbigkeit, individuelle Avatar-Packs, Spiel-Themes, ein globaler Stilakzent nach Nutzerwahl). Solche visuellen Personalisierungs-Extras sind aktiv erwünscht – immer **optional mit sofort gut aussehendem Standard**, abwärtskompatibel im Backup und sauber in alle Designs integriert.
  - Moderne, ruhige UI-Techniken (CSS Grid/Subgrid, Container-Anpassung, `color-mix`, SVG-Grafiken, sanfte Hover-/Active-Zustände) nutzen und konsequent über alle Designs sowie Hell-/Dunkelmodus absichern.
- **Personen-Darstellung & Avatare (ausnahmslos Pflicht):**
  - **Immer Avatare verwenden:** Überall dort, wo Familienmitglieder oder Personen vorkommen (Karten, Listen, Banner, Zuordnungen, Badges, Dialoge, Filter), **muss** `<Avatar />` / `<AvatarStack />` aus `src/components/Avatar.tsx` (inkl. Personenfarbe) verwendet werden – niemals nur nackte Namen oder anonyme Punkte.
  - **Keine `<select>`-Dropdowns für Personen:** Die Auswahl oder Zuordnung von Personen in Formularen, Editoren und Panels darf **niemals** als `<select>`-Dropdown umgesetzt werden. Immer taktile, Touch-freundliche **Avatar-Pills** (`.chip` mit `<Avatar />`, Personenfarbe und Name, wie in `TodoEditor.tsx`) nutzen.
  - **Personen-Scoping pro Wapp verbindlich prüfen (kein blindes Einblenden, keine Doppelung):**
    - Vor der Umsetzung **jeder** Wapp muss explizit festgelegt werden, für wen sie gilt:
      1. **Haushalt / Neutral (für alle gemeinsam, KEIN `<MemberFilter />` oben):** z. B. Abfahrtsmonitor, Essensplan, Müllkalender, Einkauf, Wetter, Fotorahmen.
      2. **Alle Personen (`<MemberFilter />` oben):** z. B. Kalender, To-dos.
      3. **Ausgewählte / konfigurierbare Personen (Teilnehmer-Auswahl per Avatar-Pills in den Einstellungen der Wapp):** z. B. Zyklus, Schule/Stundenplan, Medikamente, Training, Studium. Im Modul dürfen dann **nur** diese freigeschalteten Personen im Filter bzw. Profil-Umschalter erscheinen – niemals doppelt (nicht gleichzeitig `<MemberFilter />` oben **und** ein zweiter Profil-Umschalter darunter).
    - **Self-Contained-Prinzip:** Wapp-spezifische Personen-Zuordnungen (wie *„hat Stundenplan“* oder *„nutzt Zyklus“*) gehören **ausschließlich** in die Einstellungen der jeweiligen Wapp – **niemals** in die allgemeinen Familien-Haupteinstellungen (`FamilyTab.tsx`).
  - **Einheitliche, zentrierte Leerzustände (Empty States):** Wenn in einem Modul oder Unter-Tab noch keine Daten vorhanden sind, immer einen ruhigen, zentrierten Empty State (Orb-Emblem + Titel + kurzer Hinweis – **ohne** doppelten Hinzufügen-Button, sofern der Standard-Hinzufügen-Button bereits rechts oben in der Toolbar steht) darstellen – niemals losen Text oben links.
  - **Formular-Controls & Textfelder (Pflicht):** Jedes `<input>`, `<textarea>` und Suchfeld in Modals, Dialogen und Formularen **muss** ein großzügiges inneres Padding (typisch `10px 14px`), klaren Rahmen (`1.5px solid var(--line)`), abgerundete Ecken und Fokus-Highlight (`var(--accent)`) besitzen – niemals gedrungene Browser-Standard-Eingabefelder ohne Padding.

