# HomeWally – Sprachbefehle / Voice Commands

Vollständige Übersicht aller unterstützten Sprachbefehle von HomeWally (Deutsch & Englisch).  
Dieselbe Übersicht steht Nutzerinnen und Nutzern direkt in der App unter **Einstellungen → Sprachsteuerung → Alle Befehle** zur Verfügung.

## Live-Gespräche / Live conversations

Gemini 4 Live und OpenAI Realtime unterstützen Sprache, Unterbrechungen und Texteingabe.

| Aktion | Deutsch | English |
|---|---|---|
| Rezept suchen und Mahlzeit entwerfen (`recipes`, `draftMeal`) | Plane Freitagabend Gemüse-Lasagne und pack die Zutaten auf die Liste. | Plan vegetable lasagna for Friday dinner and add the ingredients. |
| Entwurf korrigieren und bestätigen (`commitMeal`) | Lieber Samstag. Tomaten haben wir schon. Passt. | Make that Saturday. We already have tomatoes. Looks good. |
| Rückgängig (`undo`) | Mach das rückgängig. | Undo that. |
| Gespräch beenden (`endConversation`) | Danke, das war’s. | Thanks, that’s all. |

> **Grundprinzipien**
> - **Ändern:** Legt Einträge an, hakt ab oder löscht – mit kurzer Rückmeldung und **Rückgängig**-Knopf auf der Antwortkarte.
> - **Fragen** (*„Was …“*, *„Wie …“*, *„Welche …“*, *„Wann …“*): Antwort wird angezeigt und vorgelesen (sofern *Antworten vorlesen* aktiv ist), der aktuelle Bildschirm bleibt unverändert.
> - **Zeigen / Steuern** (*„Zeig …“*, *„Öffne …“*, *„Geh zu …“*, *„Starte …“*, *„Wach auf“*): Schaltet die Anzeige still um, ohne vorzulesen.
> - **Kombinieren:** Mehrere Anliegen lassen sich in einem Satz verbinden (z. B. *„Pack Milch auf die Einkaufsliste und wie wird das Wetter morgen?“*).
> - **Rückfragen & Geräte-Profil:** Fehlt bei Aufgaben, Terminen oder Stundenplan eine Person, fragt HomeWally *„Für wen?“* (Antwort per Stimme oder Tippen). Ist dieses Gerät unter **Einstellungen → Gerät** einer Person zugeordnet, werden *„ich / mir / mein“* bzw. *„I / me / my“* automatisch auf diese Person bezogen.
> - **„OK Wally“ (nur Android-App):** Optionales 100 % lokales Aktivierungswort – funktioniert auch über dem Bildschirmschoner und pausiert automatisch während der Ruhezeit. Umschaltbar in den Einstellungen oder durch langes Drücken auf den Mikrofon-Knopf.
> - **Sprachbutton:** Mikrofon für manuellen Start, fünf Wellenbalken für „OK Wally“, Pausenzeichen während der Ruhezeit. Das Quadrat beendet ein laufendes Gespräch, ebenso Schließen, Escape oder Android-Zurück.
> - **Textmodus:** Ohne Mikrofon kannst du tippen. Nach 30 Sekunden Inaktivität endet das Gespräch. Ungesendeter Text bleibt für einen manuellen Neustart bis zu zwei Minuten im Arbeitsspeicher und wird nie automatisch gesendet. Schließen, Wechsel in den Hintergrund oder Start per Aktivierungswort verwerfen ihn.
> - **Aktivierungswort testen (nur Android-App):** Unter Einstellungen → Sprachsteuerung → Aktivierungswort testen kannst du Treffer zählen. Der Test läuft lokal, startet keine Sprachbefehle und braucht keinen API-Schlüssel.

---

## 1. Einkaufsliste / Shopping list

Bei einer Familienverbindung beziehen sich die Befehle auf die aktive Liste. Mit Leserecht kann man sie abfragen. Abgewiesene Änderungen werden gemeldet. Die gemeinsame Sprachaktion für Essensplan und Einkauf bleibt auf die private Liste beschränkt.

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Artikel hinzufügen (inkl. Menge & Vorrats-Zuordnung) | `addShopping` | „Pack drei Äpfel und eine Milch auf die Einkaufsliste“, „Wir brauchen Brot“ | “Put three apples and a milk on the shopping list”, “We need bread” |
| Artikel abhaken (gekauft) | `checkShopping` | „Die Milch ist gekauft“, „Ich hab Eier und Butter“ | “Got the milk”, “Eggs and butter are bought” |
| Gesamte Liste leeren (mit Undo) | `clearShopping` | „Leere die Einkaufsliste“, „Lösch alles von der Einkaufsliste“ | “Clear the shopping list”, “Empty the shopping list” |
| Liste abfragen & vorlesen | `askShopping` | „Was steht auf der Einkaufsliste?“, „Was müssen wir kaufen?“ | “What’s on the shopping list?”, “What do we need to buy?” |

---

## 2. Pinnwand / Pinboard

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Zettel / Aufgabe anlegen (optional mit Person & Datum) | `addTodos` | „Erinnere Anna morgen an die Turnsachen“, „Auf die Pinnwand für alle: Keller aufräumen“ | “Remind Anna about her gym kit tomorrow”, “Pin for everyone: tidy the cellar” |
| Aufgabe als erledigt abhaken | `checkTodos` | „Müll rausbringen ist erledigt“, „Turnsachen einpacken abhaken“ | “Taking out the rubbish is done”, “Check off gym kit” |
| Offene Aufgaben abfragen | `askTodos` | „Welche Aufgaben hat Lena?“, „Was steht für die ganze Familie auf der Pinnwand?“ | “Which tasks does Lena have?”, “What’s on the pinboard for everyone?” |

---

## 3. Kalender & Termine / Calendar & events

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Termine abfragen (Tag, Zeitraum, optional nach Person) | `askEvents` | „Was steht heute an?“, „Was steht diese Woche an?“, „Welche Termine hat Jan morgen?“ | “What’s on today?”, “What’s on this week?”, “What does Jan have tomorrow?” |
| Lokalen Familientermin oder schulfreien Tag eintragen (ganztägig, mehrtägig, Uhrzeit, Wiederholung, Ort, schulfrei) | `addEvents` | „Trag Dienstag um 15 Uhr Fußball für Jan ein“, „Jeden Montag um 17 Uhr Schwimmen für Lena“, „Am Freitag hat Jan schulfrei wegen Lehrerausflug“ | “Add football for Jan on Tuesday at 3 pm”, “Swimming every Monday at 5 pm for Lena”, “Jan has no school on Friday because of a teacher outing” |
| Lokalen Einzeltermin löschen (mit Undo); bei Serien im Kalender den Umfang auswählen | `deleteEvents` | „Lösch den Termin Fußball am Dienstag“, „Sag Zahnarzt am Freitag ab“ | “Delete the football event on Tuesday”, “Cancel dentist on Friday” |

*Hinweis: Abonnierte externe Kalender (Google, iCloud, Outlook) sind schreibgeschützt und können abgefragt, aber nicht per Sprache geändert oder gelöscht werden.*

---

## 4. Geburtstage / Birthdays

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Geburtstag eintragen (jährlich, optional mit Geburtsjahr) | `addBirthdays` | „Oma Hilde hat am 14. Mai Geburtstag“, „Trag Pauls Geburtstag am 3.10.1988 ein“ | “Grandma’s birthday is May 14”, “Add Paul’s birthday on 3 October 1988” |
| Geburtstag löschen (mit Undo) | `deleteBirthdays` | „Lösch den Geburtstag von Paul“ | “Delete Paul’s birthday” |

---

## 5. Wetter / Weather

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Wetter abfragen (heute, morgen, bestimmter Tag, optional anderer Ort) | `askWeather` | „Wie wird das Wetter heute?“, „Wie wird das Wetter morgen?“, „Wie wird das Wetter am Sonntag in Garmisch?“ | “What’s the weather today?”, “What’s the weather tomorrow?”, “How’s the weather in Munich on Sunday?” |

---

## 6. Schule & Stundenplan / School & timetable

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Hausaufgabe ins Heft eintragen (ohne genannten Tag bis zur nächsten Stunde des Fachs, mit Undo; fragt nach, wenn Kind oder Fach offen ist) | `addHomework` | „Mathe Seite 42 Nummer 1 bis 4“, „Lena hat in Englisch Vokabeln Seite 12 auf“, „Deutsch Arbeitsblatt fertig machen bis Montag“ | “Maths page 42 numbers 1 to 4”, “Lena has English vocabulary page 12”, “Finish the German worksheet by Monday” |
| Schulstunden & Schulende abfragen | `askTimetable` | „Was hat Jan morgen?“, „Wann hat Lena heute Schluss?“ | “What does Jan have tomorrow?”, “When does Lena finish today?” |
| Stundenplan eines Kindes öffnen (gefiltert) | `show` (`timetable`) | „Zeig mir den Stundenplan von Jan“, „Öffne Lenas Stundenplan“ | “Show me Jan’s timetable”, “Open Lena’s timetable” |
| Schulansicht öffnen (nur Navigation, keine Noten vorlesen oder ändern) | `show` (`timetable`, `schoolView`: `overview`, `subjects`, `tasks`, `pack`, `supplies`, `timetable`) | „Zeig den Schul-Überblick“, „Öffne Bens Hausaufgabenheft“, „Was muss in den Ranzen?“, „Zeig Mias Fächer und Noten“ | “Show the school overview”, “Open Ben’s homework book”, “Show the packing list”, “Show Mia’s subjects and grades” |

---

## 7. Navigation & Ansichten / Navigation & views

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Müllkalender öffnen, auch Import und Verschieben zur Bestätigung | `show` mit `module: "waste"` und `wasteView` (`upcoming`, `list`, `month`, `bins`, `import`, `shift`) | „Zeig die nächste Müllabholung“, „Alle Abholtermine“, „Müllmonat“, „Meine Tonnen“, „Müllimport“, „Mülltermin verschieben“ | “Next bin collection”, “All collection dates”, “Waste month”, “My bins”, “Waste import”, “Move bin collection” |
| Bereich wechseln (Übersicht, Kalender, Mein Tag, Stundenplan, Pinnwand, Einkauf, Geburtstage, Medikamente, Müllkalender, Zyklus, Essensplan, Training, Studium, Timer, Abfahrtsmonitor, Ausgaben, Notfallvorsorge, Putzplan, Reminder, Haustiere, Gesundheit, WG-Tafel, Wetter, Fotos, Spiele, Apps) | `show` | „Zeig mir die Übersicht“, „Öffne Mein Tag“, „Öffne die Pinnwand“, „Öffne den Timer“, „Öffne den Abfahrtsmonitor“, „Öffne die Notfallvorsorge“, „Zeig den Putzplan“, „Zeig meine Reminder“, „Zeig die Haustiere“, „Zeig die Gesundheit“, „Öffne die WG-Tafel“ | “Show the overview”, “Open My Day”, “Open the pinboard”, “Open the timer”, “Open departures”, “Open emergency prep”, “Show the cleaning schedule”, “Show my reminders”, “Show my pets”, “Show health”, “Open the flatshare board” |
| Notfallvorsorge: Tage, Checkliste, Lagerorte, Leitfaden oder Probealarm öffnen, ohne Änderungen | `show.prepView` (`days`, `checklist`, `places`, `blackout`, `drill`) | „Wie lange reichen unsere Vorräte?“, „Zeig die Vorsorge-Checkliste“, „Zeig unsere Vorräte“, „Was tun bei Stromausfall?“, „Starte einen Probealarm“ | “How long do our supplies last?”, “Show the preparedness checklist”, “Show emergency supplies”, “What to do in a power outage?”, “Start a practice run” |
| Wetterdetails öffnen | `show.weatherView` | „Öffne Wind“, „Zeig den Niederschlag“, „Öffne Luftfeuchte, Sonnenlauf, UV-Index oder Luftqualität“ | “Open wind”, “Show precipitation”, “Open humidity, sun, UV index or air quality” |
| Trainingsplan oder nächste Einheit öffnen, ohne Abschluss oder Ansage von Messwerten | `show.trainingView` (`plan`, `next`) | „Zeig Leas Trainingsplan“, „Öffne Bens nächste Trainingseinheit“ | “Show Lea’s training plan”, “Open Ben’s next workout” |
| Weitblick übers Semester, Stundenplan im Studium oder Fokus öffnen, ohne Abschluss oder Timerstart | `show.studyView` (`schedule`, `deadlines`, `focus`) | „Zeig Leas Semester“, „Welche Klausuren stehen an?“, „Öffne den Lernfokus“ | “Show Lea’s term”, “Which exams are coming up?”, “Open study focus” |
| WG-Vorräte oder Abmachungen öffnen | `show.flatshareView` | „Zeig die WG-Vorräte“, „Öffne die WG-Abmachungen“ | “Show flatshare supplies”, “Open the house rules” |
| Dashboard-Seite nach Name oder Position öffnen | `show.dashboardPage` | „Zeig die Dashboard-Seite Haushalt“, „Öffne Seite zwei der Übersicht“ | “Show dashboard page Household”, “Open dashboard page two” |
| Widgets auf der offenen Dashboard-Seite durchblättern | `show.dashboardScreen` | „Zeig die nächsten Widgets“, „Zeig die vorherigen Widgets“ | “Show the next widgets”, “Show the previous widgets” |
| Tageskassette, Plan & Vorrat oder Verlaufsdialog öffnen | `show.medView` | „Zeig die Tageskassette“, „Öffne den Medikamentenplan“, „Zeig den Medikamentenverlauf“ | “Show the daily pillbox”, “Open the medication plan”, “Show medication history” |
| Sagen, wer geht, kommt oder wo jemand ist *(ohne Namen gilt die Person dieses Geräts, sonst fragt HomeWally nach; mit Undo)* | `setPresence` | „Ich bin dann mal weg“, „Lena ist wieder da“, „Papa ist einkaufen“ | “I’m off”, “Lena is back”, “Dad is out shopping” |
| Fragen, wer zuhause oder unterwegs ist | `askPresence` | „Wer ist zuhause?“ | “Who is home?” |
| Putzplan abfragen | `askCleaning` | „Was muss heute geputzt werden?“, „Wer muss putzen?“ | “What needs cleaning today?”, “Who is on cleaning duty?” |
| Putzaufgabe abhaken *(nur für Teilnehmende, einmal täglich je Aufgabe, außer sie wurde erneut eingetragen; Rücknahme bis zur nächsten Änderung)* | `checkCleaning` | „Küche ist geputzt“, „Bad putzen als erledigt markieren“ | “Kitchen is cleaned”, “Mark bathroom cleaning as done” |
| Eintragen, was im Haushalt nötig ist *(bekannte Aufgabe kommt auf die Liste, sonst neue ohne Rhythmus; ohne Namen offen für alle)* | `noteCleaning` | „Es muss mal wieder gesaugt werden“, „Trag Fenster putzen in den Putzplan ein“ | “The floor needs vacuuming again”, “Put cleaning the windows on the cleaning schedule” |
| Putzplan oder „Unser Werk“ mit Rekorden öffnen | `show.cleaningView` (`todo`, `work`) | „Zeig den Putzplan“, „Zeig, was wir geschafft haben“ | “Show the cleaning schedule”, “Show what we have got done” |
| Einzelne eingeblendete Erinnerung für 15 Minuten verschieben | `snoozeReminder` | „Erinnere mich daran in 15 Minuten noch mal“ | “Remind me again in 15 minutes” |
| Langfristige Reminder abfragen | `askReminders` | „Wann muss das Auto zum TÜV?“, „Was steht bald an Remindern an?“ | “When is the car inspection due?”, “Which reminders are coming up?” |
| Reminder abhaken *(eindeutige Zuordnung im Teilnehmerkreis, Frist und ggf. Folgedatum bestätigen, Rücknahme bis zur nächsten Änderung)* | `checkReminders` | „Zahnreinigung ist erledigt“, „Wohnwagen Gasprüfung abhaken“ | “Dental cleaning is done”, “Check off caravan gas inspection” |
| Haustiere – Heute oder Tierakten öffnen | `show` mit `petView` (`care` oder `profiles`) | „Zeig die Tierakten“, „Öffne die heutige Tierpflege“ | “Show pet records”, “Open pet care today” |
| Haustier-Pflegeaufgaben abfragen *(nennt bei einer einzelnen Aufgabe auch, wann sie zuletzt erledigt wurde)* | `askPets` | „Was steht bei den Haustieren an?“, „Wann braucht Bello seine Wurmkur?“ | “What pet care tasks are due?”, “When is Bello’s deworming due?” |
| Haustier-Pflegeaufgabe abhaken *(eindeutige fällige Routine mit Geräteprofil. Bei geteilten Geräten, zwei Tagesgaben, Enddatum, vorzeitigen oder einmaligen Aufgaben in der Wapp bestätigen)* | `checkPets` | „Kiwi Käfig gereinigt“, „Bello Wurmkur als erledigt markieren“ | “Kiwi’s cage is cleaned”, “Mark Bello’s deworming as done” |
| Arzttermine, Vorsorge & Impfungen abfragen (nur für die bewusst geöffnete Akte und aktive Bereiche; ein gesprochener Name öffnet keine Akte) | `askHealth` | „Welche Arzttermine stehen an?“, „Welche Impfungen laufen bei Jan bald ab?“ | “Which doctor appointments are coming up?”, “Are any of Jan’s vaccines expiring soon?” |
| Timer direkt stellen & starten (ein Timer; läuft schon einer, bleibt er und HomeWally sagt es) | `startTimers` | „Stell einen Timer auf 10 Minuten Nudeln“, „Starte einen 25 Minuten Pomodoro für Max“ | “Set a 10 minute pasta timer”, “Start a 25 minute Pomodoro for Max” |
| Erreichbare Abfahrten mit Aufbruchzeit (eigene vor gemeinsamen Halten) | `askDepartures` | „Wann fährt der nächste Bus?“, „Wann kommt die nächste S-Bahn?“ | “When is the next bus?”, “When does the next train leave?” |
| Eigene oder gemeinsame Route mit Zielzeit abfragen, kein Ersatzziel bei unbekanntem Namen | `askRoute` | „Wie lange brauche ich zur Arbeit?“, „Wann muss ich zur Schule los?“ | “How long does it take to get to work?”, “When do I need to leave for school?” |
| Installierte HomeWally Wally App (Wapp) öffnen | `openMiniApp` | „Öffne `<Wapp>`“, „Zeig mir `<Wapp>`“ | “Open `<Wapp>`”, “Show `<Wapp>`” |
| HomeWally Store öffnen | `openWappStore` | „Öffne den HomeWally Store“, „Öffne den Wapps Store“ | “Open the HomeWally Store”, “Open the Wapps Store” |
| Taschengeld, Hausarbeiten oder Ausgaben öffnen (Taschengeld und Hausarbeiten nur bei aktivierter Funktion, keine Buchung) | `show.module = finance`, `show.financeTab` | „Zeig das Taschengeld“ · „Zeig die Hausarbeiten“ · „Öffne die Ausgaben“ | “Show allowance” · “Show chores” · “Open expenses” |
| Nach Personen filtern | `show` (`members`) | „Zeig die Aufgaben von Anna“, „Zeig den Kalender von Jan“, „Zeig wieder alle“ | “Show Anna’s tasks”, “Show Jan’s calendar”, “Show everyone again” |
| Kalenderansicht & Zeitraum wechseln (`day`, `days`, `week`, `month`, `year`, `agenda`; `week` klappt die Woche in der Übersicht auf, `month` zeigt den ganzen Monat) | `show` (`view`, `date`) | „Geh in die Wochenansicht“, „Zeig mir den Dezember“, „Wechsle zur Tagesansicht“ | “Go to the week view”, “Show me December”, “Switch to the day view” |

---

## 8. Standby & Bildschirmschoner / Standby & Screensaver

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Standby / Bildschirmschoner starten | `screensaver: "start"` | „Starte Standby“, „Starte den Bildschirmschoner“, „Mach den Fotorahmen an“, „Diashow starten“, „Schlaf ein“ | “Start Standby”, “Start the screensaver”, “Turn on the photo frame”, “Start slideshow”, “Go to sleep” |
| Aufwecken / Standby beenden | `screensaver: "stop"` | „Wach auf“, „Aufwachen“, „Beende Standby“, „Beende den Bildschirmschoner“, „Bildschirmschoner aus“ | “Wake up”, “Stop Standby”, “Stop the screensaver”, “Turn off screensaver”, “Exit photo frame” |

---

## 9. Installierte Apps starten (nur Android-App) / Launch installed apps (Android only)

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Installierte Android-App öffnen | `launchApp` | „Starte Netflix“, „Öffne Spotify“, „Mach YouTube auf“, „Starte Disney Plus“ | “Start Netflix”, “Open Spotify”, “Launch YouTube”, “Open Disney Plus” |

*Hinweis: Nur in der Android-App verfügbar. Ist eine App nicht installiert, informiert HomeWally per Karte und Sprachausgabe.*

---

## 10. Spielecke & Familien-Highscores / Games & family highscores

| Aktion | Intent (`command.ts`) | Beispiele (DE) | Examples (EN) |
| --- | --- | --- | --- |
| Spiel direkt starten (Minenfeld, Steinpaare, Juwelenreihe, Paddel-Duell, Steinebrecher, Raketen-Duell, Billard, Minigolf, Flipper, Wolkenhüpfer, Flatterflug, Kleine Dinge) | `show` (`games`, `game`) | „Starte Kleine Dinge“, „Starte Wolkenhüpfer“, „Flatterflug spielen“, „Starte Flipper“, „Öffne Billard“ | “Start Little things”, “Start Sky hopper”, “Play Flutter flight”, “Start Pinball”, “Open Billiards” |
| Familien-Highscores & Spitzenreiter abfragen | `askHighscores` | „Wer führt bei den Spielen?“, „Wie stehen die Highscores?“, „Wer hat den Rekord bei Juwelenreihe?“ | “Who leads in the games?”, “What are the family highscores?”, “Who holds the record in Gem row?” |
| Rekorde öffnen | `show` (`games`) | „Öffne die Spiele-Rekorde“ | “Open the games leaderboard” |
