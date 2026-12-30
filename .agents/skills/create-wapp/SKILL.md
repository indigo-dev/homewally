---
name: create-wapp
description: >-
  Step-by-step guide and starter templates for creating new HomeWally Wally Apps (Wapps)
  — either installable external `.wapp` packages (sandboxed iframe + `window.HomeWally`
  SDK) or built-in Core Wapps with settings plugins, dashboard widgets, backup,
  i18n, and voice control. Use whenever the user asks to create, scaffold, or package
  a new Wapp for HomeWally.
---

# Creating a HomeWally Wally App (Wapp)

HomeWally supports two kinds of Wapps. **Default to an external `.wapp` Wapp** unless the feature requires deep Core store mutations or native Capacitor Android APIs.

| Kind | Best For | Location |
| --- | --- | --- |
| **External `.wapp` Wapp** *(default)* | Self-contained tools, trackers, timers, smart-home panels, family utilities | `wapps/<id>/` (packed to `<id>.wapp`) |
| **Built-in Wapp** | Features needing direct Core stores, Android plugins, or custom calendar/weather hooks | `src/<id>/` + `src/modules/registry.ts` |

Read [specs/personas.md](../../../specs/personas.md), [DESIGN_SYSTEM.md](../../../DESIGN_SYSTEM.md), [AGENTS.md](../../../AGENTS.md), and [specs/engineering.md](../../../specs/engineering.md) before designing or revising a Wapp. Both apply to built-in and external Wapps (all 8 styles, light/dark, DE/EN, touch targets ≥ 44 px, reduced motion, wall-tablet performance and centered empty states). Use the shared Pit-of-Success components (`<ModuleHeader>`, `<WappToolbar>`, `<ViewTabs>`, `<OptionGroup>`, `<PersonPicker>`, `<FeatureOrderList>`, `<ConfirmDialog>`, `<OverlayToast>`).

### Step 0: Persona first (Wer & Was — before Design & Code)

Before answering §9 or starting the 8-Pillar Check, define or review the Wapp's functional Persona (`specs/personas/<id>.md` for built-in Wapps, enforced by `npm run check`; or in the Wapp brief/README for external `.wapp` packages) following [specs/personas.md](../../../specs/personas.md). Clarify: who uses it, in which daily situations (including non-binding wall-tablet vs. phone perspective), what they expect, what they **explicitly do not expect** (anti-scope), what privacy/discretion rules apply, and 3–5 concrete user test scenarios. Never add features that violate an explicit non-expectation without deliberately updating the Persona first.

### Design decisions before coding

For large layouts, follow the [tablet patterns and approved header](../../../DESIGN_SYSTEM.md#tablet-design-patterns). Group people in one strip without avatar rings or separate chip borders. Fill each selected segment with that person's harmonized colour and choose legible text against it. Keep All and the main action in the style accent. Use a raised neutral segment for the selected function. Switch to the compact person menu if space runs out.

For phones, follow the [mobile patterns and reference screenshot](../../../DESIGN_SYSTEM.md#mobile-design-patterns). Keep the title, optional avatar menu and settings on one row. Place tabs and the local action directly below. Use the host’s fixed bottom navigation with a single Wapps picker. Preserve each Wapp’s own workspace, including the movable To-do notes.

Ask **“Is it fun to use?”** for every Wapp: do the most frequent task three times in a row and make that one action respond instantly, show what was achieved and never slow anyone down. If a view shows the same things twice, such as a list and a calendar, let one lead and the other answer while it moves ([Zusammenspiel](../../../DESIGN_SYSTEM.md#zusammenspiel)).

Use the brief in §9 of the design system. Answer it from the request and existing product behavior. Record the decisions in the task or PR. Identify the main question, first action, characteristic object or interaction, useful context and content that belongs behind an action. Define the entry view, deeper views, return path, person scope and compact layout. Keep the shared controls consistent and preserve useful mechanics such as moving and resizing notes. Sketch the typical first screen without scrolling. Pick the dominant colour role per view. Adapt person and category colours at render time, preserve original object colours and use the shared style accent for controls.

### Verify the same task across entry points

Before coding, trace one representative task using the [shared data and privacy rules](../../../specs/engineering.md#fachlogik-und-datenschutz). Identify the permitted people, target, date, confirmation and stored result. Use the same rules across supported entry points, within the permissions of the host or SDK. Specify what survives an [interruption](../../../specs/multiplatform.md#rücknavigation-und-unterbrechungen).

Before handoff, replay that task with synthetic data. Compare each supported widget size, calendar entry and voice action with the Wapp. Check an explicitly empty selection, a removed participant, a double tap and a failed save. Verify what was actually stored, what remains private and where Back returns. For layout changes, include `npm run test:ui` after the host build.

### Mandatory 8-Pillar Check (Before Coding Any Wapp)
Before implementing **any** Wapp (external or built-in), explicitly design and verify these eight pillars:
1. **Bildhafte Darstellung, Customizing & liebevolle Spielereien (Visual-First & HomeWally-DNA):**
   - Never rely on plain text lists or a single generic icon when entries represent distinct real-world items, forms, or categories.
   - Provide **clear pictorial representations** AND **delightful customization extras** that make the app uniquely personal (e.g. Medications' 16-shape SVG pack + custom Pill & Capsule Designer for shape/texture/two-tone colours; Waste's Bin Designer for full-coloured vs. black-body/coloured-lid bins; Shopping pantry symbols; Game themes; Avatar packs) — always optional with smart, ready-to-use defaults and full backward-compatible persistence.
2. **Familienbezug & Personen-Scoping:**
   - Decide explicitly who the Wapp is for:
     - **Household / Neutral (shared by everyone, NO top `<MemberFilter />`):** e.g. Departure monitor, Meal plan, Waste calendar, Shopping, Weather, Photo frame.
     - **All household members (global `<MemberFilter />` at top):** e.g. Calendar, To-dos.
     - **Selected members only (configurable via Avatar Pills in the Wapp's own settings):** e.g. Cycle, School/Timetable, Medications, Training, Study, Finance. Only show configured members inside the Wapp — never duplicate a top `<MemberFilter />` with a second inner profile switcher, and never place Wapp-specific member toggles inside core `FamilyTab.tsx`.
   - Always render people with **Avatars** (`<Avatar />` / `<AvatarStack />` in built-in Wapps, avatar badge + person color via `HomeWally.family.list()` in `.wapp` Wapps). Use touch-friendly avatar pills in editors and the shared person selector in the header. Avoid native `<select>` fields for people. Clean up orphan references when a member is removed (`prune*Member` in `src/store.tsx`).
3. **Export, Import, Backup & Reset:**
   - External `.wapp`: persist **exclusively** via `HomeWally.storage` (`fc.miniapp.<id>` — automatically included in HomeWally backup export/import & reset; never store API secrets in storage).
   - Built-in Wapp: use `fc.`-prefixed `persisted()` stores (data + settings), wire all stores into `src/lib/backup.ts` (`BackupData`, `buildBackup`, `parseBackup`, `applyBackup`), and add round-trip + backward-compatibility tests in `src/lib/backup.test.ts`.
4. **Dashboard Widget:**
   - Design a meaningful widget with appropriate size tiers (`s`, `m`, `t`, `l` — plus `xl` for built-in when useful) where every tier adapts its layout/content to the space.
   - External `.wapp`: declare `"widget"` in `manifest.json` and call `HomeWally.widget.update(...)` on startup and on every state change.
   - Built-in Wapp: register `WidgetType` & `DEFS` in `src/lib/dashboard.ts`, place all widget CSS directly in `src/dashboard/dashboard.css`, add static DE/EN preview data in `src/dashboard/previewData.ts`, use the shared widget header and add display-font selectors in `src/wally.css` & `src/themes.css`.
5. **Demo & Starter Data:**
   - Built-in Wapp (except Android-only hardware/launcher Wapps): seed realistic, localized (`de`/`en`) `demoId()`-tagged demo records in `src/lib/demoData.ts` (`loadDemo()`), remove them cleanly in `removeDemo()` without touching user data, count them in `demoSummary()` / `useDemoSummary()`, and verify with real assertions (no `true` placeholders) in `src/lib/demoData.test.ts`.
   - External `.wapp`: ship directly usable, localized starter presets/examples (plus a clear empty state or optional "load/clear sample data" control in settings) so the Wapp feels alive right after installation.
6. **Wapps Store Cover Image (Mandatory):**
   - Every new **Built-in Wapp** MUST ship a dedicated, high-craft 3:2 cover image at `wapps/_covers/<id>.jpg` (380×252 JPEG matching existing store covers; enforced by `src/wapps/catalog.test.ts`). Never leave a Wapp without a real cover image.
   - Every **External `.wapp`** package should also include a distinct icon and matching store cover/preview artwork when listed in the catalog (`wapps/catalog.json`).
7. **Adaptives Responsive-Layout & Raumnutzung ([specs/engineering.md](../../../specs/engineering.md) §6 – Pflicht ab Zeile 1):**
   - **Wall-Tablet Landscape (1280×800 / 16:10):** Cap the size of the focal element. Add a second column only when it helps the current task. Keep occasional tools such as timer history behind a button. Use seven aligned columns for a full week and limit the width of single-column lists.
   - **Narrow / Portrait / Short Viewports (`<= 860px`, `<= 520px`, `max-height: 640px`):** Always guard wide grid tracks with `minmax(min(100%, <N>px), 1fr)` (enforced by `scripts/responsive-css.test.mjs`), pin headers above `flex: 1; min-height: 0; overflow-y: auto` scroll containers, add `flex-wrap: wrap` + `min-width: 0` on toolbars/rows, and collapse multi-column modal grids in `@layer modules` at `<= 520px`.
8. **Familien-Synchronisierung (Family Sync):**
   - **Built-in Wapp:** Decide explicitly whether the Wapp syncs automatically across connected family devices (default for all household/family Wapps — lazy per device, only active when the Wapp is enabled on that device) or stays strictly local (only for binary photos, hardware/launcher features, secrets/API keys, or strictly personal data like `cycle`). Wire sync end-to-end (see Option B Step 4) and strip demo entries, binary blobs, secrets, and per-device UI coordinates before syncing.
   - **External `.wapp`:** Persist clean, flat, ID-keyed JSON via `HomeWally.storage` (no secrets, no base64 photo blobs, stable record IDs, and `HomeWally.family.list()` member IDs) so data remains backup-safe and ready for future SDK sync.

---

## Option A: External `.wapp` Wapp (Recommended)

### 1. Scaffold from the starter template
Copy `.agents/skills/create-wapp/templates/wapp-starter/` into `wapps/<id>/`.
- `id` must match `/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/` (lowercase kebab-case, 3–40 chars).

### 2. Configure `manifest.json` (`schemaVersion: 1`)
Required & supported fields (validated by `src/modules/manifest.ts`):
- `schemaVersion`: `1`
- `id`: unique kebab-case identifier
- `version`: semver string (e.g. `"1.0.0"`)
- `name` & `description`: `{ "de": "...", "en": "..." }`
- `icon`: single emoji (e.g. `"🪴"`)
- `author`: author/team name
- `entry`: `"app.html"` (relative HTML entry file; relative CSS/JS files are inlined by `buildSrcDocHtml`)
- `hasSettings`: `true` if the Wapp provides its own in-app settings panel via `HomeWally.onOpenSettings(cb)`
- `permissions`: subset of `["storage", "family:read", "calendar:read", "voice", "network"]` (`storage` is always granted)
- `allowedHosts`: `["https://api.example.com"]` (required when `"network"` is requested; enforced by `MiniAppHost`)
- `widget`: optional `{ "title": { "de": "...", "en": "..." }, "sizes": ["s", "m", "t", "l"] }` (`xl` is not valid for external widgets)

### 3. Use the `window.HomeWally` SDK (`src/modules/sdk.ts`)
Never access `localStorage` directly inside the sandboxed iframe (no `allow-same-origin`). Use:
- **Theme & language:** `HomeWally.theme` (`{ style, mode, language, fontFamily, tokens }`), `HomeWally.language`, `HomeWally.onThemeChange(cb)`
- **Storage (backed up automatically in `fc.miniapp.<id>`):** `await HomeWally.storage.get(key?)`, `await HomeWally.storage.set(key, val)`, `await HomeWally.storage.remove(key)`
- **Dashboard widget snapshot:** `await HomeWally.widget.update({ metric, unit, label, badge, items: [{ text, done, meta }], updatedAt: Date.now() })`
- **Feedback:** `HomeWally.feedback.sound('select' | 'done' | 'saved' | 'ok' | 'win' | 'error')`, `HomeWally.feedback.haptic('tap' | 'hit' | 'match' | 'combo' | 'score' | 'error')`
- **Settings deep-link:** `HomeWally.onOpenSettings(() => openMySettingsSheet())` (when `hasSettings: true`; buffered by SDK if triggered during initial load)
- **Optional permissioned APIs:** `HomeWally.family.list()` (`family:read`), `HomeWally.calendar.today()` (`calendar:read`), `HomeWally.fetch(url, opts)` (`network` + `allowedHosts`)

### 4. Style strictly with HomeWally Design Tokens
The host injects all core tokens into `:root` (`--bg`, `--surface`, `--surface-2`, `--sheet`, `--tint-base`, `--line`, `--line-strong`, `--text`, `--muted`, `--accent`, `--accent-text`, `--today`, `--today-text`, `--ok`, `--danger`, `--radius`, `--shadow`, `--display`, `--mono`) plus `font-family`.
- Never hardcode `#fff`/`#000` backgrounds or foreign font families.
- For modals/sheets/overlays, always use `background: var(--sheet, var(--surface))` so glass themes (`aurora`, `clear`, `flow`) stay opaque and readable.
- Respect `@media (prefers-reduced-motion: reduce)`.
- Support both `de` and `en` UI strings based on `HomeWally.language` (and re-render on `HomeWally.onThemeChange`).
- Include localized starter presets/examples and family avatar pills when `"family:read"` is used.

### 5. Pack & Verify `.wapp`
Run from repo root:
```powershell
node scripts/pack-wapp.mjs wapps/<id>
```
This creates `wapps/<id>/<id>.wapp` (installable via **Settings → Wapps → Install `.wapp`**).
- Voice control automatically supports opening installed Wapps by name (`openMiniApp` in `src/voice/command.ts`).
- Add/run unit tests (`npm.cmd run check` & `npm.cmd run build`) if you touched any host files.

---

## Option B: Built-in Wapp Checklist

Only use this when the Wapp needs direct access to Core React stores or Capacitor Android plugins:
1. **Registry, Navigation & Store Cover:** Add module metadata to `BUILTIN_MODULE_DEFS` in `src/modules/registry.ts` (`core: false`, `hasSettingsPlugin: true` if it has settings), `MODULES` in `src/components/ModuleNav.tsx`, `builtInCategories` in `src/wapps/builtInCatalog.ts`, add a 380×252 cover image at `wapps/_covers/<id>.jpg`, and lazy-load + idle-preload it in `src/App.tsx`.
2. **Settings Plugin & Family Scoping:** Register its settings body in `src/settings/MiniAppSettingsTab.tsx` (with `<MiniAppMembersPicker />` if member-scoped), add `settings.miniAppNotes.<id>` in `src/i18n/de.ts` & `src/i18n/en.ts`, use `<Avatar />` / Avatar Pills everywhere, and prune member references in `src/store.tsx`. Do **not** add a second local settings gear button inside the module.
3. **Persistence & Backup:** Use `persisted('fc.<id>', ...)` (`fc.` prefix for `resetApp()`), wire data + settings export/import/restore in `src/lib/backup.ts`, and add a round-trip + backward-compatibility test in `src/lib/backup.test.ts`.
4. **Family Sync Integration:** Unless the Wapp is strictly local-only (binary photos, Android hardware, secrets, or strictly personal like `cycle`), wire it into automatic family sync:
   - Add the domain to `backends/firebase/firestore.rules` (`validDomain`), bump `currentRulesVersion`, pin the previous rules hash in `knownPreviousRules` (`backends/firebase/template.mjs`), and update SHA-256 hashes in `backends/firebase/template.v1.json` & `template.mjs`.
   - Register the domain in `backends/firebase/domain-sync.mjs` (`EXTENDED_DOMAINS`) and `src/lib/familyDomains.ts` (`SYNC_DOMAINS`, `EXTENDED_SYNC_DOMAINS`, `DOMAIN_PREREQUISITES`, `DomainPayloadMap`).
   - Add the store adapter (`read`, `apply`, `subscribe`) and `DOMAIN_TO_MODULE` entry in `src/lib/familyDomainBridge.ts` (never upload demo IDs, secrets, photo data URLs, or per-device UI state).
   - Add tests in `src/lib/familyDomains.test.ts` and `scripts/family-domain-live.test.mjs`, and update `public/privacy.html` (DE/EN).
5. **Demo Data & Cleanup:** Seed localized `demoId()`-tagged demo records in `src/lib/demoData.ts` (`loadDemo()`), clean them up in `removeDemo()` without touching user records, reflect them in `demoSummary()` / `useDemoSummary()`, and assert both load & remove in `src/lib/demoData.test.ts`.
6. **Dashboard Widget & Gallery Preview:** Register sizes and preview data as described in pillar 4, add a memoized component in `src/dashboard/widgets/index.tsx` and use the shared theme tokens. Never assign a per-Wapp UI accent.
7. **Voice Control:** Update `src/voice/command.ts`, `src/voice/apply.ts`, `src/voice/VoiceButton.tsx`, `src/voice/voice.test.ts`, `src/settings/VoiceTab.tsx`, and `VOICE_COMMANDS.md`.
8. **Verify:** Run `npm.cmd run format`, `npm.cmd run check`, `npm.cmd run build`, and `npm.cmd run build:native`.
