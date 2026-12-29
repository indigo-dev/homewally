# HomeWally · Freigabe- & Plattform-Checkliste (Meilenstein 4)

Diese Checkliste definiert das verbindliche Abnahme-, Verteilungs- und Rückfallverfahren für reguläre Freigaben (**Web / PWA** und **Android**). **iOS / iPadOS und Windows sind auf unbestimmte Zeit pausiert (on hold).** **Eine Testfreigabe löst niemals automatisch einen öffentlichen Rollout aus.**

---

## 1. Automatisches Release-Gate (Pflicht vor jedem Tag / Release)

```powershell
# 1. Datenschutzerklärung synchronisieren (public/privacy.html -> hosting/privacy/index.html)
node scripts/prepare-privacy.mjs

# 2. Vollständige Code- & Testprüfung (Typecheck, Lint, Format, alle Vitest-Suiten inkl. release-gate & play-sync)
npm.cmd run check

# 3. Aktive Ziel-Builds prüfen (Web / PWA & Android)
npm.cmd run build
npm.cmd run build:native

# 4. Abhängigkeiten prüfen
npm.cmd audit --omit=dev
```

---

## 2. Datenschutzseite & Store-Angaben

- [ ] Vor einer Freigabe außerhalb des internen Tests: Lizenzen und Bedingungen aller Bausteine und Online-Dienste geklärt, Angaben in der Play Console vollständig.
- [ ] Aussagen zum Abgleich im Store-Text stimmen mit `SYNC_DOMAINS` überein. Gesundheit, Medikamente, Training und Finanzen werden bei aktiver Familienverbindung geteilt.
- [ ] [`public/privacy.html`](../public/privacy.html) und `hosting/privacy/index.html` sind byte-identisch (`node scripts/prepare-privacy.mjs`) und enthalten in **DE & EN**: lokale Speicherung, optionale externe Dienste, optionale Familienverbindung (eigenes Firebase-Projekt, keine E2EE, `EXCLUDED_LOCAL_DOMAINS` lokal), Mikrofon/Standort/Kamera (`CAMERA` optional, nur im RAM).
- [ ] [`play/listings/de-DE/full-description.txt`](../play/listings/de-DE/full-description.txt) und [`play/listings/en-US/full-description.txt`](../play/listings/en-US/full-description.txt) stimmen mit App-Funktionsumfang und Datenschutzerklärung überein (≤ 4.000 Zeichen).
- [ ] [`android/app/src/main/AndroidManifest.xml`](../android/app/src/main/AndroidManifest.xml) markiert Kamera, Mikrofon und GPS mit `android:required="false"`, damit Wand-Tablets ohne Kamera im Play Store kompatibel bleiben.
- [ ] Bei Änderungen an `play/` den manuellen Workflow **Play Store Listing Sync** (`.github/workflows/play-store.yml`) ausführen; bei Änderungen an `public/privacy.html` das separate Datenschutz-Hosting aktualisieren.

---

## 3. Regression auf PWA & Android (reguläre Pakete)

### Ohne Familienverbindung (lokaler Standard & öffentliche Demo)
- [ ] **Null-Netzwerk-Start:** Reguläre PWA (`https://`) und reguläre Android-App starten ohne Firebase-SDK-Aufruf.
- [ ] **Öffentliche Demo:** `/demo/` bleibt flüchtig, lädt Beispielfamilie und blendet Familienverbindung vollständig aus.
- [ ] **Kernmodule:** Kalender (ICS-Import, lokale Termine inkl. Serien/Ausnahmen/Zeitzonen, Geburtstage), Wapps (Store, Wetter, Abfahrten, Essensplan, Schule, Ausgaben), vollständiger JSON-Export/-Import und Werksreset.

### Physisches Android-Gerät

Betroffene Abläufe am installierten Paket mit Testdaten prüfen. Gerät, Android-Version, Build und Ergebnis festhalten. Browser- und Emulatorbefunde getrennt ausweisen; fehlende Geräteprüfung als offen markieren.

- [ ] **Wand-Tablet:** Aus Armeslänge lesen und bedienen, einschließlich Gestenrändern und Drehung. Dashboard-Seite wechseln, Medikamentenfach öffnen und ohne Buchung zur selben Seite zurückkehren.
- [ ] **Navigation:** System-Zurück schließt jeweils nur die oberste Ebene. Mit Bildschirmtastatur letzte Eingabe bearbeiten, bestätigen und abbrechen. Bei Launcher-Änderungen Home, App-Start und Rückkehr prüfen.
- [ ] **Standby:** Spielrunde über Bildschirmschoner und automatische Rückkehrfrist hinaus liegen lassen. Aufwecken erhält die Pause. Gleichzeitige Erinnerungen bleiben diskret und nach dem Aufwecken erreichbar. Energiesparen und physisches Aufwecken separat prüfen.
- [ ] **Sprache:** Mikrofon verweigern und erlauben, Textmodus, Aktivierungswort, Ruhezeit und Wechsel zum Gespräch prüfen. System-Zurück beendet das Gespräch ohne Modulwechsel; danach Mikrofonfreigabe und Rückkehr zum erlaubten Bereitschaftszustand kontrollieren.

### Mit eigenem Firebase-Spark-Projekt (Selbstbedienungs-Abnahme)
- [ ] Eine **zweite Person** richtet ein leeres Spark-Projekt allein nach [`docs/BACKENDS.md`](BACKENDS.md) mit `npm run backend:setup -- --cloud-plan` → `--cloud-apply --config-out homewally-web-config.json` ein.
- [ ] Erstes Admin-Gerät mit `--cloud-admin` freigeben; zweites Gerät per QR (Kamera & PNG) koppeln, Prüfwert vergleichen, Rolle **Nur lesen** → **Bearbeiten** wechseln, Zugriff entziehen.
- [ ] **Admin-Wiederherstellung:** Verlorenes Admin-Gerät mit `--cloud-recover` ersetzen (altes Gerät gesperrt, Daten erhalten).
- [ ] **Regel-Upgrade & Epochen-Verdichtung:** `--cloud-upgrade` (z. B. Vorgängerversionen → `v1.9`) und `--cloud-compact` (Löschmarkierungen bereinigen, Wiederverbindung in der App mit **Mit neuer Epoche verbinden**).
- [ ] **Weitere Familienbereiche:** Automatischen Abgleich aktiver Familien-Wapps über die 23 `SYNC_DOMAINS` (inkl. `members`, `pinboard`, `myday`, `localEvents`, `meals`, `birthdays`, `school` usw.) testen; bestätigen, dass `EXCLUDED_LOCAL_DOMAINS` (`cycle`, `photos`, `calendars`, `voice`, `launcher`, `reminderSnoozes`) strikt lokal bleiben.

---

## 4. Interne Verteilung & Rückfalltest (Rollback)

- [ ] **Kein automatischer Rollout:** `.github/workflows/android.yml` lädt ausschließlich in `tracks: internal` mit `status: ${{ vars.PLAY_RELEASE_STATUS || 'draft' }}` hoch. Die Freigabe für Produktion erfolgt immer manuell in der Google Play Console.
- [ ] **Versionskonsistenz:** Vor einem Release-Tag `v<x.y.z>` prüfen, dass `package.json` und `package-lock.json` exakt `<x.y.z>` tragen (siehe [`specs/engineering.md §9`](../specs/engineering.md#9-tests-dokumentation--releases)).
- [ ] **Rückfalltest (PWA & Android):**
  1. **Offline-Fallback:** Verbindung trennen → lokale Bedienung (Einkauf, Kalender, To-dos) bleibt voll funktionsfähig; ausstehende Änderungen werden im IndexedDB-Journal gehalten.
  2. **Rückkehr zum lokalen Modus:** **Verbindung trennen** wählen → App kehrt sauber zur unveränderten privaten Liste zurück; keine entfernten Daten werden gelöscht; keine Fehler im Offline-Betrieb.
  3. **Service-Worker-Wechsel (PWA):** Beim Wechsel auf eine neue/ältere Version ersetzt der neue `__BUILD_ID__`-Cache alte Caches automatisch ohne hängenbleibende Assets.
  4. **Kontrollierter Backend-Rückbau:** `--cloud-teardown --dry-run` → `--cloud-teardown` sperrt zuerst Regeln, entfernt HomeWally-Daten/Unterkollektionen & anonyme Konten und lässt das Google-Projekt unberührt.

---

## 5. iOS / iPadOS & Windows · Pausiert (On Hold)

> **Status: Auf unbestimmte Zeit verschoben (on hold).** Aktive Freigaben betreffen ausschließlich **Web / PWA** und **Android**. Die folgenden Punkte sind nur relevant, falls iOS oder Windows zu einem späteren Zeitpunkt wieder aufgenommen werden.

### iOS / iPadOS (Capacitor)
- [ ] `npx cap add ios` / `npx cap sync ios` auf macOS mit Xcode ausführen (`capacitor.config.ts` enthält `ios.contentInset: 'automatic'` und `limitsNavigationsToAppBoundDomains: true`).
- [ ] Auf einem physischen **iPad** prüfen: `CapacitorHttp` für direkte ICS-Kalenderabrufe, Dateidialoge (JSON-Backup Export/Import), Kamera (QR-Scan) & Mikrofon (`NSCameraUsageDescription`, `NSMicrophoneUsageDescription`), Offline-Verhalten, sowie denselben Familiensync-Vertrag (`capacitor://localhost` / `https://localhost`).
- [ ] Bestätigen, dass Android-exklusive UI (App-Launcher, Akku-Widget, Wake-Word) auf iOS nicht erscheint.

### Windows (WebView2 · x64 & ARM64)
- [ ] `npm run build:windows` + `dotnet publish` für `win-x64` und `win-arm64` aus [`windows/HomeWally.Windows`](../windows/README.md) erstellen und als MSIX paketieren.
- [ ] Auf echten **x64- und ARM64-Geräten** prüfen: `https://homewally.local/` virtueller Host, native HTTPS-Kalenderabrufe über `window.HomeWallyWindows.httpRequest`, native `SaveFileDialog`-Dateispeicherung über `saveTextFile`, Offline-Verhalten sowie denselben Familiensync-Vertrag.
- [ ] Bestätigen, dass ein normaler Browser unter Windows weiterhin `platform === 'web'` bleibt.
