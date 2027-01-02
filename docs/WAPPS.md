# HomeWally Wally Apps (Wapps) – Entwickler- & Bauanleitung

HomeWally besteht aus einem festen **Kern** (**Übersicht**, **Kalender**, **Mein Tag** sowie **Apps** unter Android inkl. Personenfilter, Themes, Sounds, Sprachsteuerung und Backup) und modularen **Wapps**.

Für Gestaltung und Bedienung gelten die [verbindlichen HomeWally-Designrichtlinien](../DESIGN_SYSTEM.md). Beantworte vor der Umsetzung die Entwurfsfragen in Abschnitt 9 und prüfe das Ergebnis anhand der Abnahmeliste. Die [frühere Layoutstudie](wapp-layout/README.md) enthält eine interaktive Offline-Vorschau. Die folgende SDK-Dokumentation beschreibt den aktuellen Funktionsumfang.

Für Smartphones gelten die [Mobile Design Patterns mit Bildreferenz](../DESIGN_SYSTEM.md#mobile-design-patterns). Der Host verantwortet die feste untere Navigation und die Wapp-Auswahl. Externe Wapps duplizieren diese Leiste nicht. Ihr eigener Inhalt behält seine charakteristische Bedienung.

Für große Layouts gelten die [Tablet Design Patterns mit Bildreferenz](../DESIGN_SYSTEM.md#tablet-design-patterns). Im Kopf stehen Personen in einer gemeinsamen Leiste. Gewählte Personen erhalten eine deckende Füllung in ihrer harmonisierten Farbe. Die aktive Funktion hebt sich als neutrales, erhabenes Segment ab.

In der Web-App und unter Android findest du den **HomeWally Store** (für **Wapps** und **Designs**) direkt über die Navigation oder unter **Einstellungen → Wapps**. Beide Builds bringen den Katalog und gebündelte Pakete mit. Unter **Entdecken** kannst du seitlich durch Themenreihen blättern, eine Kategorie über **Alle anzeigen** öffnen oder gezielt suchen. Wenn du aus einer Detailansicht zurückkehrst, behält der Store deine Position bei.

Mit **Demo ausprobieren** öffnest du eine integrierte, webfähige Wapp in einer temporären Web-Sitzung mit Beispieldaten. Änderungen in der Demo verschwinden beim Neuladen. Unter **Wapp teilen** findest du den QR-Code für die öffentliche Vorschau.

**Installiert** zeigt deine Wapps in der Reihenfolge der Hauptnavigation. Über **Verwalten** kannst du sie umsortieren oder deinstallieren. Deine gespeicherten Inhalte sind bei einer Neuinstallation wieder verfügbar.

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
node scripts/pack-wapp.mjs wapps/<id>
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
- **`hasSettings`** *(optional)*: Blendet im oberen Header eine Modul-Einstellungstaste ein und ruft in der App `HomeWally.onOpenSettings(cb)` auf (lokale Einstellungen liegen komplett in der Wapp).
- **`widget`** *(optional)*: Erlaubt Platzierung auf dem HomeWally-Dashboard in Größen aus `["s", "m", "t", "l"]`.

---

## 3. Berechtigungen & Constraints (Sicherheitsgrenzen)

Jede externe Wapp läuft isoliert in einer `<iframe sandbox="allow-scripts allow-forms">`-Umgebung (**kein** `allow-same-origin`, `connect-src 'none'`). Beim Installieren sieht der Nutzer alle angeforderten Berechtigungen:

| Permission | Bedeutung |
|---|---|
| `storage` | Eigener gekapselter JSON-Speicher (`fc.miniapp.<id>`), wird automatisch gesichert. Immer aktiv. |
| `family:read` | Liest Liste der Familienmitglieder (`id`, `name`, `color`, `avatar`). Keine privaten Kalender-Links. |
| `calendar:read` | Liest heutige/morgige Termine (Titel, Uhrzeit, Personen-IDs). Nie ICS-Abo-URLs. |
| `voice` | Reserviert für eigene Sprachbefehls-Trigger. Kein Zugriff auf Audio oder API-Keys. |
| `network` | Im SDK vorgesehen für `HomeWally.fetch(url)` an Hosts aus `allowedHosts` (z. B. `["homeassistant.local:8123"]`). Platzhalter `*` oder TLD-Wildcards (`*.com`) sind verboten; im gebündelten HomeWally Store ist `network` derzeit gesperrt (`scripts/wapps-catalog.mjs`). |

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

// Freigegebene Netzwerkanfrage (erfordert "network" + Host in allowedHosts)
const res = await HomeWally.fetch('https://example.org/data.json');
```

---

## 5. Katalog-Build & Einreichung

Neue externe Wapps werden unter `wapps/<id>/` abgelegt und mit folgendem Befehl verpackt:

```bash
npm run pack:wapp -- wapps/<id>
```

Zum Testen `npm run dev` starten und die Wapp im **HomeWally Store** installieren. Der Build erzeugt das benötigte Paket selbst. (Der frühere Beispiel-Timer wurde inzwischen als integrierte Built-in-Wapp unter `src/timer/` aufgenommen.)

Der Katalog-Build erwartet eine englische Beschreibung und einen englischen Namen (`description.en` und `name.en`), einen Autor, eine Version im Format `x.y.z`, ein Vorschaubild (`preview.png` oder `preview.jpg`) und eine Kategorie (`focus`, `family`, `home` oder `utilities`). Die Website unter `/wapps/` und die Wapp-Detailseiten werden zusammen mit dem Web-Build veröffentlicht. Die [Anleitung für Einreichungen](../CONTRIBUTING.md) beschreibt den Pull-Request-Ablauf.

`npm run build` und `npm run build:native` bündeln dieselben Wapps. Der Android-Workflow nutzt den nativen Build vor `cap sync android`. Der Web-Build veröffentlicht zusätzlich die Vorschauseiten.

---

## 6. KI-Hilfsprompt für neue HomeWally Wally Apps (Wapps)

Diesen Prompt kannst du direkt kopieren, um mit einer KI neue Wapps für HomeWally zu erstellen:

```text
Erstelle eine vollständige HomeWally Wally App (Wapp) als eigenständigen Ordner (`manifest.json`, `app.html`, `app.css`, `app.js`) für mein Wand-Tablet / Familienhub.

Zweck der Wapp: [HIER DEINE IDEE BESCHREIBEN, z. B. "Vokabel-Trainer für Englisch mit Tagesziel" oder "Pflanzen-Gießplan"]

Beschreibe vor der Umsetzung kurz die Hauptaufgabe, den ersten Blick, das prägende Element, seine Bedienung, die Personenwahl und die führende Farbrolle. Zeige, wie sich die Ansicht auf Tablet und Smartphone anpasst und welche Inhalte erst auf Abruf erscheinen. Beachte DESIGN_SYSTEM.md, sofern im Projekt verfügbar.

Halte dich an das HomeWally Wally App (Wapp)-Format (Schema v1) und die folgenden Qualitätsstandards.
1. `manifest.json`:
   - `schemaVersion`: 1
   - `id`: eindeutiger kleingeschriebener Slug (3-40 Zeichen, a-z, 0-9, -)
   - `version`: Semver (z. B. `"1.0.0"`), `author`
   - `name` & `description` zweisprachig `{ "de": "...", "en": "..." }`
   - `icon`: passendes Emoji, `entry`: `"app.html"`, `hasSettings`: `true` (falls eigene Einstellungen sinnvoll sind)
   - `permissions`: nur wirklich benötigte aus `["storage", "family:read", "calendar:read", "network"]` (`storage` immer enthalten; `family:read` sobald Personenbezug sinnvoll ist)
   - Dashboard-Widget: `"widget": { "title": { "de": "...", "en": "..." }, "sizes": ["s", "m", "l"] }` (sinnvolle Größenstufen aus `s`, `m`, `t`, `l` wählen)
2. Offline & Sicherheit:
   - Keine externen CDNs, keine inline `<script>`-Blöcke mit externen URLs, kein direktes `fetch()` (nur `await window.HomeWally.fetch(url)` falls `"network"` + `allowedHosts` angegeben sind). Alle Assets lokal im Ordner referenzieren (`app.css`, `app.js`).
3. Familienbezug & Personen-Zuordnung:
   - Prüfe vorab explizit: Gilt die Wapp für den ganzen Haushalt (neutral, kein unnötiger Personenfilter) oder für einzelne/ausgewählte Familienmitglieder?
   - Bei Personenbezug `"family:read"` nutzen (`await HomeWally.family.list()`). Im Editor Avatar-Pills zur Zuordnung verwenden. Im großen Kopf die gemeinsame Personenleiste mit deckender Personenfüllung ohne Avatar-Ringe und bei Enge das Avatar-Menü nutzen. Native `<select>`-Felder für Personen vermeiden. Gelöschte oder fehlende Mitglieder sauber abfangen.
4. Export, Backup, Persistenz & Sync-Vorbereitung:
   - Sämtliche Daten und Einstellungen ausschließlich über `await HomeWally.storage.get(...)` / `.set(...)` / `.remove(...)` speichern (kein `localStorage`!). Dadurch sind alle Wapp-Daten automatisch im HomeWally-Export/-Import und Werksreset enthalten.
   - Klare, abwärtskompatible JSON-Struktur mit stabilen Eintrags-IDs (keine geheimen Schlüssel, keine großen Base64-Bilder, Demo-/Beispieleinträge klar unterscheidbar), damit Daten sauber gesichert und künftig synchronisiert werden können; bei umfangreichen Einstellungen ein eigenes Einstellungs-Panel per `HomeWally.onOpenSettings(...)` inkl. sauberer Reset-Option anbieten.
5. Dashboard-Widget:
   - Beim Start und nach jeder relevanten Datenänderung `await HomeWally.widget.update({ metric, unit, label, badge, items: [{ text, meta, done }], updatedAt: Date.now() })` aufrufen, damit das Widget in allen freigegebenen Größenstufen aussagekräftig und aktuell bleibt.
6. Demo- & Starter-Daten:
   - Starte mit sinnvollen zweisprachigen Vorlagen oder Beispieldaten, die sich sauber entfernen lassen. Im zentrierten Leerzustand kann „Beispieldaten laden“ angeboten werden. Eine bereits sichtbare Hinzufügen-Aktion darf dort kein zweites Mal erscheinen.
7. UI, Design & Barrierefreiheit:
   - Nutze den gemeinsamen Rahmen des Hosts und ein prägendes Element für die Hauptaufgabe. Zeige Kern und wichtigste Handlung am Wand-Tablet ohne Seitenscrollen. Biete für direkte Gesten eine einfache Alternative an. Gelegentlich benötigte Werkzeuge bleiben auf Abruf.
   - Nutze den gemeinsamen Bedienakzent ohne Wapp-eigene Akzentfarbe. Harmonisiere Personen- und Kategoriefarben nur bei der Darstellung. Objekte behalten ihre Originalfarben. Kennzeichne Zustände zusätzlich mit Symbol oder Text.
   - Ausschließlich HomeWally CSS-Custom-Properties nutzen: `var(--bg)`, `var(--surface)`, `var(--surface-2)`, `var(--sheet)`, `var(--text)`, `var(--muted)`, `var(--accent)`, `var(--accent-text)`, `var(--line)`, `var(--line-strong)`, `var(--ok)`, `var(--danger)`, `var(--radius)`, `var(--shadow)`, `var(--display)`, `var(--mono)`. Dialoge/Sheets immer mit deckendem `var(--sheet, var(--surface))` für Glas-Themes (`aurora`, `clear`, `flow`).
   - Touch-optimiert für Querformat-Tablets (große Buttons >= 44px, keine horizontalen Scrollbalken), responsive auf schmaleren Screens, `prefers-reduced-motion: reduce` respektieren.
   - Vollständig zweisprachig (`HomeWally.language` -> `'de'` / `'en'`, Live-Update über `HomeWally.onThemeChange`).
   - Klicks/Erfolge mit `HomeWally.feedback.sound('select' | 'done' | 'saved' | 'ok' | 'win' | 'error')` und `HomeWally.feedback.haptic('tap' | 'match')` bestätigen.
```

## Sprachaktionen für Wapps

Aktivierte Wapps lassen sich über die gemeinsame Navigation öffnen. Eigene Datenabfragen und Änderungen einer Built-in-Wapp brauchen eine explizite Aktion in HomeWally. Beide Live-Anbieter verwenden denselben Katalog in `src/voice/liveTools.ts`. Die Ausführung verwendet die lokale Fachlogik der Wapp und gibt deren Ergebnis an den Anbieter zurück. Der Essensplan nutzt dafür Rezeptsuche, einen korrigierbaren Entwurf und gemeinsames Speichern mit der Einkaufsliste. Neue Aktionen in beiden Sprachen in der Befehlsübersicht und in `VOICE_COMMANDS.md` dokumentieren und ihre Ausführung testen. Externe Pakete können im aktuellen SDK keine eigenen Live-Tools registrieren.

---

## Familien-Synchronisierung bei Wapps

Wenn ein Haushalt die optionale [Familienverbindung](BACKENDS.md) über ein eigenes Firebase-Projekt nutzt, synchronisieren **alle aktiven Built-in-Familien-Wapps automatisch** denselben Datenstand – ohne manuelle Bereichs-Schalter:

- **Aktiv pro Gerät, gemeinsam im Datenstand:** Jedes Gerät entscheidet lokal, welche Wapps eingeblendet sind. Nur auf dem Gerät aktive Wapps öffnen Firestore-Verbindungen; wird eine Wapp später auf einem weiteren Gerät aktiviert, übernimmt sie sofort den aktuellen Familienstand.
- **Bewusst lokal bleiben:** Zyklus (`cycle`), Fotorahmen & Foto-Avatare (`frame`), App-Launcher (`apps`), gerätespezifische UI-Einstellungen (Dashboard-Layout, Design, Pinnwand-Positionen), Links und Zugänge externer Kalender und API-Schlüssel. Ihre Termine teilt man je Kalender ausdrücklich ([Spec](../specs/shared-calendars.md)).
- **Neue Built-in-Wapp anbinden:** Domain in `backends/firebase/firestore.rules` (inkl. neuem Regel-Hash in `template.v1.json` / `template.mjs`), `backends/firebase/domain-sync.mjs`, `src/lib/familyDomains.ts`, `src/lib/familyDomainBridge.ts` sowie in `public/privacy.html` und den Tests (`src/lib/familyDomains.test.ts`, `scripts/family-domain-live.test.mjs`) ergänzen.
- **Externe `.wapp`-Pakete:** Speichern gekapselt und lokal über `HomeWally.storage` (`fc.miniapp.<id>`). Verwende stabile Eintrags-IDs, kompaktes JSON ohne Geheimnisse/Binärdaten und Mitglieds-IDs aus `HomeWally.family.list()`, damit Pakete abwärtskompatibel und sync-bereit bleiben.
