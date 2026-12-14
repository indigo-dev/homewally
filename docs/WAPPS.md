# Interne Wapp-Entwicklung bei HomeWally

HomeWally besteht aus einem festen **Kern** (**Übersicht** & **Kalender** inkl. Personenfilter, Themes, Sounds, Sprachsteuerung und Backup) und modularen **Wapps**.

HomeWally entwickelt und liefert alle Wapps intern aus. Unter Einstellungen → Wapps → Store werden nur mit der App ausgelieferte Funktionen aktiviert. Interne Pakete benötigen einen Eintrag in der Liste official in wapps/catalog.json. Fremdimporte und Netzwerkzugriff sind gesperrt.

---

## 1. Das `.wapp`-Paketformat

Eine `.wapp`-Datei ist technisch ein standardmäßiges **ZIP-Archiv**. Der Build erlaubt bis zu 2.000.000 Bytes pro Archiv, 20 MB entpackt und 200 Dateien.

```text
meine-app.wapp (ZIP)
├── manifest.json       # Pflicht: ID, Name, Icon, Einstieg, Berechtigungen
├── app.html            # Einstiegspunkt (lokale JS/CSS/Bilder per relativen Pfaden)
├── app.css
├── app.js
└── assets/             # optionale Bilder/SVGs (komplett offline gebündelt)
```

Verpacken eines Ordners zu `.wapp`:

```bash
node scripts/pack-wapp.mjs wapps/study-timer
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
  "author": "HomeWally",
  "entry": "app.html",
  "hasSettings": true,
  "permissions": ["storage", "family:read"],
  "category": "focus",
  "preview": "preview.jpg",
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
- **`hasSettings`** *(optional)*: Blendet im oberen Header eine Modul-Einstellungstaste ein und ruft in der App `HomeWally.onOpenSettings(cb)` auf (lokale Einstellungen liegen komplett in der Wapp).
- **`widget`** *(optional)*: Erlaubt Platzierung auf dem HomeWally-Dashboard in Größen aus `["s", "m", "t", "l"]`.

---

## 3. Berechtigungen & Constraints (Sicherheitsgrenzen)

Jede interne Paket-Wapp läuft isoliert in einer `<iframe sandbox="allow-scripts allow-forms">`-Umgebung (**kein** `allow-same-origin`, `connect-src 'none'`). Beim Installieren sieht der Nutzer alle angeforderten Berechtigungen:

| Permission | Bedeutung |
|---|---|
| `storage` | Eigener gekapselter JSON-Speicher (`fc.miniapp.<id>`), wird automatisch gesichert. Immer aktiv. |
| `family:read` | Liest Liste der Familienmitglieder (`id`, `name`, `color`, `avatar`). Keine privaten Kalender-Links. |
| `calendar:read` | Liest heutige/morgige Termine (Titel, Uhrzeit, Personen-IDs). Nie ICS-Abo-URLs. |
| `voice` | Reserviert für eigene Sprachbefehls-Trigger. Kein Zugriff auf Audio oder API-Keys. |

Netzwerkzugriff ist gesperrt.

**Was grundsätzlich nicht erlaubt ist:**
- Kein Zugriff auf Gemini-/OpenAI-API-Keys, Kalender-Abo-Links oder Daten anderer Wapps.
- Kein Zugriff auf Android-System-APIs (`uninstall`, App-Launcher, Mikrofon-Daueraufnahme).
- Speicherlimit: max. 512 KB JSON pro Wapp-Store.

---

## 4. Das `window.HomeWally`-SDK in der Wapp

HomeWally injiziert automatisch alle aktiven CSS-Theme-Tokens (`--bg`, `--surface`, `--surface-2`, `--sheet`, `--tint-base`, `--text`, `--muted`, `--accent`, `--accent-text`, `--line`, `--line-strong`, `--ok`, `--danger`, `--radius`, `--shadow`, `--display`, `--mono`) sowie `data-style`, `data-mode` (`light`/`dark`) und `lang`:

```js
// Sprache & Theme
HomeWally.language; // 'de' | 'en'
HomeWally.theme;    // { style, mode, language, fontFamily, tokens }
HomeWally.onThemeChange((theme) => { /* reagieren falls nötig */ });
HomeWally.onOpenSettings(() => { /* eigenes Einstellungs-Panel in der Wapp öffnen */ });

// Gekapselter Speicher (pro Wapp, im HomeWally-Backup enthalten)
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

```

---

## 5. Beispiel-Wapp

Für eigene Pakete die Vorlage in .agents/skills/create-wapp/templates/ verwenden. DE und EN, Autor, Semver, Kategorie und Vorschau (preview.jpg oder preview.png) eintragen. Das Paket in wapps/catalog.json unter official freigeben. Alle Builds enthalten denselben lokalen Katalog. Im Entwicklungsmodus unter Einstellungen → Wapps testen.

## Sprachaktionen für Wapps

Aktivierte Wapps lassen sich über die gemeinsame Navigation öffnen. Eigene Datenabfragen und Änderungen einer Built-in-Wapp brauchen eine explizite Aktion in HomeWally. Beide Live-Anbieter verwenden denselben Katalog in `src/voice/liveTools.ts`. Die Ausführung verwendet die lokale Fachlogik der Wapp und gibt deren Ergebnis an den Anbieter zurück. Der Essensplan nutzt dafür Rezeptsuche, einen korrigierbaren Entwurf und gemeinsames Speichern mit der Einkaufsliste. Neue Aktionen in beiden Sprachen in der Befehlsübersicht und in `VOICE_COMMANDS.md` dokumentieren und ihre Ausführung testen. Interne Pakete können im aktuellen SDK keine eigenen Live-Tools registrieren.
