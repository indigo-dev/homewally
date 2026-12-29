# So funktioniert HomeWally zu Hause

[English](GETTING_STARTED.md)

HomeWally zeigt deiner Familie oder WG auf einem Tablet an der Wand, was heute ansteht. Wer möchte, nutzt dieselbe App zusätzlich auf dem eigenen Handy.

![Links ein Wand-Tablet mit der Übersicht für alle, rechts zwei Handys mit der Ansicht einer Person](images/wall-and-phones-de.png)

- **Das Tablet gehört allen.** Es hängt in Küche oder Flur und zeigt Termine, Einkauf, Aufgaben und Wetter.
- **Das Handy gehört dir.** Du stellst einmal ein, wem es gehört. Danach startet HomeWally mit deiner Person. Die anderen kannst du jederzeit einblenden.
- **Das Handy ist freiwillig.** Ein Tablet allein genügt.

## Einrichten

![Drei Schritte: Tablet einrichten, Verbindung einrichten, Handys dazunehmen](images/getting-started-de.png)

### 1. Tablet einrichten

Öffne HomeWally auf dem Tablet und folge der Einführung. Du wählst eine Vorlage, etwa Familie oder WG, und legst die Personen an. Nur ein Tablet geplant? Dann bist du hier fertig.

### 2. Verbindung einrichten

Damit Tablet und Handys denselben Stand zeigen, brauchen sie eine gemeinsame Ablage. HomeWally betreibt dafür keinen Server. Eine Person richtet ein eigenes, kostenloses Firebase-Projekt bei Google ein. Dafür sind ein Computer und etwas technische Erfahrung nötig. Die [Schritt-für-Schritt-Anleitung](BACKENDS.md) führt hindurch.

Danach öffnest du auf dem Tablet **Einstellungen → Gerät & Daten → Family Sync** und erzeugst einen QR-Code zum Einladen.

### 3. Handys dazunehmen

1. HomeWally auf dem Handy öffnen. Android-Nutzer im Testkreis nehmen die App, alle anderen die [Web-App](https://indigo-dev.github.io/homewally/) und installieren sie über das Browsermenü.
2. In der Einführung **Einer Familie beitreten** wählen und den QR-Code scannen.
3. Den angezeigten Prüfwert auf beiden Geräten vergleichen und auf dem Tablet bestätigen.
4. Unter **Wem gehört dieses Gerät?** die eigene Person wählen.

Neue Geräte dürfen zunächst nur lesen. Auf dem Tablet kannst du ihnen das Bearbeiten erlauben.

## Welche Betriebsart passt?

![Zwei Fragen: Womit öffnest du HomeWally? Wo liegen die Daten? Der eigene Server über Docker ist in Planung.](images/operating-modes-de.png)

| Du möchtest … | Nimm … |
|---|---|
| ein Tablet an der Wand, ohne Aufwand | Android-App oder Web-App, Daten nur auf dem Gerät |
| Tablet und Handys gemeinsam nutzen | zusätzlich ein eigenes Firebase-Projekt |
| alles auf eigener Hardware betreiben | Das ist über Docker geplant, aber noch nicht möglich. |

**Android-App oder Web-App?** Die Android-App kann mehr. Sie lädt Kalender-Links direkt, kann der Startbildschirm des Tablets sein und hört auf Wunsch auf „OK Wally“. Die Web-App läuft auch auf iPhone, iPad und Computer. Die [Übersicht aller Unterschiede](../README.md#android-vs-pwa-feature-overview) steht in der README.

## Gut zu wissen

- **Ohne Verbindung** bleiben deine Einträge auf dem jeweiligen Gerät. Zwei Geräte wissen dann nichts voneinander.
- **Mit Verbindung** liegen die geteilten Einträge in deinem Firebase-Projekt bei Google. Dazu gehören auch Gesundheit, Medikamente und Ausgaben, wenn du diese Wapps nutzt. Alle verbundenen Geräte und die Person mit dem Google-Konto können sie lesen. Es gibt keine Ende-zu-Ende-Verschlüsselung.
- **Immer nur auf dem Gerät** bleiben Zyklus, Fotos, abonnierte Kalender-Links und API-Schlüssel.
- **„Wem gehört dieses Gerät?“ ist keine Sperre.** Wer dein Handy entsperrt, kann auch die anderen Personen ansehen.
- **Ohne Internet** läuft HomeWally weiter. Änderungen werden später abgeglichen.
- **Handy verloren?** Entziehe ihm auf dem Tablet den Zugriff. Bereits geladene Einträge auf dem Handy löscht das nicht.

Erst ausprobieren? Die [Demo](https://indigo-dev.github.io/homewally/demo/) zeigt eine Beispielfamilie. Nach dem Neuladen ist alles wieder zurückgesetzt.
