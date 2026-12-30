# HomeWally · Lokaler Einkaufspilot

Der Test verwendet nur künstliche Daten. Er startet drei unabhängige Firebase-Clients in einem Node-Prozess. Die öffentliche App, das Android-Paket und das Firebase-Hosting im Repository-Stamm laden diese Testdateien nicht.

Für eine [lokale Einrichtungsvorschau](../../docs/BACKENDS.md) genügt `npm run backend:setup` im Repository-Stamm. Die folgenden Voraussetzungen betreffen nur den separaten Emulatortest.

## Ausführen

Voraussetzungen sind Node.js ab 22, npm und **Java 25** im Suchpfad. Unter Windows in PowerShell im Repository-Stamm ausführen. Unter Linux und macOS `npm` statt `npm.cmd` verwenden.

```powershell
java -version
npm.cmd ci --prefix backends/firebase --ignore-scripts
npm.cmd run test:family
```

Der erste Lauf braucht Internet für npm-Pakete und den Emulator-Download. Der Firebase-CLI liegt ein eigenes Lockfile bei. Die Overrides für die beiden transitiven glob-Abhängigkeiten betreffen nur die Testwerkzeuge. Bei einem CLI-Upgrade mit `npm.cmd audit --prefix backends/firebase` und dem vollständigen Pilotlauf neu prüfen.

Das Testskript startet Auth auf 127.0.0.1:19099 und Firestore auf 127.0.0.1:18080 mit dem Projekt `demo-homewally-pilot`. Hub, Logging und der Firestore-WebSocket benötigen zusätzlich freie Ports 14400, 14500 und 9150. Tests nacheinander ausführen. Bei Portkonflikten zuerst den bestehenden lokalen Prozess prüfen. Bei abweichenden Dienstadressen oder Projekt-IDs bricht der Client ab. Kein Firebase-Login, kein echtes Projekt und keine Schlüssel erforderlich. Keine Portfreigaben einrichten. Die Emulatoren sind keine produktiv abgesicherten Dienste.

## Ergebnis lesen

Erwartet werden drei bestandene Tests, null Fehler und Exitcode 0. Sie prüfen QR-Bild und Format, die lokalen Zieladressen sowie den gesamten Familienablauf. A lädt B ein, C konkurriert um die Einladung. Nur nach Freigabe kann B mitarbeiten. Nach dem Wechsel zur Leserolle und dem Entzug des Zugangs ersetzt eine frische Sitzung das verlorene Admin-Gerät A. Die absichtlich verbotenen Schreibversuche erzeugen im SDK Meldungen mit `PERMISSION_DENIED`. Ein unerwarteter Fehlercode oder ein erfolgreicher verbotener Zugriff lässt den Test scheitern.

Die CLI beendet die Emulatoren nach dem Lauf. Es gibt keinen Datenexport. Für einen reinen Regeltest reicht der Root-Befehl `npm run check` nicht aus. Nach Änderungen an diesem Ordner zusätzlich `npm run test:family` ausführen.

**In der CI** · Der Job `family-sync` in [check.yml](../../.github/workflows/check.yml) führt bei jedem Push auf `main` und in jedem Pull Request alle fünf Emulatorsuiten aus: `test`, `test:setup`, `test:domains`, `test:restart` und `test:settings`. Jede läuft auf einem eigenen Rechner, weil alle dieselben Ports brauchen. Lokal startet `npm.cmd --prefix backends/firebase run <suite>` dieselbe Prüfung. Der Kameratest ist nicht enthalten.

## Erstabgleich ausprobieren

Im Repository-Stamm startet `npm.cmd run family:preview` einen lokalen Beispieldialog. Node.js genügt, Java und eine Anmeldung sind für die Vorschau nicht erforderlich. Mit Enter die Familienmenge behalten, mit 1 die private Menge übernehmen oder bei Überschneidungen mit 2 beide Mengen addieren. Die Vorschau speichert nichts. Eigene Produkte bleiben privat und Demo-Zeilen werden entfernt.

Ohne Dialog lassen sich beide Sprachen ausprobieren.

```powershell
npm.cmd run family:preview -- --milk sum --apples personal
npm.cmd run family:preview -- --lang en --milk family --apples personal
```

Der erste Aufruf zeigt drei Milch, drei Äpfel und zwei Brote als geplantes Ergebnis. Die [Tests des Erstabgleichs](../../specs/family-sync.md#lokale-vorschau-und-geprüfte-übernahme) prüfen die tatsächliche Übernahme gegen lokale Emulatoren. Die Vorschau arbeitet unabhängig vom regulären Build.

## Offlinebetrieb prüfen

Im Repository-Stamm prüft `npm.cmd run test -- scripts/family-journal.test.mjs` das Journal isoliert mit den Entwicklungsabhängigkeiten des Hauptprojekts. Der separate Befehl `npm.cmd run test:family` prüft zusätzlich gegen Firestore den Verlust einer Bestätigung, artikelbezogene Konflikte, Mengenänderungen, das Leeren der Liste und einen Entzug während lokaler Änderungen. `npm.cmd run test:family:domains` prüft die Regeln und den Abgleich der 22 weiteren Bereiche. Alle verwenden eine IndexedDB-Simulation. Die [Versuchsergebnisse](../../specs/family-sync.md#offlinejournal-im-einkaufspiloten) beschreiben auch den separaten Browsertest.

## Automatischer Wiederanlauf in Edge

Nach der Installation oben im Repository-Stamm ausführen. Die regulären Emulatortests müssen bereits beendet sein.

```powershell
npm.cmd --prefix backends/firebase run test:restart
```

Der separate Test benötigt einen installierten Microsoft Edge. Playwright Core startet den Browser ohne Fenster in einem temporären Profil. Das persönliche Browserprofil bleibt unberührt. Ein lokaler HTTP-Server auf einer freien Loopback-Schnittstelle liefert nur die Testmodule und die installierten Firebase-SDK-Dateien. Die Emulatoren laufen über die Browserneustarts hinweg weiter. Nach dem Test werden Profil, Server und Emulatoren abgebaut.

Erwartet wird ein bestandener Browserlauf. Der Test koppelt ein Gerät, übernimmt zwei private Äpfel, erhöht die Menge offline um eins, schließt Edge und prüft nach erneutem Start Identität und Übertragung. Danach prüft er externe Änderungen, Rollenwechsel, einen Netzwechsel und einen weiteren Neustart nach Widerruf. Nach einem Abbruch kann die Sendeberechtigung des vorherigen Prozesses noch bis zu 30 Sekunden gültig sein. Währenddessen ist `retry` erwartbar.

Die isolierten [Wiederanlauftests](../../scripts/family-restart.test.mjs) laufen im normalen `npm run check`. Sie ergänzen den Browserlauf um simulierte Fehlerfälle und Zeitabläufe.

## Sicherung und Trennung prüfen

`npm.cmd run test -- scripts/family-backup.test.mjs src/lib/backup.test.ts` prüft die Trennung von App-Backup und Familienkopie, die Wiederherstellung sowie das Verhalten bei offenen Aktionen. Der Edge-Lauf oben testet den Ablauf mit echten Browser-Speichern und lokaler Firebase-Anmeldung. Der Test verwendet ausschließlich sein eigenes temporäres Profil.

Die Familienkopie enthält bestätigte Artikel und Mengen. Ein Import legt eine eigene lokale Kopie an. Beim Trennen bleibt sie erhalten, ein lokaler Einkaufsreset entfernt sie. Ein offline getrenntes oder zurückgesetztes Gerät muss der Admin separat sperren. [Format und Testergebnisse](../../specs/family-sync.md#im-lokalen-piloten-geprüft)

**Nicht deployen.** Nur `owner.mjs` umgeht im Emulator die Regeln für den ersten Admin und dessen Ersatz. Die Geräteverwaltung unterliegt den regulären Testregeln. QR-Bilder werden im RAM erzeugt und eingelesen. Der Prüfwertvergleich ist simuliert. Kamera und App-Oberfläche fehlen. Die Tests umfassen Katalogartikel und eigene Produkte in Epoche 1. Details stehen in den [Backend-Spezifikationen](../../specs/backend.md) und im [Testprotokoll](../../specs/family-sync.md#lokaler-prototyp).

## Familienverbindung in den Einstellungen testen

Nur mit Beispieldaten, einem frischen Browserprofil und dem Projekt `demo-homewally-pilot` arbeiten. Nach den Installationsschritten oben im Repository-Stamm zwei Terminals öffnen.

1. Zunächst die [lokale Vorlage prüfen und vorbereiten](../../docs/BACKENDS.md#lokale-vorlage-und-geprüfte-einrichtung). Dann im ersten Terminal `npm.cmd run family:emulators` ausführen und auf Auth und Firestore warten.
2. Im zweiten Terminal `npm.cmd run backend:setup -- --local check --project demo-homewally-pilot --region europe-west3` ausführen. Nach bestandener Prüfung `npm.cmd run family:app` starten. [HomeWally lokal](http://127.0.0.1:5197/) öffnen. Unter **Einstellungen → Familie → Familienverbindung** das Testgerät einrichten.
3. Nur beim ersten Gerät in einem weiteren Terminal `npm.cmd run family:owner` aufrufen und die angezeigte Geräte-ID eingeben. Das Werkzeug darf nur den ersten Admin im leeren Emulator eintragen. Im Dialog **Freigabe prüfen** wählen.
4. Zum Koppeln im Admin-Dialog **Gerät einladen** wählen und die PNG speichern. In einem zweiten Browserprofil dieselbe lokale Adresse öffnen, ein Testgerät anlegen und die PNG laden. Auf dem Admin-Gerät **Anfrage prüfen** wählen. Nur bei gleichem Prüfwert die gewünschte Rolle freigeben. Auf dem zweiten Gerät die Freigabe prüfen. Eine Einladung gilt höchstens zehn Minuten und ist nur einmal verwendbar.
5. Die Vorschau zeigt beide Mengen. Ohne Auswahl bleibt der Familienstand erhalten. Nach der Bestätigung lassen sich beide Listen abwechselnd verwenden. Änderungen im privaten Modus werden nicht hochgeladen. Die Verbindung bleibt für den Hintergrundabgleich der Familienliste aktiv.
6. Bei Konflikten den eigenen Entwurf und die Familienmenge vergleichen. Das Verwerfen löscht die offenen Änderungen des betreffenden Artikels. Die separate Sicherung enthält nur bestätigte Artikel. Eine Wiederherstellung erzeugt eine getrennte, im Dialog lesbare Kopie.
7. Vor dem Trennen offene Änderungen prüfen. Online meldet sich ein Mitglied ab und widerruft seine Freigabe. Offline kann die Freigabe bestehen bleiben. Den Admin erst am Ende des Versuchs trennen. Bei einem neuen, leeren Emulator wieder ein frisches Browserprofil verwenden.

Für den automatisierten Test beide lokalen Server vorher beenden und `npm.cmd run test:family:settings` aufrufen. Der Test startet die Emulatoren und den lokalen Entwicklungsserver selbst. Er verwendet Edge und drei isolierte Browserkontexte. Der Entwicklungsschalter ist weder in der öffentlichen Demo noch im normalen Build aktiv.
