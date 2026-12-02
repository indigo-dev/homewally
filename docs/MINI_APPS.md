# HomeWally Mini-Apps – Entwickler- & Bauanleitung

HomeWally besteht aus einem festen **Kern** (**Übersicht** & **Kalender** inkl. Personenfilter, Themes, Sounds, Sprachsteuerung und Backup) und modularen **Mini-Apps**.

Unter **Einstellungen → Mini-Apps** lassen sich alle Bereiche aktivieren/deaktivieren, neu sortieren und eigene **`.wma`-Pakete** (*HomeWally Mini-App*) direkt von jedem Gerät aus laden.

---

## 1. Das `.wma`-Paketformat

Eine `.wma`-Datei ist technisch ein standardmäßiges **ZIP-Archiv** (max. 10 MB komprimiert / 20 MB entpackt / max. 200 Dateien) mit folgendem Aufbau:

```text
meine-app.wma (ZIP)
├── manifest.json       # Pflicht: ID, Name, Icon, Einstieg, Berechtigungen
├── app.html            # Einstiegspunkt (lokale JS/CSS/Bilder per relativen Pfaden)
├── app.css
├── app.js
└── assets/             # optionale Bilder/SVGs (komplett offline gebündelt)
```

Verpacken eines Ordners zu `.wma`:

```bash
node scripts/pack-miniapp.mjs examples/mini-apps/study-timer
```

> **Offline-Hinweis:** Alle Referenzen in `app.html` (`<link rel="stylesheet" href="...">`, `<script src="...">`, `<img src="...">`) müssen lokal im Paket liegen. Externe CDN-Skripte oder direkte `fetch()`-Aufrufe im DOM werden per Content Security Policy blockiert.

---

## 2. `manifest.json` Spezifikation

```json
{
  "schemaVersion": 1,
  "id": "study-timer",
  "version": "1.0.0",
  "name": { "de": "Lernzeit", "en": "Study Timer" },
  "description": { "de": "Fokus-Timer & Lerntagebuch", "en": "Focus timer & log" },
  "icon": "⏱️",
  "author": "Dein Name",
  "entry": "app.html",
  "hasSettings": true,
  "permissions": ["storage", "family:read"],
  "allowedHosts": [],
  "widget": {
    "title": { "de": "Lernzeit", "en": "Study Timer" },
    "sizes": ["s", "m", "l"]
  }
}
```

### Felder
- **`schemaVersion`**: Immer `1`.
- **`id`**: Eindeutige ID (`3–40` Zeichen, nur `a-z`, `0-9` und `-`, z. B. `vokabel-trainer`).
- **`name` / `description`**: String oder `{ "de": "...", "en": "..." }`.
- **`entry`**: Relative `.html`-Datei innerhalb des Pakets (Standard `app.html`).
- **`hasSettings`** *(optional)*: Blendet im oberen Header eine Modul-Einstellungstaste ein und ruft in der App `HomeWally.onOpenSettings(cb)` auf (lokale Einstellungen liegen komplett in der Mini-App).
- **`widget`** *(optional)*: Erlaubt Platzierung auf dem HomeWally-Dashboard in Größen aus `["s", "m", "t", "l"]`.

---

## 3. Berechtigungen & Constraints (Sicherheitsgrenzen)

Jede externe Mini-App läuft isoliert in einer `<iframe sandbox="allow-scripts allow-forms">`-Umgebung (**kein** `allow-same-origin`, `connect-src 'none'`). Beim Installieren sieht der Nutzer alle angeforderten Berechtigungen:

| Permission | Bedeutung |
|---|---|
| `storage` | Eigener gekapselter JSON-Speicher (`fc.miniapp.<id>`), wird automatisch gesichert. Immer aktiv. |
| `family:read` | Liest Liste der Familienmitglieder (`id`, `name`, `color`, `avatar`). Keine privaten Kalender-Links. |
| `calendar:read` | Liest heutige/morgige Termine (Titel, Uhrzeit, Personen-IDs). Nie ICS-Abo-URLs. |
| `voice` | Reserviert für eigene Sprachbefehls-Trigger. Kein Zugriff auf Audio oder API-Keys. |
| `network` | Ermöglicht `HomeWally.fetch(url)` **nur** an Hosts aus `allowedHosts` (z. B. `["homeassistant.local:8123"]`). Platzhalter `*` für alle Domains ist verboten. |

**Was grundsätzlich nicht erlaubt ist:**
- Kein Zugriff auf Gemini-/OpenAI-API-Keys, Kalender-Abo-Links oder Daten anderer Mini-Apps.
- Kein Zugriff auf Android-System-APIs (`uninstall`, App-Launcher, Mikrofon-Daueraufnahme).
- Speicherlimit: max. 512 KB JSON pro Mini-App-Store.

---

## 4. Das `window.HomeWally`-SDK in der Mini-App

HomeWally injiziert automatisch alle aktiven CSS-Theme-Tokens (`--bg`, `--surface`, `--surface-2`, `--sheet`, `--text`, `--muted`, `--accent`, `--accent-text`, `--line`, `--line-strong`, `--ok`, `--danger`, `--radius`, `--shadow`) sowie `data-style`, `data-mode` (`light`/`dark`) und `lang`:

```js
// Sprache & Theme
HomeWally.language; // 'de' | 'en'
HomeWally.theme;    // { style, mode, language, fontFamily, tokens }
HomeWally.onThemeChange((theme) => { /* reagieren falls nötig */ });
HomeWally.onOpenSettings(() => { /* eigenes Einstellungs-Panel in der Mini-App öffnen */ });

// Gekapselter Speicher (pro Mini-App, im HomeWally-Backup enthalten)
await HomeWally.storage.set('sessions', data);
const data = await HomeWally.storage.get('sessions');
await HomeWally.storage.remove('sessions');

// Dashboard-Widget aktualisieren (wird vom Core nativ im aktiven Theme gerendert!)
await HomeWally.widget.update({
  metric: '25',
  unit: 'min',
  label: 'Mathe · Jan',
  badge: 'Heute',
  items: [{ text: 'Jan: Mathe', meta: '25m', done: false }],
});

// Sanftes Feedback (respektiert Stummschaltung & Ruhezeit)
await HomeWally.feedback.sound('select'); // 'select' | 'done' | 'saved' | 'ok' | 'win' | 'error'
await HomeWally.feedback.haptic('tap');   // 'tap' | 'hit' | 'match' | 'combo' | 'score' | 'error'

// Familienmitglieder (erfordert "family:read")
const members = await HomeWally.family.list();

// Heutige Termine (erfordert "calendar:read")
const events = await HomeWally.calendar.today();

// Freigegebene Netzwerkanfrage (erfordert "network" + Host in allowedHosts)
const res = await HomeWally.fetch('https://example.org/data.json');
```

---

## 5. Beispiel-Mini-App

Unter [`examples/mini-apps/study-timer`](../examples/mini-apps/study-timer/) liegt eine vollständige, lauffähige Beispiel-Mini-App (**Lernzeit / Study Timer**). Mit folgendem Befehl packst du sie direkt als `study-timer.wma`:

```bash
npm run pack:miniapp examples/mini-apps/study-timer
```

Danach in HomeWally **Einstellungen → Mini-Apps → „Mini-App hinzufügen (.wma)…“** antippen und `study-timer.wma` wählen.

---

## 6. KI-Hilfsprompt für neue HomeWally Mini-Apps

Diesen Prompt kannst du direkt kopieren, um mit einer KI neue Mini-Apps für HomeWally zu erstellen:

```text
Erstelle eine vollständige HomeWally Mini-App als eigenständigen Ordner (`manifest.json`, `app.html`, `app.css`, `app.js`) für mein Wand-Tablet / Familienhub.

Zweck der Mini-App: [HIER DEINE IDEE BESCHREIBEN, z. B. "Vokabel-Trainer für Englisch mit Tagesziel" oder "Pflanzen-Gießplan"]

Halte dich strikt an das HomeWally Mini-App-Format (Schema v1):
1. `manifest.json`:
   - `schemaVersion`: 1
   - `id`: eindeutiger kleingeschriebener Slug (3-40 Zeichen, a-z, 0-9, -)
   - `name` & `description` zweisprachig `{ "de": "...", "en": "..." }`
   - `icon`: passendes Emoji
   - `entry`: "app.html"
   - `permissions`: nur wirklich benötigte aus `["storage", "family:read", "calendar:read", "network"]`
   - falls Dashboard-Widget sinnvoll: `"widget": { "title": { "de": "...", "en": "..." }, "sizes": ["s", "m", "l"] }`
2. Keine externen CDNs, keine inline `<script>`-Blöcke mit externen URLs, kein direktes `fetch()` (nur `await window.HomeWally.fetch(url)` falls `"network"` + `allowedHosts` angegeben sind). Alle Assets lokal im Ordner referenzieren (`app.css`, `app.js`).
3. UI & Design:
   - Ausschließlich HomeWally CSS-Custom-Properties nutzen: `var(--surface)`, `var(--surface-2)`, `var(--text)`, `var(--muted)`, `var(--accent)`, `var(--accent-text)`, `var(--line)`, `var(--line-strong)`, `var(--ok)`, `var(--danger)`, `var(--radius)`. Dadurch funktioniert die Mini-App automatisch in allen 6 Stilen sowie im Hell- und Dunkelmodus.
   - Touch-optimiert für Querformat-Tablets (große Buttons >= 44px, keine horizontalen Scrollbalken) und responsive auf kleineren Screens.
   - Zweisprachig (`window.HomeWally.language` -> `'de'` / `'en'`).
4. Integration über `window.HomeWally`:
   - Daten mit `await HomeWally.storage.get(...)` / `.set(...)` speichern.
   - Dashboard-Widget per `await HomeWally.widget.update({ metric, unit, label, items })` aktuell halten.
   - Klicks/Erfolge mit `HomeWally.feedback.sound('select' | 'done' | 'win' | 'error')` und `HomeWally.feedback.haptic('tap' | 'match')` bestätigen.
```
