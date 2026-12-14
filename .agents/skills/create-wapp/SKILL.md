---
name: create-wapp
description: Erstellt und erweitert interne HomeWally-Wapps einschließlich Katalog, Mitgliederbezug, Widgets, Daten, Sprache und Tests. Auch für die interne Paketvorlage.
---

# Interne Wapp entwickeln

Lies specs/frontend.md und AGENTS.md. Standard ist ein eingebautes React-Modul. Verwende ein internes Paket nur für isolierte Funktionen ohne direkten Core-, Netzwerk- oder Hardwarezugriff. Kein externer Installationsweg und keine öffentlichen Einreichungen.

## Vor dem ersten Entwurf

- Bestimme Hauptaufgabe, kleinste nutzbare Basis und optionale Erweiterungen. Lege fest, ob Haushalt, alle Mitglieder oder eine konfigurierbare Auswahl betroffen sind. Vermeide doppelte Filter und Hinzufügen-Buttons. Nutze Avatar-Pills und bereinige gelöschte Referenzen.
- Entwirf Leerzustand, bildhafte Kategorien, Starterdaten, ruhiges Tablet-Layout und eine schmale Ansicht. Wähle sinnvolle Widgetgrößen, Preview-Daten und ein eigenes 380 × 252 Cover. Prüfe alle Stile und Modi sowie reduzierte Bewegung.
- Trenne gemeinsam nutzbare Inhalte, Gerätezustand und sensible Felder. Keine automatische Aufnahme in die Familiensynchronisation. Bei Diensten kommerzielle Nutzung prüfen. Preise und Freischaltungen nur nach Produktentscheidung.

## Internes Paket

Lies bei Bedarf die [interne Referenz](../../../docs/WAPPS.md). Kopiere templates/wapp-starter nach wapps/<id>, passe ID, Texte und Kategorie an. Lege eine eigene preview.jpg an. Trage die ID in wapps/catalog.json unter official ein. Der Build bündelt das Paket. Teste Installation, Berechtigungsentzug, Daten nach Neuinstallation und Ablehnung unbekannter IDs.

Nutze ausschließlich HomeWally.storage für Inhalte, HomeWally.widget.update für Widget-Snapshots und HomeWally.onThemeChange für Stilwechsel. Alle Assets lokal halten. Nur benötigte Freigaben anfordern. Keine Netzwerkberechtigung. Pflege README und betroffene specs/ im selben Arbeitsstand. Prüfe fachliche Tests sowie Check und Build auch bei reinen Paketänderungen.

## Eingebautes Modul

1. **Registry, Navigation & Store Cover:** Add module metadata to `BUILTIN_MODULE_DEFS` in `src/modules/registry.ts` (`core: false`, `hasSettingsPlugin: true` if it has settings), `MODULES` in `src/components/ModuleNav.tsx`, `builtInCategories` in `src/wapps/builtInCatalog.ts`, add a 380×252 cover image at `wapps/_covers/<id>.jpg`, and lazy-load + idle-preload it in `src/App.tsx`.
2. **Settings Plugin & Family Scoping:** Register its settings body in `src/settings/MiniAppSettingsTab.tsx` (with `<MiniAppMembersPicker />` if member-scoped), add `settings.miniAppNotes.<id>` in `src/i18n/de.ts` & `src/i18n/en.ts`, use `<Avatar />` / Avatar Pills everywhere, and prune member references in `src/store.tsx`. Do **not** add a second local settings gear button inside the module.
3. **Persistence & Backup:** Use `persisted('fc.<id>', ...)` (`fc.` prefix for `resetApp()`), wire data + settings export/import/restore in `src/lib/backup.ts`, and add a round-trip + backward-compatibility test in `src/lib/backup.test.ts`.
4. **Demo Data & Cleanup:** Seed localized `demoId()`-tagged demo records in `src/lib/demoData.ts` (`loadDemo()`), clean them up in `removeDemo()` without touching user records, reflect them in `demoSummary()` / `useDemoSummary()`, and assert both load & remove in `src/lib/demoData.test.ts`.
5. **Dashboard Widget & Gallery Preview:** Register `WidgetType` & sizes (`s`/`m`/`t`/`l`/`xl`) in `src/lib/dashboard.ts`, add memoized component in `src/dashboard/widgets/index.tsx`, place all widget CSS in `src/dashboard/dashboard.css`, add static DE/EN preview data in `src/dashboard/previewData.ts`, and update `--hue` / `--display` in `src/wally.css` & `src/themes.css`.
6. **Voice Control:** Update `src/voice/command.ts`, `src/voice/apply.ts`, `src/voice/VoiceButton.tsx`, `src/voice/voice.test.ts`, `src/settings/VoiceTab.tsx`, and `VOICE_COMMANDS.md`.
7. **Verify:** Format changed files, then run `npm.cmd run check`, `npm.cmd run build`, and `npm.cmd run build:native`.
