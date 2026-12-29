# HomeWally · Eigenes Familien-Backend

Stand 18.12.2026 · Meilenstein 2 umgesetzt · [Familienabgleich](family-sync.md) · [Plattformen](multiplatform.md) · [Roadmap](roadmap.md)

## Meilenstein 2 · Eigenes Backend (Assistent, Upgrade, Epochen und Rückbau)

Stand 18.12.2026 · [Anleitung](../docs/BACKENDS.md) · [Cloud-Lifecycle](../backends/firebase/cloud-ops.mjs) · [Assistent](../backends/firebase/setup.mjs) · [Tests](../scripts/cloud-ops.test.mjs)

Der Einrichtungs- und Betriebsweg vom leeren Spark-Projekt bis zu gekoppelten Geräten, Regel-Upgrades, Bereinigung alter Löschmarkierungen, Admin-Wiederherstellung und Rückbau ist vollständig in `npm run backend:setup` gebündelt:

- **Prüfung vor jeder Änderung (`--cloud-plan` / `--dry-run`):** Prüft Projekt-ID, Projektnummer, Spark-Tarif ohne Abrechnungskonto, Leserechte, Apps, Anmeldeverfahren, Datenbankregion (`europe-west3`), Regeln, Indexe/TTL, Sammlungen und Versionen und zeigt erst danach die genaue Schrittfolge sowie Spark-Kontingent- und Datenschutzhinweise an. Unbekannte Regeln, fremde Apps/Sammlungen oder verknüpfte Abrechnung stoppen den Lauf ohne Schreibzugriff.
- **Fortsetzbare Einrichtung (`--cloud-apply`):** Aktiviert fehlende Google-APIs (`firestore`, `firebaserules`, `identitytoolkit`), registriert die Web-App, aktiviert anonyme Anmeldung (bei Spark-Konsolenpflicht geordneter Hinweis mit Fortsetzungspunkt), legt die Standarddatenbank in `europe-west3` an, stellt unmittelbar die geprüften Regeln bereit, führt den automatischen Zugriffstest mit temporärem anonymen Testkonto durch (`PERMISSION_DENIED` für Lesen und Selbstfreigabe, anschließende Kontolöschung) und exportiert optional mit `--config-out` die sichere 3-Feld-Webkonfiguration (`projectId`, `appId`, `apiKey`, keine Geheimnisse).
- **Versionierte Regeln `v1.9` & Upgrade (`--cloud-upgrade`):** [`firestore.rules`](../backends/firebase/firestore.rules) bindet Lese- und Schreibzugriffe dynamisch an `config/family.epoch` (`match /epochs/{ep}/...` mit `ep == string(family().epoch)`) und unterstützt die automatische Synchronisierung aller **23 `SYNC_DOMAINS`** (`shopping` + 22 `EXTENDED_SYNC_DOMAINS` unter `epochs/{ep}/domains/{domain}/records/{id}` & `domainCursors/{uid}`). [`template.mjs`](../backends/firebase/template.mjs) klassifiziert aktive Regeln per SHA-256 (`current` `v1.9`, `upgradeable` für `v1.0`–`v1.8`, `locked`, `unknown`). `--cloud-upgrade` aktualisiert ausschließlich geprüfte Vorgängerversionen, überschreibt niemals fremde Regeln und prüft anschließend erneut den Zugriffsschutz.
- **Umgang mit alten Löschmarkierungen (`--cloud-compact`):** Übernimmt ausschließlich aktive Katalog- und benannte Artikel sauber in `epochs/{epoche+1}/shopping`, erhöht `config/family.epoch` atomar mit `updateTime`-Vorbedingung (sperrt die vorherige Epoche durch die Regeln sofort) und bereinigt alte Dokumente und Cursor. Die App zeigt Epoche, aktive Artikel und Löschmarkierungen unter **Familienverbindung → Diagnose & Speicher** an und bietet bei Epochenwechsel **Mit neuer Epoche verbinden**.
- **Admin-Wiederherstellung (`--cloud-recover`) & Erstfreigabe (`--cloud-admin`):** Liest `config/family.adminUid` vorab aus, prüft die neue anonyme Geräte-ID, sperrt den bisherigen Admin atomar mit Versionsvorbehalt und erhält den gesamten Bestand (auch nach Epochenwechseln).
- **Kontrollierter Rückbau (`--cloud-teardown`):** Sperrt zuerst den Datenbankzugriff per Alles-Verweigern-Regel, löscht danach gezielt nur bekannte HomeWally-Dokumente und Unterkollektionen (`epochs/{e}/shopping`, `epochs/{e}/cursors`, `invites`, `devices`, `config/family`) und entfernt anschließend ausschließlich verifizierte anonyme Auth-Konten (stoppt bei nicht-anonymen Konten oder fremden Sammlungen). Das Firebase-/Google-Cloud-Projekt selbst bleibt bestehen.
- **Datenschutz, Kosten, Anleitung & Skills:** Zweisprachige Datenschutz- und Kostenhinweise direkt vor Erstkonfiguration und QR-Beitritt in `FamilyConnection.tsx`, aktualisierte Datenschutzerklärung ([`public/privacy.html`](../public/privacy.html) und identische Hosting-Kopie `hosting/privacy/index.html` inkl. optionaler Kamera-Berechtigung), vollständige Selbstbedienungs-Anleitung in [`docs/BACKENDS.md`](../docs/BACKENDS.md) sowie die beiden Skills [`.agents/skills/setup-family-sync/SKILL.md`](../.agents/skills/setup-family-sync/SKILL.md) und [`.agents/skills/create-backend/SKILL.md`](../.agents/skills/create-backend/SKILL.md).

**Abnahme:** `npm.cmd run check` bestand alle automatisierten Lifecycle-, Diagnose-, Epochenwechsel-, Regel- und Vertragsprüfungen (inkl. `scripts/cloud-ops.test.mjs`, `family-journal.test.mjs`, `family-restart.test.mjs` und `cloud-device.test.mjs`). Produktions-Web-Build und Android-Native-Build liefen fehlerfrei. Zusätzlich wurde der komplette Selbstbedienungsweg an einem frischen, echten Spark-Projekt live erfolgreich durchlaufen: `--cloud-plan`, `--cloud-apply` (inkl. API-Aktivierung, Web-App-Registrierung, geordneter Spark-Konsolenpause für anonyme Anmeldung und Fortsetzung, Firestore-Anlage in `europe-west3`, Regelbereitstellung `v1.2`, automatischem Zugriffsschutz-Test und `homewally-web-config.json`-Export), `--cloud-admin`, QR-Kopplung eines zweiten Geräts sowie ein Live-Admin-Wechsel vom Wand-Tablet auf ein persönliches Gerät über `--cloud-recover`. Ein unabhängiger Durchlauf durch eine zweite Person sowie der lokale Java-25-Emulatorlauf auf einem Entwicklerrechner mit JDK 25 bleiben als optionale Freigabeproben vermerkt.

## Meilenstein 1 · Erweiterte Einkaufsregeln

Der aktuelle [Regelsatz](../backends/firebase/firestore.rules) und die Prüfsumme der Vorlage wurden nach dem Emulatortest ausschließlich im separaten Spark-Projekt abgeglichen. Die privaten Testclients verwenden dieselben Regeln wie der reguläre Adapter. Für ältere Installationen ist vor der Nutzung der neuen App eine Regelprüfung erforderlich. Die bisherigen Einzelzugriffe reichen für die neue Listenabfrage nicht aus.

- Eine aktive Gerätefreigabe erlaubt die Sammlung der Einkäufe in Epoche 1 zu lesen. Für Änderungen braucht das Gerät Schreibrechte. Das Regelwerk prüft Artikelkennung, Zustand, Menge, Revision, Gerätenummer und den atomar mitgeschriebenen Cursor.
- 133 Katalogkennungen und eigene Artikel mit zufälliger Kennung sind zulässig. Beim Abhaken eines eigenen Artikels entfällt sein Name im aktuellen Dokument. Die Löschmarkierung bleibt für die Konflikterkennung bestehen. Das löscht keine älteren lokalen Kopien.
- Die App lädt den Bestand beim Start und für explizite Prüfungen. Danach verwendet sie ein gemeinsames Firestore-Abo und prüft Mitgliedschaft, Konfiguration und Cursor. Bei nachlaufendem Abo holt sie den zuletzt bestätigten Artikel gezielt nach. Die Zahl der initial gelesenen Dokumente wächst mit dem Bestand einschließlich Löschmarkierungen. Auch Regelprüfungen, erneute Verbindungen und Transaktionswiederholungen können weitere Lesevorgänge verursachen.
- Die [Geräteverwaltung](../docs/BACKENDS.md#familienverbindung-im-regulären-build) lässt den Admin Rollen wechseln und Zugriffe nach Bestätigung entziehen. Ein Besitzerwechsel über das lokale Werkzeug prüft Projekt, neues anonymes Konto und bisherigen aktiven Admin. Ein Commit erstellt das neue Gerät, deaktiviert das alte und ersetzt die Admin-ID unter Versionsvorbehalt. Ein veralteter Stand bricht den gesamten Vorgang ab. Der REST-Test simuliert Antworten. Am echten Admin wurde nichts geändert.

Die folgenden Phasenprotokolle beschreiben den jeweiligen damaligen Funktionsumfang.

## Entscheidung

Eine Familie betreibt ein eigenes Firebase-Projekt. Die öffentliche PWA und die reguläre Android-App verbinden sich nach Freigabe direkt mit diesem Projekt. Ein eigenes Frontend bleibt optional. Es gibt keine zentrale HomeWally-Datenbank, keinen HomeWally-Login und keinen Vermittlungsdienst für Einladungen.

| Betriebsart | Speicher | Netzwerk für Familienabgleich |
|---|---|---|
| Öffentliche [Demo](https://indigo-dev.github.io/homewally/demo/) | Flüchtige Beispieldaten | Kein SDK-Start, keine Kopplung, keine Übernahme |
| Lokal, der heutige Standard | Vorhandene Gerätespeicher | Kein SDK-Start und keine Projektabfrage |
| Verbunden, Einkauf im Test | Lokaler Stand und ausstehende Aktionen pro Projekt und Geräteidentität | Nur freigegebene Bereiche im Projekt der Familie |

Ein eigener Server über Docker ist als weiteres Backend **in Planung** und noch nicht umgesetzt. Rahmen und offene Entscheidungen stehen in der [Produktausrichtung](product.md#eigener-server--rahmen-für-die-planung).

Der aktuelle Quellstand unterstützt alle drei Betriebsarten. Der veröffentlichte Stand bleibt unverändert. Die vorhandenen Dateien im Repository für Firebase Hosting betreffen die [Datenschutzseite](https://homewally-privacy.web.app/). Die Einrichtung eines Familienprojekts darf weder diese Site noch das AI-Studio-Projekt, Play Integrity, den Kalender-Worker oder die Android-Signatur ändern.

```mermaid
flowchart LR
  Pages[GitHub Pages] -->|App-Dateien| Web[PWA]
  Play[Google Play] -->|App-Bundle| Pad[Android]
  subgraph Familie
    Auth[Firebase Authentication]
    Rules[Firestore Security Rules]
    DB[(Cloud Firestore)]
    Rules --> DB
  end
  Web --> Auth
  Pad --> Auth
  Web -->|Geräteidentität und Aktion| Rules
  Pad -->|Geräteidentität und Aktion| Rules
```

GitHub Pages liefert Programmcode. Die Familienabfragen laufen direkt zu Firebase. Andere Familien verwenden dieselben Builds mit eigener Konfiguration und getrennten Daten, Kontingenten und Berechtigungen. Eine Person, die Frontend-Updates kontrolliert, kann die Verarbeitung im Client beeinflussen. Wer die Auslieferung selbst kontrollieren will, kann später eine geprüfte Version selbst hosten. Ein Wechsel der Webadresse erfordert eine neue Gerätekopplung und einen bewussten Umzug lokaler Daten.

## Warum diese Bausteine?

| Entscheidung | Nutzen und Grenze |
|---|---|
| Firebase Authentication mit anonymer Identität pro Installation | Kein persönliches Konto für Kinder. Die UID identifiziert eine Anmeldung, keine eindeutig nachgewiesene Hardware oder Person. Die Familie braucht einen Google-Projektinhaber für Einrichtung und Wiederherstellung. |
| Cloud Firestore Standard, eine Standarddatenbank | Einzelne Dokumente, Listener und Transaktionen. Security Rules begrenzen Pfade und Inhalte. Kosten hängen auch von Lesezugriffen bei erneuten Verbindungen ab. |
| Firestore-Client mit Speicher-Cache im RAM, lokales Journal in IndexedDB | Ein dauerhafter Schreibpfad mit kontrolliertem Wiederanlauf. Kein zweiter persistenter Firestore-Schreibpuffer. Die Auth-Sitzung wird getrennt auf ausdrücklich vertrauenswürdigen Geräten gespeichert. |
| Kein eigener Server im Piloten | Keine Pflicht zu Cloud Run, Functions, Storage, SMS oder Abrechnungskonto. Verlässliche globale Ratenbegrenzung und zeitgesteuerte Bereinigung sind so nur eingeschränkt möglich. |
| Laufzeitkonfiguration statt eigener App pro Familie | [Benannte Firebase-Instanzen](https://firebase.google.com/docs/projects/multiprojects) erlauben die Projektwahl. Der Pilot muss das Web-SDK in Browser und Capacitor-WebView nachweisen. Native Google-Anmeldung und die frühere Wetterregistrierung sind keine Voraussetzung. |

Als ersten Standort für eine deutsche Testfamilie schlagen wir [Frankfurt, europe-west3](https://cloud.google.com/firestore/docs/locations) vor. Vor dem Anlegen die Region bestätigen. Der Datenbankstandort macht keine Aussage über die gesamte Verarbeitung durch Auth, Hosting und Protokollierung.

## Einrichtung wie bei Wapps

**Ziel für Familien:** Eine Person richtet ein Projekt ein. Weitere Geräte benötigen nur HomeWally, einen kurzen Kopplungsvorgang und die Bestätigung durch den Verwalter. Eine Familie muss keinen eigenen App-Build erstellen.

### Lokale Einrichtungsvorschau · 17.12.2026

Der [Assistent](../backends/firebase/setup.mjs) läuft mit `npm run backend:setup` auf Deutsch oder Englisch. [Anleitung und alle neun Beispiele](../docs/BACKENDS.md). Interaktiv werden Szenario, Projekt-ID und Region abgefragt. Für automatisierte Aufrufe gibt es dieselben Eingaben als Parameter. Das feste Ziel ist `demo-homewally-pilot` mit der Beispielregion `europe-west3`. Die Vorschau liest keine Firebase-Anmeldung, ruft keine Dienste auf und schreibt keinen Zustand. Für echte Dateien und lokale Emulatoren gibt es den getrennten Modus `--local`.

Der [Planer](../backends/firebase/setup-plan.mjs) vergleicht einen synthetischen Projektstand mit Vorlage v1. Werkzeuge, Anmeldung, Inhaberrechte, Spark-Tarif, exklusive Projektnutzung und Version müssen passen. Er akzeptiert nur eine lückenlose Folge bekannter Schritte. Die Datenbank muss bei der Erstellung gesperrt sein. Die Zugangskontrolle liegt vor der ersten Admin-Kopplung. Unbekannte Felder, Fremddaten, abweichende Regeln, widersprüchliche Zustände und fehlgeschlagene Zugriffstests sperren den gesamten Plan.

Die [zehn automatisierten Tests](../scripts/backend-setup.test.mjs) prüfen unter anderem alle Fortsetzungspunkte, falsche Zielangaben, unzulässige Optionen und die zweisprachige Ausgabe. Das leere Projekt ergibt sieben geplante Schritte. Das unterbrochene Beispiel ergibt vier, im Terminal manuell nachvollzogen. Das fertige Projekt ergibt null. Ein erneuter Aufruf simuliert den gewählten Zustand erneut. Der reine Beispielmodus führt selbst keinen Zugriffstest durch. Die tatsächliche Prüfung der Pilotregeln erfolgt separat über `npm run test:family`.

### Phase 5a · Lokale Firebase-Vorlage und Wiederanlauf

Stand 17.12.2026 · [Bedienung](../docs/BACKENDS.md#lokale-vorlage-und-geprüfte-einrichtung) · [Manifest v1](../backends/firebase/template.v1.json) · [Dateiprüfung](../backends/firebase/template.mjs) · [Emulatorprüfung](../backends/firebase/setup-emulator.mjs)

**Geltungsbereich** · Die lokale Einrichtung ist auf `demo-homewally-pilot`, die Vorgaberegion `europe-west3` und die festen lokalen Emulatoradressen beschränkt. Für die spätere Cloud-Einrichtung beschreibt die Vorlage eine Webregistrierung, anonyme Geräteanmeldung und Firestore Native mit anfangs gesperrtem Zugriff. Diese Angaben sind im Emulator Sollwerte. Google-Konto, Tarif, IAM, registrierte Apps, tatsächlicher Datenbankstandort und vorhandene Cloud-Indexe müssen später über einen eigenen, zunächst ausschließlich lesenden Adapter geprüft werden.

| Schritt | Prüfung und Verhalten bei Wiederholung |
|---|---|
| `--local plan` | Prüft Projekt und Region, liest die tatsächlichen Dateien im lokalen Ziel und zeigt vorhandene sowie fehlende Schritte. Die bisherige Beispielvorschau bleibt getrennt verfügbar. |
| `--local prepare` | Prüft den separat festgelegten SHA-256-Wert des Versionsmanifests und dessen Prüfsummen für Regeln, Indexe und Emulator-Konfiguration. Zeilenenden werden vereinheitlicht. Schema, Mindestprotokoll und Datenepoche stehen auf 1. Für den Pilot sind keine zusammengesetzten Indexe erforderlich. |
| Wiederanlauf | Jede vollständige Datei ist ein eigener abgeschlossener Schritt. Erst nach dem Schreiben und Synchronisieren der temporären Datei wird der Zielname ohne Ersetzen angelegt. Vor dem nächsten Schritt wird der Bestand erneut eingelesen. Lücken, fremde Einträge, symbolische Links oder abweichende Inhalte stoppen den Lauf. Die startfähige Konfiguration entsteht zuletzt. |
| `family:emulators` | Prüft die fertige Vorlage erneut und startet Auth und Firestore mit deren eigener Konfiguration. Die Hosting-Konfiguration im Repository-Stamm ist ausgeschlossen. |
| `--local check` | Vergleicht die tatsächlich geladenen Regeln mit der geprüften Quelle. Liest lokale Auth-Konten und die Namen der obersten Firestore-Sammlungen. Bei eingerichtetem Projekt müssen Konfiguration, Versionen, aktives Admin-Gerät und Auth-Konto zusammenpassen. Unbekannte Sammlungen und unvollständig gelesene Ergebnisse sperren die Einrichtung. Dies ist keine vollständige Prüfung aller Nutzdaten in bekannten Sammlungen. |
| Zugriffstest | Eine kurzlebige anonyme Anmeldung versucht, die Milchzeile zu lesen und sich selbst als Admin freizugeben. Nur die beiden expliziten Berechtigungsfehler gelten als bestanden. Das Testkonto wird im Anschluss entfernt. Bestandsprüfung vor und nach dem Test. |
| `family:owner` | Wiederholt die Prüfung bei jedem Versuch. Nur eine im Emulator bekannte anonyme UID kommt infrage. Admin und Konfiguration entstehen zusammen in einem Commit mit Existenzprüfung. Bei verlorener Antwort erkennt der nächste Aufruf dieselbe Zuordnung. Eine andere UID muss den separaten Wiederherstellungsweg nutzen. |

**Abnahme** · Die [Datei- und CLI-Tests](../scripts/backend-setup.test.mjs) prüfen unter anderem unbekannte Dateien, falsche Ziele, veränderte Vorlagen und Windows-Zeilenenden. Der [Einrichtungstest](../backends/firebase/setup.test.mjs) brach nach jeder der vier Dateien ab und setzte jeweils beim nächsten Schritt fort. Er bestätigte den Zugriffsschutz, die Entfernung der Testidentität, eine unveränderte Konfiguration beim zweiten Lauf und den Stopp bei zweitem Admin, abweichendem Schema und fremder Sammlung. Der [Edge-Test](../backends/firebase/settings.test.mjs) mit drei Browserkontexten und der erzeugten Konfiguration bestätigte Kopplung, Leserecht, Offlinekonflikt, Sicherung und Trennung. Nach erneuter Einrichtung blieb die Familienmenge bei sechs Milch.

**Grenze** · Ein Abbruch des Assistenten lässt die Dateien und den Zustand des laufenden Emulators bestehen. Ein vollständig beendeter Emulator ohne Export verliert seine flüchtigen Daten. Ein Wiederanlauf migriert weder ältere Schemata noch ersetzt er den Admin. Die Vorlage ist ausschließlich für den lokalen Pilot freigegeben.

### Phase 5b · Bestandsprüfung mit simulierten Cloud-Antworten

Stand 17.12.2026 · [Ausprobieren](../docs/BACKENDS.md#cloud-bestand-lokal-prüfen) · [Prüflogik](../backends/firebase/cloud-inventory.mjs) · [Testantworten](../backends/firebase/cloud-fixtures.mjs) · [Tests](../scripts/cloud-inventory.test.mjs)

**Entscheidung** · Der Einrichtungsassistent bekommt mit `--cloud-sim` einen dritten Modus. Die bisherige Beispielplanung bleibt getrennt von der Dateivorbereitung und den Emulatorprüfungen. Der neue Modus verarbeitet gezielt ausgewählte Metadaten über eine austauschbare Lesefunktion. Im Simulationsmodus ist ausschließlich der lokale Antwortgeber aktiv. Er verwendet die feste Beispiel-ID, eine fiktive Projektnummer und App-ID sowie die geprüfte Vorlage v1. Der Aufruf lädt keine Firebase-Anmeldung, erzeugt kein Konto und führt keine Cloud-Anfrage aus.

| Bereich | Prüfkriterium und Grenze |
|---|---|
| [Firebase-Projekt](https://firebase.google.com/docs/reference/firebase-management/rest/v1beta1/projects) | Projektpfad, ID, fest erwartete Projektnummer und aktiver Zustand müssen zusammenpassen. Eine abweichende Zielregion stoppt bereits vor dem ersten Lesevorgang. |
| [Abrechnung](https://cloud.google.com/billing/docs/reference/rest/v1/ProjectBillingInfo) | Nur explizit deaktivierte Abrechnung ohne hinterlegtes Abrechnungskonto erfüllt die lokale Vorgabe. Ein zugeordnetes, aber geschlossenes Konto wird ebenfalls abgewiesen. Das ist eine Vorprüfung für das Spark-Ziel. Die tatsächliche Tarifzuordnung bleibt live zu bestätigen. |
| [IAM-Prüfung](https://cloud.google.com/resource-manager/reference/rest/v3/projects/testIamPermissions) und [Firebase-Berechtigungen](https://firebase.google.com/docs/projects/iam/permissions/) | Die simulierte Antwort muss alle angefragten Leserechte enthalten. Ein fehlendes Recht stoppt die Prüfung. Das Ergebnis belegt weder eine Inhaberrolle noch Schreibbefugnisse. Auch nach erfolgreicher Vorprüfung wird jede Einzelantwort geprüft. |
| [App-Registrierungen](https://firebase.google.com/docs/reference/firebase-management/rest/v1beta1/projects/searchApps) | Alle Seiten einbeziehen. Zulässig sind keine Apps oder genau die erwartete aktive Web-App anhand von vollständigem Pfad, Plattform und App-ID. Gleiche Anzeigenamen reichen nicht. |
| [Anmeldung](https://cloud.google.com/identity-platform/docs/reference/rest/v2/Config) | Anonyme Anmeldung, E-Mail, Telefon, Mandantenbetrieb und automatische Kontolöschung getrennt bewerten. Zusätzliche [Standardanbieter](https://cloud.google.com/identity-platform/docs/reference/rest/v2/projects.defaultSupportedIdpConfigs/list), [OIDC-Konfigurationen](https://cloud.google.com/identity-platform/docs/reference/rest/v2/projects.oauthIdpConfigs/list) und [SAML-Konfigurationen](https://cloud.google.com/identity-platform/docs/reference/rest/v2/projects.inboundSamlConfigs/list) sperren die Einrichtung. Die Prüfung benötigt keine Benutzerliste. |
| [Datenbanken](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases/list) | Keine Datenbank oder exakt die Standarddatenbank im nativen Firestore-Modus in `europe-west3`. Nicht erreichbare Regionen, zusätzliche Datenbanken oder eine Löschmarkierung stoppen die Prüfung. |
| [Freigaben](https://firebase.google.com/docs/reference/rules/rest/v1/projects.releases/list) und [Regelquellen](https://firebase.google.com/docs/reference/rules/rest/v1/projects.rulesets/get) | Nur die aktive Firestore-Freigabe desselben Projekts und die zugehörige Regelquelle berücksichtigen. Nach Vereinheitlichung der Zeilenenden muss die einzige Datei mit der geprüften Vorlage übereinstimmen. Andere Regeln werden nie ersetzt. |
| [Indexe](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.collectionGroups.indexes/list) und [Feldeinstellungen](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.collectionGroups.fields/list) | Die Vorlage v1 enthält keine zusammengesetzten Indexe, Feldüberschreibungen oder automatischen Löschfristen. Die Prüfung fragt Feldindexe und TTL separat ab. |
| [Oberste Sammlungen](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/listCollectionIds) und Versionsfelder | Ohne Datenbank entfallen diese Abfragen. Bei vorhandenem Bestand werden nur bekannte Sammlungsnamen akzeptiert. `config` und `devices` müssen gemeinsam vorkommen. Für `config/family` werden ausschließlich Schema, Mindestprotokoll, Datenepoche und Vorlagenversion angefordert. Keine Geräte-IDs oder Artikelinhalte. |

**Ergebnis** · `empty` bedeutet, dass die geprüften Antworten keine registrierte App und keine Datenbank ausweisen. `partial` bezeichnet einen erkennbaren Zwischenstand ohne vollständige Versionsbestätigung. `match` erfordert passende Metadaten einschließlich Versionen. Keines dieser Ergebnisse erteilt eine automatische Änderungsfreigabe. `blocked` nennt den betroffenen Bereich und einen kurzen Grund. Die Ausgabe enthält keine Rohantworten, Ressourcenkennungen aus fremden Projekten oder Fehlermeldungen des Transports.

**Fehler und Grenzen** · Der lokale Testvertrag erwartet ausdrücklich gesetzte Wahrheitswerte und Arrays. Ein späterer REST-Adapter muss dokumentierte Standardwerte bei ausgelassenen Feldern von fehlerhaften oder unvollständigen Antworten unterscheiden. Fehlende Ressourcen werden bei HTTP 404 nicht als leeres Projekt gewertet. HTTP 401, 403, 429, Serverfehler, widersprüchliche Angaben und Zeitüberschreitungen stoppen die Prüfung. Pro Liste gelten im Test höchstens 50 Seiten und 5.000 Einträge. Wiederholte Seitentoken sperren die Auswertung. Das Zeitlimit von fünf Sekunden dient dem lokalen Test. Diese Grenzen sind keine Google-Kontingente.

**Abnahme** · 14 simulierte Szenarien und 39 gezielte Tests. Unter anderem wurde eine zusätzliche Android-App erst auf Seite zwei gefunden. Eine unvollständige Datenbankliste, ein projektfremder Regelverweis, abweichende Versionen und ein hängender Leseaufruf wurden abgesichert. Die Testantworten sind modellierte Ausschnitte. Sie bestätigen weder die tatsächlichen Cloud-Rechte noch die Kompatibilität der unveränderten REST-Antworten. Weitere Google-Dienste, Daten in erlaubten Sammlungen und die tatsächliche Zugriffswirkung der Regeln bleiben außerhalb dieser Bestandsprüfung.

**Vorgabe für echte Projekte** · Ausschließlich nach gesonderter Freigabe den REST-Adapter mit einem isolierten Firebase-Testprojekt verbinden. Projekt-ID und Projektnummer vorab unabhängig bestätigen. Leserechte begrenzen, Antwortformate und Standardwerte prüfen und die Ergebnisse mit der Konsole vergleichen. Wenn ein Dienst fehlt oder Rechte unklar sind, anhalten. Die lesende Prüfung aktiviert keine APIs und ändert weder Tarif noch Regeln.

### Phase 5b · Lesender REST-Adapter

Stand 18.12.2026 · [CLI-Anleitung](../docs/BACKENDS.md#firebase-projekt-lesend-prüfen) · [REST-Adapter](../backends/firebase/cloud-rest.mjs) · [Transporttests](../scripts/cloud-rest.test.mjs)

**Abgrenzung** · Für den ersten Live-Test wurde mit eigener Freigabe ein separates Projekt „HomeWally Sync Test“ angelegt und Firebase hinzugefügt. Diese beiden Einrichtungsschritte liefen außerhalb des Adapters. Projekt-ID und Projektnummer wurden über die Firebase-Projektübersicht abgeglichen. Der Adapter verwendet nur das ausdrücklich übergebene Ziel. Weder das Hosting-Projekt aus der Stammkonfiguration noch ein implizites Standardprojekt wird ausgewählt. Die konkreten Projektkennungen sind nicht im Quellcode hinterlegt.

**Zugriff** · `--cloud-read` nutzt die lokale Standardanmeldung der im Backend-Paket fixierten Firebase-CLI. Eine nötige OAuth-Erneuerung liegt bei der CLI. Der Adapter akzeptiert keine Zugangsdaten als Argument. Er nutzt eine feste Liste von Google-Endpunkten, lehnt HTTP-Weiterleitungen ab und prüft zuerst Projekt-ID, Projektnummer und aktiven Zustand. Erst danach sind weitere Abfragen zulässig. Die Schreibrechte einer möglichen Inhaber-Anmeldung werden durch das Werkzeug nicht entzogen. Seine Beschränkung ergibt sich aus den fest vorgegebenen Methoden und Ressourcen.

- Die meisten Abfragen verwenden GET. Google definiert [testIamPermissions](https://cloud.google.com/resource-manager/reference/rest/v3/projects/testIamPermissions) und [listCollectionIds](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/listCollectionIds) als lesende Operationen mit POST. Die jeweiligen Anfragekörper werden aus der festen Berechtigungsliste und den Seitenparametern erzeugt.
- Die Prüfung fordert nur benötigte Metadaten an. Für `config/family` sind vier Versionsfelder festgelegt. Keine Benutzerlisten, Einkaufszeilen, Gerätekennungen oder API-Schlüssel. Regelquellen werden zum Vergleich verarbeitet und nicht im Bericht ausgegeben.
- Bei Firestore wird das zuvor bestätigte Projekt explizit als Kontingentprojekt angegeben. Bei `SERVICE_DISABLED` vergleicht der Adapter betroffenen Dienst und Projektbezug. Eine fehlende API in einem abweichenden Kontingentprojekt wird separat gemeldet. Der Adapter aktiviert keine APIs.
- Zeitlimit für den Live-Lauf sind 60 Sekunden. Fehlende wiederholte Felder in erfolgreichen Listen werden als leere Arrays behandelt. Nur die eindeutige Kombination aus HTTP 404, `NOT_FOUND` und `CONFIGURATION_NOT_FOUND` bei [Identity Toolkit getConfig](https://cloud.google.com/identity-platform/docs/reference/rest/v2/projects/getConfig) bedeutet hier „Anmeldung nicht eingerichtet“. Bei anderen Fehlern stoppt die Prüfung.

**Ergebnis des ersten Live-Laufs**

| Bereich | Ergebnis |
|---|---|
| Firebase-Projekt | Aktiv. ID und Nummer stimmen mit dem freigegebenen Projekt überein. |
| [Cloud Billing](https://cloud.google.com/billing/docs/reference/rest/v1/ProjectBillingInfo) | `billingEnabled=false` und leeres `billingAccountName`. Das entspricht dem [Spark-Modell ohne verknüpftes Abrechnungskonto](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans). Kein Tarifwechsel. |
| IAM | Die zehn angefragten Leseberechtigungen wurden bestätigt. Der Test zeigt, dass diese Rechte allein keine aktivierte Dienst-API garantieren. |
| Firebase-Apps | Keine registrierte App. Die erfolgreiche Antwort enthielt kein wiederholtes `apps`-Feld. |
| Anmeldung | Keine Authentication-Konfiguration vorhanden. Keine Provider-Abfragen und keine Testanmeldung. |
| Datenbank | HTTP 403 mit `SERVICE_DISABLED` für `firestore.googleapis.com` im Testprojekt. Der Lauf endete mit Exitcode 2. Die Datenbankliste ist unbekannt. |
| Nachgelagerte Prüfungen | Regeln, Indexe, TTL, Sammlungsnamen und Versionsfelder wurden in diesem Live-Lauf nicht erreicht. Die lokalen Tests prüfen die Anfragen und Antworten einschließlich des Falls einer eingerichteten Familie. |

### Phase 5b · Live-Prüfung des leeren Testprojekts

**18.12.2026 · Bestanden für den leeren Ausgangszustand.** Im Projekt „HomeWally Sync Test“ wurden Name, ID, Nummer und aktiver Zustand vor der Änderung abgeglichen. Der einzige Änderungsaufruf war die separat freigegebene [Aktivierung](https://cloud.google.com/service-usage/docs/reference/rest/v1/services/enable) von `firestore.googleapis.com`. Die [Statusabfrage](https://cloud.google.com/service-usage/docs/reference/rest/v1/services/get) ergab vor der Aktivierung `DISABLED` und danach `ENABLED`. Der REST-Adapter selbst bleibt ausschließlich lesend.

Der erste CLI-Lauf nach der Aktivierung meldete einen leeren Bestand. Eine unmittelbare Gegenprüfung erhielt noch einmal HTTP 403 mit `SERVICE_DISABLED`. Der Adapter brach diesen Lauf korrekt ab. Ohne erneute Aktivierung ergaben anschließend zwei zeitversetzte Kontrollläufe übereinstimmend `empty`.

| Prüfung | Bestätigtes Ergebnis |
|---|---|
| Projekt, Abrechnung und IAM | Projekt aktiv, angefragte Leserechte vorhanden. Abrechnung deaktiviert, kein Abrechnungskonto verknüpft. Das Testprojekt bleibt im Spark-Tarif. |
| Apps und Anmeldung | Keine registrierten Apps. Firebase Authentication ist weiterhin nicht eingerichtet. Anbieterabfragen entfielen. |
| [Firestore-Datenbanken](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases/list) | Beide Antworten HTTP 200 mit `{}`. Keine aktiven oder gelöschten Datenbanken gemeldet, keine unerreichbare Region ausgewiesen. `europe-west3` ist weiterhin der geplante Standort. |
| [Regelfreigaben](https://firebase.google.com/docs/reference/rules/rest/v1/projects.releases/list) | Beide Antworten HTTP 200 mit `{}`. Keine Regelfreigabe und keine Folgeseite. |

**Prüfgrenze** · Ohne Datenbank und Regelfreigabe gab es keine Regelquelle, Indexe, Feldüberschreibungen, TTL-Richtlinien, Sammlungen oder Versionsfelder zum Live-Abgleich. Bis zum Ende von Phase 5b waren diese Prüfpfade nur lokal getestet. Die Aktivierung hat weder eine Datenbank angelegt noch Regeln bereitgestellt. Eine spätere Einrichtung benötigt eine gesonderte Freigabe und einen anschließenden erneuten Bestandsabgleich.

### Phase 5c · Testbackend in Frankfurt

Am 18.12.2026 wurde ausschließlich „HomeWally Sync Test“ eingerichtet. Die manuelle Einrichtung blieb vom lesenden REST-Adapter getrennt. Das bestehende HomeWally-Projekt mit AI Studio und Hosting blieb unverändert. Die öffentliche App enthält keine Verbindung zum Testprojekt.

| Ressource | Geprüfter Zustand |
|---|---|
| Firebase | Spark ohne Abrechnungskonto. Eine aktive Web-App „HomeWally“. Nur anonyme Anmeldung aktiviert. |
| Firestore | Native Standarddatenbank in Frankfurt (`europe-west3`). Keine eigenen zusammengesetzten Indexe, Feldüberschreibungen oder TTL-Richtlinien. |
| Regeln | Aktive Freigabe `cloud.firestore` mit der vollständigen Regelquelle der geprüften Vorlage v1. Der Pilot bleibt auf eine Familie, Epoche 1 und drei Katalogartikel begrenzt. |

**Befund zur Bestandsprüfung** · Der Filter für explizite Feldkonfigurationen lieferte auch in der leeren Datenbank `__default__/fields/*`. Der [REST-Adapter](../backends/firebase/cloud-rest.mjs) akzeptiert diesen Eintrag nur am erwarteten Projektpfad mit genau den drei bereiten Einzelindizes für aufsteigende und absteigende Sortierung sowie Array-Mitgliedschaft. Abweichende Zustände, zusätzliche Felder, doppelte Indexarten und TTL bleiben prüfpflichtig. [Regressionstest](../scripts/cloud-rest.test.mjs).

**Ablauf und Endzustand** · Vor der ersten Kopplung meldete die Prüfung `partial`. Der Projektinhaber legte die Familienkonfiguration und das erste Admin-Gerät atomar mit der Vorbedingung an, dass beide Dokumente fehlen. Danach verwendeten die [drei Testgeräte](family-sync.md#phase-5c--drei-sitzungen-im-spark-testprojekt) ausschließlich ihre eigenen anonymen Sitzungen. Die Bestandsprüfung ergab `match` einschließlich Schema, Epoche, Mindestprotokoll und Vorlagenversion, jeweils 1.

Nach dem Test wurden die neun eigenen Dokumente mit Versionsvorbedingung entfernt (Konfiguration, drei Geräte, zwei Einladungen, zwei Bestätigungszähler und ein Artikel). Die drei temporären Auth-Konten wurden gelöscht. Die abschließende Prüfung bestätigte die leere Datenbank mit weiterhin aktiven Regeln und meldete erwartungsgemäß `partial`. Für den nächsten Gerätetest muss der Projektinhaber das erste echte Admin-Gerät neu freigeben. Zu diesem Zeitpunkt gab es noch keinen dauerhaft angemeldeten Testadministrator.

### Phase 5c · Erstes dauerhaftes Gerät

Am 18.12.2026 erhielt das erste Gerät im privaten Edge-Profil von „HomeWally Sync Test“ die Adminrolle. Dieser zweite Durchlauf behält das anonyme Konto, die Familienkonfiguration und die Gerätefreigabe. Die abschließende Bestandsprüfung ergab `match`. Genau ein Auth-Konto war vorhanden und seine ID entsprach der Admin-ID. Keine privaten Einkaufsdaten wurden übernommen.

- Der [lokale Startbefehl](../docs/BACKENDS.md#erstes-gerät-im-privaten-cloud-test) überprüft mit der CLI-Anmeldung bei jedem Serverstart die Projektidentität, Web-App und vollständige Infrastruktur. Die vorhandene Datenbank ist Pflicht. Der Browser erhält vom lokalen Server nur Projekt-ID, App-ID und Web-API-Key. Die Web-Konfiguration verleiht keine Adminrechte. Die CLI-Zugangsdaten bleiben im lokalen Prozess.
- Vor der Geräteanmeldung muss die eingegebene Projekt-ID zur geprüften Konfiguration passen. Das Gerät erhält durch die anonyme Anmeldung allein keinen Zugang zur Einkaufsliste. Ein neuer Haushalt braucht die separate Bestätigung der Geräte-ID durch den Projektinhaber.
- Der [Freigabebefehl](../backends/firebase/cloud-device.mjs) prüft den Bestand erneut und kontrolliert die Geräte-ID im Auth-Verzeichnis des Zielprojekts. Er lehnt unter anderem deaktivierte, verknüpfte oder unbekannte Konten ab. Die Prüfung auf leere Sammlungen erfolgt unmittelbar vor dem Schreiben. Die beiden Dokumente `config/family` und `devices/{uid}` werden atomar und jeweils nur bei Nichtexistenz angelegt. Bei konkurrierenden Freigaben kann nur eine die Konfiguration anlegen.
- Die Oberfläche hat keinen administrativen Schreibendpunkt. Der bestehende REST-Adapter bleibt lesend. Der Cloud-Pilot läuft nur im privaten Entwicklungsmodus auf dem Loopback-Port 5198. Das installierte Produkt und die Demo bleiben unverändert.

[Testergebnisse und Grenzen der Gerätebindung](family-sync.md#phase-5c--wiederanlauf-des-admin-geräts)

### Phase 5c · Kopplung des zweiten Geräts

Am 18.12.2026 wurde im isolierten Spark-Projekt ein zweites dauerhaftes Edge-Profil mit der Rolle **Nur lesen** gekoppelt. Die [Anleitung](../docs/BACKENDS.md#zweites-gerät-per-qr-koppeln) unterscheidet den geprüften Admin-Start auf Port 5198 und den Gaststart auf Port 5199 ohne CLI-Anmeldung. Die Regeln v1 und das Datenbankschema blieben unverändert.

- Der [Cloud-QR v2](../backends/firebase/invitation.mjs) enthält eine feste Formatkennung, Projekt-ID, Web-App-ID, Firebase-Web-API-Key und eine zufällige 192-Bit-Einladungs-ID. Nur die Web-Konfiguration wird zur Initialisierung übernommen. Zusätzliche Felder, fremde Endpunkte, Links, doppelte Schlüssel und abweichende Konfigurationen bei einer vorhandenen Bindung werden abgewiesen. Der Emulator behält sein lokales Format v1.
- Der Scan prüft das Format lokal. Er ersetzt keine Prüfung des Projektinhabers. Die Projekt-ID mit dem vertrauenswürdigen Admin-Gerät vergleichen. Nach der Zustimmung prüft der Client die anonyme Anmeldemethode, Zielprojekt und Aussteller des Firebase-ID-Tokens. Das zweite Profil speichert die Web-Konfiguration einschließlich Web-API-Key mit der lokalen Gerätebindung. Admin-Anmeldedaten, Auth-Tokens und private Einkaufsdaten stehen nicht im QR. Das Bild und die Einladungs-ID gehören weder in URLs noch in Protokolle oder Backups.
- Die Freigabe am Admin-Gerät erteilt die serverseitige Rolle für die anfragende UID und verbraucht die Einladung atomar. Die zweite Bestätigung schaltet den Abgleich auf dem Gastgerät frei. Dafür liest es seinen eigenen aktiven Geräteeintrag und vergleicht den aus Projekt, Einladungs-ID und UID berechneten Prüfwert erneut. Bei einem Abbruch nach der Admin-Freigabe bleibt die Mitgliedschaft bestehen. In diesem Fall ist für einen Widerruf ein Geräteentzug erforderlich.

[Ergebnisse des Kopplungstests](family-sync.md#phase-5c--qr-kopplung-im-browser)

### Phase 5c · Private Plattformbuilds

Am 18.12.2026 wurde das vorhandene Admin-Profil in einer installierten Edge-PWA mit einem separaten Android-Debug-Paket verbunden. Die Android-Testinstallation erhielt nach Abgleich der Gerätebindung und des Prüfwerts die ausdrücklich freigegebene Rolle **Bearbeiten bis zum Widerruf**. Die beiden bisherigen Edge-Profile wurden beibehalten. Firebase-Regeln, Projektabrechnung und das andere HomeWally-Projekt blieben unverändert.

| Bereich | Grenze im Pilotbetrieb |
|---|---|
| PWA | Der private Build `family-pwa` nutzt die Admin-Bindung auf `http://127.0.0.1:5198`. Der lokale Server prüft das Projekt und gibt die Web-Konfiguration nur für Anfragen derselben Herkunft aus. `/__family_project` ist vom Service-Worker-Cache ausgenommen. Ein vollständig netzunabhängiger Kaltstart ist damit nicht belegt. |
| Android | Der Build `family-android` ist auf die Android-WebView mit `https://localhost` beschränkt. Der [isolierte APK-Build](../backends/firebase/android-build.mjs) ergänzt die Kameraberechtigung nur im Testpaket, deaktiviert Android-Backup und entfernt die Registrierung als Startbildschirm. Der Gast bekommt die Web-Konfiguration über den QR-Code. |
| Trennung | Die [Plattformprüfung](../src/lib/familyHost.ts) schließt Demo, andere Hosts und reguläre Produktionsmodi aus. Nur die beiden privaten Plattformbuilds bündeln den Firebase-Adapter. Das Projekt ist im Anwendungscode nicht fest hinterlegt. |
| Daten | Das Abhaken entfernt die Artikel aus der sichtbaren Liste. Revisionsstände, Bestätigungszähler und Gerätefreigaben bleiben erhalten. Nur die Liste im Testprojekt war Gegenstand des Abgleichs. |

Die Kontrollbuilds für Web und Android enthielten keine Firebase-SDK-Merkmale in den JavaScript-Dateien. Die zwei privaten Builds enthielten jeweils ein Firebase-Modul. `npm run check` mit 649 Tests, Produktionsbuild, Android-Debug-Build und isolierter Kameratest waren erfolgreich.

[Build und Start](../docs/BACKENDS.md#privater-plattformtest-mit-pwa-und-android) · [Testprotokoll](family-sync.md#phase-5c--live-test-mit-pwa-und-android)

### Ziel für die spätere Einrichtung echter Projekte

| Ort | Inhalt |
|---|---|
| `docs/BACKENDS.md` | Vollständige Selbstbedienungs-Anleitung vom leeren Spark-Projekt bis zu zwei gekoppelten Geräten, Admin-Wiederherstellung, Regel-Upgrade, Epochen-Verdichtung, Kosten, Datenschutz, Umzug, Rückbau und Fehlerhilfe. |
| `backends/firebase/` | Emulatorkonfiguration, dynamische Epochenregeln v1.1 (`firestore.rules`), gepinnte Vorlage (`template.v1.json`, `template.mjs`), lesender REST-Adapter (`cloud-rest.mjs`), Bestandsprüfung (`cloud-inventory.mjs`) und vollständiger Cloud-Lifecycle-Assistent (`cloud-ops.mjs`, `setup.mjs`, `cloud-report.mjs`). |
| `src/lib/family*` & `src/settings/` | Gemeinsame Einkaufsaktionen, Verbindungsdialog mit Datenschutz-/Kostenhinweisen, Geräteverwaltung, Kopierhilfe für die Geräte-ID, Diagnose (Epoche & Löschmarkierungen) und Epochenwechsel-Wiederverbindung. |
| `.agents/skills/setup-family-sync/` | Skill für sichere Einrichtung, Bestandsprüfung, Upgrade, Verdichtung, Admin-Wiederherstellung und Rückbau ohne Weitergabe von Zugangsdaten. |
| `.agents/skills/create-backend/` | Skill mit Architekturregeln und Pflicht-Vertragstests für weitere geprüfte Backend-Adapter. Keine Installation fremden Backend-Codes über QR oder Wapps. |

1. Der Inhaber erstellt ein separates Projekt im Spark-Tarif oder wählt ein leeres Projekt. Die Anleitung führt durch die Anmeldung und manuelle Konsolenschritte. Keine stillen Tarifwechsel.
2. Ziel der erweiterten Prüfung mit `npm run backend:setup` sind Werkzeuge, Konto, Projekt-ID, Datenbank, Region, Webregistrierung, anonyme Anmeldung, Regeln und unterstützte Version. Immer eine explizite Projekt-ID und eigene Konfiguration verwenden. Das Root-Hosting bleibt ausgeschlossen.
3. Zuerst eine Änderungsvorschau zeigen. Standardmäßig bei unbekannten Regeln, vorhandenen Fremddaten, abweichender Region oder fehlenden Rechten abbrechen. Keine bestehenden Regeln überschreiben. Ein erneuter Lauf mit demselben Ziel prüft den Zustand und setzt unterbrochene Schritte fort.
4. Eine Web-App registrieren, anonyme Anmeldung aktivieren, Datenbank anlegen und getestete Regeln sowie Indexe bereitstellen. Was die CLI im Spark-Projekt nicht sicher automatisieren kann, bleibt ein klar benannter Konsolenschritt mit automatischer Nachprüfung. Niemals eine Phase mit öffentlich lesbarer Datenbank.
5. Mit Testidentitäten prüfen, dass ein ungekoppelter Client keine Daten lesen oder schreiben kann. Erst dann das erste Gerät aufnehmen. Ein zweiter Lauf darf keinen weiteren Inhaber erzeugen.
6. Zum Abschluss Projekt, Versionen, Ergebnis der Zugriffsprüfung und Wiederherstellungsweg anzeigen. Die Familie bewahrt Projektzugriff und Sicherungen selbst auf. Keine Service-Account-Datei in App, QR, Repository, Backup oder Chat.

## Umgesetzt im lokalen Labor

Der [Test](../backends/firebase/pilot.test.mjs) meldet A, B und C anonym an. Nur [owner.mjs](../backends/firebase/owner.mjs) darf zur Ersteinrichtung und Wiederherstellung die Regeln umgehen. Das Werkzeug akzeptiert ausschließlich die festgelegten lokalen Emulatoren. Es liest die UID aus einem Rückgabe-QR. Die Ersteinrichtung setzt fehlende Dokumente voraus. Beim Ersatz prüft es die erwartete alte Admin-UID und die Version der Konfiguration. Ein [atomarer Commit](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/commit) sperrt A, setzt den neuen Admin und erhält die Einkaufsliste. Einladungen von A sind damit ungültig.

[Die Kopplung](../backends/firebase/pairing.mjs) erzeugt und decodiert QR-Bilder im Arbeitsspeicher. Version 1 enthält ausschließlich die feste Demo-Projekt-ID, den Typ und eine UID oder eine zufällige 192-Bit-Einladungs-ID. Es gibt noch keine Kamera, Projektwahl oder Bedienoberfläche.

1. A erstellt eine Einladung. Die [Regeln](../backends/firebase/firestore.rules) prüfen bei Anfrage und Freigabe den Aussteller sowie die Serverzeit. Die Frist beträgt höchstens zehn Minuten ab Erstellung.
2. B ändert mit der exakten ID einmalig `open` zu `pending` und trägt die eigene Auth-UID ein. Die [Feldprüfung](https://firebase.google.com/docs/firestore/security/rules-fields) sperrt Änderungen an Aussteller und Frist. B darf die Einladung weder lesen noch auflisten.
3. Beide Geräte berechnen die ersten zehn Hexzeichen von SHA-256 über das JSON-Array aus Projekt-ID, Einladungs-ID und Bewerber-UID. Der Test simuliert den manuellen Vergleich. Die Regeln können nicht prüfen, ob ein Mensch tatsächlich verglichen hat. Wer einen fotografierten QR zuerst verwendet, kann die Einladung blockieren. Bei Abweichung abbrechen und neu einladen.
4. A bestätigt den Prüfwert und vergibt Lese- oder Schreibrecht. Die Transaktion erstellt die Mitgliedschaft und setzt gleichzeitig `used`. Alternativ kann A mit `cancelled` abbrechen. Die Dokumente bleiben im Emulator bis zum Testende bestehen.
5. A kann Geräte auflisten, die Rolle wechseln und den Zugang entziehen. Gesperrte UIDs bleiben gesperrt. Der Client beobachtet den eigenen Status und beendet beim Entzug das Einkaufsabo. Die Regeln prüfen zusätzlich die Rechte für jede neue Anfrage. Der [Mehrartikelpilot](family-sync.md#mehrere-artikel-und-unabhängige-konflikte) erlaubt in Epoche 1 Einzelzugriffe auf Milch, Äpfel und Brot. Die Regeln prüfen in beiden Richtungen, dass Artikel-ID, Gerätenummer und Ergebnisrevision von neuer Zeile und Cursor zusammenpassen. Aktive Mengen dürfen zwischen 1 und 99 liegen. Die Entfernung erfordert eine Löschmarkierung mit Menge 0.

Der [Offlineversuch](family-sync.md#offlinejournal-im-einkaufspiloten) verwendet einen separaten IndexedDB-Speicher. Der Adapter liest beim Wiederverbinden zuerst die eigene Mitgliedschaft und bei aktivem Zugang auch Epoche, gemeinsamen Gerätezähler und alle drei Artikelzeilen in einer Transaktion. Der Simulator kann die Antwort nach einem erfolgreichen Schreibvorgang unterdrücken. So prüft der Test die Wiederaufnahme ohne Doppelbuchung. Vor dem Ausbau auf den vollständigen Katalog muss der Adapter gezielter lesen. Derzeit liest er vor und nach dem Versand den gesamten kleinen Testbestand. Für einen großen Katalog wäre das zu teuer.

Der [Browserpilot](family-sync.md#automatischer-wiederanlauf) verwendet ausschließlich Loopback-Adressen. Ein kurzlebiger lokaler HTTP-Server liefert den Testcode und die fest installierten SDK-Module an ein eigenes Edge-Profil. Der Zugriff auf Auth und Firestore bleibt auf die Emulatoren beschränkt. Ein simulierter Seitenursprung ohne lokalen Server wurde bei der Prüfung von Edge blockiert. Mit dem lokalen Server gelten die normalen Browser-Schutzmechanismen.

Der Node-Test verwendet weiterhin eine flüchtige Anmeldung. Im Browser verwaltet Firebase Auth die Sitzung in IndexedDB. Der separate Schlüssel `fc.family.pilot.binding` enthält nur Projekt-ID, Epoche und erwartete UID. Eine Änderung der Bindung verleiht keine Berechtigung. Der Browser prüft die tatsächliche Auth-Identität und die Regeln entscheiden über die Zugriffe. Keine Token im Journal oder JSON-Export. Der Firestore-Cache bleibt im RAM. Einträge der Testanmeldung verschwinden mit dem isolierten Testprofil.

Beim [Erstabgleich](family-sync.md#lokale-vorschau-und-geprüfte-übernahme) erhält Firestore nur ausdrücklich bestätigte Änderungen. Eine neue aktive Zeile darf direkt mit einer ganzzahligen Menge von 1 bis 99 starten. Dadurch erfordert die Übernahme von zwei Äpfeln nur einen gemeinsamen Schreibvorgang von Zeile und Gerätezähler. Die bisherigen Rollen-, Revisions- und Pfadprüfungen bleiben erhalten. Die Auswahl und ihre einmalige Bestätigung sind lokale Clientlogik. Die Regeln können nicht nachweisen, welche Vorschau ein Mensch gesehen hat.

Die Installation erfolgt getrennt vom App-Build. Getestet mit Node 26.13.1, Java 25, Firebase JS SDK 13.5.1, CLI 16.0.0 und Firestore-Emulator 1.23.0. Die CLI hat Java 21 beim Start abgelehnt. Die [lokale Anleitung](../backends/firebase/README.md) beschreibt Voraussetzungen und Ergebnis. Die feste Projekt-ID beginnt entsprechend der [Firebase-Empfehlung](https://firebase.google.com/docs/emulator-suite/connect_firestore) mit `demo-`. Kein Deployment dieser Regeln in ein echtes Projekt.

## Geräte aufnehmen und entfernen (Ziel für die App)

### Erstes Gerät

Der Assistent zeigt die öffentliche Firebase-Webkonfiguration als QR und alternativ als lokal übertragbare Datei. Nur feste, versionierte Felder wie Projekt-ID, App-ID und Firebase-API-Key akzeptieren. Größe und Format begrenzen. Keine freien Serveradressen, Skripte oder Weiterleitungsziele. Projekt-ID vor der Anmeldung anzeigen. [Firebase-API-Keys](https://firebase.google.com/docs/projects/api-keys) identifizieren das Projekt. Die Berechtigung folgt aus Auth und Regeln.

Nach Zustimmung meldet sich das Gerät im ausgewählten Projekt anonym an. Es zeigt seine UID als Rückgabe-QR oder kopierbaren Text. Der Inhaber bestätigt genau diese UID im lokalen Assistenten. Der Assistent legt mit den Rechten des Projektinhabers die erste Admin-Mitgliedschaft und das Versionsdokument atomar an. Der Client darf sich niemals selbst zum ersten Admin erklären. Ein abgebrochener Erststart bleibt gesperrt.

### Weitere Geräte

Für den Piloten gibt es genau ein Admin-Gerät. Ein gemeinsam genutztes Wand-Tablet startet als normales Gerät. Die App-Auswahl eines Eltern-Avatars verleiht keine Rechte.

1. **Einladen.** Das Admin-Gerät erstellt eine zufällige Einladungs-ID mit mindestens 128 Bit Entropie und einen Eintrag mit Serverzeit und maximal zehn Minuten Laufzeit. Der QR enthält Projektkonfiguration, Protokollversion und Einladungs-ID. Kein Link mit Token in URL, Browserhistorie oder Analytics.
2. **Anfragen.** Das neue Gerät meldet sich mit eigener UID an. Die Einladung kann nur einmal von offen zu angefragt wechseln. Nur die eigene UID darf eingetragen werden. Die App zeigt auf beiden Geräten denselben kurzen Prüfwert aus Projekt, Einladung und anfragender UID. Der Prüfwert dient nur dem Vergleich. Ohne Kamera optionale lokale Dateiübertragung, niemals ein erratbarer Kurzcode als alleiniger Zugang.
3. **Bestätigen.** Der Verwalter vergleicht den Prüfwert am Gerät, wählt Lesen oder Mitbearbeiten und bestätigt. Die Transaktion erstellt die Mitgliedschaft für genau die angefragte UID und verbraucht die Einladung. Bei Abweichung abbrechen, sperren und neu einladen. Eine fotografierte Einladung allein gibt keinen Familienzugriff.
4. **Verbinden.** Erst nach bestätigter Mitgliedschaft beginnt der Erstabgleich mit Vorschau. Ein abgelehnter, abgelaufener oder wiederverwendeter QR kann keine Mitgliedschaft erzeugen. Vor einer späteren Bereinigung sicherstellen, dass alte IDs nicht erneut freigeschaltet werden können. Der Ablauf wird unabhängig von der Bereinigung durch die Regeln geprüft.

### Verlust, Entzug und Wiederherstellung

- Entzug online als Widerruf in der Mitgliedschaft speichern. Jede Datenanfrage prüft die aktive Mitgliedschaft. Bei Ablehnung Listener stoppen, wartende Änderungen sperren und die lokale Familienkopie einschließlich Journal entfernen. Offline bereits sichtbare Daten lassen sich nicht aus der Ferne sofort löschen. Nach erneuter Freigabe eine frische Identität verwenden.
- Abmelden entfernt lokal die Projektbindung, Firebase-Sitzung und Familienkopie. Online auch die eigene Mitgliedschaft widerrufen. Bei Offline-Trennung ausdrücklich auf den ausstehenden serverseitigen Entzug durch den Admin hinweisen. Kein automatischer Upload beim Wechsel des Projekts.
- Im [lokalen Trennungstest](family-sync.md#im-lokalen-piloten-geprüft) liest das Gerät seine eigene Mitgliedschaft in einer Transaktion und setzt bei normaler Rolle nur `active` auf `false`. Die Einkaufsdokumente und Cursor bleiben unangetastet. `inactive` bestätigt eine inaktive Mitgliedschaft. `admin-required` bedeutet, dass der Admin den Status prüfen und gegebenenfalls widerrufen muss. `owner-recovery` verweist auf den Projektinhaber. Beim lokalen Reset wird kein Widerruf ausgelöst. Die Familienkopie enthält keine Berechtigung und kann keine neue Anmeldung erzeugen.
- Geht das einzige Admin-Gerät verloren, bestätigt der Projektinhaber über einen separaten Wiederherstellungsschritt die UID eines neuen Geräts und sperrt die alte atomar. Keine Wiederherstellung über einen Familiennamen oder ein Backup. Projektinhaber bleibt die letzte Vertrauensinstanz.
- [Anonyme Konten](https://firebase.google.com/docs/auth/web/anonymous-auth) dürfen für diese Architektur nicht automatisch nach 30 Tagen bereinigt werden. Verlust des Browserprofils, Neuinstallation oder Verlust der Auth-Sitzung erfordert eine neue Kopplung. Eine unerkannte neue UID erbt keine Rechte.

## Regeln als Teil des Protokolls

Eine Familie pro Projekt. Alle folgenden Pfade sind Entwürfe. Alles außerhalb dieser Liste wird abgewiesen. Auch angemeldete Geräte ohne Mitgliedschaft erhalten keine Familieninhalte.

| Pfad | Lesen | Schreiben |
|---|---|---|
| `config/family` | Aktive Geräte | Nur Einrichtungswerkzeug mit Projektberechtigung. Enthält Schema, Mindestprotokoll und Datenepochennummer. |
| `devices/{uid}` | Eigener Status per Einzelabruf, Geräteübersicht nur Admin | Admin verwaltet normale Geräte. Eigenes Gerät darf ausschließlich sich selbst deaktivieren. Adminwechsel nur über den Inhaber. |
| `invites/{randomId}` | Nur Admin | Erstellen durch Admin, einmalige eigene Anfrage, Bestätigung oder Ablehnung durch Admin. Kein Auflisten durch Bewerber. |
| `epochs/{epoch}/shopping/{itemId}` | Aktive Geräte mit Leserecht für die aktuelle Epoche | Nur aktive Geräte mit Schreibrecht für Einkauf. Feldliste, Typen, Revision, Verfasser, Zeit und Größen prüfen. Keine physischen Löschungen durch Clients. |
| `epochs/{epoch}/cursors/{uid}` | Nur das aktive eigene Gerät | Nur eigener fortlaufender Zähler in derselben Transaktion wie die zugehörige Artikeländerung. |

Mitgliedschaft und Einladung gegenseitig per [getAfter](https://firebase.google.com/docs/firestore/security/rules-conditions) prüfen. Rollenänderungen dürfen keine Admin-Rechte erzeugen. Die Anfrage darf Ablaufzeit und Verwalter nicht ändern. Kein Client darf eine verbrauchte Einladung zurücksetzen. Kein Zugriff auf frühere Epochen. Abfragen gezielt trennen, denn [Rules filtern keine Ergebnisse](https://firebase.google.com/docs/firestore/security/rules-query). Admin-SDKs umgehen Firestore-Regeln. Daher das Setup-Werkzeug ausschließlich lokal unter Kontrolle des Projektinhabers einsetzen.

Abnahme gegen die [Local Emulator Suite](https://firebase.google.com/docs/firestore/security/test-rules-emulator) mit synthetischen Daten und Projekt-ID mit Präfix `demo-`. Für jeden Pfad erlaubte und verbotene Einzelzugriffe, Listen, Rollenwechsel, falsche Felder, veraltete Versionen, parallele Bestätigung, abgelaufene Einladungen und isolierte Teilwrites testen. Anzahl der Regelzugriffe je Transaktion prüfen. Anschließend erst mit zwei realen, getrennten Testprojekten die SDK-Kompatibilität prüfen.

## Betrieb und Kosten

Ziel ist ein Pilot ohne kostenpflichtige Dienste. Laut [Firestore-Kontingenten](https://firebase.google.com/docs/firestore/quotas) gelten für die eine kostenlose Datenbank pro Projekt unter anderem 50.000 Dokumentlesevorgänge, 20.000 Schreibvorgänge und 20.000 Löschungen pro Tag sowie 1 GiB Speicher und 10 GiB ausgehender Transfer im Monat.

Beispiel mit fünf Geräten, je zwei vollständigen Listenabrufen von 100 Dokumenten pro Tag und 200 bestätigten Aktionen. Das ergibt grob 1.000 initiale Lesevorgänge, bis zu 1.000 Änderungszustellungen und 400 Schreibvorgänge für Artikel und Zähler. Hinzu kommen Transaktionslesezugriffe, Regelprüfungen, Konflikte, Kopplung und erneute Verbindungen. Besonders bei reinem RAM-Cache können [Listener bei Wiederverbindung erneut berechnet werden](https://firebase.google.com/docs/firestore/pricing). Das Beispiel ist keine Kostengarantie.

Nur einen Listener pro Liste und aktivem Client führen, ungenutzte Abos beenden, keine periodischen Vollabfragen. Für den Wandbetrieb Wiederverbindungen, Zahl der Löschmarkierungen und 24-Stunden-Verbrauch messen. Bei Quotenfehlern lokal weiterarbeiten, Änderungen eindeutig als ausstehend kennzeichnen und Wiederholungen begrenzen. Kein automatisches Upgrade. Missbrauch der öffentlich erreichbaren Auth-Schnittstelle kann Kontingente erschöpfen. App Check pro Nutzerprojekt separat auf Machbarkeit prüfen.

## Grenzen vor Freigabe

Der Pilot bietet keine Ende-zu-Ende-Verschlüsselung. Der Projektinhaber und entsprechend berechtigte Serverkonten können Inhalte lesen. Kein Schutz voreinander auf einem bereits entsperrten gemeinsam genutzten Gerät. Vor der ersten Übertragung Empfänger, Datenumfang, lokale Kopien und Löschgrenzen zweisprachig erklären. Keine Inhalte, Tokens oder QR-Daten protokollieren. Datenschutzseite und Store-Angaben vor einem produktiven Rollout prüfen.

Projektwechsel und Upgrades benötigen eine Kompatibilitätsprüfung, einen getesteten Wiederherstellungsweg und eine Vorschau der Datenänderungen. Bei unbekannter Version keine Schreibvorgänge. Der Rückbau entfernt zuerst Zugriffe, dann ausdrücklich ausgewählte Daten und Auth-Konten. Unterkollektionen separat berücksichtigen. Keine automatische Projektlöschung.
