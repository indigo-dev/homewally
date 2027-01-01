# HomeWally · Produktausrichtung und Betriebsmodi

Stand 29.12.2026 · [Personas](personas.md) · [Plattformen](multiplatform.md) · [Backend](backend.md) · [Roadmap](roadmap.md)

Diese Datei ist die verbindliche Quelle für die Frage, was HomeWally ist und wie man es betreibt. README, Anleitungen, Store-Texte und Onboarding geben sie in Alltagssprache wieder. Ändert sich die Ausrichtung, wird zuerst diese Datei angepasst.

## Ausrichtung

**HomeWally ist die gemeinsame Übersicht für Familien und Wohngemeinschaften auf einem Wand-Tablet. Jedes Mitglied kann sie zusätzlich auf dem eigenen Handy nutzen, dort auf die eigene Person eingestellt.**

| | Wand-Tablet | Eigenes Handy |
|---|---|---|
| Rolle | Mittelpunkt, reicht allein aus | Wichtige Ergänzung, freiwillig |
| Wem gehört es? | Dem ganzen Haushalt | Einer Person |
| Startansicht | „Alle“ | Eigene Person, über **Wem gehört dieses Gerät?** |
| Typische Nutzung | Im Vorbeigehen lesen, kurz abhaken, gemeinsam planen | Unterwegs nachsehen, eintragen, abhaken |
| Diskretion | Raum ist halböffentlich, vertrauliche Inhalte bleiben verdeckt | Privater Bildschirm, trotzdem kein Zugriffsschutz |

Daraus folgt für jede Wapp:

- Das Tablet funktioniert vollständig ohne Handys, ohne Konto und ohne Familienverbindung.
- Das Handy ist keine verkleinerte Wand. Es beginnt bei der eigenen Person und zeigt den Haushalt auf Wunsch.
- Dieselbe Aufgabe bleibt auf beiden Geräten erledigbar. Es gibt keine künstlichen Sperren.
- Familien und WGs sind gleichrangig. Neue Texte sprechen vom Haushalt, wenn beide gemeint sind. WGs haben keine Eltern-Kind-Hierarchie.
- Das Geräte-Profil ist eine Vorauswahl. Es ist weder Login noch Berechtigung. Rechte hängen am gekoppelten Gerät.

## Betriebsmodi

Zwei unabhängige Entscheidungen: womit HomeWally geöffnet wird und wo die Daten liegen.

### App

| Modus | Stand | Einordnung |
|---|---|---|
| **Android-App** | Im Fokus. Verteilung über den internen Test bei Google Play. | Voller Funktionsumfang, optional als Startbildschirm. |
| **Web-App (PWA)** | Verfügbar über [GitHub Pages](https://indigo-dev.github.io/homewally/) | Gleiche Oberfläche. Einschränkungen durch den Browser stehen in der [README](../README.md#android-vs-pwa-feature-overview). |

iOS und Windows als native Apps sind pausiert. Beide Systeme nutzen die Web-App.

### Daten

| Modus | Stand | Was der Haushalt bekommt |
|---|---|---|
| **Nur auf dem Gerät** | Standard | Kein Konto, keine Einrichtung. Jedes Gerät hat seinen eigenen Stand. |
| **Eigenes Firebase-Projekt** | Verfügbar | Tablet und Handys teilen einen Stand. Die Daten liegen im Projekt der Familie bei Google, ohne Ende-zu-Ende-Verschlüsselung. |

Einen zentralen HomeWally-Server gibt es in keinem Modus. Die öffentliche Demo ist kein Betriebsmodus, ihre Daten verschwinden beim Neuladen.

**Ehrlich benennen.** Mehrere Geräte zeigen erst dann denselben Stand, wenn die Familienverbindung eingerichtet ist. Diese Einrichtung braucht heute einen Computer und etwas technische Erfahrung. Wer das Handy bewirbt, nennt diese Voraussetzung im selben Zusammenhang. „Bleibt auf dem Gerät“ gilt nur ohne Familienverbindung.

## Einheitliche Sprache

| Verwenden | Vermeiden |
|---|---|
| Wand-Tablet und eigenes Handy | Beliebige Geräte, Multi-Device |
| Familie oder WG, Haushalt | Nur „Familie“, wenn WGs mitgemeint sind |
| Familienverbindung, eigenes Firebase-Projekt | „Cloud-Sync“ ohne Angabe, wo die Daten liegen |
| Open Source unter Apache 2.0, kostenlos und werbefrei | „Nur für nichtkommerzielle Nutzung“, denn Apache 2.0 erlaubt auch kommerzielle Nutzung |

## Geräterollen

Genau ein Gerät ist Admin, empfohlen ist das persönliche Handy eines Erwachsenen. Das Wand-Tablet hängt offen und bekommt **Bearbeiten**. Neue Geräte starten mit **Nur lesen**. App, Anleitungen und Bilder nennen das Tablet nie als Ort zum Einladen oder Sperren. Rollen gelten für Geräte, nicht für Personen ([Backend](backend.md#weitere-geräte)).

## Teilen in der Familienverbindung

**Ein Haushalt teilt alles.** Jedes verbundene Gerät liest alle geteilten Bereiche, auch mit **Nur lesen** und unabhängig davon, wem es gehört. Die App sagt das, bevor sich ein Gerät verbindet und bevor der Admin eines freigibt. Nie geteilt werden die Bereiche in `EXCLUDED_LOCAL_DOMAINS`, etwa Zyklus und Fotos. Verdeckte Anzeigen am Wand-Tablet schützen vor Blicken, nicht vor Zugriff.

Entschieden am 30.12.2026, bewusst nicht gebaut:

| Idee | Warum nicht |
|---|---|
| Leserechte pro Bereich oder Person | Bräuchte personenbezogene Einladungen und eine feste Person je Gerät. Das Wand-Tablet gehört niemandem, und wer das Firebase-Projekt besitzt, sieht trotzdem alles. |
| Schalter „Mit Familie teilen“ pro Wapp | Ausgeschaltet entstehen zwei getrennte Bestände. Beim Umentscheiden drohen doppelte Einträge, Widersprüche und ungewolltes Teilen. |

**Merkposten** · Einzelne Einträge „Nur auf diesem Gerät“ für Gesundheit und Medikamente. Das vermeidet getrennte Bestände, muss aber in Kalender, Widgets, Sprache und Sicherung beachtet werden. Erst bauen, wenn Haushalte es wirklich brauchen.

## Erklärmaterial

Die [Einstiegsanleitung](../docs/GETTING_STARTED.de.md) ([English](../docs/GETTING_STARTED.md)) erklärt das Zusammenspiel für Anwender. Die Bilder unter `docs/images/` entstehen mit `npm run images:explain` aus der echten Demo. Nach sichtbaren Änderungen an Übersicht, Mein Tag oder Betriebsmodi neu erzeugen. Texte und Status stehen in `scripts/explain-scenes.mjs`.
