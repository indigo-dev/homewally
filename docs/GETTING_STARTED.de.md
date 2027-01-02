# So funktioniert HomeWally zu Hause

[English](GETTING_STARTED.md)

HomeWally zeigt deiner Familie oder WG auf einem Tablet an der Wand, was heute ansteht. Wer möchte, nutzt dieselbe App zusätzlich auf dem eigenen Handy.

![Links ein Wand-Tablet mit der Übersicht für alle, rechts zwei Handys mit der Ansicht einer Person](images/wall-and-phones-de.png)

- **Das Tablet gehört allen.** Es hängt in Küche oder Flur und zeigt Termine, Einkauf, Aufgaben und Wetter.
- **Das Handy gehört dir.** Du stellst einmal ein, wem es gehört. Danach startet HomeWally mit deiner Person. Die anderen kannst du jederzeit einblenden.
- **Das Handy ist freiwillig.** Ein Tablet allein genügt.

## Nur ein Tablet einrichten

Öffne HomeWally auf dem Tablet und folge der Einführung. Du wählst eine Vorlage, etwa Familie oder WG, und legst die Personen an. Fertig. Alles Weitere brauchst du nur, wenn mehrere Geräte denselben Stand zeigen sollen.

## Mehrere Geräte verbinden

### Welches Gerät bekommt welche Rolle?

Jedes verbundene Gerät hat genau eine Rolle. Sie gilt für das Gerät, nicht für die Person.

| Rolle | Darf | Nimm dafür |
|---|---|---|
| **Administration** | alles bearbeiten, Geräte einladen, Rollen ändern, Zugriff entziehen | **das Handy eines Elternteils.** In einer WG das Handy der Person, die sich darum kümmert. Ein eigener PC geht auch. |
| **Bearbeiten** | geteilte Einträge ansehen, anlegen, ändern und abhaken | **das Wand-Tablet** und die Handys aller, die mitplanen |
| **Nur lesen** | geteilte Einträge ansehen. Eigene Änderungen kommen bei den anderen nicht an. | Geräte, die nur anzeigen sollen, etwa das eines jüngeren Kindes |

- **Warum nicht das Tablet als Admin?** Es hängt offen an der Wand. Wer davorsteht, könnte Geräte einladen oder aussperren. Ein Handy ist gesperrt und gehört einer Person.
- **Es gibt genau ein Admin-Gerät.** Es wird als erstes verbunden. Die anderen Geräte gleichen sich auch ab, wenn es ausgeschaltet ist.
- **Neue Geräte dürfen zunächst nur lesen.** Wähle für das Tablet beim Freigeben **Bearbeiten**.
- **Kalender-Links gehören meist aufs Tablet.** Es läuft durchgehend, und die Android-App lädt sie direkt. Abholtermine aus einem Müll-Abo erreichen von dort alle Geräte. Andere abonnierte Kalender siehst du zuerst nur auf dem Gerät, auf dem du sie einträgst. Mit dem Schalter **Mit Familie teilen** am Kalender erscheinen ihre Termine auf allen Geräten.
- **Kalender vom Android-Handy** lassen sich genauso teilen, zum Beispiel ein Google-Kalender ohne Link. Sie werden nur aktualisiert, solange HomeWally auf diesem Handy offen ist. Für ein iPhone trägst du den Link des Kalenders am Tablet ein.
- **Jeder gemeinsame Termin erscheint nur einmal,** mit allen Personen, die ihn im Kalender haben. Dein Arbeitskalender bleibt privat, solange du ihn nicht teilst.

Daneben gibt es die Person, der das **Google-Konto** des Firebase-Projekts gehört. Sie kann alle geteilten Einträge lesen und bei Verlust des Admin-Handys ein neues bestimmen. Am einfachsten ist es, wenn ihr auch das Admin-Handy gehört.

![Drei Schritte: Admin-Handy einrichten, Wand-Tablet koppeln, weitere Handys dazunehmen](images/getting-started-de.png)

> **Du nutzt das Tablet schon?** Der gemeinsame Stand beginnt mit den Daten des Admin-Handys. Tritt das Tablet danach bei, werden seine Einträge ersetzt. Nimm sie deshalb vorher mit: auf dem Tablet unter **Einstellungen → Daten → Sicherung & Daten** exportieren und die Datei auf dem Handy importieren, **bevor** du es verbindest. Der Import ersetzt alles, was in HomeWally auf dem Handy steht, und übernimmt auch Einstellungen. Die Datei enthält private Daten. Lösche sie danach von beiden Geräten.

### 1. Admin-Handy einrichten

Öffne HomeWally auf dem Handy und lege in der Einführung die Personen an, oder importiere die Sicherung vom Tablet.

Damit alle Geräte denselben Stand zeigen, brauchen sie eine gemeinsame Ablage. HomeWally betreibt dafür keinen Server. Eine Person richtet ein eigenes, kostenloses Firebase-Projekt bei Google ein. Dafür sind ein Computer und etwas technische Erfahrung nötig. Die [Schritt-für-Schritt-Anleitung](BACKENDS.md) führt hindurch und macht das Handy zum Admin-Gerät. Beim ersten Abgleich wählst du aus, welche Artikel deiner Einkaufsliste du teilst.

### 2. Wand-Tablet koppeln

1. Auf dem Admin-Handy **Einstellungen → Daten → Family Sync** öffnen und **Gerät einladen** wählen. Es erscheint ein QR-Code.
2. Auf dem Tablet in der Einführung **Einer Familie beitreten** wählen und den QR-Code scannen. Läuft HomeWally dort schon, geht das auch unter **Einstellungen → Daten → Family Sync**.
3. Den angezeigten Prüfwert auf beiden Geräten vergleichen.
4. Auf dem Admin-Handy **Bearbeiten** wählen und freigeben. Danach auf dem Tablet bestätigen.

### 3. Weitere Handys dazunehmen

1. HomeWally auf dem Handy öffnen. Android-Nutzer im Testkreis nehmen die App, alle anderen die [Web-App](https://indigo-dev.github.io/homewally/) und installieren sie über das Browsermenü.
2. Wie das Tablet über das Admin-Handy koppeln und die passende Rolle wählen.
3. Unter **Wem gehört dieses Gerät?** die eigene Person wählen. Das bestimmt nur die Ansicht, nicht die Rechte.

Rollen änderst du später auf dem Admin-Handy unter **Verbundene Geräte**.

## Welche Betriebsart passt?

![Zwei Fragen: Womit öffnest du HomeWally? Wo liegen die Daten?](images/operating-modes-de.png)

| Du möchtest … | Nimm … |
|---|---|
| ein Tablet an der Wand, ohne Aufwand | Android-App oder Web-App, Daten nur auf dem Gerät |
| Tablet und Handys gemeinsam nutzen | zusätzlich ein eigenes Firebase-Projekt |

**Android-App oder Web-App?** Die Android-App kann mehr. Sie lädt Kalender-Links direkt, kann der Startbildschirm des Tablets sein und hört auf Wunsch auf „OK Wally“. Die Web-App läuft auch auf iPhone, iPad und Computer. Die [Übersicht aller Unterschiede](../README.md#android-vs-pwa-feature-overview) steht in der README.

## Gut zu wissen

- **Ohne Verbindung** bleiben deine Einträge auf dem jeweiligen Gerät. Zwei Geräte wissen dann nichts voneinander.
- **Mit Verbindung** liegen die geteilten Einträge in deinem Firebase-Projekt bei Google. Dazu gehören auch Gesundheit, Medikamente und Ausgaben, wenn du diese Wapps nutzt. Alle verbundenen Geräte und die Person mit dem Google-Konto können sie lesen. Es gibt keine Ende-zu-Ende-Verschlüsselung.
- **Immer nur auf dem Gerät** bleiben Zyklus, Fotos, abonnierte Kalender-Links und API-Schlüssel. Termine aus einem Kalender sehen die anderen nur, wenn du ihn teilst.
- **„Wem gehört dieses Gerät?“ ist keine Sperre.** Wer dein Handy entsperrt, kann auch die anderen Personen ansehen.
- **Ohne Internet** läuft HomeWally weiter. Änderungen werden später abgeglichen.
- **Handy oder Tablet verloren?** Entziehe ihm auf dem Admin-Handy den Zugriff. Bereits geladene Einträge auf dem Gerät löscht das nicht.
- **Admin-Handy verloren oder gewechselt?** Die Person mit dem Google-Konto bestimmt am Computer ein [neues Admin-Gerät](BACKENDS.md#admin-wiederherstellung-bei-geräteverlust). Die geteilten Einträge und die übrigen Geräte bleiben erhalten.

Erst ausprobieren? Die [Demo](https://indigo-dev.github.io/homewally/demo/) zeigt eine Beispielfamilie. Nach dem Neuladen ist alles wieder zurückgesetzt.
