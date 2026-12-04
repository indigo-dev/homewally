---
name: create-mini-app
description: >-
  Step-by-step guide and starter templates for creating new HomeWally Mini-Apps
  — either installable external `.wma` packages (sandboxed iframe + `window.HomeWally`
  SDK) or built-in Core Mini-Apps with settings plugins, dashboard widgets, backup,
  i18n, and voice control. Use whenever the user asks to create, scaffold, or package
  a new Mini-App for HomeWally.
---

# Creating a HomeWally Mini-App

HomeWally supports two kinds of Mini-Apps. **Default to an external `.wma` Mini-App** unless the feature requires deep Core store mutations or native Capacitor Android APIs.

| Kind | Best For | Location |
| --- | --- | --- |
| **External `.wma` Mini-App** *(default)* | Self-contained tools, trackers, timers, smart-home panels, family utilities | `examples/mini-apps/<id>/` (packed to `<id>.wma`) |
| **Built-in Mini-App** | Features needing direct Core stores, Android plugins, or custom calendar/weather hooks | `src/<id>/` + `src/modules/registry.ts` |

Always follow `AGENTS.md` (all 6 styles + light/dark, DE/EN i18n, touch targets ≥ 44 px, `prefers-reduced-motion`, wall-tablet performance, visual quality & centered empty states).

### Mandatory Person-Scoping Check (Before Coding Any Mini-App)
Before implementing a Mini-App, explicitly decide its **person scoping**:
1. **Household / Neutral (shared by everyone, NO top `<MemberFilter />`):** e.g. Departure monitor, Meal plan, Waste calendar, Shopping, Weather, Photo frame.
2. **All household members (global `<MemberFilter />` at top):** e.g. Calendar, To-dos.
3. **Selected members only (configurable via Avatar Pills in the Mini-App's own settings):** e.g. Cycle, School/Timetable, Medications, Training, Study. Only show configured members inside the Mini-App — never duplicate a top `<MemberFilter />` with a second inner profile switcher, and never place Mini-App-specific member toggles inside core `FamilyTab.tsx` (keep every Mini-App 100% self-contained).

---

## Option A: External `.wma` Mini-App (Recommended)

### 1. Scaffold from the starter template
Copy `.agents/skills/create-mini-app/templates/wma-starter/` into `examples/mini-apps/<id>/`.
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
- `hasSettings`: `true` if the Mini-App provides its own in-app settings panel via `HomeWally.onOpenSettings(cb)`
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
The host injects all core tokens into `:root` (`--bg`, `--surface`, `--surface-2`, `--sheet`, `--tint-base`, `--line`, `--line-strong`, `--text`, `--muted`, `--accent`, `--accent-text`, `--today`, `--today-text`, `--ok`, `--danger`, `--radius`, `--shadow`) plus `font-family`.
- Never hardcode `#fff`/`#000` backgrounds or foreign font families.
- For modals/sheets/overlays, always use `background: var(--sheet, var(--surface))` so glass themes (`aurora`, `clear`, `flow`) stay opaque and readable.
- Respect `@media (prefers-reduced-motion: reduce)`.
- Support both `de` and `en` UI strings based on `HomeWally.language` (and re-render on `HomeWally.onThemeChange`).

### 5. Pack & Verify `.wma`
Run from repo root:
```powershell
node scripts/pack-miniapp.mjs examples/mini-apps/<id>
```
This creates `examples/mini-apps/<id>/<id>.wma` (installable via **Settings → Mini-Apps → Install `.wma`**).
- Voice control automatically supports opening installed Mini-Apps by name (`openMiniApp` in `src/voice/command.ts`).
- Add/run unit tests (`npm.cmd run check` & `npm.cmd run build`) if you touched any host files.

---

## Option B: Built-in Mini-App Checklist

Only use this when the Mini-App needs direct access to Core React stores or Capacitor Android plugins:
1. **Registry & Navigation:** Add module metadata to `BUILTIN_MODULE_DEFS` in `src/modules/registry.ts` (`core: false`, `hasSettingsPlugin: true` if it has settings), `MODULES` in `src/components/ModuleNav.tsx`, and lazy-load it in `src/App.tsx`.
2. **Settings Plugin:** Register its settings body in `src/settings/MiniAppSettingsTab.tsx` and add `settings.miniAppNotes.<id>` in `src/i18n/de.ts` & `src/i18n/en.ts`. Do **not** add a second local settings gear button inside the module.
3. **Persistence & Backup:** Use `persisted('fc.<id>', ...)` (`fc.` prefix for `resetApp()`), wire export/import/restore in `src/lib/backup.ts`, and add a round-trip + backward-compatibility test in `src/lib/backup.test.ts`.
4. **Dashboard Widget:** Register `WidgetType` & sizes (`s`/`m`/`t`/`l`/`xl`) in `src/lib/dashboard.ts`, add memoized component in `src/dashboard/widgets/index.tsx`, and update `src/lib/demoData.test.ts`.
5. **Voice Control:** Update `src/voice/command.ts`, `src/voice/apply.ts`, `src/voice/VoiceButton.tsx`, `src/voice/voice.test.ts`, `src/settings/VoiceTab.tsx`, and `VOICE_COMMANDS.md`.
6. **Verify:** Run `npm.cmd run format`, `npm.cmd run check`, and `npm.cmd run build`.
