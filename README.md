# HomeWally

HomeWally is free and open-source software under the [Apache License 2.0](LICENSE). You may use, modify and distribute it, including commercially. If you pass it on, include the license, keep the existing copyright notices and mark the files you changed. The license does not grant trademark rights to the HomeWally name or logo. See [third-party notices](THIRD_PARTY_NOTICES.md), [contributing](CONTRIBUTING.md) and [security](SECURITY.md).

> **HomeWally — The OS made for your wall.**  
> *If walls could choose their OS, they'd run HomeWally.*

**HomeWally is a shared overview for families and flatshares, made for a tablet on the wall.** It shows events, tasks, shopping and more at a glance. Every member can also use it on their own phone, set to their own person.

![A wall tablet with the overview for everyone, and two phones showing one person's view](docs/images/wall-and-phones-en.png)

- **On the wall:** one tablet for the whole household. It works on its own, without an account or any phones.
- **On your phone:** the same app starts with you. Look things up, add entries and tick them off on the go.
- **Together:** connect the devices once and they share the same data. This needs your family's own Firebase project.

**New here?** Read [How HomeWally works at home](docs/GETTING_STARTED.md) · [Deutsche Anleitung](docs/GETTING_STARTED.de.md) · [Open the web app](https://indigo-dev.github.io/homewally/)

The app speaks German and English (Settings → Device, or the device language).

## Ways to run HomeWally

![Two choices: Android app or web app, and data on the device, or in your own Firebase project](docs/images/operating-modes-en.png)

You make two independent choices.

| How you open it | Status | Good to know |
|---|---|---|
| **Android app** | Main focus, currently in Google Play internal testing | All features, optional home screen for the wall tablet. See [Android app](#android-app). |
| **Web app (PWA)** | Available on [GitHub Pages](https://indigo-dev.github.io/homewally/) | Runs in any modern browser, including iPhone and iPad. [Some features are limited](#android-vs-pwa-feature-overview). |

| Where the data lives | Status | Good to know |
|---|---|---|
| **On the device only** | Default | No account and no setup. Each device keeps its own data. |
| **Your own Firebase project** | Available | Tablet and phones share the same data. It is stored in your project at Google without end-to-end encryption. [Setup guide (German)](docs/BACKENDS.md) |

There is no central HomeWally server in any of these setups.

## Demo and family sync

[Try the demo](https://indigo-dev.github.io/homewally/demo/) with a sample family. Edits and photos live in memory until reload. The demo has no family sync, external accounts, backup or voice controls. Open the regular app to keep your own data.

In regular HTTPS and Android builds, open **Settings → Data → Family sync** to connect [your own private Firebase Spark project](docs/BACKENDS.md) or accept a trusted QR invitation. The guided CLI (`npm run backend:setup`) checks your project before every change, deploys versioned rules (`v1.10`), verifies access denial, exports the safe 3-field web config, and supports rules upgrades, tombstone compaction, admin recovery and controlled teardown. All 24 family domains active on a connected device automatically share the same household state (cycle tracking, photos & photo avatars, app launcher, reminder snoozes, device settings, external calendar links, and API keys stay strictly local). Events of subscribed or Android calendars are shared only for the calendars you switch on, and an appointment found in several calendars shows once. Family members and the project owner can read synced items (no end-to-end encryption). The demo stays disconnected.

Developers can [simulate a read-only Firebase inventory check](docs/BACKENDS.md#cloud-bestand-lokal-prüfen) without credentials or [check a dedicated Firebase project](docs/BACKENDS.md#firebase-projekt-lesend-prüfen) with the local Firebase CLI. They can also [prepare and verify the local Firebase template](docs/BACKENDS.md#lokale-vorlage-und-geprüfte-einrichtung) and try the [local family connection](backends/firebase/README.md#familienverbindung-in-den-einstellungen-testen) in Settings → Data → Family sync with two browser profiles and the Firebase emulators. This test mode is excluded from normal builds.


## Android vs. PWA feature overview

**Android is HomeWally's full-feature edition.** The installable Web/PWA version shares the same UI, Wapps and optional family sync, but browser security limits (CORS and missing OS APIs) mean some integrations are slimmed down in the browser or require self-hosted extras such as your own free [Cloudflare Worker](#proxy-cloudflare-worker-one-time-free). See [optional integrations](specs/integrations.md) for the full integration roadmap.

| Area / feature | Android app (full-feature) | Web / PWA |
|---|---|---|
| **Core & all 26 built-in Wapps** (standalone & offline) | Included (incl. Android Apps) | Included (25 cross-platform Wapps) |
| **Family sync** (own private Firebase Spark project) | Included | Included (HTTPS builds) |
| **Subscribed calendars (ICS) & live waste ICS** | Direct out of the box (no proxy) | Requires your own [Cloudflare Worker](#proxy-cloudflare-worker-one-time-free) (local `.ics` file import works without it) |
| **Recipe URL import (`Schema.org` / JSON-LD)** | Direct out of the box | Copy-paste HTML/JSON-LD or direct fetch when CORS allows |
| **Splid expenses (read-only)** | Direct (with native build credentials) | Requires your own [Cloudflare Worker](#splid-configuration) |
| **Weather, holidays, transit & route map** | Direct | Direct (optional TomTom / Google Routes key stays local) |
| **Voice control (Gemini / OpenAI) & TTS** | Native Android TTS + optional offline **“OK Wally”** wake word | Web Audio / provider audio (no offline wake word) |
| **Home-screen launcher, Apps drawer, battery monitor & screen power saving** | Included | Not available (Android OS only) |
| **Backup & file picker** | Native Android folder/cloud document picker | Browser save dialog or download |
| **Native OS bridges** (`CalendarContract`, `ContactsContract`, Health Connect, local photo folders, offline OS notifications) | Included (Android-native) | Android only (synced data still shows via Family sync) |
| **Open standards & self-hosted** (CalDAV/CardDAV, Nextcloud/WebDAV photo folders, vCard, Study/School ICS, BBK/NINA alerts, BMP scan, OpenFoodFacts barcode) | Direct out of the box (incl. local LAN) | Available (browser CORS limits apply to DAV/remote pages without proxy) |

## What's inside

- **Overview (dashboard):** the start page with widgets – clock, weather, events today & tomorrow, My Day, timetable, pinboard notes,
  shopping list, birthdays, photos, holiday countdown, pollen & UV, family today, who is home (told by hand, no location tracking), family highscores, optional Wapp
  widgets (medications, waste, cycle, meal plan, training, study, timer, departures & commute, expenses, emergency prep, cleaning, reminders, pets, health, flatshare), plus Android-only **app
  shortcut tiles** and a **battery monitor** (1×1, 2×1 and 1×2 with colour-coded level, charging ETA and a 24-hour
  curve). Widgets come in several sizes; long-press (or the pencil) to move, resize, add or remove them, like on a
  phone's home screen. Tapping a widget opens its area; tapping the clock starts the screensaver.
  - To split the dashboard into pages, tap the pencil, then **… → New page**. This menu also lets you rename,
    reorder, reset or delete individual pages. Use a widget's size menu to **Move to page**.
    Tap a page name or swipe horizontally outside edit mode to switch pages. The first page opens at startup.
    Your existing layout becomes the first page. Pages stay on this device and are included in backups.
  - Tablets fit whole widgets on screen, typically in a 6 × 3 landscape or 4 × 5 portrait grid. Each grid remembers
    where you placed the widgets. Rotate back to restore the previous arrangement. Widget sizes and the set of widgets
    on each named page are shared across orientations. If a page needs more space, swipe horizontally or use the arrows
    below the grid to see the rest. Phones and very short windows scroll vertically.
- **Calendar:** an overview that shows everybody at once – the current week is unfolded with a row per person, the rest
  of the month stays in sight around it, and a tapped day unfolds in place. Plus hours (1–7 days, pinch to zoom), a
  continuous year and an agenda.
  - **Subscribed calendars (ICS):** Google, Outlook.com, Microsoft 365, iCloud or any iCal link; no sign-in, nothing
    expires. Calendars are separate from people and identical events across calendars are merged into one event with
    several colours.
  - **Local family calendar:** create, edit and delete events directly on the wall tablet (one-off or weekly, monthly
    and yearly repeats) – ideal for kids without an external account. All-day events can also be marked as **school-free
    days** per child (e.g. movable holidays or teacher outings), automatically suspending their timetable everywhere.
    Stored only on this device (no cloud sync), marked subtly with a small house icon, and toggleable or clearable under
    Settings → Calendars.
  - **Birthdays calendar:** a separate local, unassigned calendar for all-day yearly birthdays (optional birth year
    automatically calculates the age).
  - **School hours:** on regular school days (outside holidays and school-free days), children's school hours appear
    as subtle background bands in each child's colour in the day/multi-day/week grid (tap to jump to the timetable,
    toggleable under Settings → Calendars → Contents & view).
  - Public and school holidays for all German states are shown as markers.
- **Person filter:** tap an avatar to show only that person (tap again or “All” = everyone); long-press adds or removes
  a person.
- **Timetable:** per child Mon–Fri × periods with bell times and coloured subjects (presets for primary and secondary
  school, custom subjects possible), filled in with a paint mode. Today and the current period are highlighted, holidays
  greyed out.
- **My Day:** an active, per-person daily hub: a stack of cards under a line of the day. Swipe right for done, left for later, or use the buttons. It holds personal tasks, due pinboard notes, and actionable tasks aggregated from active Wapps (medications, training, cleaning, pets, reminders, waste, school, study, plus opt-in confidential health). Includes Yesterday / Today / Tomorrow navigation, calm day context (appointments, weather, meals, birthdays), per-person source settings, a small stack per person under “All”, a Dashboard widget, and two optional cards: one that opens the day in the morning and one that looks ahead to tomorrow in the evening.
- **Pinboard:** a free sticky-note board with separate arrangements for the family and each person on phones and tablets in portrait or landscape, a history modal for archived notes, and permanent reference categories (clothing sizes, masked codes, home specs, misc). Drag or pinch a note, use the arrow and +/− keys, or change its position and size in the editor. Tidying only affects the current board. The dashboard shows open notes and lets you check them off directly.
- **Waste calendar** — Swipe between collection days, check each bin separately and see the day's progress on the dashboard. Use **All dates** on phones or the side list on tablets. Move a collection from its card and undo the move if needed. **My bins** groups setup and ICS import. Review matches and confirm any schedule replacements before importing.
- **Shopping:** a pantry of everyday items to tap onto the list, sorted by department; tick items off in the store or
  right on the overview, or clear the entire list with one click (with confirmation, Undo and voice command). The list
  dynamically picks the best tile density for the available vertical space, and offers a balanced multi-column **fullscreen**
  view for taking a quick phone photo.
- **Weather:** compare places on a tablet or switch places from the phone menu. Select a day or hour, then tap a
  reading for wind, rain, humidity, sun, UV or air quality and pollen. **Now** restores the current forecast.
  Weather widgets open the home location. Cached forecasts show their age and flag unavailable warning data.
- **Photos & screensaver:** an album on the device and a slideshow with clock faces (also a word clock) and today's
  events. After a set idle time – or with a tap on the clock – it runs as the screensaver.
- **Games (optional):** 12 family games (Minefield, Tile Pairs, Gems, Paddle, Brick Breaker, Rocket Duel,
  Billiards, Mini Golf, Pinball, Sky Hopper, Flutter Flight, Little Things) with player selection, progressive stages/difficulties, selectable game themes, a global & per-game
  highscore board, and local daily time limit and opening hours (via its ⚙ settings).
- **Sounds & event reminders:** soft, locally synthesized Web Audio chimes for actions, games and reminders, with
  in-app volume control and quiet hours (Settings → Sounds & reminders). Upcoming timed events (subscribed and local)
  show a top reminder banner – even over the screensaver – with optional chime and spoken announcement.
- **Voice control (optional):** start a live conversation with **Gemini 4 Live** or **OpenAI Realtime** using your own API key. Interrupt, type a correction, or confirm a meal and its shopping list together. Choose the provider, conversation language and provider voice in Settings → Voice control. It adds/checks to-dos and shopping items, creates/deletes local events
  and birthdays (with Undo), answers questions about events, weather, shopping, to-dos, timetables, family highscores,
  live public transit departures (“When is the next bus?”) and commute times (“How long does it take to get to work?”),
  opens any area or directly launches built-in games (e.g. “Start Mini Golf”), starts or wakes from the
  screensaver, and launches installed Android apps (e.g. “Start Netflix”). See [VOICE_COMMANDS.md](VOICE_COMMANDS.md)
  (or Settings → Voice control → All commands) for the complete command reference. In the Android app, an optional
  100% offline **“OK Wally”** wake word (via Vosk, off by default) can be toggled anytime by pressing and
  holding the microphone button (or in Settings → Voice control) – it also works over the photo frame and automatically
  pauses during quiet hours. **Settings → Voice control → Test wake word** counts local detections without a voice
  command or API key.
- **Apps (Android app only):** lists and starts installed apps, so the tablet can use HomeWally as its home screen.
  Long-press an app tile to add it to the overview, open Android App Info or uninstall it; includes a quick shortcut to
  Android settings.
- **HomeWally Wally Apps (Wapps) & HomeWally Store:** Overview, Calendar and My Day (+ Apps on Android) form the fixed core; every other area is a
  modular **Wapp**. Open the **HomeWally Store** to **Discover** what your home does not have yet, see **Our Wapps**, and try **Designs** (all 8 visual styles) on your own overview before keeping one.
  **Try it** opens the real Wapp with a sample family inside the store, also offline; nothing is saved. **Our Wapps → Manage** opens the
  navigation order and removal controls. Both the Web/PWA and Android builds bundle the reviewed catalog locally
  (uninstalling preserves your saved content for later reinstalls; arbitrary `.wapp` sideloading is intentionally disabled for security),
  and QR codes on detail pages link to the public browse-only [HomeWally Store](https://indigo-dev.github.io/homewally/wapps/).
  Built-in optional Wapps include:
  - **Birthdays:** dedicated countdown grid, yearly calendar overview, gift ideas per person, and `.vcf` / Android Contacts import.
  - **Timer:** multi-timer cockpit with rotary dial, presets, family sessions and spoken finish alerts.
  - **Medications:** open a dose from the dashboard or choose a compartment in **Today**. The family pillbox groups doses by person. Confirm each dose individually. Undo restores the previous stock.
    Swipe or use the arrows to change days. Future dates are read-only. Manage medications in **Plan & stock** and open **History** for the last 14 days. The history button can be hidden in settings.
    When the Wapp is limited to specific people, each medication needs an owner. Select **All** to assign older entries in **Plan & stock**.
  - **Waste Calendar:** pickup schedule with SVG wheelie bins, choice between compact multi-column list and a
    horizontally scrolling bin calendar (Settings → Waste Calendar), ICS import & live subscriptions, calendar sync and evening-before reminders.
  - **Cycle:** 100% local cycle tracking with 4-phase SVG wheel and a discreet wall-tablet mode.
  - **Meal Plan:** weekly planner with a 24-recipe starter repository, recipe URL import, recipe forking/variants and automatic Shopping pantry sync.
  - **Training:** for exercise, stretching and physio. A ball bounces from one workout to the next; press it down to tick one off. Fixed days or “twice a week”, optional reminders and Android Health Connect import.
  - **Study:** the whole term in one strip that unfolds the week under your finger; exams and assignments grow as wedges from the day you start. Plus a weekly timetable, ICS import and an optional focus timer.
  - **Expenses:** track allowances (weekly/monthly plans with payout timeline), earnable household chores with bonus
    payouts, and shared euro expenses per group — including live **Splid** group sync (native on Android, via the
    Cloudflare Worker in PWA), local groups with settlement suggestions, and a Dashboard widget.
  - **Departure & Commute Monitor:** live public transit boards with walk-time traffic light ([Transitous](https://transitous.org/sources/)),
    door-to-door transit/car/bike commute routes (Valhalla out of the box, optional TomTom or Google Routes live traffic),
    and a lazy-loaded interactive Leaflet route map with selectable free map styles and traffic segments. Older saved stops are
    looked up by name. If a stop cannot be matched, edit the existing board and select the stop again to keep its settings.
  - **Emergency Prep:** how many days your household gets by, the official German (BBK) checklist as your inventory with target and actual amounts, expiry tracking, NINA alerts, and step-by-step help when something happens, also offline.
  - **Cleaning:** chores gather dust until somebody wipes them clean; note what you notice, see who got what done, and keep household records.
  - **Reminders:** recurring maintenance & deadline tracker (car, appliances, contracts, documents) with configurable lead times.
  - **Pets:** several animals per home, profiles, feeding/care schedules, vet & chip info and completion logs.
  - **Health:** see on calm figures what comes up next (“book a visit”, “booked”, “been there”) and keep vaccines, checkups, allergies and blood type in one place per person. Entries can stay private, an emergency card is optional, and each person can lock their area with a PIN on this device.
  - **Flatshare board:** pull the line up for “getting louder” or down for “quiet please”, and flatmates answer with a tap. Tap a flatmate to send them home or out. The widget counts only people marked at home or hosting guests.
    Pin shared or signed notes, send low supplies to the shopping list and open **All supplies** or **All house rules** to manage entries.
    Delete from the editor and use **Undo** to restore an entry.
  - See the [Wapp SDK guide](docs/WAPPS.md) and [submission instructions](CONTRIBUTING.md).
  - Explore the [earlier Wapp layout study](docs/wapp-layout/README.md) with an offline prototype of the Wapp layouts.
- **Wall mode & power saving:** the screen stays on, the app returns to the overview after inactivity, refreshes itself
  and works offline from its cache. In the Android app, optional **Screen & power saving** settings (Settings → Device)
  can turn the display completely off or dim it to black after a timeout (or timeout + room silence), sleep through
  quiet hours at night, and wake back up via “OK Wally”, tap or room sound.

## Design

The [HomeWally design guidelines](DESIGN_SYSTEM.md) govern new and revised screens, Wapps and widgets. They define shared controls, room for distinctive interactions and how colours work across styles. Existing screens may still differ from the guidelines.

- **Persona templates** (Settings → Wapps → Templates): 8 curated household presets (**Family with kids**, **Focus & Everyday**,
  **Health & Balance**, **Study & Campus**, **Sport & Fitness**, **Comfort & Seniors**, **Flatshare**, **Minimal / Start clean**) plus **All-In**, configuring
  matching Wapps and a balanced 6×3 dashboard layout in one tap without overwriting your chosen design, light/dark mode, or personal data.
- **Styles & light/dark mode** (Settings → Design & **HomeWally Store → Designs**): **HomeWally** (`wally`) is the pre-installed default design – night
  indigo or daylight, crisp cards, unified style accent and Plus Jakarta Sans. Seven additional designs (**Simple**, **Frosty**, **Concept**, **Aurora**,
  **Retro**, **Robot**, **Digital** — with configurable accent colour for **Concept**, **Robot** & **Digital**) can be previewed and installed directly from **HomeWally Store → Designs**. Light/dark follows the device or is set by hand.
- **Colours follow the style:** a single style accent drives navigation, headers, widgets and primary actions; people, subjects and shopping departments keep the colour they were given, harmonized into each style's palette.
- **One symbol set for everything:** things look the same in every Wapp and on every device. Choose between OpenMoji
  (default), Noto, Fluent and Twemoji under **Settings → Design**; all sets are bundled with the app.
- **Local Wapp settings:** weather icons (Meteocons, Material, Fluent) are configured inside **Weather**; timetable bell times/subjects live in **Timetable**, and game limits live in **Games**.
- All fonts are bundled locally (no Google Fonts).

## Try it & start over

- **Interactive first-start onboarding:** a 4-step guided setup (language, live Persona template picker with light/dark
  mode, household people & avatars, and a quick tour introducing the **HomeWally Store**, Dashboard editing and voice
  control) launches automatically on fresh installs and can be reopened anytime under **Settings → About HomeWally**.
- **Demo family:** on the first start (or later under Settings → Backup) the app can load a demo family that fills
  every area – events, timetables, pinboard notes, shopping list, weather places and photos.
- **Remove demo data:** Settings → Backup removes only the demo data and keeps everything you entered yourself.
- **Reset the app:** Settings → Backup puts the app back into its first-start state on this device.
- **Full backup (export/import):** Settings → Backup exports all device data as JSON (people, calendars, local events,
  birthdays, timetables, settings, pinboard notes, shopping list, weather places, dashboard layout, photo frame settings, games
  & records, Wapp settings & data, sound/reminder/notification settings, power saving settings and module order) to back it up or
  move it to another device. Local photos, `.wapp` packages, proxy access key and API keys stay on the device.
  On Android, the system picker lets you choose a local folder or a writable folder from an available cloud provider.
  Browsers with a save dialog offer a destination picker. Other browsers use their download settings.

## Run locally

On Windows just double-click **`start-lokal.bat`**. Or manually:

```bash
npm install
npm run dev        # http://localhost:5173 (also reachable on the local network, --host)
npm run build      # production build to dist/
npm run check      # typecheck, ESLint, Prettier and tests (also runs before every deploy)
npm run format     # format the code with Prettier
npm run images:explain  # re-create docs/images from the built demo (needs Edge or Chrome)
```

## Proxy (Cloudflare Worker, one-time, free)

### Why is Cloudflare needed?

HomeWally has no central server and no user accounts – the app runs directly on your device. When you run HomeWally
as a **website or PWA in the browser** and subscribe to external `.ics` calendars (Google, Outlook.com, Microsoft 365,
iCloud), browsers block direct requests to those calendar servers because of **CORS** (the providers do not send
`Access-Control-Allow-Origin` headers on calendar subscription feeds).

The tiny Cloudflare Worker in `worker/worker.js` solves this as your **own private, free CORS relay** (Cloudflare's
free tier includes 100,000 requests/day – far more than a family calendar will ever use):

- **When you don't need it:** The **Android app** loads `.ics` feeds natively without browser CORS and does not need
  Cloudflare at all. You also don't need it if you only use the local family calendar and birthdays calendar.
- **Why everyone deploys their own:** `ALLOWED_ORIGINS` restricts browser access to your own hosted URL (e.g. your own
  GitHub Pages fork), and running your own worker ensures your secret calendar links never pass through anyone else's
  proxy.
- **Privacy & safety by design:**
  - The app sends the secret calendar link in the body of a `POST` request – it is not part of the URL and therefore
    doesn't show up in logs or analytics (`[observability] enabled = false` in `worker/wrangler.toml`).
  - It stores nothing and writes no logs.
  - Only real iCal files (`BEGIN:VCALENDAR`) up to 5 MB are passed on; IP addresses, `localhost` and local network names
    are blocked, also as the target of a redirect from the calendar provider.
  - Cloudflare caches a calendar for 5 minutes; “Reload” in the app bypasses the cache and fetches it fresh.

### Set up with an AI agent (fastest)

If you use an AI coding agent (Antigravity, Claude Code, Codex, Cursor, GitHub Copilot, …), use the ready-made setup
prompt in **[`docs/prompts/cloudflare-worker.md`](docs/prompts/cloudflare-worker.md)** — or just ask your agent to
follow that file. It guides the agent through configuring `ALLOWED_ORIGINS`, logging into Cloudflare, deploying the
worker, setting a random `ACCESS_KEY` secret and verifying the deployment.

### Set up manually with wrangler (recommended)

```bash
npx wrangler@4 login
```

```bash
npm run worker:deploy
```

The settings live in `worker/wrangler.toml`: `ALLOWED_HOSTS` (allowed calendar servers, default `*` = all; stricter
e.g. `calendar.google.com, outlook.live.com, outlook.office365.com, *.icloud.com`) and `ALLOWED_ORIGINS` (sites allowed
to use the worker from the browser – localhost and the local network are always allowed). Test locally:
`npm run worker:dev`.

### Or in the Cloudflare dashboard

1. <https://dash.cloudflare.com> → Workers & Pages → Create → “Start with Hello World”, name `homewally-ics-proxy`,
   Deploy.
2. “Edit code”, replace everything with the contents of `worker/worker.js`, Deploy.
3. Optionally set `ALLOWED_HOSTS` / `ALLOWED_ORIGINS` under Settings → Variables.

Then enter the address (`https://homewally-ics-proxy.<name>.workers.dev`) in the app under
**Settings → Calendars → Advanced** (shown once you tap “Add calendar”) and click “Save & test”.

### Access key (recommended)

Without a key, anyone who knows the worker address can use it as an ICS proxy. With a key, the worker only serves your
own app:

1. Set a long random value as the secret `ACCESS_KEY` – `npx wrangler@4 secret put ACCESS_KEY --config worker/wrangler.toml`
   or in the dashboard under Settings → Variables and Secrets (type “Secret”).
2. Enter the same value in the app under **Settings → Calendars → Advanced** in the “Key” field and click “Save & test”.
   Needed on every device (never exported in JSON backups).

Errors come back as English codes (e.g. `{"error": "host_not_allowed", "detail": "example.com"}`); the app shows them
in its own language.

## Finding subscription links

| Provider | Where |
|---|---|
| Google | calendar.google.com → Settings → choose calendar → “Integrate calendar” → **Secret address in iCal format** |
| Outlook.com / Live | outlook.live.com → Settings → Calendar → Shared calendars → **Publish a calendar** → ICS link |
| Microsoft 365 | outlook.office.com → same as above; if the option is missing, IT has disabled publishing |
| iCloud | Calendar app → Info → **Public Calendar** |

The links are secret: anyone who knows them can read the events. Depending on the provider, changes arrive with some
delay (Google sometimes several hours, Outlook usually faster).

## Splid configuration

Group members only enter their invitation code. Use authorized client credentials for your own deployment. These identify a client and do not replace the group code.

- Android releases require Actions secrets SPLID_APP_ID and SPLID_CLIENT_KEY. Only the native build step receives them. They are extractable from the installed app. Public repositories do not upload Android bundles as Actions artifacts.
- Local native builds can use VITE_SPLID_APP_ID and VITE_SPLID_CLIENT_KEY in .env.native.local. With no complete pair the app uses the configured proxy. Never use an administrator key.
- For the PWA, set ACCESS_KEY, SPLID_APP_ID and SPLID_CLIENT_KEY as secrets on your private Cloudflare Worker before updating it. Use the same ACCESS_KEY in HomeWally. The calendar-only proxy still works without Splid credentials. Never serve a Worker with unrestricted Splid access.
- The web build needs no Splid secrets. Never paste client credentials into issues, pull requests, or the browser UI.

## Publish on GitHub Pages

1. In the repo: **Settings → Pages → Source: GitHub Actions**.
2. For a private repository with Pages enabled, set the Actions variable `ENABLE_PRIVATE_PAGES` to `true`.
3. The workflow `.github/workflows/deploy.yml` builds and publishes on every push.
   Address afterwards: `https://<your-github-name>.github.io/homewally/`

## Android app

The Android app **HomeWally** wraps the same web code with [Capacitor](https://capacitorjs.com) and can be set as the
tablet's home screen (launcher), including the “Apps” area (with long-press app management: add to overview, App Info,
uninstall) and a live battery widget with 24-hour history. It loads calendar links directly without the worker, adapts
the system status/navigation bar contrast to light/dark mode (with an option in Settings → Device to hide the status
bar), supports native location access for weather and reads voice answers and optional event reminders aloud.

- Native project: `android/`; configuration: `capacitor.config.ts` (package name `io.github.indigodev.homewally` –
  fixed in the Play Store, never change it).
- Build locally: `npm run android:sync` (downloads the offline Vosk wake-word model, about 40 MB, via
  `npm run wakeword:fetch`, builds the web bundle and runs `cap sync`), then open `android/` in Android Studio.
- App icon: adaptive icon (background, foreground and a monochrome layer for themed icons) as vector drawables in
  `android/app/src/main/res/drawable/`; the web icons are in `public/`.
- The workflow `.github/workflows/android.yml` builds a signed AAB for a release tag or a manual run and can upload it
  to Google Play internal testing. The bundle includes the Wapps from the repository. Required repository
  secrets are listed at the top of the workflow file.
- Store listing metadata, graphics and privacy policy live in `play/` and `public/privacy.html` and can be synced to
  Google Play via `.github/workflows/play-store.yml` (`node scripts/play-sync.mjs`).

## Set up a tablet or computer

- **iPad:** open the page in Safari → Share → **Add to Home Screen**.
- **Edge / Chrome (Windows, Android):** open the page → menu → **Install app**; it then runs in its own window.
- Transfer the configuration from another device: there Settings → Backup → Export, move the file over (e.g.
  AirDrop/iCloud) and import it.
- iPad for wall use: Settings → Accessibility → enable **Guided Access**, open the app, triple-click the side button →
  Start.
- Auto-lock is prevented via the Wake Lock API (iPadOS ≥ 16.4); on older devices set Auto-Lock to “Never”.

## Platform development

To preview the setup of a private family backend, run `npm run backend:setup` in a terminal (Node.js 22+). Add `-- --lang en` for English. The [setup wizard](docs/BACKENDS.md) uses fictional projects only and makes no network requests or changes.

Use `npm run family:cloud` with the [private test project instructions](docs/BACKENDS.md#erstes-gerät-im-privaten-cloud-test) to verify a live Firebase project, approve its first admin device and reopen the same browser profile. This development mode uses real Firebase services.

For an installed Edge PWA and a separate Android debug APK, see the [private platform test](docs/BACKENDS.md#privater-plattformtest-mit-pwa-und-android). These builds use the isolated test backend and leave the normal release packages unchanged.

Start the [second device](docs/BACKENDS.md#zweites-gerät-per-qr-koppeln) with `npm run family:guest` to scan a private invitation or load its PNG without a Firebase CLI login.

Run `npm run family:preview` to compare sample private and shared shopping lists in the terminal. Add `-- --lang en` for English. This preview never reads or uploads your own data.

The [local family sync prototype](backends/firebase/README.md) uses the Firebase Auth and Firestore emulators to test QR pairing, role changes, revocation, offline queue recovery and per-item shopping conflicts including custom products across three simulated devices. A fresh session simulates replacement of a lost admin device. Use Node.js 22+ and Java 25. From the repository root run `npm ci --prefix backends/firebase --ignore-scripts`, then `npm run test:family`. For a full restart, backup, restore and disconnection test with an installed Microsoft Edge, run `npm --prefix backends/firebase run test:restart` separately after the first emulator run has finished. Both tests use local emulators only.

See [platform support](specs/multiplatform.md) and the [technical roadmap](specs/roadmap.md). Active release targets are **Web / PWA** and **Android** (native Windows WebView2 via `npm run build:windows` and iOS are currently on hold).

## Configuration & privacy

- Everything (people, calendar links, local events, birthdays, settings, event cache, pinboard notes, shopping list, weather
  places, games, Wapp data, sounds, battery history) is stored on the device, in `localStorage`. If you turn on family sync, shared areas are also stored in your own Firebase project. Photos are stored
  in IndexedDB. Wapp packages are included with the app. There is no server of ours.
- The JSON backup contains secret calendar links – don't share it. Voice API keys, proxy access keys, and optional
  live-traffic API keys (TomTom / Google Routes) stay strictly on this device and are never exported.
- Services the app talks to directly:
  - Public/school holidays: [OpenHolidays API](https://www.openholidaysapi.org), licence ODbL.
  - Weather, places, pollen and UV: [Open-Meteo](https://open-meteo.com); weather warnings and rain radar (Germany and
    border regions) of the DWD, CC BY 4.0, via [Bright Sky](https://brightsky.dev).
  - Departure & commute monitor (only when used): [Transitous](https://transitous.org/sources/) (stop searches by name or
    coordinates, public transit departures and journeys), [Valhalla](https://github.com/valhalla/valhalla) on the FOSSGIS community server (base car/bike routes), OpenFreeMap / OpenStreetMap-based tiles
    (interactive route map), and optionally TomTom Routing API or Google Routes API (live traffic with your own key).
  - Voice control (only when switched on with your own key): Google Gemini API or OpenAI API.
  - Splid groups are read-only. Android fetches them directly and the PWA uses your configured Cloudflare Worker. Invitation codes stay on this device. Reconnect after restoring a backup on a different device. Groups with unsupported transactions show a warning instead of partial balances.
  - Free photos: picsum.photos (a fixed selection in the photo frame, and when the demo family is loaded).

## Project structure

```
src/
  main.tsx              entry point (fonts, styles, service worker)
  App.tsx               shell: module navigation, wall mode, screensaver
  store.tsx             configuration (people, calendars, settings), colour painter, person filter
  wally.css             the HomeWally design (default style)
  themes.css            the other selectable styles
  styles.css            app shell and shared components
  dashboard/            overview with its widgets
  CalendarModule.tsx    calendar area; views/ = overview, hours, year, agenda
  modules/              Core module registry, .wapp ZIP/manifest parser & sandboxed Wapp runtime/SDK
  wapps/                HomeWally Store (Wapps & Designs catalog, previews, install/uninstall lifecycle)
  myday/ pinboard/ timetable/ shopping/ weather/ frame/ games/ apps/ voice/
  birthdays/ meds/ waste/ cycle/ meals/ training/ study/ timer/ departures/
  finance/ prepping/ cleaning/ reminders/ pets/ health/ flatshare/
                        built-in Wapps & feature areas
  settings/             core settings dialog (family, calendars, Wapps, design, sounds, voice, device, backup)
  lib/                  stores, parsers (ICS, vCard, BMP, recipe, DAV), Family Sync bridge, backup & demo data
  i18n/                 German (source) and English texts
  native/               platform bridge (Android launcher, battery, system bars, direct HTTP, speech, wake word, Health Connect, Windows WebView2)
public/                 icons, manifest, service worker, privacy policy, bundled symbols and weather icons
wapps/                  store catalog & 3:2 cover art (`wapps/_covers/*.jpg`)
backends/firebase/      optional Family Sync setup CLI for your own Firebase project, rules (`v1.10`), sync journals & tests
worker/                 Cloudflare Worker (ICS & Splid proxy), wrangler.toml, tests
specs/                  product direction & operating modes (`product.md`), personas, architecture, engineering, backend, family-sync, multiplatform & integrations specs
docs/                   user guide (`GETTING_STARTED.md`), explainer images, Play Store review, developer guides (`WAPPS.md`, `BACKENDS.md`, `RELEASE_CHECKLIST.md`) & AI setup prompts
android/                Android project (Capacitor, HomeWally)
windows/                Windows WebView2 host project (currently on hold)
scripts/                contract tests, symbol/icon fetchers, catalog builder & `.wapp` packer (`pack-wapp.mjs`)
```
