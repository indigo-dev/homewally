# Eigenes Familienbackend ausprobieren

Mit dem Assistenten kannst du vorab sehen, welche Schritte für ein eigenes Familienprojekt nötig wären. Die Vorschau läuft lokal und verwendet ausschließlich Beispieldaten. Sie verbindet keine Geräte und legt kein Firebase-Projekt an.

Für ein freigegebenes Projekt gibt es eine [lesende Live-Prüfung](#firebase-projekt-lesend-prüfen). Die [simulierte Cloud-Prüfung](#cloud-bestand-lokal-prüfen) zeigt, wie der Assistent Projektmetadaten und unvollständige Antworten bewertet.

Für den ausführbaren lokalen Test mit Vorlagendateien und Emulatoren siehe [Lokale Vorlage und geprüfte Einrichtung](#lokale-vorlage-und-geprüfte-einrichtung).

## Familienverbindung im regulären Build

Voraussetzung ist ein eigenes vorbereitetes Firebase-Projekt mit anonymer Anmeldung, passender Web-App und aktueller [Regelvorlage](../backends/firebase/firestore.rules). Bis zur Freigabe nur Testdaten verwenden. Die Web-App braucht HTTPS. Die Demo bleibt getrennt.

1. Öffne **Einstellungen → Familie → Familienverbindung → Erstes Gerät einrichten**. Verwende eine lokale JSON-Datei mit den drei Feldern `projectId`, `appId` und `apiKey` aus der Web-Konfiguration. Verwende keine Dienstkontodatei. Prüfe das angezeigte Ziel, bevor du das Gerät einrichtest.
2. Vergleiche die Geräte-ID mit dem Gerät in deiner Hand. Verwende am eigenen Rechner mit Firebase-CLI-Anmeldung `npm.cmd run family:cloud -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --admin`. Die erstmalige Freigabe setzt eine leere Datenbank voraus. Bestätige danach am Gerät die Freigabe und prüfe die Vorschau. Die Voreinstellung überträgt keine privaten Artikel.
3. Lade weitere Geräte per QR ein. Prüfe Projekt und Prüfwert auf beiden Geräten. Lass **Nur lesen** ausgewählt, solange niemand Änderungen vornehmen soll. Unter **Geräte verwalten** lässt sich die Rolle anpassen. Vergleiche die ID vor einem Entzug mit **Eigene Geräte-ID** am betreffenden Gerät. Eine neue Kopplung erfordert nach dem Trennen eine neue Einladung.
4. Über **Private Liste verwenden** wechselst du die Ansicht. Eine bestehende Verbindung läuft weiter. Sichere bei Bedarf die bestätigte Liste separat. Bei Trennung oder Reset können lokale Entwürfe verloren gehen. Widerrufe beim Offline-Trennen auch die alte Gerätefreigabe. Bereits exportierte Kopien bleiben erhalten.

Bei Verlust des Admin-Geräts auf einem neuen Gerät die Web-Konfiguration laden und die neue ID anzeigen lassen. Der Projektinhaber ermittelt die bisherige ID in Firestore unter `config/family.adminUid` und startet `npm.cmd run family:cloud -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --recover`. Alte und neue ID sorgfältig prüfen. Nach den Bestätigungen `ADMIN` und `RECOVER` verliert das alte Gerät seine Berechtigung. Der gemeinsame Bestand bleibt erhalten. Diesen Ablauf vor dem Einsatz mit echten Daten in einer isolierten Installation erproben.

Der lokale Test `node --test backends/firebase/regular.test.mjs` benötigt nach `npm.cmd run build` die Backend-Abhängigkeiten und Edge. Er fängt alle externen Anfragen ab und prüft Demo, ungültige Konfiguration und Abbruch vor der Anmeldung.

## In drei Schritten zur Vorschau

1. Im HomeWally-Verzeichnis ein Terminal öffnen. Node.js ab Version 22 mit npm genügt. Für die Vorschau brauchst du weder Java noch Firebase-Login, Schlüssel oder zusätzliche npm-Pakete.
2. Unter Windows `npm.cmd run backend:setup` starten. Unter macOS oder Linux `npm run backend:setup` verwenden. Für Englisch ` -- --lang en` anhängen.
3. Ein Beispiel auswählen. Als Projekt-ID `demo-homewally-pilot` und als Region `europe-west3` eingeben. Nur diese beiden Beispielwerte werden akzeptiert. Keine persönlichen Zugangsdaten eingeben.

Der Assistent zeigt die noch fehlenden Schritte in ihrer Reihenfolge. Nach der Vorschau endet das Programm. Ein erneuter Start beginnt mit frischen Beispieldaten.

## Beispiele ohne Dialog

```powershell
npm.cmd run backend:setup -- --scenario empty --project demo-homewally-pilot --region europe-west3
npm.cmd run backend:setup -- --scenario resume --project demo-homewally-pilot --region europe-west3
npm.cmd run backend:setup -- --scenario ready --project demo-homewally-pilot --region europe-west3
```

| Beispiel | Erwartetes Ergebnis |
|---|---|
| `empty` | Sieben Schritte von der Webregistrierung bis zum ersten Admin-Gerät |
| `resume` | Web-App, anonyme Anmeldung und gesperrte Datenbank sind vorhanden. Vier Schritte fehlen. |
| `ready` | Kein weiterer Schritt, kein zweiter Admin |
| `foreign` | Projekt wird bereits anderweitig verwendet. Ein separates Projekt wählen. |
| `rules` | Unbekannte Regeln. Bestehende Regeln unverändert lassen. |
| `location` | Standort der vorhandenen Datenbank weicht ab. Projektwahl prüfen. |
| `permissions` | Berechtigung als Projektinhaber fehlt. |
| `incompatible` | Vorlagenversion passt nicht. |
| `unsafe` | Simulierter Zugriffstest fehlgeschlagen. Kein Gerät koppeln. |

`npm.cmd run backend:setup -- --help` zeigt die Optionen. Ohne interaktives Terminal sind Projekt-ID und Region Pflicht. Exitcode 0 steht für eine erfolgreiche Vorschau oder Hilfe, 1 für Eingabefehler und 2 für eine gesperrte Vorschau.

## Was wird tatsächlich getestet?

Im Modus `--scenario` bewertet der Assistent vordefinierte Zustände. Für einen echten lokalen Regeltest mit drei simulierten Geräten gibt es den separaten [Emulatortest](../backends/firebase/README.md). Der Assistent startet ihn nicht automatisch. Die spätere Einrichtung echter Familienprojekte, Kosten, Rollen und Wiederherstellung beschreibt das [Backend-Konzept](../specs/backend.md).

## Lokale Vorlage und geprüfte Einrichtung

Die bisherigen Beispiele bleiben unverändert. Mit `--local` prüft der Assistent stattdessen den Ordner `backends/firebase/.family-local/` und auf Wunsch die laufenden Emulatoren. Er akzeptiert ausschließlich `demo-homewally-pilot` und `europe-west3`. Die Region ist eine Vorgabe der Vorlage. Der Emulator läuft auf deinem Computer.

### 1. Dateien prüfen und vorbereiten

Im Repository-Stamm mit Node.js ab 22 ausführen. Für Englisch jeweils `--lang en` ergänzen.

```powershell
npm.cmd run backend:setup -- --local plan --project demo-homewally-pilot --region europe-west3
npm.cmd run backend:setup -- --local prepare --project demo-homewally-pilot --region europe-west3
```

`plan` liest nur. `prepare` prüft vor jedem Schritt erneut und ergänzt fehlende Dateien. Die Reihenfolge ist Versionsmanifest, Firestore-Regeln, Indexdefinition und zuletzt die startfähige Emulator-Konfiguration. Der Einkaufspilot benötigt keine zusammengesetzten Indexe. Der Zielordner ist von Git ausgeschlossen. Für die atomare Dateierstellung muss das Dateisystem harte Links im Projektordner unterstützen.

### 2. Den laufenden Emulator prüfen

Die [Voraussetzungen für den Emulator](../backends/firebase/README.md#ausführen) installieren. In einem Terminal `npm.cmd run family:emulators` starten. In einem zweiten Terminal die Prüfung starten.

```powershell
npm.cmd run backend:setup -- --local check --project demo-homewally-pilot --region europe-west3
```

Die Prüfung vergleicht die geladenen Regeln mit der Vorlage, liest die lokalen Auth-Konten und prüft die obersten Firestore-Sammlungen sowie eine vorhandene Familienkonfiguration und Admin-Zuordnung. Sie meldet kurz ein anonymes Testgerät an. Lesen der Einkaufszeile und Selbstfreigabe als Admin müssen mit `PERMISSION_DENIED` scheitern. Diese Ablehnung ist im Test erwünscht. Danach wird das Testkonto wieder gelöscht.

### 3. Gerät freigeben oder nach Abbruch fortfahren

Über die [lokale App](../backends/firebase/README.md#familienverbindung-in-den-einstellungen-testen) das erste Testgerät einrichten. `npm.cmd run family:owner` fragt die Geräte-ID ab und wiederholt die Bestands- und Zugriffsprüfung vor der Freigabe. Für Englisch `npm.cmd run family:owner -- --en` verwenden. Die Freigabe schreibt Geräte- und Konfigurationsdokument gemeinsam.

- **Abbruch während der Dateierstellung** – `plan` und `prepare` wiederholen. Bereits geprüfte Dateien werden nicht neu geschrieben.
- **Unklare Antwort beim Anlegen des Admins** – bei weiterhin laufendem Emulator `check` wiederholen. Dieselbe Geräte-ID wird als eingerichtet erkannt. Eine andere ID ersetzt den Admin nicht.
- **Unbekannte Dateien, Lücken oder abweichende Version** – der Assistent bricht ab. Vor Änderungen den Bestand sichern und mit der passenden Vorlage vergleichen. Es erfolgt kein automatisches Löschen oder Überschreiben.
- **Emulator komplett beendet** – die Vorlagendateien bleiben bestehen. Ohne eigenen Emulator-Export sind die Testkonten und Daten flüchtig. Bei einem neuen Emulator mit leerem Bestand ein frisches Browserprofil verwenden.

`npm.cmd run test:family:setup` prüft die Unterbrechungen und die Admin-Einrichtung in einem isolierten Emulatorlauf. Vorher andere Testemulatoren beenden. Es gibt keinen Zugriff auf ein Google-Cloud-Projekt, keine Änderung an Hosting oder Abrechnung und keine Prüfung echter Cloud-Berechtigungen.

## Cloud-Bestand lokal prüfen

Mit `--cloud-sim` bewertet der Assistent simulierte Antworten der Verwaltungsdienste. Dafür genügt Node.js ab 22. Kein Google-Login, kein Schlüssel, kein Emulator und keine Projektdateien im Zielordner erforderlich. Verwende nur die vorgegebenen Beispielwerte.

```powershell
npm.cmd run backend:setup -- --cloud-sim match --project demo-homewally-pilot --region europe-west3
npm.cmd run backend:setup -- --cloud-sim foreign --project demo-homewally-pilot --region europe-west3 --lang en
```

Der erste Aufruf meldet passende Metadaten. Der zweite stoppt absichtlich bei einer zusätzlichen App auf der zweiten Ergebnisseite. Er endet mit Code 2. Die Anzeigen nennen nur geprüfte Bereiche und gegebenenfalls den Grund für den Stopp. Der Assistent führt keinen Einrichtungsschritt aus.

| Beispiel | Erwartung |
|---|---|
| `empty` | Im Prüfumfang fehlen App und Datenbank. |
| `resume` | App und anonyme Anmeldung sind vorhanden. Die Datenbank fehlt. |
| `match` | Die geprüften Metadaten entsprechen der Vorlage v1. |
| `billing`, `permissions` | Verknüpfte Abrechnung oder fehlendes Leserecht. |
| `foreign`, `auth` | Weitere App oder zusätzlicher Anmeldeanbieter. |
| `location`, `rules`, `indexes` | Unpassender Standort, abweichende Regeln oder zusätzliche Indexe. |
| `data`, `incompatible` | Fremde Sammlung oder unpassendes Schema. |
| `incomplete`, `quota` | Nicht erreichbare Datenbankregion oder erschöpftes Kontingent. |

Exitcode 0 bedeutet, dass die Bewertung abgeschlossen ist. Er erlaubt keine automatische Einrichtung. Code 1 kennzeichnet Eingabefehler, Code 2 einen Prüfstopp. Die [Spezifikation](../specs/backend.md#phase-5b--bestandsprüfung-mit-simulierten-cloud-antworten) beschreibt die Grenzen und die spätere Prüfung eines isolierten Testprojekts.

## Firebase-Projekt lesend prüfen

Der Modus `--cloud-read` fragt ein echtes Projekt ab. Für einen Versuch ohne Cloud-Verbindung stattdessen [die Simulation](#cloud-bestand-lokal-prüfen) wählen.

1. Ein separates Testprojekt im Spark-Tarif verwenden. In der Firebase-Konsole Projekt-ID und numerische Projektnummer abgleichen. Der Anzeigename genügt nicht.
2. Im Repository-Stamm mit Node.js ab 22 das Backend-Paket installieren und die lokale Standardanmeldung der Firebase-CLI prüfen. Unter Windows PowerShell die folgenden Befehle verwenden.

```powershell
npm.cmd ci --prefix backends/firebase --ignore-scripts
backends/firebase/node_modules/.bin/firebase.cmd login
backends/firebase/node_modules/.bin/firebase.cmd projects:list
```

3. Die beiden Beispielwerte im nächsten Befehl ersetzen. `europe-west3` ist die erwartete Region. Der Befehl legt dort keine Datenbank an.

```powershell
npm.cmd run backend:setup -- --cloud-read --project PROJEKT_ID --number PROJEKTNUMMER --region europe-west3
```

Ohne `--app-id` erwartet der Assistent eine leere App-Liste. Bei einer bereits angelegten HomeWally-Web-App die unabhängig geprüfte App-ID mit `--app-id APP_ID` angeben. Für Englisch `--lang en` ergänzen. Keine Tokens, Schlüssel oder Dienstkontodateien übergeben.

**Ergebnis lesen** · Code 0 bedeutet, dass die abgefragten Metadaten bewertet werden konnten. Das Ergebnis kann auch ein Zwischenstand sein. Code 1 weist auf einen ungültigen Aufruf hin. Code 2 stoppt die Prüfung, etwa bei einer abweichenden Projektidentität, fehlenden Berechtigungen oder einer deaktivierten API. Nach einem Stopp bleiben spätere Bereiche ungeprüft. Insbesondere belegt eine deaktivierte Firestore-API keine leere Datenbank. Wenn die API gerade aktiviert wurde und noch `SERVICE_DISABLED` erscheint, den Dienststatus prüfen und die Leseprüfung nach kurzer Wartezeit wiederholen. Die [Live-Prüfung im leeren Testprojekt](../specs/backend.md#phase-5b--live-prüfung-des-leeren-testprojekts) zeigt den Unterschied zwischen einer aktivierten API und einer eingerichteten Datenbank.

Das Werkzeug ändert keine Projektressource und aktiviert keine Dienste. Die lokale Firebase-Anmeldung kann mehr Rechte besitzen, als für diese Prüfung erforderlich sind. Die Abfragen nutzen die [festgelegten Leseoperationen](../specs/backend.md#phase-5b--lesender-rest-adapter).

Im [geprüften Spark-Testprojekt](../specs/backend.md#phase-5c--testbackend-in-frankfurt) meldet die Prüfung nach der Testbereinigung eine unvollständige Einrichtung. Wenn Web-App, anonyme Anmeldung, Datenbank und Regeln bestätigt sind und die Datenbank leer ist, fehlt noch die erste Gerätefreigabe durch den Projektinhaber. Die lesende Prüfung legt keinen Administrator an.

## Erstes Gerät im privaten Cloud-Test

Der Test verwendet echte Firebase-Dienste und ausschließlich Beispieldaten. Voraussetzung ist ein separates geprüftes Spark-Projekt mit genau einer Web-App, anonymer Anmeldung, der Firestore-Standarddatenbank in Frankfurt und den [Pilotregeln v1](../backends/firebase/firestore.rules). Installiere die Abhängigkeiten im Projektstamm und in `backends/firebase` und verwende die lokale Firebase-CLI-Anmeldung aus der [Bestandsprüfung](#firebase-projekt-lesend-prüfen).

1. Ersetze die Platzhalter durch die drei Kennungen aus den Firebase-Projekteinstellungen. Im Projektstamm unter Windows öffnet dieser Befehl ein separates Edge-Profil.

   ```powershell
   npm.cmd run family:cloud -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --edge
   ```

   Ohne `--edge` kannst du die Seite unter `http://127.0.0.1:5198/` im gewünschten Browserprofil öffnen. Verwende für jedes Projekt ein eigenes Profil. Nur der lokale Rechner hat Zugriff. Der Emulator auf Port 5197 bleibt getrennt.

2. Unter **Einstellungen → Familie → Familienverbindung** die Projekt-ID eingeben, **Projekt prüfen** wählen und den angezeigten Namen mit der Firebase-Konsole vergleichen. **Gerät einrichten** legt ein anonymes Konto an. Die Geräte-ID erscheint vor der Freigabe. Die private Einkaufsliste bleibt lokal.
3. Nur bei der Ersteinrichtung in einem zweiten Terminal im Projektstamm den folgenden Befehl ausführen.

   ```powershell
   npm.cmd run family:cloud -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --admin
   ```

   Die Geräte-ID direkt vom eigenen Gerät übernehmen, Projekt und ID kontrollieren und mit `ADMIN` bestätigen. Bei `occupied` keine Dokumente entfernen. Ein vorhandener Haushalt wird nicht überschrieben. Bei `inventory` die lesende Prüfung mit `--app-id` ausführen und den gemeldeten Bereich prüfen.

4. **Freigabe prüfen** wählen. Nach dem Neustart mit demselben Befehl aus Schritt 1 sollte wieder die Adminrolle erscheinen. Bei fehlender Sitzung, abweichender Projekt-ID oder Web-App die ursprüngliche Konfiguration und das Browserprofil prüfen. Keinen weiteren Admin anlegen.

**Profil erhalten** · Das Windows-Testprofil liegt in `%LOCALAPPDATA%\HomeWally\SyncTest-Edge`. Die Sitzung gehört zum Profil und zur lokalen Adresse. Das Profil enthält Anmeldedaten. Es gehört weder in Git noch in ein geteiltes Backup. Keine fremden Entwicklungsserver unter derselben Adresse im Testprofil öffnen. Das Löschen der Websitedaten oder Trennen des einzigen Admin-Geräts kann den Zugang kosten. Eine Wiederherstellung durch den Projektinhaber ist für die Cloud noch offen.

## Zweites Gerät per QR koppeln

Der private Test läuft auf zwei getrennten Browserprofilen. Beide lokalen Server binden sich ausschließlich an `127.0.0.1`. Das zweite Gerät braucht eine lokale HomeWally-Installation aus dem Repository mit den Abhängigkeiten im Stamm und unter `backends/firebase`. Eine Anmeldung bei der Firebase-CLI ist dort nicht nötig.

1. Starte das [Admin-Profil](#erstes-gerät-im-privaten-cloud-test). Wähle **Einstellungen → Familie → Familienverbindung → Gerät einladen**. Zeige den QR-Code nur dem gewünschten Gerät. Die Einladung ist einmalig und gilt höchstens zehn Minuten.
2. Starte das zweite Profil in einem eigenen Terminal mit `npm.cmd run family:guest -- --edge`. Ohne `--edge` öffnest du die lokale Adresse `http://127.0.0.1:5199/` im gewünschten Browser. Das Windows-Testprofil liegt in `%LOCALAPPDATA%\HomeWally\SyncGuest-Edge`.
3. Wähle dort unter **Familienverbindung** die Kamera oder öffne die Einladung als PNG. Auf demselben Bildschirm kannst du das QR-Bild beim Admin herunterladen und im zweiten Profil öffnen. Lösche die PNG nach dem Test. Prüfe die Projekt-ID am Admin-Gerät und bestätige erst dann die Anfrage.
4. Wähle am Admin-Gerät **Anfrage prüfen**. Vergleiche alle zehn Zeichen auf beiden Geräten. Bei einer Abweichung die Einladung zurückziehen. Bei Übereinstimmung die Rolle wählen und freigeben. Voreingestellt ist **Nur lesen**.
5. Bestätige den übereinstimmenden Prüfwert auch auf dem zweiten Gerät. Nach einem Neustart während der Freigabe mit **Freigabe prüfen** den Prüfwert erneut anzeigen. Erst danach die Vorschau des Erstabgleichs öffnen. Die Kopplung überträgt keine privaten Einkaufsartikel.

Zum erneuten Öffnen eines gekoppelten Profils genügt derselbe Startbefehl. Eine abgelaufene oder zurückgezogene Einladung erfordert einen neuen QR-Code. Ein anderes Projekt braucht ein eigenes Profil. Die Geräteprofile enthalten Anmeldedaten und gehören nicht ins Repository.

Der lokale Test `npm.cmd run test:family:camera` nutzt Edge mit simuliertem Kamerastream und blockiert externen Netzwerkverkehr. Die Emulator-Tests `npm.cmd run test:family` und `npm.cmd run test:family:settings` jeweils separat ausführen, da beide mit einem eigenen ersten Admin-Gerät starten.

## Privater Plattformtest mit PWA und Android

Für diese Testversionen werden die Abhängigkeiten im Projektstamm und in `backends/firebase` benötigt. Verwende ein eigenes Spark-Testprojekt mit synthetischen Daten. Die öffentliche Website, die Demo und die Play-Version nehmen an diesem Test nicht teil.

### Windows und Edge als Admin

Im Projektstamm die PWA bauen und die drei Kennungen aus der Firebase-Konsole einsetzen.

```powershell
npm.cmd run build:family:pwa
npm.cmd run family:pwa -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --edge
```

Der Server prüft das Projekt über die lokale CLI-Anmeldung. Er verwendet dieselbe Adresse und dasselbe Edge-Profil wie der [erste Admin](#erstes-gerät-im-privaten-cloud-test). Vorher den Entwicklungsserver auf Port 5198 und das Testprofil schließen. Für die Installation gegebenenfalls den Server ohne `--edge` starten und in Edge im vorgesehenen Profil `http://127.0.0.1:5198/` als App „HomeWally Sync Test“ installieren. Der Start mit `--edge` öffnet das Testprofil im App-Fenster. Den lokalen Server während des Tests laufen lassen, auch wenn bereits ein App-Symbol vorhanden ist.

### Android als zweites Gerät

Voraussetzungen sind JDK 21, das Android-SDK mit Plattform 36, Build-Tools 35.0.0 und Platform-Tools. Die Variablen `JAVA_HOME` und `ANDROID_HOME` auf die Installationen setzen. Einmalig mit `npm.cmd run wakeword:fetch` die Android-Sprachressourcen bereitstellen, falls sie fehlen.

```powershell
npm.cmd run family:apk
adb -d install -r node_modules/.cache/HomeWally-Sync-Test.apk
```

Das Skript baut ein eigenes Debug-Paket `io.github.indigodev.homewally.synctest` mit eigener Datenhaltung. Für Updates denselben Debug-Schlüssel behalten. Bei einer Signaturabweichung die App nicht unüberlegt deinstallieren, da die Gerätebindung verloren geht. Der Build nutzt ein separates Arbeitsverzeichnis unter `node_modules/.cache/hw-*`. Die reguläre HomeWally-App bleibt installiert.

Auf Android „HomeWally Sync Test“ starten, **Einstellungen → Familie → Familienverbindung** öffnen und die [QR-Kopplung](#zweites-gerät-per-qr-koppeln) durchführen. Auf dem Handy ist kein lokaler Server nötig. Für einen Test in beide Richtungen am Admin-Gerät **Bearbeiten** freigeben. Auf beiden Geräten die Vorschau ohne Übernahme privater Artikel bestätigen. Prüfen, dass jeweils die Familienliste aktiv ist. Nach der Kopplung sind weder USB noch ADB zum Abgleichen erforderlich.

Zum Wiederholen mit leerer Testliste in der PWA Milch hinzufügen, auf Android Brot hinzufügen und die Milchmenge erhöhen. Brot auf dem PC und Milch auf dem Handy abhaken. Jede Änderung zuerst auf dem anderen Gerät prüfen. Beide Listen sollen danach leer sein. Die Mitgliedschaft bleibt auch nach dem Abhaken bestehen.
