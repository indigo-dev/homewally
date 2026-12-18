# HomeWally · Technische Roadmap

Stand 18.12.2026 · [Plattformen](multiplatform.md) · [Backend](backend.md) · [Familienabgleich](family-sync.md)

## Ziel

HomeWally bleibt ein nichtkommerzielles Projekt unter PolyForm Noncommercial 1.0.0 mit öffentlichem Quellcode. Die installierbare PWA und Android funktionieren ohne Einrichtung lokal. Familien sollen ihre Geräte über ein eigenes Firebase-Projekt verbinden können. Die [Demo](https://indigo-dev.github.io/homewally/demo/) bleibt davon getrennt.

## Erreicht

- [Web-App](https://indigo-dev.github.io/homewally/) auf GitHub Pages, Android über GitHub Actions mit bestehender Signatur. Gemeinsame Oberfläche, Stores, Plattformadapter und Sprachbefehle. [Wapps](../docs/WAPPS.md) können extern entwickelt werden.
- Open-Meteo einschließlich Luftqualität und Pollen, DWD-Warnungen über Bright Sky. BigDataCloud wird nur bei ausdrücklicher Standortsuche zur Namensauflösung verwendet.
- Lokale Ausgabengruppen mit Ausgleichsvorschlägen und separate, lesende Splid-Gruppen. Aktualisierung über Einladungscode, im Browser über den eigenen Worker. Kein Excel-Import. Bei unvollständigen Daten keine Ausgleichsempfehlung.
- Sicherheitsupdates für Capacitor CLI, tar, cross-spawn und minimatch integriert. [Android-Build 113](https://github.com/indigo-dev/homewally/actions/runs/50036259764) hat das AAB ohne Play-Upload gebaut.
- Öffentliche Demo mit Beispielfamilie, flüchtigen Daten und Neustart beim Neuladen. Speichertrennung und Einkaufsliste in Deutsch und Englisch getestet.
- [Lokaler Einkaufspilot](family-sync.md#lokaler-prototyp) mit drei simulierten Geräten bestanden. Das separate [Testpaket](../backends/firebase/README.md) nutzt ausschließlich lokale Emulatoren. Im Quellstand ist der Einkauf optional verbindbar. Aufgaben und eigene Termine bleiben lokal.

## Meilensteine bis zur Freigabe

Die folgenden vier Pakete ersetzen die kleinteilige Phasenplanung. Die bisherigen Versuche bleiben als Nachweis erhalten.

| Meilenstein | Ergebnis und Abnahme | Stand |
|---|---|---|
| 1 · Einkauf im Alltag | [Familienliste](family-sync.md#meilenstein-1--einkauf-im-alltag) mit vollständigem Katalog, eigenen Artikeln, Offlinekonflikten, Entzug, Wiederkopplung, Sicherung und Wiederanlauf. Abgleich auf PWA und Android. | Funktional abgeschlossen. Auf den Dauerlauf wird verzichtet. |
| 2 · Eigenes Backend | Assistent, versionierte Regeln, Prüfung vor jeder Änderung, Upgrade, Rückbau, Kostenhinweise, Datenschutz, Anleitung und Skill. Eine zweite Person richtet ein leeres Projekt ohne Hilfe ein, koppelt Geräte und stellt verlorene Adminrechte wieder her. | Als Nächstes. Wiederherstellung im isolierten Projekt und Umgang mit alten Löschmarkierungen einbeziehen. |
| 3 · Weitere Familienbereiche | Stabile Personenzuordnung getrennt von Geräterecht. Aufgaben und eigene Termine mit Serien, Ausnahmen und Zeitzonen, dann Essensplan, Geburtstage und Schule. Pro Bereich Freigabe, Löschung, Konflikte, Export und Offlinebetrieb prüfen. | Geplant. Fotos, Gesundheits- und Finanzdaten bleiben bis zur gesonderten Entscheidung lokal. |
| 4 · Freigabe und Plattformen | Regression auf PWA und Android mit regulären Paketen, Datenschutzseite und Store-Angaben, interne Verteilung und Rückfalltest. Danach iOS und Windows mit denselben Abnahmekriterien. | Geplant. Kein automatischer Rollout durch die Testfreigabe. |

**Weiter mit Meilenstein 2.** Den lokalen Einrichtungsassistenten in [docs/BACKENDS.md](../docs/BACKENDS.md) und die [Backend-Spezifikation](backend.md) als Ausgangspunkt verwenden. Zuerst den Weg vom leeren Projekt bis zur Kopplung mit zwei Geräten durchgängig prüfen und vereinfachen. Keine neue Langzeitmessung. Das Android-Testgerät behält seine Freigabe.

## Bisherige Schritte bis zum Plattformtest

| Schritt | Arbeit | Abnahme |
|---|---|---|
| 1 · Erledigt am 17.12.2026 | Drei getrennte Auth-Sitzungen, eine Milch-Zeile und pro Gerät ein Bestätigungszähler im lokalen Firestore-Emulator. | Drei vollständige Durchläufe bestanden. A und B sehen die Änderungen des jeweils anderen. C kann weder lesen noch schreiben. Wiederholungen, paralleles Hinzufügen, veraltete Haken und Rechteentzug geprüft. |
| 2a · Lokal erledigt am 17.12.2026 | [Geräteverwaltung und QR-Kopplung](backend.md#umgesetzt-im-lokalen-labor) im Emulator mit Admin, Rollenwechsel, Sperre und Wiederherstellung. | Drei Durchläufe mit je drei bestandenen Tests. Parallele Anfragen und Bestätigungen, Ablauf, Wiederverwendung, Widerruf bei laufendem Abo und Adminverlust geprüft. |
| 2b · Vorschau lokal erledigt am 17.12.2026 | [Einrichtungsassistent](../docs/BACKENDS.md) mit neun simulierten Projektzuständen, Ziel- und Versionsprüfung sowie Vorschau in DE/EN. | Zehn Tests bestanden. Leeres, teilweise eingerichtetes und fertiges Projekt ergeben 7, 4 und 0 Schritte. Unsichere Zustände sperren die Vorschau. |
| 3a · Lokal erledigt am 17.12.2026 | [Offlinejournal für Milch](family-sync.md#offlinejournal-im-einkaufspiloten) mit festem Gerätekontext, geordnetem Versand und Prüfung der Serverbestätigung. | Sechs Journaltests, zwei erfolgreiche Emulatorläufe und Edge-Test mit zwei Tabs. Keine Doppelbuchung bei verlorener Antwort. Speicherfehler, Konflikt und Entzug geprüft. |
| 3b · Lokal erledigt am 17.12.2026 | [Mehrere Artikel und unabhängige Konflikte](family-sync.md#mehrere-artikel-und-unabhängige-konflikte), gemeinsamer Gerätezähler, Mengenänderung und sicheres Leeren der sichtbaren Liste. | Zwölf Journaltests, zwei Emulatorläufe und Edge-Test mit zwei Tabs bestanden. Äpfel synchronisieren trotz Milchkonflikt. Neue und geänderte Artikel bleiben beim Leeren erhalten. |
| 3c · Lokal erledigt am 17.12.2026 | [Automatischer Wiederanlauf](family-sync.md#automatischer-wiederanlauf) in Edge. Gerätebindung, Serverereignisse, Rechte und automatische Wiederholung. | Browserneustarts mit unveränderter UID, Offline-Übertragung, Rollenwechsel und Entzug im Emulator geprüft. Sieben isolierte Tests für Fehler und Wechsel der Gerätebindung. Bei offener Sendesperre kann der Start etwa 30 Sekunden länger dauern. |
| 3d · Lokal erledigt am 17.12.2026 | [Erstabgleich mit Vorschau](family-sync.md#lokale-vorschau-und-geprüfte-übernahme), bewusste Mengenwahl und Schutz vor doppelter Übernahme. | Edge und Firebase-Emulator prüfen Auswahl, Neustart, Rollenwechsel und veraltete Mengen. Weitere Tests decken parallele Bestätigung, Reset, Demo-Ausschluss, Abbruch und Speicherfehler ab. |
| 3e · Lokal erledigt am 17.12.2026 | [Separate Familienkopie, Wiederherstellung, Trennung und lokaler Einkaufsreset](family-sync.md#im-lokalen-piloten-geprüft). | Edge und Firebase-Emulator bestätigen unveränderte Artikel, Online-Widerruf und fortbestehende Mitgliedschaft beim Offline-Reset. Tests für private Sicherungen, offene Aufträge, zwei Tabs, Speicherfehler und verspätete Antworten bestanden. |
| 4a · Lokal erledigt am 17.12.2026 | [Gemeinsame Einkaufsaktionen](family-sync.md#gemeinsame-einkaufsaktionen) für Modul, Widget, Sprache, Rückgängig und aufrufende Wapps. | Sieben neue Integrationstests. Abhaken, Rückgängig und Mengenänderung in Edge mit deutscher und englischer Browsersprache geprüft. Keine Firebase-Anbindung in der App. |
| 4b · Lokal erledigt am 17.12.2026 | [Wechsel zwischen privater Liste und Familienliste](family-sync.md#wechsel-zwischen-privater-liste-und-familienliste) mit lokalem Testadapter. | Neun neue Tests und Edge in Deutsch und Englisch. Leserecht, Rollenwechsel, fehlgeschlagene Speicherung, Mengengrenzen, externe Artikel und Rückkehr zur privaten Liste geprüft. |
| 4c · Lokal erledigt am 17.12.2026 | [Familienverbindung in den Einstellungen](family-sync.md#familienverbindung-in-den-einstellungen) mit QR-Datei, Vorschau, Listenwahl, Journal, Konfliktlösung, Sicherung und Trennung. | Edge mit drei Browserkontexten und lokalem Auth- und Firestore-Emulator. Deutsche und englische Oberfläche, Leserecht bei 360 × 720, Neustart der Seite, Widget, Offlinekonflikt, separate Kopie und Rückkehr zur privaten Liste geprüft. |
| 5a · Lokal erledigt am 17.12.2026 | [Versionierte Vorlage, Bestandsprüfung und Wiederanlauf](backend.md#phase-5a--lokale-firebase-vorlage-und-wiederanlauf). | Vier Unterbrechungspunkte, tatsächliche Emulatorregeln und Auth-Konten geprüft. Fremde Sammlung, Schemaabweichung und zweiter Admin gesperrt. Wiederholung mit drei Edge-Kontexten ohne Änderung der Familienmenge. |
| 5b · Lokal erledigt am 17.12.2026 | [Lesende Bestandsprüfung mit simulierten Cloud-Antworten](backend.md#phase-5b--bestandsprüfung-mit-simulierten-cloud-antworten). | 14 Szenarien und 39 gezielte Tests für Projekt, Abrechnung, Leserechte, Apps, Anmeldung, Standort, Regeln, Indexe und Versionen. Bei unvollständigen Antworten, fehlerhaften Seitenfolgen oder Zeitüberschreitung stoppt die Prüfung. Keine Cloud-Verbindung. |
| 5b · Leeres Spark-Testprojekt am 18.12.2026 live geprüft | [Firestore-API aktiviert und lesende Prüfung wiederholt](backend.md#phase-5b--live-prüfung-des-leeren-testprojekts). | Nach einem vorübergehenden HTTP 403 bestätigten zwei Kontrollläufe den leeren Bestand. Keine Apps, Auth-Konfiguration, Datenbanken oder Regelfreigaben. Kein Abrechnungskonto verknüpft. |
| 5c · Testbackend am 18.12.2026 geprüft | [Spark in Frankfurt](backend.md#phase-5c--testbackend-in-frankfurt) mit Web-App, anonymer Anmeldung und Regeln v1. | [Drei SDK-Sitzungen](family-sync.md#phase-5c--drei-sitzungen-im-spark-testprojekt) prüften QR-Kopplung, Rechte, Abgleich, Duplikate und Entzug. Testdaten und Konten entfernt. |
| 5c · Erstes Admin-Gerät am 18.12.2026 bestätigt | [Privater Cloud-Modus](backend.md#phase-5c--erstes-dauerhaftes-gerät) mit Projektprüfung und separater Erstfreigabe. | [Edge-Neustart](family-sync.md#phase-5c--wiederanlauf-des-admin-geräts) mit derselben Identität und Adminrolle. Zu diesem Zeitpunkt war genau ein Konto vorhanden. |
| 5c · Zweites Gerät am 18.12.2026 gekoppelt | [Projektkonfiguration per QR](backend.md#phase-5c--kopplung-des-zweiten-geräts) ohne CLI am Gast und Bestätigung auf beiden Geräten. | [Zwei dauerhafte Edge-Profile](family-sync.md#phase-5c--qr-kopplung-im-browser) mit Admin- und Leserechten. Simulierter Kamerastream, echtes Spark-Projekt, Neustart bestätigt. |
| 5c · Plattformtest am 18.12.2026 bestanden | [Private PWA und separate Android-App](backend.md#phase-5c--private-plattformbuilds) mit echtem Kamerascan und Editor-Freigabe. | [Fünf Änderungen in beide Richtungen](family-sync.md#phase-5c--live-test-mit-pwa-und-android) ohne Neuladen bestätigt. Beide Listen wieder leer. |

## Parallel offen

- Splid-Zugriff über Android-Build-Secrets und private Worker-Secrets. Der Client-Key bleibt aus Android extrahierbar. Anbieterfreigabe und Live-Test sind offen. Keine echten Gruppen für automatisierte Tests verwenden. Die [Datenschutzerklärung](https://homewally-privacy.web.app/) bleibt auf Firebase Hosting.
- Regressionstests auf echten Geräten für Kalenderimport, Wapps, Wetter, Gruppen und Backup fortführen.
- Windows-Host mit WebView2, nativen Kalenderabrufen und Datei-Dialogen auf x64 und ARM64 testen. iOS-Host mit Capacitor, Dateizugriff, Mikrofon und Offlineverhalten auf einem iPad prüfen. Für beide Hosts die gleichen Sync-Vertragstests vor Aktivierung bestehen.
