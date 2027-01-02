# HomeWally · Verbindliche Designrichtlinien

> Jede Wapp soll sich vertraut bedienen lassen und gleichzeitig etwas Eigenes zu entdecken bieten.

HomeWally hilft Familien und WGs, ihren Alltag auf einen Blick zu organisieren. Am Wand-Tablet soll man im Vorbeigehen erkennen, was ansteht, für wen es gilt und was man als Nächstes tun kann. Das eigene Handy ergänzt die Wand. Dort beginnt HomeWally bei der eigenen Person ([Produktausrichtung](specs/product.md)).

**Geltung.** Diese Richtlinie gilt für neue und überarbeitete Ansichten im Kern, in integrierten und externen Wapps, Widgets und Einstellungen, in der PWA und unter Android. Sie beschreibt das Zielbild. Bestehende Abweichungen werden bei der Überarbeitung des jeweiligen Bereichs berücksichtigt. Verbindliche Bildreferenzen gibt es für [große Layouts](#tablet-design-patterns) und [Smartphones](#mobile-design-patterns). Weitere Studien und Screenshots dienen der Anschauung, sofern sie hier nicht ausdrücklich als verbindlich gekennzeichnet sind. Für die technische Umsetzung und Tests gilt ergänzend [AGENTS.md](AGENTS.md). Externe Wapps nutzen die verfügbaren [SDK-Schnittstellen](docs/WAPPS.md).

**Anwendung.** Vor dem Entwurf die Fragen in [Abschnitt 9](#9-entwurf-und-abnahme) beantworten. Die Regeln gelten unabhängig vom Stil. Die Beispiele in Abschnitt 8 illustrieren Entscheidungen und sind kein Auftrag, zusätzliche Funktionen zu bauen.

**Verbindliche Ausnahme.** Für die [Einkaufs-Wapp](#ausnahme-einkauf) bleibt der bestehende Arbeitsbereich bei einer allgemeinen Neugestaltung erhalten.

## 1. Gemeinsamer Rahmen, eigener Charakter

| Ebene | Was bleibt vertraut? | Was darf variieren? |
| --- | --- | --- |
| Rahmen | Navigation, Titel, Personenwahl, Einstellungen, Funktionswechsel, Ort der Hauptaktion | Sichtbare Funktionen und Platzbedarf |
| Bedienung | Auswählen, hinzufügen, bearbeiten, bestätigen, abbrechen, zurückkehren, Rückmeldung | Fachlich passende Verben und direkte Gesten |
| Hauptinhalt | Eine erkennbare Hauptaufgabe mit klarer Blickführung | Anordnung, Maßstab, Objekte, Tiefe und Bewegung |

**Jede Wapp hat ein prägendes Element.** Es macht ihren Nutzen verständlich und darf Freude bereiten. Pro Ansicht führt ein Motiv. Ein Dialog oder eine Detailseite kann ganz ruhig bleiben. Drei Ausprägungen sind gleichwertig.

- **Information.** Wetter und Dashboard überzeugen durch die Komposition der Inhalte. Die vertraute Übersicht ist hier bereits der besondere Moment.
- **Objekt.** Form und Farbe der Tonne machen die nächste Abholung sofort erkennbar. Ein Griff zur Seite blättert zum nächsten Termin.
- **Raum und Mechanik.** Die To-do-Pinnwand lebt davon, dass man Zettel selbst platziert, verschiebt und in der Größe verändert. Diese Freiheit bleibt erhalten. Filter und Bearbeitung folgen dem gemeinsamen Rahmen.

**Drei Muster für den Einstieg.** Jede Wapp wählt das Muster, das zu ihrer Aufgabe passt. So bleibt sie einzigartig, ohne beliebig zu werden.

| Muster | Passt, wenn … | Beispiele |
| --- | --- | --- |
| **Moment** | genau eine Sache als Nächstes dran ist | Mein Tag, Müll, Geburtstage, Reminder, Training |
| **Cockpit** | mehrere Themen erst zusammen ein Bild ergeben | Schule, Studium |
| **Objekt oder Ort** | man direkt am Gegenstand oder in einem Raum handelt | Medikamente, Pinnwand, Putzplan, Haustiere, Vorsorge |

**Prüffrage: Erkennt man die Wapp auch ohne Text?** Eine Liste aus weißen Karten mit Symbol, Titel, Datum und Pfeil könnte zu jeder Wapp gehören. Sie zeigt Datensätze statt der Sache selbst und ist als Startansicht zu wenig.

**Prüffrage: Is it fun to use?** Der Wow-Effekt wirkt beim ersten Blick. Ob eine Wapp Freude macht, entscheidet sich bei der hundertsten Benutzung. Deshalb wird sie benutzt und nicht nur angesehen: die häufigste Aufgabe dreimal hintereinander erledigen und ehrlich antworten.

- **Die häufigste Handlung fühlt sich gut an.** Sie antwortet sofort und passt zur Sache: Das Geodreieck wandert in den Ranzen, die Tonne rollt los.
- **Man sieht, dass etwas geschafft ist.** Der Ranzen schließt sich. Punkte, Serien und Druck braucht es dafür nicht.
- **Ausprobieren lohnt sich.** Was antippbar aussieht, reagiert. Jeder Schritt lässt sich zurücknehmen.
- **Nichts bremst.** Keine Bewegung lässt warten, kein Umweg kostet einen zweiten Tipp. Was beim dritten Mal nervt, fliegt raus.

Bei Medikamenten, Gesundheit oder dem Notfallplan heißt Freude: leicht, sicher und erledigt. Albern wird es dort nie.

### Zusammenspiel

**Eins bewegt, das andere antwortet.** Freude entsteht oft zwischen zwei Elementen, die dieselbe Sache aus zwei Blickwinkeln zeigen. Die Hand bewegt das eine, das andere antwortet im selben Moment. So versteht man den Zusammenhang, ohne ihn zu lesen. Das Vorbild ist die Jahresansicht der Geburtstage: Die Liste rollt und rastet an einer Marke ein, im Kalender hebt sich dazu der Monat und der Tag wächst.

| Baustein | Bedeutung | Geburtstage |
| --- | --- | --- |
| **Führung** | Ein Element liegt in der Hand und hat eine eigene, passende Bewegung. | Liste zum Rollen |
| **Raste** | Eine feste Stelle zeigt, was gerade gilt. Es gilt immer genau eines. | Marke in der Mitte |
| **Echo** | Das zweite Element zeigt dasselbe an seinem eigenen Ort. | Monat und Tag im Kalender |
| **Rückweg** | Ein Tipp auf das Echo bewegt die Führung. | Monat antippen, Liste rollt hin |

- **Beide sagen etwas Eigenes.** Die Liste sagt wer, der Kalender sagt wann. Zeigen beide dasselbe, ist eines davon überflüssig.
- **Das Echo folgt während der Bewegung**, nicht erst nach dem Loslassen. Es ist leiser als die Führung: heben, wachsen, färben. Gemeinsame Farbe verbindet beide.
- **Beide sind gleichzeitig zu sehen.** Passt das nicht, schrumpft das Echo auf den Teil, der gerade gilt. Auf dem Handy bleibt nur der markierte Monat.
- **Ansehen ändert nichts.** Rollen und Markieren speichern keine Daten. Dafür braucht es einen eigenen Tipp.
- **Es geht auch ohne Geste und ohne Bewegung.** Tippen und Tastatur führen zum selben Ziel. Bei `prefers-reduced-motion` springt die Markierung ohne Animation.

Im Einkauf führt der Vorrat und die Liste antwortet mit derselben Abteilung. In der Schule gibt es dasselbe als Tipp: Ein Fach im Tagesband hebt seine Einträge im Heft hervor. Auf der Pinnwand führt der Zettel und das Punkteraster antwortet: Es leuchtet in der Personenfarbe um den bewegten Zettel, beim Ablegen läuft eine Welle hindurch und die Kanten der anderen Zettel leuchten kurz auf. Im Wetter führt der Stundenverlauf und das Fenster antwortet: Der Finger zieht durch den Tag, draußen wandern Sonne, Wolken und Regen mit. Im Putzplan führt eine Aufgabe unter „Unser Werk“ und ihre Kacheln leuchten auf. Im Training führt ein Vorhaben und seine Punkte auf der Sprungbahn werden größer. Im Zyklus führt ein Zeiger durch alle Ringe und die Einträge früherer Zyklen antworten. In der Gesundheit zeigen Zeile und Figur dasselbe: Tippt man das eine an, antwortet das andere. Im Studium führt der Semesterstreifen und die Karten der offenen Woche antworten. In den Spielen führt die Spielrolle und die Gesichter auf der Schiene gleiten an ihren Platz. Das Muster passt, wenn eine Wapp dieselben Dinge ohnehin zweimal zeigt, etwa als Liste und Kalender, Verlauf und Tag oder Vorrat und Liste. Ein zweites Element nur für den Effekt hinzuzufügen, ist kein Zusammenspiel. Pro Ansicht genügt eines.

**Die Mechanik der Wirklichkeit dient als Vorbild.** Ein Drehregler verändert die Zeit, ein Zettel folgt dem Finger, ein Fach kann sich schließen. Plastizität entsteht durch Form, dezente Kanten, Überlagerung, Licht und nachvollziehbare Bewegung. Holzmaserung, Leder, fotorealistische Kulissen und dekorative Animationen vermeiden. Ein Detail ist gelungen, wenn es das Erkennen, Bedienen oder Erinnern erleichtert. Keine gegenständliche Metapher erzwingen.

## 2. Aufbau und Orientierung

Auf großen Tablets bleibt der Kern links erreichbar. Übersicht, Kalender und Mein Tag haben feste Plätze, der Launcher erscheint auf unterstützten Geräten. Die sortierbaren aktiven Wapps scrollen separat, auch bei 20 Einträgen. Weiche Kanten zeigen weitere Einträge, und die geöffnete Wapp ist immer sichtbar. Der unterste Platz ist fest: Passen alle Wapps in die verfügbare Höhe, steht dort das Plus zum HomeWally Store. Passen sie nicht, steht dort „Alle“ und öffnet sämtliche Wapps als Kacheln samt „Wapp hinzufügen“. Entscheidend ist der tatsächliche Platz, keine feste Anzahl. Beschriftungen bleiben auch kompakt mindestens 12 px groß. Der Zugang zu weiteren Wapps und Designs im HomeWally Store bleibt eindeutig erreichbar. Auf dem Smartphone rücken die wichtigsten Ziele nach unten, die Wapp-Auswahl bleibt direkt zugänglich.

| Bereich | Anordnung und Verhalten |
| --- | --- |
| Kopf | Titel links. Bei Personenbezug rechts die einzige Personenwahl, ganz rechts die Wapp-Einstellungen. |
| Funktionszeile | Aktive Funktionen links in der konfigurierten Reihenfolge (`<WappToolbar>`). Rechts höchstens eine hervorgehobene Hauptaktion, etwa „Timer starten“ oder „+ Aufgabe“. Die Funktionszeile liegt immer *außerhalb und oberhalb* von `.view`-Inhaltsflächen (nie in eine `.view`-Karte eingeschlossen); mehrere Inhaltsflächen darunter schließen oben bündig miteinander ab. |
| Eine Funktion | Funktionszeile entfällt. Eine notwendige Kopfaktion rückt in den Kopf. Eine direkte Aktion am Objekt braucht kein Duplikat oben. |
| Inhalt | Der Blick fällt zuerst auf die Hauptaufgabe. Hilfreicher Kontext folgt daneben oder darunter. Übergänge zu Details sind am zugehörigen Inhalt erkennbar. |

Kopf und benötigte Werkzeuge bleiben beim Scrollen erreichbar. Leere Zeilen entfallen. Bei Enge Beschriftungen sinnvoll kompakt darstellen und Funktionen erreichbar halten. Ein Plus pro Hinzufügen-Aktion genügt. Externe Wapps ergänzen nur die Teile, die der Host nicht bereits zeigt.

**Personenwahl.** Zuerst klären, wem die Daten gehören. Die Auswahl im Kopf steuert die Sicht. Die Zuordnung im Editor legt fest, wem ein Eintrag gehört.

- **Haushalt** wie Müll, Wetter und gemeinsamer Einkauf kommt ohne wirkungslosen Personenfilter aus. Ein zuvor gewählter Familienkontext bleibt erhalten.
- **Familie** wie Kalender und To-dos bietet jederzeit „Alle“ und einzelne Personen an. „Alle“ zeigt alle zulässigen Einträge. Ein Personenfilter zeigt die eigenen und die für diese Person relevanten gemeinsamen Einträge.
- **Teilnehmerkreis** wie Schule, Training oder Medikamente wird in den Wapp-Einstellungen festgelegt (`builtInMembers.<id>`). Nur freigeschaltete Personen erscheinen in der Auswahl. Fehlt die Teilnahme, führt ein Hinweis zur Einrichtung. Bei einem leeren Filter hilft die Rückkehr zu „Alle“, soweit zulässig.
- **Vertrauliche Profile** erfordern eine bewusste Auswahl. „Alle“ bleibt diskret. Keine automatische Öffnung der ersten Akte. Eine Startseite darf zeigen, was jemand ausdrücklich für alle freigegeben hat; alles andere steht dort höchstens als „Privater Termin“, ohne Anzahl und Grund. Die gleiche Diskretion gilt für Widgets, Vorschauen, Kalender und Sprachausgabe.

Personen mit Avatar und möglichst Namen zeigen, Gruppen mit Avatarstapel. Die Personenwahl sitzt im Kopf. Bei ausreichender Breite erscheint die integrierte Leiste, bei Enge öffnet eine kompakte Taste das Avatar-Menü. Eine zweite Profilzeile und native `<select>`-Felder für Personen entfallen. Integrierte Wapps verwenden `Avatar`, `AvatarStack` und die gemeinsame Personenwahl.

### Tablet Design Patterns

**Verbindliche Referenz für große Layouts.** Der freigegebene Tablet-Kopf zeigt die drei Entscheidungen, die auf einen Blick unterscheidbar sein müssen. Finn ist ausgewählt, „Aufgaben“ ist geöffnet und „+ Aufgabe“ legt einen Eintrag an. Die konkrete Farbpalette, Schrift und Beschriftung folgen dem Stil und der Wapp.

#### Integrierte Personenleiste

- **Eine gemeinsame Fläche.** Rechts neben dem Titel und vor den Einstellungen stehen „Alle“ und die verfügbaren Personen in einer zusammenhängenden, abgerundeten Leiste. Jedes Segment zeigt Avatar und Namen. Nur die Auswahl erhält eine eigene Füllung. Einzelne Rahmen, Schatten pro Person und farbige Avatar-Ringe entfallen.
- **Person ausgewählt.** Die stilgerecht harmonisierte Personenfarbe aus Abschnitt 6 füllt das gesamte Segment hinter Avatar und Namen deckend aus. Die Schrift wechselt je nach tatsächlicher Füllung zwischen hell und dunkel. Die gewählte Person bleibt zusätzlich durch die Form des gefüllten Segments und kräftigere Schrift erkennbar. Tastaturfokus bleibt separat sichtbar.
- **„Alle“ ausgewählt.** Das Segment mit Gruppensymbol und „Alle“ trägt den zentralen Stilakzent. Die Hauptaktion behält diesen Akzent bei jedem Personenwechsel.
- **Weitere Personen.** Ihre Farbe erscheint dezent im Avatar-Hintergrund. Namen und Avatare bleiben gut lesbar und wirken weiterhin bedienbar. Bei unterstützter Mehrfachauswahl erhält jede ausgewählte Person ihre eigene Füllung. „Alle“ und einzelne Auswahlen schließen einander aus.
- **Platzbedarf.** Sobald Titel, vollständige Leiste und Einstellungen nicht mehr gemeinsam in eine Zeile passen, übernimmt das kompakte Personenmenü die aktuelle Auswahl. Touch-Ziele bleiben mindestens 44 × 44 CSS-Pixel groß. Bei Haushalts-Wapps ohne Personenbezug entfällt die Leiste.

#### Erhabene Funktions-Tabs

Bei mehreren Funktionen steht links in der zweiten Zeile ein zusammenhängender Umschalter. Rechts steht die Hauptaktion mit Symbol und Beschriftung. Die Reihenfolge folgt den Wapp-Einstellungen.

- **Grundfläche.** Eine zurückhaltend abgesetzte, abgerundete Fläche fasst die Tabs zusammen. Inaktive Beschriftungen stehen direkt darauf und bleiben gut lesbar.
- **Aktive Funktion.** Ein leicht erhabenes, abgerundetes Rechteck mit kräftiger Schrift und weichem Schatten hebt den gewählten Tab hervor. Im hellen Modus liegt eine helle Fläche auf einer leicht abgedunkelten Leiste. Im dunklen Modus erzeugen abgestufte Oberflächen und eine dezente Kante denselben Tiefeneindruck. Die Fläche bleibt neutral, unabhängig von Person und Bedienakzent.
- **Wechsel.** Die erhabene Fläche gleitet kurz und ruhig zum gewählten Tab. Beschriftungen, Leiste und Hauptaktion bleiben an ihrem Platz. Bei reduzierter Bewegung erfolgt der Wechsel direkt. Auf Smartphones gilt dieselbe erhabene, abgesetzt hinterlegte Segment-Leiste mit kompakterem Innenabstand.
- **Sichtbarkeit.** Personen- und Funktionssegmente haben mindestens 44 × 44 CSS-Pixel Bedienfläche. Bei Auswahl, Größenwechsel oder veränderter Beschriftung rückt der aktive Tab vollständig in den sichtbaren Bereich. Nur die Tab-Leiste bewegt sich. Weiche Kanten zeigen weitere Funktionen an. Manuelles Wischen bleibt frei.

### Mobile Design Patterns

**Verbindliche Referenz für den Smartphone-Rahmen.** Die Mobile Design Patterns legen die Anordnung von Kopfzeile, Funktionszeile und unterer Navigation sowie die Kennzeichnung der aktiven Elemente fest. Farben und Schrift folgen dem gewählten Stil. Die Statusleiste übernimmt das Gerät. Der mittlere Bereich bleibt der jeweiligen Wapp vorbehalten. Bei To-dos bleibt dort die bewegliche, skalierbare Pinnwand erhalten.

#### Kopf und Funktionszeile

1. **Eine Kopfzeile (mit Scroll-Einklappen).** Links steht der Titel. Rechts daneben folgen bei Personenbezug der kompakte Auswahlknopf und ganz rechts die Wapp-Einstellungen. Uhrzeit und Datum aus der Systemleiste werden im Wapp-Kopf nicht wiederholt. Ein fachlich relevantes Datum wie der ausgewählte Kalendertag bleibt beim Inhalt. Beim Runterscrollen längerer Listen darf die Kopfzeile sanft nach oben einklappen, während Funktionszeile und Hauptaktion erreichbar bleiben; beim leichten Hochscrollen oder Tab-/Wapp-Wechsel erscheint sie sofort wieder.
2. **Personenwahl als Dropdown.** Die abgerundete Taste zeigt Gruppensymbol, „Alle“ und Pfeil nach unten. Bei einer Person zeigt sie Avatar und Namen, bei Mehrfachauswahl Avatarstapel und Anzahl. Antippen öffnet direkt an der Taste ein Menü mit Avataren, Namen und sichtbarer Auswahl. Bestehende Mehrfachauswahl bleibt auch ohne langes Drücken bedienbar. Teilnehmerkreis und Diskretion gelten wie oben. Bei Haushalts-Wapps entfällt die Taste.
3. **Funktionen direkt darunter.** Links stehen die aktiven Funktionen in der eingestellten Reihenfolge in derselben abgesetzt hinterlegten Segment-Leiste mit erhabener Auswahlfläche wie auf dem Tablet (kompakt gepolstert). Rechts bleibt die lokale Hauptaktion als kompakte, abgerundete Symboltaste erreichbar. Bei „Offen / Erledigt“ öffnet das Plus einen neuen Zettel. Bei vielen Funktionen darf nur der Tab-Bereich horizontal scrollen. Bei einer Funktion gilt die Ein-Zeilen-Regel aus Abschnitt 2.
4. **Bei Enge.** Lange Namen zuerst auf Avatar und kurze Beschriftung verdichten. Der vollständige Name bleibt im Menü und für Screenreader verfügbar. Titel und Bedienelemente dürfen sich weder überlagern noch die Personenwahl in eine eigene Zeile drücken. Symboltasten erhalten eindeutige zugängliche Namen und mindestens 44 × 44 CSS-Pixel große Touch-Ziele.

5. **Weitere Aktionen.** Tabs und Hauptaktion haben Vorrang. Passen die Nebenaktionen daneben, bleiben sie direkt erreichbar. Bei Platzmangel öffnet „…“ das lokale Menü „Weitere Aktionen“. Im To-do-Beispiel bleiben bei 360 px „Offen“ und „Erledigt“ samt Zählern und das Plus sichtbar. „Aufräumen“ und „Alle entfernen“ sind im Menü erreichbar. Eine bestehende Sicherheitsabfrage bleibt erhalten.
6. **Kalender.** Der Zeitraum bleibt einschließlich Monat und Jahr lesbar. Bei sehr wenig Platz darf der Personenknopf nur Avatar und Pfeil zeigen. Das geöffnete Menü bleibt innerhalb der Bildschirmränder und zeigt auch lange Namen vollständig. Die Funktionszeile bleibt mobil einzeilig (Ansichtstabs, „Heute“ mit fester Breite in beiden Zuständen, „…“ für Zeitraum-Pfeile und Tagesanzahl sowie bei Enge für Aktualisieren sowie „+“).

#### Feste Navigation am unteren Rand

Die Leiste bleibt beim Scrollen sichtbar. Reihenfolge und Anzahl der Ziele sind unabhängig davon, ob zwei oder zwanzig Wapps aktiv sind. Alle verfügbaren Ziele passen gleichzeitig in eine Zeile. Die Leiste selbst scrollt nie.

| Von links nach rechts | Symbol | Wirkung |
| --- | --- | --- |
| Übersicht | Haus | Dashboard öffnen |
| Kalender | Kalenderblatt | Zentralen Kalender öffnen |
| Android-Launcher | Vier Quadrate | Geräte-Apps öffnen, nur bei verfügbarem und aktiviertem Launcher |
| Mein Tag | Tagesring | Persönliche Tagesübersicht öffnen |
| Aktuelle Wapp | Symbol und Name der Wapp | Zur zuletzt genutzten Wapp zurückkehren, in einer geöffneten Wapp die Auswahl zeigen |
| Wapps | Neun Felder, im selben Feld rechts | Aktive Wapps in ihrer konfigurierten Reihenfolge zur Auswahl zeigen |

- In der PWA und ohne Launcher verteilen sich die übrigen Ziele über die volle Breite. Es bleibt kein leerer Platz. **Jedes Ziel behält in allen Ansichten seinen Platz und seine Breite.**
- **Wischen über die Leiste wechselt die Wapp.** Nach links geht es zur nächsten, nach rechts zur vorherigen Wapp der eingestellten Reihenfolge. Weiterziehen überspringt mehrere, der Name im Feld zeigt laufend das Ziel, Loslassen öffnet es. Von Übersicht, Kalender und Mein Tag führt der erste Schritt zur zuletzt genutzten Wapp. Im Inhalt wechselt Wischen nie die Wapp, dort gehören horizontale Gesten der Wapp. Pfeiltasten und Auswahl sind die Alternativen ohne Geste.
- **Ausgewogene Breiten.** Das Wapp-Feld ist 132 px breit, der Name steht klein unter seinem Symbol. Den übrigen Platz teilen sich die drei oder vier Ziele links gleichmäßig, bei 360 px mit Launcher noch je 48 px.
- Die SVG-Symbole messen 22 × 22 CSS-Pixel. Die Höhe der Leiste bleibt gleich, einschließlich des Platzes für die Gestenzone.
- Das aktive Ziel erhält eine abgerundete, getönte Fläche. Übersicht, Kalender, Mein Tag und Launcher zeigen ein Symbol mit zugänglichem Namen. Das Wapp-Feld nennt die Wapp beim Namen und ist hervorgehoben, solange sie geöffnet ist.
- „Wapp hinzufügen“ öffnet den Store beim Entdecken. Das Plus im Kopf erstellt Inhalte der aktuellen Wapp.
- „Wapps“ öffnet eine kompakte Auswahl von unten. Hier darf die Sammlung scrollen. Sie endet oberhalb der Leiste, die sichtbar bleibt. Ein zweiter Tipp auf „Wapps“, Herunterziehen am Kopf oder ein Tipp daneben schließt sie. Die geöffnete Wapp ist beim Öffnen im Blick. Schließen ohne Wechsel stellt den vorherigen Fokus und die bisherige Ansicht wieder her. Systemränder und Gestenbereich freihalten. Der letzte Inhalt bleibt oberhalb der Leiste erreichbar. Für bewusstes Vollbild gilt Abschnitt 7.
- Beim Öffnen erhält „Schließen“ den Fokus. Tab und Umschalt+Tab bleiben in der Auswahl. Escape oder Zurück führt wieder zur Taste „Wapps“. Beim Übergang zur Seitenleiste schließt die Auswahl und bleibt auch bei der Rückkehr geschlossen.
- **Zurück** schließt auf dem Smartphone zuerst Offenes und führt dann schrittweise durch die zuletzt besuchten Ansichten bis zur Übersicht, in Browser, PWA und Android gleich.
- **Automatische Rückkehr zur Übersicht** gilt der Wand. Auf dem Smartphone ist sie aus und lässt sich unter „Gerät“ einschalten. Zyklus und Gesundheit schließen sich auch dort.

#### Übergang zwischen Gerätegrößen

| Bereich | Smartphone | Kleines Tablet | Wand-Tablet |
| --- | --- | --- | --- |
| Navigation | Fest unten | Kompakte Seitenleiste | Seitenleiste mit festem Kern |
| Personenwahl | Dropdown im Kopf | Integrierte Leiste oder Dropdown nach Platz | Integrierte Leiste mit Personenfüllung, bei Enge Dropdown |
| Funktionswechsel | Erhabene Segmente (kompakt, bei Bedarf scrollbar) | Erhabene Segmente im Tablet-Layout | Erhabene Segmente |
| Hauptaktion | Symbol mit zugänglichem Namen | Symbol und Text, soweit Platz | Symbol und Text |
| Ergänzende Übersicht | Auf Abruf | Nach Platz und Nutzen | Neben dem Kern, wenn hilfreich |
| Kurze Verwaltung | Sheet von unten oder eigene Vollbildansicht | Dialog | Dialog |

Der Host stellt den gemeinsamen Rahmen für alle Wapps bereit. Integrierte Wapps nutzen die gemeinsamen Komponenten für Navigation, Kopf und Funktionswechsel. Externe Wapps ergänzen nur die fehlenden lokalen Bedienelemente. Beim Wechsel der Größe bleiben aktive Funktion, Auswahl und Arbeitsstand erhalten.

### Ausnahme Einkauf

**Einkauf behält seine bestehende Gestaltung und Bedienung.** Beim Planen tippt man auf ein Produkt im Vorrat und sieht sofort, was auf der Liste steht. Im Laden steht das schnelle Abhaken im Vordergrund. Beides gehört zu einem zusammenhängenden Arbeitsablauf.

Nur die globale Navigation und der gemeinsame Wapp-Kopf mit Titel und Einstellungszugang kommen für eine Angleichung infrage. Auch dort die verfügbare Arbeitsfläche prüfen. Der gemeinsame Einkauf bleibt ohne Personenfilter. Unterhalb des Wapp-Kopfs gelten die folgenden Regeln vorrangig vor den allgemeinen Layout-, Tab- und Aktionsmustern.

- **Auf breiten Flächen** stehen bei Schreibzugriff die Einkaufsliste links und der größere Vorrat rechts gleichzeitig zur Verfügung. Beide Bereiche behalten ihre eigenen Werkzeuge und Scrollpositionen. Keine zusätzliche Funktionszeile, kein vorgeschaltetes Cockpit und kein globales Artikel-Plus.
- **Auf schmalen Flächen** bleibt der kompakte Umschalter „Liste“ mit Artikelzahl und „Vorrat“ erhalten. Er wechselt zwischen den beiden Arbeitsbereichen und behält seine eigene Gestaltung. Bei reinem Lesezugriff bleibt die Liste allein sichtbar.
- **Im Arbeitsbereich** bleiben die bebilderten Produktkacheln, Abteilungsfarben und -filter, Suche, häufig gekaufte Artikel, Größenwahl und Bearbeitung im Vorrat erhalten. Antippen zum Hinzufügen und Erhöhen, die Minus-Taste, Abhaken mit Rückgängig, automatische Kacheldichte und die gruppierte Vollbildübersicht bleiben direkt nutzbar.
- **Bewegung verbindet beide Bereiche** als [Zusammenspiel](#zusammenspiel): Der Vorrat führt, seine Abteilung leuchtet auf der Liste auf, und ein angetippter Artikel wandert an seinen Platz. Ein Tipp auf eine Abteilung der Liste rollt den Vorrat dorthin. Größe und Anordnung der Kacheln ändern sich dadurch nicht. Auf dem Smartphone fliegt der Artikel zum Umschalter „Liste“, die Abteilungen sind dort nicht antippbar. Beim Abhaken landet der Artikel im Wagen im Kopf der Liste, die übrigen Kacheln rücken gleitend nach. Der Wagen erscheint erst mit dem ersten Artikel und ändert die Höhe des Kopfs nicht.

Bei Änderungen an gemeinsamen Komponenten und Stilen prüfen, ob sie unbeabsichtigt den Umschalter, die Kategoriefilter oder die Kacheln verändern. Mit derselben Beispielliste vor und nach der Anpassung sichtbare Artikel, Lesbarkeit und Bedienwege vergleichen. Die Ausnahme betrifft das Redesign. Fehlerbehebungen, Barrierefreiheit und technische Qualitätsanforderungen bleiben gültig.

## 3. Einstieg, Übersicht und Vertiefung

**Die erste aktive Funktion in der eingestellten Reihenfolge ist die Startansicht.** Basisfunktionen bleiben aktiv. Optionale Funktionen werden in den Wapp-Einstellungen zugeschaltet und zusammen mit den Basisfunktionen sortiert. Eine separate Startauswahl entfällt. Jede Funktion, die nach vorn rücken kann, braucht einen verständlichen Einstieg. Ein gezielter Aufruf aus Widget, Kalender oder Sprachsteuerung darf direkt zum passenden Tag, Objekt oder Detail führen.

Eine Wapp kann eine Übersicht, mehrere Arbeitsansichten, Details und Verwaltung enthalten. Das passende Layout wird **je Funktion** gewählt. Schule verwendet einen Überblick, der den Schultag mit Hausaufgaben, Arbeiten und Packsachen verknüpft, eine Woche für Unterricht und Karten je Fach (Lehrkraft, Raum, Packhinweis, Noten, Farbe). Eine Ansicht bekommt keine zweite Tab-Leiste als Filter; nur Personen dürfen darunter als Reiter mit Avatar stehen. Diese Ansichten teilen sich Orientierung und Bedienung.

| Priorität | Frage | Platz |
| --- | --- | --- |
| 1 · Kern | Was ist jetzt wichtig oder direkt zu tun? | Sofort sichtbar und bedienbar |
| 2 · Kontext | Was hilft bei der aktuellen Entscheidung oder beim nächsten Schritt? | Dezent im selben Blickfeld, bei Enge auf Abruf |
| 3 · Vertiefung | Was brauche ich gelegentlich zur Erklärung oder Nachvollziehbarkeit? | Über das Objekt oder eine benannte Aktion |
| 4 · Verwaltung | Was richte ich ein, pflege oder ändere ich selten? | Eigener Zugang gemäß Abschnitt 4 |

**Wapps mit mehreren Themen beginnen mit einem Überblick, der sie verknüpft.** Er zeigt Zusammenhänge an der Sache selbst: Das Geodreieck hängt an der Mathestunde, für die man es braucht. Mehrere Kacheln nebeneinander, die nur auf Tabs verweisen, sind kein Überblick. Kurzes vertieft ein Dialog. Einen eigenen Tab bekommt nur, worin man länger arbeitet. Reicht der Überblick aus, entfallen die Tabs. Bei Vorsorge könnte oben sichtbar sein, was fehlt, was bald abläuft und welcher Schritt zuerst hilft. Ein Tipp führt unmittelbar zu den betroffenen Vorräten. Der Notfallplan bleibt direkt erreichbar. Jede Kennzahl muss eine konkrete Frage beantworten. Der Überblick ist eine sortierbare Basisfunktion und steht ab Werk vorn. Der [Einkauf](#ausnahme-einkauf) bleibt ausgenommen, und eine Wapp mit nur einem Thema braucht keine vorgeschaltete Seite.

**Platz allein rechtfertigt keinen Inhalt.** Beim Timer helfen Schnellwahlen und die zuletzt genutzten Zeiten beim nächsten Start. Eine Auswertung der Minuten hilft dabei nicht und entfällt. Beim Müll hilft der Blick auf die nächsten Termine bereits heute bei der Planung.

## 4. Funktionen, Werkzeuge, Verwaltung und Einstellungen

**Verlauf ist eine sekundäre Funktion (verbindlich).** Historie, Protokolle und rückblickende Statistiken zur Nachvollziehbarkeit öffnen sich bei Bedarf über eine benannte Taste wie „Verlauf“ in einem Dialog oder Sheet. Sie erhalten keinen eigenen Tab, keinen Platz in der Funktionsreihenfolge und keine Startansicht. Die Rückkehr erhält Auswahl, Position und Fokus. Eine optionale Anzeige lässt sich separat in den Einstellungen ausblenden, ohne Einträge zu löschen.

Eine Ausnahme setzt voraus, dass die Auswertung vergangener Daten selbst die Kernaufgabe der Wapp ist. Diese Entscheidung muss im Design-Review begründet werden. Der aktuelle Stand und die nächste Aktion dürfen im Blickfeld bleiben, etwa „1 von 4 bestätigt“ in der Tageskassette. Die 14-Tage-Auswertung gehört in den Verlaufsdialog.

| Entscheidung | Passende Form | Beispiel |
| --- | --- | --- |
| Würde jemand die Wapp gezielt dafür öffnen und länger darin arbeiten? | Eigene Funktion mit Platz für ihren Arbeitsablauf | Stundenplan, Rezeptbibliothek, Hausapotheke |
| Ist es ein einzelner direkter Schritt? | Benannte Aktion am Inhalt oder im Kopf | Aufgabe hinzufügen, Timer pausieren |
| Muss man kurz etwas nachsehen, auswählen oder ändern und dann zurück? | Dialog oder Sheet mit klarem Abschluss | Eigene Timer-Zeit, Terminimport, Eintrag bearbeiten |
| Werden wenige Objekte gelegentlich gepflegt? | Benannte Verwaltung im Dialog als Ausgangspunkt | „Meine Tonnen“ |
| Ändert sich das Verhalten der Wapp dauerhaft? | Wapp-Einstellungen am Zahnrad | Vorabenderinnerung, Ton, Teilnahme, Funktionsreihenfolge |

**Inhalte werden in der Wapp gepflegt.** Für „Meine Tonnen“ bietet sich eine kompakte Übersicht mit den vorhandenen Tonnen und einer Hinzufügen-Aktion an. Die Auswahl öffnet den Designer in derselben Dialogebene, mit Rückweg zur Übersicht. Keine gestapelten Dialoge. Wird die Pflege selbst zur regelmäßigen Arbeit mit Suche, Vergleich oder vielen Datensätzen, erhält sie eine eigene Ansicht.

**Einstellungen zeigen Abhängigkeiten schrittweise.** Allgemeines steht zuerst, danach folgen personenbezogene Einstellungen in Avatar-Tabs. Jede optionale Funktion beginnt mit ihrer Grundentscheidung. Unteroptionen erscheinen erst bei aktivierter Funktion und erfüllten Voraussetzungen. Das gilt auch für weitere Unterebenen. Ein fehlender Zugang wird dort erklärt, wo man ihn einrichten kann.

**Jede Wapp-Seite folgt derselben Reihenfolge (verbindlich).** 1. Wer nutzt sie? 2. Funktionen & Reihenfolge. 3. Das Wichtigste dieser Wapp. 4. Erinnerungen. 5. Kalender (`<CalendarGroup>`). 6. Anzeige und Nebensächliches. 7. Zugeklappt unter „Erweitert“ (`<Fold>`): Technik, Zugangsdaten, Löschen. Was es nicht gibt, entfällt. Lange Auswahlen wie Symbolsätze sind ebenfalls zugeklappt. Ein Eintrag, der auf diesem Gerät, ohne die passende Wapp oder ohne Daten nichts bewirkt, erscheint nicht. Was schon gespeichert ist, lässt sich dagegen immer löschen, auch wenn die Funktion dazu aus ist. Erinnern und „Im Kalender anzeigen“ sind getrennte Entscheidungen.

**Hinweise bleiben bei einer kurzen Zeile** und kommen ohne Technikwörter aus. Was mit Datenschutz oder Datenverlust zu tun hat, wird trotzdem gesagt.

**Einzelne Einstellungen sind auffindbar.** Die Suche nennt nicht nur Bereiche, sondern auch Zeilen und führt direkt dorthin. Jede neue Zeile steht in `src/settings/settingsIndex.ts`; ein Test prüft das. Was mehrere Wapps gleich anbieten, etwa Einträge im Kalender, steht zusätzlich gesammelt an einer Stelle und bedient dort denselben Schalter. Untertitel nennen in wenigen Wörtern, was auf der Seite wirklich steht.

Bei vielen Einstellungsbereichen mobil eine durchsuchbare Übersicht statt einer überlangen horizontalen Leiste anbieten. Der direkte Einstieg aus einer Wapp öffnet ihren Bereich ohne Umweg. Neue Bereiche beginnen oben; bei Rückkehr in die Übersicht bleiben Suche, Position und Fokus erhalten.

Zurück oder Abbrechen führt zur vorherigen Auswahl, Position und zum auslösenden Element. Bei Änderungen bleibt der Kontext erhalten, soweit das bearbeitete Objekt noch existiert.

## 5. Raum, Zeit und Scrollen

**Ziel auf 12–15-Zoll-Tablets ist ein vollständiger erster Blick ohne Seitenscrollen.** Titel, Kontext, Hauptinhalt und wichtigste Handlung passen bei typischer Belegung ins sichtbare Feld. Auf 10-Zoll-Geräten und Smartphones bleiben Kern und Handlung zuerst erreichbar. Lesbarkeit und sichere Bedienung haben Vorrang. Umfangreiche Daten dürfen innerhalb ihrer klar begrenzten Arbeitsfläche scrollen.

1. Zuerst lesbare Größen, Abstände und gut erreichbare Bedienelemente sichern. Für das Hauptobjekt eine sinnvolle Maximalgröße wählen.
2. Bei mehr Platz die Gliederung verbessern. Wenn es nützt, eine ergänzende Übersicht danebenstellen. Freie Fläche darf bleiben.
3. Bei Enge ergänzende Inhalte verdichten, auf Abruf anbieten oder in eine Folgeansicht verschieben. Weder Text noch Touch-Ziele unter die lesbare Größe drücken. Kein Abschneiden wichtiger Informationen.
4. Eine vollständige Woche ab 1180 px in sieben ausgerichteten Spalten zeigen. Bei Enge etwa einen Tagesstreifen mit Agenda verwenden. Eine willkürliche Aufteilung in vier und drei Tage vermeiden.

**Dichte Raster.** Wo benachbarte Einträge nicht einzeln sicher zu treffen sind, führt ein gut erreichbares Ziel zur gleichwertigen Liste mit allen Einzelaktionen im selben Kontext. Beispielsweise öffnet der Tageskopf die Termine und Schulzugänge dieses Tages. Keine überlappenden Trefferflächen oder verfälschten Zeitspannen.

**Lange Dialoge und Gesprächskarten.** Kopf mit Schließen und benötigte Hauptaktionen erreichbar halten. Den Inhalt dazwischen scrollen lassen. Auch mit Bildschirmtastatur und im flachen Querformat muss man die letzte Eingabe sehen, bestätigen oder abbrechen können.

**Die Scrollrichtung folgt der Aufgabe.** Zeitlich geordnete Nachbarn wie Stunden, Tage oder Abholungen können horizontal durchblättert werden. Der aktuelle Zeitpunkt, die Richtung und weitere Inhalte müssen erkennbar sein. Pfeile oder antippbare Ziele ergänzen Wischen. Wo der Vergleich zählt, die Einträge gleichzeitig zeigen. Listen, Akten und Verläufe laufen meist vertikal. Pro Arbeitsfläche eine eindeutige Scrollrichtung, keine konkurrierenden verschachtelten Gesten. Eine frei bearbeitbare Pinnwand erhält einen eigenen klar begrenzten Raum.

**Beispiel Müll.** Die nächste Abholung steht groß und mittig im Fokusbereich. Beim Ziehen folgt die Tonne unmittelbar dem Finger. Nach dem Loslassen rastet sie ruhig und etwas langsamer beim nächsten Termin ein. Auf breiten Displays kann rechts eine kompakte vertikale Terminübersicht stehen. Sie bleibt zweitrangig: ohne eigene Karte, schmal und gedämpft. Tippen und Wischen ändern dieselbe Auswahl. Die tatsächlich nächste Abholung behält ihre eigene Kennzeichnung. Auf schmalen Geräten öffnet „Alle Termine“ dieselbe Übersicht.

## 6. Farbe und visuelle Hierarchie

**Jede Farbe beantwortet eine Frage.** Pro Ansicht führt eine inhaltliche Farbrolle. Der gewählte Stil bestimmt die gemeinsame Umgebung. Die übrigen Farben werden in Fläche und Intensität zurückgenommen. Ein dringender Zustand darf die Aufmerksamkeit vorübergehend übernehmen.

| Rolle | Bedeutung | Verbindliche Anwendung |
| --- | --- | --- |
| 1 · Stil | In welcher Umgebung bin ich? | Der Stil definiert Grundflächen, Schrift, Kontrast, Linien, Rundungen, Licht und Schatten. Große Flächen bleiben ruhig. |
| 2 · Bedienakzent | Was kann ich tun & wie weit ist es? | Ein gemeinsamer Akzent des gewählten Stils (`--accent`) für Navigation, Fokus, „Alle“, Hauptaktionen, **alle Fortschritts- und Füllstandsbalken** (auch bei 100 %, kein Grün-Wechsel) sowie **Kacheln für monochrome Linien-/Vektorsymbole** (`--tile-mono-bg` / `--tile-mono-border` + `--accent-ink`). Vordergrund-Texte und -Icons auf Flächen nutzen immer `--accent-ink` (WCAG AA ≥ 4,5:1). Keine eigene Bedien- oder Themenfarbe pro Wapp, auch bei Kopfzeilen und Widgets (z. B. Uhr-Wochentag in `--accent-ink`). |
| 3 · Personen · B | Wem gehört es? | Die gewählte Farbe bleibt erkennbar und wird bei der Darstellung an den Stil angepasst. Primärer Träger ist der Avatar; in der integrierten Personenleiste füllt sie das ausgewählte Segment. **Pinnwand- und WG-Notizzettel** nutzen ausschließlich die Personenfarbe bzw. Mehrpersonen-Mischung (`noteStyle`), ohne Personenzuordnung `--accent`. |
| 4 · Ausnahmen · Planungsraster | Wo strukturiert Farbe ein dichtes Raster? | Eigene Themen-/Kategoriefarben sind ausdrücklich auf **Einkauf** (`DS-14`), **Schule/Stundenplan**, **Studium** und **Zyklus** begrenzt. Andere Wapps (Vorsorge, Putzplan, Rezepte, Haustiere, Reminder, WG-Zettel) bieten keine eigenen Item-/Themen-Farbwähler und keine bunten Kartenkanten an. |
| 5 · Objekte & Bildsymbole · A | Wie sieht es wirklich aus? | Komplexe mehrfarbige Bildsymbole (z. B. Vorsorge-Illustrationen, Essen-, Trainings-, Ausgaben- oder Geburtstags-Emojis) und reale Gegenstände (Mülltonnen, Tabletten/Kapseln, ÖPNV-Linien, Wetter, Spiele) behalten ihre Originalfarben strikt *im* Objekt – nie als Kartenrand oder Balken und **immer auf neutraler Objekt-Kachel** (`--tile-obj-bg` / `--tile-obj-border`, keine `--accent`-Tönung). |
| 6 · Zustand | Muss ich handeln? | Sparsam für echte Signalwerte (`+/-`-Salden, überfällige Fristen, Gefahren/Warnungen mit eindeutigem Zeichen und Rot/Bernstein), nie als reguläre Balkenfarbe. Inaktiv wird zurückgenommen. Die Auswahl folgt dem jeweiligen Bedienelement aus Abschnitt 2. |

### B · Personen und Kategorien stilgerecht darstellen

Die gespeicherte Farbe bleibt unverändert. Beim Zeichnen werden Helligkeit und Sättigung zentral auf Stil, Modus und Kontrast abgestimmt. Die Farbfamilie und Unterscheidbarkeit bleiben erhalten. Ein Stilwechsel ist reversibel. Gleiche Identitäten erscheinen innerhalb eines Stils überall gleich, auch in Kalender, Wapp und Widget.

Integrierte Wapps nutzen die zentrale Farblogik in [src/lib/colors.ts](src/lib/colors.ts). `painter(scheme)` unterstützt Palettenplätze, `.shade(...)` die Anpassung freier Farbtöne ohne Zuordnung zu einem Palettenplatz. Keine lokalen Ersatzpaletten. Eine für die Darstellung berechnete Farbe wird nie als neue Nutzerwahl gespeichert.

- **Klein und präzise.** Avatar, Fachsymbol oder Markierung dürfen kräftig sein. Dasselbe Merkmal pro Eintrag möglichst nur einmal farbig kennzeichnen.
- **Je größer die Fläche, desto sanfter die Tönung.** Als Ausgangspunkt für große Flächen etwa 8–15 % Farbe im hellen und 12–20 % im dunklen Modus in die Oberfläche mischen. Das sind Entwurfswerte. Der tatsächlich lesbare Kontrast entscheidet.
- **Konflikte über Form und Platz lösen.** Im Familienkalender führt die Person, die Kategorie kann ein Symbol sein. Im Stundenplan eines Kindes führt das Fach, das Profil bleibt oben sichtbar. Bei mehreren Kindern geben Avatare die Zuordnung an. Pinnwand- und WG-Notizzettel tragen die Personenfarbe bzw. Mehrpersonen-Mischung, ohne Zuordnung `--accent`.

### A · Objektfarben originalgetreu erhalten

Bei einer schwarzen Tonne mit gelbem Deckel bleiben Körper und Deckel getrennt. Bei einer zweifarbigen Kapsel bleiben beide Hälften erhalten. Die Grundfarben durchlaufen keine Stilpalette. Für Sichtbarkeit sorgen eine neutrale Unterlage, Kontur, Kante oder dezente Schattierung. Ein weißes Objekt muss auf heller Fläche ebenso lesbar sein wie ein schwarzes im Dunkelmodus. Die Objektfarbe bleibt auf das Objekt begrenzt.

**Entscheidungshilfe.** Würde ein anderer Farbton das Wiedererkennen des realen Gegenstands erschweren? Dann gilt A. Dient die Farbe der Zuordnung, gilt B. So bleibt etwa der Tonnendeckel gelb, während die Kategorie „Verpackungen“ in einer Auswertung harmonisiert werden darf.

**Wenn mehrere Rollen zusammentreffen.** Bei einer roten Kapsel für eine Person mit violettem Avatar bleibt die Kapsel rot. Der Avatar zeigt die Person. Die Handlung trägt den Stilakzent. Eine ausstehende Bestätigung wird mit Text und Symbol am Fach kenntlich. Rot am Objekt allein bedeutet keine Warnung. Auch bei identischen Farbtönen müssen Rolle und Zustand verständlich bleiben.

### Symbol- & Objekt-Kacheln nach Symbol-Art (`DS-20`)

Große Symbole in Karten, Listen, Dialogen und Leer-Zuständen folgen einer **einheitlichen Geometrie** und unterscheiden strikt nach Symbol-Art (zentrale Tokens und Klassen `.hw-tile` in [src/styles.css](src/styles.css)):

- **Einheitliche Form & Größenstufen (immer abgerundetes Quadrat; Kreise bleiben Personen-Avataren vorbehalten):**
  - **Kompakt (`.hw-tile--sm`):** `40 × 40 px`, `border-radius: 12px` (dichte Listen, Verläufe, Editor-Köpfe)
  - **Standard (`.hw-tile`):** `48 × 48 px`, `border-radius: 14px` (Inhalts-Karten, Kategorien, Einträge)
  - **Hero / Leer-Zustand (`.hw-tile--lg`):** `64 × 64 px`, `border-radius: 18px` (Karussell-Karten, Hero-Köpfe, leere Ansichten)
- **Monochrome Linien-/Vektorsymbole (`.hw-tile--mono`):** Sanfte Akzent-Kachel (`--tile-mono-bg`: `color-mix(in srgb, var(--accent) 11%, var(--surface-2))`, `--tile-mono-border`: `color-mix(in srgb, var(--accent) 24%, var(--line))`) mit Symbolfarbe `var(--accent-ink, var(--accent))` — z. B. Leerzustände und System-/Einstellungs-Symbole.
- **Mehrfarbige Bildsymbole, Emojis & reale Objekte (`.hw-tile--obj`):** Neutrale Kachel (`--tile-obj-bg`: `var(--surface-2)`, `--tile-obj-border`: `var(--line)`), **ohne** `--accent`-Hinterlegung — z. B. Vorsorge, Reminder, Putzplan, Haustiere, Training, Essen, Ausgaben-Emojis, Geburtstage, Gesundheit, Abfahrten, Medikamente, Emoji-Leerzustände. So entstehen in keinem der 8 Stile Farbkonflikte zwischen buntem Symbol und Stilakzent.
- **Ausnahmen:** Planungsraster mit eigenen Kategoriefarben (Rolle 4: Einkauf, Schule, Medikamenten-Zeitfenster) sowie runde Personen-Avatare (`border-radius: 50%`).

### Ein Symbolsatz für alle Dinge (`DS-23`)

- **Bedienen = Strich.** Navigation, Knöpfe und Einstellungen nutzen die einfarbigen Linien-Symbole.
- **Dinge = ein Satz.** Auto, Ausweis, Nudeln oder Besen kommen überall aus demselben Satz, auch im Einkauf. Gewählt wird er einmal unter „Design“. Ein Emoji im Text genügt: Die Ausgabe zeichnet es automatisch im gewählten Satz (`src/jsx/symbolText.ts`). Neue Motive danach mit `npm run symbols` holen.
- **Zwei Symbole kombinieren** (`<SymPair>`), wenn eines allein nicht reicht: groß die Sache, klein rechts unten das Thema. Eine Versicherung ist ein Dokument mit dem, was sie absichert, eine Prüfung das Fahrzeug mit Haken. Nie mehr als zwei.
- **Gezeichnet bleibt**, was einen Zustand zeigt oder sich bewegt: Mülltonnen, gestaltete Tabletten, Vorsorge-Haus, Tierplatz, Fahrzeuge, Ringe und Spiele.
- **Ausgenommen:** Wetter hat eigene, teils animierte Symbole. Gesichter von Personen behalten das Aussehen des Geräts.

### Stile und Kontrast

- Alle acht Stile (`wally`, `classic`, `clear`, `flow`, `aurora`, `minimal`, `robot`, `minimum`) unterstützen Hell und Dunkel. Rollen und Bedienorte bleiben stabil. Bestehende bereichsspezifische `--hue`-Akzente sind Altbestand und keine Vorlage für neue Bedienfarben.
- Grundflächen, Text und Aktionen beziehen ihre Werte aus den zentralen Design-Tokens. Solide aktive Standard-Chips nutzen `--accent` mit `--accent-text`. Für ausgewählte Personen in der integrierten Leiste gilt die Personenfüllung mit kontrastgeprüfter Schrift. Getönte aktive Chips ohne Avatar erhalten `.tinted` und `--text`. Dialoge und Menüs liegen auf deckendem `--sheet`, besonders bei Glas-Stilen.
- **Punktmatrix in `minimum`:** Große Zahlen nutzen `--display` (Buchstaben Doto, Ziffern Bitcount Single). Zahlen unter etwa 24 px stehen in `--mono`, weil die Punkte dort verschwimmen.
- Information immer zusätzlich durch Form, Position, Symbol oder Text vermitteln. Im gerenderten Zustand mindestens 4,5:1 für normalen Text und 3:1 für große Schrift sowie wesentliche Bedienelemente und Zustandsmarkierungen anstreben. Kontrast auf dem tatsächlichen Hintergrund prüfen, einschließlich Auswahl, Fokus und Tönungen.

## 7. Bedienung, Zustände und Übergänge

- **Touch und Zugänglichkeit.** Interaktive Ziele mindestens 44 × 44 CSS-Pixel groß anlegen. Aus Armeslänge lesbar gestalten. Für Wischen, Ziehen, Drehen und Skalieren eine einfache Alternative anbieten, etwa Pfeile, Zeitangabe oder Größenwahl. Tastaturfokus sichtbar halten, Bedienelemente zugänglich benennen. Keine wesentliche Funktion nur über Hover oder langes Drücken.
- **Bewegung.** Direkte Manipulation reagiert sofort. Kurze weiche Übergänge von typischerweise 160–320 ms erklären Öffnen, Schließen und Umordnen. Große Objekte dürfen bewusster einrasten. Bei reduzierter Bewegung bleibt die Funktion vollständig erhalten. Auf günstigen Wand-Tablets ohne dauernde Effekte und unnötige Neuberechnungen arbeiten.
- **Rückmeldung.** Änderungen direkt am betroffenen Element zeigen. Kurze Bestätigungen und Rückgängig-Aktionen erscheinen oben mittig als schwebendes Overlay ohne Layoutsprung. Ton, Haptik und Sprache berücksichtigen Einstellungen, Ruhezeiten und Diskretion. Folgenreiche Aktionen brauchen eine eindeutige Bestätigung oder einen sicheren Rückweg.
- **Abhaken & Erledigen (App-weiter Standard).** Jedes Abhaken oder Erledigen einer Aufgabe, Einnahme, Erinnerung, eines Zettels, Einkaufsartikels oder Checkpunkts (in Wapps wie in Dashboard-Widgets) muss spürbar, animiert und vertont sein – niemals abrupt oder stumm verschwinden. Beim Antippen starten **sofort** (ohne Verzögerung) `haptic('match')` und `playSound('todoDone')` (beim Rückgängigmachen/Wiederöffnen `playSound('shopPop')`). Verschwindet oder umsortiert sich der Eintrag dadurch, läuft vor dem Store-Commit eine ruhige Bestätigungsanimation über den zentralen Hook `useCheckOff()` (`CHECK_OFF_MS = 440 ms`, `.hw-completing`, `hw-check-pop` / `hw-check-ring` / `hw-check-draw`, Commit via `withSoundMuted()` ohne Doppel-Ton). Bei `prefers-reduced-motion: reduce` entfällt die Verzögerung und der Zustand wechselt direkt.
- **Zustand erkennbar machen.** Bereitschaft, laufende Aktion, Pause und Fehler durch Symbol oder Text unterscheiden, nicht allein durch Farbe oder Bewegung. Animation darf eine Handlung hervorheben, aber keinen gemessenen Fortschritt, aktiven Dienst oder Erfolg vortäuschen.
- **Gleichzeitige Meldungen.** Globale Hinweise gemeinsam anordnen, dringende zuerst. Bei Enge weitere Meldungen aufklappbar bündeln. Keine Aktion verdecken. Im Standby nur zulässige Hinweise zeigen; verdeckte Meldungen nicht als gelesen behandeln oder beim Aufwecken erneut vertonen.
- **Leer, wenige, viele.** Bei fehlenden Daten ein zentriertes Symbol, kurzer Titel und nächster Schritt. Keine doppelte Hinzufügen-Aktion. Bei wenigen Einträgen Ruhe bewahren, bei vielen gruppieren und den Arbeitsbereich begrenzen. Eine leere Auswahl von einem leeren Datenbestand unterscheiden.
- **Laden, offline, Fehler.** Platz stabil halten, vorhandene Daten mit Zeitstand sichtbar lassen, wenn zulässig. Fehlende Berechtigungen und Fehler mit konkretem Ausweg erklären. Entwürfe erhalten und Eingabefehler am Feld zeigen.
- **Vollbild.** Spiele, Standby oder Karten dürfen den Rahmen bewusst ausblenden. Der Rückweg bleibt leicht auffindbar und stellt den vorherigen Kontext wieder her.
- **Dashboard und Widgets.** Das Dashboard behält seine eigenständige Komposition. Ein Widget beantwortet die wichtigste Frage in seiner Größe und öffnet den passenden Kontext. Ruhiger, einheitlicher Kopf ohne Symbol links oben, Innenabstand, Personenbezug und realistische Vorschau gelten in allen angebotenen Größen. In der Widget-Auswahl tragen alle Wapp-Bereiche ihre stilkonformen Symbole (`<GlyphIcon />`). Größere Varianten ergänzen sinnvolle Information. Im Bearbeitungsmodus bleiben Raster und Bedienung stabil.

### Ankommen

Öffnet man eine Wapp, wird kurz ihr Hauptobjekt lebendig: Die Tonne rollt herein, das Haus füllt sich, die Zettel werden angepinnt. Kein gleichförmiges Einblenden für alle. Jede Bewegung dauert höchstens 0,6 Sekunden, kommt nur beim Öffnen (nicht bei Tabs oder neuen Daten), blockiert keinen Tipp und entfällt bei reduzierter Bewegung. Die Regeln stehen gesammelt in `src/arriving.css` unter `[data-arriving='<wapp>']`. Wer in JavaScript zeichnet, nutzt `useGrowing`.

### Lebenszeichen

Kleine, seltene Überraschungen halten eine vertraute Ansicht lebendig, etwa zwei Augen unter dem Mülldeckel. Sie sind ein Augenzwinkern und nie eine Funktion.

- **Selten und kurz.** Erst nach etwa 20 Sekunden Ruhe, danach zufällig alle ein bis drei Minuten, höchstens drei Sekunden lang und stumm.
- **Ein Ort.** Nur am Hauptobjekt der geöffneten Ansicht und nie zwei gleichzeitig. Listen, Widgets und Editoren bleiben ruhig.
- **Nie im Weg.** Keine Information, keine verdeckte Bedienung, keine Layoutverschiebung. Pause bei Bedienung, offenem Dialog und verborgener Seite.
- **Abschaltbar.** Entfällt bei `prefers-reduced-motion` und über „Kleine Überraschungen“ in den Einstellungen.
- **Technik.** Ausschließlich `useLifeSign()` aus `src/lib/useLifeSign.ts`: ein Timer, keine Dauer-Animation.

### Dashboard-Seiten und Größen der Widgets

Eine Seite bündelt, was die Familie gemeinsam im Blick haben möchte. Die erste Seite öffnet sich beim Start. Ab der zweiten benannten Seite erscheinen Reiter. Beim Bearbeiten bleiben die Reiter erreichbar und die Wischgeste pausiert.

- **Tablet.** Eine feste Matrix füllt die verfügbare Fläche ohne vertikales Scrollen. Typisch sind 6 × 3 Felder quer und 4 × 5 hochkant. Entscheidend ist der Platz innerhalb des App-Rahmens. Bei wenig Höhe reduziert sich die Zeilenzahl. Auf besonders großen Flächen können weitere Zeilen hinzukommen.
- **Vollständige Widgets.** Eine Kachel steht immer vollständig auf einem Bildschirm. Reicht der Platz einer benannten Seite nicht, folgen weitere Bildschirme derselben Seite. Wischen, die beiden Pfeile unter dem Raster und eine Positionsangabe erschließen sie. Die Pfeile funktionieren auch beim Bearbeiten. Der zusätzliche Bildschirm entfällt, sobald alle Widgets wieder zusammenpassen.
- **Verschieben.** Jedes Widget lässt sich an jede Stelle ziehen, auch über andere Größen hinweg. Die übrigen machen Platz und stehen wieder wie vorher, wenn man nur über sie hinwegzieht. Auf dem Tablet bleibt alles auf demselben Bildschirm. Reicht der Platz dort nicht, ändert sich nichts.
- **Drehen.** Die Seite, ihre Widgets und deren Größen bleiben gleich. Die Positionen gelten jeweils für eine Rastergröße. Beim ersten Wechsel belegen die Widgets freie Plätze in der gespeicherten Reihenfolge. Alte manuelle Positionen werden übernommen, soweit sie passen. Zurückdrehen stellt die vorherige Anordnung wieder her. Drehen allein verändert keine gespeicherten Daten.
- **Smartphone und sehr niedrige Fenster.** Unter 560 px nutzbarer Breite oder 360 px nutzbarer Höhe bleibt das Raster vertikal scrollbar. Ein dezenter Pfeil weist auf weitere Inhalte darunter hin.

Die Wapp ist am Inhalt erkennbar. Ein Timer zeigt seine Restzeit auf der Stundenscheibe, die WG ihre angeheftete Nachricht in der gewählten Zettelfarbe und Medikamente die Tageskassette. Personen, Objektfarben und Status haben dieselbe Bedeutung wie in der Wapp. Die nächste Handlung hat Vorrang vor Zusatzinformationen. Verlauf und Verwaltung bleiben in der Wapp. Fehlt mehreren Widgets derselben Seite dieselbe Einrichtung, genügt eine Aufforderung.

- **Gleiche Linien.** Kacheln in 1 × 1 mit einer Zahl nutzen dieselben vier Zeilen: kleine Zeile, Zahl, Bedeutung, Zusatz (`<Figure>`, bei den Wetterkacheln dieselben CSS-Zeilen). So stehen die Zahlen benachbarter Kacheln auf einer Höhe und sind gleich groß.
- **Freier Platz zeigt mehr vom Inhalt.** Termine füllen sich mit den nächsten Tagen, aber nur ganze Tage und nie auf Kosten von heute und morgen. Haben alle Kinder frei, steht das einmal da, darunter der nächste Schultag.
- **Nichts doppelt.** Die Uhr lässt Temperatur und Ferien weg, wenn das passende Widget auf demselben Bildschirm liegt. Ein Feiertag heute bleibt stehen.
- **Tageslinie der Uhr** (`clockLine.ts`). Sie reicht von 6 bis 22 Uhr und öffnet sich auf den ganzen Tag, sobald ein Termin oder die Uhrzeit außerhalb liegt. Termine tragen Personenfarben, Vergangenes ist blass, die Marke rückt einmal pro Minute vor. Aufgaben und ganztägige Einträge fehlen. Im Größenmenü lässt sie sich ausschalten.
- **Gruß.** Der Titel der Übersicht wechselt nur an wenigen festen Tagen und an Geburtstagen (`specialDay.ts`), ohne Bewegung und ohne Bilder.

| Größe | Leitfrage für die Gestaltung |
| --- | --- |
| 1 × 1 | Welche einzelne Information brauche ich jetzt? |
| 2 × 1 | Wie zeigt das vertraute Objekt der Wapp den aktuellen Stand und den nächsten Schritt? |
| 1 × 2 | Welche wenigen Einträge sind untereinander gut lesbar, auch mit Person und Uhrzeit? |
| 2 × 2 | Welche kleine Übersicht hilft bei der nächsten Entscheidung? |
| 3 × 2 | Welcher zusätzliche Vergleich rechtfertigt diese Breite? |

Nur Größen mit erkennbarem Nutzen anbieten. Bei Platzmangel zuerst Zusatzdetails reduzieren. Die nächste Aufgabe und ihre Zuordnung müssen lesbar bleiben. Ein Tipp auf ein Medikamentenfach öffnet den passenden Tagesabschnitt. Die Bestätigung erfolgt erst in der Wapp. Bei der Bearbeitung sind die Inhalte für Touch und Tastatur gesperrt. Entfernen und Größenmenü haben eigene, mindestens 44 × 44 px große Ziele.

## 8. Referenzen für die integrierten Wapps

Die folgende Übersicht zeigt, wie die Regeln je nach Aufgabe zu unterschiedlichen Ergebnissen führen. Sie beschreibt mögliche Einstiege bei passender Funktionsreihenfolge. Bewährte Stärken wie die Pinnwand, die plastischen Tonnen und die Wetterdarstellung bleiben erhalten. Die übrigen Ideen sind Entwurfsbeispiele.

| Wapp | Was zuerst ins Auge fällt | Was bei Bedarf folgt |
| --- | --- | --- |
| Mein Tag | Ein Kartenstapel unter der Linie des Tages: nach rechts ist geschafft und fliegt auf die Linie, nach links kommt später wieder. Die oberste Karte macht die Geste vor, bis die Person einmal gewischt hat, danach nie mehr. Unter „Alle“ hat jede Person ihren eigenen kleinen Stapel. Gezählt wird nur, was noch offen ist; nichts wird rot | Daneben die ganze Liste mit derselben Geste, eigene Aufgaben, andere Tage, Morgen- und Abendkarte sowie persönliche Quellenwahl |
| Kalender | Der Monat als Band aus Wochen, die laufende ist aufgeklappt: eine Zeile pro Person, wo nichts steht, ist frei | Ein Tag klappt in der Woche auf und zeigt auch Aufgaben und Routinen; „Tage“, Jahr und Agenda als eigene Ansichten |
| Pinnwand | Frei platzierbare, verschiebbare und skalierbare Zettel mit klarer Zuständigkeit. In Ruhe still; Licht im Raster nur, während etwas bewegt wird. Langsam abgelegt bleibt ein Zettel genau liegen, mit Schwung losgelassen gleitet er und bleibt im sichtbaren Bereich. Ein neuer Zettel stellt sich einmal vor: Sein Rand wächst gleichmäßig und leuchtet dreimal auf | Checkliste am Zettel, Routinen, Merkzettel und Bearbeitung |
| Geburtstage | Eine Kerze pro Lebensjahr in der Personenfarbe: darüberstreichen zeigt die Jahre, am Geburtstag pustet dieselbe Geste sie aus | Jahresliste, die an einer Marke einrastet und den Tag im Kalender aufleuchten lässt; Geschenke und Details |
| Ausgaben | Nulllinie der Gruppe: Wer Geld bekommt, steht darüber, wer noch gibt, darunter. Beim Taschengeld pro Kind „bekommen oder nicht“ und das Guthaben als Münzen | Buchungen als Streifen, der den Stand zurückrollt; Verlauf, Bonus, Splid und eigene Aufteilungen |
| Gesundheit | Figuren der Familie und „Das steht an“, danach der eigene Bereich: Blutgruppe, Figur und Vorsorge auf einem Bildschirm | Impfpass, Verlauf, Arzttermine und Notfallkarten |
| Spiele | Bühne mit einem Spiel, darunter die Rolle mit allen. Die Schiene „Wer liegt vorn?“ zeigt die Familie und in der Runde das eigene Gesicht, das andere überholt. In Ruhe still | Spiel im Vollbild, „Anpassen“ mit Stufe, Regeln und Design, Rekorde für diesen Monat und für immer |
| [Einkauf](#ausnahme-einkauf) | Bestehende Liste und Vorrat beibehalten, bei Enge zwischen beiden wechseln | Vorratspflege, Vollbildübersicht und Übernahme aus anderen Wapps |
| Medikamente | „Heute“ mit gemeinsamer Tageskassette und der Packung je Mittel. Das Herausdrücken ist die Bestätigung | „Plan & Vorrat“ als zweite Funktion, Verlauf über eine Taste im Dialog |
| Müll | Nächste Tonne mit Termin, durch Wischen wechseln. Ein Tipp öffnet den Deckel, ab und zu regt sich etwas darin | Synchronisierte Terminübersicht und „Meine Tonnen“ |
| Zyklus | Diskreter Einstieg, danach die eigenen Zyklen als Ringe mit einem Zeiger, der durch alle geht | Zeilen und Kalender, die miteinander blättern |
| Essen | Rollende Tage ab heute, daneben das Gericht groß mit Zutaten-Kacheln wie im Vorrat | Freie Tage als ruhige Zeile und Einladung mit Ideen, nie als leeres Feld; Einkauf für heute und morgen; Rezeptgalerie |
| Vorsorge | Haus als Querschnitt: Wie viele Tage reicht es, was wird zuerst knapp? | Checkliste, Bereiche, Lagerorte, Im Ernstfall („Was ist los?“, dann ein Schritt nach dem anderen) und Probealarm |
| Putzplan | Was lange nicht gemacht wurde, setzt Staub an. Darüberwischen erledigt es, daneben steht, wer was geschafft hat | „Unser Werk“ mit einer Kachel pro Erledigung und den Rekorden des Haushalts; Checkliste, Wochentag und Rotation nur im Dialog |
| Reminder | Was gerade etwas braucht, ist wach und sagt, was bis wann zu tun ist. Alles andere schläft unter einer Decke und schaut weiter heraus, je näher es kommt | Vorspulen durch zwei Jahre; Steckbrief mit Anbieter, Nummer und Ablageort; „Was wir haben“ nach Objekten |
| Haustiere | Jedes Tier an seinem Platz mit Napf, Käfig, Becken oder Terrarium. Füllt man den Napf, wird der Sack leerer; wie voll alles ist, sagt, was heute schon war | Gassirunden des Tages, nächste Pflege und Vorrat darunter; Tierakte mit Gesundheit und Papieren als zweite Funktion |
| WG | Der Pegel der Wohnung: eine Linie durch die nächsten Tage, hoch heißt „es wird lauter“, runter „bitte leise“. Darunter Antworten, wer da ist und was für alle ansteht | Genaue Zeiten, feinerer Status, Vorräte und Abmachungen im Dialog |
| Standby | Bühne, die genau zeigt, was später an der Wand hängt. Die Uhr wird direkt darauf gewechselt und verschoben, darunter liegen die Fotos als Filmstreifen | „Starten“ lässt die Bühne zum Vollbild wachsen, Rückkehr per Berührung; Feinheiten unter „Gestalten“ |
| Schule | Schultag als Band, an dessen Fächern Hausaufgaben, Arbeiten und Packsachen hängen, daneben das Hausaufgabenheft. „Alle“ legt die Kinder auf eine gemeinsame Uhrzeit-Achse | Stundenplan der Woche, Fächer mit optionalen Noten, Schulmittel |
| Training | Ein Ball springt von Mal zu Mal durch die Wochen und liegt heute bereit. Runterdrücken und loslassen heißt „gemacht“, dann springt er zum nächsten Tag | Vorhaben als Karten darunter, Eintragen, Verlauf und Pause |
| Studium | Das ganze Semester als Streifen, eine Spur pro Kurs. Die Woche unter dem Finger klappt auf, zu jeder Klausur und Abgabe führt ein Keil, der bis zum Termin dicker wird | Karten mit allem, was dran ist und noch kommt; Stundenplan der Woche; Fokus-Timer optional |
| Timer | Zeitscheibe zum Aufziehen; läuft sie, gehört ihr die Seite | Schnellwahlen, eigene Zeiten und „Zuletzt“ daneben |
| Abfahrten | Busse und Bahnen rollen auf die Haustür zu, der Abstand ist die Zeit, die noch bleibt. Fürs Auto Fahrzeit, Ankunft und Karte mit der Strecke als Verkehrsstreifen | Alle Abfahrten im Dialog, große Karte |
| Wetter | Fenster auf den Himmel der gewählten Stunde, durch den Tag gezogen über den Stundenverlauf | Radar, Wind, Luft und UV |
| Android | Schnellstart über vertraute App-Symbole auf Android | Launcher- und Kiosk-Einstellungen, in der PWA ausgeblendet |

**Timer.** Es gibt genau einen Timer. Die Zeit ist eine Fläche: Eine volle Scheibe ist eine Stunde, weitere Stunden zeigt der äußere Ring. Aufziehen stellt die Zeit nur ein, erst „Starten“ oder ein Tipp in die Mitte startet sie. Beim Start wächst die Scheibe, die Schnellwahl gleitet an den unteren Rand. Ein Tipp in die Mitte hält an. Läuft ein Timer, lässt sich nur der Griff fassen, und eine neue Zeit ersetzt ihn erst nach Rückfrage. Die letzten zehn Sekunden zählen groß herunter, danach rappelt die Scheibe, bis jemand sie antippt. Widget und Wapp nutzen dieselbe Skala.

**Abfahrten.** Die Achse ist die Uhrzeit, links liegt die Haltestelle (`Track.tsx`, `way.ts`). Die Haustür steht dort, wo der Fußweg beginnt. Der Balken zwischen Tür und Fahrzeug ist dieselbe Zeit wie die große Zahl. Alles rückt einmal pro Minute vor, ohne Dauerbewegung. Bei drei Minuten oder weniger steht die Tür offen. Ein Tipp auf ein späteres Fahrzeug streckt den Balken, nach einer Minute gilt wieder die nächste Fahrt. Verspätung ab drei Minuten zeigt den alten Platz als gestrichelten Umriss, ein Ausfall ist ein leerer, durchgestrichener Umriss und steht zusätzlich als Satz da. Was zu Fuß nicht mehr reicht, ist blass. Ohne aktuelle Daten rollt nichts: Die Achse bleibt leer, daneben steht der letzte Stand. Unter der Achse stehen die nächsten erreichbaren Fahrten als Uhrzeit, ein Tipp wählt sie aus. Ab 760 px liegen die Haltestellen oben, die Routen teilen sich den Rest: eine volle Breite, zwei nebeneinander, drei in Spalten, vier zwei mal zwei. Keine Karte fällt weg, unter 150 px Höhe wird gescrollt. Strecken von Nord nach Süd zeigen ihre Karte hochkant neben den Zeiten (`isTallWay`), alle anderen darunter. Beim Filtern gleiten die Karten an ihren neuen Platz (`useGlide`). Bei Strecken führt der Streifen und die Karte antwortet ([Zusammenspiel](#zusammenspiel)): Beim Ziehen wandert der Punkt auf der Karte mit. Verkehrsfarben gibt es nur mit Live-Verkehr, sonst bleibt der Streifen grau. Bei Bus und Bahn zeigt er Fußweg, Linien und Umstiege nach Zeit.

**Medikamente.** „Heute“ zeigt eine gemeinsame Tageskassette. Auf dem Tablet liegen die Fächer nebeneinander, mobil in einem zweispaltigen Raster. Die Tageszeit bleibt vollständig lesbar und hat einen eigenen Platz über dem Inhalt und dem Status. Das offene Fach gruppiert die Einnahmen nach Person. Name, Dosis und Uhrzeit bleiben unabhängig von der Illustration lesbar. Jedes Mittel liegt als Packung daneben: Tabletten im Blister, Flüssiges in der Flasche mit Pegel und vollen Flaschen daneben, alles andere als Bild. Säfte zählen in ml, Tropfen in Tropfen, Sprays in Hüben. Das Formular fragt zuerst die Form und zeigt Vorrat, Aussehen und Weiteres als zugeklappte Zeilen, die ihren Inhalt schon verraten. **Auf die Packung drücken bestätigt** ([Zusammenspiel](#zusammenspiel)): Die Dosis springt in ihr Fach, und das Loch entsteht dort, wo der Finger war. Ein sichtbarer Text unter der Packung sagt, was der Druck bewirkt. Danach kommt nichts mehr heraus, es steht die Uhrzeit dort, „Rückgängig“ hat einen eigenen Platz. Der Vorrat erscheint als Datum („Reicht bis Montag, 4. Januar“), bei knappem Vorrat mit Einkaufsliste und Nachfüllen direkt am Mittel. Bei Bedarf zählt die Zeit seit der letzten Gabe, ohne Ampelfarben und ohne Rat zur nächsten. Erst die letzte offene Einnahme schließt den Deckel. Die Details bleiben stehen, damit ein zweiter Tipp keine andere Person trifft. Lebenszeichen und Scherze gibt es hier nicht. Wischen und Pfeile wechseln das Datum, „Heute“ führt zurück. Zukünftige Tage dienen ausschließlich der Vorschau. Bedarf und knapper Vorrat erscheinen nur bei Relevanz. „Plan & Vorrat“ bündelt die laufende Pflege. Die Verlaufsanzeige ist separat abschaltbar.

**Putzplan.** Der Staub (`dust.ts`) zeigt den Abstand zum letzten Mal: kein Rot, kein „überfällig“. Wischen und der Haken bewirken dasselbe. Danach fragt die Zeile, wer es war, außer das Gerät oder die Zuständigkeit beantwortet es schon. Ohne Antwort kommt der Staub zurück, gespeichert ist dann nichts. Personen stehen nie im Vergleich nebeneinander, Rekorde gehören dem ganzen Haushalt.

**WG.** Der Satz über dem Pegel sagt, was gerade gilt, die Linie (`flatshareLevel.ts`), was kommt. Hoch- oder Runterziehen legt eine Ansage an, seitlich ziehen verlängert sie, gespeichert wird erst mit dem Grund. „+ Ansage“ führt ohne Geste zum selben Ziel, waagerecht wischen blättert durch sieben Tage. Darunter stehen alle Ansagen gleichwertig untereinander, jede mit Person, laut oder leise und ganzer Zeitspanne. Kopf an der Linie und Zeile gehören zusammen ([Zusammenspiel](#zusammenspiel)): Ein Tipp auf eine Zeile klappt ihre Antworten auf und rollt die Linie dorthin. Ein Tipp auf die Linie lässt sie nur schwingen. Ruhezeiten aus den Abmachungen sind eine flache Senke. Treffen sich leise und laut, steht das als Satz da, ohne Rot und ohne Verbot. Antworten sind feste Kurzantworten. Gehört das Gerät niemandem, fragt es nach der Person, bevor es speichert. Ein Tipp auf einen Kopf schickt ihn durch die Tür, wer nichts gemeldet hat, steht extra.

**Wer ist da?** Das Widget ist eine einzige flache Hausform: in der Stilfarbe, solange jemand zuhause ist, sonst neutral. Die Farbe wird mit Weiß gemischt, nie mit dunklem Grund, sonst wird sie braun. Keine gemalten Details. Ein Tipp auf einen Kopf schickt ihn hinaus oder herein, der Rest der Kachel öffnet, wer wo ist. Daten und Meldungen laufen nur über die Datenquelle `presence` (Anbieter: Mein Tag), auch für die WG-Tafel.

**Kalender.** Die Übersicht (`OverviewView.tsx`) ist ein durchgehendes Band aus Wochen. Eine Woche und in ihr ein Tag klappen auf, der Rest des Monats bleibt als schmale Zeilen stehen. Personen sind Zeilen, bei nur einer gewählten Person wird daraus eine Liste. Was sich in der Woche an drei oder mehr Tagen wiederholt, ist blasser (`calendarWeek.ts`). Aufgaben, Routinen und Essen stehen nie in den Zeilen, sondern als „+3“ am Tag und ausgeschrieben im offenen Tag. Punkte in schmalen Wochen zeigen nur, was aus der Reihe fällt. Auf schmalen Geräten steht der Monat klein oben und darunter eine Liste aller Tage, die ohne Ende vor und zurück weiterläuft (`useDayList.ts`). Beide folgen einander ([Zusammenspiel](#zusammenspiel)). Aufklappen bewegt nur Transformationen, nie Höhen (`useWeekTape.ts`). Termine lassen sich nicht ziehen.

**Im Ernstfall.** Niemand weiß vorher, was passiert, deshalb ist nichts vorgewählt. Erst die Frage mit sechs Bildern, darunter die Notrufnummern. Danach füllt ein einziger Schritt den Blick: großes Bild (`StepPicture.tsx`), ein Satz bis 50 Zeichen, „Erledigt“. Begründungen stehen hinter „Mehr dazu“, Warnungen vor Lebensgefahr bleiben als kurzer Satz immer sichtbar. Wichtige Stellen sind Zeichen im Haus (`SpotsHouse.tsx`). Ein Zeichen steht nur dann in einem Raum, wenn der eingetragene Text ihn nennt (`prepRooms.ts`), sonst bleibt es unter dem Haus. Braucht ein Schritt eine Stelle, leuchtet sie auf.

**Haustiere.** Eine Aufgabe gilt für ein oder mehrere Tiere („Für wen?“, `petIds`/`mateIds`), ein Häkchen zählt für alle. Vorhandene Tiere ziehen über das Profil zusammen (`mergePets`). Der Platz (`PetScene.tsx`) zeichnet nur, was eingetragen ist (`petPlace.ts`): voller Napf heißt gefüttert, Hülsen am Boden heißen, wie lange die letzte Reinigung her ist. Sack ziehen und Sack antippen bewirken dasselbe. Ist nicht klar, wer es war, fragt der Platz direkt darunter; erst mit der Antwort ist es eingetragen. Ein voller Napf nimmt nichts mehr an, das Tier bettelt und nennt Uhrzeit und Person. Verpasste Mahlzeiten werden nicht rot und nicht nachgeholt. Gassi ist ein Protokoll mit beliebig vielen Runden am Tag, keine Aufgabe. Der Vorrat ist eine Schätzung und jederzeit zu korrigieren. Tiere im selben Käfig, Becken oder Stall sind ein Profil mit „Wer wohnt hier?“: Name, Farbe, Geburtstag, Ring, Gewicht und Gesundheit gehören dem einzelnen Tier, Futter, Wasser, Reinigung und Vorrat allen. Gezeichnet wird jedes in seiner Farbe, höchstens fünf. Bei Medizin und Tierarzt keine Scherze und keine Abkürzung. Fellfarben sind Objektfarben (Rolle A), Napf und Sack tragen den Stilakzent. Bilder von Papieren bleiben auf dem Gerät und das steht dabei.

**Reminder.** Wach oder schlafend entscheidet allein `isReminderAwake` (`reminders.ts`): ab Beginn des Vorlaufs, ab dem Tag eines vereinbarten Termins oder ab dem Tag nach „Weiterschlafen“. Was heute fällig oder verstrichen ist, bleibt immer wach. Der Regler führt, die Decke antwortet ([Zusammenspiel](#zusammenspiel)): Beim Vorspulen steigen die Kacheln hoch und wachen auf, Striche auf der Leiste zeigen, wann. Die Decke lässt sich anheben (`useBlanket.ts`): hochziehen, daran entlangstreichen oder tippen. Darunter steht, wie lange noch, was dann zu tun ist und wo die Papiere liegen. Gucken ändert nie etwas; ganz hochgezogen oder beim zweiten Tipp öffnet sich der Steckbrief. Scrollen hat Vorrang, solange darunter noch Inhalt kommt; an den Köpfen gegriffen hebt sich die Decke immer. Vorgespult gibt es nichts zu drücken, nach 25 Sekunden gilt wieder heute. „Erledigt“ zeigt immer zuerst die nächste Frist, denn ein falsches Datum fiele erst nach Jahren auf. Bei Verträgen führt die Laufzeit, die Frist wird daraus berechnet. Vertragsnummern sind auf gemeinsamen Geräten verdeckt.

**Training.** Die Bahn (`trainingBounce.ts`, `BounceTrack.tsx`) zeigt nur, was gemacht wurde. Bis acht Tage Abstand ist es ein Sprung, danach rollt der Ball aus und die Linie wird gepunktet: kein Rot, kein „überfällig“, keine leeren Tage. Drücken und die Taste „Gemacht“ bewirken dasselbe, wie fest man drückt, ändert nur die Höhe. „2× pro Woche“ verteilt sich über die Woche und wartet, bis es passt (`nextDueDate`). Erfolg steht in Worten („9× in vier Wochen“), nie als Prozent, Minuten oder Vergleich zwischen Personen. Bei „Alle“ hat jede Person eine eigene Bahn in ihrer Farbe. Augen bekommt der Ball nur, wenn er sich selten umschaut, und beim 1., 10., 25., 50. und dann jedem 50. Mal. Eine Erinnerung zur gewählten Uhrzeit erscheint nur, wenn etwas offen ist, „Heute nicht“ genügt als Antwort.

**Notfallvorsorge.** Die Startseite beantwortet eine Frage: Wie viele Tage kommt der Haushalt allein zurecht (`prepOutlook` in `prepAreas.ts`)? Es zählt das Kleinere aus Wasser (2 Liter pro Person und Tag) und Essen (Anteil an den empfohlenen Mengen aus `prepFood.ts`, immer „etwa“), abgerundet und ohne Abgelaufenes. Der Regler führt durch die Tage, Haus und Balken antworten ([Zusammenspiel](#zusammenspiel)), nach 25 Sekunden gilt wieder heute. Jeder Bereich ist ein Raum, Fehlendes bleibt als gestrichelter Umriss. Keine Prozente, kein Rot für Lücken. Die „Checkliste“ zeigt alle Empfehlungen des Bundes auf einer Seite, mit Quelle und Stand, in sechs Karten nach denselben Bereichen wie das Haus. Die Karten stehen in Reihen mit gemeinsamer Oberkante. In der Übersicht steht je Punkt nur ein Zeichen und der Name: Was da ist, tritt zurück, was fehlt, bleibt kräftig. Darüber steht genau ein nächster Schritt. Soll und Ist, Lagerort und Bestand öffnet ein Tipp auf die Karte im Dialog des Bereichs, auf dem Handy klappen sie an Ort und Stelle auf. Was nicht vom Bund stammt, ist beschriftet und zählt nicht mit. „Im Ernstfall“ zeigt Ereignisse und Notrufnummern ohne Scrollen, nennt je Schritt den eigenen Ort und braucht kein Netz. Dort gibt es keine Überraschungen. Der Probealarm fragt nur, was eingetragen ist, und kennt keine Punkte.

**Studium.** Der Streifen führt, die Karten antworten ([Zusammenspiel](#zusammenspiel)): Ziehen klappt eine andere Woche auf, darunter steht, was in ihr dran ist (`studyHorizon.ts`, `SemesterStrip.tsx`). Alle Wochen bleiben sichtbar, vergangene sind schmaler. Runde Marken sind Klausuren, eckige alles zum Abgeben, erledigt ist der Umriss mit Haken. Der Keil beginnt, wenn man anfangen will: sonst ein üblicher Vorlauf je Art, verschiebbar am Griff der gewählten Karte oder mit den Pfeilen. Nur dort ändert Ziehen Daten, „Rückgängig“ steht im Hinweis. Ab drei Terminen in höchstens zwei Wochen sagt ein Satz, wann es eng wird, gezählt pro Person. Überfälliges steht immer auf der heutigen Seite, nach 25 Sekunden gilt wieder diese Woche. Studieren mehrere, hat jede Person eine Spur. Auf dem Handy bleibt der Streifen schmal, die offene Woche steht als Liste darunter. Kein Punktestand, keine Serie, keine Lernziele. Nach der letzten Klausur einer Person fliegt einmal ein Doktorhut.

**Standby.** Bühne und Vollbild zeichnen dieselbe Szene (`Scene.tsx`), die Bühne nur verkleinert. Tippen oder Wischen wechselt die Uhr, Ziehen legt sie in die Ecke oder groß in die Mitte. Ohne Fotos folgt der Hintergrund der Tageszeit (`standbySky.ts`), nachts fast schwarz, immer mit gut lesbarer weißer Schrift. Ein Tipp auf ein Foto zeigt es, das Häkchen entscheidet über die Diashow. Wetter und Termine kommen nur über Provider.

**Spiele.** Jedes Spiel hat einen eigenen Moment, der aus dem Zug selbst entsteht: Steine treffen sich, der Stein folgt dem Finger, die Welle deckt das Feld auf, der letzte Stein zerspringt in Zeitlupe. Auf der Strecke stehen die Rekorde der Familie als Fahnen in der Personenfarbe (`flags.ts`). In Duellen tragen Schläger, Flugspur und Namensschild die Farbe der Person, auf dunklem Feld aufgehellt (`litColor`). Im Suchbild ergeben winzige bis riesige Dinge nebeneinander ein großes Motiv; seine Form entsteht nur aus ihnen, ohne Fläche oder Umriss dahinter. Jedes Ding hat eine Hauptfarbe und Details aus derselben Palette (`thingsArt.ts`) und einen feinen Rand. Nur was sich wegschieben lässt, liegt obenauf und trägt einen weißen Aufkleberrand. Spielfiguren bleiben innerhalb des sichtbaren Feldrands. Bewegung gibt es nur, während jemand spielt.

**Ausgaben.** Die Buchungen führen, die Köpfe an der Linie folgen ([Zusammenspiel](#zusammenspiel)). Die Beträge stammen immer aus einer echten Buchung, nie aus einer Zwischenstellung. Wer noch gibt, lässt sich bis zur Linie hochziehen oder antippen. Gebucht wird erst nach „Ja, eintragen“, „Rückgängig“ steht im Hinweis. Auf der falschen Seite steht niemand: kein Rot, kein Wort wie Schulden. Splid-Gruppen sind nur lesbar. Beim Taschengeld beantwortet der erste Satz der Karte, ob das Kind sein Geld schon bekommen hat. Münzen und Scheine ergeben genau das Guthaben, Antippen wählt sie zum Ausgeben. Das Widget zeigt dieselbe Linie klein, ohne Rückschluss auf die Höhe der Beträge.

**Zyklus.** Jeder Zyklus ist ein Ring, der aktuelle liegt außen ([Zusammenspiel](#zusammenspiel)). Der Zeiger führt, daneben steht, was in früheren Zyklen um diesen Tag eingetragen war. Es wird nur gezählt: keine Deutung, kein Rat, keine Scherze. Der Tropfen in der Mitte füllt sich beim Hochziehen, Loslassen speichert, „Rückgängig“ steht im Hinweis, ein Tipp öffnet das volle Formular. Er ändert nur die Blutung. Der nächste Beginn ist immer ein Zeitraum aus den eigenen Zyklen, bei weniger als drei mit Spielraum. Phasennamen gibt es nicht. Eisprung und fruchtbare Tage erscheinen nur, wenn sie eingeschaltet sind. Eine Beschwerde ist hervorgehoben, die übrigen bleiben ruhige Punkte. Zyklen unter 18 oder über 60 Tagen stehen in den Zeilen, zählen aber nicht mit. Eine freiwillige PIN schließt das eigene Profil (`PinPad`, `cyclePin.ts`): eigene Ziffern statt Textfeld, Sperre nach zwei Minuten ohne Berührung und wenn der Bildschirm ausgeht. Die PIN gibt es nur für Zyklus und Gesundheit (`src/lib/pins.ts`, `PinAccess.tsx`), sie ist kein Baustein für andere Wapps.

**Gesundheit.** Die Figur in der Personenfarbe zeigt, wohin etwas gehört, nie, wie es jemandem geht: keine Bewertung, kein Rot, keine Scherze. Jede Stelle hat höchstens einen Punkt, nochmaliges Tippen zeigt den nächsten Eintrag dort. Der Ablauf ist immer „Termin machen“, „Termin steht“, „War da“, danach wird das nächste Datum berechnet und „Rückgängig“ steht im Hinweis. Ein Besuch kann mehreres erledigen und erscheint trotzdem nur einmal. Alltägliches wie Zähne und Augen ist bei neuen Einträgen für alle sichtbar vorbelegt, Fachärzte sind privat, ältere Einträge bleiben bis zur Freigabe privat (`shared`). Die Notfallkarte zeigt nur, was die Person dafür einschaltet, und bleibt auch vor der PIN erreichbar. Eine vergessene PIN lässt sich nach drei Tagen aufheben, sichtbar für alle; die Einträge bleiben erhalten (`healthPin.ts`).

**Store.** Ein Laden zum Anfassen statt eines Katalogs. „Entdecken“ zeigt nur, was noch fehlt: oben eine Wapp im Schaufenster mit einem Satz aus dem Alltag, darunter den Rest. Das Schaufenster wechselt täglich oder auf Tipp, nie von selbst und nie nach Daten des Haushalts. Installiertes liegt unter „Unsere Wapps“. „Ausprobieren“ öffnet die echte Wapp mit der Beispielfamilie in einem eigenen Rahmen (`TryWapp.tsx`), der nichts speichert, ohne Verbindung läuft und das Gerät nie erreicht. Ein Design wird an der eigenen Übersicht anprobiert (`DesignFitting.tsx`, `tryLook.ts`): Es lebt nur im Arbeitsspeicher, bleibt erst mit „Behalten“ und geht nach drei Minuten ohne Berührung von selbst. Beim Installieren tritt der Store zur Seite und das Bild fliegt an seinen Platz in der Leiste. Danach stehen „Öffnen“ und „Auf die Übersicht legen“ bereit, ungefragt kommt nichts auf die Übersicht.

**Wetter.** Die große Karte ist ein Fenster (`skyWindow.ts`). Es zeigt nur, was die Vorhersage für die gewählte Stunde sagt (`weatherScene.ts`): Sonnenstand, Wolken, Regen, Schnee, Nebel, Gewitter, und auf der Scheibe Tropfen, Beschlag und Eisblumen. Beschlag lässt sich wegwischen, langes Drücken haucht die Scheibe an. Ein Verlauf hinter Temperatur und Text hält beides lesbar. Zeigt das Fenster eine andere Stunde, stehen Tag und Uhrzeit dabei und „Jetzt“ wird zur Taste. Ohne Berührung kommt es nach 25 Sekunden zur Ruhe. Die Kacheln bewegen sich nur, wenn sich ihr Wert ändert. Ausnahme ist das Windrad: Es dreht sich, solange Wind weht, so schnell wie in der gewählten Stunde, als eigene Ebene auf der Grafikkarte und ohne Neuzeichnen. Bei reduzierter Bewegung bleibt ein stehendes Bild.

## 9. Entwurf und Abnahme

**Schritt 0 · Persona zuerst (Wer & Was):** Vor dem Entwurf die funktionale Persona unter `specs/personas/<id>.md` gemäß [specs/personas.md](specs/personas.md) prüfen (bzw. bei einer neuen Wapp zuerst anlegen). Die Persona definiert Anwender, Kern-Erwartungen, Ausdrückliche Nicht-Erwartungen, Diskretion und Prüfszenarien; die dortige Geräteperspektive (Wand-Tablet vs. Smartphone) hilft als nicht-führende Orientierung für Screen-gerechte Layouts ohne künstliche Funktionssperren.

**Vor der Umsetzung** die folgenden zehn Fragen (das **Wie**) knapp im Entwurf, in der Aufgabe oder im Pull Request beantworten. Vorhandene Produktentscheidungen übernehmen. Bei kleinen Änderungen genügen die betroffenen Punkte.

1. Welche Aufgabe erfüllt die Wapp, für wen und in welchem Nutzungskontext?
2. Was erkennt man beim ersten Blick und was kann man sofort tun?
3. Welche reale Handlung oder vertraute Darstellung hilft beim Verstehen?
4. Welches Element prägt die Ansicht und welche Farbrolle führt darin?
5. Wie bedient man es direkt und welche Alternative gibt es zur Geste?
6. Was übernimmt der gemeinsame Rahmen einschließlich Personenwahl und Einstellungen?
7. Was hilft im Blickfeld, was liegt hinter einer Aktion und wie kommt man zurück?
8. Wie nutzt die Ansicht zusätzlichen Platz und was bleibt auf dem Smartphone sichtbar?
9. Welches kleine Detail macht die Wapp unverwechselbar und welchen Nutzen hat es?
10. Is it fun to use? Welche Handlung kommt am häufigsten vor und warum macht man sie gern noch einmal? Zeigt die Ansicht dieselbe Sache zweimal, gibt es ein [Zusammenspiel](#zusammenspiel)?

**Entwürfe und Referenzen.** Die folgenden fünf Bereiche lassen sich direkt im Repository mit Screenshots und lauffähigen Beispielen pflegen. Paper ist optional. Erst die Struktur mit realistischen Beispielinhalten klären, danach Farbe und Bewegung prüfen. Eine kurze Notiz am Entwurf beschreibt die Geste, den Folgezustand und den Rückweg.

| Seite | Inhalt |
| --- | --- |
| Foundations | Rahmen, Typografie, Abstände und Farbrollen im Hell- und Dunkelmodus |
| Interaction Patterns | Personenwahl, Funktionswechsel, Hinzufügen, Dialog, Zurück und Rückmeldung |
| Signature Experiences | Zuerst Pinnwand, Müll, Medikamentenkassette und Gesundheitsakte als unterschiedlich gelagerte Beispiele |
| Responsive Patterns | Dieselbe Aufgabe auf großem Tablet, kleinem Tablet und Smartphone mit identischen Daten |
| Wapp Library | Freigegebene Beispiele je Funktion mit Varianten, Zuständen und begründeten Entscheidungen |

**Abnahme einer neuen oder geänderten Oberfläche**

Prüftiefe nach Risiko wählen: Bei lokalen Änderungen die betroffenen Abläufe und Grenzfälle prüfen, bei gemeinsamen Komponenten auch deren Nutzer. Die verbindlichen Prüfungen aus [AGENTS.md](AGENTS.md) bleiben bestehen.

- [ ] Der erste Blick beantwortet die Hauptfrage. Auf dem typischen Wand-Tablet sind Kern und Hauptaktion ohne Seitenscrollen erreichbar. Zusätzliche Inhalte helfen nachweisbar bei der Aufgabe.
- [ ] Rahmen, Personenbezug, erste aktive Funktion, direkter Einstieg und Rückweg funktionieren. Privates bleibt auch auf gemeinsam genutzten Flächen geschützt.
- [ ] Is it fun to use? Die häufigste Aufgabe wurde dreimal hintereinander wirklich ausgeführt, auf dem Tablet und auf dem Handy. Sie antwortet sofort, zeigt das Geschaffte und nervt nicht (siehe [Prüffrage](#1-gemeinsamer-rahmen-eigener-charakter)).
- [ ] Die Wapp behält ihren Charakter. Gesten haben Alternativen. Fokus, Touch-Ziele, Rückmeldungen und reduzierte Bewegung sind geprüft.
- [ ] Große und kleine Ansichten mit realistischen Daten prüfen, etwa 1440 × 900, 1280 × 800, 1024 × 768, 390 × 844 und 360 px Breite. Quer- und Hochformat, geringe Höhe und lange deutsche wie englische Texte berücksichtigen.
- [ ] Bei Änderungen am Tablet-Kopf gegen die [Tablet Design Patterns](#tablet-design-patterns) prüfen. „Alle“, helle und dunkle Personenfarben, Mehrfachauswahl und den Wechsel ins kompakte Menü prüfen. Beim Personenwechsel bleibt der aktive Tab neutral erhaben und die Hauptaktion im Stilakzent. Beim Tabwechsel bleibt die Personenauswahl erhalten.
- [ ] Bei gemeinsamen Layout- oder Stiländerungen die [Ausnahme Einkauf](#ausnahme-einkauf) auf Tablet und Smartphone prüfen. Liste und Vorrat, Mengenänderung, Abhaken und Vollbild bleiben im gewohnten Arbeitsablauf erreichbar.
- [ ] Bei Änderungen am mobilen Rahmen die [Mobile Design Patterns](#mobile-design-patterns) bei 360, 390 und 430 px Breite prüfen. Automatisierte Screenshot-Vergleiche mit freigegebenen App-Aufnahmen je Stil und Modus absichern. Der Original-Screenshot dient als Strukturvorlage. Die To-do-Liste im Bild ist keine Pixelvorlage für die Pinnwand.
- [ ] Im Mobiltest mit zwei und zwanzig aktiven Wapps prüfen, dass alle vier bzw. fünf Navigationsziele sichtbar bleiben. Personenmenü geschlossen und geöffnet, „Alle“, Einzel- und Mehrfachauswahl, Haushaltsansicht ohne Filter, Inhalte erstellen und Store aus der Wapp-Auswahl öffnen und den Rückweg aus der Wapp-Auswahl prüfen.
- [ ] Leerzustand, wenige und viele Einträge, Filter ohne Treffer, Laden, Fehler und Offline-Verhalten sind für die relevanten Ansichten geprüft.
- [ ] Innenflächen separat prüfen: lange Namen, Titel, Listen, Widget-Inhalte und Dialoge bis zum letzten Eintrag. Auch bei störungsfreiem Seitenlayout dürfen keine wichtigen Inhalte abgeschnitten sein. Aktionen tatsächlich auslösen, nicht nur ihre Größe messen.
- [ ] Bei zustandsabhängigen Abläufen Doppeltipp, Abbruch mit Entwurf, Personenwechsel, konkurrierende Meldungen und Rückkehr nach Standby prüfen. Ergebnis und gespeicherten Zustand vergleichen. Browser, Simulation und physische Geräteabnahme getrennt ausweisen.
- [ ] Alle acht Stile in beiden Modi prüfen. Mehrere Personen, Kategorien, ein zweifarbiges Objekt und einen auffälligen Status kombinieren, soweit fachlich passend. A und B, Lesekontrast und Verständlichkeit ohne Farbe kontrollieren.
- [ ] Betroffene Widgets, Kalenderbezüge, Einstellungen und Plattformen mitprüfen. Technische Abnahme gemäß [AGENTS.md](AGENTS.md) durchführen.

Bei einer Abweichung die konkrete Aufgabe, die gewählte Lösung und den Grund festhalten. Wenn ein neues Muster wiederholt gebraucht wird, diese Richtlinie und die zugehörigen Beispiele gemeinsam weiterentwickeln.

---

## 10. Verbindliche Regel-Matrix & Technische Durchsetzung

Jede verbindliche Regel dieses Systems ist einer konkreten technischen Absicherung zugeordnet, damit Abweichungen nicht erst manuell auffallen:

| ID | Regel | Verbindlicher Baustein / Wächter |
| --- | --- | --- |
| `DS-01` | Keine nativen Browser-Dialoge (`confirm`, `alert`, `prompt`) | `<ConfirmDialog>` · ESLint `no-restricted-globals` · `design-contracts.test.mjs` |
| `DS-02` | Keine direkte `window.speechSynthesis`-Nutzung | `src/native/speech.ts` · ESLint `no-restricted-globals`/`no-restricted-properties` |
| `DS-03` | Ein gemeinsamer Stilakzent (keine Wapp-`--hue` in Navigation/Kopf/Widgets) | `src/wally.css` · `design-contracts.test.mjs` |
| `DS-04` | Deckende Flächen (`--sheet`) für Modals, Menüs, Sheets & Popover (Glas-Stile) | `<Modal>`, `<OverlayToast>` · `design-contracts.test.mjs` |
| `DS-05` | Schwebende Rückmeldungen oben mittig statt Inline-Toasts | `<OverlayToast>` · `design-contracts.test.mjs` |
| `DS-06` | Harmonisierte Personenfarben mit ≥ 4,5:1 Kontrast (Rolle B), keine Avatar-Ringe | `<PersonPicker>`, `<MemberScopeBar>`, `personSegmentColors()` · `colors.test.ts` |
| `DS-07` | Options-Auswahlen mit korrekter `radiogroup`/`radio`-Semantik | `<OptionGroup>` · `design-contracts.test.mjs` |
| `DS-08` | Reihenfolge bestimmt Startansicht (keine separate Default-View / Long-Press) | `<FeatureOrderList>` · `design-contracts.test.mjs` |
| `DS-09` | Keine gestapelten Dialoge in den Einstellungen | Inline-Panels (`PlacesManager`, `WakeWordTest`) · `design-contracts.test.mjs` |
| `DS-10` | Progressive Disclosure mit Master-Toggle in allen Einstellungen | `<Group>`, `<Row>`, `<Switch>` · Review & Settings-Audit |
| `DS-11` | Touch-Ziele ≥ 44 × 44 px, aktive Tabs sichtbar, kein horizontaler Seitenüberlauf (`360–1440 px`) | `responsive-css.test.mjs` · `design-contracts.test.mjs` · `frameLayout.test.ts` · `npm run test:ui` |
| `DS-12` | Ruhiger `<Head>` ohne Symbol links oben, Innenabstand in Widgets & stilkonforme `<GlyphIcon>`-Symbole in der Widget-Auswahl | `dashboard.css` · `WidgetGallery.tsx` · `design-contracts.test.mjs` |
| `DS-13` | Kein doppeltes Plus (`++`) auf Hinzufügen-Buttons | `design-contracts.test.mjs` |
| `DS-14` | Ausnahme Einkauf bleibt unangetastet (`ShoppingModule`) | `design-contracts.test.mjs` |
| `DS-15` | CSS-Kaskade `@layer app / modules / themes` & geschützte Grids | `responsive-css.test.mjs` |
| `DS-16` | Zweisprachige Parität (`de` / `en`) & vollständige Sync-Klassifikation | `i18n.test.ts` · `design-contracts.test.mjs` |
| `DS-17` | Verlauf auf Abruf per Taste und Dialog oder Sheet, außerhalb der Funktionsreihenfolge | Review nach §4, `meds.test.ts` und `npm run test:ui` für Medikamente |
| `DS-18` | Einheitliches, animiertes und vertontes Abhaken in allen Wapps & Widgets (sofortiger Ton, ~440 ms Animation, kein Doppel-Ton, `prefers-reduced-motion`) | `useCheckOff()` (`src/lib/useCheckOff.ts`) · `playSound('todoDone' / 'shopPop')` · `.hw-completing` / `hw-check-pop` (`src/styles.css`) |
| `DS-19` | **Wand-Tablet-Atemraum & Kartendichte:** Inhalts-Karten mit `16–20 px` Innenabstand (`14–16 px` mobil), `14–18 px` Karten- und `22–28 px` Abschnittsabstand; Kartenraster mit Icon + Titel + Status mindestens `minmax(min(100%, 340px), 1fr)` (max. 3 ruhige Karten auf 1280–1440 px statt 4 gequetschte); Status-Pills & Daten immer mit `white-space: nowrap; flex-shrink: 0;` und nie globalem `overflow-wrap: anywhere` auf Karten-Containern | Review-Pflicht bei jeder neuen/überarbeiteten Ansicht · `responsive-css.test.mjs` |
| `DS-20` | **Einheitliche Symbol- & Objekt-Kacheln nach Symbol-Art:** Feste abgerundete Quadrate (`40/48/64 px`, Radien `12/14/18 px`, Kreise nur für Avatare); monochrome Vektor-Icons auf sanfter `--accent`-Kachel (`--tile-mono-bg`/`--tile-mono-border` + `--accent-ink`), mehrfarbige Emojis/Illustrationen/Objekte auf neutraler Kachel (`--tile-obj-bg`/`--tile-obj-border`) | `.hw-tile` / `--tile-mono-*` / `--tile-obj-*` (`src/styles.css`) · `design-contracts.test.mjs` |
| `DS-21` | **Farbige Kanten nur für echte Zustände und im Planungsraster:** Keine farbigen Streifen am Rand von Karten, Zeilen und Widgets, um Herkunft, Person, Kategorie oder „wichtig“ zu zeigen. Die Herkunft steht als Text mit Symbol, die Person zeigt der Avatar, Hervorhebung entsteht durch Fläche und Größe. Erlaubt sind Kanten bei Verkehrslage, Wetter- und Vorsorge-Warnung (ohne Meldung neutral `--line`), im Kalenderraster, als Linie im Fahrtverlauf sowie im Stil Flow an Navigation und Uhr. | `design-contracts.test.mjs` |
| `DS-22` | **Schriftrollen statt eigener Schriftstärken (Dashboard-Widgets, alle Stile):** Fokus (`--fw-focus`, höchstens einer pro Widget, z. B. Uhrzeit oder nächster Termin), Inhalt (`--fw-content`, Titel einer Zeile `--fw-strong`), Beschriftung (`--fw-label`: Widget-Titel, Gruppen – klein und `--muted`), Nebeninfo (`--fw-meta`: Datum, Zähler – `--muted`, ohne farbige Fläche). Ein Stil bestimmt Schriftart, Größe, Großschreibung und bei Bedarf die Werte der Rollen, nie die Rangfolge. Ruhiger wird Text durch weniger Gewicht, nicht durch kleinere Schrift. | `--fw-*` (`src/styles.css`) · `design-contracts.test.mjs` |
| `DS-23` | **Bedienen = Strich, Dinge = Symbolsatz:** Navigation und Knöpfe nutzen die Linien-Symbole (`<Icon>`, `<GlyphIcon>`). Alles, was für eine Sache steht, kommt aus dem einen Symbolsatz, der unter „Design“ für die ganze App gewählt wird (`<Sym>`, `<SymPair>`; OpenMoji voreingestellt). Gezeichnet wird nur, was einen Zustand zeigt oder sich bewegt | `src/jsx/symbolText.ts` · `src/lib/symbols.ts` · `reminderSymbols.test.ts` |

