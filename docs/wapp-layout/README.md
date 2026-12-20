# HomeWally · Frühere Layoutstudie für 23 Wapps

> **Für neue und überarbeitete Ansichten gelten die [verbindlichen Designrichtlinien](../../DESIGN_SYSTEM.md).** Diese Studie dokumentiert einen früheren Entwurfsstand. Ihre fünf Layouts, die Aufgabenliste, der Timer und die Farbwerte sind Beispiele aus dem Prototyp. Die frei bewegliche To-do-Pinnwand bleibt erhalten.

Die Studie zeigt für jede Wapp eine exemplarische Ansicht. Die folgende Matrix beschreibt die damaligen Entwurfsideen einschließlich möglicher Vertiefungen. Die Vorschau läuft unabhängig von der installierten App und den acht Stilen.

![Die Aufgaben einer Familie bei 1440 × 900. Aufgaben links, Fortschritt und Ausblick rechts.](aufgaben.png)

## In zwei Minuten ausprobieren

Nach der üblichen Installation im Projektordner `node docs/wapp-layout/build.mjs` ausführen und **`node_modules/.cache/wapp-layout/HomeWally.html`** öffnen. Die Datei enthält Schrift, Bilder und Code. Sie lässt sich offline weitergeben. Bei laufendem Vite-Entwicklungsserver ist die Studie auch unter `/docs/wapp-layout/index.html` erreichbar.

1. Bei **To-dos** eine Aufgabe abhaken, rückgängig machen, eine Person auswählen und über **+ Aufgabe** einen langen Titel ergänzen. Liste, Zähler und Ausblick folgen derselben Auswahl.
2. Über den **Titel** zu **Schule** wechseln. Auf einem großen Bildschirm einen Tag öffnen. Anschließend das Fenster auf Telefonbreite verkleinern und zwischen den Wochentagen wechseln.
3. **Gesundheit** öffnen, ein Profil wählen, in den Impfpass schauen und zu **Alle** zurückgehen. Zum Vergleich im **Einkauf** die gemeinsame Liste öffnen.
4. Über **Mond oder Sonne** den Modus wechseln. Das **Zahnrad** enthält die Sprachwahl, eine Vorschau des Leerzustands und die Zuordnung zum Layout. Über das **Raster mit Plus** sind auch die seltener genutzten Wapps erreichbar.

Die Studie zeigt einen fiktiven Mittwoch im Juni. Sie nutzt weder echte Familiendaten noch Gerätefunktionen. Eingaben bleiben im Arbeitsspeicher. Ein Neuladen setzt sie zurück. Der Sprachwechsel lädt die vorgegebenen Erledigt-Markierungen neu. Dashboard, Kalender, Einstellungen und Launcher dienen als Orientierung. Es gibt keine Installationen, laufenden Timer, medizinischen Auswertungen oder Live-Verbindungen. Ein Profilwechsel demonstriert die Darstellung, er ist keine Zugriffskontrolle.

## 1 · Aufbau des Bildschirms

| Bereich | Was an derselben Stelle bleibt | Was entfallen darf |
| --- | --- | --- |
| Navigation | Auf dem Tablet links der feste Kern, darunter die persönlich sortierte, scrollbare Wapp-Liste, am Ende der Zugang zu allen Wapps. Auf Android gehört der Launcher zum Kern. | Im Web entfällt der Launcher. Auf dem Telefon liegen Kern und Wapp-Auswahl unten. |
| Kopf | Links ein eindeutiger Wapp-Titel mit Wechsler. Rechts die Personenauswahl oder der Haushaltskontext, ganz außen das Zahnrad der Wapp. | Bei wenig Platz weichen zuerst die Namen neben den Avataren. Die zugänglichen Namen bleiben erhalten. |
| Funktionen | Links die aktivierten Funktionen in ihrer eingestellten Reihenfolge. Rechts höchstens eine Hauptaktion mit Verb oder Objekt, etwa „+ Aufgabe“. | Bei einer einzigen Funktion wandert die Aktion vor das Zahnrad. Ohne Aktion und ohne Tabs entfällt die Zeile ganz. |
| Inhalt | Ein eigener vertikaler Scrollbereich. Die wichtigste Frage steht zuerst, die ergänzende Information daneben oder darunter. | Ohne sinnvolle Ergänzung bekommt der Hauptinhalt eine begrenzte Breite. Keine leeren Platzhalterspalten. |
| Detail | Eine Zeile öffnet genau ein Objekt. Kurzinfos und Editoren liegen in einem deckenden Dialog. Zurück führt zum Auslöser und zur bisherigen Scrollposition. | Eine direkt ausführbare Aktion wie Abhaken benötigt keine Zwischenansicht. |

**Beispiel für die Gewichtung.** Wer mit einer Hand den Einkauf abhakt, braucht die offenen Artikel und einen schnellen Weg zum Ergänzen. Der Vorrat darf daneben stehen. Eine Frage nach der nächsten Abfahrt verlangt zuerst eine gut erkennbare Zeit. Weitere Verbindungen stehen darunter. Beides nutzt denselben Kopf. Die unterschiedliche Gewichtung entsteht innerhalb der Inhaltsfläche.

### Personen ohne doppelte Auswahl

| Geltung | Verhalten von „Alle“ | Verhalten bei Auswahl |
| --- | --- | --- |
| **Familie** | Alle sichtbaren Einträge einschließlich gemeinsamer Einträge. | Zugeordnete und gemeinsame Einträge bleiben. Dieselbe Regel gilt für Summen, Fortschritt und Vorschau. |
| **Teilnahme** | Nur die in dieser Wapp freigegebenen Profile, etwa Kinder mit Stundenplan. | Die globale Person wird übernommen, sofern sie teilnimmt. Andernfalls zeigt die Wapp deutlich „Alle“ innerhalb des erlaubten Kreises. |
| **Privat** | Neutraler Einstieg ohne Daten, Verlauf, Zähler oder Vorschau. | Erst bewusst ein erlaubtes Profil öffnen. Beim Verlassen schließen. Das Profil setzt die globale Auswahl nicht um. |
| **Haushalt** | Einkauf, Wetter oder Müll bleiben gemeinsam. | Der Knopf „Haushalt“ lässt die globale Person jederzeit wechseln und erklärt, warum die aktuelle Ansicht für alle gleich bleibt. |

Im Zielsystem bedeutet eine leere Teilnehmerliste „niemand freigeschaltet“. Der Einstieg verlinkt auf die Wapp-Einstellungen. Falls viele Personen oder lange Namen nicht in den Kopf passen, bleibt ein kompakter Knopf mit der aktuellen Auswahl sichtbar. Er öffnet eine vollständige Liste mit Avatar und Namen, „Alle“ steht zuerst. Dieser Überlauf ist für die Produktintegration vorgesehen. Die Studie verwendet vier feste Personen.

**Beispiel** · Lina in To-dos auswählen → Schule zeigt Linas Unterricht → Einkauf zeigt den gemeinsamen Einkauf → To-dos zeigt wieder Lina. Gesundheit öffnet dabei nie automatisch Linas Akte. Filter sind flüchtig. Berechtigungen, Diskretion und Freigaben müssen unabhängig davon durchgesetzt werden.

## 2 · Das passende Grundlayout wählen

| Wenn die erste Frage lautet … | Grundlayout | Große Fläche | Kleine Fläche |
| --- | --- | --- | --- |
| Was kann ich jetzt abhaken? | **Liste** | Eine breite Liste, daneben Fortschritt oder nächste Gruppe | Offene Einträge zuerst, Erledigtes eingeklappt, Ausblick danach |
| Was passiert an welchem Tag? | **Woche** | Sieben gleich breite Spalten. Heute trägt die gefüllte Datumsmarke. | Sieben Tagesknöpfe und eine lesbare Tagesliste. Die Umrandung zeigt die Auswahl. |
| Was ist zu diesem Profil oder Objekt bekannt? | **Akte** | Profil und Fachbereiche links, nächster Termin oder Pflege rechts | Profil, Bereiche, Kontext untereinander. Ein Bereich öffnet eine Detailansicht. |
| Was ist der nächste oder wichtigste Wert? | **Fokus** | Ein großer Wert mit Einheit, Ort oder Zeit. Verlauf darunter und Ausblick daneben. | Aktueller Wert vor Verlauf. Große Medien öffnen bei Bedarf im Vollbild. |
| Was möchte ich auswählen oder starten? | **Galerie** | Gleichwertige Kacheln in drei Spalten, Bild, Name und ein kurzer Zusatz | Zwei Spalten, bei sehr langen Titeln eine. Start und Details getrennt halten. |

**Eine Wapp kann das Muster je Funktion wechseln.** Schule öffnet den Stundenplan als Woche. Die Packliste ist eine Liste. Eine Prüfung hat ein Datum und ein Detail. Ein eigener zweiter Kalender innerhalb der Wapp ist entbehrlich. Der zentrale Kalender bleibt der Ort, an dem Termine verschiedener Wapps zusammenlaufen.

![Schule im Dunkelmodus. Sieben Tage, zwei freigeschaltete Kinder und ein gemeinsamer Kopf.](schule.png)

<img src="essen-mobil.png" width="270" alt="Essensplan auf 360 Pixeln. Sieben Tagesknöpfe, der gewählte Tag und die Zutaten für heute.">

## 3 · Anwendung auf alle 23 Themen

Die erste Spalte nach dem Namen beschreibt die bevorzugte Basisansicht. Der letzte Eintrag jeder Zeile ist die Information für einen kurzen Blick auf das Dashboard. Optionale Funktionen werden erst nach Aktivierung sichtbar.

### Familie

| Wapp | Einstieg und Geltung | Nächster Schritt und Vertiefung | Widget |
| --- | --- | --- | --- |
| To-dos | Liste · Familie | Heute abhaken, nächste Fälligkeiten ansehen. Routinen und Checklisten als eigene Listen. | Nächste offene Aufgabe mit Avatar |
| Geburtstage | Fokus · Familie | Nächster Anlass mit Alter und Restzeit, danach zwölf Monate. Jahrestage und Geschenkideen im Detail. Unzugeordnete Kontakte bleiben gemeinsam. | Zwei Varianten für Übersicht und Einzelperson |
| Ausgaben | Fokus · Familie | Letzte Buchung, Verlauf, Ausgabe erfassen. Taschengeld und Hausarbeitsbonus als personenbezogene Buchungen. | Zeitraum und Summe im gewählten Umfang |
| Gesundheit | Akte · Privat | Profil bewusst öffnen. Stammdaten mit Blutgruppe, Allergien und Erkrankungen, Impfpass mit Gültigkeit, Vorsorge und Arzttermine getrennt. | Diskreter Einstieg, keine Befunde |
| Spiele | Galerie · Familie | Spiel wählen, Stufe und eigene sowie Familienbestleistung ansehen. Die Spielzeitregeln greifen vor dem Start. | Zuletzt gewähltes Spiel oder Rekord |

### Zuhause

| Wapp | Einstieg und Geltung | Nächster Schritt und Vertiefung | Widget |
| --- | --- | --- | --- |
| Einkauf | Liste · Haushalt | Artikel abhaken oder ergänzen. Kategorien im Editor, Vorrat separat. Übernahmen aus anderen Wapps landen in derselben Liste. | Offene Artikel |
| Medikamente | Liste · Teilnahme | Fällige Einnahme mit Präparat, Uhrzeit und Avatar. Vorratswarnung mit Text, Hausapotheke und 14-Tage-Verlauf als Vertiefung. | Nächste Einnahme gemäß Sichtbarkeit |
| Müll | Fokus · Haushalt | Nächste Abholung mit Tonnenbild und Bezeichnung, Zeitpunkt für das Herausstellen, danach weitere Abholungen. | Tonne und Vorabendhinweis |
| Zyklus | Akte · Privat | Nach Profilauswahl Kalender und Prognose. Diskretionsmodus umfasst Einstieg, Widget und automatische Ausgaben. | Neutraler Zugang im Diskretionsmodus |
| Essen | Woche · Haushalt | Tag öffnen, Mahlzeit auswählen. Rezeptideen als Galerie, Zutaten gesammelt an Einkauf übergeben. | Nächste Mahlzeit |
| Vorsorge | Liste · Haushalt | Zuerst bald ablaufende Vorräte, dann Bestand. Checklisten, offline verfügbare Leitfäden und Notfallplan direkt erreichbar. | Nächste Bestandsprüfung |
| Putzplan | Woche · Familie | Wer übernimmt heute welchen Bereich? Checkliste pro Aufgabe, Rotation und optionale Fairness im Detail. | Nächste Zuständigkeit |
| Reminder | Liste · Familie | Nach Dringlichkeit und Frist. Objektakte für Auto, Heizung, Ausweis oder Vertrag enthält Wiederholung und Eskalationsstufen. | Nächste Frist mit Objekt |
| Haustiere | Akte · Haushalt | Tier öffnen. Tierartspezifische Kennung, Versicherung und Tierarzt als Bereiche, Pflege mit Zuständigkeit daneben. | Nächste Pflegeaufgabe |
| WG | Galerie · Familie | Anwesenheit mit Avataren. Pinnwand als Karten, geteilte Vorräte als Liste, Hausregeln als Dokument. | Wer da ist oder neuester Zettel |
| Standby | Fokus · Haushalt | Vorschau für Uhr, Foto oder beides. Erst nach Start verschwinden Kopf und Navigation. Berührung führt zurück. | Foto oder Uhr |

### Lernen und Fokus

| Wapp | Einstieg und Geltung | Nächster Schritt und Vertiefung | Widget |
| --- | --- | --- | --- |
| Schule | Woche · Teilnahme | Stunden mit Fach und Avatar. Arbeiten und Schulmittel als Listen, Packliste für den nächsten Schultag. | Nächste Stunde oder Arbeit |
| Training | Fokus · Teilnahme | Nächste Einheit und letzte Aktivitäten. Trainingsplan als Woche, Fortschritt und Gewicht als getrennte Verläufe. | Nächste Einheit, kein Gewicht als Vorgabe |
| Studium | Woche · Teilnahme | Vorlesungen, Klausuren und Abgaben. ECTS als Fortschritt, Fokus-Timer als eigene Fokusansicht. | Nächste Veranstaltung oder Frist |
| Timer | Fokus · Familie | Kürzeste Restzeit groß, parallele Timer einzeln bedienbar. Küche, Alltag und Pomodoro als Vorlagen. | Nächster Ablauf mit Bezeichnung |

### Werkzeuge

| Wapp | Einstieg und Geltung | Nächster Schritt und Vertiefung | Widget |
| --- | --- | --- | --- |
| Abfahrten | Fokus · Haushalt | Nächste Linie mit Richtung, Zeit und Datenstand. Tür-zu-Tür-Route, Verkehr und Karte vertiefen dieselbe Verbindung. | Nächste Verbindung mit Aktualität |
| Wetter | Fokus · Haushalt | Ort, Wetterbild und Temperatur. Stunden und Woche danach. Radar, Wind, Luft und UV bei Bedarf öffnen. | Aktueller Wert oder gezielte Vorhersage |
| Android | Galerie · Haushalt | Installierte Apps direkt starten. Verwaltung und Kiosk-Einstellungen getrennt. Ohne Launcher-Fähigkeit entfällt der Zugang. | App-Schnellstart nur auf Android |

## 4 · Gestaltung und Maße

Alle Maße sind CSS-Pixel. Ausschlaggebend ist der tatsächlich verfügbare Platz. Ein 10-Zoll-Gerät mit hoher Auflösung kann dieselbe Ansicht wie ein größeres Tablet nutzen. Schriftvergrößerung und geteilte Fenster können die kompakte Ansicht früher erfordern.

| Breite | Rahmen und Raster | Inhalt |
| --- | --- | --- |
| Ab 1180 | Leiste 90, Außenabstand etwa 3,55 % der Breite, maximal 66. Arbeitsfläche maximal 1600 einschließlich Rändern. | Haupt- und Nebenbereich etwa 61 zu 39, Abstand 18–32. Wochenraster über beide Spalten. |
| 921–1179 | Leiste 76, Außenabstand 24. | Zwei Spalten etwa 57 zu 43. Avatar ohne sichtbaren Namen bei Platzmangel. Woche als Tagesauswahl. |
| 761–920 | Leiste 76, Außenabstand 24. | Hauptaufgabe zuerst, Hilfskarten darunter. Kurze Hilfskarten dürfen sich eine Zeile teilen. |
| Bis 760 oder bis 520 Höhe | Kernnavigation unten mit Safe Area. Auf Telefonen 11–18 Außenabstand. | Eine Lesespalte, Filter unter dem Titel, Plus als beschriftetes Symbol für Screenreader. In niedrigen Fenstern kompakter, bei Bedarf scrollbarer Kopf. |

### Visuelle Hierarchie

- **Flächen** · Eine Karte fasst eine fachliche Gruppe zusammen. Zeilen teilen sich die Fläche und sind durch feine Linien getrennt. Radius 26 auf großen, 21 auf kleinen Geräten. Innenabstand 23–40 auf großen und 14–20 auf kleinen Geräten. Ein sanfter Schatten trennt Karte und Hintergrund. Keine Kette verschachtelter Schatten.
- **Typografie** · Lokal eingebundene Plus Jakarta Sans. Titel 28–42 bei Gewicht 800, Kartentitel 21–28 bei 780, Aufgaben 17–22 bei 690, Zusatztexte 14–15 bei 530. Auf kleinen Telefonen dürfen Titel bis 24 und Listentexte bis 15 sinken. Große Werte nutzen 34–60 und tabellarische Ziffern. In der Produktintegration bleiben die Schrift-Tokens des jeweiligen Stils wirksam.
- **Bildsprache** · Navigation als einheitliche Linien-Icons mit `currentColor`. Inhaltsbilder helfen beim Erkennen von Tätigkeiten oder Gegenständen. Avatare und fachliche Farben wie Tonnenfarben sind Daten. Sie bestimmen weder Knopffarbe noch Kartenrahmen. Eine Illustration begleitet den Fortschritt und hält den Textbereich frei.
- **Interaktion** · Zielgröße mindestens 44 × 44, bevorzugt 48–54. Eine ganze Aufgabenzeile ist antippbar. Ein Status hat immer auch Text, Form oder Symbol. Tastaturfokus erhält eine 3-Pixel-Kontur mit Abstand. Fokus darf weder im Scrollrand noch unter der fixen Kopfzeile verschwinden.
- **Bewegung** · Wechsel 180–240 ms, kleine Verschiebung und Deckkraft. Schließen etwa 170 ms. Reduzierte Bewegung deaktiviert die Übergänge. Auf dem Wandgerät bleibt die Dekoration statisch.

### Gemeinsame Farbrollen

| Rolle | Hell | Dunkel |
| --- | --- | --- |
| `--bg` | `#F4F4FA` | `#13131E` |
| `--surface` / `--sheet` | `#FFFFFF` / `#FFFFFF` | `#212131` / `#252538` |
| `--surface-2` / `--tint-base` | `#E8E9F2` / `#EFEBFF` | `#2E2E43` / `#372F57` |
| `--text` / `--muted` | `#202037` / `#65657B` | `#F4F3FC` / `#B7B6CE` |
| `--accent` / `--accent-text` | `#6046CC` / `#FFFFFF` | `#B9A9FF` / `#211643` |
| `--line` / `--line-strong` | `#E9E9F0` / `#9293A7` | `#39394C` / `#83839E` |
| `--ok` / `--danger` | `#207863` / `#BF314B` | `#67D8B7` / `#FF8C9F` |

Violett kennzeichnet in jeder Wapp dieselbe Entscheidung. Solide Auswahlflächen und die heutige Datumsmarke verwenden die Gegenfarbe, getönte Flächen die normale Textfarbe. Rechnerische Kontraste für Hell und Dunkel auf den definierten Flächen betragen 15,87 und 14,38 für Haupttext auf Karten, 4,69 und 6,67 für Sekundärtext auf der Tableiste sowie 6,47 und 8,08 für Text auf der Primäraktion. Die feine Trennlinie ist rein dekorativ. Eingabegrenzen und leere Kontrollkreise nutzen die stärkere Linie.

## 5 · Vertrag für weitere Wapps

**Die Wapp liefert Inhalte und Verhalten. Der gemeinsame Rahmen entscheidet über Platz, Umbruch und Leserichtung.** Eine erste Spezifikation lässt sich vor der Umsetzung in sechs Zeilen festhalten.

| Entscheidung | Beispiel Schule |
| --- | --- |
| Leitfrage und Grundlayout | Was steht heute an? Woche |
| Geltung und gemeinsamer Anteil | Freigeschaltete Kinder, Unterricht immer mit Person |
| Basis, Erweiterungen, Reihenfolge | Stundenplan zuerst, optional Arbeiten und Packliste. Erste aktive Funktion öffnet sich. |
| Hauptinhalt und wichtigste Aktion | Unterricht pro Tag, Tag öffnen |
| Ergänzung und Vertiefung | Nächste Arbeiten, Detail eines Fachs |
| Übergänge zu anderen Bereichen | Widget öffnet passenden Tag, Prüfung führt in den Kalender, Zahnrad zur Schule |

### Bausteine im Repository

1. **Rahmen** · Die Studie trennt [Zuordnung und Filterregeln](model.ts), [Kopf und Navigation](studio.tsx), [Inhaltsmuster](patterns.tsx), [Beispieldaten](examples.ts) und [Gestaltung](layout.css). `specs` gibt jedem Wapp-Schlüssel Layout und Personenkreis. Die Typen koppeln die fünf Renderer an diese Zuordnung. Personen im Produkt immer über stabile IDs referenzieren. Die Beispielnamen sind fiktiv.
2. **Built-in-Wapps** · Für eine Übernahme den vorhandenen `ModuleHeader` mit einem Platz für die Personenauswahl und einem optionalen Funktionsbereich ergänzen. `MemberFilter`, `ViewTabs`, `Avatar`, `FeatureOrderList`, `Modal` und `OverlayToast` weiterverwenden. Eine aktive Funktion braucht einen Inhaltsbereich und höchstens eine Hauptaktion. Die App besitzt Navigation, globale Auswahl, Einstellungen, Bestätigungen und Rückweg.
3. **Externe Pakete** · Der heutige [Wapp-Vertrag](../WAPPS.md) liefert Theme, Sprache und SDK. CSS-Variablen im eigenen Dokument nutzen, Änderungen über `HomeWally.onThemeChange` verfolgen. Nur mit `family:read` auf die Personenliste zugreifen. Der Host reicht die hier vorgeschlagenen Layouts und den globalen Filter noch nicht automatisch in jedes iframe. Für echte automatische Integration wäre ein gemeinsamer, versionierter Satz von Vorlagen und eine explizite Schnittstelle für den erlaubten Personenkreis nötig. Bestehende Pakete behalten ihre Darstellung, bis sie sich für die Vorlage entscheiden.
4. **Gestaltung** · Bei der Übernahme die Reihenfolge `app → modules → themes` respektieren. Der Rahmen kennt keine Wapp-Farbvariable. Im vorhandenen Wally-Stil stammen bereichsspezifische Tönungen unter anderem aus `--hue`. Im Zielbild beziehen Auswahl, Widget-Kopf und Hauptaktion ihre Farbe aus dem globalen Akzent. Dialoge in Glas-Stilen bleiben deckend. Die Studie ersetzt keine produktiven Tokens.
5. **Einstellungen** · Oben die verbindliche Basis und zuschaltbare Funktionen in sortierbarer Reihenfolge. Darunter nur die Einstellungen aktiver Funktionen. Allgemeines vor Personentabs. Eine ausgeschaltete Erinnerung versteckt Uhrzeit, Ton und Unteroptionen. Der erste aktive Eintrag bestimmt den Einstieg. Auf dem Dashboard öffnet eine konkrete Widget-Aktion dagegen das zugehörige Objekt.
6. **Widgets** · Gleiche Symbolik, Überschrift links oben, innen `2px 14px 12px` Abstand. S zeigt eine Aussage, M ergänzt Zeit oder Person, T zeigt eine Folge, L verbindet Hauptwert und kurze Liste, XL eignet sich für Wochen oder Verlauf. Nur Größen anbieten, die inhaltlich gewinnen. Vorschau, leerer Zustand und Bearbeiten nutzen dieselbe Form. Bei privaten Inhalten die Sichtbarkeit vor dem Erstellen der Vorschau prüfen.

### Zustände als Teil des Designs

| Zustand | Erwartetes Verhalten im Produkt |
| --- | --- |
| Keine Daten | Zentriertes Symbol, kurze Erklärung, einzige Aktion im Kopf. Bei leerem Filter eine Rückkehr zu „Alle“ ermöglichen. |
| Wenig Inhalt | Kurze Karte, freie Fläche zulassen. Einen fehlenden Verlauf auslassen. |
| Viele Daten | Feste Werkzeugleiste und ein Hauptscrollbereich. Nach Tag oder Objekt gruppieren. Große Datenmengen abschnittsweise laden. |
| Laden und offline | Vorhandene Daten mit Zeitstempel stehen lassen. Leere Bereiche reservieren. Ohne Daten einen klaren Netz- oder Berechtigungshinweis mit passender Aktion zeigen. |
| Fehler im Formular | Entwurf behalten, Meldung am betroffenen Feld, Fokus zum Fehler. Ein Speichern erst nach bestätigter Änderung quittieren. |
| Erledigen und Rückgängig | Rückmeldung oben mittig als Overlay, ohne Layoutsprung. Ton und Haptik gemäß Produkteinstellungen. |
| Vollbild | Nur bewusst für Spiel, Karte oder Standby. Sichtbarer Rückweg oder antippbare Bedienelemente, Rückkehr zum bisherigen Kontext. |

### Prüfung vor einer Produktübernahme

- Auf dem Wandgerät aus Armeslänge die nächste Aktion, die betroffene Person und den Rückweg finden. Bei 2 und 20 aktiven Wapps bleiben Kern und Wapp-Auswahl erreichbar.
- Mit leerer, kleiner und langer Liste, langen deutschen und englischen Namen, fehlenden Profilen und vergrößerter Schrift prüfen. Keine doppelte Personenauswahl oder Hinzufügen-Schaltfläche.
- 360 Pixel, niedrige Fenster, Hochformat, 10-Zoll-Klasse und große Querformate abdecken. Hell und Dunkel, alle acht bestehenden Stile, Tastatur, reduzierte Bewegung, PWA und Android-WebView getrennt prüfen.
- Beim Übergang in die Produkt-App die vorhandenen Verträge für Übersetzungen, Sprache, Demo, Backup, Datenschutz, Synchronisierung und Widgets erneut prüfen. Die Beispieldaten der Studie gehören in keinen Produkt-Store.
- Für die erste Umsetzung **To-dos, Schule und Gesundheit** als drei unterschiedliche Fälle wählen. Erst wenn deren gemeinsame Teile feststehen, Fokus und Galerie mit Wetter und Spielen ergänzen. Die übrigen Wapps lassen sich danach funktionsweise einordnen.

**Quellen der lokalen Assets.** HomeWally-Logo und Komponenten aus dem Repository, Plus Jakarta Sans aus dem vorhandenen Fontsource-Paket, Gegenstände und Wetterbilder aus den lokalen Fluent-3D-Sätzen. Die [Lizenzhinweise](../../public/notices/) werden in die Offline-Datei eingebettet. Landschaft und Beispielporträts sind für diesen Entwurf gezeichnet.
