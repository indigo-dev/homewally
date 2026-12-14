# Plattformen, Distribution und Betrieb

Stand 14.12.2026 · [Roadmap](roadmap.md)

## Ziel und aktueller Stand

| Host | Stand | Integration |
|---|---|---|
| Android | ausgeliefert | Capacitor 8, Java, native HTTP-Anfragen, Launcher, Systemleisten, Akku, Sprachplugin, Wakeword und Energieverwaltung. Paket-ID io.github.indigodev.homewally beibehalten. |
| iOS / iPadOS | Architektur vorbereitet | Capacitor erkennt ios. HTTP über Capacitor, übrige Browser-Fallbacks auf Geräten prüfen. Swift-Adapter für Dateien, Audio, Benachrichtigungen und Display fehlen. |
| Windows | Web-Assets vorbereitet | Vite-Modus windows. Vorgesehen sind .NET, WebView2 mit stabilem lokalen Ursprung, MSIX, x64 und ARM64. Noch kein Installer und keine privilegierte Bridge. |
| Browser | nur Entwicklung und Tests | Kein Pages-Deployment, kein Service Worker und kein öffentliches Produkt. Browser auf Windows bleibt web. |

In src/native/platform.ts die tatsächlichen Fähigkeiten festlegen. Erst Adapter implementieren, dann UI und Sprachbefehle freigeben. Systemberechtigungen separat prüfen. Cloudflare-Worker und Proxyfelder sind Bestandscode für frühere Browserinstallationen. Keine Neuinstallation oder Bereitstellung. Windows benötigt einen nativen HTTP-Adapter vor Freigabe.

## Plattformabnahme

- Android bleibt Leitgerät. Launcher-Recovery, Home/Zurück, Mikrofon, Ruhezeiten, Schlaffunktion, Backup und Android-only-Widgets auf physischem Gerät prüfen.
- iPad im Vordergrund mit geführtem Zugriff testen. Homescreen-Ersatz, App-Auflistung, dauerhaftes Hintergrundmikrofon und Autostart nicht zusagen. Lokale Erinnerungen über das Betriebssystem planen, bei Änderung oder Löschung neu planen. Safe Areas, Tastatur, Displaywechsel und App-Suspend beachten. [Capacitor 8](https://capacitorjs.com/docs/v8/ios) und [Apple Review](https://developer.apple.com/app-store/review/guidelines/).
- Windows mit lokalem virtuellen Host, fester Datenablage und eng typisierten Nachrichten. Herkunft und Hauptframe prüfen. Kein Dateisystem- oder Netzwerkzugang aus eingebetteten Frames. Mehrere Monitore, Skalierung, Autostart und Vollbild prüfen. Kiosk-Modus hängt von der Edition ab. [WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/security).
- Alle Kombinationen für Import und Gerätewechsel testen. Importe dürfen keine fremden Hardwarefunktionen oder Lizenzen aktivieren.

## GitHub Actions

Ein privates Repository. Pull Requests und main laufen durch check.yml. Normale Pushes veröffentlichen keine Website. Android bleibt bei v*-Tags bzw. manuellen Builds gemäß android.yml. Keine fremden Secrets in PR-Jobs. Plattformen künftig mit getrennten geschützten Environments, Buildnummern und unabhängigen Freigaben. Gemeinsame Version aus package.json. Abwärtskompatibilität bei versetzten Store-Freigaben sicherstellen.

| Job | Runner und Ergebnis | Status |
|---|---|---|
| Android | Ubuntu, Gradle, signiertes AAB, internes Play-Testing, Artefakt 30 Tage | vorhanden |
| Windows | Windows, .NET und MSIX, Partner Center, 14 Tage vorgeschlagen | geplant |
| iOS | macOS mit festem Xcode, Simulator ohne Signatur, später Zertifikat, Profil, IPA und TestFlight, 7 Tage vorgeschlagen | geplant |

Für CI ist kein eigener Mac erforderlich. Für interaktives Debugging ist Zugriff auf macOS hilfreich. [Signierung in Actions](https://docs.github.com/en/actions/how-tos/deploy/deploy-to-third-party-platforms/sign-xcode-applications), [Microsoft Store CI](https://learn.microsoft.com/en-us/windows/apps/publish/msstore-dev-cli/github-actions). Vor Einsatz die aktuelle Beschränkung auf kostenlose Produkte prüfen.

## Kostenkontrolle

[GitHub-Abrechnung](https://docs.github.com/en/billing/concepts/product-billing/github-actions) und [Preise](https://docs.github.com/en/billing/reference/actions-runner-pricing) vor Rollout erneut prüfen. Beispiel GitHub Free privat mit 12 USD monatlichem Rechenguthaben, 500 MB gemeinsam mit Packages und 10 GB Cache je Repo. Linux x64 0,006, Windows 0,010 und macOS 0,062 USD je Minute. 8 + 6 + 12 Minuten kosten rechnerisch 0,852 USD vor Guthaben, weitere Prüfungen und Wiederholungen zusätzlich. Überhang für Artefakte 0,25 USD je GB-Monat. Tatsächlicher Tarif und Budget sind ungeprüft. Native Jobs bei Bedarf oder Release, kurze Aufbewahrung, Warnschwellen und Ausgabenstopp prüfen.
