# HomeWally · Gemeinsame Kalender für die ganze Familie

Stand 01.01.2027 · **Umgesetzt, Prüfung auf echten Handys offen (Schritt 0)** · [Persona Kalender](personas/calendar.md) · [Familienabgleich](family-sync.md) · [Produktausrichtung](product.md#teilen-in-der-familienverbindung) · [Integrationen](integrations.md)

## 1. Ziel

Jede Person bringt ihre vorhandenen Kalender mit. Alle verbundenen Geräte zeigen daraus denselben Familienkalender, und ein gemeinsamer Termin steht dort **genau einmal**, mit allen Beteiligten.

Heute bleiben fremde Kalender auf dem Gerät, auf dem sie eingerichtet sind. Jedes Gerät zeigt deshalb etwas anderes.

**Grundprinzip: Jedes Gerät teilt seine Kalender direkt, jedes Gerät fasst beim Anzeigen selbst zusammen.** Das Tablet sammelt nichts ein und verteilt nichts weiter. Der Bestand enthält pro Kalender eine eigene Kopie. So bleibt bekannt, wer einen Termin noch hat, und Handys gleichen sich auch bei ausgeschaltetem Tablet ab.

| Enthalten | Nicht enthalten |
|---|---|
| ICS-Abos aus **Einstellungen → Kalender**, auf jedem Gerät | CalDAV-Konten teilen (Ausbau, §10) |
| Kalender eines Android-Handys (Google, Outlook, Samsung und andere), nur lesend | Apple-Kalender direkt vom iPhone lesen. Eine PWA kann das nicht, dort hilft nur ein Abo-Link. |
| Termine nur lesen, auf allen Geräten und in allen Kalenderansichten | Termine in fremden Kalendern ändern |
| Offline der zuletzt geteilte Stand | HomeWally-Termine in Google, Apple oder Outlook anzeigen |

### Welcher Weg für wen

| Situation | Empfehlung |
|---|---|
| Kalender mit Abo-Link | Link am Wand-Tablet eintragen. Es läuft durchgehend und hält den Stand aktuell. |
| iPhone | Abo-Link des Kalenders am Wand-Tablet eintragen. |
| Android-Handy ohne Abo-Link | Handykalender in HomeWally auswählen und teilen. Er wird nur aktualisiert, **solange HomeWally auf diesem Handy offen ist**. |

## 2. Entscheidungen

| Frage | Festlegung | Grund |
|---|---|---|
| Was wird geteilt? | Fertige Termine und Personenzuordnung. **Nie der Link**, auch nicht Zugangsschlüssel oder Worker-Adresse. | Der Link ist ein Geheimnis und gibt Zugriff auf den ganzen Kalender. |
| Wer teilt? | Jedes Gerät mit **Bearbeiten** oder **Administration**, für die Kalender, die dort dafür eingeschaltet sind. Beliebig viele nebeneinander. | Kalender liegen auf verschiedenen Handys. Neue Geräte starten mit **Nur lesen** und müssen dafür hochgestuft werden. |
| Wer fasst zusammen? | Jedes Gerät beim Anzeigen (§6). Im Bestand bleiben die Kopien getrennt. | Löscht eine Person ihre Kopie, bleibt der Termin für die anderen. Ein vorab verschmolzener Termin könnte das nicht abbilden. |
| Voreinstellung | **Aus** für jeden Kalender, auch nach einem Update und bei neu hinzugefügten Kalendern | Ein Arbeitskalender darf nie ungewollt bei allen landen. |
| Auswahl | Ein Schalter **„Mit Familie teilen“ je Kalender**. Kein zusätzlicher Schalter für das ganze Gerät. Bestätigt am 01.01.2027. | Auf dem eigenen Handy stehen private und berufliche Kalender nebeneinander. Der Arbeitskalender bleibt dort sichtbar, ohne geteilt zu werden. |
| Ende des Teilens | Die Kopie wird bei allen entfernt, der Kalender bleibt auf dem ladenden Gerät. | Niemand soll mit veralteten Terminen planen. |
| Notizen | Werden bis 500 Zeichen geteilt. Bestätigt am 30.12.2026. | Gleiche Informationen auf allen Geräten. Einwahldaten in Notizen sind damit für alle verbundenen Geräte lesbar. |
| Erinnerungen | Geräte mit fester Person erinnern nur an eigene und gemeinsame Termine. Bestätigt am 30.12.2026. | Sonst klingelt jedes Handy für alle. |
| Leserechte | Keine. Alle verbundenen Geräte sehen alles Geteilte. | [Ein Haushalt teilt alles](product.md#teilen-in-der-familienverbindung) |

**Warum das nicht dem abgelehnten Schalter pro Wapp widerspricht:** Dort entstehen beim Ausschalten zwei getrennt bearbeitbare Bestände. Geteilte Kalender sind nur eine lesbare Kopie. Ausschalten entfernt die Kopie, es gibt nichts zusammenzuführen. Geteilt wird ein fremder Kalender, keine Wapp.

## 3. Verhalten für Anwender

### Einschalten

Unter **Einstellungen → Kalender** steht bei bestehender Familienverbindung an jedem Abo und jedem ausgewählten Handykalender der Schalter **„Mit Familie teilen“**. Ohne Verbindung ist er ausgeblendet. Nicht geteilte Kalender tragen den Hinweis „Nur auf diesem Gerät“.

Beim Einschalten zeigt ein `<ConfirmDialog>`:
- den Namen des Kalenders mit seinen Personen und dem Zusatz „nur Belegt“, falls gesetzt
- dass alle verbundenen Geräte und die Person mit dem Google-Konto die Termine samt Notizen lesen können
- auf Handys und im Browser zusätzlich, dass nur aktualisiert wird, solange HomeWally offen ist, und dass Abo-Links am Wand-Tablet besser aufgehoben sind

Mit **Nur lesen** sind die Schalter gesperrt und nennen den Grund. Solange ein Kalender keine Person hat, ist sein Schalter ebenfalls gesperrt und verweist auf die Zuordnung daneben. Neu hinzugefügte Kalender starten ungeteilt.

**Handykalender** bekommen dieselben Angaben wie Abos: Personen und „Nur Belegt“. Auf einem Handy mit fester Person ist diese vorgeschlagen. Ausgewählt ist anfangs nichts.

Beim Beitritt zur Familie verliert ein Gerät heute die Personenzuordnung seiner Abos. Vor dem Teilen muss sie neu gesetzt werden.

### Anzeigen

- Ein Termin aus mehreren Kalendern erscheint einmal, mit den Avataren aller Beteiligten (§6).
- Geteilte Termine verhalten sich wie eigene Abos: Personenfilter, Farben, Widgets, Mein Tag, Sprache und Erinnerungen.
- Die Termindetails nennen alle beteiligten Kalender und **„Geteilt · nur lesen“**.
- **Einstellungen → Kalender** listet geteilte Kalender getrennt von den eigenen, mit Personen und Zeitpunkt der letzten Aktualisierung.
- Ist ein Kalender seit mehr als 24 Stunden nicht geladen, steht dort „Zuletzt aktualisiert am …“. Kalender und Widget zeigen einen ruhigen Hinweis, bei Handykalendern erst nach drei Tagen, weil HomeWally dort nicht ständig offen ist. Die Termine bleiben sichtbar.

### Erinnerungen

Heute erinnert jedes Gerät an alle Termine, die es kennt. Mit geteilten Kalendern würde jedes Handy für alle klingeln. Deshalb erinnert ein Gerät mit fester Person nur an deren Termine und an solche, die alle betreffen. Das Wand-Tablet erinnert weiter an alles. Die Regel gilt für alle Termine, nicht nur für geteilte.

Ein zusammengefasster Termin erinnert **einmal**. Kommt später eine weitere Kopie hinzu, klingelt es nicht erneut. Wird er verschoben, gilt die neue Zeit.

### Teilen beenden

Beenden heißt: Die Kopie verschwindet bei der Familie, **das Abo oder der Handykalender selbst bleibt** auf dem Gerät, das es geladen hat. Dort ändert sich an der Anzeige nichts.

| Auslöser | Was bei den anderen verschwindet |
|---|---|
| „Mit Familie teilen“ aus | dieser Kalender |
| Abo gelöscht oder pausiert, Handykalender abgewählt, letzte Person entfernt, Kalenderzugriff in Android entzogen | dieser Kalender |
| Ein anderes Gerät mit Bearbeitungsrecht entfernt den geteilten Kalender | dieser Kalender, überall. Das ladende Gerät teilt ihn nicht erneut und zeigt den Schalter als ausgeschaltet, mit dem Hinweis „Von einem anderen Gerät beendet“. |
| Das ladende Gerät trennt die Verbindung | alle seine Kalender, bevor die Verbindung endet |

**Rückfrage.** Vor dem Ausschalten, Entfernen, Löschen oder Trennen nennt ein `<ConfirmDialog>` den oder die betroffenen Kalender und sagt: „Diese Termine verschwinden auf den anderen Geräten. Dein Kalender bleibt hier erhalten.“ Beim Löschen eines Abos entfällt der zweite Satz. Pausieren, Abwählen und das Entfernen der letzten Person wirken sofort und lassen sich genauso zurücknehmen.

**Auf den anderen Geräten**
- Die Termine verschwinden aus Kalender, Widgets, Mein Tag und Sprache. Offene Erinnerungen und Schlummerzeiten dazu werden verworfen.
- Es erscheint keine Meldung bei jedem Gerät. Unter **Einstellungen → Kalender** fehlt der Eintrag dann einfach.
- Hat ein Handy denselben Kalender selbst abonniert, bleiben die Termine dort aus dem eigenen Abo sichtbar.
- Steckt ein Termin auch in einem anderen geteilten Kalender, bleibt er stehen. Nur die Personen des beendeten Kalenders verschwinden daran.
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

**Wieder einschalten** teilt den aktuellen Stand neu, mit der Rückfrage aus „Einschalten“. Andere Kalender bleiben davon unberührt. Schnelles Aus- und Einschalten darf weder doppelte noch fehlende Termine hinterlassen: Es zählt der letzte Schalterstand.

## 4. Diskretion

- **„Nur Belegt“ greift vor dem Teilen.** Titel, Ort, Notizen und Originalkennung verlassen das Gerät nicht. Übertragen werden nur Zeit, eine nicht vergleichbare Kennung (§6) und `busy: true`. Den Text „Belegt“ erzeugt jedes Gerät in seiner Sprache.
- **Verdeckte Termine werden nie mit lesbaren zusammengefasst.** Teilt Person 1 „Grillen“ mit Details und Person 2 nur „Belegt“, stehen dort „Grillen“ bei Person 1 und „Belegt“ bei Person 2. Sonst würde der Termin verraten, wo Person 2 ist. Gleiche Uhrzeiten bleiben sichtbar und lassen Vermutungen zu. Das ist der Preis dafür, belegte Zeit zu zeigen.
- **Als privat markierte Termine** (ICS `CLASS:PRIVATE`/`CONFIDENTIAL`, Android `ACCESS_LEVEL` privat oder vertraulich) werden genauso behandelt.
- **Abgelehnte Einladungen** werden nicht geteilt. Den Zu- oder Absagestatus selbst überträgt HomeWally nie.
- Wird „Nur Belegt“ nachträglich eingeschaltet, ersetzt der nächste Abgleich die Details sofort. Geräte, die gerade offline sind, zeigen sie bis zur nächsten Verbindung. Werden die Details eines geteilten Kalenders wieder gezeigt, fragt HomeWally vorher nach.
- Teilnehmerlisten, Organisatoren und Anhänge werden nie übertragen. Notizen werden auf 500 Zeichen gekürzt.
- Fehler- und Konfliktmeldungen nennen den Kalender, nie einen Termin.

## 5. Laden

Gleiches Muster wie das Müll-Abo ([`wasteIcsRefresh.ts`](../src/lib/wasteIcsRefresh.ts)), unabhängig von der geöffneten Ansicht:

- Beim Start, bei der Rückkehr in die App und danach alle 30 Minuten, solange HomeWally läuft. Nach einem Fehler erneut nach 30 Minuten oder sobald das Gerät wieder online ist.
- **Zeitraum:** laufender Monat, ein Monat zurück und zwölf Monate voraus. Er wandert mit dem Monatswechsel. Eigene Kalender eines Geräts reichen wie bisher.
- **Lade- oder Zugriffsfehler:** Der geteilte Stand bleibt unverändert, nur der Status wechselt.
- **Plötzlich leerer Kalender:** Erst wenn ein zweiter Abruf im nächsten Intervall ebenfalls leer ist, werden die Termine entfernt.

### Handykalender auf Android

Die vorhandene Anbindung ([`calendarBridge.ts`](../src/native/calendarBridge.ts), `CalendarBridgePlugin.java`) reicht dafür noch nicht:

| Heute | Nötig |
|---|---|
| Lädt nur nach Tippen auf „Jetzt abgleichen“ | Automatisch wie oben |
| Keine Personen, kein „Nur Belegt“ je Kalender | Beides je Kalender, lokal gespeichert |
| Liest Titel, Zeit, Ort und Notizen | Zusätzlich Kennung (`UID_2445`, `_SYNC_ID`), Einzeltermin einer Serie (`ORIGINAL_INSTANCE_TIME`), eigene Antwort (`SELF_ATTENDEE_STATUS`) und `ACCESS_LEVEL` |
| Zeitraum 30 Tage zurück, 180 Tage voraus | Derselbe Zeitraum wie bei Abos |
| Ganztägige Termine als UTC-Zeitpunkt | Als Datum, sonst beginnen sie hier um 1 oder 2 Uhr nachts |
| Laufen als Wapp-Termine an der Zusammenführung vorbei | Derselbe Weg wie Abos in `useEvents` |

**Zuerst auf echten Handys prüfen:** Ob `UID_2445` gefüllt ist, entscheidet die jeweilige Kalender-App. Fehlt sie bei Google oder Outlook, ist zu testen, ob sich die Kennung aus `_SYNC_ID` ableiten lässt. Andernfalls greift nur die Ersatzregel aus §6.

## 6. Datenmodell

Neuer Bereich `sharedCalendars` in `SYNC_DOMAINS`. `calendars` bleibt in `EXCLUDED_LOCAL_DOMAINS` und steht weiter für Links und Zugänge.

Ein Dokument pro Termin wäre zu teuer: Jede Änderung kostet zwei Schreibvorgänge, und jeder App-Start liest den Bereich einmal vollständig. Deshalb **ein Dokument pro Kalender und Monat**.

| Eintrag | Kennung | Inhalt |
|---|---|---|
| Kalender | `cal:<calendarId>` | `kind: 'calendar'`, `source` (`ics`/`android`), `name`, `memberIds`, `status` (`ok`/`error`), `loadedAt` |
| Monat | `mon:<calendarId>:<YYYY-MM>` | `kind: 'month'`, `events: SharedFeedEvent[]` |

```ts
type SharedFeedEvent = {
  id: string; // vergleichbare Kennung, siehe unten
  occ?: string; // nur Serien: ursprüngliches Datum des Einzeltermins, YYYY-MM-DD
  seq?: number; // ICS SEQUENCE, falls vorhanden
  changedAt?: number; // wann das teilende Gerät zuletzt eine Änderung bemerkt hat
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
- **`calendarId`** ist zufällig und entsteht bei jedem Einschalten neu. Verspätete Antworten zu einem beendeten Kalender können ihn so nie zurückbringen. Die Android-Kalendernummer und der Kontoname verlassen das Handy nicht. Der Kalendername schon. Ist er eine E-Mail-Adresse, schlägt HomeWally stattdessen den Namen der Person vor.
- **Wem ein Kalender gehört,** weiß nur das teilende Gerät selbst (`fc.calendarShares`). Es allein ändert ihn, andere dürfen ihn nur entfernen. Für Rollenwechsel und Sperre erkennt das Admin-Gerät ihn am Schreibvermerk `writer` des Familienbestands.
- **Größengrenze:** höchstens 200 kB je Monat. Darüber entfallen zuerst die Notizen. Reicht das nicht, wird der Kalender nicht geteilt und der Grund angezeigt. Termine nie still weglassen.

### Ein Termin, mehrere Kalender

**Beispiel:** Person 1 lädt Person 2 und 3 zum Grillen ein. Im Bestand liegen drei Kopien, jedes Gerät zeigt einmal „Grillen“ mit drei Avataren. Löscht Person 2 den Termin, bleibt er für 1 und 3.

**Gespeicherte Kennung**

| Termin | `id` |
|---|---|
| Lesbar, Originalkennung bekannt | SHA-256 der Originalkennung, auf 128 Bit gekürzt. Auf allen Geräten gleich. |
| Lesbar, ohne Originalkennung | Hash aus lokalem Schlüssel und lokaler Terminnummer. Stabil, aber mit anderen Geräten nicht vergleichbar. |
| Verdeckt | Immer wie in der zweiten Zeile, auch wenn eine Originalkennung bekannt ist. Der lokale Schlüssel wird nie übertragen. |

**Zusammenfassen, in dieser Reihenfolge**

1. **Gleiche Kennung:** `id` und bei Serien zusätzlich `occ` sind gleich. Die Startzeit zählt nicht mit, damit ein verschobener Termin derselbe bleibt. Findet eine Serie mehrmals am Tag statt, zählt dort die ursprüngliche Uhrzeit mit.
2. **Ersatzregel:** Titel (ohne Unterschiede bei Groß- und Kleinschreibung oder Leerzeichen), Beginn, Ende und Ganztägigkeit sind exakt gleich. Die Orte sind gleich oder einer fehlt. Die Kopien stammen aus verschiedenen Kalendern.

Verdeckte Termine nehmen an beiden Regeln nicht teil. Nur untereinander gilt: Mehrere verdeckte Termine derselben Personen zur exakt gleichen Zeit stehen als ein „Belegt“ da. Ähnliche Titel oder Zeiten reichen nie.

**Was der zusammengefasste Termin zeigt**

- **Personen:** alle aus den beteiligten Kalendern.
- **Zeit, Titel, Ort und Notizen** kommen zusammen aus **einer** Kopie, nie gemischt. Es gewinnt die höhere `seq`, wenn beide eine haben, sonst die spätere `changedAt`, sonst der spätere `loadedAt`. Bei Gleichstand gilt die eigene Kopie des Geräts.
- **Schlüssel:** bleibt gleich, egal welche Kopie gewinnt. Erinnerungen merken sich alle beteiligten Kopien.

**Eigene Kalender auf dem eigenen Gerät**

- Was ein Gerät selbst teilt, zeigt es aus der eigenen Quelle und ignoriert die Kopie im Bestand.
- Andere geteilte Kopien fasst es mit den eigenen Terminen zusammen. Die eigenen CalDAV-Termine nehmen daran teil, auch wenn sie nicht geteilt werden.
- Steht ein eigener lesbarer Termin zur exakt gleichen Zeit wie ein geteilter verdeckter **derselben Person**, blendet dieses Gerät den verdeckten aus. So sieht niemand den eigenen Termin doppelt, etwa wenn das Tablet denselben Kalender nur als „Belegt“ teilt.
- HomeWally schreibt nichts in Google, Apple oder Outlook. Dort kann nichts doppelt entstehen.

**Sonderfälle**

| Fall | Verhalten |
|---|---|
| Verschoben, ein Gerät kennt noch die alte Zeit | Ein Termin mit der neueren Fassung und weiterhin allen Personen |
| Ganze Serie auf einen anderen Wochentag verschoben | Alte und neue Tage stehen nebeneinander, bis alle Geräte neu geladen haben |
| Einladung abgelehnt | Person erscheint nicht. Android liefert die eigene Antwort. Bei ICS gilt `PARTSTAT=DECLINED` nur, wenn der Kalendername zur Teilnehmeradresse passt. Sonst bleibt der Termin sichtbar. |
| Organisator sagt ab | Die Kopie verschwindet mit dem nächsten Laden des jeweiligen Kalenders |
| Familienkalender auf drei Handys ausgewählt | Ein Termin mit den Personen aller drei Kalender |
| Zwei verschiedene Termine mit gleichem Titel, gleicher Zeit und ohne Ort | Werden zusammengefasst. Bei „Zahnarzt 15:00“ für zwei Kinder ist das gewollt. |
| Anderer Titel bei gleicher Zeit | Bleibt getrennt. Lieber einmal doppelt als einen Termin verschlucken. |

Der Hash verhindert das Mitlesen der Kennung, ersetzt aber keine Verschlüsselung.

### Kosten im kostenlosen Tarif

Annahme: 11 Kalender (drei am Tablet, je zwei auf vier Handys), 6 Geräte, je 10 App-Starts am Tag. Zugriffe der Sicherheitsregeln kommen hinzu.

| Vorgang | Rechnung | Ergebnis |
|---|---|---|
| Dokumente im Bestand | 11 × (1 + 14 Monate) | 165 |
| Erstes Teilen | 165 × 2 | 330 Schreibvorgänge |
| Lesen am Tag | 165 × 6 × 10 | 9.900 von 50.000 |
| Zeitstempel am Tag | 11 × 4 × 2 | 88 von 20.000 Schreibvorgängen |
| Ein geänderter Termin | je Kopie Monat und Kalender, je 2 | 4, bei drei Kopien 12 Schreibvorgänge |

Vor der Freigabe mit der vorhandenen Simulation nachmessen, einschließlich Löschmarkierungen.

## 7. Abgleich und Konflikte

- **Nur eine Quelle je Kalender:** Lokale Änderungen entstehen ausschließlich beim Laden. Für diesen Bereich gibt es keinen Konfliktdialog. Bei eigenen Kalendern gewinnt das ladende Gerät, bei fremden der Familienstand.
- **Entfernen gewinnt:** Löscht ein anderes Gerät `cal:<id>`, merkt sich das ladende Gerät das lokal und schreibt nicht erneut. Das gilt auch für einen Ladevorgang, der beim Entfernen oder Ausschalten noch läuft: Vor dem Schreiben wird der Stand noch einmal geprüft.
- **Löschauftrag überlebt das Abo:** Die Kennungen der geteilten Einträge bleiben gespeichert, bis das Löschen bestätigt ist, auch wenn das Abo schon entfernt oder der Handykalender abgewählt wurde.
- **Verwaiste Monate** ohne Kalender werden nicht angezeigt und vom nächsten Gerät mit Bearbeitungsrecht entfernt.
- **Unbekannte Personen** werden ignoriert. Bleibt keine bekannte übrig, ist der Kalender ausgeblendet und in den Einstellungen als „ohne Person“ markiert.
- **Speicher auf dem Gerät:** eigene IndexedDB `fc.sharedCalendars`, nicht `localStorage`, dessen Platz sich alle Wapps teilen. Der Abgleich startet erst, wenn sie geladen ist. Sonst sähe ein leerer Start wie eine Löschung aus.
- **Beitritt, Trennen, Entzug und Zurücksetzen** leeren den Speicher. Anders als eigene Einträge bleiben geteilte Kalender nach dem Trennen nicht zurück.

### Regeln und ältere Versionen

Die Firestore-Regeln lassen nur bekannte Bereiche zu. Bestehende Familien brauchen deshalb **einmalig ein Regel-Upgrade** am Computer (`--cloud-upgrade`, neue Version nach `v1.9`).

- Ohne Upgrade meldet nur dieser Bereich „Firebase-Regeln veraltet“ mit Verweis auf die Anleitung. Alle anderen Bereiche laufen weiter, die Schalter bleiben aus.
- Geräte mit älterer App ignorieren den neuen Bereich und zeigen weiter nur ihre eigenen Kalender.

## 8. Umsetzung

| Schritt | Inhalt | Hauptdateien |
|---|---|---|
| 0 | Auf echten Android-Handys prüfen, welche Kennungen Google, Outlook und Samsung liefern (§5) | Testnotiz in dieser Spec |
| 1 | Reine Fachlogik: Termine umwandeln, verdecken, nach Monaten bündeln, zusammenfassen. ICS liest zusätzlich `SEQUENCE`, `PARTSTAT` und das ursprüngliche Datum. | neu `src/lib/sharedCalendars.ts`, `src/lib/events.ts`, `src/lib/ics.ts` |
| 2 | Neuer Bereich, Regeln, Upgrade, Verdichtung und Rückbau | `src/lib/familyDomains.ts`, `familyDomainBridge.ts`, `backends/firebase/` |
| 3 | Automatisch laden und teilen, Handykalender ausbauen (§5) | neu `src/lib/sharedCalendarPublisher.ts`, `src/native/calendarBridge.ts`, `CalendarBridgePlugin.java`, `src/App.tsx` |
| 4 | Anzeige über `useEvents`, damit alle Ansichten, Widgets und Sprache gleich versorgt sind | `src/lib/events.ts`, `src/lib/externalCalendarProvider.ts` |
| 5 | Einstellungen, Hinweise, Beenden samt Rückfragen bei Rollenwechsel, Sperre und Trennen, Erinnerungsregel, Texte in DE und EN | `src/settings/CalendarsTab.tsx`, `src/settings/FamilyConnection.tsx`, `src/components/EventReminders.tsx`, `src/i18n/` |
| 6 | Anleitungen, Datenschutzseite und deren Hosting-Kopie, Sync-Specs | `docs/`, `public/privacy.html`, `specs/` |

- **Sicherung:** Geteilte Kalender, Teilen-Schalter, Auswahl der Handykalender und der lokale Schlüssel kommen nicht in den Export. Eine Sicherung des Tablets auf einem Handy darf dort nicht das Teilen starten.
- **Demo:** Die Beispielfamilie zeigt gemeinsame Termine mit mehreren Personen. Der Schalter erscheint dort nicht, weil es keine Familienverbindung gibt.
- **Sprache:** Geteilte Termine werden vorgelesen. Ändern und Löschen lehnt die App mit demselben Hinweis ab wie bei Abos.
- **Reihenfolge:** Schritte 1 bis 4 gehen erst zusammen mit Schritt 5 in ein Release.

## 9. Abnahme

1. **Gleicher Stand:** Das Tablet teilt zwei Kalender. Ein iPhone ohne Worker und ein Android-Handy mit **Nur lesen** zeigen dieselben Termine mit denselben Personen.
2. **Kein Geheimnis im Netz:** Der Emulatorbestand enthält weder Link noch Worker-Adresse, Zugangsschlüssel, Original-UID, Teilnehmer, Antwortstatus oder Android-Kontonamen. Verdeckte Termine enthalten weder Titel noch Ort oder Notizen.
3. **Kein ungewolltes Teilen:** Update, Wiederherstellung einer Sicherung und Beitritt schalten nichts ein. Ein neu hinzugefügter Kalender startet ungeteilt. Teilt ein Handy den privaten Kalender, bleibt der Arbeitskalender auf diesem Handy sichtbar und steht weder im Firebase-Bestand noch auf einem anderen Gerät.
4. **Nachträglich verdeckt:** Nach „Nur Belegt“ sind die Details im Firebase-Bestand und auf allen verbundenen Geräten weg.
5. **Ausfall:** Bei Ladefehler, einmalig leerem Kalender und ausgeschaltetem Tablet bleiben alle Termine stehen. Nach 24 Stunden erscheint der Hinweis.
6. **Doppelt abonniert:** Derselbe Kalender auf Tablet und Handy ergibt einen Termin. Teilt ihn das Tablet nur als „Belegt“, zeigt das Handy der Person nur die lesbare Fassung.
7. **Beenden:** Jeder Auslöser aus §3 entfernt die Termine auf allen verbundenen Geräten, auch aus Widgets und Erinnerungen. Der Kalender bleibt auf dem ladenden Gerät. Gemeinsame Termine bleiben mit den übrigen Personen stehen. Ein entfernter Kalender kommt nicht zurück, auch nicht durch einen gerade laufenden Abruf.
8. **Beenden offline:** Tablet offline, Schalter aus, Neustart, wieder online: Die Termine verschwinden bei allen, der Hinweis erst nach der Bestätigung. Ein Handy, das währenddessen offline war, räumt bei der nächsten Verbindung auf.
9. **Beenden im Bestand:** Löschmarkierungen enthalten weder Kalendername noch Personen oder Termindaten.
10. **Rolle und Sperre:** Wird das ladende Gerät auf „Nur lesen“ gesetzt oder gesperrt, kann der Admin seine Kalender im selben Schritt entfernen.
11. **Zeit:** Ganztägige, mehrtägige und Serientermine stimmen über Monats- und Jahreswechsel, Sommerzeit und eine andere Gerätezeitzone.
12. **Erinnerungen:** Lenas Handy erinnert an Lenas und gemeinsame Termine, nicht an die von Max.
13. **Alte Regeln:** Ohne Upgrade laufen die übrigen Bereiche fehlerfrei weiter.
14. **Einladung an drei:** Drei Handys teilen denselben Termin. Jedes Gerät zeigt ihn einmal mit drei Personen und erinnert einmal. Löscht oder lehnt Person 2 ab, bleibt er für 1 und 3.
15. **Verschoben:** Person 1 verschiebt, die Handys von 2 und 3 sind aus. Alle anderen Geräte zeigen nur die neue Zeit, bei Serien nur für den betroffenen Einzeltermin.
16. **Belegt neben lesbar:** Teilt Person 2 dieselbe Einladung verdeckt, steht sie getrennt als „Belegt“. Im Bestand sind die Kennungen nicht vergleichbar.
17. **Ohne Kennung:** Exakt gleiche Termine werden zusammengefasst, solche mit anderem Titel, anderer Zeit oder anderem Ort nicht.
18. **Ohne Tablet:** Bei ausgeschaltetem Tablet erscheint ein am Android-Handy geteilter Termin auf den anderen Handys.
19. **Zugriff entzogen:** Nimmt jemand HomeWally in Android den Kalenderzugriff, verschwinden dessen Handykalender bei der Familie. Ein vorübergehender Lesefehler entfernt nichts.
20. **Kontingent:** Unveränderte Kalender erzeugen in 24 Stunden höchstens vier Zeitstempel je Kalender.

Dazu `npm run check`, `npm run build`, `npm run test:ui` und die Emulatorsuiten aus [family-sync.md](family-sync.md).

## 10. Später möglich

- **CalDAV-Konten** auf demselben Weg teilen. Voraussetzung ist eine Personenzuordnung je Kalender.
- **Handykalender im Hintergrund aktualisieren**, ohne dass HomeWally offen ist. Braucht einen eigenen Android-Dienst und eine Prüfung des Akkuverbrauchs.
- **HomeWally-Termine nach außen spiegeln**, etwa in einen eigenen Google-Kalender. Das ist ein eigenes Vorhaben. Geteilte Termine dürfen dabei nie zurückgeschrieben werden, sonst entstehen Schleifen.
