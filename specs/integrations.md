# HomeWally · Optionale Integrationen

Stand 21.12.2026 · [Plattformen](multiplatform.md) · [Roadmap](roadmap.md) · [Engineering](engineering.md) · [Familienabgleich](family-sync.md)

Diese Spezifikation beschreibt den abgestimmten Ausbauplan für **optionale Drittanbieter- und OS-Integrationen** in HomeWally. Jeder Bereich bleibt vollständig **standalone, lokal und offline-fähig**; Integrationen ergänzen bestehende Module ausschließlich als optionale Adapter, um doppelte Dateneingabe („Doppelpflege“) im Familienalltag zu vermeiden.

---

## 1. Grundsätze & Plattform-Priorität

1. **Android-First (Full-Feature-Version):** Die Android-App (Capacitor) ist die führende Full-Feature-Plattform. Wenn eine Integration unter Android sauber realisierbar ist (z. B. direktes HTTP ohne CORS über [`src/native/http.ts`](../src/native/http.ts), lokales Heimnetz/LAN, `CalendarContract`, `ContactsContract`, `Health Connect`, `MediaStore`/SAF, native lokale Benachrichtigungen oder Android Share-Intents), wird sie umgesetzt – auch wenn die PWA technisch nicht gleichziehen kann.
2. **PWA als im Zweifel abgespeckte Version:** Wo Browser-Grenzen (CORS, fehlende OS-APIs) greifen, bleibt die PWA bewusst schlanker oder setzt Eigeninitiative voraus (z. B. eigener Cloudflare Worker aus [`worker/worker.js`](../worker/worker.js) oder lokaler Datei-Import).
3. **Transparenz in der Dokumentation:** Die [`README.md`](../README.md) führt eine klare **Feature-Übersicht (Android vs. PWA)** inklusive Hinweis auf etwaige Zusatz-Einrichtungen (z. B. Cloudflare Worker).
4. **Progressive Disclosure & Freiwilligkeit:** Keine Integration ist Pflicht beim Onboarding. Jede Anbindung liegt hinter einem optionalen Einstellungsbereich bzw. Master-Toggle.
5. **Keine zentralen OAuth-Dauerbaustellen:** HomeWally betreibt keinen zentralen SaaS-Server für Nutzertoken und geht bewusst keine kostenpflichtigen OAuth-Verifizierungen (wie Googles jährliches CASA-Audit) ein.

---

## 2. Architektur-Leitplanken

Analog zu [`src/modules/calendarProviders.ts`](../src/modules/calendarProviders.ts) und [`src/modules/shoppingProviders.ts`](../src/modules/shoppingProviders.ts) gelten vor der Umsetzung folgende verbindliche Muster:

- **Eindeutige Source of Truth (kein Doppel-Sync-Konflikt):**
  - *Muster A – Read-Only / Einmal- oder laufender Import:* Externe Quellen speisen lokale Stores bzw. den bestehenden Familienabgleich (`SYNC_DOMAINS` in [`src/lib/familyDomains.ts`](../src/lib/familyDomains.ts)), z. B. Android Health Connect auf dem Smartphone → Family-Sync → Wand-Tablet.
  - *Muster B – Exklusiver Zwei-Wege-Sync:* Externe Zwei-Wege-Kalender (`CalendarContract`, CalDAV) bleiben sauber getrennt von HomeWallys lokalen/synchronisierten Familienterminen (`localEvents`), um Konfliktdreiecke auszuschließen.
- **Externe Datensatz-Identität:** Importfähige Datensätze (z. B. `WorkoutLog`, `WeightEntry`, `Recipe`, `Birthday`, `WasteBin`) führen bei Bedarf optionale Metadaten `{ source?: string; externalId?: string; syncedAt?: number }`, damit erneute Imports sauber deduplizieren und niemals manuelle Familiendaten überschreiben.
- **Strikte Geheimnis-Trennung:** Zugangsdaten, App-Passwörter, Zugangs-Tokens und private Server-URLs bleiben stets **strikt lokal** auf dem Gerät – niemals im JSON-Backup ([`src/lib/backup.ts`](../src/lib/backup.ts)) und niemals im Firebase-Familienabgleich.
- **Graceful Degradation:** Ist ein Anbieter offline, nicht erreichbar oder ein Token ungültig, bleibt jede Wapp 100 % nutzbar und zeigt lediglich einen unaufdringlichen Statushinweis.
- **Plattform-Fähigkeiten sauber kapseln:** Neue native Fähigkeiten werden explizit über `capabilities` in [`src/native/platform.ts`](../src/native/platform.ts) freigeschaltet und im Web sauber ausgeblendet bzw. auf den PWA-Fallback geführt ([Engineering §3](engineering.md#3-dual-plattform-pwa-browser--android-app-capacitor)).

---

## 3. Abgestimmter Umsetzungsplan

### Vorab · Transparenz & Dokumentation
- [x] **0.1 · `README.md` Feature-Übersicht (Android vs. PWA):** Transparente Vergleichsmatrix aller Kernfunktionen und Integrationen (Android Full-Feature out-of-the-box vs. PWA ggf. abgespeckt / mit eigenem Cloudflare Worker).

### Welle 1 · Zero-Maintenance Quick Wins
Keine OAuth-Flows, keine proprietären API-Keys, minimaler Wartungsaufwand:

- [x] **1.1 · Rezept-URL-Import (`meals`):** `Schema.org`/JSON-LD-Parser für Rezept-Websites (Titel, Zutaten, Portionen, Schritte). Unter Android direkt via `nativeRequest` + optional Android Share-Intent (`ACTION_SEND`, „Teilen → HomeWally“); in der PWA via Copy-Paste / optional eigenem Worker.
- [x] **1.2 · Müllkalender Live-ICS-Abo (`waste`):** Kommunale ICS-Abo-URL zusätzlich zum bestehenden `.ics`-Datei-Upload über die vorhandene ICS-Fetch-/Worker-Pipeline ([`src/lib/events.ts`](../src/lib/events.ts)) und `importWasteFromIcs` ([`src/lib/waste.ts`](../src/lib/waste.ts)).
- [x] **1.3 · Geburtstage-Import (`birthdays`):**
  - **1.3a:** Lokaler vCard-Datei-Import (`.vcf`) in Android & PWA.
  - **1.3b:** Direkter Import/Abgleich aus dem Android-Adressbuch via `ContactsContract` (Android-exklusiv, opt-in Laufzeitberechtigung).
- [x] **1.4 · Schul- & Uni-ICS-Import (`study` / `timetable`):** Abgabefristen & Prüfungen aus Moodle/Canvas/ILIAS (`study`) sowie Schul-Stundenpläne (`timetable`) per ICS-Feed oder Datei-Import.
- [x] **1.5 · BBK / NINA-Warnungen (`prepping` / `dashboard`):** Offizielle kostenlose Bundes-Warn-API (`warnung.bund.de` – NINA, Katwarn, Biwapp, MOWAS) im Notvorrat-Modul und optional als dezenter Dashboard-Hinweis (DACH/DE-Ortsbezug wie DWD/Bright Sky).
- [x] **1.6 · Bundeseinheitlicher Medikationsplan scannen (`meds`):** Lokaler DataMatrix-Scan nach offener KBV-XML-Spezifikation (BMP) zum direkten Anlegen von Medikamenten, Dosierungen und Einnahmezeiten – 100 % offline ohne Cloud. Unterschiedliche Mengen je Tageszeit werden mit den Originalangaben zur manuellen Prüfung angezeigt und nicht automatisch übernommen.
- [x] **1.7 · OpenFoodFacts Barcode-Scan (`shopping` / `prepping`):** EAN-Barcode-Scan gegen die offene OpenFoodFacts-API (`world.openfoodfacts.org`) für schnelles Erfassen von Einkaufs-, Vorrats- und Notvorratsartikeln.

### Welle 2 · Die großen Ökosystem-Brücken
Hoher Alltagsnutzen durch offene Standards und native Android-OS-Schnittstellen:

- [x] **2.1 · Zwei-Wege-Kalender, Aufgaben & Kontakte (`calendar`, `todos`, `birthdays`):**
  - **2.1a · Android `CalendarContract` (Two-Way):** Direktes Lesen und Schreiben in alle am Android-Gerät synchronisierten Systemkalender (Google Calendar, Outlook, DAVx⁵/Nextcloud) – ohne OAuth, ohne Client-Secrets und ohne Google-CASA-Audit.
  - **2.1b · Direkter CalDAV- & CardDAV-Client:** Unterstützung offener Server (Nextcloud, Apple iCloud per App-Passwort, Posteo, Mailbox.org, Radicale) für Kalender, `VTODO`-Aufgaben und Kontakte (Android direkt inkl. lokalem LAN; PWA nur mit CORS/eigenem Worker).
- [x] **2.3 · Automatische Foto-Alben für den Bilderrahmen (`frame`):**
  - **2.3a · Lokaler Android-Geräteordner (`MediaStore` / SAF):** Automatischer Abgleich eines gewählten Ordners auf dem Gerät (100 % offline, kompatibel mit Syncthing, Nextcloud-App, FolderSync).
  - **2.3c · Nextcloud / WebDAV-Ordner:** Direktes Laden von Familienalben aus einem Nextcloud-/NAS-Ordner.
- [x] **2.4 · Android Health Connect (`training`):** Zentrales Auslesen von Workouts (`ExerciseSessionRecord`) aus Android Health Connect (deckt Garmin, Samsung Health, Google Fit, Fitbit, Polar und Strava über eine API ab). Ein Import erfüllt das passende Vorhaben des Tages und ergänzt einen von Hand abgehakten Eintrag, statt doppelt zu zählen. Nach dem ersten Abgleich holt sich die Wapp Neues beim Öffnen selbst. Gewicht und Körperfett werden bewusst nicht gelesen ([Trainings-Persona](personas/training.md)). Auf dem Android-Smartphone eingelesen → über den bestehenden Family-Sync (`training` in `SYNC_DOMAINS`) automatisch am Wand-Tablet sichtbar. *Vor Play-Store-Rollout ist die verpflichtende Health-Connect-Deklaration in der Play Console einzureichen.*
- [x] **2.6 · Native Android-Benachrichtigungen (`reminders`, `waste`, `meds`, `birthdays`):** OS-lokale Android-Systembenachrichtigungen (`AlarmManager` / Hintergrund-Planung) direkt aus HomeWally – komplett ohne externe Push-Dienste. Der dauerhafte Medikamenten-Teilnehmerkreis begrenzt die Planung. Änderungen am Kreis lösen eine Neuplanung aus.

---

## 4. Plattform-Matrix der geplanten Integrationen

| Paket | Integration | Modul(e) | Android (Full-Feature) | PWA |
|---|---|---|---|---|
| **0.1** | Feature-Übersicht in `README.md` | Doku | Dokumentiert | Dokumentiert |
| **1.1** | Rezept-URL-Import (`Schema.org`/JSON-LD) | `meals` | Direkt + „Teilen → HomeWally“ | Copy-Paste / eigener Worker |
| **1.2** | Müllkalender Live-ICS-Abo | `waste` | Direkt | Eigener Worker (+ Datei-Upload) |
| **1.3** | Geburtstage-Import | `birthdays` | `.vcf` + Android `ContactsContract` | `.vcf`-Datei lokal |
| **1.4** | Schul- & Uni-ICS-Feed | `study`, `timetable` | Direkt | Eigener Worker / Datei |
| **1.5** | BBK / NINA-Warnungen | `prepping`, `dashboard` | Direkt | Direkt |
| **1.6** | BMP-Medikationsplan (DataMatrix) | `meds` | Kamera-Scan 100 % offline | Optional / eingeschränkt |
| **1.7** | OpenFoodFacts Barcode-Scan | `shopping`, `prepping` | Kamera-Scan + API | Browser-Kamera + API |
| **2.1a** | `CalendarContract` (Two-Way) | `calendar` | Nativ (Google/Outlook/DAVx⁵) | — *(Android-only)* |
| **2.1b** | CalDAV & CardDAV | `calendar`, `pinboard`, `birthdays` | Direkt (inkl. LAN) | Nur mit CORS / eigenem Worker |
| **2.3a** | Bilderrahmen Android-Ordner | `frame` | Nativ (`MediaStore` / SAF) | — *(Android-only)* |
| **2.3c** | Bilderrahmen Nextcloud / WebDAV | `frame` | Direkt (inkl. LAN) | Nur mit CORS / eigenem Worker |
| **2.4** | Android Health Connect | `training` | Nativ (+ Family-Sync aufs Tablet) | — *(zeigt Sync-Daten an)* |
| **2.6** | Native Android-Benachrichtigungen | `reminders`, `waste`, `meds`, `birthdays` | Nativ (OS-lokal, offline) | — *(Android-only)* |

---

## 5. Ausgelagerte Projekte & bewusste Abgrenzungen

### Ausgelagert als eigenes Projekt
- **Home Assistant „Meta-Integration“ (inkl. eigener Wapp):** Smart-Home-Kacheln, lokale Innen-/Außensensoren, Geräte-Restzeiten (Waschmaschine/Spülmaschine/Saugroboter), Einkaufslisten-Brücke und Sprachbefehle werden bewusst als eigenständiges Folgeprojekt konzipiert, um den Kern-Integrationsplan schlank zu halten.

### Bewusst nicht im Scope (abgewählt)
- **Immich (`frame`):** Durch Android-Ordner (`2.3a`) + Nextcloud/WebDAV (`2.3c`) bereits gut abgedeckt.
- **Mealie / Tandoor (`meals`) & Grocy (`shopping`):** Rezept-URL-Import (`1.1`), OpenFoodFacts (`1.7`) und HomeWallys eigener Family-Sync decken den Hauptbedarf einfacher ab.
- **WebUntis (`timetable`):** Entfernt. Untis gibt die Schnittstelle nur auf Anfrage frei. Stundenpläne kommen per `.ics`-Datei in die App.
- **RainViewer (`weather`):** Durch DWD-Radar über Bright Sky ersetzt (freie Lizenz, mit Vorhersage).
- **Externe Push-Dienste (`ntfy.sh` / Pushover):** Ersetzt durch native Android-Benachrichtigungen (`2.6`).
- **Todoist (`pinboard`) & Microsoft 365 / Graph direkt (`calendar`/`pinboard`):** Kalender-Schreiben auf Android ist bereits durch `2.1a CalendarContract` abgedeckt; kein zusätzlicher OAuth-Pflegeaufwand.
- **Training-Cloud-APIs (`Strava`, `Intervals.icu`, `wger`, Datei-Importe):** Fokus liegt gezielt auf `2.4 Android Health Connect`.

### Verbindliche No-Go-Liste
- **Google Calendar / Tasks / Photos Write-OAuth:** Unverhältnismäßiger Aufwand durch Googles jährliches CASA-Sicherheitsaudit bzw. die Abschaltung der Google-Photos-Library-Read-API.
- **Bank-Live-Anbindungen (PSD2 / FinTS / OpenBanking):** Lizenz-/Regulierungspflichten, laufende Aggregator-Kosten und Haftungsrisiken passen nicht zum nichtkommerziellen Projekt.
- **Proprietäre, geschlossene oder regulierte Endnutzer-Schnittstellen:** Direkte Garmin-Health-API (Enterprise-only), Apple Health (iOS on hold, kein Web-API), Yazio, Bring!, Doctolib, ePA/Gematik sowie schreibende inoffizielle Reverse-Engineering-APIs (z. B. Splid-Write).
- **Spiele (`games`) & Zyklus (`cycle`):** Bleiben bewusst vollständig lokal, werbefrei und ohne Drittanbieter-Anbindung.

---

## 6. Bestehende Integrationen (Ist-Stand)

Zur vollständigen Übersicht der bereits im Repository vorhandenen externen Schnittstellen:

- **Kalender (`calendar`):** ICS-Abos (Read-Only über Android `nativeRequest` oder Cloudflare Worker [`worker/worker.js`](../worker/worker.js)), je Kalender auf Wunsch [mit der Familie geteilt](shared-calendars.md), gesetzliche Feiertage & Schulferien über OpenHolidays API ([`src/lib/holidays.ts`](../src/lib/holidays.ts)).
- **Wetter (`weather`):** Open-Meteo (Wetter, Luftqualität, Pollen), DWD-Warnungen und Regenradar über Bright Sky (Deutschland und Grenzregionen, [`src/lib/rainRadar.ts`](../src/lib/rainRadar.ts)), optionale Standort-Namensauflösung über BigDataCloud ([`src/lib/weather.ts`](../src/lib/weather.ts)).
- **Abfahrten & Verkehr (`departures`):** Transitous (ÖPNV, [`src/lib/transitous.ts`](../src/lib/transitous.ts)), Valhalla auf dem FOSSGIS-Server (Auto/Rad ohne Schlüssel, höchstens etwa eine Anfrage pro Sekunde, Kennung `X-Client-Id`) sowie optional TomTom / Google Routes + Google-Maps-Deep-Link ([`src/lib/roadRouting.ts`](../src/lib/roadRouting.ts)). Bei fehlgeschlagener Ortung erst nach ausdrücklicher Wahl beim Wetterort suchen. Den Standardstart nur auf Wunsch zusätzlich zur Route speichern; er bleibt in Backup und aktiviertem Abfahrten-Sync bis zur separaten Löschung unter Einstellungen → Abfahrten. API-Schlüssel bleiben lokal.
- **Finanzen (`finance`):** Optionaler lesender Splid-Gruppenabgleich ([`src/lib/splid.ts`](../src/lib/splid.ts)).
- **Müll (`waste`):** Lokaler `.ics`-Datei-Import sowie Live-ICS-Abos ([`src/lib/waste.ts`](../src/lib/waste.ts)). Solange HomeWally läuft, lädt das Abo höchstens alle 12 Stunden nach, auch ohne geöffnete Müllansicht ([`src/lib/wasteIcsRefresh.ts`](../src/lib/wasteIcsRefresh.ts)). Streicht oder verschiebt die Gemeinde einen künftigen Termin, entfernt der Abgleich den alten. Das gilt nur für Termine, die das Abo zuvor selbst geliefert hat und die in seinen Zeitraum fallen oder höchstens zwei Tage neben einem neuen Termin liegen. Der Link bleibt auf dem Gerät, die übernommenen Abholtermine laufen über den Familienabgleich.
- **Bilderrahmen (`frame`):** Optionale feste Auswahl freier Unsplash-Motive via Picsum ([`src/lib/motifs.ts`](../src/lib/motifs.ts)).
- **Sprachsteuerung (`voice`):** Optionaler eigener API-Key für Google Gemini oder OpenAI Realtime ([`src/voice/`](../src/voice/)).
- **Familien-Synchronisierung:** Optionales eigenes Firebase-Spark-Projekt ([`specs/backend.md`](backend.md), [`specs/family-sync.md`](family-sync.md)).
