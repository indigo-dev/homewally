# Eigenes Familien-Backend einrichten & betreiben

Mit HomeWally bleibt dein Haushalt standardmäßig **100 % lokal**. Wenn du deine aktiven Familien-Wapps zwischen mehreren Geräten (Wand-Tablet, Smartphone, PWA, Android) abgleichen möchtest, verbindest du die App direkt mit einem **eigenen Firebase-Projekt im kostenlosen Spark-Tarif**. Es gibt keine zentrale HomeWally-Datenbank und kein HomeWally-Konto.

Diese Anleitung führt dich **vom komplett leeren Firebase-Projekt bis zur Kopplung von zwei Geräten**, inklusive **Geräteverwaltung**, **Admin-Wiederherstellung**, **Regel-Upgrade**, **Bereinigung alter Löschmarkierungen (Epochen-Verdichtung)**, **Kosten- und Datenschutzhinweisen**, **Umzug** und **vollständigem Rückbau**.

> **Neu bei HomeWally?** Das Zusammenspiel von Wand-Tablet und Handys erklärt [So funktioniert HomeWally zu Hause](GETTING_STARTED.de.md).

---

## Schnellstart: Vom leeren Projekt zu zwei gekoppelten Geräten

### Voraussetzungen

- **Node.js ab Version 22** mit `npm` (für die lokale Einrichtung über die Kommandozeile; im Alltag auf den Familiengeräten nicht nötig).
- Ein **Google-Konto** als Projektinhaber (nur für Einrichtung, Upgrades, Wiederherstellung und Rückbau).
- Ein **eigenes, leeres Firebase-Projekt** im kostenlosen **Spark-Tarif** (niemals ein bestehendes Projekt mit anderen Apps oder Daten verwenden; kein Abrechnungskonto verknüpfen).
- **HTTPS** für die Web-App / PWA oder die reguläre Android-App. Die öffentliche Demo bleibt immer getrennt.
- **Keine Dienstkontodateien (`serviceAccountKey.json`)** erzeugen oder weitergeben.

### Schritt 1 · Leeres Spark-Projekt anlegen

1. Öffne die [Firebase Console](https://console.firebase.google.com/) und wähle **Projekt hinzufügen**.
2. Vergib einen Namen (z. B. `familie-einkauf`), deaktiviere optional Google Analytics und erstelle das Projekt im kostenlosen **Spark-Tarif** (kein Abrechnungskonto verknüpfen).
3. Klicke oben links neben **Projektübersicht** auf das Zahnrad (**⚙**) → **Projekteinstellungen → Allgemein** und notiere die **Projekt-ID** (z. B. `familie-einkauf-12345`) und die numerische **Projektnummer** (z. B. `987654321012`). Der Anzeigename genügt nicht.

### Schritt 2 · Backend-Werkzeuge installieren & anmelden

Im HomeWally-Verzeichnis in PowerShell (unter macOS/Linux `npm` statt `npm.cmd`):

```powershell
npm.cmd ci --prefix backends/firebase --ignore-scripts
backends/firebase/node_modules/.bin/firebase.cmd login
```

### Schritt 3 · Bestand prüfen & Änderungsvorschau ansehen (lesend)

Ersetze `PROJEKT_ID` und `PROJEKTNUMMER` durch deine Werte. Die Region der Vorlage ist Frankfurt (`europe-west3`). Dieser Befehl verändert **nichts**:

```powershell
npm.cmd run backend:setup -- --cloud-plan --project PROJEKT_ID --number PROJEKTNUMMER --region europe-west3
```

Für Englisch hänge `--lang en` an. Der Assistent prüft Projektidentität, Spark-Tarif (keine Abrechnung verknüpft), Leserechte, Apps, Anmeldeverfahren, Datenbank, Regeln, Indexe und Sammlungen und listet genau die noch fehlenden Schritte auf. Bei fremden Apps, unbekannten Regeln, verknüpfter Abrechnung oder fremden Sammlungen stoppt er sofort.

### Schritt 4 · Projekt einrichten & Web-Konfiguration speichern

```powershell
npm.cmd run backend:setup -- --cloud-apply --project PROJEKT_ID --number PROJEKTNUMMER --region europe-west3 --config-out homewally-web-config.json
```

Prüfe die angezeigten Schritte und bestätige mit `APPLY`. Der Assistent führt der Reihe nach nur fehlende Schritte aus:

1. Aktiviert benötigte Google-APIs (`firestore`, `firebaserules`, `identitytoolkit`) – ohne Tarifwechsel.
2. Registriert die Web-App **HomeWally**.
3. Aktiviert die **anonyme Geräteanmeldung** (ohne automatische 30-Tage-Löschung).
   - *Hinweis im Spark-Tarif:* Falls Firebase die erstmalige Aktivierung von Authentication nur über die Konsole erlaubt, hält der Assistent sauber an und nennt genau diesen Schritt (**Firebase Console → Authentication → Erste Schritte → Anonym aktivieren**) inklusive fertigem Fortsetzungsbefehl. **Ignoriere dabei das Banner „Über Google anmelden wird empfohlen …“** und aktiviere **keine** weiteren Anmeldeanbieter – HomeWally blockiert fremde Anbieter bewusst als Sicherheitsprüfung (`providers`). Starte danach einfach den angezeigten Fortsetzungsbefehl erneut – bereits fertige Schritte werden übersprungen.
4. Legt die Firestore-Standarddatenbank (Native) in **Frankfurt (`europe-west3`)** an.
5. Stellt sofort die geprüften, versionierten **Sicherheitsregeln** bereit (zu keinem Zeitpunkt öffentlich lesbar).
6. Führt den automatischen **Zugriffstest** mit einem temporären anonymen Testkonto aus (Lesen und Selbstfreigabe müssen mit `PERMISSION_DENIED` scheitern; das Testkonto wird danach wieder gelöscht).
7. Schreibt die öffentliche 3-Feld-Datei `homewally-web-config.json` (`projectId`, `appId`, `apiKey` – **keine** geheimen Schlüssel).

> **Wichtig:** `homewally-web-config.json` gehört nicht in Git. Nach dem Einrichten des ersten Geräts kannst du die lokale Datei wieder löschen.

### Schritt 5 · Erstes Admin-Gerät verbinden

> **Empfehlung zur Rollenwahl:** Richte als **Admin-Gerät** ein **persönliches Gerät** (z. B. dein Smartphone oder deinen PC) ein – nicht das gemeinsam genutzte Wand-Tablet. Das Wand-Tablet koppelst du in Schritt 6 einfach als normales Gerät mit der Rolle **Bearbeiten**, damit niemand versehentlich Geräte verwaltet oder entzieht. Falls du die Admin-Rolle später wechseln möchtest, geht das jederzeit über [Admin-Wiederherstellung (`--cloud-recover`)](#admin-wiederherstellung-bei-geräteverlust).

Welche Rolle zu welchem Gerät passt, zeigt die [Rollenübersicht](GETTING_STARTED.de.md#welches-gerät-bekommt-welche-rolle).

> **Daten vorher umziehen:** Der gemeinsame Stand beginnt mit den Daten des Admin-Geräts. Weitere Geräte ersetzen beim Beitritt ihre Einträge. Wird HomeWally bereits auf dem Tablet genutzt, exportiere dort zuerst eine Sicherung und importiere sie auf dem künftigen Admin-Gerät.

1. Öffne HomeWally auf deinem persönlichen Hauptgerät unter **Einstellungen → Daten → Familienverbindung**.
2. Wähle auf der Karte **Erstes Gerät einrichten** die gespeicherte Datei `homewally-web-config.json`. Ist das Admin-Gerät ein Handy, übertrage die Datei vorher vom PC dorthin.
3. Prüfe die angezeigte **Projekt-ID** sowie die **Datenschutz- & Kostenhinweise** und tippe auf **Gerät anmelden & ID erzeugen**.
4. Kopiere die angezeigte **Geräte-ID** (Knopf **ID kopieren**) und gib das Gerät im Terminal frei:

```powershell
npm.cmd run backend:setup -- --cloud-admin --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3
```

5. Vergleiche Projekt und Geräte-ID und bestätige mit `ADMIN`.
6. Tippe in HomeWally auf **Freigabe prüfen** und bestätige den **Erstabgleich** (standardmäßig bleiben alle privaten Artikel privat; du wählst einzeln aus, falls etwas übernommen werden soll).

### Schritt 6 · Zweites Gerät per QR koppeln

Für das zweite Gerät (z. B. Wand-Tablet oder Smartphone) sind **weder Node.js noch eine Firebase-Anmeldung** erforderlich:

1. Am Admin-Gerät unter **Einstellungen → Daten → Familienverbindung → Gerät einladen** wählen. Der QR-Code ist einmalig und 10 Minuten gültig.
2. Am zweiten Gerät entweder direkt im ersten Schritt des Einrichtungs-Assistenten **Einer Familie beitreten** wählen oder unter **Einstellungen → Daten → Familienverbindung** **QR-Code scannen** (oder **Einladung als PNG wählen**) tippen.
3. Projekt-ID sowie Datenschutz-/Kostenhinweis prüfen (falls lokal bereits Daten vorhanden sind, optional mit einem Klick vorab sichern – beim Beitritt wird sauber der gemeinsame Familienstand übernommen) und **Bestätigen & Zugriff anfragen** tippen.
4. Am Admin-Gerät **Anfrage prüfen** tippen und den **10-stelligen Prüfwert** Zeichen für Zeichen auf beiden Geräten vergleichen. Bei Abweichung sofort **Einladung zurückziehen**.
5. Rolle wählen (**Nur lesen** als Standard, für das Wand-Tablet **Bearbeiten**) und **Prüfwert stimmt – freigeben** wählen.
6. Am zweiten Gerät **Prüfwert stimmt – verbinden** tippen und den Erstabgleich bestätigen.

---

## Familienverbindung im regulären Build

Voraussetzung ist ein eigenes vorbereitetes Firebase-Projekt mit anonymer Anmeldung, passender Web-App und aktueller [Regelvorlage](../backends/firebase/firestore.rules). Die Web-App braucht HTTPS; die Demo bleibt immer getrennt.

1. Öffne **Einstellungen → Daten → Familienverbindung → Erstes Gerät einrichten** und lade die 3-Feld-Datei `homewally-web-config.json` (`projectId`, `appId`, `apiKey`). Verwende niemals eine Dienstkontodatei.
2. Vergleiche die Geräte-ID mit dem Gerät in deiner Hand und gib sie mit `npm.cmd run backend:setup -- --cloud-admin --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3` (alternativ `npm.cmd run family:cloud -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --admin`) frei.
3. Lade weitere Geräte per QR ein. Vergleiche Projekt-ID und 10-stelligen Prüfwert auf beiden Geräten. Unter **Geräte verwalten** kann der Admin Rollen ändern (**Nur lesen** / **Bearbeiten**) oder Geräte nach Bestätigung entziehen.
4. Nach dem Verbinden ist die gemeinsame Familienliste direkt aktiv. Unter **Geräte-ID, Diagnose & Datenschutz** siehst du Epoche, aktive Artikel und Löschmarkierungen; über **Verbindung trennen** kehrst du jederzeit zur unveränderten privaten Liste zurück.

---

## Admin-Wiederherstellung bei Geräteverlust

Geht das einzige Admin-Gerät verloren (Defekt, gelöschtes Browserprofil, Neuinstallation), bleibt der **Google-Projektinhaber** die letzte Vertrauensinstanz:

1. Auf einem neuen Gerät in HomeWally **Einstellungen → Daten → Familienverbindung → Erstes Gerät einrichten** öffnen, `homewally-web-config.json` laden (oder Web-Konfiguration aus den Firebase-Projekteinstellungen als 3-Feld-JSON bereitstellen), **Gerät anmelden & ID erzeugen** tippen und die **neue Geräte-ID** kopieren.
2. Am Rechner mit Firebase-CLI-Anmeldung ausführen:

```powershell
npm.cmd run backend:setup -- --cloud-recover --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3
```

*(Alternativ weiterhin `npm.cmd run family:cloud -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --recover`.)*

3. Der Assistent liest und zeigt die aktuelle Admin-ID aus `config/family` an. Bestätige die alte ID, gib die neue Geräte-ID ein und bestätige nacheinander mit `ADMIN` und `RECOVER`.
4. Ein atomarer Commit mit Versionsvorbehalt erstellt das neue Admin-Gerät, sperrt das alte Admin-Gerät (alle alten Einladungen verfallen sofort) und aktualisiert `config/family.adminUid`. Alle geteilten Einkaufsdaten und gekoppelten Familiengeräte bleiben erhalten.
5. Am neuen Gerät **Freigabe prüfen** wählen.

---

## Versionierte Regeln & kontrolliertes Upgrade

HomeWally prüft jede Regelquelle per SHA-256-Prüfsumme. Unbekannte oder manuell geänderte Regeln werden **niemals** überschrieben.

Wenn eine neue HomeWally-Version eine aktualisierte, geprüfte Regelvorlage mitbringt (z. B. Upgrade auf `v1.10` für den Abgleich aller 24 Familien-Domains, neu dabei sind geteilte Kalender):

```powershell
# Vorschau (verändert nichts)
npm.cmd run backend:setup -- --cloud-upgrade --dry-run --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3

# Upgrade ausführen (Bestätigung mit UPGRADE)
npm.cmd run backend:setup -- --cloud-upgrade --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3
```

Nach dem Regel-Update prüft der Assistent automatisch erneut den Zugriffsschutz (`PERMISSION_DENIED` für ungekoppelte Geräte). Bestehende Einkaufsdaten und Gerätefreigaben bleiben vollständig erhalten.

---

## Umgang mit alten Löschmarkierungen (Epochen-Verdichtung)

Beim Abhaken eines Artikels schreibt HomeWally zunächst eine **Löschmarkierung (`state: 'removed'`)** statt das Dokument sofort physisch zu löschen. So erkennen Offline-Geräte Konflikte zuverlässig und beleben abgehakte Artikel nicht versehentlich wieder.

Über Monate können sich dadurch viele Löschmarkierungen ansammeln (sichtbar in HomeWally unter **Familienverbindung → Diagnose & Speicher**). Da Firestore beim Start alle Dokumente der aktuellen Epoche liest, bietet der Assistent eine **kontrollierte Epochen-Verdichtung**:

1. **Vorher:** HomeWally auf allen Familiengeräten aktualisieren. Offene Änderungen nimmt nur eine aktuelle App in die neue Epoche mit. Ältere Versionen vorher einmal online synchronisieren.
2. **Vorschau (lesend):**

```powershell
npm.cmd run backend:setup -- --cloud-compact --dry-run --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3
```

3. **Verdichtung ausführen (Bestätigung mit `COMPACT`):**

```powershell
npm.cmd run backend:setup -- --cloud-compact --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3
```

Ablauf:
- Kopiert ausschließlich **aktive Einträge** aller Bereiche in die neue Epoche (`epochs/{epoche+1}`).
- Aktualisiert `config/family.epoch` atomar mit Versionsvorbehalt. Durch die Firestore-Regeln sind Schreib- und Lesezugriffe auf die alte Epoche **sofort gesperrt**.
- Trägt Änderungen nach, die Geräte noch während des Kopierens gespeichert haben, und löscht erst danach die vorherige Epoche.
- Nach einem Abbruch denselben Befehl erneut ausführen. Der Assistent setzt an der richtigen Stelle fort.
- Gekoppelte Geräte melden **Neue Epoche im Projekt aktiv** und verbinden sich mit einem Tipp auf **Mit neuer Epoche verbinden** neu. Offene Änderungen kommen mit. Hat die Familie denselben Eintrag inzwischen geändert, erscheint ein Konflikt zur Auswahl.

---

## Kosten, Kontingente & Datenschutz

### Kosten & Spark-Kontingente (kein automatischer Tarifwechsel)

- HomeWally ist für den kostenlosen **Firebase Spark-Tarif** (ohne verknüpftes Abrechnungskonto) entworfen. Der Assistent bricht sofort ab, sobald eine Abrechnung verknüpft ist, und löst **niemals** ein Upgrade auf Blaze aus.
- Richtwerte der kostenlosen Firestore-Tageskontingente (Stand Firebase-Dokumentation, keine Garantie):
  - **50.000 Dokument-Lesevorgänge / Tag**
  - **20.000 Dokument-Schreibvorgänge / Tag**
  - **20.000 Dokument-Löschvorgänge / Tag**
  - **1 GiB Speicher**, **10 GiB ausgehender Transfer / Monat**
- **Verbrauch im Alltag:** Jede bestätigte Artikeländerung erzeugt 2 Schreibvorgänge (Artikel + Geräte-Cursor). Beim Start und bei erneuten Verbindungen liest der RAM-Cache den aktuellen Epochenbestand inkl. Löschmarkierungen. Bei vielen Löschmarkierungen hilft `--cloud-compact`. Wird ein Tageskontingent erreicht, arbeitet HomeWally offline weiter und zeigt den Status **Kontingent erreicht** an.

### Datenschutz & Sicherheitsgrenzen

- **Keine Ende-zu-Ende-Verschlüsselung:** Der Google-Projektinhaber und aktive Familiengeräte können alle synchronisierten Wapp-Daten im eigenen Projekt lesen.
- **Datenumfang:** Alle auf einem verbundenen Gerät aktiven Familien-Wapps synchronisieren automatisch denselben Familienstand (24 Domains: Einkaufsliste, Familienmitglieder ohne Foto-Avatare, Pinnwand, Mein Tag, eigene Termine inkl. Serien/Zeitzonen, Essensplan & eigene Rezepte, Geburtstage, Schule, Müllkalender, Vorrat, Putzplan, Erinnerungen, Haustiere, Gesundheit, WG, Spiele-Bestenlisten, Wetter-Orte, Abfahrten-Haltestellen, Studium, Timer-Sitzungen, Finanzen, Medikamente, Training und die Termine ausdrücklich geteilter Kalender) sowie anonyme Geräte-IDs und Rollen. **Immer lokal** bleiben Zyklus, Fotos & Foto-Avatare, App-Launcher, Erinnerungs-Schlummerzustände, Geräteeinstellungen, Links und Zugänge externer Kalender, Kaufhäufigkeiten und API-Schlüssel.
- **Gemeinsame Geräte & Kopien:** Auf einem entsperrten Wand-Tablet schützt die App nicht vor anderen Personen im Raum. Beim Entzug verliert ein Gerät den Serverzugriff; bereits geladene oder exportierte JSON-Kopien müssen lokal entfernt werden.
- **Datenschutzerklärung:** Die vollständige zweisprachige Erklärung liegt in [`public/privacy.html`](../public/privacy.html) (identisch zur gehosteten Fassung unter <https://indigo-dev.github.io/homewally/privacy.html>).

---

## Umzug & vollständiger Rückbau

### Umzug auf ein neues Projekt

1. Exportiere am aktuellen Gerät die bestätigte Liste über **Familienverbindung → Bestätigte Familienliste sichern**.
2. Richte das neue leere Spark-Projekt nach dem [Schnellstart](#schnellstart-vom-leeren-projekt-zu-zwei-gekoppelten-geräten) ein.
3. Trenne alte Geräte sauber (**Verbindung trennen**) und kopple sie mit dem neuen Projekt. Es werden niemals Daten automatisch zwischen zwei Projekten vermischt.

### Kontrollierter Rückbau (`--cloud-teardown`)

Der Rückbau sperrt **zuerst** alle Zugriffe (Deploy einer Alles-Verweigern-Regel), löscht dann gezielt nur bekannte HomeWally-Dokumente und Unterkollektionen (`epochs/{e}/shopping`, `epochs/{e}/cursors`, `epochs/{e}/domains/*/records`, `epochs/{e}/domainCursors`, `invites`, `devices`, `config/family`) und entfernt anschließend ausschließlich verifizierte anonyme Auth-Konten. **Das Firebase-/Google-Cloud-Projekt selbst wird niemals automatisch gelöscht.**

```powershell
# Vorschau (verändert nichts)
npm.cmd run backend:setup -- --cloud-teardown --dry-run --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3

# Rückbau ausführen (Bestätigung mit "TEARDOWN PROJEKT_ID")
npm.cmd run backend:setup -- --cloud-teardown --project PROJEKT_ID --number PROJEKTNUMMER --app-id WEB_APP_ID --region europe-west3
```

Falls das leere Google-Projekt danach ganz weg soll, lösche es manuell in der Firebase Console unter **Projekteinstellungen → Projekt löschen**.

---

## Fehlerhilfe (Troubleshooting)

| Meldung / Code | Ursache | Lösung |
|---|---|---|
| `disabled` (`SERVICE_DISABLED`) | Erforderliche Google-API im Projekt noch nicht aktiv | `--cloud-apply` aktiviert die benötigten APIs automatisch; kurz warten und bei Bedarf erneut ausführen. |
| `noAuth` / `manual-step-required` | Firebase Authentication im Spark-Projekt noch nicht initialisiert | In der Firebase Console **Authentication → Erste Schritte → Anonym aktivieren** (automatische Kontolöschung auslassen), dann `--cloud-apply` mit `--app-id` erneut starten. |
| `billing` | Abrechnungskonto ist mit dem Projekt verknüpft | Neues separates Projekt im kostenlosen Spark-Tarif ohne Abrechnungskonto verwenden. |
| `foreign` | Weitere Apps oder unbekannte Sammlungen im Projekt | Separates, leeres Projekt wählen. Beim Fortsetzen einer eigenen Einrichtung `--app-id` angeben. |
| `rules` | Unbekannte oder manuell veränderte Firestore-Regeln | Bestehende Regeln werden nie überschrieben. Für geprüfte ältere HomeWally-Regeln `--cloud-upgrade` nutzen. |
| `upgrade-required` | Epochen-Verdichtung auf älteren v1.0-Regeln versucht | Zuerst `--cloud-upgrade` ausführen, danach `--cloud-compact`. |
| `permissions` / `login` | Firebase-CLI nicht angemeldet oder fehlende Projektrechte | `backends/firebase/node_modules/.bin/firebase.cmd login` mit dem Projektinhaber-Konto ausführen. |
| `non-anonymous-auth` | Beim Rückbau wurden E-Mail-/Telefon-/OAuth-Konten gefunden | Rückbau stoppt zum Schutz fremder Konten; Projekt prüfen und manuell bereinigen. |
| `epoch-changed` in der App | Epochen-Verdichtung wurde durchgeführt | In HomeWally unter **Familienverbindung** auf **Mit neuer Epoche verbinden** tippen. |

---

## Lokale Simulation, Vorlagen & Entwicklertests

Die folgenden Modi laufen vollständig offline bzw. gegen lokale Emulatoren und erfordern kein echtes Cloud-Projekt.

### In drei Schritten zur Vorschau

1. Im HomeWally-Verzeichnis ein Terminal öffnen (Node.js ab 22 genügt, kein Login/Java nötig).
2. `npm.cmd run backend:setup` starten (`-- --lang en` für Englisch).
3. Beispiel auswählen, Projekt-ID `demo-homewally-pilot` und Region `europe-west3` eingeben.

### Beispiele ohne Dialog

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

### Lokale Vorlage und geprüfte Einrichtung

Mit `--local` prüft der Assistent den Ordner `backends/firebase/.family-local/` und laufende Emulatoren (ausschließlich `demo-homewally-pilot` / `europe-west3`):

```powershell
npm.cmd run backend:setup -- --local plan --project demo-homewally-pilot --region europe-west3
npm.cmd run backend:setup -- --local prepare --project demo-homewally-pilot --region europe-west3
npm.cmd run family:emulators
npm.cmd run backend:setup -- --local check --project demo-homewally-pilot --region europe-west3
```

Das erste Testgerät wird danach mit `npm.cmd run family:owner` freigegeben. Automatisierte Prüfung: `npm.cmd run test:family:setup`.

### Cloud-Bestand lokal prüfen

Mit `--cloud-sim` bewertet der Assistent 14 simulierte Cloud-Szenarien komplett offline:

```powershell
npm.cmd run backend:setup -- --cloud-sim match --project demo-homewally-pilot --region europe-west3
npm.cmd run backend:setup -- --cloud-sim foreign --project demo-homewally-pilot --region europe-west3 --lang en
```

### Firebase-Projekt lesend prüfen

Für eine rein lesende Prüfung ohne Planung oder Änderungen:

```powershell
npm.cmd run backend:setup -- --cloud-read --project PROJEKT_ID --number PROJEKTNUMMER --region europe-west3
```

Bei bereits registrierter HomeWally-Web-App `--app-id APP_ID` ergänzen. Code `0` = Bewertung abgeschlossen, `1` = Eingabefehler, `2` = Prüfstopp.

### Erstes Gerät im privaten Cloud-Test

Für isolierte Entwicklertests gegen ein eigenes Spark-Testprojekt (Loopback-Port 5198, separates Edge-Profil `%LOCALAPPDATA%\HomeWally\SyncTest-Edge`):

```powershell
npm.cmd run family:cloud -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --edge
npm.cmd run family:cloud -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --admin
```

### Zweites Gerät per QR koppeln

Zweites Testprofil ohne Firebase-CLI-Anmeldung auf Loopback-Port 5199:

```powershell
npm.cmd run family:guest -- --edge
```

### Privater Plattformtest mit PWA und Android

```powershell
npm.cmd run build:family:pwa
npm.cmd run family:pwa -- PROJEKT_ID PROJEKTNUMMER WEB_APP_ID --edge
npm.cmd run family:apk
adb -d install -r node_modules/.cache/HomeWally-Sync-Test.apk
```

Der reguläre HTTPS-Build-Test `node --test backends/firebase/regular.test.mjs` prüft Demo-Ausschluss, ungültige Konfigurationen und Abbruch vor Anmeldung ohne externe Anfragen.
