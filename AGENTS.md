# HomeWally – Verbindliche Entwicklungs-Verfassung

Diese Datei ist die kompakte Verfassung für **jede** Änderung in HomeWally. Alle Details sind modular in den Fach-Specs und Skills verankert, damit nichts doppelt gepflegt oder im Kontext abgeschnitten wird.

---

## 1. Verbindliche Quellen & Routing

| Thema | Verbindliche Quelle |
| --- | --- |
| **Produktausrichtung (Wand-Tablet + eigenes Handy, Familie & WG), Betriebsmodi & Sprachregeln** | [specs/product.md](specs/product.md) · Anleitung für Anwender in [docs/GETTING_STARTED.de.md](docs/GETTING_STARTED.de.md) |
| **Anwender, Erwartungen & funktionale Spec (Personas)** | [specs/personas.md](specs/personas.md) · `specs/personas/<id>.md` · Skill [persona-audit](.agents/skills/persona-audit/SKILL.md) · Ist-Abgleich in [PERSONA_AUDIT.md](PERSONA_AUDIT.md) |
| **UI, Layout, Farben, Navigation, Tablet/Mobile, Wapp-Referenzen & Abnahme** | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) |
| **Backup, Demo-Daten, Sync, Voice, Widgets, Performance, Spiele & Releases** | [specs/engineering.md](specs/engineering.md) · [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) · [docs/PLAY_STORE_READINESS.md](docs/PLAY_STORE_READINESS.md) |
| **Familien-Synchronisierung & Backends** | [specs/family-sync.md](specs/family-sync.md) · [specs/backend.md](specs/backend.md) · Skills `setup-family-sync`, `create-backend` |
| **Neue Wapp / neues Design erstellen** | Skills `create-wapp`, `create-design` (`.agents/skills/`) |
| **Bestehende Oberflächen und Widgets reviewen** | Skill [design-review](.agents/skills/design-review/SKILL.md) · Entscheidungen und Nachweise in [DESIGN_REVIEW.md](DESIGN_REVIEW.md) |
| **Plattform-Architektur (PWA & Android)** | [specs/multiplatform.md](specs/multiplatform.md) |
| **Optionale Drittanbieter- & OS-Integrationen** | [specs/integrations.md](specs/integrations.md) |

**Vor jeder neuen Wapp und jeder funktionalen Änderung zuerst die Persona (`specs/personas/<id>.md`) prüfen bzw. anlegen ([specs/personas.md](specs/personas.md)).** Vor jeder UI-Arbeit zusätzlich [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) lesen (insbesondere die 9 Entwurfsfragen + Abnahmeliste in §9 sowie die Regel-Matrix in §10).

---

## 2. Unverhandelbare Kernprinzipien

1. **Anwendersicht zuerst (Personas – [specs/personas.md](specs/personas.md)):**
   - Die Kundensicht steht vor Design und Code: Jede Wapp und jeder Kernbereich besitzt eine UI-freie Persona-Spec (`specs/personas/<id>.md`) mit Anwenderrollen, Alltagssituationen (inkl. Geräteperspektive Wand-Tablet vs. Smartphone als nicht-führende Orientierung), Kern-Erwartungen, **Ausdrücklichen Nicht-Erwartungen**, Diskretionsregeln und Prüfszenarien.
   - Keine neue Wapp und keine funktionale Änderung ohne vorherigen Abgleich mit der Persona. Ändert sich das Produktversprechen bewusst, wird zuerst die Persona aktualisiert.
   - Erst-Personas für bestehende Wapps entstehen strikt blind (rein aus Thema, Titel und Kurzbeschreibung); das qualitative Ist-vs.-Soll-Audit erfolgt getrennt in `PERSONA_AUDIT.md`.
2. **Einfachheit & Progressive Disclosure:**
   - Schlank starten (Basis-Funktionen immer aktiv; Erweiterungen optional in den Einstellungen).
   - **Reihenfolge bestimmt Startansicht** (`FeatureOrderList`) – niemals separate Default-View-Auswahl oder Long-Press-Default.
   - Jeder optionale Einstellungsbereich beginnt mit einem **Master-Toggle**; solange aus oder Voraussetzung fehlt (z. B. API-Key, Ruhezeit), bleiben Unteroptionen ausgeblendet (kaskadierend).
   - Allgemeine Einstellungen oben, personenbezogene Einstellungen darunter in Avatar-Tabs. Keine gestapelten Dialoge.
3. **Design-System, 8 Stile × 2 Modi & Farbrollen (`DESIGN_SYSTEM.md §6`):**
   - Alle 8 Stile (`wally`, `classic`, `clear`, `flow`, `aurora`, `minimal`, `robot`, `minimum`) × `light`/`dark` unterstützen; ausschließlich Design-Tokens (`--bg`, `--surface`, `--surface-2`, `--sheet`, `--line`, `--text`, `--muted`, `--accent`, `--accent-text`, `--ok`, `--danger`, …) nutzen.
   - Dialoge, Modals, Sheets, Popover und Menüs liegen immer deckend auf `var(--sheet, var(--surface))` (besonders in Glas-Stilen `aurora`, `clear`, `flow`).
   - **Farbrollen & Symbol-Kacheln (`DESIGN_SYSTEM.md §6`, `DS-20`):** Ein gemeinsamer Stilakzent (`--accent` für Flächen, `--accent-ink` für Vordergrund-Text/Icons mit ≥ 4,5:1 Kontrast). Monochrome Vektor-Icons sitzen auf sanfter Akzent-Kachel (`--tile-mono-bg`/`--tile-mono-border`), mehrfarbige Emojis/Illustrationen & reale Objekte (Rolle **A**) auf neutraler Kachel (`--tile-obj-bg`/`--tile-obj-border`) in einheitlichem abgerundetem Quadrat (`40/48/64 px`; Kreise nur für Avatare). Personen/Kategorien über `src/lib/colors.ts` (`painter`, `personSegmentColors`) harmonisieren (**B**).
   - **Verbindliche Ausnahme Einkauf:** Arbeitsfläche in `ShoppingModule` inkl. mobilem „Liste / Vorrat“-Umschalter bleibt unverändert; nur globale Navigation & gemeinsamer Kopf angleichen.
4. **Pflicht-Bausteine („Pit of Success“ – nie neu erfinden):**
   - **Rahmen & Navigation:** `<ModuleHeader>`, `<WappToolbar>`, `<ViewTabs>`, `<ModuleNav>`
   - **Bestätigungen & Feedback:** `<ConfirmDialog>` (nie `confirm`/`alert`/`prompt`), `<OverlayToast>` (schwebend oben mittig, nie inline im Fluss), `useCheckOff()` (einheitliches Abhaken, `DESIGN_SYSTEM.md DS-18`)
   - **Einstellungen & Personen:** `<Group>`, `<Row>`, `<Switch>`, `<OptionGroup>`, `<FeatureOrderList>`, `<PersonPicker>`, `<Avatar>` / `<AvatarStack>` (nie `<select>` für Personen, keine Avatar-Ringe in Listen/Leisten)
   - **Sprachausgabe (TTS):** Ausschließlich `speak()` / `stopSpeaking()` aus `src/native/speech.ts` (nie `window.speechSynthesis` direkt).
5. **Vollständigkeit für jede neue Funktion / Wapp ([specs/engineering.md](specs/engineering.md)):**
   - **Persistenz & Backup:** `fc.*`-Key, abwärtskompatibler Export/Import in `src/lib/backup.ts`, sprachabhängige Demo-Daten in `src/lib/demoData.ts` + Tests.
   - **Familien-Sync:** Explizite Einordnung in `SYNC_DOMAINS` oder `EXCLUDED_LOCAL_DOMAINS`.
   - **Mehrsprachigkeit:** 100 % über `t(...)` mit vollständiger Parität in `src/i18n/de.ts` & `src/i18n/en.ts`.
   - **Dual-Plattform:** PWA & Android (Capacitor 8) gemeinsam denken (`capabilities` / `isNative`); Android-exklusive UI im Web ausblenden.
   - **Sprachsteuerung:** Neue Ansichten, Spiele & Aktionen in `src/voice/`, `VOICE_COMMANDS.md` und `src/settings/VoiceTab.tsx` nachpflegen.
   - **Widgets & Cover:** Ruhiger Widget-Kopf (`<Head>` ohne Symbol links oben), Innenabstand, CSS in `src/dashboard/dashboard.css`, stilkonforme `<GlyphIcon />`-Symbole in der Widget-Auswahl & Vorschau in `previewData.ts`; Built-in-Wapps mit 3:2-Cover unter `wapps/_covers/<id>.jpg`.
6. **Ergonomie, Raum, Touch & Performance:**
   - Interaktive Ziele mindestens `44 × 44 px`; Gesten immer mit Klick-/Tastatur-Alternative; `prefers-reduced-motion: reduce` respektieren.
   - **Wand-Tablet-Atemraum (`DESIGN_SYSTEM.md DS-19`):** Neue/überarbeitete Inhalts-Karten immer luftig anlegen (`16–20 px` Innenabstand, `14–18 px` Rasterabstand, `minmax(min(100%, 340px–360px), 1fr)` bei Karten mit Icon + Text + Status, Status-Pills/Daten immer `white-space: nowrap; flex-shrink: 0;`).
   - CSS-Layer-Reihenfolge `app` → `modules` → `themes` einhalten; keine ungeschützten `minmax(>=280px, 1fr)`-Grids.
   - Wand-Tablet-Performance: enge Zeit-Abos (`useToday`/`useMinute`), `useMemo`/`React.memo`, `requestAnimationFrame` für Gesten.
7. **Daten und Diskretion** ([Fachregeln](specs/engineering.md#fachlogik-und-datenschutz)):
   - Gleiche Fachregeln für alle Einstiege. Ein Filter erteilt keine Rechte. Keine vertraulichen Details über Nebenwege offenlegen.
   - Keine stillen Verluste, Doppelbuchungen oder falschen Erfolgsmeldungen. Person und Ziel einer laufenden Aktion nicht durch einen Ansichtswechsel ändern.

---

## 3. Verbindliches Abnahme- & Release-Gate

- Vor jeder Fertigmeldung / jedem Commit müssen fehlerfrei laufen (Windows: `npm.cmd`):
  - `npm run check` (`typecheck`, `lint`, `format:check`, `test` inkl. `personas`, `design-contracts`, `responsive-css`, `i18n`, `voice-docs`)
  - `npm run build`
  - Bei Layout-/Rahmenänderungen zusätzlich der Browser-Smoke-Check: `npm run test:ui`
- **Releases:** Ein normales *„commit und push“* pusht nur `main` und setzt **niemals** ungefragt ein Release-Tag (`v*`). Ein Release (`v<x.y.z>`) erfolgt nur auf ausdrücklichen Auftrag gemäß [specs/engineering.md §9](specs/engineering.md#9-tests-dokumentation--releases) und [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).
