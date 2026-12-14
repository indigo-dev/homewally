# HomeWally · Google Cloud und Firebase

Stand 14.12.2026 · [Roadmap](roadmap.md) · [Käufe und Anbieter](commercialization.md)

## Betrieb heute

Android arbeitet lokal. Die App hat noch keine eigene Konto-, Lizenz- oder Synchronisations-API. Sämtliche neuen eigenen Backend-Dienste laufen auf Google Cloud bzw. Firebase. Bestehende externe Quellen sind separat zu bewerten. Der alte Cloudflare-Worker gehört zur eingestellten PWA. Deployment-Skripte und Splid-Route sind entfernt. Vorhandene Installationen außerhalb des Repositories sind nicht überprüft.

Das vorhandene Firebase-Projekt **gen-lang-client-0651970875** enthält eine andere Anwendung für AI Studio. Deren App und Standard-Site bleiben unberührt. Für die statische [Datenschutzerklärung](https://homewally-privacy.web.app/) wurde ausschließlich die eigene Hosting-Site **homewally-privacy** angelegt. Keine neue Firebase-App, keine Datenbank und keine Familienkonten erforderlich. Live verifiziert am 14.12.2026 mit HTTP 200 für Seite und Symbol, identischem HTML und HTTP 404 für sw.js.

### Aktualisierung der Datenschutzseite

1. Beide Sprachen in public/privacy.html mit dem tatsächlichen Release abgleichen. Diese Datei wird auch mit der App ausgeliefert. Play-Kontaktwebsite und Pflichtfeld für Datenschutz sind getrennte Angaben.
2. Mit node scripts/prepare-privacy.mjs die Kopie in hosting/privacy erzeugen. Das Skript lehnt zusätzliche Dateien ab. Vor dem Deploy Ziel in .firebaserc und firebase.json sowie den Inhalt prüfen. Nur index.html und icon.svg dürfen online gehen.
3. Bei autorisierter Veröffentlichung mit angemeldeter [Firebase CLI](https://firebase.google.com/docs/hosting/multisites) ausschließlich folgenden Befehl ausführen.

```sh
firebase deploy --only hosting:privacy --project gen-lang-client-0651970875
```

4. HTML, Sprachanker, Icon und ausgeschlossene App-Pfade über HTTPS prüfen. Bei Fehler zur vorherigen Version genau dieser Site zurückkehren. Nie das gesamte Projekt oder dist/ veröffentlichen.

## Zielbild, noch nicht provisioniert

Getrennte Hosting-Sites teilen Projektressourcen. Vor dem ersten produktiven Familienkonto Projektgrenzen, Abrechnung, Region, Zugriff der AI-Studio-Identitäten sowie getrennte Test- und Produktionsdaten entscheiden. Eine App-Registrierung schafft keine Isolation. Android erst bei SDK-Bedarf mit der bestehenden Paket-ID registrieren. Apple-Bundle-ID und Windows-Authentifizierung erst nach Host-Entscheidung festlegen.

| Zweck | Vorgeschlagener Google-Dienst | Abnahmekriterium |
|---|---|---|
| Anmeldung und Gerätebindung | Firebase Authentication, kurzlebige Einladungen über Cloud Run | Haushaltsmitgliedschaft kontrolliert, widerrufbar und nach Kontowechsel neu geprüft |
| Kaufprüfung | Cloud Run, Secret Manager, Pub/Sub für Google Play und authentifizierte Store-Ereignisse | Serverseitige Verifikation, deduplizierte Transaktionen, kein Client-Schreibrecht auf Lizenzen |
| Familiendaten | Firestore, Security Rules und Emulator Suite | Kein Zugriff zwischen Haushalten, minimale Feldfreigaben, Tests für Widerruf und Konflikte |
| Backups | Cloud Storage for Firebase | Verschlüsselung, Wiederherstellung, Löschung und Kostenlimit vor Freigabe definiert |
| Betrieb | Cloud Logging, Monitoring, Abrechnungswarnungen und API-Quoten | Keine Audioinhalte, Schlüssel, Einladungen, präzisen Standorte oder privaten URLs in Logs. Warnung ist keine Ausgabensperre. |

Keine Admin-Schlüssel in Apps oder Repository. Für CI kurzlebige Google-Identitäten bevorzugen. Backend-Aufrufe auf konkrete Dienste begrenzen. Vor dem ersten kostenpflichtigen Dienst Lastmodell, Quoten, Datenverarbeitung und Fehlerverhalten abnehmen.

## Wetterdienst für Cloud Run

Stand 14.12.2026. Lokal umgesetzt und mit synthetischen Daten geprüft. HTTP-Test über Loopback, Edge mit 390 und 1.280 Pixeln Breite und Wechsel vom Dashboard zur dreitägigen Vorhersage mit einer gemeinsamen Wetterabfrage. Der Android-Zugriff ist serverseitig freigeschaltet. Die Anmeldung über die installierte Play-Version muss noch auf einem Gerät getestet werden. Der Container in services/weather benötigt nur Node.js. Die App sendet POST /weather mit action forecast und auf zwei Nachkommastellen gerundeten Koordinaten oder action search mit dem eingegebenen Ortsnamen. Keine Profil- oder Familien-ID. Die Adresse des Clients ist dem Google-Dienst bekannt. Bright Sky für DWD-Warnungen sowie die bisherigen Dienste zur GPS-Ortsauflösung bleiben getrennte Direktverbindungen.

Der Dienst verwendet ausschließlich zwei feste WeatherAPI-Endpunkte. Der Anbieter benötigt den Schlüssel als Parameter der ausgehenden HTTPS-Anfrage. Keine Weiterleitungen, kein Mitschreiben der Ziel-URL, keine Protokollierung von Body, Suchbegriffen, Antwort oder Schlüssel. Die App bekommt nur Daten, keinen Schlüssel. No-store, kein serverseitiger Datenspeicher. Im Client laufen die kombinierten Daten einschließlich der aktuellen Werte nach 60 Minuten im Arbeitsspeicher ab. Nach Neustart ist eine neue Abfrage nötig. Gespeicherte Orte bleiben erhalten.

### Erster privater Test am 14.12.2026

Im Projekt gen-lang-client-0651970875 sind Cloud Build und IAM aktiviert. Cloud Run und Artifact Registry waren bereits aktiv. Die erste private Revision homewally-weather-00001-nm8 lief in europe-west3 (Frankfurt) mit IAM-Prüfung, null Mindestinstanzen und maximal einer Instanz. Ein anonymer POST an /weather wurde mit HTTP 403 abgelehnt. Kein öffentlicher Zugriff, keine Änderung an der Actions-Variable oder der AI-Studio-App.

Der regionale Build 5b7b9d56-7bad-4885-a0a9-1df65503c09d verwendet ausschließlich Dockerfile und server.mjs. Image-Digest sha256:c639a2a3fce43cd5bbd0af786979bd83f90228c4771b793610ddba044a2d62bd im Repository homewally-weather. Das Build-Konto homewally-weather-build hat dort Schreibzugriff. Nur dem Laufzeitkonto homewally-weather wurde direkt am Secret WEATHERAPI_KEY Leserecht eingeräumt. Die Revision bindet Version 1 fest ein. Bei Rotation eine neue Revision testen. Beim ersten Test war die Projektabrechnung aktiv und das Budget noch nicht angelegt.

Privater Live-Test mit Berlin erfolgreich. Die Suche lieferte fünf Treffer, der Forecast drei Tage mit je 24 Stunden. Beide Antworten hatten HTTP 200. Der HomeWally-Parser verarbeitete alle 72 Stunden und die Sonnenzeiten. Das temporäre Aufrufkonto homewally-weather-probe und beide Testberechtigungen wurden entfernt. Der Test bestätigt weder den Tarif nach der Probezeit noch das tatsächliche Monatsbudget.

Bei Stilllegung der ersten Revision ausschließlich den eigenen Wetterdienst entfernen, dessen direkte Secret-Berechtigung zurücknehmen und unbenötigte Test-Images sowie die zugehörigen Konten nach Prüfung entfernen. Gemeinsam verwendete APIs und die bestehende Firebase-Anwendung unverändert lassen.

### Geschützter Android-Zugriff ab 14.12.2026

Die Revision homewally-weather-00002-87d in Frankfurt erhält den gesamten Traffic. Regionaler Build 05de0e21-9d44-4e54-b4ad-c4f5b2261ec3 aus services/weather mit Dockerfile, server.mjs, guard.mjs und den beiden Paketdateien. Image sha256:a341f349eb9723f86804d7d1b2519dd32534750e65fe25196c0987efb4ce9f0d. Der Endpunkt https://homewally-weather-nmutelcwaq-ey.a.run.app/weather ist extern erreichbar. Der Container prüft vor jeder Wetteranfrage X-Firebase-AppCheck mit dem Admin SDK und verlangt die Android-App-ID 1:678836325026:android:0ee3c36addcadb2996e5fb. App Check bestätigt die App, für Familienzugriff wäre zusätzlich eine Nutzer- und Mitgliedschaftsprüfung nötig.

Google Play ist mit Projekt 678836325026 verbunden. [Play Integrity](https://firebase.google.com/docs/app-check/android/play-integrity-provider) verlangt eine von Play erkannte Version, eine Play-Lizenz und mindestens grundlegende Geräteintegrität. Beide aktuellen App-Signaturzertifikate aus Play sind in Firebase hinterlegt. Bei Schlüsselwechsel diese Liste aktualisieren. Der native Adapter holt bei Bedarf ein für eine Stunde gültiges Token. Es bleibt im Android-Prozess. Die App akzeptiert nur den festgelegten HTTPS-Endpunkt ohne Redirect. Keine automatischen Nachkäufe beim Wetteranbieter aktivieren. Vor Freigabe auf iOS und Windows eigene unterstützte Nachweise und die jeweilige App-ID ergänzen.

Geprüft mit Berliner Daten privat und anschließend ohne Cloud-Run-IAM-Token. Jeweils HTTP 403 für fehlende und ungültige App-Check-Token, HTTP 200 für ein über Firebase IAM ausgestelltes Testtoken und fünf Treffer sowie drei Tage mit je 24 Stunden. Temporäres Aufrufkonto und beide Testrechte entfernt. Der Test ersetzt keine Geräteprüfung. GitHub Actions hat FIREBASE_ANDROID_CONFIG als Secret und VITE_WEATHER_ENDPOINT als Variable. Vor Veröffentlichung den aktualisierten Workflow über den internen Play-Track prüfen. Auch den Fall einer abgelehnten Geräteprüfung testen. Die Datenschutztexte vor Release abgleichen und aktualisieren.

### Budget und Sperren

Das monatliche Google-Budget HomeWally Wetter überwacht im Projekt das Label homewally=weather mit Warnungen bei 5, 8 und 10 EUR an die üblichen Abrechnungsempfänger. Dienst und Revision, Wetter-Repository, Secret und Zähler-Bucket sind markiert. Nicht zuordenbare Kosten, etwa für Builds, Logs, abgelehnte Anfragen oder Übertragung ohne Label, können außerhalb des Budgets anfallen. [Google Spend Caps](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) unterstützen keinen Label-Filter und könnten den zweiten Cloud-Run-Dienst in Belgien stoppen. Deshalb keine projektweite Sperre. Weder dieses Budget noch die Abrufgrenze garantieren eine Rechnung unter 10 EUR.

Null Mindestinstanzen, maximal eine Instanz. Pro Prozess höchstens 60 gültige Anfragen je Minute. Suche und Vorhersage reservieren gemeinsam höchstens 90.000 Weiterleitungen pro UTC-Monat. Bedingtes Schreiben in Cloud Storage im privaten Bucket homewally-weather-quota-678836325026 reserviert je 20 Plätze. Unverbrauchte Plätze verfallen beim Neustart. Monatsobjekte enthalten nur die Anzahl und werden ab 70 Tagen zur Löschung vorgesehen. Bei Zählerfehler HTTP 503, bei erschöpftem Kontingent HTTP 429. Die Begrenzung erfasst weder andere Nutzer desselben Anbieterschlüssels noch Kosten vor der App-Prüfung. Bei Missbrauch zuerst den Cloud-Run-IAM-Aufrufschutz wieder aktivieren. Niemals bei externer Erreichbarkeit auf die alte ungeschützte Revision zurückschalten.

## Familienabgleich

Die in src/lib/familyChanges.ts eingebauten Hinweise nennen nur Bereiche und Herkunft. Erlaubt sind bislang Aufgaben, Einkauf und lokale Termine. Keine Übertragung, keine dauerhafte Warteschlange und keine Freigabe durch den Hinweis selbst. Erst nach erfolgreichem Schreiben bzw. einmal nach vollständigem Import. Ein Restore, Demo-Reset oder Gerätewechsel darf keine Löschung auf anderen Geräten auslösen.

- Vor dem ersten Upload explizite Verbindung und Auswahl von Bereichen. Lokale Familienmitglieder und authentifizierte Nutzer getrennt modellieren. Familien-ID aus geprüfter Mitgliedschaft ableiten.
- Stabile Datensatz-ID, Basisrevision, idempotente Änderungs-ID, dauerhafte Offline-Warteschlange und Löschmarkierungen. Konflikte pro Eintrag behandeln. Keine vollständigen Backup-Dateien als Synchronisationsprotokoll. Lokale Koordinaten von To-do-Zetteln bleiben gerätebezogen.
- Medikamente, Zyklus, Finanzen, Kinderinformationen und Fotos separat bewerten. Kein automatischer Upload. Kalenderlinks, Proxy- und KI-Schlüssel, alte Einladungscodes, Geräteberechtigungen, Telemetrie, Demo- und UI-Zustand ausschließen.
- Geräteverlust, Austritt, Familienwechsel, Berechtigungsentzug, Datenexport und Kontolöschung vor Pilotbetrieb testen. Lokaler Betrieb bei Ausfall bleibt möglich. Lizenzprüfung benötigt keinen Zugriff auf Inhalte.

Weiterführend [Firebase-Projektgrenzen](https://firebase.google.com/docs/projects/learn-more), [Firestore-Regeln](https://firebase.google.com/docs/firestore/security/get-started), [Emulatoren](https://firebase.google.com/docs/emulator-suite).
