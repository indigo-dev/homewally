# Persona · Abfahrten & Pendelstrecken

> **ID:** `departures` · **Kategorie:** Werkzeuge · **Erstellt:** bewusst angepasst nach Audit (ÖPNV-Kern + optionale Pendelrouten hinter Master-Toggle)

## 1. Thema & Versprechen
Mit einem einzigen Blick im Flur wissen, wann man losgehen muss – ob zum Bus, zur S-Bahn oder für die tägliche Pendelstrecke mit Auto oder Fahrrad. Im Standard ist die Wapp eine ruhige, sofort lesbare **ÖPNV-Abfahrtstafel** ohne Konfigurationsballast („In X Min. losgehen“). Wer zusätzlich feste **Pendelrouten** (ÖPNV-Umstieg, Auto-Fahrzeit mit Verkehr oder Fahrrad) im Blick behalten möchte, schaltet diese bewusst als optionale Erweiterung hinzu.

## 2. Anwender & Haushaltstypen
- **Berufspendler und Studierende:** Nehmen täglich dieselben Haltestellen oder Pendelstrecken und brauchen morgens sekundenschnelle Gewissheit über pünktliches Losgehen und Störungen.
- **Familien mit Schulkindern:** Kinder lesen morgens selbstständig ab, wann der Schulbus kommt und ob er verspätet ist oder ausfällt.
- **Autofreie Stadthaushalte und WGs:** Nutzen Bus, Tram und S-Bahn für fast jeden Weg – ohne jede Auto- oder API-Key-Option sehen zu müssen.
- **Gemischte Pendlerhaushalte (ÖPNV + Auto/Rad):** Ein Elternteil fährt mit der S-Bahn, der andere pendelt mit dem Auto und will Stau-Verzögerungen vor dem Losfahren sehen.

## 3. Typische Alltagssituationen
- **Morgendliche Hektik im Flur:** Rucksack auf, Schuhe halb zu – ein kurzer Blick aus ein bis zwei Metern Entfernung klärt sofort: „Bus 14 · in 4 Min. losgehen (+3 Min. Verspätung)“.
- **Ausfall oder spürbare Verspätung bei Regen:** Der Schulbus fällt aus oder hat deutlich Verspätung – das springt farblich sofort ins Auge, sodass rechtzeitig umgeplant werden kann.
- **Unterschiedliche Linien an derselben Haltestelle:** Zwei Personen nutzen dieselbe Station in verschiedene Richtungen und legen jeweils gezielt gefilterte Tafeln an.
- **Optionaler Pendel-Check (wenn aktiviert):** Vor der Fahrt zur Arbeit kurz prüfen, wie lange die gespeicherte Auto- oder Umsteige-Strecke aktuell dauert und ob es staut.
- **Kurzer Check unterwegs:** Auf dem Rückweg am Smartphone prüfen, ob der nächste Bus an der Stammhaltestelle noch erreichbar ist.

**Geräteperspektive *(Schwerpunkt, keine Funktionseinschränkung)*:**
- **Wand-Tablet:** Dauerhaft präsente, aus Armeslänge lesbare Abfahrtstafel im Flur (und bei Bedarf kompakte Pendel-Fahrzeit) für alle im Haushalt.
- **Smartphone:** Schneller mobiler Blick auf gespeicherte Haltestellen, Linien und optionale Pendelrouten unterwegs.

## 4. Kern-Erwartungen
- **Sofortige Lesbarkeit im Vorbeigehen:** „In X Min. losgehen“, Linie, Richtung und Echtzeit-Status (pünktlich, spürbar verspätet, ausgefallen) sind ohne Kopfrechnen sofort erfassbar.
- **Verbleibende Zeit auf einen Blick:** Wie viel Luft bis zum Losgehen bleibt, sieht man auch ohne Zahlen. Wer lieber später fährt, prüft das mit einem Tipp. Danach gilt für alle wieder die nächste Fahrt.
- **Auto und Rad: „Wenn ich jetzt losfahre“:** Fahrzeit, Ankunft und Verkehrslage stehen zusammen, die Karte zeigt, wo es klemmt. Ohne Live-Verkehr wird das gesagt und nie freie Fahrt behauptet.
- **Uhrzeiten der nächsten Fahrten:** Neben der nächsten Fahrt stehen die Abfahrtszeiten der folgenden erreichbaren Fahrten da, jeweils mit dem Moment zum Losgehen.
- **Mehrere Wege auf einen Blick:** Zwei Autorouten sind in einer Familie normal. Haltestellen und Routen teilen sich den Platz, die Karten bleiben immer da. Wer nach einer Person filtert, sieht deren Wege groß.
- **Gehzeit ohne Raten:** Der Fußweg lässt sich selbst eintragen oder auf Wunsch aus der eigenen Adresse vorschlagen.
- **Ehrliche Echtzeit-Daten ohne API-Key-Zwang:** ÖPNV-Live-Abfahrten laufen ab Werk frei und zuverlässig; Planzeiten, Verspätungen und Ausfälle sind klar unterscheidbar.
- **Konzentration auf das Wesentliche:** Mehrere Stammhaltestellen (auch dieselbe Station mehrfach mit unterschiedlichen Richtungs-/Linienfiltern), realistischer Fußweg und klare Trennung erreichbarer vs. verpasster Fahrten.
- **Unübersehbare Störungsklarheit:** Sowohl Ausfälle als auch spürbare Verspätungen (z. B. ab +3 Min.) stechen visuell sofort hervor.
- **Progressive Disclosure für Pendelrouten:** Auto-/Rad-/ÖPNV-Pendelrouten, Kartenansicht und Verkehrs-API-Keys (TomTom/Google) liegen sauber hinter einem optionalen Master-Toggle – reine ÖPNV-Nutzer bleiben davon völlig unbehelligt.
- **Verlässlicher Dauerbetrieb:** Selbstständige Aktualisierung im Hintergrund und ehrliche Offline-/Aktualitätsanzeige ohne eingefrorene Alt-Minuten.

## 5. Ausdrückliche Nicht-Erwartungen
- **Kein allgemeines Navigationsgerät:** Keine Turn-by-Turn-Sprachnavigation durch fremde Städte und kein spontaner Routen-Explorer für beliebige Reiseziele.
- **Kein Ticket- oder Mobilitätsshop:** Kein Fahrkartenkauf, keine Tarifzonen-Auskunft und keine Buchung von Leihrädern, E-Scootern oder Taxis.
- **Kein Fernreise-Portal:** Keine Sitzplatzreservierung, Wagenreihung oder Sparpreis-Suche.
- **Keine ungefilterte Datenflut:** Keine rohe Endlosliste aller Linien und Gegenrichtungen eines Großknotens.
- **Kein Experten-Ballast im ÖPNV-Standard:** Wer nur Bus und Bahn im Blick behalten will, sieht keinerlei Auto-Traffic-Provider oder API-Key-Felder.

## 6. Vertrauen, Rollen & Diskretion
- **Zuverlässigkeit über alles:** Veraltete Daten oder ein WLAN-Ausfall müssen ehrlich statt eingefrorener Countdown-Werte angezeigt werden und sich nach Netzrückkehr selbstständig erholen.
- **Offen lesbar, vor Versehen geschützt:** Alle Haushaltsmitglieder und Gäste lesen Abfahrten ohne Hürde ab; Löschen von Haltestellen/Routen erfordert Bestätigung.
- **Datensparsamkeit:** Einmal eingerichtete Haltestellen funktionieren ohne Hintergrund-GPS (mit praktischem Fallback auf den Wetter-Ort bei „In der Nähe“); optionale Verkehrs-API-Keys bleiben strikt gerätelokal.

## 7. Prüfszenarien
1. **Zwei-Sekunden-Flur-Check:** Beim Schuheanziehen aus einem Meter Entfernung ablesen, wann man losgehen muss – *Erfolg:* Linie, Richtung, Gehzeit-Countdown sowie spürbare Verspätungen/Ausfälle sind sofort klar.
2. **Realistischer Fußweg & doppelte Haltestelle:** Bei 5 Min. Fußweg werden unerreichbare Abfahrten abgesetzt; dieselbe Station lässt sich zweimal für unterschiedliche Richtungen anlegen.
3. **Schlanker ÖPNV-Start vs. optionale Pendelrouten:** Im Standard sieht ein ÖPNV-Haushalt nur Haltestellen und keinerlei API-Key-Einstellungen; nach Aktivieren des Pendelrouten-Toggles stehen gespeicherte Auto-/Rad-/ÖPNV-Strecken samt Karte bereit.
4. **Später fahren:** Eine spätere Fahrt antippen – *Erfolg:* Zeit bis zum Losgehen, Linie und Abfahrt gelten für diese Fahrt; nach einer Minute oder mit einem Tipp auf die erste Uhrzeit steht wieder die nächste da.
5. **Großer Bahnhof:** An einem Knoten mit vielen Fahrten pro Minute – *Erfolg:* Die nächste zu Fuß erreichbare Fahrt ist immer dabei.
6. **Stau auf dem Arbeitsweg:** Vor dem Losfahren – *Erfolg:* Fahrzeit, Ankunft und die Stelle des Staus sind ohne Öffnen der großen Karte klar.
7. **WLAN-Ausfall am Morgen:** Bei Netzunterbrechung erscheinen keine täuschenden Alt-Minuten, sondern ein klarer Hinweis, und nach Netzrückkehr aktualisiert die Tafel selbstständig.
