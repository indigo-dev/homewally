# HomeWally · Familiensynchronisation

Stand 18.12.2026 · Meilenstein 3 umgesetzt · [Backend und Gerätefreigabe](backend.md) · [Roadmap](roadmap.md)

## Meilenstein 3 · Weitere Familienbereiche

Stand 18.12.2026 · [Domänenmodell & Personenbindung](../src/lib/familyDomains.ts) · [Multi-Bereichs-Journal](../backends/firebase/domain-sync.mjs) · [Termin-Serien & Zeitzonen](../src/lib/localEvents.ts) · [Tests](../src/lib/familyDomains.test.ts) · [Journaltests](../scripts/family-domains-journal.test.mjs)

- **Stabile Personenzuordnung getrennt vom Geräterecht:** Familienmitglieder (`members`) tragen stabile `personId`s ohne Bezug zu Firebase-Auth-UIDs oder Geräterollen (`reader`/`editor`/`admin`). Foto-Avatare (`avatar.type === 'image'`) werden beim Abgleich entfernt und bleiben ausschließlich lokal. Das Entfernen einer Person bereinigt Referenzen bereichsspezifisch (Aufgaben bleiben unzugeordnet, Termine streichen die Person inkl. Ausnahmen, Essensplan leert `cookMemberId`, kindbezogene Stundenpläne erhalten eine Löschmarkierung), ohne jemals eine Geräteberechtigung zu entziehen.
- **Eigene Termine mit Serien, Ausnahmen und Zeitzonen:** `LocalEvent` unterstützt Serien-Enddatum (`until`), ausgelassene Termine (`exdates`), Einzeltermin-Überschreibungen (`overrides`) sowie IANA-Zeitzonen (`timeZone`) mit exakter Sommer-/Winterzeit-Berechnung über `Intl.DateTimeFormat`. Externe Kalender gehören nicht dazu, sie haben den eigenen Bereich `sharedCalendars`.
- **Automatischer Abgleich aktiver Familienbereiche (aktuell Regeln `v1.10`):** Alle auf einem verbundenen Gerät aktiven Familien-Wapps synchronisieren automatisch über die 24 in `src/lib/familyDomains.ts` registrierten `SYNC_DOMAINS` (`shopping`, `members`, `pinboard`, `myday`, `localEvents`, `meals`, `birthdays`, `school`, `waste`, `prepping`, `cleaning`, `reminders`, `pets`, `health`, `flatshare`, `games`, `weather`, `departures`, `study`, `timer`, `finance`, `meds`, `training`, `sharedCalendars`). Firestore-Regeln `v1.10` prüfen jede Domain serverseitig (`validDomain`). Strikt lokal bleiben alle `EXCLUDED_LOCAL_DOMAINS` (`cycle`, `photos`, `calendars`, `voice`, `launcher`, `reminderSnoozes`) sowie Foto-Avatare, Kaufhäufigkeiten und API-Schlüssel. *(Historischer Hinweis: Ursprünglich startete Meilenstein 3 unter `v1.2` mit 6 manuell schaltbaren Domains.)*
- **Konflikte, Löschung, Export & Offlinebetrieb je Bereich:** Jeder Bereich führt ein eigenes IndexedDB-Journal (`fc.family.domains`, Schlüssel `[projectId, epoch, uid, domain]`), atomare Cursor-Fortschreibung (`epochs/{ep}/domainCursors/{uid}`), Löschmarkierungen (`state: 'removed'` ohne verbleibende Nutzdaten), konfliktfreie Parallelbearbeitung anderer Einträge, wahlweise Übernahme des Familienstands oder Re-Base des lokalen Entwurfs sowie separaten Export/Import (`homewally-family-domain` v1) ausschließlich bestätigter Einträge. Epochen-Verdichtung (`--cloud-compact`) und Rückbau (`--cloud-teardown`) umfassen auch alle aktivierten Bereichs-Unterkollektionen.

### Schutz lokaler Änderungen, Selbstheilung und Lesekontingent

Stand 30.12.2026 · [Koordinator](../backends/firebase/domain-bridge.mjs) · [Live-Bestand](../backends/firebase/domain-live.mjs) · [Tests](../scripts/family-sync-safety.test.mjs)

- **Erst erfassen, dann übernehmen.** Lokale Änderungen kommen immer ins Journal, bevor ein Familienstand in die App geschrieben wird. Das Journal merkt sich zusätzlich den lokalen Stand des letzten Abgleichs (`baseline`). Änderungen und Löschungen ohne laufenden Abgleich werden so nach einem Neustart erkannt. Ein vollständig leerer Speicher nach dem Start gilt nicht als Löschung. Beim ersten Start nach dem Update fehlt dieser Stand noch, dann gilt einmalig der Familienstand.
- **Konflikte statt Überschreiben.** Jede Änderung bezieht sich auf die Version, die auf dem Gerät zu sehen war. Weitere Eingaben an einem strittigen Eintrag ändern den eigenen Entwurf, alle anderen Einträge laufen weiter. In der Familienverbindung wählt man die eigene Fassung oder den Familienstand. Bei Gesundheit, Medikamenten, Ausgaben, Schule, Training und verdeckten Notizen erscheint nur der Bereich, nie der Inhalt.
- **Keine Dauersperre.** Geht eine Antwort verloren und ein anderer Bereich schreibt zuerst, wird die Aktion geprüft und bei Bedarf mit neuer Nummer wiederholt. Früher gesperrte Bereiche lösen sich beim nächsten Abgleich.
- **Automatische Wiederholung** je Bereich ab 1 Sekunde, bei erreichtem Kontingent ab 1 Minute, höchstens alle 5 Minuten zuzüglich Streuung. Anhaltende Probleme stehen in der Familienverbindung.
- **Lesevorgänge.** Ein Bereich wird je App-Start einmal vollständig über sein Live-Abo gelesen, danach nur noch Geändertes. In der Simulation mit 300 Einträgen und zwei Geräten kostet eine Änderung unter 25 statt rund 1.200 Lesevorgänge, der Erst-Upload unter 2.400 statt rund 46.000. Zugriffe der Sicherheitsregeln kommen hinzu.
- **Listen in Listen.** Firestore kann sie nicht speichern. Das Raster eines Stundenplans reist deshalb verpackt ([Umwandlung](../backends/firebase/domain-codec.mjs)). Vorher wurde ein Stundenplan nie übertragen und hielt den ganzen Bereich Schule an.
- **Gleichzeitige Änderungen.** Lehnen die Regeln einen Schreibversuch ab, weil ein anderes Gerät denselben Eintrag gerade geändert hat, wird er mit dem neuen Stand wiederholt. Daraus wird ein sichtbarer Konflikt statt eines abgelehnten Geräts.
- **Emulatortests.** `npm run test:family:domains` prüft Regeln, Rollen, manipulierte Schreibzugriffe, Sperrung und Epochenwechsel ([Regeltests](../backends/firebase/domains.test.mjs)) sowie den Abgleich echter App-Daten aller 23 weiteren Bereiche zwischen zwei Geräten ([Sync-Tests](../backends/firebase/domains.sync-test.mjs)). Voraussetzung ist Java 25 im `PATH`. Alle Emulatorsuiten laufen auch in der CI.
- **Epochenwechsel ohne Verlust.** Die Verdichtung ([Ablauf](../backends/firebase/epoch-compact.mjs)) kopiert, schaltet um und gleicht dann beide Epochen noch einmal ab, weil Geräte bis zum Umschalten schreiben dürfen. Erst danach löscht sie die alte. Ein unterbrochener Lauf wird beim nächsten Aufruf fortgesetzt. Einträge mit `seq` 0 sind unberührte Kopien, geänderte überschreibt der Abgleich nie.
- **Journale ziehen mit.** Das Journal der neuen Epoche übernimmt in einer Transaktion das letzte ältere derselben Gerätebindung ([Übernahme](../backends/firebase/epoch-carry.mjs)): offene Änderungen, Konflikte, Beitritt zur Einkaufsliste und den Stand des letzten Abgleichs. Unveränderte Einträge werden auf die neue Version gesetzt, zwischenzeitlich geänderte werden zum Konflikt. Einträge, deren Löschmarkierung bereinigt wurde, entfernt das Gerät einmalig, statt sie wieder hochzuladen. [Tests](../scripts/family-epoch.test.mjs), [Emulatortest](../backends/firebase/epoch.sync-test.mjs).
- **Löschen auf dem Gerät.** Trennen und Zurücksetzen löschen die [Datenbanken](../src/lib/familyJournals.ts) `fc.family.pilot` und `fc.family.domains` vollständig, auch wenn die Abmeldung scheitert oder ein zweiter Tab offen ist. Ein bestätigter Entzug löscht die Bereichsjournale sofort. Jeder Start ohne Gerätebindung entfernt Reste. Die sichtbaren Inhalte der Wapps bleiben auf dem Gerät. [Tests](../src/lib/familyJournals.test.ts)
- **Umgesetzt, Test auf echten Handys offen.** [Gemeinsame Kalender](shared-calendars.md): Jedes Gerät teilt die Termine seiner Abos und Android-Kalender, nie Links oder Zugänge. Jedes Gerät fasst gleiche Termine beim Anzeigen zusammen. Der Schalter gilt je Kalender und ist anfangs aus. Der Bereich entscheidet Konflikte selbst: Nur das ladende Gerät ändert einen Kalender, Entfernen gewinnt.
- **Keine Rechte pro Bereich.** Alle verbundenen Geräte lesen alle geteilten Bereiche. [Produktentscheidung](product.md#teilen-in-der-familienverbindung)
- **Offen.** Ändert ein Gerät in der neuen Epoche einen Eintrag, bevor eine Änderung aus der letzten Sekunde der alten nachgetragen ist, gilt die neuere.

## Meilenstein 1 · Einkauf im Alltag

Stand 18.12.2026. Nur der Einkauf ist freigegeben. Die folgenden älteren Versuchsprotokolle dokumentieren die Entwicklung bis zu diesem Stand.

**Bedienung.** Die private Liste bleibt erhalten. Der Erstabgleich bietet Katalogartikel einzeln an. Private Eigenprodukte, Demo-Inhalte und Kaufhistorie bleiben lokal. Bei aktiver Familienliste lässt sich ein noch unbekanntes Produkt über die Suche ausdrücklich mit der Familie teilen. Der Name darf höchstens 80 Zeichen haben. Gleiche Namen auf unterschiedlichen Geräten können getrennte Artikel ergeben. Konflikte werden je Artikel aufgelöst. Die Ansicht zeigt beide Mengen und erlaubt die Übernahme des Familienstands.

| Prüfung | Beobachtung |
|---|---|
| Installierte private PWA und separates Android-Testpaket | Bestehende Gerätebindung nach APK-Update bestätigt. Milch aus der PWA und Brot aus Android erschienen auf dem jeweils anderen Gerät. Android erhöhte Milch auf zwei, die PWA hakte Brot ab. |
| Konkurrierende Änderungen | Nur die Android-WebView wurde offline geschaltet. Android hakte Milch ab, die PWA erhöhte auf drei. Nach Wiederverbindung wurde ein Konflikt angezeigt. Übernahme der drei und anschließendes Abhaken auf Android führten auf beiden Geräten zur leeren Liste. |
| Geräteentzug mit echten Firebase-Regeln | Die Administration entzog ausschließlich dem Edge-Lesegerät den Zugriff. Der Client zeigte den Widerruf an. Nach lokaler Trennung, neuer Einladung als PNG und übereinstimmenden Prüfwerten erhielt eine neue Geräte-ID Leserechte. Android blieb Editor. |
| Reguläre App | Im isolierten HTTPS-Test waren die Demo ausgeschlossen und die Konfiguration bis zur ausdrücklichen Anmeldung ohne Firebase-Zugriff prüfbar. Die Live-Tests nutzten getrennte Testpakete. |
| Edge-Neustart mit Emulator | Offlinejournal, Geräteentzug bei ausstehendem Schreibauftrag, getrennte Sicherung und Wiederherstellung, Selbstentzug und Offline-Reset bestanden. Die gemeinsamen Daten blieben erhalten. |
| Adminverlust | Simulierter REST-Commit mit Versionsprüfung und Ablehnung eines inaktiven Vorgängers. Kein Wechsel am echten Projekt. |

Die Projektprüfung mit `npm.cmd run check` bestand mit 651 Tests in 94 Dateien. Web-Build, nativer Build, separates Test-APK und die Emulatorläufe für Regeln, Einstellungen und Neustart waren erfolgreich. Die Prüfung der Produktionsabhängigkeiten mit npm audit meldete keine bekannten Schwachstellen. Der nachgeladene Browseradapter umfasst im Web-Build rund 234 kB gzip.

### Dauerlauf und Ressourcen

Am 18.12.2026 wurden mit zwei Edge-Profilen zwei vollständige Messpaare erfasst. Beim eigenen Produkt dauerten Hinzufügen und Abhaken 866 und 1.344 ms, bei Milch 952 und 1.334 ms. Nach einem Neustart der Testprofile endete der Lauf beim nächsten Zugriff auf die Milch-Schaltfläche mit einem Timeout der Teststeuerung. Auf Wunsch wurde die automatische Auswertung gestoppt und auf den weiteren Dauerlauf verzichtet. Die vier Werte erlauben keine Aussage zur Langzeitstabilität. Die Messung ist keine Voraussetzung für Meilenstein 2.

Pro bestätigter Änderung schreibt die App Artikel und Gerätecursor atomar. Bei 192 erfolgreichen Änderungen ergeben sich 384 Dokument-Schreibvorgänge für den Einkauf. Die aggregierten Projektzähler waren mit der vorhandenen Anmeldung nicht lesbar (HTTP 403). Die tatsächlichen Lese- und Schreibzahlen wurden nicht ermittelt. Keine zusätzlichen APIs oder Abrechnung aktiviert.

## Phase 5c · Drei Sitzungen im Spark-Testprojekt

Am 18.12.2026 liefen drei getrennte Firebase-SDK-Instanzen in einem Node-Prozess gegen das [private Testbackend](backend.md#phase-5c--testbackend-in-frankfurt). Die Verbindungen nutzten flüchtige Speicher und drei verschiedene anonyme Geräteidentitäten. Emulator und Cloud-Test verwenden dieselben [Einkaufstransaktionen](../backends/firebase/pilot.mjs). QR-Inhalt und Vergleichscode sind an das Projekt der jeweiligen Sitzung gebunden. Die Kopplung übertrug QR-Bildpunkte im Speicher. Die Trennung zwischen Projekten wurde lokal zusätzlich geprüft.

| Versuch | Ergebnis |
|---|---|
| Ohne Freigabe lesen oder sich selbst zum Admin machen | Firestore verweigerte beide Zugriffe. Auch eine noch unbestätigte Anfrage reichte nicht zum Lesen. |
| Zwei Einladungen getrennt scannen und Vergleichscodes prüfen | Admin bestätigte ein Gerät zum Bearbeiten und eines zum Lesen. Beide erhielten die vorgesehene Rolle. |
| Admin fügt eine Milch hinzu, Lesegerät versucht sie abzuhaken | Das zweite Gerät las Menge 1. Firestore verweigerte die Änderung des Lesegeräts. |
| Bearbeitungsgerät setzt Menge 3, Admin sendet seine erste Aktion erneut | Revision 2, Wiederholung als Duplikat erkannt. Alle drei Serverabfragen zeigten Menge 3. |
| Admin entzieht dem Bearbeitungsgerät die Freigabe | Direkter Serverzugriff verweigert, Geräteprüfung meldete den Entzug. |

Der Test belegt den serverseitigen Zugriffsschutz und den Abgleich über erneute Abfragen. Ausstehend sind Kamera, dauerhafte Gerätebindung, Live-Anzeige ohne manuelles Neuladen, Offline-Wiederanlauf und die 24-Stunden-Messung mit installierter PWA und Android-WebView. Die öffentliche Demo bleibt getrennt.

## Phase 5c · Wiederanlauf des Admin-Geräts

Der private Cloud-Pilot verwendet ein separates Edge-Profil. Der Firebase-Client speichert die anonyme Auth-Sitzung in IndexedDB. Der lokale Schlüssel `fc.family.pilot.binding` enthält Projekt-ID, Web-App-ID, Epoche und Geräte-ID. Der Eintrag ist kein Berechtigungsnachweis und gehört nicht ins JSON-Backup. Die App prüft die ursprüngliche Sitzung, bevor sie das Journal öffnet. Bei fehlender oder abweichender Identität erfolgt keine automatische Neuregistrierung. Die Freigabe und die Rolle kommen von Firestore.

| Test am 18.12.2026 | Ergebnis |
|---|---|
| Falsche Projekt-ID in den Einstellungen | Fehlermeldung vor der ersten Firebase-Anfrage des Browsers. |
| Richtige ID, ausdrückliche Anmeldung und separate Freigabe | Ein registriertes Gerät. Status synchronisiert, Rolle Admin. Private Liste blieb ausgewählt. |
| Edge vollständig schließen und mit demselben Profil neu starten | Gleiche Geräte-ID, bestätigte Adminrolle und keine weitere Registrierung. |
| Lokalen Server neu starten und das Profil über die neue Startfunktion öffnen | Einstellungen zeigen erneut den synchronisierten Admin. |
| Abweichende Web-App, Projekt, Epoche oder fehlende Bindung | [Automatisierte Tests](../scripts/cloud-device.test.mjs) bestätigen den Abbruch vor dem Sitzungsaufbau. |

Die [Freigabe](backend.md#phase-5c--erstes-dauerhaftes-gerät) erfolgte im Test über dieselbe Funktion wie beim Terminalbefehl. Die Tests liefen im Browser mit lokalem Entwicklungsserver und Internetverbindung. Eine installierte PWA, Android, ein Start ohne Netz und die Wiederherstellung nach Profilverlust sind damit noch nicht nachgewiesen.

## Phase 5c · QR-Kopplung im Browser

Am 18.12.2026 wurden zwei getrennte Edge-Profile auf demselben Windows-Rechner mit dem echten Firebase-Testprojekt verbunden. Der Kamerastream enthielt den tatsächlich vom Admin erzeugten QR als simuliertes Videobild. Das zweite Profil behält den Lesezugang. Die private Liste blieb ausgewählt.

| Prüfung | Beobachtung |
|---|---|
| Kamerazugriff abgelehnt | Die App zeigte einen Hinweis. Ein erneuter Versuch war möglich. Der separate [Kameratest](../backends/firebase/camera.test.mjs) prüfte auch den PNG-Import und den Abbruch. |
| QR erkannt | Der Videotrack endete. Die richtige Projekt-ID war sichtbar. Vor dem Bestätigen gingen vom zweiten Browser keine Anfragen an Firebase Auth, Token-Dienst oder Firestore. |
| Verbindung vor Admin-Freigabe versucht | Zugriff verweigert, keine aktive Rolle. |
| Beide Anzeigen verglichen | Identischer zehnstelliger Prüfwert für die neue Geräte-ID. Nach der Admin-Freigabe wartete der Gast auf seine eigene Bestätigung. |
| Am Gast bestätigt und Edge neu gestartet | Dieselbe UID und Rolle „Nur lesen“. Die Vorschau war verfügbar. Kein automatischer Erstimport. |

Der [Kamerascan](../src/settings/InvitationCamera.tsx) fragt nur Video an, verarbeitet Bilder lokal und beendet den Stream bei Erkennung, Abbruch, ausgeblendeter Seite oder nach einer Minute Bildsuche. [Formatprüfungen](../scripts/family-invitation.test.mjs) decken auch manipulierte und projektfremde Nutzdaten ab.

## Phase 5c · Live-Test mit PWA und Android

Am 18.12.2026 liefen die installierte Edge-PWA auf Windows und die separate Capacitor-Test-App auf einem physischen Android-17-Gerät gegen das private Spark-Projekt. Edge bestätigte den Standalone-Modus und den aktiven Service Worker. Die Gerätekamera erfasste den QR-Code vom PC. Der Prüfwert der offenen Einladung stimmte mit der Android-Gerätebindung und der Anzeige der PWA überein. Nach der Admin-Freigabe wurde der Wert auf Android erneut bestätigt. Der Erstabgleich enthielt keine privaten Artikel.

**Befund beim Scannen** · Ein erneuter Scan konnte den bereits angezeigten Prüfwert ausblenden. Bei einer offenen Anfrage muss nun zuerst „Andere Einladung verwenden“ gewählt werden. Beim Verwerfen bleibt der alte Prüfwert erhalten. Bei verweigertem Kamerazugriff bietet die Android-Testversion den direkten Weg in die App-Einstellungen. Nach dem Update des Testpakets war die Verbindung weiterhin als „Synchronisiert · Bearbeiten“ verfügbar.

| Aktion in der Oberfläche | Beobachtung auf dem jeweils anderen Gerät |
|---|---|
| PWA fügt Milch hinzu | Android zeigt Milch. |
| Android fügt Brot hinzu | Die PWA zeigt Brot. |
| Android erhöht die Milchmenge | Die PWA zeigt zwei Einheiten Milch. |
| PWA hakt Brot ab | Brot verschwindet auf Android. |
| Android hakt Milch ab | Milch verschwindet in der PWA. Beide Listen sind leer. |

Alle fünf Änderungen wurden ohne Neuladen über die Bedienoberflächen der laufenden Test-Apps geprüft. Die USB-Verbindung diente der Installation und Teststeuerung. Die Synchronisation lief über Firebase. Die fünf Beobachtungen liefern noch keine belastbare Latenzstatistik. Ausstehend sind der Rechteentzug zwischen physischen Geräten, der Offline-Wiederanlauf auf diesen Plattformen und die 24-Stunden-Messung.

## Ziel und Grenzen

Auf dem Handy Milch hinzufügen, auf dem Wand-Tablet abhaken und die Änderung auf beiden Geräten sehen. Das funktioniert auch nach einem Funkloch, einem Neustart oder einer doppelten Zustellung. Die Familie entscheidet einmal bewusst über das Verbinden. Ohne Einrichtung bleibt HomeWally vollständig lokal nutzbar.

**Abnahmeziel:** Bei stabiler Verbindung im Vordergrund sollen 95 von 100 Teständerungen innerhalb von fünf Sekunden auf dem zweiten Gerät sichtbar sein. Nach einer Unterbrechung müssen beide Geräte denselben bestätigten Stand erreichen oder einen verständlichen Konflikt zeigen. Für Hintergrundbetrieb und geschlossene Apps gibt es keine Sofortgarantie.

| Bereich | Entscheidung |
|---|---|
| Einkauf im Piloten | Eine gemeinsame Liste, Mengen und die zur Anzeige aktiver eigener Artikel nötigen Stammdaten. Lokaler Vorratskatalog, Ausblendungen und Kaufhäufigkeit bleiben privat. |
| Danach | Familienmitglieder mit stabiler Zuordnung, Aufgaben und selbst angelegte Kalendertermine. Für jeden Bereich gesonderte Freigabe und Konfliktregeln. |
| Spätere Entscheidung | Notizen, Schule, Geburtstage, lokale Ausgaben und weitere Wapps. Finanz- und Gesundheitsdaten bleiben bis zur gesonderten Prüfung lokal. |
| Ausgeschlossen | Links und Zugänge externer Kalender, Splid-Daten und Gruppencodes, API-Schlüssel, Sprachaufnahmen, Standorte, Fotos, Geräteoptionen, Launcher, Dashboard, Designs, Caches und Daten aus der Demo. |

## Lokaler Prototyp

Am 17.12.2026 mit drei getrennten Auth-Sitzungen gegen lokale Firebase-Emulatoren geprüft. [Anleitung](../backends/firebase/README.md) · [Testadapter](../backends/firebase/pilot.mjs) · [Integrationstest](../backends/firebase/pilot.test.mjs)

**Ergebnis am 17.12.2026** · In drei aufeinanderfolgenden Durchläufen mit jeweils frischen Emulatoren bestanden alle drei Tests für QR-Bild und Format, lokale Zieladressen sowie das vollständige Geräteszenario. Die erwarteten Ablehnungen wurden auf den Fehlercode `permission-denied` geprüft. Ein Verbindungsfehler würde den Test nicht bestehen.

| Schritt | Beobachtetes Ergebnis |
|---|---|
| A als ersten Admin einrichten | Selbstregistrierung und zweite Ersteinrichtung scheitern. Die Geräteübersicht enthält nur A. |
| B und C scannen gleichzeitig dieselbe Einladung | Genau eine Anfrage gewinnt. A bricht ab und erstellt eine neue Einladung. |
| B fragt an, A vergleicht den Prüfwert | B kann noch keine Familieninhalte lesen. Falscher Prüfwert, manipulierte UID oder Frist, unvollständige Freigabe und Admin-Rolle scheitern. |
| A bestätigt B zweimal parallel als Bearbeiter | Genau eine Freigabe gelingt. A sieht zwei Geräte. C kann die verbrauchte Einladung nicht nutzen. |
| A fügt Milch hinzu | Der Listener von B erhält die serverbestätigte Revision 1 mit Menge 1. Lokale Cache-Ereignisse zählen nicht als Nachweis. |
| C versucht auf die aktive Liste zuzugreifen | Einzelabruf, Listenabfrage, Listener, kombinierter Schreibversuch, Selbstfreigabe und fremde Gerätemetadaten werden verweigert. |
| A und B versuchen unzulässige Änderungen | Getrennte Artikel- oder Cursor-Schreibvorgänge, fremder Verfasser, unbekanntes Feld, Nummernlücke, falsche Epoche und physische Löschung scheitern. Die Zeile bleibt auf Revision 1. |
| B hakt Milch ab | A erhält über den Listener die Löschmarkierung mit Menge 0 in Revision 2. |
| Bestätigte Vorgänge erneut senden | Dieselbe Aktion bleibt ohne zweite Wirkung. Eine andere Aktion mit verbrauchter Nummer wird abgewiesen. |
| A und B fügen nach der Löschung parallel je eine Milch hinzu | Neue Generation, Revisionen 3 und 4. Beide sehen anschließend Menge 2. Ein Haken der alten Generation kann die neue Zeile nicht entfernen. |
| B bereitet das Abhaken bei Menge 2 vor, A erhöht auf 3 | Der veraltete Haken derselben Generation löst einen Konflikt aus. Menge 3 und Revision 5 bleiben erhalten. Bs Bestätigungszähler wird nicht erhöht. |
| B auf Lesen umstellen, dann sperren | Zuerst darf B nur noch lesen. Nach Entzug endet das laufende Abo. Neue Serverzugriffe und Reaktivierung scheitern. |
| A lehnt C ab oder die Frist verstreicht | Weder erneute Verwendung noch verspätete Anfrage oder Bestätigung verschaffen C Zugriff. |
| A geht verloren | Eine frische Ersatzsitzung übernimmt über das Inhaberwerkzeug. Eine falsche bisherige UID scheitert. Genau ein Admin bleibt aktiv, A verliert Zugriff, alte Einladungen verfallen, Menge 3 bleibt erhalten. |

Beim ersten Entzugstest endete das laufende Einkaufsabo im Emulator ohne Änderung der Artikelzeile nicht innerhalb von 90 Sekunden. Der Adapter wartet deshalb auf den serverbestätigten Mitgliedsstatus, bevor er das Abo startet, und beendet es bei Entzug oder Fehler selbst. Der Test prüft diesen Abbruch getrennt von serverseitig abgelehnten neuen Lese- und Schreibversuchen. Bereits empfangene Daten lassen sich dadurch nicht zurückholen.

Beim ersten Parallelversuch wurde ein Schreibvorgang mit `permission-denied` abgewiesen. Eine zwischenzeitlich erhöhte Revision kann dazu führen, dass die Regeln den alten Stand vor einer automatischen Wiederholung zurückweisen. Der Adapter prüft bei diesem Fehler neu die aktive Bearbeiterrolle und den bestätigten Artikelstand. Nur bei nachweislich höherer Revision wiederholt er dieselbe Aktion einmal zusätzlich. Die Regeln bleiben unverändert streng.

### Offlinejournal im Einkaufspiloten

Am 17.12.2026 wurde der Pilot für die Katalogzeile Milch in Epoche 1 um ein [IndexedDB-Journal](../backends/firebase/journal.mjs) erweitert. Es unterstützt Hinzufügen und Abhaken. Die [automatisierten Journaltests](../scripts/family-journal.test.mjs) und der [Emulatortest](../backends/firebase/pilot.test.mjs) verwenden `fake-indexeddb`. Der zusätzliche Browsercheck verwendete die native IndexedDB in Edge.

- Nach dem ersten bestätigten Abgleich speichert `enqueue()` den lokalen Entwurf und die Aktion gemeinsam. Erfolgreich ist erst der Abschluss der Transaktion. `view()` trennt Entwurf, bestätigte Zeile, Anzahl offener Aktionen und Konflikt. Die ursprüngliche Datenbank `fc.family.pilot` verwendete Projekt, Epoche, UID und Artikel als Schlüssel. Version 2 führt alle Artikel derselben Gerätebindung zusammen.
- `sync()` liest Mitgliedschaft, Konfiguration, Gerätezähler und Artikel in einer Servertransaktion. Nur das erste Element der Warteschlange erhält vor dem Versand eine feste Nummer. Nach unklarer Antwort bleibt genau dieser Versuch gespeichert. Bei passender Nummer und Aktions-ID übernimmt das Journal die bestätigte Basis und entfernt den Auftrag atomar. Eine abweichende ID sperrt den Versand.
- Pro Schlüssel erhält ein Sender für 30 Sekunden eine Besitzmarke, die er bei jedem lokalen Abgleich erneuert. Andere Tabs können weiter Änderungen einreihen. Bei Ablauf kann ein anderer Tab übernehmen. Verspätete Ergebnisse dürfen das Journal nicht überschreiben. Ein bereits gestarteter Netzwerkaufruf kann noch abschließen. Die Servertransaktion schützt gegen Doppelbuchungen.
- Bei fachlichem Konflikt bleiben die betroffene Aktion und ihre Folgeaktionen für diesen Artikel gesperrt. `discardConflict()` verwirft nach bewusster Entscheidung alle offenen Änderungen dieser einen Zeile. Bei unbekanntem Zählerstand ist das gesperrt. Ein Leser darf keine Änderungen senden. Bei bestätigtem Entzug wird die lokale Kopie einschließlich Warteschlange entfernt.

| Versuch | Ergebnis |
|---|---|
| Verbindungsfehler vor Übertragung, Journal schließen und erneut öffnen | Derselbe nummerierte Auftrag wird erneut versucht. Vier Änderungen gelangen in der ursprünglichen Reihenfolge zum Testadapter. |
| C erhält nach dem Admin-Wechsel eine neue Einladung und erhöht offline zweimal von 3 auf 5. Die erste Bestätigung geht nach dem Server-Commit verloren. | Der Emulator zeigt zunächst 4. Nach erneutem Öffnen findet das Journal beide Aufträge, erkennt die erste Bestätigung und endet bei 5 mit Zähler 2. |
| C hakt bei 5 ab, während der Admin auf 6 erhöht | Die Liste bleibt bei 6. Nach Verwerfen des Konflikts erhöht C mit Nummer 3 auf 7. |
| C bereitet einen weiteren Haken vor und wird vor dem Abgleich gesperrt | Lokale Kopie und Auftrag werden beim Wiederverbinden gelöscht. Die gemeinsame Menge bleibt 7. |
| Zwei Sender, Übernahme nach simulierter Zeitüberschreitung und verspätete Antwort nach Reset | Der zweite Sender wartet auf einen neuen Aufruf. Veraltete Rückmeldungen werden abgewiesen. |
| Simulierter voller Speicher, Projektwechsel, Rollenwechsel oder älterer Stand | Fehler werden gemeldet. Bereits gespeicherte Aufträge bleiben getrennt erhalten. |
| Manueller Browsercheck mit zwei Edge-Tabs desselben Ursprungs und simuliertem Adapter | Beide Tabs offline schalten, parallel je einmal hinzufügen und beide schließen. Nach erneutem Öffnen sind Menge 2 und zwei offene Aufträge vorhanden. |

**Grenzen des isolierten Journaltests** · Dieser Test öffnet das Journal erneut mit derselben UID und ruft den Abgleich ausdrücklich auf. Die separaten [Browserprüfungen](#automatischer-wiederanlauf) decken die erneute Anmeldung und den automatischen Abgleich ab.

### Mehrere Artikel und unabhängige Konflikte

Am 17.12.2026 auf die drei vorhandenen Katalog-IDs `milk`, `apples` und `bread` erweitert. Die [Aktionslogik](../backends/firebase/shopping.mjs) und die [Firestore-Regeln](../backends/firebase/firestore.rules) begrenzen den Versuch auf diese Auswahl. Die frühere Milchprobe oben beschreibt den Ausgangsstand. Der erweiterte Emulatortest fügt beim ersten Milchkonflikt bereits Äpfel hinzu.

**Reihenfolge und Wiederanlauf** · IndexedDB-Version 2 übernimmt das bisherige Milchjournal bei der ersten Öffnung in einer Upgrade-Transaktion. Auch die ID und Nummer eines bereits begonnenen Auftrags bleiben erhalten. Projekt, Epoche und UID bestimmen die gemeinsame Warteschlange und die Sendeberechtigung. Artikel haben weiterhin eigene Revisionen und Generationen. Eine Bestätigung muss zu Nummer, Aktions-ID und Artikel passen.

**Konflikte** · Nach einem fachlichen Konflikt und erneut geprüftem, unverändertem Gerätezähler verschiebt der Sender den Auftrag und alle Folgeaktionen desselben Artikels in einen separaten Bereich. Der nächste unabhängige Auftrag darf die freie Nummer nutzen. `view()` liefert Entwürfe, bestätigte Zeilen und die Liste der Konflikte. `discardConflict(itemId)` verwirft nur die lokalen Änderungen dieses Artikels. Eine neue Änderung kann anschließend auf dem aktuellen Stand aufbauen. Bei unklarer Netzantwort oder widersprüchlichem Zähler bleibt der gesamte Versand angehalten.

**Mengen und Leeren** · `enqueue('set', 'apples', 5)` setzt die Menge einer aktiven Zeile. Zulässig sind ganze Zahlen von 1 bis 99, mit 0 wird abgehakt. Ein bereits erreichtes Ziel derselben Generation benötigt keinen Schreibvorgang. `clearList(visibleRows)` erhält die bei Bestätigung sichtbaren Zeilen. Lokal geänderte oder gesperrte Positionen werden als übersprungen gemeldet. Die übrigen Haken werden lokal gemeinsam gespeichert und serverseitig einzeln geprüft. Teilerfolge bleiben erhalten. `clear()` entfernt dagegen ausschließlich die lokale Kopie der Gerätebindung.

| Prüfung | Beobachtung |
|---|---|
| Veralteter Haken bei Milch, anschließend Äpfel hinzufügen | Milch bleibt bei 6, Äpfel erhalten die freie Gerätenummer 3. Abhängige Änderungen an Milch bleiben auch nach erneutem Öffnen gesperrt. |
| Liste mit Milch und 5 Äpfeln leeren. Der Admin fügt inzwischen Brot hinzu und erhöht auf 9 Äpfel. | Milch wird entfernt. Brot bleibt mit Menge 1 erhalten. Die 9 Äpfel bleiben erhalten und nur Äpfel melden einen Konflikt. |
| Bereits erfüllter Haken oder identische Menge | Kein weiterer Schreibvorgang. Der Gerätezähler bleibt bei 9. |
| Aktive Menge 0, 1,5 oder 100, unbekannte ID oder unpassender Artikel im Cursor | Firestore verweigert die Zugriffe. |
| Bestätigung geht vor dem nächsten Artikel verloren | Erst den offenen Auftrag prüfen, dann Brot mit der Folgenummer senden. Keine doppelte Erhöhung. |
| Zwei Edge-Tabs mit echter IndexedDB und simuliertem Adapter | Parallel offline je einmal Milch und Äpfel hinzufügen. Nach Schließen und erneutem Öffnen bleiben beide Aufträge mit jeweils Menge 1 erhalten. |

Die isolierten Journaltests verwenden eine IndexedDB-Simulation. Die Integrationstests prüfen die Regeln separat gegen den lokalen Firebase-Emulator. Die App hat noch keine Konfliktansicht. Eigene Produkte und der vollständige Katalog sind offen.

### Automatischer Wiederanlauf

Am 17.12.2026 mit [Edge und den lokalen Emulatoren](../backends/firebase/restart.test.mjs) geprüft. Der [Sender](../backends/firebase/restart.mjs) wird nach dem Laden der bestätigten Gerätebindung gestartet. Ab dann benötigt der Test keinen manuellen Aufruf von `sync()`.

1. Beim ersten Verbinden darf eine neue anonyme Identität angelegt werden. Bei jedem Wiederanlauf lädt der Browser die vorhandene Firebase-Anmeldung aus IndexedDB. Projekt, Epoche und UID müssen zur lokalen Bindung passen. Bei fehlender oder abweichender Identität bleibt der Sender aus.
2. Nach Start, Rückkehr zum Fenster oder Netzwechsel prüft der Sender zuerst Rolle, Epoche und Serverstand. Online gespeicherte Aktionen und bestätigte Änderungen an Mitgliedschaft, Konfiguration oder Artikeln stoßen den Abgleich an. Gleichzeitige Auslöser werden zusammengefasst. Lokale Cache-Ereignisse zählen nicht als Bestätigung.
3. Ohne Verbindung dürfen berechtigte Geräte lokal weiterarbeiten. Bei vorübergehenden Fehlern startet der nächste Versuch nach 1, 2, 4, 8, 16 und schließlich 32 Sekunden, jeweils mit bis zu 25 Prozent zufälligem Zuschlag. Bei Quotenfehlern beginnt die Pause bei einer Minute. Das sind Zeitabstände des Piloten. Interne Wiederholungen des SDK können hinzukommen.
4. Eine noch gültige Sendeberechtigung eines anderen Tabs oder eines beendeten Prozesses wird respektiert. Bei belegtem Sender prüft der Pilot nach etwa drei Sekunden erneut. Ein Browserneustart kann dadurch die verbleibende Zeit der 30-Sekunden-Sperre plus das Prüfintervall kosten.
5. Bei Kontowechsel oder geänderter Bindung stoppt der Sender. Vor weiteren Schreibvorgängen und vor der Übernahme von Netzantworten wird die laufende Sitzung erneut geprüft. Ein bereits ausgelöster Server-Commit lässt sich nicht zurückholen. Ein bestätigter Entzug löscht die lokale Familienkopie. Ein bloßer Netzwerkfehler löscht keine Aufträge.

| Test | Ergebnis |
|---|---|
| Start ohne Bindung oder mit absichtlich abweichender UID | Der Browser verweigert den Wiederanlauf. Nur die ausdrückliche Ersteinrichtung darf eine neue Geräteidentität anlegen. |
| Nach dem Erstabgleich einen weiteren Apfel offline hinzufügen und Edge vollständig schließen | Vor dem Neustart sind zwei Äpfel bestätigt. Beim Start mit demselben Profil bleibt die UID gleich. Danach sind es drei Äpfel, das Journal ist leer und eine zweite Übernahme ist gesperrt. |
| Admin fügt Brot hinzu und wechselt die Rolle des Testgeräts | Das bestätigte Brot erscheint ohne manuellen Abruf. Der Sender wechselt zum Lesemodus und nach Freigabe zurück. |
| Milch offline hinzufügen und die Verbindung wiederherstellen | Eine Milch wird übertragen. Der gemeinsame Gerätezähler steht nach Übernahme, Erhöhung und Milch auf 3. |
| Offline erneut Milch hinzufügen, Gerät sperren und Edge neu starten | Der Auftrag wird verworfen, die Servermenge bleibt 1. |
| Simulierte Verbindungsfehler, Quotenpause, Projekt-, Epochen- und UID-Wechsel | [Sieben isolierte Tests](../scripts/family-restart.test.mjs) prüfen Wartezeiten, Abbruch, verspätete Antworten und erneute Rechteprüfung. |

**Abgrenzung** · Der Browser wird regulär geschlossen und mit Netzwerkzugang zum lokalen Testserver erneut gestartet. Kein harter Prozessabbruch, kein Start der PWA aus dem Offline-Cache und kein Hintergrunddienst bei geschlossenem Browser. Die Emulatoren laufen weiter. Android-WebView, Anbindung der echten privaten Liste und App-Oberfläche sind offen. Die Demo-Webseite, die Android-App und der Store `fc.shopping` bleiben unverbunden.

## Anschluss an den bestehenden Code

- [familyChanges.ts](../src/lib/familyChanges.ts) meldet nach erfolgreichem Speichern die Bereiche `shopping`, `todos` oder `localEvents` und die Quelle `local` oder `restore`. Das ist ein Hinweis zum Neuladen. Er enthält weder eine konkrete Aktion noch eine verlässliche Reihenfolge über Neustarts.
- [persisted.ts](../src/lib/persisted.ts) hält reguläre Stores in localStorage. [shopping.ts](../src/lib/shopping.ts) fasst Liste, eigene Artikel, Ausblendungen und Kaufhäufigkeit in `fc.shopping` zusammen. Ein Upload des kompletten Stores würde private Daten übertragen und parallele Änderungen überschreiben.
- [Backup](../src/lib/backup.ts), [Beispieldaten und Reset](../src/lib/demoData.ts) und [öffentliche Demo](../src/lib/publicDemo.ts) sind eigenständige Datenwege. Ein lokaler Import, eine Wiederherstellung, eine Demo-Aktion oder eine Bereinigung darf niemals eine entfernte Löschung oder Veröffentlichung auslösen.

### Gemeinsame Einkaufsaktionen

Phase 4a · 17.12.2026 · [Aktionen und Mengenregeln](../src/lib/shoppingActions.ts) · [Lokaler Speicher](../src/lib/shopping.ts) · [Integrationstests](../src/lib/shoppingActions.test.ts)

Die reguläre App verwendet für Benutzeraktionen jetzt eine gemeinsame Schreibstelle. `shoppingActions` übergibt die fachliche Aktion an `dispatch`. `reduceShopping` berechnet den Folgezustand ohne Speicherzugriff. Nur bei einer Änderung wird `fc.shopping` geschrieben. Die bestehende Behandlung von Speicherfehlern in `persisted` bleibt erhalten. Bei einem fehlgeschlagenen Einzelzugriff arbeitet die App im Arbeitsspeicher weiter. Der lokale Änderungshinweis ist keine Bestätigung einer Übertragung.

| Schreibweg | Verhalten |
|---|---|
| [Einkaufsmodul](../src/shopping/ShoppingModule.tsx) | Hinzufügen, Menge ändern, abhaken, Liste leeren und wiederherstellen. Ein eigener Artikel und sein Listeneintrag entstehen gemeinsam. Ausblenden und Löschen betreffen weiterhin das lokale Sortiment. |
| [Widget](../src/dashboard/widgets/ShoppingWidget.tsx) | Modul und Widget prüfen nach der Animation, ob noch derselbe Eintrag vorliegt. Eine zwischenzeitlich geänderte oder ersetzte Zeile bleibt erhalten. Nur erfolgreiches Abhaken erhöht die Kaufhäufigkeit und bietet Rückgängig an. |
| [Sprachsteuerung](../src/voice/apply.ts) | Beim Ausführen die aktuelle Liste lesen. Ein Mengenwunsch erzeugt pro Artikel eine Änderung ohne Zwischenstand mit Menge 1. Befehle, Sprachausgabe und die umgekehrte Reihenfolge beim Rückgängigmachen bleiben erhalten. |
| [Wapp-Schnittstelle](../src/modules/shoppingProviders.ts) | Essensplanung, Schule, Medikamente, Vorräte und WG nutzen die registrierte Einkaufsschnittstelle. Mengen werden in einem Schritt addiert. Entfernen über die Schnittstelle zählt nicht als Kauf. Die deaktivierte Einkaufs-Wapp nimmt keine Aufträge entgegen. |
| [Sprachgesteuerte Essensplanung](../src/voice/liveMeals.ts) | Essensplan und Zutaten bleiben in derselben lokalen Speichertransaktion. Rückgängig entfernt nur unveränderte Zutaten dieses Vorgangs. |
| Sicherung, Import, Demo und Reset | Diese Verwaltungswege bleiben beim privaten Speicher. Sie erzeugen keine Einkaufsaktionen für das Familienjournal. |

**Mengen** · Direkte Eingabe über das Sortiment und Sprachbefehle erhöhen bis 99. Die Wapp-Schnittstelle akzeptiert positive sichere Ganzzahlen und kann lokal größere Nachfüllmengen liefern. Ein weiterer Tipp reduziert solche Mengen nicht auf 99. Der Familienpilot unterstützt je Artikel höchstens 99. Vor der Verbindung muss die App größere lokale Mengen und externe Artikel ausdrücklich behandeln.

**Prüfung** · Sieben neue Integrationstests prüfen die tatsächliche Speicherung, einschließlich Mengenfolge 4 → 5 → 8 → 5 bei Wapp, Sortiment, Sprache und Rückgängig. Weitere Fälle decken eigene Produkte, verspätete Haken, Kaufhäufigkeit, leere Listen und ungültige Mengen ab. Im lokalen Produktionsbuild mit Edge unter de-DE und en-GB wurden zwei Milch im Widget abgehakt und wiederhergestellt, im Modul erneut abgehakt und wiederhergestellt und anschließend auf drei erhöht. Die Kaufhäufigkeit war danach unverändert. Die Sprachprüfung erfolgte mit geparsten Befehlen ohne Mikrofon.

### Wechsel zwischen privater Liste und Familienliste

Phase 4b · 17.12.2026 · [Listenwahl und Aktionen](../src/lib/shopping.ts) · [Lokaler Testadapter](../src/lib/familyShopping.ts) · [Integrationstests](../src/lib/shoppingActions.test.ts)

Beim Start ist `fc.shopping` aktiv. Im lokalen Test wählt `connectShopping(adapter)` den unabhängigen Familienstand aus und liefert eine Funktion zum Trennen zurück. Die App übernimmt dabei keine privaten Artikel. Beim Trennen liest sie wieder den privaten Speicher. Ein zwischenzeitlicher privater Import bleibt somit erhalten. Der Modus gilt für die laufende App-Sitzung. Die öffentliche Demo verweigert bereits den ersten Zugriff auf den Adapter.

| Situation | Geprüftes Verhalten |
|---|---|
| Verbinden und trennen | Die private Liste einschließlich eigener Artikel, ausgeblendeter Produkte, Kaufhäufigkeit und großer Mengen bleibt erhalten. Der normale Export liest weiterhin den privaten Speicher. |
| Gemeinsamer Stand | Modul, Widget, Sprache und Wapp-Schnittstelle lesen dieselbe aktive Liste. Der Testadapter simuliert eingehende Änderungen mit `receive`. Fernänderungen lösen weder Einkaufston noch private Schreibvorgänge aus. |
| Lesegerät | Die Liste bleibt sichtbar. Das Sortiment entfällt, die Haken sind gesperrt. Auch Sprache, Wapp-Aufrufe und alte Rückgängig-Aktionen können nichts schreiben. Admin und Bearbeiter dürfen ändern. |
| Wechsel während einer Aktion | Bei Listen- und Rollenwechsel verfallen alte Aktionsfunktionen. Ein verspäteter Haken prüft den Eintrag erneut. Beim Rückgängigmachen einer Sprachaddition bleibt eine inzwischen geänderte Familienmenge erhalten. Ein alter Trennaufruf kann keine neuere Verbindung schließen. |
| Katalog und Mengen | Milch, Brot und Äpfel mit jeweils 1 bis 99 Stück. Null entfernt einen Eintrag. Überschreitungen, eigene und externe Artikel sowie Demo-Einträge werden abgewiesen. Die private Wapp-Schnittstelle erlaubt weiter größere Nachfüllmengen. |
| Fehler | Der lokale Adapter akzeptiert nur den erwarteten Stand. Schlägt das Speichern fehl, gibt es keinen privaten Ersatzschreibvorgang, Erfolgston oder neuen Rückgängig-Auftrag. Die Sprachsteuerung meldet den Fehler auf Deutsch oder Englisch. |
| Essensplanung | Die manuelle Übernahme zählt einzeln angenommene Zutaten. Der kombinierte Sprachauftrag für Plan und Einkauf ist im Familienmodus gesperrt, weil seine lokale Transaktion das separate Journal nicht abdeckt. Planung ohne Einkauf bleibt möglich. |

**Prüfung** · Neun zusätzliche automatisierte Tests für Listenwechsel, Schreibwege, Leserecht, Fernänderungen, Fehler, Demo und Essensplanung. In Edge mit de-DE und en-GB bei 1280 × 800 geprüft. Ausgehend von zwei privaten Milch zeigte das Widget ein Brot mit Leserecht. Nach Freigabe wurde in der Wapp Milch ergänzt, abgehakt und wiederhergestellt. Nach dem Trennen waren wieder ausschließlich die zwei privaten Milch sichtbar.

**Grenze des Tests in Phase 4b** · Der Testadapter bestätigt synchron im Arbeitsspeicher. Phase 4c ergänzt den asynchronen Journaladapter mit eigener Prüfung im Emulator.

### Familienverbindung in den Einstellungen

Phase 4c · 17.12.2026 · [Startanleitung](../backends/firebase/README.md#familienverbindung-in-den-einstellungen-testen) · [Dialog](../src/settings/FamilyConnection.tsx) · [Browseradapter](../backends/firebase/browser.mjs) · [Edge-Test](../backends/firebase/settings.test.mjs)

Über **Einstellungen → Familie → Familienverbindung** ist der Einkaufspilot im lokalen Entwicklungsmodus `family` erreichbar. Der Adapter akzeptiert nur den Loopback-Host `127.0.0.1` mit dem Projekt `demo-homewally-pilot`. Der reguläre Build und die öffentliche Demo bieten keine Kopplung an. Der Assistent richtet in dieser Phase die Geräteverbindung mit dem laufenden Emulator ein. Die Bereitstellung eines echten Firebase-Projekts folgt in Phase 5.

| Schritt | Verhalten in der App |
|---|---|
| Erstes Gerät | Die anonyme Anmeldung liefert eine Geräte-ID. Das separate Terminalwerkzeug trägt den ersten Admin im leeren Emulator ein. Der Browser erhält keine Admin-Zugangsdaten für die Einrichtung. |
| Weiteres Gerät | Der Admin erzeugt eine QR-Einladung als PNG. Das zweite Gerät lädt die Datei. Beide zeigen einen Prüfwert. Erst nach Abgleich erteilt der Admin Lese- oder Schreibrecht. Die Voreinstellung ist Leserecht. |
| Erstabgleich | Je Artikel Familienmenge behalten, private Menge übernehmen oder addieren. Die Vorschau wählt keine privaten Artikel vor. Eigene Produkte, externe Artikel und Nachfüllmengen über 99 bleiben privat. Demoartikel werden ausgelassen. |
| Listenwahl | Das Gerät merkt sich die ausgewählte Liste. Beim Wechsel zur privaten Liste läuft der Abgleich der getrennten Familienliste weiter. Beim Neustart gelten die gespeicherte Gerätebindung und das lokale Journal. |
| Speichern | Der Adapter sammelt zusammengehörige Änderungen eines synchronen Aufrufs. `replaceVisible` prüft die gesehenen Versionen der betroffenen Artikel und schreibt gemeinsam in einer IndexedDB-Transaktion. Rückgängig und Erfolgston warten auf den lokalen Abschluss. Erst der Abgleich mit Firestore bestätigt die Übertragung. Die Anzeige trennt laufende Speicherung, ausstehende Aktionen, Offlinebetrieb, Wiederholung, Kontingent, Konflikt und Zugriffsentzug. |
| Konflikt | Der Dialog zeigt je Artikel Entwurf und Familienmenge. Nach bewusstem Verwerfen des Entwurfs gilt die Familienmenge. Für einen anderen Zielwert den Artikel anschließend neu bearbeiten. |
| Sicherung | Der JSON-Download enthält nur bestätigte Artikel. Eine geprüfte Datei lässt sich nach Vorschau als separate lokale Kopie speichern. Sie ändert keine der beiden Listen. |
| Trennen | Der Dialog warnt vor ausstehenden Änderungen und gegebenenfalls verbleibenden Freigaben. Der Online-Austritt eines Mitglieds widerruft die Freigabe. Offline oder beim Admin bleibt gegebenenfalls ein separater Eingriff nötig. Die private Liste bleibt erhalten. |

**Prüfergebnis** · Zwei getrennte Edge-Kontexte mit deutscher und englischer Oberfläche wurden per QR gekoppelt. Zwei private Milch pro Gerät ergaben nach expliziter Addition vier. Privat zeigte das zweite Gerät weiter zwei. Nach Neuladen, Abhaken und Rückgängigmachen im Widget sowie Erhöhen im Sortiment sah auch das erste Gerät fünf. Bei simuliertem Offlinebetrieb wurde die Position abgehakt, während das andere Gerät auf sechs erhöhte. Nach Wiederverbindung wurde der Konflikt aufgelöst. Die Sicherung enthielt sechs Milch. Nach Wiederherstellung als Kopie und Trennung sah das zweite Gerät privat zwei und das erste weiterhin sechs. Ein dritter Browserkontext mit Leserecht prüfte bei 360 × 720 die gesperrte Mengenauswahl, den deaktivierten Widget-Haken, eine abgewiesene Schreibaktion und die Breite des Dialoginhalts.

**Testgrenzen** · Der Browser-Test simuliert das Offline-Signal des Browsers. Für die Konfliktprüfung wartet er vor der Rückkehr ins Netz auf den bestätigten Stand des anderen Geräts. Eine reine lokale Mengenanzeige reicht dafür nicht aus. Separate Journaltests prüfen den Abbruch bei veralteten Zeilen, die atomare Rücknahme ungültiger Änderungen, Leserecht und große Privatmengen. Der Test umfasst keine Kamera, keine installierte PWA und keinen Android-Prozess. Die vollständige Geräteverwaltung einschließlich nachträglicher Rollenwechsel und Admin-Wiederherstellung ist weiterhin nur im separaten Labor geprüft.

### Geplanter Datenweg

```mermaid
flowchart LR
  UI[Modul, Widget, Sprache, Wapps] --> Actions[Einkaufsaktionen]
  Actions -->|lokal| Local[fc.shopping]
  Actions -->|verbunden| Journal[IndexedDB mit Aktionsjournal]
  Journal --> View[Lokale Listenansicht]
  Journal -->|online in Reihenfolge| Adapter[Firebase-Adapter]
  Adapter -->|Transaktion| Store[Firestore]
  Store -->|bestätigte Änderungen| Adapter
  Adapter -->|Revision prüfen| Journal
```

Der gemeinsame Kern entscheidet über Aktionen, Konflikte und Anzeige. Der Adapter kapselt Verbindung, Gerätestatus, Snapshot, Abonnement, transaktionales Anwenden und Abmelden. Er liefert fachliche Ergebnisse wie bestätigt, bereits angewendet, Konflikt, Zugriff entzogen, inkompatibel, Kontingent erschöpft oder vorübergehend offline. Keine Firebase-Objekte in React-Komponenten. Ein lokaler Testadapter muss dieselben Vertragstests bestehen.

| Geplanter Adapteraufruf | Vertrag |
|---|---|
| `connect(config)` | Nur nach Zustimmung initialisieren. Liefert Projekt und authentifizierte UID, noch keine Familieninhalte. |
| `watchMembership(session)` | Meldet Rolle, freigegebene Bereiche, Entzug und Versionswechsel. Ohne bestätigte Freigabe kein erstes Datenabo. |
| `watchShopping(session, epoch)` | Liefert zuerst einen vollständigen Stand, danach Änderungen mit Revision. Enthält auch Löschmarkierungen. Jedes Abo gibt eine Funktion zum Beenden zurück. |
| `applyShopping(session, action)` | Bestätigt genau einen Vorgang samt Ergebnisrevision oder liefert einen typisierten Fehler. Bei unklarer Antwort bleibt der Vorgang ausstehend. |
| `disconnect(session)` | Stoppt Abos und Sender. Mehrfaches Aufrufen bleibt folgenlos. Bereits unterwegs befindliche Writes können serverseitig abgeschlossen sein. |

Verbindungsstatus und Übertragungsstatus getrennt anzeigen. „Offline“ beschreibt die Verbindung, während „3 Änderungen ausstehend“ die lokale Arbeit beschreibt. Eine Verbindung allein bestätigt keinen erfolgreichen Abgleich.

Für die verbundene Liste die bestehenden Einkaufsaktionen auf das Journal abbilden. Die persönliche Kaufhäufigkeit und das Sortiment bleiben lokal. Erst nach erfolgreichem lokalem Commit Erfolg anzeigen. Eingehende Daten aktualisieren die Ansicht mit Quelle `remote` und lösen weder neue Aktionen noch erneute Töne oder Sprachantworten aus. Externe Wapps erhalten keinen direkten Backend- oder Tokenzugriff.

## Erstabgleich

### Ziel in der App

1. **Vertrauen und Zugriff.** Nur die reguläre App darf nach bewusster Zustimmung auf einem vertrauenswürdigen Gerät koppeln. Erst die [Gerätefreigabe](backend.md) vollständig bestätigen. Ohne bestätigte Rolle keine Familienabfragen.
2. **Vorschau.** Lokale und gemeinsame Anzahl, eigene Artikel und mögliche Überschneidungen zeigen. Demo-Zeilen und Demo-IDs entfernen. Beim ersten Gerät startet die Familie leer. Der Admin kann die lokale Liste ausdrücklich übernehmen.
3. **Beitreten.** Standard ist „Familienliste verwenden“. Die vorherige lokale Liste bleibt privat erhalten und wird während der Verbindung nicht über die Familienliste gelegt. Schreibberechtigte dürfen ausgewählte lokale Artikel einmalig hinzufügen. Keine stillschweigende Zusammenführung. Gleiche Katalog-ID wird einmal gezeigt, bei abweichenden Mengen fragt die App nach. Gleicher Name allein reicht bei eigenen Artikeln nicht als Identität.
4. **Bestätigen.** Nur die Auswahl als normale Aktionen einreihen. Bei Abbruch oder Neustart keine doppelte Übernahme. Ein Lesegerät darf keine Übernahme auslösen. Bei veralteter Vorschau die betroffenen Zeilen neu prüfen.
5. **Trennen.** Nach Hinweis auf noch nicht übertragene Änderungen zur bisherigen lokalen Liste zurückkehren. Familieninhalte nur auf ausdrücklichen Wunsch eines berechtigten Geräts als lokale Kopie übernehmen. Nie Daten zwischen zwei Projekten vermischen.

Während der Verbindung darf ein lokal ausgeblendeter Artikel auf der Familienliste nicht verschwinden. Eigene Artikel der Familie sind getrennt von gleichnamigen lokalen Produkten zu halten.

### Lokale Vorschau und geprüfte Übernahme

Stand 17.12.2026 · [Vergleich](../backends/firebase/first-sync.mjs) · [Journal](../backends/firebase/journal.mjs) · [Anleitung](../backends/firebase/README.md#erstabgleich-ausprobieren)

Die deutsch- und englischsprachige Terminalvorschau zeigt Beispieldaten ohne Schreibzugriff. Das Testprogramm für Edge ruft dieselbe Vergleichslogik im verbundenen Piloten auf. Die Eingabe hat die Struktur von `ShoppingState`. Der reguläre App-Store wird weder gelesen noch verändert.

- `previewFirst(readPrivate)` vergleicht nach dem ersten bestätigten Abgleich die privaten Positionen mit aktiven Familienzeilen. Erst bei leerer Warteschlange und ohne offene Konflikte ist die Vorschau verfügbar. Sie zeigt Mengen, Artikelzahlen, Überschneidungen und die Zahl der nur privat verfügbaren Artikel. Eigene Produkte und unbekannte Katalog-IDs bleiben privat. Demo-Markierungen und IDs mit `demo-` werden ausgeschlossen. Kaufhäufigkeit, Zeitstempel, ausgeblendete Produkte und eigene Produktnamen werden nicht übernommen.
- Ohne Auswahl bleibt die gemeinsame Liste unverändert. `personal` setzt für eine ausgewählte Position die private Menge. Dabei kann die Familienmenge sinken. `sum` addiert beide Mengen ausdrücklich. Mehr als 99, unklare doppelte IDs und nicht angebotene Positionen werden abgewiesen. Identische Zielmengen verursachen keinen Schreibvorgang. Ein Lesegerät darf die Familienliste ohne Übernahme verwenden.
- `cancel()` verwirft die Vorschau. `confirm(choices)` prüft Berechtigung und Serverstand erneut. Änderungen an ausgewählten privaten Mengen, Demo-Markierungen, Generationen oder Revisionen erfordern eine neue Vorschau. Bei einem Fehler vor dem lokalen Commit wird keine der ausgewählten Änderungen vorgemerkt.
- Das Journal speichert die einmalige Entscheidung und alle Aufträge in derselben IndexedDB-Transaktion. Ein zweiter Tab oder ein Neustart kann den Erstabgleich für diese Bindung nicht wiederholen. Nach einem lokalen Reset ist die alte Vorschau ungültig. Eine bewusst neu eingerichtete Bindung hat einen neuen lokalen Entscheidungsstand.
- Die Übertragung erfolgt anschließend einzeln je Artikel. Der Auftrag `adopt` schreibt die bestätigte Zielmenge nur bei unveränderter Ausgangsversion. Eine konkurrierende Neuerstellung wird nicht addiert. Spätere Konflikte bleiben auf die betroffene Position beschränkt. Die Bestätigung im Journal ist keine Zusage, dass bereits alle Artikel auf dem Server angekommen sind.

| Test | Ergebnis |
|---|---|
| Edge zeigt zwei private Äpfel, vier Milch und Demo-Brot. Nur Äpfel auswählen. | Vor der Bestätigung ist die Familienliste leer. Danach stehen ausschließlich zwei Äpfel darin. Die spätere Offline-Erhöhung bleibt nach dem Neustart genau einmal wirksam. |
| Im Emulator Leserecht vergeben, anschließend Brot von 1 auf 2 erhöhen | Die alte Auswahl scheitert zuerst an den Rechten und danach an der veralteten Menge. Nach erneuter Vorschau ergibt die ausdrückliche Addition von zwei privaten Broten die Familienmenge 4. Milch bleibt bei 7. |
| Zwei Tabs bestätigen gleichzeitig, anschließend das Journal erneut öffnen | Genau eine Bestätigung gelingt. Nur eine Aktion wird versendet. |
| Abbruch, Speicherfehler, geänderte private Liste oder Reset | Keine Übernahme. Bei simuliertem Speichermangel wird auch die Abschlussmarkierung zurückgerollt. |
| Ein anderes Gerät ergänzt Äpfel nach lokaler Bestätigung | Die neue Apfelmenge bleibt erhalten, die unabhängige Milchposition wird übertragen. |

Die [Journaltests](../scripts/family-journal.test.mjs) verwenden simuliertes IndexedDB. Der [Browsertest](../backends/firebase/restart.test.mjs) verwendet echte IndexedDB mit synthetischen Familien- und Privatdaten. Die vollständige Katalogunterstützung, Übernahme eigener Produkte und Integration in die App stehen aus.

## Datenmodell und Aktionen

Eine Zeile pro Artikel unter `epochs/{epoch}/shopping/{itemId}`. Die Epoche ist eine vom Projektinhaber verwaltete Generation des gesamten Datenbestands. Sie ändert sich nur bei kontrolliertem Neuaufbau. Die Generation einer einzelnen Zeile ändert sich bei jedem erneuten Hinzufügen nach einer Entfernung.

| Feld | Bedeutung und Prüfung |
|---|---|
| `itemId` im Pfad | Sprachunabhängige Katalog-ID oder eigene ID mit UUID. Vor dem Versand zulässige Zeichen, Länge und eindeutige Zuordnung prüfen. Keine Produktnamen im Pfad. |
| `kind`, `custom` | Katalogartikel werden lokal übersetzt. Eigene aktive Artikel tragen nur Namen, Emoji und Kategorie mit Längen- und Typgrenzen. Keine freien Zusatzfelder oder URLs. |
| `generation`, `revision` | Zufällige ID je Listenvorkommen und fortlaufende Revision je Artikelpfad. Neuer Eintrag beginnt bei 1, jede Änderung erhöht um genau 1. |
| `state`, `qty` | Aktiv mit ganzzahliger Menge 1 bis 99 oder entfernt mit Menge 0. Entfernte Zeilen enthalten keine privaten Artikeldetails. |
| `addedAt`, `updatedAt`, `writer`, `seq` | Bestätigte Serverzeiten, schreibende Auth-UID und ihre laufende Aktionsnummer. Sortierung bei Gleichstand per ID. Die Geräteuhr entscheidet nie über Gewinner. |

Eine Aktion enthält Projekt, Epoche, UID, laufende Nummer, Artikel-ID, betroffene Generation, Basisrevision, Typ und minimale Nutzdaten. Der Schlüssel aus Epoche, UID und Nummer identifiziert einen Versuch auch nach einem Absturz. Erst der Absender der Warteschlange vergibt die endgültige Nummer atomar und speichert sie vor dem Netzaufruf. Bis dahin lokale UUIDs verwenden. Ein bereits versandter Vorgang bleibt unveränderlich.

| Aktion | Regel bei paralleler Änderung |
|---|---|
| Hinzufügen oder Erhöhen | Mengenänderung als Delta auf die aktuelle aktive Generation anwenden, höchstens 99. Zwei Geräte fügen erstmals je eine Milch hinzu und erhalten Menge 2. Den zweiten Erstellungsversuch nur zusammenführen, wenn die beiden Geräte vom selben vorherigen Leerstand ausgingen. Dazu die Startrevision der aktiven Generation als `createdRevision` mitführen. |
| Menge setzen | Bei passender Generation und Revision setzen. Ist das Ziel bereits erreicht, als erledigt behandeln. Sonst beide Werte anzeigen und Entscheidung verlangen. Menge 0 ist eine Entfernung. |
| Abhaken | Bei unveränderter Zeile eine Löschmarkierung schreiben. Zwei Haken auf derselben Generation entfernen nur einmal. Bei inzwischen erhöhter Menge nachfragen. Kaufhäufigkeit bleibt gerätespezifisch. |
| Verspätete Änderung | Eine gelöschte oder ersetzte Generation niemals automatisch wiederbeleben oder abhaken. „Erneut hinzufügen“ erzeugt bei Bedarf eine neue Generation. |
| Liste leeren | Nur die beim Bestätigen sichtbaren IDs und Revisionen entfernen. Spätere Ergänzungen behalten. Einzelne Aktionen nacheinander ausführen und Teilerfolg anzeigen. |
| Rückgängig | Nur ungesendete Aktionen lokal zurücknehmen. Sonst eine neue Gegenaktion nach Bestätigung senden. Eine inzwischen erneut hinzugefügte Milch weder löschen noch verdoppeln. |
| Artikel aus privatem Sortiment entfernen | Nur lokal ausblenden. Eine aktive Familienzeile bleibt erhalten, bis sie ausdrücklich von der Liste genommen wird. |

Kein Last-Write-Wins für die gesamte Liste. [Firestore behandelt konkurrierende Dokumentänderungen standardmäßig nach der letzten Schreiboperation](https://firebase.google.com/docs/firestore/manage-data/enable-offline). Deshalb muss der Adapter den aktuellen Stand in einer Transaktion prüfen.

## Offline, Reihenfolge und Wiederholung

1. **Lokal sichern.** Bestätigte Basis, ausstehende Aktionen, Konflikte und letzte bestätigte Aktionsnummer in einer IndexedDB-Datenbank getrennt nach Projekt, Epoche und UID speichern. Neue Aktion und sichtbaren Entwurf in einer Transaktion festhalten oder die Ansicht aus Basis und Journal berechnen. Bei vollem Speicher keine erfolgreiche Sicherung bestätigen. Keine parallelen maßgeblichen Kopien in localStorage.
2. **Verbinden.** Aktive Rolle, Epoche und Protokoll prüfen, aktuellen Snapshot abonnieren. Nur bestätigte Serverstände als Basis verwenden. Ältere Revisionen ignorieren. Eine ausstehende eigene Aktion bei Eingang ihrer Bestätigung in derselben lokalen Transaktion entfernen, damit sie nicht doppelt sichtbar wird.
3. **Senden.** Pro Geräteidentität nur einen aktiven Sender und höchstens eine nummerierte Aktion gleichzeitig zulassen. Mehrere Tabs teilen das Journal. Eine atomare lokale Besitzmarke mit Ablauf und neuer Besitzerkennung schützt den Wechsel nach Absturz. Vor jedem Fortschreiben Besitz erneut prüfen. Kein Versand bei unbekanntem Status des vorherigen Vorgangs.
4. **Online bestätigen.** In einer [Firestore-Transaktion](https://firebase.google.com/docs/firestore/manage-data/transactions) zuerst Cursor und Artikel lesen. Der Cursor speichert letzte Nummer, Aktions-ID, Artikel und Ergebnisrevision. Bei identischer Nummer und Aktion nur die Bestätigung zurückgeben. Eine abweichende ID bei gleicher Nummer oder eine Lücke stoppt den Versand. Sonst aktuelle Generation und Revision prüfen, dann Artikel und Cursor atomar speichern. Die wiederholbare Transaktionsfunktion hat keine UI-Nebenwirkungen. Keine Transaktion im Offlinezustand starten.
5. **Konflikt.** Bei sicher festgestelltem Konflikt ohne Commit die Aktion samt abhängigen Änderungen dieses Artikels zur Entscheidung parken. Die Nummer wird erst nach bestätigtem unverändertem Cursor für den nächsten Vorgang freigegeben. Bei unklarer Netzantwort ausschließlich dieselbe Aktion erneut prüfen. Ein fachlich identischer Stand benötigt keinen weiteren Write. Spätere lokale Aktionen auf bereits bestätigte Vorgänger derselben Zeile beziehen.
6. **Wiederaufnahme.** Bei Netzfehlern mit wachsendem Abstand und Zufallsanteil erneut versuchen, bei Rückkehr in den Vordergrund Verbindung und Rechte prüfen. Bei Quotenfehlern längere Pause mit sichtbarem Hinweis. Bei fehlender Berechtigung keine Endlosschleife. Neue Projektbindung darf nie ein altes Journal senden.

**Löschungen:** Löschmarkierungen bleiben im regulären Betrieb bestehen, damit Offline-Clients eine verschwundene Zeile nicht als erstmaliges Hinzufügen interpretieren. Die App zeigt Epoche, aktive Artikel und Löschmarkierungen unter **Familienverbindung → Diagnose & Speicher** an. Zur Bereinigung bietet der Assistent (`--cloud-compact`) einen geprüften Epochenwechsel mit Übernahme aller aktiven Artikel in `epochs/{epoche+1}/shopping`, atomarer Epochen-Erhöhung in `config/family` (alte Schreibpfade werden durch die dynamischen Regeln sofort gesperrt) und anschließender Bereinigung der alten Epoche. Verbundene Geräte melden `epoch-changed` und verbinden sich gezielt neu. Kein zeitgesteuertes Löschen allein nach Geräteuhr.

## Sicherung, Wiederherstellung und Datenschutz

### Im lokalen Piloten geprüft

Stand 17.12.2026 · [Sicherungsformat](../backends/firebase/backup.mjs) · [Trennung](../backends/firebase/restart.mjs) · [Tests](../scripts/family-backup.test.mjs) · [Edge mit Emulatoren](../backends/firebase/restart.test.mjs)

**Private Sicherung** · Der bestehende [App-Export](../src/lib/backup.ts) enthält die private Einkaufsliste. Ein [Regressionstest](../src/lib/backup.test.ts) prüft den vollständigen Rückweg, ältere Konfigurationsdateien und die Trennung von Gerätebindung und lokaler Familienkopie. Der vollständige App-Export kann weiterhin vertrauliche Kalenderlinks und Proxy-Daten enthalten. Er ist kein Austauschformat für die Familie.

**Separate Familienkopie** · Nur der ausdrückliche Aufruf `exportFamily()` liest bei aktiver Online-Berechtigung den bestätigten Stand. Leserecht reicht. Enthalten sind ausschließlich Format, Version und aktive Katalog-IDs mit Menge. Offene Aktionen, Konfliktentwürfe, entfernte Zeilen, Projekt, UID, Anmeldung, Rollen, Zeitstempel und Gerätezähler fehlen. Die JSON-Kopie ist unverschlüsselt und kann nach einer Trennung weiterhin lokal vorliegen.

```json
{"format":"homewally-family-shopping","version":1,"list":[{"itemId":"milk","qty":1},{"itemId":"apples","qty":3},{"itemId":"bread","qty":1}]}
```

**Wiederherstellung** · `previewRestore(text)` prüft das Format und zeigt die Artikel sowie einen möglichen Ersatz der bisherigen Kopie an. Nur `confirm()` schreibt diese Daten nach `fc.family.pilot.restored`. Der bestehende Wert wird unmittelbar vorher erneut verglichen. Eine zwischenzeitlich geänderte Kopie, fremde Felder, doppelte IDs, falsche Mengen oder eine unbekannte Version führen zum Abbruch. `restoredList()` stellt die separate Kopie lokal bereit. Die private Liste, die aktive Familienliste und das Journal bleiben unverändert. Eine spätere Übernahme erfordert erneut eine bewusste Auswahl. Die Wiederherstellung selbst erzeugt keine Übertragung.

**Trennung und Reset** · `prepareExit('disconnect')` und `prepareExit('reset')` liefern vor der Entscheidung die Zahl offener Aktionen einschließlich geparkter Änderungen, betroffene Konflikte, unklare Bestätigungen und den erwarteten Status der Mitgliedschaft. Abbrechen verändert nichts. Bei offenen Aktionen muss das Verwerfen ausdrücklich bestätigt werden. Bei fortbestehendem Zugriff ist eine weitere Bestätigung nötig. Änderungen an den vorgemerkten Aufträgen, der Gerätebindung oder der Verbindung machen die Entscheidung ungültig.

| Vorgang | Lokal | Im Familienprojekt |
|---|---|---|
| Sitzung schließen | Journal und Anmeldung für den Wiederanlauf behalten | Unverändert |
| Normales Gerät online trennen | Familienjournal, Bindung und Sitzung entfernen. Private Liste und ausdrücklich wiederhergestellte Kopie behalten. | Eigene Mitgliedschaft deaktivieren. Bei unbestätigtem Widerruf Admin zur Prüfung auffordern. |
| Offline trennen | Wie online, mit Hinweis auf ausstehenden Entzug | Admin muss die Mitgliedschaft widerrufen. Kein späterer automatischer Widerruf. |
| Admin-Gerät trennen | Auf Wiederherstellung durch den Projektinhaber hinweisen | Der einzige Admin kann sich nicht selbst sperren. |
| Lokaler Einkaufsreset | Zusätzlich die private Testliste und die wiederhergestellte Kopie entfernen | Kein Schreibzugriff auf Familienliste oder Mitgliedschaft. Verbleibendes Gerät separat sperren. |

**Testergebnisse** · Edge hat die Beispielkopie wiederhergestellt, die private Liste beim Trennen behalten und die eigene Mitgliedschaft online deaktiviert. Die erneute Kopplung erhielt eine andere UID. Beim Offline-Reset mit einer ausstehenden Änderung verhinderte der Pilot zuerst das unbeabsichtigte Verwerfen. Nach Bestätigung waren die lokalen Schlüssel entfernt und die Mitgliedschaft noch aktiv. Der Test verglich den kompletten Stand des anderen Geräts vor und nach beiden Vorgängen. Alle Artikel blieben unverändert.

Isolierte Tests prüfen zusätzlich einen zweiten Tab, ungültige Dateien, Speicherfehler, unbestätigten Widerruf und verspätete Serverantworten. Eine bereits übermittelte Änderung kann noch wirksam werden. Das Verwerfen verhindert den weiteren Versand und nimmt keinen abgeschlossenen Servervorgang zurück.

**Grenze** · Der Reset betrifft den Einkaufspiloten im isolierten Browserprofil. Die lokalen Einstellungen unterstützen Sicherung, Wiederherstellung und Trennung. Die Verknüpfung mit dem vollständigen Werksreset und die Dateiauswahl in der installierten PWA und Android-App stehen aus.

### Vorgaben für die App

| Ereignis | Erwartetes Verhalten |
|---|---|
| Reguläres JSON-Backup | Bisherigen lokalen Stand erhalten. Keine Auth-Daten, UID-Bindung, Einladungen, Tokens, Cursor oder ausstehenden Netzwerkaktionen exportieren. Familienliste im Piloten separat und ausdrücklich als Datenkopie sichern. |
| Backup importieren | Lokale Daten wiederherstellen, verbundenen Familienstand und Journal unverändert lassen. Eine spätere Übernahme erfolgt ausschließlich über die Vorschau. Alte Backups ohne Sync-Felder funktionieren weiter. |
| Lokaler Werksreset | Sender zuerst anhalten, Familienkopie, Journal, Auth-Sitzung und Projektkonfiguration auch außerhalb der bisherigen `fc.`-Schlüssel entfernen. Andere Geräte und Cloud-Inhalte bleiben erhalten. |
| Beispieldaten in der regulären App | Im verbundenen Bereich keine Demo-Änderungen in die Warteschlange aufnehmen. Demo-Laden und Entfernen dürfen nur die private Liste betreffen. |
| Entzug oder Projektwechsel | Alten Listener und schwebende Rückrufe durch Sitzungskennung entwerten. Kein Zugriff aus der neuen Sitzung. Verhalten bei Offline-Entzug siehe [Backend](backend.md). |

## Bedienung und Abnahme

Der lokale Einstieg liegt unter „Einstellungen → Familie → Familienverbindung“. Im Alltag reicht der letzte bestätigte Stand. Nur bei ausstehenden Änderungen, fehlendem Zugriff oder Konflikten einen Hinweis mit konkreter Aktion zeigen. Ein Offline-Haken darf „Lokal gespeichert“ melden. „Auf allen Geräten angekommen“ ist ohne Empfangsbestätigungen unzulässig. Auf Lesegeräten alle Schreibwege einschließlich Sprachbefehlen und Widgets sperren. Rückmeldungen, Hilfen und Konfliktdialoge in Deutsch und Englisch, in allen sechs Designs und beiden Farbmodi prüfen.

| Test mit zwei Geräten | Erfolgskriterium |
|---|---|
| A fügt Milch hinzu, B Brot, beide offline | Nach Neustart und Wiederverbindung stehen beide Produkte auf beiden Geräten. Reihenfolge der Verbindungen ist unerheblich. |
| Beide erhöhen Milch um eins, Antwort an A geht verloren | Aus 1 wird 3. Wiederholung nach Absturz erhöht nicht erneut. Auch zwei Browser-Tabs verdoppeln nichts. |
| A hakt ab, B fügt später erneut hinzu | Ein alter Haken oder Undo entfernt die neue Generation nicht. |
| A leert die Liste, B fügt Äpfel hinzu | Äpfel bleiben. Gleichzeitig bearbeitete Zeilen werden zur Klärung angezeigt. |
| Gerät wird offline entzogen | Nach Verbindung kein Upload, kein neuer Abruf, lokale Familienkopie wird entfernt. |
| Familie A wechselt zu Projekt B | Keine fremden Daten, auch bei verspäteten Listener-Antworten oder nicht gesendeten Aktionen. |
| Import, Reset, Demo, fehlende Berechtigung oder voller Speicher | Keine ungewollte Veröffentlichung, kein stummer Verlust und keine verteilte Löschung. |
| Modul, Widget, Sprache, Undo, DE/EN | Gleicher Stand, passende Rechte, keine doppelte Ansage. App ohne Projekt und Demo starten ohne Firebase-Anfragen. |

Erst nach diesen Nachweisen folgt die Erweiterung auf persönliche Zuordnungen. Eine Person im Familienkalender ist kein Gerätezugang. Beim Entfernen einer Person müssen Referenzen getrennt von der Geräteberechtigung behandelt werden.
