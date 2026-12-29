# HomeWally · Plattformarchitektur

Stand 29.12.2026 · [Produktausrichtung und Betriebsmodi](product.md) · [Roadmap](roadmap.md) · [Backend](backend.md) · [Familienabgleich](family-sync.md) · [Integrationen](integrations.md)

| Plattform | Stand | Besonderheiten |
|---|---|---|
| Web / PWA | Vite, installierbar, Service Worker und GitHub Pages, separate flüchtige Demo | Kalender und Splid über den eingerichteten Cloudflare Worker. Wapp-Netzwerk nur mit entsprechender Berechtigung. |
| Android | Capacitor, Paket io.github.indigodev.homewally | Native HTTP- und Datei-Adapter, Launcher, Systemleisten, Akku, Sprachausgabe, Aktivierungswort und Energiesparen. |
| iOS / iPadOS | **On Hold (auf unbestimmte Zeit verschoben)** – Vorarbeiten (`capacitor.config.ts`, Host-Erkennung) bleiben passiv im Repository | Keine aktive Entwicklung oder Store-Freigabe geplant. Falls später reaktiviert: physische iPad-Abnahme (Dateidialoge, Kamera/Mikrofon, Offlineverhalten) erforderlich. |
| Windows | **On Hold (auf unbestimmte Zeit verschoben)** – Vorarbeiten (`windowsBridge.ts`, `windows/HomeWally.Windows/`) bleiben passiv im Repository | Keine aktive Paketierung oder Freigabe geplant. Ein normaler Browser unter Windows nutzt weiterhin regulär **Web / PWA**. |

**Android ist die führende Plattform**, die Web-App der offene Zugang für alle übrigen Geräte. Beide laufen auf dem Wand-Tablet und auf dem Handy. Wo die Daten liegen, ist davon unabhängig: nur auf dem Gerät, im eigenen Firebase-Projekt oder später auf einem [eigenen Server über Docker](product.md#eigener-server--rahmen-für-die-planung) (in Planung).

## Gemeinsamer Kern

src/native/platform.ts ermittelt den Host und bietet Fähigkeiten pro Funktion. Neue Integrationen erst nach Implementierung im Host aktivieren. src/native/http.ts kapselt Capacitor-Anfragen und src/native/files.ts die Dateiauswahl und den Export. Lokale App-Pakete benötigen keine Service-Worker-Registrierung. Die PWA behält ihre eigene Cache-Versionierung. Die Android-Signatur und App-ID bleiben unverändert.

## Rücknavigation und Unterbrechungen

- **Ein Zurück, eine Ebene.** Android-System-Zurück und Escape zuerst von der obersten aktiven Ebene behandeln lassen. Dieselbe Abbruchlogik wie beim sichtbaren Schließen verwenden, einschließlich Entwurfsschutz und Fokusrückgabe. Kein gleichzeitiger Modulwechsel im Hintergrund. Beispiel: Das erste Zurück beendet das Sprachgespräch, der Kalender bleibt offen.
- **Unterbrechung ist kein Abschluss.** Für laufende Vorgänge festlegen, was bei Inaktivität, Bildschirmschoner, Energiesparen, Hintergrundwechsel und Wiederöffnung pausiert, weiterläuft oder endet. Automatische Dashboard-Rückkehr darf Schutzmechanismen nicht umgehen. Eine Spielrunde bleibt pausiert, ein Countdown folgt seiner Endzeit, eine beendete Sprachsitzung startet nicht von selbst neu.
- **Wiederaufnahme.** Vor der Anzeige Zeit, Person und aktuelle Freigaben erneut prüfen. Überfällige Aktionen nicht doppelt buchen oder melden. Lokale Sitzung, gespeichertes Ergebnis und synchronisierbare Daten getrennt halten.
- **Nachweis.** Eine simulierte Brücke prüft die Reaktion der Oberfläche, nicht die Android-Ereignisfolge, Berechtigungen oder Hardware. Gerätespezifische Prüfungen gemäß [Freigabe-Checkliste](../docs/RELEASE_CHECKLIST.md#physisches-android-gerät) separat dokumentieren.

## Familienabgleich

src/lib/familyChanges.ts meldet nach erfolgreichem Speichern Änderungen an `fc.pinboard`, `fc.pinboard.facts`, `fc.shopping`, `fc.localEvents`, `fc.meals`, `fc.birthdays` und `fc.schoolExtras`. Die Quelle local oder restore unterscheidet Bearbeitung und Wiederherstellung. Ein erfolgreicher Sammelimport erzeugt eine gemeinsame Meldung. Fehlerhafte Schreibvorgänge erzeugen keine Meldung. Keine Datensätze, Kennungen, Hintergrundübertragungen oder dauerhaften Warteschlangen. Ein späterer Abgleich benötigt eine eigene Freigabe und darf einen lokalen Reset oder Import nicht als verteilte Löschung behandeln.

Die [gemeinsamen Einkaufsaktionen](family-sync.md#gemeinsame-einkaufsaktionen) verwenden im regulären HTTPS-Web-Build und im nativen Android-Build dieselbe optionale Familienverbindung. Beim ersten Verbinden oder beim Wiederöffnen einer lokalen Bindung lädt die App den Adapter nach. Die öffentliche Demo bleibt ausgeschlossen. Die separaten privaten Testpakete erlauben Plattformtests ohne Veröffentlichung.

[Meilenstein 1](family-sync.md#meilenstein-1--einkauf-im-alltag) prüft den Datenaustausch zwischen installierter PWA und Android-WebView, einschließlich einer unterbrochenen Verbindung. [Meilenstein 2](backend.md#meilenstein-2--eigenes-backend-assistent-upgrade-epochen-und-rückbau) ergänzt den geprüften Cloud-Einrichtungsassistenten, versionierte Epochenregeln, Löschmarkierungs-Verdichtung, Rückbau, aktualisierte Datenschutzerklärungen (`public/privacy.html` & Hosting-Kopie) sowie die Selbstbedienungs-Anleitung und Skills. [Meilenstein 3](family-sync.md#meilenstein-3--weitere-familienbereiche) erweitert das Protokoll und die Regeln (aktuell **`v1.9`**) um stabile Personenzuordnung (getrennt vom Geräterecht), eigene Termine mit Serien/Ausnahmen/Zeitzonen sowie den automatischen Abgleich aller 23 aktiven `SYNC_DOMAINS` (inkl. `members`, `pinboard`, `myday`, `localEvents`, `meals`, `birthdays`, `school` usw.), während `EXCLUDED_LOCAL_DOMAINS` (`cycle`, `photos`, `calendars`, `voice`, `launcher`, `reminderSnoozes`) strikt lokal bleiben. Meilenstein 4 sichert das Release-Gate ([`scripts/release-gate.test.mjs`](../scripts/release-gate.test.mjs)), die aktualisierten Store-Angaben, den Rückfalltest sowie die Sync-Vertragstests für die aktiven Plattformen **Web / PWA** und **Android** ab ([Freigabe-Checkliste](../docs/RELEASE_CHECKLIST.md)). Edge und Emulator decken Neustart, Rollen, Widerruf, Sicherung und Trennung ab. Der Android-Test verwendet eine eigene Paket-ID. **iOS / iPadOS und Windows sind auf unbestimmte Zeit pausiert (on hold)** und nicht Teil laufender Releases.
