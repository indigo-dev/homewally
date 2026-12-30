# HomeWally · Kalender-Abos für die ganze Familie

Stand 30.12.2026 · **Entwurf, noch nicht umgesetzt** · [Persona Kalender](personas/calendar.md) · [Familienabgleich](family-sync.md) · [Produktausrichtung](product.md#teilen-in-der-familienverbindung) · [Integrationen](integrations.md)

## 1. Ziel

Ein Gerät lädt die abonnierten Kalender, am besten das Wand-Tablet. Alle verbundenen Geräte zeigen dieselben Termine, auch iPhones ohne Cloudflare Worker.

Heute bleiben Abo-Link, Personenzuordnung und Termine auf dem Gerät, auf dem der Link eingetragen ist. Jedes Gerät zeigt deshalb einen anderen Kalender.

| Enthalten | Nicht enthalten |
|---|---|
| ICS-Abos aus **Einstellungen → Kalender** | Android-Systemkalender und CalDAV. Sie haben heute keine Personenzuordnung (Ausbau, §10). |
| Termine nur lesen, auf allen Geräten und in allen Kalenderansichten | Termine in fremden Kalendern ändern |
| Offline der zuletzt geteilte Stand | HomeWally-Termine in Google, Apple oder Outlook anzeigen |

## 2. Entscheidungen

| Frage | Festlegung | Grund |
|---|---|---|
| Was wird geteilt? | Fertige Termine und Personenzuordnung. **Nie der Link**, auch nicht Zugangsschlüssel oder Worker-Adresse. | Der Link ist ein Geheimnis und gibt Zugriff auf den ganzen Kalender. |
| Wer teilt? | Jedes Gerät mit **Bearbeiten** oder **Administration**, das den Geräteschalter einschaltet. Empfohlen ist genau eines, das Tablet. | Es läuft durchgehend. Technisch müssen zwei Geräte nebeneinander funktionieren, etwa beim Tablet-Tausch. |
| Voreinstellung | **Aus**, auch nach einem Update | Ein Arbeitskalender darf nie durch ein Update bei allen landen. |
| Auswahl einzelner Kalender | Keine. Eingeschaltet teilt das Gerät alle aktiven, zugeordneten Abos. | Wer einen Kalender für sich behalten will, abonniert ihn auf dem eigenen Handy und lässt den Schalter dort aus. |
| Ende des Teilens | Die Kopie wird bei allen entfernt, das Abo bleibt auf dem ladenden Gerät. | Niemand soll mit veralteten Terminen planen. |
| Notizen | Werden bis 500 Zeichen geteilt. Bestätigt am 30.12.2026. | Gleiche Informationen auf allen Geräten. Einwahldaten in Notizen sind damit für alle verbundenen Geräte lesbar. |
| Erinnerungen | Geräte mit fester Person erinnern nur an eigene und gemeinsame Termine. Bestätigt am 30.12.2026. | Sonst klingelt jedes Handy für alle. |
| Leserechte | Keine. Alle verbundenen Geräte sehen alles Geteilte. | [Ein Haushalt teilt alles](product.md#teilen-in-der-familienverbindung) |

**Warum das nicht dem abgelehnten Schalter pro Wapp widerspricht:** Dort entstehen beim Ausschalten zwei getrennt bearbeitbare Bestände. Geteilte Abos sind nur eine lesbare Kopie. Ausschalten entfernt die Kopie, es gibt nichts zusammenzuführen.

## 3. Verhalten für Anwender

### Einschalten

Unter **Einstellungen → Kalender** steht bei bestehender Familienverbindung der Schalter **„Kalender dieses Geräts mit der Familie teilen“**. Ohne Verbindung ist er ausgeblendet.

Vor dem ersten Teilen zeigt ein `<ConfirmDialog>`:
- die Namen der Kalender mit ihren Personen und dem Zusatz „nur Belegt“, falls gesetzt
- dass alle verbundenen Geräte und die Person mit dem Google-Konto die Termine samt Notizen lesen können
- bei einem Gerät mit fester Person zusätzlich, dass das Wand-Tablet dafür besser geeignet ist
- im Browser zusätzlich, dass nur geladen wird, solange HomeWally offen ist

Mit **Nur lesen** ist der Schalter gesperrt und nennt den Grund. Später hinzugefügte Abos werden ohne weitere Rückfrage geteilt. Das Formular für neue Abos sagt das an Ort und Stelle.

Beim Beitritt zur Familie verliert ein Gerät heute die Personenzuordnung seiner Abos. Kalender ohne Person werden nicht geteilt. Der Dialog nennt sie einzeln und führt zur Zuordnung.

### Anzeigen

- Geteilte Termine verhalten sich wie eigene Abos: Personenfilter, Farben, Widgets, Mein Tag, Sprache und Erinnerungen.
- Die Termindetails nennen den Kalendernamen und **„Geteilt · nur lesen“**.
- **Einstellungen → Kalender** listet geteilte Kalender getrennt von den eigenen Abos, mit Personen und Zeitpunkt der letzten Aktualisierung.
- Ist ein Kalender seit mehr als 24 Stunden nicht geladen, steht dort „Zuletzt aktualisiert am …“. Kalender und Widget zeigen einen ruhigen Hinweis. Die Termine bleiben sichtbar.

### Erinnerungen

Heute erinnert jedes Gerät an alle Termine, die es kennt. Mit geteilten Kalendern würde jedes Handy für alle klingeln. Deshalb erinnert ein Gerät mit fester Person nur an deren Termine und an solche, die alle betreffen. Das Wand-Tablet erinnert weiter an alles. Die Regel gilt für alle Termine, nicht nur für geteilte.

### Teilen beenden

Beenden heißt: Die Kopie verschwindet bei der Familie, **das Abo selbst bleibt** auf dem Gerät, das es geladen hat. Dort ändert sich an der Anzeige nichts.

| Auslöser | Was bei den anderen verschwindet |
|---|---|
| Geräteschalter aus | alle Kalender dieses Geräts |
| Abo gelöscht, pausiert oder ohne Person | dieser Kalender |
| Ein anderes Gerät mit Bearbeitungsrecht entfernt den geteilten Kalender | dieser Kalender, überall. Das ladende Gerät teilt ihn nicht erneut und zeigt bei seinem Abo **„Wieder teilen“**. |
| Das ladende Gerät trennt die Verbindung | alle seine Kalender, bevor die Verbindung endet |

**Rückfrage.** Vor dem Ausschalten, Entfernen, Löschen oder Trennen nennt ein `<ConfirmDialog>` die betroffenen Kalender und sagt: „Diese Termine verschwinden auf den anderen Geräten. Dein Abo bleibt hier erhalten.“ Beim Löschen eines Abos entfällt der zweite Satz. Pausieren und das Entfernen der letzten Person wirken sofort und lassen sich genauso zurücknehmen.

**Auf den anderen Geräten**
- Die Termine verschwinden aus Kalender, Widgets, Mein Tag und Sprache. Offene Erinnerungen und Schlummerzeiten dazu werden verworfen.
- Es erscheint keine Meldung bei jedem Gerät. Unter **Einstellungen → Kalender** fehlt der Eintrag dann einfach.
- Hat ein Handy denselben Kalender selbst abonniert, bleiben die Termine dort aus dem eigenen Abo sichtbar.
- Teilt ein zweites Gerät denselben Kalender, bleiben dessen Termine mit dessen Personen stehen.
- Eigene HomeWally-Termine, Aufgaben und andere Einträge bleiben unberührt, auch wenn sie dasselbe Ereignis betreffen.

**Im Firebase-Projekt** werden zuerst der Kalender und danach seine Monate gelöscht. Weil Monate ohne Kalender nicht angezeigt werden, verschwindet der Kalender auf einmal und nicht stückweise. Übrig bleiben Löschmarkierungen ohne Titel, Ort, Notizen und Personen. Sie enthalten nur die zufällige Kalenderkennung und den Monat, bis die Epochen-Verdichtung sie entfernt.

**Wenn es nicht sofort klappt**

| Lage | Verhalten |
|---|---|
| Ladendes Gerät ist offline | Das Löschen wird vorgemerkt und nachgeholt, auch nach einem Neustart. Bis dahin steht am Schalter „Wird bei der Familie noch entfernt“. Nie vorher Erfolg melden. |
| Ein anderes Gerät ist offline | Es zeigt die Termine bis zur nächsten Verbindung. Aus der Ferne lässt sich das nicht verhindern. Der Dialog sagt das. |
| Trennen ohne Internet | Der Dialog warnt, dass die Kalender bei der Familie stehen bleiben, und bietet an, erst später zu trennen. |
| Ladendes Gerät wird auf **Nur lesen** gesetzt | Es darf nicht mehr schreiben, also auch nicht löschen. Die Kalender bleiben mit Zeitstempel stehen. Der Admin wird beim Rollenwechsel gefragt, ob sie entfernt werden sollen. |
| Ladendes Gerät wird gesperrt | Dieselbe Frage beim Sperren. Vorausgewählt ist Entfernen. |
| Gerät verloren, defekt oder App gelöscht | Die Termine bleiben mit Zeitstempel stehen. Jedes Gerät mit Bearbeitungsrecht kann sie entfernen. |

**Wieder einschalten** teilt den aktuellen Stand neu, mit der Rückfrage aus „Einschalten“. Vorher einzeln entfernte Kalender bleiben ausgenommen, bis dort **„Wieder teilen“** gewählt wird. Schnelles Aus- und Einschalten darf weder doppelte noch fehlende Termine hinterlassen: Es zählt der letzte Schalterstand.

## 4. Diskretion

- **„Nur Belegt“ greift vor dem Teilen.** Titel, Ort, Notizen und Originalkennung verlassen das Gerät nicht. Übertragen werden nur Zeit, Kennung nach §6 und `busy: true`. Den Text „Belegt“ erzeugt jedes Gerät in seiner Sprache.
- **Als privat markierte Termine** (`CLASS:PRIVATE`/`CONFIDENTIAL`) werden genauso behandelt.
- Wird „Nur Belegt“ nachträglich eingeschaltet, ersetzt der nächste Abgleich die Details sofort. Geräte, die gerade offline sind, zeigen sie bis zur nächsten Verbindung. Der Hinweis am Schalter sagt das.
- Teilnehmerlisten, Organisatoren und Anhänge werden nie übertragen. Notizen werden auf 500 Zeichen gekürzt.
- Fehler- und Konfliktmeldungen nennen den Kalender, nie einen Termin.

## 5. Laden

Gleiches Muster wie das Müll-Abo ([`wasteIcsRefresh.ts`](../src/lib/wasteIcsRefresh.ts)), unabhängig von der geöffneten Ansicht:

- Beim Start und danach alle 30 Minuten, solange HomeWally läuft. Nach einem Fehler erneut nach 30 Minuten oder sobald das Gerät wieder online ist.
- **Zeitraum:** laufender Monat, ein Monat zurück und zwölf Monate voraus. Er wandert mit dem Monatswechsel. Eigene Abos eines Geräts reichen wie bisher weiter.
- **Ladefehler:** Der geteilte Stand bleibt unverändert, nur der Status wechselt.
- **Plötzlich leerer Kalender:** Erst wenn ein zweiter Abruf im nächsten Intervall ebenfalls leer ist, werden die Termine entfernt.

## 6. Datenmodell

Neuer Bereich `sharedCalendars` in `SYNC_DOMAINS`. `calendars` bleibt in `EXCLUDED_LOCAL_DOMAINS` und steht weiter für Links und Zugänge.

Ein Dokument pro Termin wäre zu teuer: Jede Änderung kostet zwei Schreibvorgänge, und jeder App-Start liest den Bereich einmal vollständig. Deshalb **ein Dokument pro Kalender und Monat**.

| Eintrag | Kennung | Inhalt |
|---|---|---|
| Kalender | `cal:<calendarId>` | `kind: 'calendar'`, `name`, `memberIds`, `publisherId`, `status` (`ok`/`error`), `loadedAt` |
| Monat | `mon:<calendarId>:<YYYY-MM>` | `kind: 'month'`, `events: SharedFeedEvent[]` |

```ts
type SharedFeedEvent = {
  id: string; // Hash der ICS-UID, siehe unten
  busy?: true; // ohne title, location und notes
  title?: string;
  location?: string;
  notes?: string;
} & (
  | { allDay: true; start: string; end: string } // YYYY-MM-DD, Ende exklusiv
  | { allDay: false; startMs: number; endMs: number }
);
```

- **Serien** werden vor dem Teilen in einzelne Termine aufgelöst. Empfänger brauchen keine ICS-Logik.
- **Ganztägige Termine** reisen als Datum, damit sie in einer anderen Zeitzone nicht auf den Vortag rutschen.
- **Monat** ist der Startmonat. Mehrtägige Termine stehen nur dort. Leere Monate werden gelöscht.
- **Personen und Name** stehen nur beim Kalender. Eine neue Zuordnung ändert ein Dokument, nicht alle Monate.
- **Feste Reihenfolge:** Termine nach Beginn, dann `id`. Gleicher Inhalt erzeugt keinen Schreibvorgang.
- **`loadedAt`** wird nur bei geändertem Inhalt oder Status und sonst höchstens alle 6 Stunden geschrieben.
- **`publisherId`** ist eine zufällige lokale Kennung, keine Firebase-UID. Nur dieses Gerät ändert den Kalender, andere dürfen ihn nur entfernen.
- **Größengrenze:** höchstens 200 kB je Monat. Darüber entfallen zuerst die Notizen. Reicht das nicht, wird der Kalender nicht geteilt und der Grund angezeigt. Termine nie still weglassen.

### Doppelte Termine

`id` ist ein SHA-256-Hash der ICS-UID, auf 128 Bit gekürzt. Geräte bilden ihn auch für ihre eigenen Abos. Zusammengeführt wird über `id` und Beginn, wie heute in `merge()`:

- Steht ein Termin in mehreren Kalendern, erscheint er einmal mit allen Personen.
- Hat das Handy denselben Kalender selbst abonniert, gilt dort die eigene Fassung mit Details. Ein verdeckter Termin überdeckt nie einen lesbaren. Das wirkt nur auf diesem Gerät.
- Der Hash verhindert das Mitlesen der Kennung, ersetzt aber keine Verschlüsselung.

### Kosten im kostenlosen Tarif

Annahme: 5 Kalender, 6 Geräte, je 10 App-Starts am Tag. Zugriffe der Sicherheitsregeln kommen hinzu.

| Vorgang | Rechnung | Ergebnis |
|---|---|---|
| Dokumente im Bestand | 5 × (1 + 14 Monate) | 75 |
| Erstes Teilen | 75 × 2 | 150 Schreibvorgänge |
| Lesen am Tag | 75 × 6 × 10 | 4.500 von 50.000 |
| Zeitstempel am Tag | 5 × 4 × 2 | 40 von 20.000 Schreibvorgängen |
| Ein geänderter Termin | Monat und Kalender, je 2 | 4 Schreibvorgänge |

Vor der Freigabe mit der vorhandenen Simulation nachmessen, einschließlich Löschmarkierungen.

## 7. Abgleich und Konflikte

- **Nur eine Quelle:** Lokale Änderungen entstehen ausschließlich beim Laden. Für diesen Bereich gibt es keinen Konfliktdialog. Bei eigenen Kalendern gewinnt das ladende Gerät, bei fremden der Familienstand.
- **Entfernen gewinnt:** Löscht ein anderes Gerät `cal:<id>`, merkt sich das ladende Gerät das lokal und schreibt nicht erneut. Das gilt auch für einen Ladevorgang, der beim Entfernen oder Ausschalten noch läuft: Vor dem Schreiben wird der Stand noch einmal geprüft.
- **Löschauftrag überlebt das Abo:** Die Kennungen der geteilten Einträge bleiben gespeichert, bis das Löschen bestätigt ist, auch wenn das Abo schon entfernt wurde.
- **Verwaiste Monate** ohne Kalender werden nicht angezeigt und vom nächsten Gerät mit Bearbeitungsrecht entfernt.
- **Unbekannte Personen** werden ignoriert. Bleibt keine bekannte übrig, ist der Kalender ausgeblendet und in den Einstellungen als „ohne Person“ markiert.
- **Speicher auf dem Gerät:** eigene IndexedDB `fc.sharedCalendars`, nicht `localStorage`, dessen Platz sich alle Wapps teilen. Der Abgleich startet erst, wenn sie geladen ist. Sonst sähe ein leerer Start wie eine Löschung aus.
- **Beitritt, Trennen, Entzug und Zurücksetzen** leeren den Speicher. Anders als eigene Einträge bleiben geteilte Kalender nach dem Trennen nicht zurück.

### Regeln und ältere Versionen

Die Firestore-Regeln lassen nur bekannte Bereiche zu. Bestehende Familien brauchen deshalb **einmalig ein Regel-Upgrade** am Computer (`--cloud-upgrade`, neue Version nach `v1.9`).

- Ohne Upgrade meldet nur dieser Bereich „Firebase-Regeln veraltet“ mit Verweis auf die Anleitung. Alle anderen Bereiche laufen weiter, der Schalter bleibt aus.
- Geräte mit älterer App ignorieren den neuen Bereich und zeigen weiter nur ihre eigenen Abos.

## 8. Umsetzung

| Schritt | Inhalt | Hauptdateien |
|---|---|---|
| 1 | Reine Fachlogik: Termine umwandeln, verdecken, nach Monaten bündeln, zusammenführen | neu `src/lib/sharedCalendars.ts`, `src/lib/events.ts` |
| 2 | Neuer Bereich, Regeln, Upgrade, Verdichtung und Rückbau | `src/lib/familyDomains.ts`, `familyDomainBridge.ts`, `backends/firebase/` |
| 3 | Laden im Hintergrund und Teilen | neu `src/lib/sharedCalendarPublisher.ts`, `src/App.tsx` |
| 4 | Anzeige über `useEvents`, damit alle Ansichten, Widgets und Sprache gleich versorgt sind | `src/lib/events.ts` |
| 5 | Einstellungen, Hinweise, Beenden samt Rückfragen bei Rollenwechsel, Sperre und Trennen, Erinnerungsregel, Texte in DE und EN | `src/settings/CalendarsTab.tsx`, `src/settings/FamilyConnection.tsx`, `src/components/EventReminders.tsx`, `src/i18n/` |
| 6 | Anleitungen, Datenschutzseite und deren Hosting-Kopie, Sync-Specs | `docs/`, `public/privacy.html`, `specs/` |

- **Sicherung:** Geteilte Kalender, Geräteschalter und `publisherId` kommen nicht in den Export. Eine Sicherung des Tablets auf einem Handy darf dort nicht das Teilen starten.
- **Demo:** Die Beispielfamilie zeigt einen geteilten Kalender, ohne etwas zu laden.
- **Sprache:** Geteilte Termine werden vorgelesen. Ändern und Löschen lehnt die App mit demselben Hinweis ab wie bei Abos.
- **Reihenfolge:** Schritte 1 bis 4 gehen erst zusammen mit Schritt 5 in ein Release.

## 9. Abnahme

1. **Gleicher Stand:** Das Tablet teilt zwei Kalender. Ein iPhone ohne Worker und ein Android-Handy mit **Nur lesen** zeigen dieselben Termine mit denselben Personen.
2. **Kein Geheimnis im Netz:** Der Emulatorbestand enthält weder Link noch Worker-Adresse, Zugangsschlüssel oder Original-UID. Verdeckte Termine enthalten weder Titel noch Ort oder Notizen.
3. **Kein ungewolltes Teilen:** Update, Wiederherstellung einer Sicherung und Beitritt lassen den Schalter aus.
4. **Nachträglich verdeckt:** Nach „Nur Belegt“ sind die Details im Firebase-Bestand und auf allen verbundenen Geräten weg.
5. **Ausfall:** Bei Ladefehler, einmalig leerem Kalender und ausgeschaltetem Tablet bleiben alle Termine stehen. Nach 24 Stunden erscheint der Hinweis.
6. **Doppelt abonniert:** Derselbe Kalender auf Tablet und Handy ergibt einen Termin, am Handy mit Details.
7. **Beenden:** Jeder Auslöser aus §3 entfernt die Termine auf allen verbundenen Geräten, auch aus Widgets und Erinnerungen. Das Abo bleibt auf dem Tablet. Ein entfernter Kalender kommt nicht zurück, auch nicht durch einen gerade laufenden Abruf.
8. **Beenden offline:** Tablet offline, Schalter aus, Neustart, wieder online: Die Termine verschwinden bei allen, der Hinweis erst nach der Bestätigung. Ein Handy, das währenddessen offline war, räumt bei der nächsten Verbindung auf.
9. **Beenden im Bestand:** Löschmarkierungen enthalten weder Kalendername noch Personen oder Termindaten.
10. **Rolle und Sperre:** Wird das ladende Gerät auf „Nur lesen“ gesetzt oder gesperrt, kann der Admin seine Kalender im selben Schritt entfernen.
11. **Zeit:** Ganztägige, mehrtägige und Serientermine stimmen über Monats- und Jahreswechsel, Sommerzeit und eine andere Gerätezeitzone.
12. **Erinnerungen:** Lenas Handy erinnert an Lenas und gemeinsame Termine, nicht an die von Max.
13. **Alte Regeln:** Ohne Upgrade laufen die übrigen Bereiche fehlerfrei weiter.
14. **Kontingent:** Unveränderte Kalender erzeugen in 24 Stunden höchstens vier Zeitstempel je Kalender.

Dazu `npm run check`, `npm run build`, `npm run test:ui` und die Emulatorsuiten aus [family-sync.md](family-sync.md).

## 10. Später möglich

- **Android-Systemkalender und CalDAV** auf demselben Weg teilen. Voraussetzung ist eine Personenzuordnung je Kalender.
- **HomeWally-Termine nach außen spiegeln**, etwa in einen eigenen Google-Kalender. Das ist ein eigenes Vorhaben. Geteilte Abo-Termine dürfen dabei nie zurückgeschrieben werden, sonst entstehen Schleifen.
