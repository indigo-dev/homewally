# HomeWally · Technische Roadmap

Stand 17.12.2026 · [Plattformen](multiplatform.md)

## Ziel

HomeWally bleibt ein nichtkommerzielles Projekt unter PolyForm Noncommercial 1.0.0 mit öffentlichem Quellcode. Android und die installierbare PWA sind die aktiven Plattformen. Externe Wapps können nach der [Wapp-Dokumentation](../docs/WAPPS.md) entwickelt und installiert werden.

## Aktueller Arbeitsstand

- Web-Build über GitHub Pages, Android-Build über GitHub Actions mit bestehender Signatur. Android und Web teilen sich Oberfläche, Stores und Sprachbefehle.
- Open-Meteo einschließlich Luftqualität und Pollen, DWD-Warnungen über Bright Sky. BigDataCloud wird nur bei ausdrücklicher Standortsuche zur Namensauflösung verwendet.
- Lokale Ausgabengruppen mit Ausgleichsvorschlägen und getrennte, lesende Splid-Gruppen. Aktualisierung über Einladungscode, im Browser über den eigenen Worker. Kein Excel-Import. Bei unvollständigen Daten keine Ausgleichsempfehlung. Keine echten Gruppen für automatisierte Tests verwenden.
- Gemeinsame Plattformadapter und lokale Änderungshinweise beibehalten. Es werden keine Familiendaten synchronisiert.

- Sicherheitsupdates für Capacitor CLI, tar, cross-spawn und minimatch integriert. Android-Build 113 hat das AAB ohne Play-Upload gebaut.

## Nächste technische Schritte

1. Splid im Android-Release über Actions Secrets und im privaten Worker über eigene Secrets betreiben. Der Client-Key bleibt aus Android extrahierbar. Freigabe durch den Anbieter und Live-Test sind offen. Die Datenschutzerklärung bleibt auf Firebase Hosting. Browser und Android auf echten Geräten mit Kalenderimport, Wapps, Wetter, Gruppen und Backup prüfen.
2. Windows-Host mit WebView2, nativen Kalenderabrufen und Datei-Dialogen auf x64 und ARM64 testen.
3. iOS-Host mit Capacitor, Dateizugriff, Mikrofon und Offlineverhalten auf einem iPad prüfen.
4. Die [Web-Demo](https://indigo-dev.github.io/homewally/demo/) startet mit einer Beispielfamilie. Änderungen und Fotos bleiben im Arbeitsspeicher. Neuladen startet die Demo neu. Externe Dienste, Backups, Sprachsteuerung und Familienabgleich sind in der Demo gesperrt.
5. Optionalen Familienabgleich mit eigener Firebase-Vorlage, Einrichtungsassistent und Anleitung nach dem Vorbild der Wapps für Aufgaben, Einkauf und lokale Termine entwerfen. Vor Datenübertragung Gerätefreigabe, Berechtigungsentzug, Konflikte, Offline-Änderungen und Löschungen festlegen.
