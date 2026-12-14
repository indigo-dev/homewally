# HomeWally · Roadmap

Stand 14.12.2026 · Ausgangspunkt 0.8.0 · Ein privates Repository, Android als ausgelieferte Plattform.

## Beschlossen und umgesetzt

- GitHub meldet für indigo-dev/homewally PRIVATE und null Forks zum Zeitpunkt der Umstellung. Pages wurde gelöscht und der Workflow deaktiviert. Lokale Änderungen entfernen Deployment, Installationsmanifest, Service Worker und öffentliche Store-Seiten. Installation und Daten bereits gespeicherter Offline-Kopien sind von außen nicht löschbar. Bei Rückfragen über die alte Kopie zuerst JSON exportieren und Fotos gesondert sichern. Vor erfolgreichem Import keine Browserdaten löschen.
- Gemeinsamer React-Kern, Host-Erkennung, HTTP- und Datei-Adapter sowie lokale Änderungshinweise sind vorbereitet. Die Browseransicht dient internen Tests.
- Ausschließlich eigene Wapps, Auslieferung mit der App, keine Einreichungen. Proprietärer Quellcode, fremde Rechte bleiben bestehen.
- Google Cloud und Firebase für alle neuen eigenen Backend-Dienste. Keine zweite Codebasis, kein öffentliches SDK.

## Als Nächstes

| Priorität | Ergebnis | Abnahme |
|---|---|---|
| P0 | Play Console nach Pages-Abschaltung | [Datenschutz](https://homewally-privacy.web.app/) separat veröffentlicht und verifiziert. Kontaktwebsite in play/details.json aktualisiert. Pflichtfeld Datenschutz in der Play Console gespeichert. Kontaktwebsite in der Konsole und ausstehende Änderungen vor Einreichung prüfen. |
| P0 | Sicherer Übergang vom öffentlichen Repository | Historische Secrets, Build-Artefakte, alte Links und externe Kopien prüfen. Echte eigene Zugangsdaten bei Exposition rotieren. Bestehende Android-Signatur erhalten. |
| P0 vor Umsatz | [Anbieter und Lizenzen](commercialization.md) | Im Quellstand sind Splid, Excel-Import und Pollen entfernt. Migration und lokale Ausgleiche vor Veröffentlichung auf einem Gerät mit Altbestand prüfen. Wetterdienst mit App Check, 90.000 Weiterleitungen je UTC-Monat und 10-EUR-Warnbudget freigeschaltet. Play-Gerätetest, Prüfung des Free-Kontingents und Abgleich markierter Kosten mit der Rechnung stehen aus. |
| P1 | [Windows-Prototyp](multiplatform.md) | WebView2 startet offline. Kalender ohne Benutzerproxy, Backup-Rundreise, Vollbild, Touch, Maus und Update auf x64 und ARM64 geprüft. |
| P1 | iOS-Risiken früh testen | Simulator-Build in Actions, reale Geräte, WKWebView, Mikrofon, Dateien, lokaler Katalog, TestFlight und Review. |
| P2 | [Produkte](commercialization.md) und [Backend](backend.md) | Produkte, Bestandsschutz und Lizenzumfang beschließen. Sandbox-Kauf, Restore, Rückerstattung, Offline-Nutzung und Gerätewechsel testen. Keine Bezahlschranke vor Freigabe. |
| P3 | Familienabgleich | Erst Einkauf, Aufgaben und eigene Termine. Zwei parallele Offline-Änderungen, Löschungen, Entkopplung, Entzug und Wiederherstellung testen. Erst danach Family verkaufen. |

## Schätzung und Pflege

Grobe frühere Planungsbereiche in Personentagen, keine Terminversprechen. Windows 20–40, iOS 25–50, Integrationstests 4–8, Monetarisierung einschließlich Lizenzdienst 39–76, Familienabgleich 40–90. CI und gemeinsame Backend-Arbeiten überschneiden sich. Nach Prototypen neu schätzen. Ein PWA-Übergangszeitraum entfällt.

Bei jeder Änderung die betroffenen [Frontend](frontend.md)-, Plattform-, Backend- und Produktentscheidungen im selben Arbeitsstand aktualisieren. Datum, Status, Nachweis und verbleibende Risiken festhalten. Ein erfolgreiches lokales Build belegt keine Store-Veröffentlichung.
