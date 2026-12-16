# HomeWally · Technische Roadmap

Stand 16.12.2026 · [Plattformen](multiplatform.md)

## Ziel

HomeWally bleibt ein nichtkommerzielles Projekt mit vorerst privatem Repository. Android und die installierbare PWA sind die aktiven Plattformen. Externe Wapps können nach der [Wapp-Dokumentation](../docs/WAPPS.md) entwickelt und installiert werden.

## Aktueller Arbeitsstand

- Web-Build lokal, GitHub Pages vorerst deaktiviert, Android-Build über GitHub Actions mit bestehender Signatur. Android und Web teilen sich Oberfläche, Stores und Sprachbefehle.
- Open-Meteo einschließlich Luftqualität und Pollen, DWD-Warnungen über Bright Sky. BigDataCloud wird nur bei ausdrücklicher Standortsuche zur Namensauflösung verwendet.
- Lokale Ausgabengruppen mit Ausgleichsvorschlägen und getrennte, lesende Splid-Gruppen. Aktualisierung über Einladungscode, im Browser über den eigenen Worker. Kein Excel-Import. Bei unvollständigen Daten keine Ausgleichsempfehlung. Keine echten Gruppen für automatisierte Tests verwenden.
- Gemeinsame Plattformadapter und lokale Änderungshinweise beibehalten. Es werden keine Familiendaten synchronisiert.

## Nächste technische Schritte

1. PWA-Hosting und Veröffentlichung des Quellcodes getrennt klären. Vor einer Öffnung Splid-Zugang, Git-Historie und Actions prüfen. Die Datenschutzerklärung bleibt auf Firebase Hosting. Browser und Android auf echten Geräten mit Kalenderimport, Wapps, Wetter, Gruppen und Backup prüfen.
2. Windows-Host mit WebView2, nativen Kalenderabrufen und Datei-Dialogen auf x64 und ARM64 testen.
3. iOS-Host mit Capacitor, Dateizugriff, Mikrofon und Offlineverhalten auf einem iPad prüfen.
4. Bei Bedarf später Familienabgleich für Aufgaben, Einkauf und lokale Termine entwerfen. Vor Datenübertragung Gerätefreigabe, Berechtigungsentzug, Konflikte, Offline-Änderungen und Löschungen festlegen.
