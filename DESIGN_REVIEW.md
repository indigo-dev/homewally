# HomeWally · Design-Review

## Studium und Haustiere im Alltag

**29.12.2026 · Ergänzung zu ST1–ST7 und HT1–HT6 · Vorschläge offen.** [Abgleich aller Persona-Szenarien](PERSONA_AUDIT.md#nachprüfung-studium-und-haustiere). Die bisherigen Entscheidungen zu Tagesagenda, Tierfilter, Karten und Symbolen bleiben bestehen. Die Bilder mit „Entwurf“ sind statische Varianten der lokalen Testansicht. Die Wapps blieben unverändert.

| Wapp | Heute ausgeliefert | Empfohlene Funktionen und Reihenfolge | Was auf Abruf gehört |
| --- | --- | --- | --- |
| Studium | Plan, Fristen, optional Fokus. Nur Plan ist fest aktiv. | **Plan · Fristen** als Basis. **Fokus** optional und ab Werk aus lassen. Die erste aktivierte Funktion in der eingestellten Reihenfolge startet. | Semester und Kurse im Plan, Prüfungen und Abgaben in Fristen, ICS als Werkzeug. Kein eigener Tab für Kalender, Semester, Prüfungen oder Statistiken. |
| Haustiere | Pflege, Tierakten in fester Reihenfolge. Das Plus legt in beiden ein Tier an. | **Heute · Tierakten** als sortierbare Basis. „Heute“ umfasst auch Überfälliges und einen kurzen Ausblick. „+ Aufgabe“ bei vorhandenen Tieren, „+ Haustier“ in Tierakten und beim Erststart. | Pflegeplan und Gesundheitsdaten am Tier, „Sitter-Info“ und „Verlauf“ als benannte Aktionen. Kein eigener Tab pro Tier, für Medikamente oder Protokoll. |

Nach [§§ 2–4 und DS-08/17](DESIGN_SYSTEM.md#4-funktionen-werkzeuge-verwaltung-und-einstellungen) verdient eine eigenständige Arbeitsaufgabe einen Tab. Das Prüfen einer Woche und das Abarbeiten von Fristen sind verschiedene Aufgaben. Fütterung, Gassi und Medikamentengabe brauchen dagegen eine gemeinsame Übergabe. Ein dritter Tab „Pflegeplan“ wäre erst sinnvoll, wenn Haushalte regelmäßig viele Routinen über mehrere Tiere hinweg planen. Heute reicht dafür die jeweilige Akte.

### Vergleich mit denselben Daten

| Aufgabe | Ist auf dem Telefon | Empfohlener Entwurf |
| --- | --- | --- |
| Am Dienstag, 29.12., die nächste volle Woche planen | [![Zwei getrennte Gruppen](docs/design/studium-haustiere-2026-12-29/study390-ist.png)](docs/design/studium-haustiere-2026-12-29/study390-ist.png) | [![Vier Fristen zusammen](docs/design/studium-haustiere-2026-12-29/study390-entwurf.png)](docs/design/studium-haustiere-2026-12-29/study390-entwurf.png) |
| Um 07:45 Uhr Lunas Morgenportion prüfen | [![Ein Tageszähler und ein weiterer Haken](docs/design/studium-haustiere-2026-12-29/pets390-ist.png)](docs/design/studium-haustiere-2026-12-29/pets390-ist.png) | [![Morgenportion mit Buchungszeit und offene Abendportion](docs/design/studium-haustiere-2026-12-29/pets390-entwurf.png)](docs/design/studium-haustiere-2026-12-29/pets390-entwurf.png) |

Auf dem Wand-Tablet sind [Fristen im Ist](docs/design/studium-haustiere-2026-12-29/study1280-ist.png) und [als Entwurf](docs/design/studium-haustiere-2026-12-29/study1280-entwurf.png) sowie [Pflege im Ist](docs/design/studium-haustiere-2026-12-29/pets1280-ist.png) und [als Entwurf](docs/design/studium-haustiere-2026-12-29/pets1280-entwurf.png) vergleichbar. Die Bilder liegen wie die übrigen Review-Aufnahmen lokal im ignorierten Ordner `docs/design/`.

**Studium.** [Tablet](docs/design/studium-haustiere-2026-12-29/study.png) und [Telefon](docs/design/studium-haustiere-2026-12-29/study390.png) zeigen um 08:15 gleichzeitig H 3 um 09:00 und die Abgabe um 12:00. Diesen Einstieg erhalten. Im Fristen-Entwurf trägt ein datierter Wochenkopf die Zusammenfassung, darunter bleibt jede genaue Uhrzeit lesbar. Ein Tipp auf die Zeile öffnet die Details, der benannte Haken schließt nur diese Frist ab. Schließen führt zur selben Woche zurück. Prozentwerte können in die Details, der Import bei Enge ins Menü.

**Haustiere.** Die Tageskarte beantwortet zuerst „Was ist schon passiert?“. Der Entwurf setzt eine bestätigte Buchung durch Lea voraus. Bestehende Zuständigkeiten dürfen nicht nachträglich als Urheber ausgegeben werden. „Abendportion“ öffnet den benannten Vorgang mit Tier, Portion und Person. „Korrigieren“ bezieht sich auf die konkrete Morgenbuchung. Nach Bestätigung oder Abbruch bleiben Tier und Listenposition erhalten. Die Tierübersicht rechts nutzt die Tablet-Breite. Mobil bleiben Tagesstatus und Tierfilter sichtbar. Rollen werden über Text, Haken und die vorhandenen Akzent- und Personentokens unterschieden. Beide Varianten verwenden den gemeinsamen Kopf und benötigen keine Geste.

### Offene Maßnahmen und Abnahme

| ID | Auslöser und Folge | Änderung und prüfbares Ziel |
| --- | --- | --- |
| ST8 · kritisch | Nur Lea nimmt teil. Der [Plan](docs/design/studium-haustiere-2026-12-29/plan-finish.png) lässt Bens Kurs bestehen. Über die [Einstellungen](docs/design/studium-haustiere-2026-12-29/settings-finish.png) verschwinden nach Bestätigung auch Bens Kurs und erledigte Frist. [Der Aufruf](src/settings/wappPlugins/PlanningMediaPlugins.tsx) übergibt keine Personen an [finishStudyTerm](src/lib/study.ts). Auch das Semester selbst hat keine eigene Zuordnung zu den Kursen. | Nur einen gemeinsamen Abschlussweg anbieten. Person, Zeitraum und betroffene Inhalte vor dem Speichern zeigen und erneut prüfen. Kein Zugriff bei leerer Auswahl. Bens Daten, ein schon vorbereitetes Folgesemester und die Fachbezeichnung offener Abgaben müssen erhalten bleiben. Auch bei deaktivierten Fristen darf nichts Unangekündigtes entfallen. |
| HT7 · kritisch | [Zwei Buchungen](docs/design/studium-haustiere-2026-12-29/twice.png) um 08:15 und 08:16 zählen als zwei Gaben. „Rückgängig“ scheitert, im [Verlauf](docs/design/studium-haustiere-2026-12-29/history.png) fehlt die Aktion. [canUndoPetCare](src/lib/pets.ts) wertet schon einen älteren Eintrag desselben Datums als Sperre. | Befristete Routine mit einzeln identifizierbaren Morgen- und Abendgaben, eindeutiger Person und Uhrzeit. Vorzeitige oder unklare zweite Buchung bewusst klären. Zehn vorgesehene Gaben an fünf Tagen, am sechsten keine. Nur die irrtümliche letzte Buchung zurücknehmen, fremde Folgeänderungen bewahren. Denselben Test per Sprache und nach Offline-Sync wiederholen. |
| ST9 · hoch | [StudyModule](src/study/StudyModule.tsx) teilt bei heute +7 und +14. Am 29.12. liegen 4./5. Januar unter „Diese Woche“, 6./7. unter „Nächste Woche“. Ab Tag 15 fehlt die Wochenstruktur. | Die vorhandene Montag–Sonntag-Woche des Plans verwenden, Überfälliges und Heute separat halten. Am 29.12. erscheint unter 4.–10. Januar genau eine Gruppe mit drei Abgaben und einer Klausur. Auch eine Ballung in der dritten Woche muss erkennbar sein. |
| HT8 · hoch | [PetsModule](src/pets/PetsModule.tsx) trennt den Zeitpunkt von der Aufgabe. Mit „Alle“ kann die zuständige Person als ausführende gespeichert werden. Mit Ben als Filter verschwindet Leas Fütterung. Das [Widget](docs/design/studium-haustiere-2026-12-29/dashsmall.png) zeigt nach der ersten Buchung weiterhin „Heute“. | Für freigegebene Tiere den gemeinsamen Tagesstatus unabhängig vom Aufgabenfilter am Tier zeigen. Zuständigkeit und Ausführung trennen. Am gemeinsamen Gerät bei unklarem Urheber nachfragen. Der Status um 07:45 muss ohne Scrollen auch im Widget eindeutig sein. |
| ST10 · hoch | [Kursserien](src/lib/study.ts) unterstützen Einzeltermine und 14-Tage-Takt, aber keine Ausnahmen innerhalb einer Serie. | „Nur diesen Termin ändern / ausfallen lassen“ und eine Pause im Plan anbieten. Bei einem ausgefallenen Termin bleiben alle Folgetermine im ursprünglichen Rhythmus, auch im Widget. |
| HT9 · hoch | [Tierakte](docs/design/studium-haustiere-2026-12-29/akte390.png) und [Sitter-Info](docs/design/studium-haustiere-2026-12-29/sitter390.png) bündeln unterschiedliche Angaben. Im Sitter-Dialog fehlen Erledigungen und Aufgabenhinweise. Allgemeine Notizen werden mit angezeigt. | Pro Tier letzte Impfung, Gewicht mit Datum, Chip, Unverträglichkeiten und Notdienst griffbereit halten. Für die Übergabe bewusst ausgewählte Hinweise und Tagesstatus mit Rückweg zur konkreten Aufgabe anbieten. Die Infoansicht allein gewährt keinen begrenzten Gastzugang. Zwei Tiere müssen ohne Offenlegung unbeteiligter Haushaltsdaten betreut werden können. |
| ST11 · mittel | Das [Kursformular](src/lib/study.ts) belegt 5 ECTS vor. Summe, Ziel und SWS beanspruchen Platz, obwohl die Persona ECTS-Kalkulation ausschließt. Fristen lassen sich als Kernaufgabe abschalten. | Keine ECTS vorausfüllen oder im Standardplan kalkulieren. Vorhandene Angaben erhalten. Plan und Fristen als Basis vorschlagen, bestehende bewusste Deaktivierungen bei einer Umstellung berücksichtigen. Keine ungewollte Veröffentlichung im Kalender. |
| HT10 · mittel | Pflege und Tierakten sind fest angeordnet. Das globale Plus eröffnet auch bei vorhandenen Tieren den Tierassistenten. | „Heute“ und „Tierakten“ über die gemeinsame Funktionsreihenfolge sortieren. Im Tageskontext eine Aufgabe für das gewählte Tier anlegen, bei „Alle“ das Tier explizit wählen. Abbruch stellt Filter und Position wieder her. |

### Einordnung nach Bewertungsmaßstab

| Bereich | Orientierung · Fokus · Einfachheit · Eigenständigkeit | Konsistenz · Raumnutzung · Interaktion · Ästhetik |
| --- | --- | --- |
| Studium | **4** klarer nächster Kurs · **4** Frist daneben · **3** ECTS und doppelter Abschluss · **4** Wochenstreifen mit Agenda | **2** wechselnder Löschumfang · **3** große mobile Abschlussknöpfe verdrängen die Woche · **4** präzise Eingabe und Rücknahme · **4** ruhiger Aufbau |
| Haustiere | **3** Tagesstatus verteilt · **2** erneuter Haken vor letzter Gabe · **4** zwei klare Bereiche · **4** Tierart und Name helfen bei der Zuordnung | **2** Widget und Pflege zeigen zu wenig Kontext · **3** Buchung unterhalb des ersten Bildschirms · **1** Korrektur der zweiten Gabe scheitert · **4** gut getrennte Karten |

**Prüfumfang.** Lokaler Produktionsbuild in Edge, fiktive Daten, Wally hell, Deutsch, 1280 × 800 und 390 × 844. Die geprüften Tabs und Hauptaktionen waren mindestens 44 × 44 px groß. Bei 360 px wich der ICS-Import ins Menü aus. [Kalender](docs/design/studium-haustiere-2026-12-29/calendar.png) und Widgets öffneten Frist bzw. Pflegeaufgabe. Ohne Teilnehmer zeigten beide Wapps die Einrichtung. Sprache nur im Code geprüft. Weitere Stile, echte Benachrichtigungen, Android, Tests mit Familien und paralleler Live-Sync bleiben offen. Die Bewertung beschreibt die heutigen Ansichten. Die Entwürfe sind keine technische Abnahme.

## Entscheidungen zum Audit vom 29. Dezember 2026

**29 von 29 Befunden entschieden.** Die ersten 20 Entscheidungen wurden einzeln getroffen. Für 21 bis 29 wurden die Empfehlungen gesammelt angenommen. Beim Kalenderkopf bleibt die Bedingung aus Punkt 7 verbindlich. Die Tabelle dokumentiert den beschlossenen Umfang. Die Änderungen sind umgesetzt. Die letzte Spalte enthält die Ergebnisse der Nachprüfung.

| Reihenfolge | Befund | Entscheidung | Nachprüfung |
| --- | --- | --- | --- |
| 1 | [DR26-01 · Diskrete Kacheln](docs/DESIGN_AUDIT_2026-12-29.md#dr26-01--die-terminkachel-verrät-medikament-und-dosis) | **A angenommen.** Bei aktivierter Diskretion in allen Vorschauen der Übersicht nur Uhrzeit, „Einnahme“ und Avatar zeigen. Medikamentenname und Dosierung auch in zugänglichen Beschriftungen ausblenden. Details bleiben in der Medikamente-Wapp sichtbar. Keine zusätzliche Einstellung. | Diskretion in der Übersicht mit zwei Präparaten geprüft. Im sichtbaren Text, in Titeln und in ARIA-Namen kam weder der Name noch die Dosis vor. Die Terminkachel zeigte „Scheduled dose“. [Ansicht](docs/design/audit-2026-12-29/nachpruefung/discreet.png) |
| 2 | [DR26-02 · Teilnehmerkreis](docs/DESIGN_AUDIT_2026-12-29.md#dr26-02--letzte-person-abwählen-erweitert-den-teilnehmerkreis) | **A angenommen.** Wird die letzte teilnehmende Person abgewählt oder gelöscht, nimmt niemand teil. Die Wapp zeigt einen Einrichtungshinweis mit direktem Zugang zu den Einstellungen. Nur die bewusste Auswahl „Alle“ erweitert den Kreis wieder auf alle. Bestehende Wapps ohne Einschränkung bleiben für alle verfügbar. Einheitlich für personenbezogene Wapps, Widgets und Kalender. | Letzte Person abgewählt und erneut geöffnet. Gespeichert war eine leere Liste, „Alle“ blieb aus. Die Wapp zeigte die [Einrichtung](docs/design/audit-2026-12-29/nachpruefung/scope-result.png). Tests decken auch das Löschen und ältere Konfigurationen ab. |
| 3 | [DR26-03 · Abhaken beim Ansichtswechsel](docs/DESIGN_AUDIT_2026-12-29.md#dr26-03--abhaken-geht-beim-schnellen-wechsel-verloren) | **A angenommen.** Abhaken appweit für Wapps und Widgets absichern, einschließlich Medikamente. Bei schnellem Wechsel und Doppeltippen genau einmal für den ursprünglichen Eintrag und die richtige Person speichern oder einen Fehler anzeigen. Sofortige Rückmeldung und Animation erhalten, bei reduzierter Bewegung ohne Verzögerung speichern. Einkaufsoberfläche unverändert lassen. | Mit Animation unmittelbar nach dem Antippen gewechselt. Erledigte Zettel stiegen von 1 auf 2, Listeneinträge im Einkauf sanken von 9 auf 8. Der Smoke-Test mit reduzierter Bewegung prüft Doppeltipp, Bestand und Rücknahme einer Einnahme. |
| 4 | [DR26-14 · Vorsorge](docs/DESIGN_AUDIT_2026-12-29.md#bedienmuster-und-zustände) | **A angenommen.** Keine Vorräte erfasst, unvollständige Bestandsaufnahme, konkrete Warnungen und erfasste Artikel ohne Warnungen unterscheiden. Bei fehlenden Einträgen „Vorräte erfassen“ anbieten und den Fortschrittsbalken für den Handlungsbedarf ausblenden. Statusfarben aus den Design-Tokens verwenden. Keine pauschale Entwarnung. | Bei 390, 768 und 1024 px öffnete „Vorräte erfassen“ den Editor. Bei leerem Bestand gab es keinen Warnbalken. Mit Demobestand erschienen drei betroffene Artikel. [Bestand](docs/design/audit-2026-12-29/nachpruefung/prepping-390.png) |
| 5 | [DR26-04 · Mein Tag](docs/DESIGN_AUDIT_2026-12-29.md#bedienbarkeit-nach-bildschirmgröße) | **A angenommen.** Bei ausreichender Breite zweispaltig bleiben. Auf schmalen und mittleren Displays eine gemeinsam scrollende Spalte mit Tagesnavigation, kompakter Zusammenfassung und Fortschrittsring, Briefing oder Abend-Check, Schnelleingabe, Aufgaben und Routinen, danach Termine und Zusatzinformationen. Keine Überlagerungen oder abgeschnittenen Bedienelemente, auch nach Drehung. | Bei 360, 768 und 844 px lag die Liste unter der Tageskarte, der Kontext unter der Liste. Bei 1280 px standen zwei Spalten nebeneinander. [Mobilansicht](docs/design/audit-2026-12-29/nachpruefung/final-myday.png) |
| 6 | [DR26-05 · Tierauswahl](docs/DESIGN_AUDIT_2026-12-29.md#bedienbarkeit-nach-bildschirmgröße) | **A angenommen.** Tierfilter mit Symbol und Name vereinheitlichen. Mindestens 44 px hohe Ziele, aktive Auswahl klar markieren und im sichtbaren Bereich halten. Bei Platzmangel horizontal wischbar, bei nur einem Tier weiterhin ausgeblendet. Farben über Design-Tokens. | Vier Filter bei 360, 768 und 1280 px mit je 44 px Außenhöhe, Tiernamen und Symbolen. [Tierauswahl](docs/design/audit-2026-12-29/nachpruefung/final-pets.png) |
| 7 | [DR26-06 · Kalenderkopf](docs/DESIGN_AUDIT_2026-12-29.md#bedienbarkeit-nach-bildschirmgröße) | **A unter Bedingung, sonst B.** Platz für den breitesten Zeitraum der Ansicht in der jeweiligen Sprache reservieren. Die verfügbare Breite entscheidet über die Variante. Beim horizontalen Blättern dürfen wechselnde Datumslängen weder die Variante wechseln noch Tasten verschieben. Auch den Platz für „Heute“ berücksichtigen. Schnelle Wechsel über Monats- und Jahresgrenzen in DE und EN testen. Falls das nicht verlässlich gelingt, auf Smartphones dauerhaft die kompakte Variante B mit Symbol und Pfeil sowie Aktualisieren im Menü verwenden. | 52 Kombinationen aus Sprache, Breite und Ansicht mit je zwölf Zeiträumen. Keine Überläufe der Überschrift und kein Versatz der Bedienelemente. Zusätzlich zehn horizontale Scrollläufe mit Jahreswechsel in der Tagesansicht. [Kalender](docs/design/audit-2026-12-29/nachpruefung/calendar-360.png) |
| 8 | [DR26-11 · Kontrast der Hauptaktionen](docs/DESIGN_AUDIT_2026-12-29.md#farbmessung) | **A angenommen.** Akzentfarben möglichst erhalten. Für Buttons, aktive Auswahlflächen und Icons zentral die besser lesbare helle oder dunkle Vordergrundfarbe anhand des tatsächlichen Kontrasts bestimmen. Nur bei Bedarf die Fläche behutsam anpassen. Verläufe separat prüfen und das Ziel von mindestens 4,5 zu 1 für alle 16 Standardkombinationen automatisiert absichern. | 16 Stilkombinationen im Browser. Der dauerhafte UI-Test misst Auswahl, Schaltfläche und 101 Punkte je Verlaufsabschnitt. Der niedrigste gemessene Vollflächenkontrast auf der Pinnwand lag bei 4,70 zu 1. |
| 9 | [DR26-30 · Individuelle Akzente und sekundäre Texte](docs/SETTINGS_AUDIT_2026-12-29.md#dr26-30--hoch--kontrast-der-farbvorlagen-und-untertitel) | **A angenommen.** Freie Farbwahl und gespeicherte Wunschfarbe erhalten. Schrift- und Symbolfarben bei jeder Auswahl automatisch anpassen. Sekundäre Texte über das zentrale Token `--muted` auf der jeweiligen Fläche auf mindestens 4,5 zu 1 bringen und die visuelle Hierarchie erhalten. Automatisierte Kontrasttests auf Farbvorlagen und individuelle Farben ausweiten. | 36 Farbvorlagen mit Modus und zwölf weitere Fälle mit Schwarz und Weiß gemessen. Niedrigste Verhältnisse 4,54 zu 1 für den Button und 5,20 zu 1 für farbigen Text auf dem Dialog. Die kleinen Untertitel erreichten mindestens 5,07 zu 1. Zusätzlich 4096 RGB-Werte im Unit-Test. |
| 10 | [DR26-21 · Kalenderformulare](docs/SETTINGS_AUDIT_2026-12-29.md#dr26-21--hoch--abo-link-und-zugangsdaten-passen-nicht-ins-formular) | **A angenommen.** Gemeinsames responsives Formularmuster etablieren. Je nach verfügbarer Innenbreite ein- oder zweispaltig anordnen. ICS, CalDAV und CardDAV ohne seitlichen Überstand oder Verschieben beim Fokussieren darstellen. Vergleichbare Formulare appweit auf denselben Fehler prüfen. | [ICS](docs/design/audit-2026-12-29/nachpruefung/set-icsfocus.png) und [DAV](docs/design/audit-2026-12-29/nachpruefung/set-dav360.png) bei 360 px vor und nach Fokus mit 318 px Inhalts- und Scrollbreite, ohne seitliche Verschiebung. DAV auch bei 390, 430, 768, 1024 und 1280 px geprüft. |
| 11 | [DR26-22 · Ungespeicherte Eingaben](docs/SETTINGS_AUDIT_2026-12-29.md#dr26-22--hoch--ein-wechsel-zur-kalenderansicht-verwirft-angefangene-abos) | **A angenommen.** In allen Einstellungsformularen Entwürfe bei Unteransichts- und Bereichswechsel sowie Drehung erhalten. Beim Schließen der Einstellungen nur für offene Eingaben „Weiter bearbeiten“ oder „Verwerfen“ anbieten. Nach erfolgreichem Speichern Entwurf zurücksetzen. Sensible Entwürfe ausschließlich während der geöffneten Sitzung im Arbeitsspeicher halten. Sofort gespeicherte Optionen ohne Rückfrage belassen. | ICS-Link und Name nach Unteransichtswechsel erhalten. Link auch nach Drehung erhalten. Fiktiver Sprachschlüssel blieb beim Wechsel und nach Abbrechen bestehen. [Verwerfen](docs/design/audit-2026-12-29/nachpruefung/final-discard.png) schloss die Sitzung. |
| 12 | [DR26-25 · Widersprüchliche Rückmeldungen](docs/SETTINGS_AUDIT_2026-12-29.md#schalter-rückmeldung-und-bedienung) | **A angenommen.** Beim erneuten Versuch die vorherige Meldung desselben Vorgangs entfernen. Fehler bis zur Bestätigung oder zum nächsten Versuch anzeigen, Erfolgsmeldungen nach kurzer Zeit ausblenden. Widersprüchliche Meldungen vermeiden. OverlayToast und Sicherheitsabfragen beibehalten. Backup-Import korrigieren und vergleichbare Abläufe appweit prüfen. | Backup mit fiktiven Daten exportiert, ungültige und danach gültige Datei gewählt, abgebrochen und erneut importiert. Die Mitgliederzahl blieb beim Abbrechen fünf und ging erst beim Import auf vier zurück. [Backup](docs/design/audit-2026-12-29/nachpruefung/set-de-backup-390.png) |
| 13 | [DR26-23 · Abhängige Einstellungen](docs/SETTINGS_AUDIT_2026-12-29.md#schalter-rückmeldung-und-bedienung) | **A angenommen.** Unteroptionen appweit erst anzeigen, wenn alle Voraussetzungen erfüllt sind. Mehrstufige Abhängigkeiten berücksichtigen und bisherige Werte beim Ausblenden erhalten. Erinnerungston und Test an Töne und Terminerinnerungen koppeln, den Test zusätzlich an den Erinnerungston. Ruhezeit und Terminansage unabhängig vom Tonschalter behandeln. Kalenderoption in Gesundheit erst bei aktiver Quelle zeigen. | Erinnerungston aus blendet den Test aus. Töne aus lässt die Ansage stehen. Terminerinnerungen aus blendet beides aus. Kalenderoption in Gesundheit bei zwei, einer, keiner und wieder einer Quelle geprüft. [Töne](docs/design/audit-2026-12-29/nachpruefung/set-de-sounds-390.png) |
| 14 | [DR26-24 · Schule, Fächer und Noten](docs/SETTINGS_AUDIT_2026-12-29.md#schalter-rückmeldung-und-bedienung) | **A angenommen.** Hauptschalter und Unteroptionen getrennt speichern. Beim Ausschalten die letzte aktive Kombination merken, beim Einschalten wiederherstellen. Ausschalten der letzten Unteroption deaktiviert auch den Hauptschalter. Bei erstmaliger Aktivierung die bisherige Standardauswahl verwenden. Den gemeinsamen Tab beibehalten. | Beide Unteroptionen aktiviert, Hauptschalter aus und wieder an. Kontakte und Noten waren wieder aktiv. Die Kombinationen und letzte Abwahl sind zusätzlich im Unit-Test erfasst. [Schule](docs/design/audit-2026-12-29/nachpruefung/set-school-before.png) |
| 15 | [DR26-16 · Dialoge in den Einstellungen](docs/DESIGN_AUDIT_2026-12-29.md#bedienmuster-und-zustände) | **A angenommen.** Verwaltung und ausdrückliche Sicherheitsbestätigungen innerhalb derselben Dialogebene anzeigen. Abbrechen und Zurück einschließlich Android-Zurück führen zum vorherigen Zustand mit erhaltener Suche, Scrollposition und Fokus. Auf alle Einstellungsbereiche anwenden. | Wapp-Verwaltung und Sicherheitsabfragen mit jeweils einem offenen nativen Dialog. Nach Escape und Schließen lag der Fokus wieder auf „Training verwalten“ und die Scrollposition blieb bei 530 px. Auch die Suche blieb nach Abbrechen erhalten. |
| 16 | [DR26-09 · Touch-Ziele in Wapps](docs/DESIGN_AUDIT_2026-12-29.md#bedienbarkeit-nach-bildschirmgröße) | **A angenommen.** Mindestens 44 × 44 px große, überschneidungsfreie Trefferflächen. Trainingspunkte als reine Positionsanzeige belassen, Navigation per Wischen und Pfeilen. Farbauswahl bei Medikamenten mit ausreichend Abstand, Essenslink in Mein Tag mindestens 44 px hoch. Minus im Einkauf optisch beibehalten, Trefferfläche vergrößern und gegen versehentliches Hinzufügen absichern. | Bei Einkaufsminus und Medikamentenfarben neun Punkte im 44-px-Bereich per Trefferprüfung kontrolliert. Trainingspunkte sind passive Elemente. [Farbauswahl](docs/design/audit-2026-12-29/nachpruefung/final-meds.png) |
| 17 | [DR26-28 · Touch-Ziele in den Einstellungen](docs/SETTINGS_AUDIT_2026-12-29.md#schalter-rückmeldung-und-bedienung) | **A angenommen.** Einheitliche Trefferflächen von mindestens 44 × 44 px für Personenauswahl, Hilfetasten und klar erkennbare Links. Bei aufklappbaren Bereichen die gesamte Kopfzeile bedienbar machen. Einfache Schalterzeilen ohne weitere Aktionen einschließlich Beschriftung vollständig antippbar machen. Pro Tipp genau einmal umschalten. | Personentasten und Links in der Größenmatrix geprüft. Ein Tipp auf die Beschriftung „Töne aktivieren“ schaltete genau einmal aus. [Personen](docs/design/audit-2026-12-29/nachpruefung/set-de-miniapp-timetable-360.png) |
| 18 | [DR26-26 · Zugängliche Zahlenfelder](docs/SETTINGS_AUDIT_2026-12-29.md#schalter-rückmeldung-und-bedienung) | **A angenommen.** Gemeinsame Stepper-Komponente für bestehende und künftige Felder korrigieren. Beschriftung, Wert und Einheit programmatisch verknüpfen, Plus und Minus eindeutig der Einstellung zuordnen. Tastaturbedienung und zugängliche Namen auf Deutsch und Englisch prüfen. Optik beibehalten. | Zahlenfelder im Zugänglichkeitsbaum für Gerät, Töne, Zyklus, Studium, Vorsorge und Spiele geprüft. Pfeil nach oben änderte die [Spielzeit](docs/design/audit-2026-12-29/nachpruefung/set-de-miniapp-games-390.png) von 30 auf 31. |
| 19 | [DR26-27 · Sichtbare Auswahl](docs/SETTINGS_AUDIT_2026-12-29.md#schalter-rückmeldung-und-bedienung) | **A angenommen.** In OptionGroup die aktive Option beim Öffnen, nach Auswahl und nach Drehung vollständig ins Sichtfeld bringen. Horizontale Verschiebung nur bei Bedarf, kein Zurückspringen beim manuellen Wischen. Vertikale Position erhalten. Dezente Randverläufe nur dort zeigen, wo weitere Optionen außerhalb des sichtbaren Bereichs liegen. | Nach Wechsel zwischen 768 und 360 px lag „60 min“ vollständig im sichtbaren Bereich. Manuelles Wischen an den Anfang blieb bei 0 px. [Auswahl](docs/design/audit-2026-12-29/nachpruefung/set-standby.png) |
| 20 | [DR26-29 · Klingelzeiten übernehmen](docs/SETTINGS_AUDIT_2026-12-29.md#schalter-rückmeldung-und-bedienung) | **A angenommen.** Unter „Klingelzeiten übernehmen von“ für jedes andere Kind eine Taste mit Avatar und Namen anbieten. Namen bei Bedarf umbrechen, Tasten auf die verfügbare Breite begrenzen und bei genügend Platz nebeneinander anordnen. Übernahme mit einem Tipp beibehalten. | Mit langen Namen und Englisch bei 360 px die [Übernahme](docs/design/audit-2026-12-29/nachpruefung/final-school.png) betätigt. Inhaltsbreite und Scrollbreite jeweils 318 px. |
| 21 | [DR26-07 · Zetteleditor im Querformat](docs/DESIGN_AUDIT_2026-12-29.md#bedienbarkeit-nach-bildschirmgröße) | **A angenommen.** Gemeinsames Dialogmuster mit Mindesthöhe für Eingaben, scrollbarem Mittelteil und erreichbaren Abschlussaktionen. Bei sehr wenig Höhe den ganzen Bildschirm nutzen. Pinnwandgestaltung erhalten, vergleichbare Editoren appweit prüfen. Den Zettel mit langen Namen bei 844 × 390 px und zusätzlich mit Bildschirmtastatur testen. | Bei [844 × 390](docs/design/audit-2026-12-29/nachpruefung/kbd390.png) und [844 × 235](docs/design/audit-2026-12-29/nachpruefung/kbd235.png) mit fokussiertem Eingabefeld und langen Namen blieben 88 px Texthöhe und 44 px hohe Aktionen erreichbar. Die kleinere Fläche simuliert die Bildschirmtastatur. |
| 22 | [DR26-19 · Karte in Abfahrten](docs/DESIGN_AUDIT_2026-12-29.md#bedienmuster-und-zustände) | Ursache der beobachteten Kartenfehler bei Größen- und Wapp-Wechsel eingrenzen und beheben. Drehen, Verlassen und erneutes Öffnen mit und ohne Verbindung prüfen. Kein unbehandelter Fehler, verständlicher Datenstand und bedienbare Ersatzansicht bei fehlenden Kartendaten. | Fehler beim Größenwechsel und Verlassen reproduziert. Frühzeitiger Kartenabbau und Rückfall auf Rasterkarten bei fehlendem Stil. Zwei Durchgänge mit blockierten Diensten und ein lokaler Teststil blieben ohne unbehandelte Ausnahme. [Ersatzansicht](docs/design/audit-2026-12-29/nachpruefung/final-departures.png) |
| 23 | [DR26-08 · Kennzahlen in Vorsorge](docs/DESIGN_AUDIT_2026-12-29.md#bedienbarkeit-nach-bildschirmgröße) | Spaltenzahl nach der verfügbaren Breite wählen. Die drei Kennzahlen dürfen untereinander rücken. „Wasservorrat“ und „Handlungsbedarf“ müssen vollständig lesbar sein, Werte und Einheiten zusammenbleiben. Bei 390, 768 und 1024 px mit leerem und gefülltem Bestand prüfen. | Bei [390](docs/design/audit-2026-12-29/nachpruefung/prepping-390.png), [768](docs/design/audit-2026-12-29/nachpruefung/prepping-768.png) und [1024 px](docs/design/audit-2026-12-29/nachpruefung/prepping-1024.png) mit und ohne Vorräte zeigten alle drei Kennzahlen und ihre Titel 0 px horizontalen Überstand. |
| 24 | [DR26-15 · Kopf in Abfahrten und Training](docs/DESIGN_AUDIT_2026-12-29.md#bedienmuster-und-zustände) | Personenwahl in Abfahrten in den gemeinsamen Kopf integrieren. Bei einer einzigen Funktion die Hauptaktion im Kopf zeigen, Nebenaktionen bei Enge ins Menü verschieben. Auch in Training die überflüssige zweite Leiste einsparen. Titel, Auswahl und Aktionen bei 360, 768 und 1280 px prüfen. | [Abfahrten](docs/design/audit-2026-12-29/nachpruefung/final-departures.png) und [Training](docs/design/audit-2026-12-29/nachpruefung/final-training.png) bei 360, 768 und 1280 px ohne zweite Aktionszeile und ohne Titelüberstand. Beide Einstellungszugänge öffneten den passenden Bereich. |
| 25 | [DR26-10 · Kartendichte](docs/DESIGN_AUDIT_2026-12-29.md#bedienbarkeit-nach-bildschirmgröße) | Putzplan, Reminder, Haustiere und Medikamentenplan nach DS-19 anpassen. Innen 16–20 px, mobil 14–16 px, zwischen Karten 14–18 px. Für Karten mit Symbol, Text und Status möglichst 340 px Breite oder mehr und höchstens drei Spalten bei 1280–1440 px. Status und Daten zusammenhalten, variable Texte gezielt umbrechen. | Kartenraster und Innenabstände in [Putzplan](docs/design/audit-2026-12-29/nachpruefung/cleaning-1280.png), [Reminder](docs/design/audit-2026-12-29/nachpruefung/reminders-1280.png), [Haustiere](docs/design/audit-2026-12-29/nachpruefung/final-pets.png) und Medikamentenplan angepasst. Die Größenmatrix zeigte keinen Seitenüberstand. |
| 26 | [DR26-12 · Wally-Uhr](docs/DESIGN_AUDIT_2026-12-29.md#farbmessung) | Wochentag mit `--accent-ink` einfarbig darstellen. In Hell und Dunkel auf der tatsächlichen Kachel mindestens 4,5 zu 1 Kontrast prüfen. | Wochentag ohne eigenen Verlauf. Auf [Wally hell](docs/design/audit-2026-12-29/nachpruefung/final-dash-light.png) 5,92 zu 1 und auf [Wally dunkel](docs/design/audit-2026-12-29/nachpruefung/final-dash-dark.png) auch am hellsten Punkt der Kachel mindestens 5,97 zu 1. |
| 27 | [DR26-13 · Farbrollen und Symbolkacheln](docs/DESIGN_AUDIT_2026-12-29.md#farbmessung) | Vorsorgefarben auf die jeweilige Illustration begrenzen. Präparate auf neutralen Kacheln zeigen, Personen über Avatare kennzeichnen. Auch für Haustiere die vorgesehenen Größen und Radien von 40/12, 48/14 oder 64/18 px verwenden. Ausnahme für Zeitfenster erhalten. Alle acht Stile in beiden Modi prüfen. | Rollen an den gemeinsamen Stilvariablen geprüft. Neutrale Präparatkacheln, getrennte Avatare, Tierkacheln mit 40 oder 48 px und Szenarien ohne farbige Seitenstreifen. Die Zeitfenster bleiben unverändert. |
| 28 | [DR26-17 · Verlauf im Putzplan](docs/DESIGN_AUDIT_2026-12-29.md#bedienmuster-und-zustände) | Nur einen Zugang zum Verlauf anbieten. Die letzten Abschlüsse und die personenbezogene Zählung dort bündeln. Aktuelle Zuständigkeit und nächster Wechsel bleiben direkt sichtbar. Mit ein- und ausgeschalteter Fairnessfunktion prüfen, beim Schließen Auswahl und Position erhalten. | Mit und ohne Fairness genau eine Verlaufstaste. Der Dialog enthielt jeweils drei Abschlüsse und eine Zählung. Rückkehr per Escape. |
| 29 | [DR26-18 · Gruppen in Ausgaben](docs/DESIGN_AUDIT_2026-12-29.md#bedienmuster-und-zustände) | Das Plus im Kopf als einzigen Einstieg zum Erstellen einer Gruppe behalten und mit „Gruppe erstellen“ zugänglich beschriften. Im leeren Bereich die doppelte Taste entfernen und den nächsten Schritt erklären. Einen Filter ohne Treffer weiterhin vom leeren Datenbestand unterscheiden. | Bei leerer Gruppenliste genau eine zugängliche Taste „Gruppe erstellen“. Das Plus öffnete das Formular. Die Meldung bei leerem Filterergebnis bleibt getrennt. |

### Empfohlene Reihenfolge für die Umsetzung

| Paket | Punkte aus der Tabelle | Gemeinsame Prüfung |
| --- | --- | --- |
| 1 · Diskretion und zuverlässige Aktionen | 1–3 | Teilnehmerkreis, Übersicht, Kalender, Wapps und Widgets gemeinsam prüfen. Schneller Wechsel, letzte Abwahl, Doppeltipp und reduzierte Bewegung. |
| 2 · Eingaben und Einstellungen | 10–15, 18, 21 | Angefangene Eingaben, abhängige Optionen, Rückwege und Rückmeldungen auch beim Drehen, Abbrechen und Wiederöffnen prüfen. |
| 3 · Vorsorge und Abfahrten | 4, 22–23 | Fehlende Angaben, bekannte Warnungen, lange Werte und ausgefallene Dienste unterscheiden. Kartenabbau und Ersatzansicht bei fehlender Verbindung prüfen. |
| 4 · Layout und Bedienung | 5–7, 16–17, 19–20, 24–25 | Kleine, mittlere und große Flächen, lange Namen, Querformat, schnelle Kalenderwechsel und Randklicks prüfen. Bei Punkt 7 gilt B, falls A beim Blättern springt. |
| 5 · Farben und Lesbarkeit | 8–9, 26–27 | Alle 16 Standardkombinationen, 36 Akzentvorlagen mit Modus und frei gewählte Farben auf den tatsächlichen Flächen messen. |
| 6 · Verlauf und Gruppen | 28–29 | Je Aktion einen eindeutigen Einstieg und den Rückweg prüfen. |

**DR26-20 ist entschieden.** „Mein Tag“ bleibt direkt in der mobilen Navigation. „Wapp hinzufügen“ ist unter „Wapps“ erreichbar. [Designreferenz](DESIGN_SYSTEM.md) und mobiler Smoke-Test sind angepasst.

### Nachprüfung der 29 Änderungen

- **Browser** · Lokaler Produktionsbuild 0.30.1 in isolierten Edge-Profilen mit fiktiven Daten. 27 Ansichten in acht Größen von 360 × 740 bis 1440 × 900 einschließlich 844 × 390. Kein horizontaler Seitenüberstand in den 216 Fällen. Die Messung erfasst den Seitenrahmen. Innere Bereiche wurden zusätzlich gezielt geprüft.
- **Einstellungen** · Alle 34 Bereiche einschließlich der drei Kalenderansichten ergeben 36 Ansichten. Acht Größen in Deutsch und vier in Englisch mit langen Namen ergeben 432 Prüfungen. Keiner der Inhaltsbereiche überstieg nach der Korrektur der Klingelzeiten seine Breite. Die Farbrunde umfasste 36 Ansichten in allen acht Stilen und beiden Modi. Die Abbildungen der Nachprüfung liegen wie die Ausgangsbilder lokal im ignorierten Verzeichnis `docs/design/audit-2026-12-29/nachpruefung/`.
- **Abnahme** · `npm.cmd run check` mit 995 Tests, `npm.cmd run build` sowie `npm.cmd run test:ui` mit vier Geräte- und Stilkombinationen und jeweils zehn Ansichten plus Einstellungen. Die breiteren Messreihen wurden separat im Browser durchgeführt. Die Auswahl der Akzentfarbe, Farbverläufe und der feste Platz für „Heute“ sind durch wiederholbare Tests im Projekt abgesichert.
- **Grenzen** · Externe Anfragen waren gesperrt. Kartendaten wurden lokal simuliert, die Android-Oberfläche über eine simulierte Gerätebrücke eingeblendet. Es gab keinen Test mit echten Konten, Live-Kartendiensten, physischer Android-Zurück-Taste oder echter Bildschirmtastatur. Die Tests der Einstellungen decken die sichtbaren Ansichten und gezielte Bedienwege ab. Sie erfassen nicht jede Kombination der Schalter.

## Prüfberichte

**Nachtrag Einstellungen · 29. Dezember 2026** · [Zehn weitere Befunde DR26-21 bis DR26-30](docs/SETTINGS_AUDIT_2026-12-29.md) · [Lokaler Vergleich aller 36 Ansichten](docs/design/audit-2026-12-29/einstellungen.html). Die Berichte unten dokumentieren den Ausgangszustand vor der Umsetzung.

**29. Dezember 2026 · [Neues Design-Audit mit Befunden, Messwerten und lokalen Bildern](docs/DESIGN_AUDIT_2026-12-29.md)** · DR26-01 bis DR26-19 und Navigationsentscheidung DR26-20. Die folgenden Fortschrittsangaben beziehen sich auf die bisherigen Einzelreviews.

**Alle 28 Einzelbereiche umgesetzt** · [Zusatzreview Sprachbutton und Sprachbox](#zusatzreview-sprachbutton-und-sprachbox) · [Konsistenzprüfung K1–K5](#bereichsübergreifende-konsistenzprüfung) · Geräteabnahme offen · Lokal auf `main` · [Arbeitsplan](#arbeitsplan) · [Alle 28 Bereiche](#reihenfolge-und-fortschritt) · Ursprünglicher Ausgangspunkt 0.16.1 auf `57f2de7`

Eine Familie soll am Wand-Tablet im Vorbeigehen erkennen, was ansteht, für wen es gilt und was sie direkt tun kann. Auf dem Smartphone muss dasselbe mit einer Hand funktionieren. Wir prüfen, ob der gemeinsame Rahmen Orientierung gibt und jede Wapp ihren eigenen Charakter behält.

Maßstab sind das [Designsystem](DESIGN_SYSTEM.md), die Tablet-Referenz und die Smartphone-Referenz. Die Bilder legen die Struktur fest. Die To-do-Pinnwand bleibt frei beweglich. Für [Einkauf](DESIGN_SYSTEM.md#ausnahme-einkauf) schützen wir den bestehenden Arbeitsablauf. Wenn eine Regel der Bedienung im Weg steht, dokumentieren wir den Konflikt und entscheiden gemeinsam über eine Anpassung.

## Arbeitsplan

**Zusatzreview [Ladebildschirm](#zusatzreview-ladebildschirm):** Variante A und L1–L5 freigegeben und umgesetzt. [Browser-Nachprüfung](#nachprüfung-ladebildschirm) abgeschlossen, Geräteabnahme offen.

**Stand 22. Dezember 2026** · 28 von 28 Bereichen umgesetzt, davon 26 im Browser nachgeprüft, Standby teilweise geprüft und Android simuliert. Die Noten beschreiben den jeweiligen Ausgangszustand.

### Erledigt

- [x] **Grundlage.** Gemeinsame [Gestaltungsregeln](DESIGN_SYSTEM.md) für Tablet und Smartphone, Farbrollen, eigenständige Wapps und die Ausnahme für den Einkauf festgelegt. Die Umstellung der 23 Wapps und der Einstellungen (`902451a`) sowie der Umbau des Wapps Store (`963177d`) sind die Grundlage der Einzelreviews.
- [x] **00 · [Globaler Rahmen](#00-globaler-rahmen).** R1–R5 umgesetzt. Personenwahl, aktive Tabs, Platz für Hauptaktionen, Tastaturfokus und Touch-Flächen nachgeprüft (`98996b7`).
- [x] **15 · [Medikamente](#15-medikamente).** M1–M4 umgesetzt. Teilnehmerkreis, Doppeltipp, Zuordnung und Auswertung geprüft. Tageskassette nach Person gruppiert, Plan und Vorrat zusammengeführt, Verlauf in den Dialog verlegt (`976817d`, `ccd4db0`).
- [x] **01 · [Dashboard](#01-dashboard).** D1–D3 umgesetzt. Widget-Inhalte im Editor gesperrt, Medikamentenfächer, WG-Zettel, Timer und To-dos überarbeitet. Seitenverwaltung, Verschieben, Neustart und Sicherung geprüft (`976817d`, `ba75bbe`).
- [x] **01 · [Feste Tablet-Matrix](#sichtbare-widgets-beim-formatwechsel).** Quer- und Hochformat mit eigenen Positionen je Rastergröße umgesetzt. Überzählige Widgets bleiben auf weiteren Bildschirmen derselben Seite erreichbar. Getrennte Anordnungen nach Drehen und Neuladen geprüft.
- [x] **13 · [WG](#nachprüfung-der-wg-tafel).** W1–W5 umgesetzt. Statuswahl, gemeinsame Zettel, Vorräte, Abmachungen, Rückgängig und Widget mit unterschiedlicher Belegung geprüft (`70588a8`).
- [x] **02 · [Wetter](#nachprüfung-wetter).** WX1–WX6 umgesetzt. Datenstand, Tageswechsel, Ortswahl, Stundenkurve, Detaildialoge und Widgets auf Tablet und Smartphone geprüft (`ef2f349`).
- [x] **03 · [To-dos](#nachprüfung-to-dos).** T1–T6 umgesetzt. Eigene Anordnungen je Person und Format, gefiltertes Löschen, Wiederöffnen, Rückgängig und vier Widgetgrößen geprüft (`7555783`).
- [x] **04 · [Müll](#nachprüfung-müll).** MU1–MU6 umgesetzt. Tageskarten, Terminübersicht, Tonnenverwaltung, Kalenderimport, Verschieben und drei Widgetgrößen nachgeprüft (`8a3865e`).
- [x] **05 · [Timer](#nachprüfung-timer).** Variante B und Widgets umgesetzt. Ablauf, Platzgrenze, Startoptionen, Bedienung und Verlauf nachgeprüft. Zusammen mit den beiden Absicherungen für Medikamente in `2a953a8`.
- [x] **06 · [Einkauf](#nachprüfung-einkauf).** E1–E5 und Widgetvariante B lokal umgesetzt und im Browser nachgeprüft. Rollenwechsel mit lokalem Adapter simuliert.
- [x] **07 · [Kalender](#nachprüfung-kalender).** K1–K6 und Variante A einschließlich „Termine“ und „Familie heute“ lokal umgesetzt und im Browser nachgeprüft.
- [x] **08 · [Geburtstage](#nachprüfung-geburtstage).** G1–G6 und Variante A mit gemeinsamem Tageskopf, Jahresausblick und beiden Widgettypen lokal umgesetzt und im Browser nachgeprüft.
- [x] **09 · [Essen](#nachprüfung-essen).** ES1–ES6 und Variante A mit Tagesfokus, Wochenleiste, Rezeptbuch, Einkaufsvorschau und drei Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **10 · [Putzplan](#nachprüfung-putzplan).** P1–P6 und Variante A mit Tagesliste, einmaliger Übergabe, geschützter Rücknahme und vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **11 · [Reminder](#nachprüfung-reminder).** RM1–RM6 und Variante A mit Fristenansicht, bestätigtem Folgedatum, gezielten Einstiegen und vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **12 · [Haustiere](#nachprüfung-haustiere).** HT1–HT6 und Variante A mit Tagesliste, geschütztem Abschluss, Tierakten und vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **14 · [Ausgaben](#nachprüfung-ausgaben).** AU1–AU6 und Variante A mit Zahlungswegen, Teilzahlungen, Taschengeld und drei Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **16 · [Gesundheit](#nachprüfung-gesundheit).** Variante A und GE1–GE6 einschließlich Kalender, persönlicher Akte und vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **17 · [Zyklus](#nachprüfung-zyklus).** Variante A und ZY1–ZY6 einschließlich Kalender, Tagesprotokoll und drei Widgetgrößen lokal umgesetzt und im Browser nachgeprüft.
- [x] **18 · [Vorsorge / Notfall](#nachprüfung-vorsorge).** Variante A und VN1–VN6 einschließlich vier Widgetgrößen lokal umgesetzt und im Browser nachgeprüft. Fachliche Prüfung der Leitfäden offen.

### Nachprüfung der Integrationen

**Geprüfter Stand** · Die sechs Commits von `8a3865e` bis einschließlich `861e460` wurden auf Auswirkungen auf die sieben bereits bearbeiteten Bereiche geprüft. Beim Abgleich waren `main` und `origin/main` identisch. Die nachfolgenden Korrekturen kommen zu diesem Stand hinzu.

| Änderung | Auswirkungen auf die bisherigen Reviews |
| --- | --- |
| `92ba9e7` · Spezifikation | Vorgaben für lokale Integrationen und Sicherungen berücksichtigt. |
| `49f8203` · Müll-Abo und Rezeptimport | Bei „Meine Tonnen“ stehen auf dem Smartphone beide ICS-Aktionen zusammen. „+ Tonne“ hat eine eigene Zeile. Enthält ein manuell aktualisiertes Abo bekannte und ungeklärte Termine, öffnet sich die Zuordnung beim ersten Versuch. Abbrechen lässt die Termine unverändert. Der Hintergrundabgleich ergänzt weiterhin nur eindeutig zugeordnete Einzeltermine. URL und Zeitpunkt des letzten Abgleichs bleiben auf dem Gerät, auch beim Einspielen älterer Sicherungen. |
| `8b88dc0` · BMP-Scan und weitere Importe | Im Medikamentenplan hatte „BMP scannen“ den Verlauf verdrängt. Beide Nebenaktionen bleiben erreichbar, bei Platzmangel im Mehr-Menü mit Text. „Verlauf“ bleibt ein Dialog. Beim Schließen bleibt „Plan & Vorrat“ aktiv. Bei mehrdeutiger Personenzuordnung erscheint vor dem Scan ein Hinweis. Bereits vorhandene Einträge werden je Person geprüft. |
| `3160f3c` · Geräteanbindungen und Benachrichtigungen | Neue Android-Einstiege und Erinnerungen bei der Geräteabnahme prüfen. Die Tablet-Matrix blieb unverändert. |
| `a466897` · WebUntis und `861e460` · Android-Korrekturen | Keine direkten Layoutänderungen an den sieben geprüften Bereichen. Native Funktionen bleiben Teil der Geräteabnahme. |

Für Rahmen, Dashboard, WG, Wetter und To-dos ergab der Vergleich keinen weiteren Layoutkonflikt. Die direkte Widget-Änderung in `8b88dc0` betrifft die noch offene Wapp Vorsorge / Notfall.

**Nachweis** · `npm.cmd run check` mit 870 Tests in 117 Dateien, `npm.cmd run build` und `npm.cmd run test:ui` bestanden. Im lokalen Edge-Build zusätzlich die Aktionen von „Plan & Vorrat“ und „Meine Tonnen“ in acht Formaten von 360 bis 1440 px geprüft. Beide Planaktionen und alle geprüften Verwaltungsaktionen waren mindestens 44 × 44 px groß. Verlauf geöffnet und zum Plan zurückgekehrt, Personenauswahl und Duplikathinweis mit Testdaten geprüft. Ein simuliertes Misch-Abo zeigte direkt die Vorschau. Nach Abbruch waren die Termine unverändert. Die vollständigen früheren Einzelreviews wurden dabei nicht wiederholt. Android-Hardware und ein echtes kommunales Abo bleiben offen.

**Medikamente · lokale Absicherung nach `16d5858`.**

- **BMP-Import.** [Der Import](src/lib/bmp.ts) überspringt Einträge mit unterschiedlichen Mengen je Tageszeit. Im Browser wurde aus einem gemischten Testplan nur der einheitliche Eintrag angelegt. Der Dialog zeigte für den übersprungenen Eintrag Name, Tageszeiten und Originalmengen zur manuellen Prüfung. Bereits importierte Pläne bleiben unverändert und müssen mit dem Original abgeglichen werden.
- **Android-Erinnerungen.** [Die Planung](src/lib/localNotifications.ts) verwendet den dauerhaften Teilnehmerkreis über [visibleMedications](src/lib/meds.ts), nicht die aktuelle Ansicht. [Die App](src/App.tsx) plant auch bei Änderung des Kreises neu. Den Wechsel vom ganzen Haushalt zu einer Person mit Testdaten geprüft. Auf Android noch nachweisen, dass die [Brücke](android/app/src/main/java/io/github/indigodev/homewally/NotificationsPlugin.java) bereits geplante Hinweise ausgeschlossener Personen entfernt und die übrigen erhält.

### Noch zu entscheiden und zu prüfen

- [x] **19 · Schule.** Variante A und SCH1–SCH7 einschließlich Widgets und „Fächer & Noten“ umgesetzt und [nachgeprüft](#nachprüfung-schule).
- [x] **20 · Training.** Variante A und TR1–TR7 einschließlich Widgets umgesetzt und [nachgeprüft](#nachprüfung-training).
- [x] **21 · Studium.** Variante A und ST1–ST7 einschließlich Widgets umgesetzt und [nachgeprüft](#nachprüfung-studium).
- [x] **22 · [Abfahrten](#22--abfahrten).** Variante A und AB1–AB7 einschließlich Widgets umgesetzt und [nachgeprüft](#nachprüfung-abfahrten).
- [x] **23 · [Spiele](#23--spiele).** Variante A und SP1–SP7 einschließlich Widgets umgesetzt und [nachgeprüft](#nachprüfung-spiele).
- [x] **24 · Standby.** A umgesetzt, vertiefte Nachprüfung separat.
- [x] **25 · Android.** A umgesetzt, Geräteabnahme separat.
- [x] **26 · [Wapps Store](#26--wapps-store).** A und WS1–WS5 mit Installationsanzeige umgesetzt.
- [x] **27 · [Einstellungen](#nachprüfung-einstellungen).** A und ES1–ES6 umgesetzt und im Browser nachgeprüft.

- [x] **Wiedereinstieg.** `16d5858` enthält die Korrekturen zu Medikamenten und Müll-Abos nach `861e460`.
- [x] **Konsistenzprüfung.** Gemeinsame Navigation, Rückwege, Dialoge und Widgets bereichsübergreifend verglichen. [K1–K5](#nachprüfung-k1k5) freigegeben, umgesetzt und lokal nachgeprüft.
- [ ] **Abnahme.** Auf dem Android-Wand-Tablet Lesbarkeit aus Armeslänge, Gestenränder, System-Zurück und Bewegungsqualität prüfen. Dashboard-Seiten wechseln, ein Medikamentenfach öffnen, zur selben Seite zurückkehren und die WG-Tafel aufrufen. Gestalterische Freigaben und endgültige Bewertungen je Bereich festhalten.

### Bereichsübergreifende Konsistenzprüfung

**Ausgangsbefund und Entwürfe.** Lokal mit synthetischen Daten: 24 Module × fünf Größen (1280×800, 1024×768, 740×360, 390×844, 360×740) und 24 × zwei Größen × acht Stile × zwei Modi (hell DE, dunkel EN). In allen 888 Messungen genau ein Kopf und ein Einstellungszugang, keine Seitenüberbreite über 2 px. Einstellungen auf Tablet und Telefon geöffnet und zur jeweiligen Wapp zurückgekehrt. Mit genau 2 und 20 aktiven Modulen jeweils letzten Eintrag und Rückweg zum Dashboard geprüft. Keine vollständige Prüfung aller Unteransichten oder externer Wapps.

**Standby:** Ohne Auswahl keine Fotos im Widget, nach Auswahl zwei Testbilder in fünf Widget-Instanzen. Reihenfolge geändert, Diashow geöffnet, mit Escape zurück, Auswahl entfernt: wieder keine Bilder. Android, Energiesparen und Aufwecken am Gerät bleiben offen.

| Priorität | Beobachtung und Risiko | Empfehlung zur Freigabe |
| --- | --- | --- |
| K1 · hoch | Minenfeld, Bildschirmschoner nach 2 Minuten, 245 Sekunden inaktiv: Bei Standardrückkehr nach 3 Minuten landet man ohne Runde auf dem Dashboard. Der automatische Wechsel umgeht den Spielschutz. | Nur für laufende und pausierte Runden den automatischen Wechsel aussetzen. Pause erhalten wie im Kontrolllauf ohne Rückkehrtimer. Kein automatisches Weiterspielen. Spielzeitlimit, Personenfilter und reguläre Rückkehr außerhalb der Runde separat prüfen. |
| K2 · hoch | Zwei Termine verdecken die Frist. Beide Bannergruppen starten bei 14 px. Im Vollbild sind selbst neue Termine nicht erreichbar, können aber bereits als gesehen gelten und nach zwei Minuten verschwinden. | Ein gemeinsamer, höhenbegrenzter Stapel, Termine zuerst. A: Frist direkt bedienbar, B: aufklappbar. A bei Platz, B bei Platzmangel. Im Standby neutralen Hinweis ohne Namen und Titel zeigen, Details erst nach Aufwecken; verdeckte Meldungen nicht still verwerfen, Ton nicht doppelt auslösen. |
| K3 · mittel | Bei 740×360 und zwei Personen ist der Stundenplan innen 70 px zu breit. | Pläne untereinander, sobald zwei nicht mehr passen. Mehr vertikales Scrollen, dafür lesbare Wochentage. |
| K4 · mittel | Bei 360 px werden Timer und englischer Putzplan gekürzt. | Dekoratives Symbol ausblenden und kurzen englischen Titel verwenden. Verlauf, Minuten und Personenwahl behalten. |
| K5 · mittel | Agenda-Datum 38 px hoch, einzelne Ganztagstermine nur 20–21 px. Auch „Mehr“, Schul- und Zeitblöcke sind interaktiv. | Agenda auf 44 px. Für dichte Raster eine Tagesliste mit großen Einzelzielen erreichbar machen, keine überlappenden Trefferflächen und keine verfälschten Zeitspannen. |

**Abgrenzung:** Die 10 px am Dashboard gehören zum Seitenhinweis. Einkauf: 30-px-Minus und 40-px-Umschalter dokumentiert, Arbeitsfläche einschließlich „Liste / Vorrat“ bleibt unverändert. Die A/B-Bilder sind lokale Vorschauen, keine Nachweise einer Umsetzung.

### Nachprüfung K1–K5

**Freigabe und Umsetzung am 22. Dezember 2026.** Größen- und Stilmatrix wiederholt: keine abgeschnittenen Titel mehr in den geprüften Startansichten, keine zusätzliche Überbreite außer dem vorgesehenen Dashboard-Seitenhinweis.

| Punkt | Ergebnis im lokalen Browser |
| --- | --- |
| K1 | Mit 0 und 3 Minuten Rückkehrzeit nach 245 Sekunden Inaktivität pausierte Runde vorgefunden. Nach bewusstem Fortsetzen waren die geöffneten Felder erhalten. Nach Rundenende wieder regulärer Dashboard-Wechsel. Spielzeitbegrenzung bleibt unabhängig. |
| K2 | Kompakt und aufgeklappt: Zwei Termine und die Frist liegen getrennt und sind einzeln bedienbar. Im Vollbild nur neutraler Hinweis für diese Meldungen. Ein dort neu eingetroffener Termin war nach 125 Sekunden und Aufwecken weiterhin vorhanden. Keine neue Ansage persönlicher Termindetails im Standby. |
| K3 | Zwei Stundenpläne bei 740 × 360 umbrechend statt 70 px Überbreite. |
| K4 | Timer mit 85 Minuten und Cleaning bei 360 px vollständig lesbar. |
| K5 | Agenda mit 44 px hohem Datum. Tageskopf und „Mehr“ öffnen die Tagesliste, dort Datum für die Zeitansicht, Termine und direkte Schulzugänge. Monatszugriff bei 1280, 740 und 360 px mit mindestens 44 × 44 px gemessen. Kleine Rastereinträge bleiben als Direktzugriff erhalten, ohne die Zeitdarstellung zu vergrößern. |

Der UI-Smoke prüft zusätzlich Rundenerhalt, Rückkehr zur Kalenderwoche und Zielgrößen der Agenda. **Offen:** physisches Android-Wand-Tablet einschließlich System-Zurück, Launcher, Energiesparen, Aufwecken und Lesbarkeit. Die Browser-Simulation ersetzt diese Abnahme nicht.

### Voranalyse der letzten acht Bereiche

Gemeinsame Prüfpfade einmal festlegen, dann je Bereich Entwurf, Freigabe, Umsetzung und Nachprüfung abschließen. Die folgenden Punkte sind Prüfaufträge aus der Code-Sichtung, noch keine bestätigten Fehler.

| Reihenfolge | Gemeinsamer Prüfpfad |
| --- | --- |
| 20 Training → 21 Studium | Personenwahl und Funktionsreihenfolge bei Einstieg aus Kalender und Widgets; protokollierte Aktivität von Plan bzw. Fristen unterscheiden. Im Studium Fokuszeit beim Wechsel prüfen. |
| 22 Abfahrten | Gleiche Uhr und Beispieldaten in Wapp und Widget. Live-Stand, Ausfall und veraltete Daten unterscheiden; aus Karte und Bearbeitung zur gewählten Route zurück. |
| 23 Spiele → 24 Standby | Auswahl, Vollbild, Unterbrechung und Rückkehr mit erhaltener Position. Laufendes Spiel, Bilderrahmen und energiesparendes Abdunkeln getrennt prüfen. |
| 26 Wapps Store → 27 Einstellungen | Vom Katalog über Vorschau und Berechtigungen zur Einrichtung und zurück. Aktivierung, personenbezogene Optionen und Entfernen mit Datenfolgen unterscheiden. |
| 25 Android zuletzt | Dieselben Übergänge mit System-Zurück, Home, Launcher und Aufwachen am Gerät nachstellen. Browserprüfung ersetzt die Geräteabnahme nicht. |

## Ablauf je Bereich

1. **Zielbild festlegen.** Wer öffnet die Wapp in welcher Situation? Welche Frage muss der erste Blick beantworten? Welche Handlung, welche hilfreiche Zusatzinformation und welches prägende Element gehören dazu?
2. **Ist-Zustand zeigen.** Echte App mit fiktiven, reproduzierbaren Daten öffnen. Zuerst dieselbe Aufgabe in Wally hell auf 1280 × 800 und 390 × 844 zeigen. Den ersten Eindruck festhalten, bevor wir einzelne Bedienelemente erklären.
3. **Aufgabe durchspielen.** Aus der Navigation und gegebenenfalls direkt aus Widget, Kalender oder Sprachsteuerung einsteigen. Personen und Funktionen wechseln, hinzufügen, bearbeiten, abschließen, abbrechen und zurückkehren. Prüfen, ob Auswahl, Position und Arbeit erhalten bleiben. Jede aktivierbare Startfunktion, Details, Verwaltung und Einstellungen einbeziehen.
4. **Bewerten und diskutieren.** Beobachtungen, Messwerte und gestalterische Urteile unterscheiden. Unter **Beibehalten**, **Optimieren**, **Überdenken**, **Potenzial** und **Übergreifend** die wichtigsten Punkte sammeln. Bei größeren offenen Entscheidungen Varianten mit gleichen Inhalten vergleichen.
5. **Entscheiden und nachprüfen.** Vereinbarte Änderungen mit Begründung festhalten, umsetzen und denselben Ablauf erneut testen. Abweichungen bewusst freigeben oder offen lassen. Gemeinsame Änderungen an den betroffenen Wapps einschließlich Einkauf gegenprüfen. Anschließend den Status aktualisieren.

### Bewertungsmaßstab

| Kriterium | Leitfrage |
| --- | --- |
| Orientierung | Verstehe ich in den ersten drei Sekunden, wo ich bin und was zählt? |
| Fokus | Sind Kern und Hauptaktion sofort erkennbar und erreichbar? |
| Einfachheit | Welche Entscheidung, Zeile oder Zwischenansicht können wir weglassen? |
| Eigenständigkeit | Welches Detail macht diese Wapp wiedererkennbar und erleichtert die Aufgabe? |
| Konsistenz | Funktionieren Personenwahl, Wechsel, Aktionen und Rückkehr wie erwartet? |
| Raumnutzung | Bleibt der Kern ohne Seitenscrollen sichtbar und ergänzt mehr Platz sinnvollen Kontext? |
| Interaktion | Sind Gesten, Alternativen, Touch-Ziele, Fokus und Rückmeldung verständlich? |
| Ästhetik | Wirkt das Ergebnis ruhig, modern, lesbar und passend zum Thema? |

**1** · Aufgabe scheitert. **2** · Deutliche Hürde. **3** · Nutzbar mit spürbarer Reibung. **4** · Ziel weitgehend erreicht. **5** · Überzeugend im geprüften Alltag. Fehlende Evidenz als „offen“ kennzeichnen. Jede Note kurz begründen. Einzelne Bedien- oder Datenschutzprobleme bleiben unabhängig von den übrigen Noten sichtbar.

### Prüfprogramm

- **Bildschirme** · 1440 × 900, 1280 × 800, 1024 × 768, Smartphone mit 360, 390 und 430 px Breite. Querformat, geringe Höhe und Wechsel bei laufender Arbeit einschließen.
- **Darstellung** · Acht Stile in Hell und Dunkel, Deutsch und Englisch, lange Texte und Namen. Stilakzent, Personen- und Kategoriefarben, echte Objektfarben und Status gemeinsam prüfen. Lesbarkeit aus Armeslänge und ohne Farberkennung beurteilen.
- **Daten** · Leer, wenige und viele Einträge, leere Trefferliste, Laden, Fehler und Offlinebetrieb, soweit relevant. Haushalt, Familie, eingeschränkter Teilnehmerkreis und vertrauliche Profile unterscheiden.
- **Bedienung** · Touch-Ziele ab 44 × 44 CSS-Pixel, Tastatur, Fokus, Gestenalternativen, reduzierte Bewegung, Rückmeldung und Zurück. PWA und Android einschließlich Systemrändern, System-Zurück und Launcher getrennt belegen.
- **Technik** · [Abnahme und Regelmatrix](DESIGN_SYSTEM.md#9-entwurf-und-abnahme) anwenden. Nach Änderungen `npm.cmd run check` und `npm.cmd run build` ausführen. Für UI-Änderungen den Browsercheck `npm.cmd run test:ui` um gezielte Bedienwege und Bildvergleiche ergänzen.

## Reihenfolge und Fortschritt

Statusfolge · **Offen → Im Review → Entschieden → Nachprüfung → Abgenommen**. Pro Bereich notieren wir Version, Belege, Bewertung, Entscheidungen, offene Punkte und Ergebnis der Nachprüfung.

| Nr. | Bereich | Schwerpunkt | Status |
| --- | --- | --- | --- |
| | **1 · Grundlagen und Referenzen** | | |
| 00 | [Globaler Rahmen](#00-globaler-rahmen) | Navigation, Kopf, Personen, Tabs, Aktionen und Abstände | Nachprüfung · Browser bestanden, Gerät offen |
| 01 | [Dashboard](#01-dashboard) | Informationshierarchie, Widgets und feste Tablet-Matrix | Nachprüfung · Browser bestanden, Gerät offen |
| 02 | [Wetter](#02-wetter) | Bewährter Charakter und Informationsdichte | [WX1–WX6 umgesetzt und nachgeprüft](#nachprüfung-wetter) |
| 03 | [To-dos](#03-to-dos) | Bewegliche Zettel, Zuständigkeiten und Übersicht | [T1–T6 umgesetzt und nachgeprüft](#nachprüfung-to-dos) |
| 04 | [Müll](#04-müll) | Plastische Tonnen, Wischen und Terminübersicht | [MU1–MU6](#nachprüfung-müll) und [ICS-Abo](#nachprüfung-der-integrationen) nachgeprüft · Gerät offen |
| 05 | [Timer](#05-timer) | Direkte Zeitwahl, laufende Timer und Verlauf auf Abruf | [TM1–TM6 nachgeprüft](#nachprüfung-timer) · Gerät offen |
| 06 | [Einkauf](#06-einkauf) | Liste und Vorrat, schnelle Bedienung im Laden | [E1–E5 und B nachgeprüft](#nachprüfung-einkauf) · Gerät offen |
| 07 | [Kalender](#07-kalender) | Zeitliche Orientierung und Personenfarben | [K1–K6 und A nachgeprüft](#nachprüfung-kalender) · Gerät offen |
| | **2 · Alltag und Haushalt** | | |
| 08 | [Geburtstage](#08-geburtstage) | Nächster Anlass und Jahresausblick | G1–G6 · A · [nachgeprüft](#nachprüfung-geburtstage) |
| 09 | [Essen](#09-essen) | Wochenplanung, Rezepte und Einkauf | ES1–ES6 · A · [nachgeprüft](#nachprüfung-essen) |
| 10 | [Putzplan](#10-putzplan) | Zuständigkeiten und Rotation | P1–P6 · A · [nachgeprüft](#nachprüfung-putzplan) |
| 11 | [Reminder](#11-reminder) | Fristen und erkennbare Objekte | [Nachprüfung](#nachprüfung-reminder) · RM1–RM6 im Browser geprüft |
| 12 | [Haustiere](#12-haustiere) | Individueller Charakter und Pflegeaufgaben | HT1–HT6 · A · [nachgeprüft](#nachprüfung-haustiere) |
| 13 | [WG](#13-wg) | Anwesenheit und Mitteilungen | [Nachprüfung](#nachprüfung-der-wg-tafel) · W1–W5 im Browser geprüft |
| 14 | [Ausgaben](#14-ausgaben) | Gemeinsamer Stand und finanzielle Zusammenhänge | AU1–AU6 · A · [nachgeprüft](#nachprüfung-ausgaben) |
| | **3 · Persönliche und sensible Bereiche** | | |
| 15 | [Medikamente](#15-medikamente) | Eindeutige nächste Einnahme und Tagesstruktur | [BMP-Mengen und Teilnehmerkreis abgesichert](#nachprüfung-der-integrationen) · Gerät offen |
| 16 | [Gesundheit](#16-gesundheit) | Diskretion und persönliche Akte | GE1–GE6 · A · [nachgeprüft](#nachprüfung-gesundheit) |
| 17 | [Zyklus](#17-zyklus) | Privatsphäre und zeitliche Darstellung | ZY1–ZY6 · A · [nachgeprüft](#nachprüfung-zyklus) |
| 18 | [Vorsorge / Notfall](#18-vorsorge--notfall) | Handlungsfähiges Cockpit und schneller Zugriff | VN1–VN6 · A · [nachgeprüft](#nachprüfung-vorsorge) |
| | **4 · Planung und persönliche Entwicklung** | | |
| 19 | [Schule](#19--schule) | Stundenplan, Zusatzfunktionen und Widgets | SCH1–SCH7 · A · [nachgeprüft](#nachprüfung-schule) |
| 20 | [Training](#20--training) | Direkter Einstieg und Motivation | TR1–TR7 · A · [nachgeprüft](#nachprüfung-training) |
| 21 | [Studium](#21--studium) | Veranstaltungen, Fristen und Fortschritt | ST1–ST7 · A · [nachgeprüft](#nachprüfung-studium) |
| 22 | [Abfahrten](#22--abfahrten) | Nächste Verbindung und Zeit zum Aufbrechen | AB1–AB7 · A · [nachgeprüft](#nachprüfung-abfahrten) |
| | **5 · Sonderfälle** | | |
| 23 | [Spiele](#23--spiele) | Auswahl, Spielstart und Übergang ins Spiel | SP1–SP7 · A umgesetzt · [nachgeprüft](#nachprüfung-spiele) |
| 24 | [Standby](#24--standby) | Atmosphäre, Vollbild und Rückkehr | A umgesetzt · Teilprüfung |
| 25 | [Android](#25--android) | Launcher und Gerätebedienung | A umgesetzt · lokal simuliert |
| 26 | [Wapps Store](#26--wapps-store) | Entdecken, Ausprobieren und Verwalten | A umgesetzt · nachgeprüft |
| 27 | [Einstellungen](#27--einstellungen) | Verständlichkeit und schrittweise Freigabe von Optionen | A umgesetzt · [nachgeprüft](#nachprüfung-einstellungen) |

Nach Phase 1 prüfen wir gemeinsam, welche wiederkehrenden Befunde den Rahmen betreffen. Am Ende wiederholen wir die wichtigsten Wapp-Wechsel und vergleichen die freigegebenen Ansichten mit denselben Daten.

## 00 Globaler Rahmen

**Nachprüfung · R1 bis R5 im Browser bestanden.** [Entscheidungen und aktuelle Aufnahmen](#entscheidungen-und-nachprüfung) stehen am Ende. Die folgenden Befunde und Noten dokumentieren den Ausgangspunkt aus dem lokalen Produktionsbuild 0.16.1 in Edge mit der fiktiven Familie Mia, Ben, Lina und Finn.

**Zielbild.** Ich sehe sofort, welche Wapp geöffnet ist, für wen die Ansicht gilt und was ich als Nächstes tun kann. Wenn ich zur nächsten Wapp wechsle, bleibt mein Familienkontext erhalten. Private Inhalte öffne ich bewusst. Die Bedienung lässt dem eigentlichen Inhalt möglichst viel Platz.

**Erstes Urteil.** Der Rahmen trägt. Auf dem Tablet sind drei Entscheidungen sehr gut zu unterscheiden. Grün zeigt Finn, die neutrale Erhebung zeigt „Offen“ und der Stilakzent führt zu „Neuer Zettel“. Auf dem Handy funktioniert die gleiche Aufteilung, solange die zweite Zeile genug Platz hat. Der größte Gewinn liegt jetzt darin, bei Enge konsequent zu entscheiden, was sichtbar bleiben muss.

### Direktvergleich

**Tablet · 1280 × 800 · Wally hell**

**Smartphone · Wally hell** · Links Finn nach direktem Einstieg bei 390 px, mittig der aktive Tab „Erledigt“ bei 360 px, rechts der Kalender mit langem Namen bei 360 px.

### Beibehalten

- **Feste Orientierung.** Auf dem Tablet bleiben Übersicht, Kalender und Store-Plus an ihrem Platz, während die mittlere Liste mit 20 Wapps scrollt. Auf dem Smartphone bleiben alle vier Web-Ziele in einer Zeile. Die Auswahl von unten wächst sinnvoll von zwei auf zwanzig Wapps. Das letzte Ziel ist erreichbar.
- **Person und Funktion bleiben unterscheidbar.** Der Wechsel zu „Erledigt“ behält Lina und Finn. Die Auswahl ist auch nach einem Abstecher in den gemeinsamen Einkauf wieder da. Bei acht langen Namen wechselt der Tablet-Kopf bei 1024 px ins Menü. Die Mehrfachauswahl ist dort über eigene Tasten möglich. Aurora dunkel zeigt das Menü auf einer deckenden Fläche.
- **Passender Personenbezug.** Einkauf, Müll und Timer kommen ohne Filter aus. Bei Medikamente zeigt das Menü nur die beiden freigegebenen Personen. Gesundheit wartet auf eine bewusste Profilwahl.
- **Hauptaktion am richtigen Ort.** Bei To-dos öffnet das obere Plus einen neuen Zettel und das untere den Store. Die zugänglichen Namen unterscheiden beide Aktionen. Der Timer hält „Verlauf“ im Kopf und „Timer starten“ direkt an der Zeitwahl. Dieses Beispiel zeigt, wie der Rahmen unterschiedliche Arbeitsweisen zulässt.

### Überdenken und optimieren

Die Befunde aus dem ersten Durchgang sind nach ihrer Auswirkung auf die Bedienung geordnet.

| Befund | Beobachtung und Auswirkung | Vorschlag und Kriterium für die Nachprüfung |
| --- | --- | --- |
| R1 · Aktiver Tab verschwindet | Im Müllkalender bei 1280 px „Meine Tonnen“ wählen, auf 390 px wechseln. Der aktive Tab liegt komplett rechts außerhalb des sichtbaren Ausschnitts. Die Ansicht zeigt keine aktive Markierung mehr. | Bei Größenänderung, Funktionswechsel und verändertem Platz für Aktionen den ausgewählten Tab vollständig ins Sichtfeld rücken. Andere Bereiche dürfen dabei nicht mitscrollen. |
| R2 · Kopf wird zu eng | Bei 360 px und „Maximilian-Jonathan“ beginnt das Kalendermenü 26 px links außerhalb des Bildschirms. Die ersten Avatare sind abgeschnitten. Vom Wochenzeitraum bleibt „21. …“. Bereits mit Finn fehlt der Monat. | Menü an den Bildschirmrändern begrenzen. Den Personennamen früher auf Avatar und kurze Beschriftung verdichten. Einen kompakten, verständlichen Zeitraum erhalten. Bei 360 px bleiben Datum, Avatar, vollständiger Name im Menü und Auswahl erreichbar. |
| R3 · Nebenaktionen verdrängen Funktionen | Bei 360 px mit „Aufräumen“ fehlt ein Teil von „Erledigt“. Nach dem Wechsel nimmt „Alle entfernen“ dem aktiven Tab weitere Breite. Von dessen 99 px fehlen 23 px. Die rote Sammelaktion zieht viel Aufmerksamkeit auf sich. | Bei Platzmangel zuerst seltene Nebenaktionen in ein lokales Menü „Weitere Aktionen“ verschieben. Auch bei zwei Tabs sollen beide Bezeichnungen und das Plus sichtbar bleiben. Bei vielen Funktionen nur die Tabs horizontal scrollen lassen und den Überlauf erkennbar machen. |
| R4 · Wapp-Auswahl verliert den Fokus | Bei geöffneter Wapp-Auswahl führt die Tab-Taste zum Personenknopf hinter der Auswahl. Escape stellt den Fokus korrekt wieder her. Nach 390 → 1024 → 390 px erscheint die zuvor offene Auswahl erneut. | Beim Öffnen Fokus in die Auswahl setzen und dort halten. Beim Wechsel zur Seitenleiste schließen. Beim Abbrechen wieder „Wapps“ fokussieren. Durch Tab und Umschalt+Tab darf kein Element im Hintergrund erreichbar sein. |
| R5 · Berührungsflächen | In der Tablet-Ansicht von To-dos sind die Personensegmente 38 px und die Tabs 40 px hoch. Der Schließen-Knopf der mobilen Wapp-Auswahl misst 40 × 40 px. Alle drei unterschreiten DS-11. | Mindestens 44 × 44 px bedienbare Fläche, möglichst innerhalb des bestehenden Innenabstands. Danach erneut prüfen, wo die Leiste ins Menü wechselt. |

**Potenzial.** Bei 390 px maß das Haus-SVG im Wally-Stil 16 × 16 px in einer 76 × 46 px großen Taste. Die mobile Referenz legte größere Symbole bei gleicher Leistenhöhe nahe.

**Für das To-do-Review vormerken.** Bei direktem Einstieg auf dem Handy sind beide Zettel von Finn sichtbar. Nach dem Verkleinern der Tablet-Ansicht liegt der zweite zunächst außerhalb des Ausschnitts. Bei Nr. 03 prüfen, wie die Pinnwand weitere Zettel erkennbar macht und gleichzeitig selbst gewählte Positionen schützt.

### Vorläufige Bewertung

| Kriterium | Note | Begründung |
| --- | --- | --- |
| Orientierung | 4/5 | Feste Ziele und klarer Titel. Der unsichtbare aktive Tab kostet beim Formatwechsel Orientierung. |
| Fokus | 4/5 | Die Hauptaktion ist meist eindeutig. „Alle entfernen“ konkurriert auf dem Handy mit ihr. |
| Einfachheit | 4/5 | Der Rahmen lässt unnötige Personenfilter weg. Seltene Werkzeuge nehmen mobil zu viel Platz ein. |
| Eigenständigkeit | 4/5 | Pinnwand und Timer behalten ihre eigene Mechanik. Die einzelnen Wapps bewerten wir separat. |
| Konsistenz | 4/5 | Der Wechsel zwischen Familie, Haushalt und vertraulicher Ansicht ist nachvollziehbar. |
| Raumnutzung | 3/5 | Gute Tablet-Aufteilung. Kalenderkopf und Funktionszeile sind mobil bei Enge zu wenig anpassungsfähig. |
| Interaktion | 3/5 | Direkte Auswahl und Rückkehr funktionieren weitgehend. Fokusführung und Berührungsflächen brauchen Korrekturen. |
| Ästhetik | 4/5 | Personenfüllung, neutraler Tab und Akzent bilden eine ruhige Hierarchie. Die mobilen Navigationssymbole wirken klein. |

### Prüfumfang vor der Korrektur

- **Browser** · Tablet 1440 × 900, 1280 × 800 und 1024 × 768, geringe Höhe 844 × 390, Smartphone 360 × 740, 390 × 844 und 430 × 932. Zusätzlich Übergang bei 640 px. Die To-do-Geometrie wurde für 360, 390, 430 und 1280 px mit allen acht Stilattributen in Hell und Dunkel gemessen. Keine horizontale Überbreite der mobilen Navigationsleiste. Die zu niedrigen Personensegmente und Tabs traten bei 1280 px in allen 16 Kombinationen auf.
- **Bedienwege** · Dashboard, Kalender, To-dos, Einkauf, Timer und Medikamente in vier Kombinationen geöffnet. Wally hell auf Tablet und Smartphone, Aurora dunkel auf Tablet und Minimum dunkel auf Smartphone. Alle 24 Zielansichten über die jeweils aktive Wapp bestätigt, ohne horizontale Überbreite des Dokuments. Die Einstellungen öffneten sich jeweils deckend. Zusätzliche Stichproben bei Müll und Gesundheit, englische To-do-Oberfläche bei 360 px.
- **Übergreifend** · Der ursprüngliche Projektlauf `npm.cmd run test:ui` endete zweimal beim Edge-Start. Die obigen Befunde stammen aus separaten Playwright-Läufen. Im damaligen Prüfskript fehlten die mobilen Ziele. Fehlgeschlagene Wechsel wurden übersprungen und nur Höhen unter 42 px gemeldet.
- **Offen** · Physischer Wand-Tablet-Test aus Armeslänge, Android mit fünftem Ziel, System-Zurück und Gestenrändern, weitere Sprach- und Kontrastfälle sowie Bewegungsqualität bei aktivierten Animationen. Die Browserläufe nutzten reduzierte Bewegung. Aufnahmen und Messungen sind keine vollständige Geräteabnahme.

### Entscheidungen und Nachprüfung

1. **Rahmen beibehalten.** Auf dem Tablet bleiben die integrierte Personenleiste mit Personenfüllung und der neutral erhabene Tab. Auf dem Smartphone bleiben Personenmenü, Unterstreichung und feste untere Navigation.
2. **Platz priorisieren.** Bei Enge wandern Nebenaktionen in „Weitere Aktionen“. Tabs und Hauptaktion behalten ihren Platz. Eine laufende Suche bleibt sichtbar. Im leeren Müllkalender genügt der Import im Einstieg.
3. **Gemeinsam korrigieren und nachprüfen.** Die Regeln stehen im [Designsystem](DESIGN_SYSTEM.md#2-aufbau-und-orientierung). Der Browserlauf prüft den gemeinsamen Rahmen vor den Einzelreviews.

| Befund | Nachprüfung im lokalen Build |
| --- | --- |
| R1 | Meine Tonnen bleibt nach 1280 → 390 px vollständig sichtbar. Die Leiste kann weiterhin von Hand gescrollt werden. Der aktive Tab ragt um 0 px aus dem Ausschnitt. |
| R2 | Bei 360 px bleiben Tagesspanne, Monat und Jahr lesbar. Das Menü beginnt 12 px vom linken Rand entfernt. „Maximilian-Jonathan“ ist vollständig lesbar und als Auswahl zugänglich. |
| R3 | „Offen · 2“ und „Erledigt · 1“ passen mit dem Plus bei 360 px. „Aufräumen“ und „Alle entfernen“ öffnen sich über „…“. Der Abbruch der Löschbestätigung erhält den Zettel. |
| R4 | In der Wapp-Auswahl läuft der Fokus vom Schließen-Knopf rückwärts zur letzten Kachel und vorwärts zurück. Escape fokussiert „Wapps“. Nach 390 → 1024 → 390 px bleibt die Auswahl geschlossen. |
| R5 | Personensegmente und Tabs sind auf dem Tablet 44 px hoch. Der Schließen-Knopf misst 44 × 44 px. Die SVG-Symbole unten messen 22 × 22 px. Die Leiste bleibt ohne zusätzlichen Systemrand 63 px hoch. |

**Prüfprotokoll.** Der [UI-Test](scripts/ui-smoke.mjs) startet mit isolierten Beispieldaten, prüft das erreichte Ziel und beide Maße der Touch-Flächen. Vier Kombinationen mit je sieben Ansichten und den Einstellungen bestanden. Die separate To-do-Messung mit 360, 390, 430 und 1280 px ergab in allen 64 Kombinationen aus Breite, Stil und Modus vollständig sichtbare Tabs und keine Überbreite der Navigation. Bei 1024 px und acht langen Namen wechselt der Kopf weiterhin ins Menü. Bei aktivierter Bewegung blieben die Mehrfachauswahl beim Tabwechsel und die beiden Plus-Aktionen korrekt. Im Einkauf funktionierten Vorrat, Mengenänderung, Vollbild und Abhaken bei 360 und 1280 px.

**Abnahme am Gerät bleibt offen.** Die fünf Android-Ziele passten in der Browsersimulation bei 360 px in allen acht Stilen. Das simulierte Zurück-Ereignis schloss die Auswahl im Kalender. Gestenränder, Lesbarkeit aus Armeslänge und Bewegungsqualität auf einem echten Wand-Tablet sind noch zu prüfen. Die Aufnahmen dokumentieren die Nachprüfung. Die gestalterische Freigabe und die endgültigen Noten bleiben offen. Die Pinnwandpositionen gehören in Review 03.

## Erste gemeinsame Prüfrunde

**Ausgangsbefunde auf `98996b7`.** Medikamente und WG wurden vorgezogen. Die Nummern im Plan bleiben stabil. Den aktuellen Stand der Entscheidungen und Nachprüfungen zeigt der [Arbeitsplan](#arbeitsplan).

### Vergleichsdaten und Prüfumfang

Lokaler Produktionsbuild in Edge, fiktive Familie, Montag, 21. Dezember 2026 um 11:40 Uhr. Die Hauptbilder zeigen Wally hell. Die Tablet- und Handyaufnahmen lassen sich jeweils in voller Größe öffnen.

- **Dashboard** · Für den direkten Vergleich acht Widgets in dieser Reihenfolge verwenden. Uhr, Medikamente und WG jeweils 2 × 1, Termine 2 × 2, To-dos und Einkauf jeweils 1 × 2, Familie und Timer jeweils 2 × 1. Das Standardraster ohne eingerichteten Wetterort wurde getrennt betrachtet.
- **Medikamente** · Mia und Ben nehmen teil. Morgens ist Mias Eintrag bestätigt. Offen sind Bens Augentropfen um 12:30 Uhr, Mias Magnesium mit knappem Vorrat um 18:30 Uhr und Bens Abendkapsel um 21:30 Uhr. Hinzu kommen ein Bedarfseintrag und bewusst ein Testfall für Lina außerhalb des Teilnehmerkreises. Im Testdatensatz heißt dieser „Test außerhalb“. Die Wapp zählt folgerichtig vier geplante Einnahmen für Mia und Ben.
- **WG** · Mia, Ben und Lina nehmen teil. Finn gehört zum Haushalt, aber nicht zur WG. Drei verschiedene Status, zwei Zettel, davon einer angepinnt, vier Vorräte, davon zwei knapp, und eine Regel. Zusätzlich ein frischer Start ohne Status und ein Durchlauf mit 17 Zetteln.
- **Messung** · Für jeden Bereich sieben Formate von 360 × 740 bis 1440 × 900 einschließlich 844 × 390, acht Stile, Hell und Dunkel. Das ergibt 336 Geometrieprüfungen. Kein Dokument war breiter als der Bildschirm. Innerhalb der WG-Tafel gab es trotzdem horizontalen Überlauf. Die Bewertungen beziehen sich auf die getesteten Aufgaben, nicht auf eine vollständige Freigabe aller Kombinationen.
- **Grenzen** · Die Testprofile hatten keine externen Datenverbindungen. Einzelne englische Ansichten, leere und umfangreiche Daten, Wechsel der Ausrichtung und reduzierte Bewegung wurden geprüft. Offen bleiben echte Android-Hardware, Betrachtungsabstand, Sprachsteuerung, Synchronisation, vollständiger Offline-Neustart und systematische Kontrastprüfung.

## 01 Dashboard

**Zielbild.** Im Vorbeigehen erkenne ich die nächste Aufgabe und die betroffene Person. Von der Übersicht komme ich direkt zur richtigen Stelle. Beim Anordnen der Widgets bleiben die Inhalte unverändert.

**Beibehalten.** Der ruhige Aufbau trägt. Bei 1280 × 800 und 1440 × 900 passt das Vergleichsraster ohne Scrollen. Mobil bleiben Uhr, Medikamente und WG auf den ersten Blick sichtbar. Die Köpfe führen in die richtigen Wapps. Beide Wapps bieten vier Größen in der Galerie. Vergrößern des Medikamentenwidgets, Tausch von Uhr und WG, Formatwechsel und Hinzufügen eines neunten Widgets gelangen.

**Überdenken.** Der dringendste Fehler steckt im Übergang zur Wapp. Das Widget zeigt **1/5**, die Wapp **1/4**. Die kleinere Zahl ist hier richtig. Der Eintrag von Lina erscheint außerdem bei den Terminen und im Kalender. Die konkreten Prüfungen stehen unter [M1](#15-medikamente).

| Befund | Empfehlung und Nachprüfung |
| --- | --- |
| D1 · Im Bearbeitungsmodus mit Tab bis zur ersten Medikamentenzeile gehen und Enter drücken. Das Protokoll wächst von einer auf zwei Einnahmen. Die Sperre per `pointer-events` erfasst die Tastatur nicht. | Widget-Inhalt während der Bearbeitung über `inert` sperren. Entfernen, Größe und Anordnung bleiben erreichbar. Tastatur und Touch dürfen dabei keine Fachdaten ändern. |
| D2 · Im Größenvergleich bleiben in der 1 × 2-Kachel bei 1280 px nur 5 px pro Medikamentenname. In 2 × 1 werden bei 390 und 1280 px alle drei angezeigten Namen gekürzt. | Die schmale Kachel nach der verfügbaren Breite aufbauen. Eine nächste Einnahme mit Name, Person und Zeit, darunter die Anzahl weiterer Einträge. Keine Aktion an einem unlesbaren Namen. Die große Variante darf mehrere Zeilen zeigen. |
| D3 · Im mobilen Editor rutscht „Fertig“ allein in die nächste Zeile. Entfernen misst 30 × 30 px, die Größenwahl ist 34 px hoch. Der gefüllten WG-Kachel fehlt ein fokussierbarer Einstieg. | „Widget“ und „Fertig“ zusammenhalten, Zurücksetzen nachrangig anbieten. Mindestens 44 × 44 px und per Tab erreichbare, benannte Wapp-Einstiege vorsehen. |

**Potenzial.** Bei 1024 × 768 braucht dasselbe Raster rund 460 px zusätzlichen Scrollweg. Ein knapper Hinweis auf weitere Widgets am unteren Rand wäre hilfreicher als eine starre Verkleinerung aller Inhalte. Im Standardraster lassen sich die beiden identischen Aufforderungen zum Einrichten des Wetterorts zusammenfassen.

**Entscheidungsvorschlag.** Raster und freie Anordnung erhalten. Die Medikamentenkachel führt zur passenden Einnahme. Erst in der Wapp wird sie bestätigt. Das WG-Widget zeigt die wichtigste Nachricht und öffnet die Tafel.

### Gestalterische Nachprüfung des Dashboards

**Stand vor der festen Matrix.** Bei der ersten Umsetzung der Dashboard-Seiten konnten hohe Widgets über die Bildschirmkante reichen. Die folgenden Bilder dokumentieren diesen Zwischenstand. Der [Formatvergleich](#sichtbare-widgets-beim-formatwechsel) zeigt das Ergebnis nach der Umstellung.

- **D2 · Größen und Wiedererkennung.** Die vier Größen von Medikamenten und WG zeigen unterschiedliche Ausschnitte. Bei Medikamenten steht die nächste offene Einnahme im Mittelpunkt. Die schmale Variante stellt Namen unter Person und Uhrzeit. Die breiten Varianten übernehmen die vier Fächer der Tageskassette. Ein Tipp auf ein belegtes Fach öffnet den passenden Tagesabschnitt ohne Buchung. WG übernimmt die Zettelfarbe und priorisiert die angeheftete Nachricht. Timer und hohe To-do-Kachel zeigen Ring und Zettel.
- **D3 · Bearbeitung.** Im mobilen Editor bleiben „Widget“ und „Fertig“ zusammen. Entfernen und Größenmenü haben eigene 44 px große Bedienflächen unter der Vorschau. Die Verwaltung liegt unter „…“. Bei nur einer Seite entfällt die Reiterleiste.
- **Seiten und Platz.** Das vorhandene Raster bleibt die erste Seite. Weitere Seiten lassen sich frei benennen und sortieren. Im Größenmenü kann ein Widget die Seite wechseln. Die Anordnung auf der Zielseite bleibt unabhängig. Wenn weitere Kacheln unter dem sichtbaren Bereich liegen, erscheint am unteren Rand ein Pfeil. Pro Seite fragt nur ein Wetterwidget nach einem fehlenden Ort.
- **Lokale Browserprüfung mit Testdaten.** Bei 360, 390, 1024, 1280 und 1440 px in allen acht Stilen, jeweils hell und dunkel, lagen die geprüften Medikamentenzeilen, Fächer, WG-Nachrichten und Personenleisten innerhalb ihrer Kacheln. Bei 390 und 1280 px wurden Seiten angelegt, gewechselt, umbenannt, umsortiert und gelöscht, Widgets verschoben und die Startseite nach Neuladen geprüft. Größenmenü zusätzlich per Tastatur geprüft.

### Sichtbare Widgets beim Formatwechsel

**Nach der Umstellung.** Das [Raster](src/dashboard/geometry.ts) zeigt am Tablet nur vollständige Widgets. Die acht Vergleichswidgets passen bei 1024 × 768, 1280 × 800 und 1440 × 900 in sechs Spalten und drei Zeilen. Bei 768 × 1024 stehen vier Spalten und fünf Zeilen zur Verfügung. In allen vier Fällen beträgt der vertikale Scrollweg 0 px, auch mit sichtbaren Seitenreitern. Bei 390 × 844 bleibt der Scrollweg wie zuvor.

**Bedienprobe.** Uhr und Medikamente im Querformat getauscht, im Hochformat Uhr und WG. Beide Varianten blieben nach erneutem Drehen und Neuladen erhalten. Mit 16 Widgets waren per Wischgeste alle Kacheln auf zwei Bildschirmen derselben Seite erreichbar. Im Editor funktionierten die Pfeile. Bei 390 px erschienen dieselben Widgets in einem durchgehend scrollbaren Raster.

**Vorheriger Stand zum Vergleich**

Messung zu `ba75bbe` in Edge mit dem unveränderten [Vergleichsraster](#vergleichsdaten-und-prüfumfang) aus acht Widgets in Wally hell. Im zweiten Durchgang kam eine leere Seite hinzu. Die Reiter sind dann sichtbar, alle acht Widgets bleiben auf der ersten Seite. Die Maße geben CSS-Pixel an.

| Bildschirm | Spalten | Zeilenhöhe bei einer Seite | Ganz / teilweise sichtbar | Scrollweg bei einer Seite | Scrollweg mit Reitern |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1280 × 800 | 6 | 170 | 8 / 0 | 0 | 0 |
| 1024 × 768 | 4 | 219 | 4 / 2 | 461 | 411 |
| 768 × 1024 | 4 | 146 | 8 / 0 | 0 | 0 |
| 390 × 844 | 2 | 159 | 3 / 1 | 830 | 901 |

Die Zahl der ganz und teilweise sichtbaren Widgets blieb in beiden Durchgängen gleich. Bei 1024 × 768 benötigten die acht Widgets fünf Rasterzeilen. Drei passten auf den Bildschirm. Zwei hohe Widgets reichten über die dritte Zeile hinaus.

## 15 Medikamente

**Zielbild.** Für wen steht was in welcher Menge und zu welcher Uhrzeit an? Eine bewusste Bestätigung darf genau den sichtbaren Eintrag verändern.

**Beibehalten.** Die Tageskassette übersetzt die vertraute Bewegung des Öffnens gut ins Digitale. Der Fachwechsel allein ließ Protokoll und Vorrat unverändert. Eine einzelne Bestätigung reduzierte den Testvorrat von 16 auf 15. „Rückgängig“ stellte Protokoll und Vorrat wieder her. Zukünftige Einträge im Tageskarussell waren gesperrt. Der Verlauf ließ sich auch als erste Funktion öffnen.

### Vor der gestalterischen Freigabe klären

| Befund und Reproduktion | Vorschlag und Abnahmekriterium |
| --- | --- |
| **M1 · Teilnehmerkreis.** Bei „Alle“ mit den Teilnehmern Mia und Ben zeigt das [Widget](src/dashboard/widgets/MedsWidget.tsx) auch Linas Eintrag. Ein Tipp auf dessen Zeile erzeugte einen Protokolleintrag und senkte den Vorrat von 10 auf 9. Der [Kalender](src/lib/meds.ts) zeigt den ausgeschlossenen Testeintrag ebenfalls. | Den zulässigen Kreis zentral bestimmen und vor Anzeige und Änderung prüfen. Dasselbe Szenario muss in Widget, Terminvorschau, Kalender und Wapp ohne Linas Eintrag auskommen. Gerätezuordnung und eingeschränkte Auswahl gesondert testen. |
| **M2 · Zwei Bestätigungen.** Frisch öffnen, ohne ein Fach zu wählen. Zweimal an derselben Stelle auf „Einnahme bestätigen“ tippen, mit rund 190 ms Pause. Bei 1280 und 390 px wechselte die Schaltfläche nach Bens Eintrag sofort zu Mia. Beide waren anschließend bestätigt. Der Hinweis bezog sich nur auf die letzte Änderung. | Das bestätigte Fach stabil stehen lassen. Die nächste Einnahme erst nach gezielter Auswahl aktivieren. Auch ein schneller Doppeltipp darf nur den ursprünglich sichtbaren Eintrag verändern. Eine reine Zeitverzögerung reicht dafür nicht. |
| **M3 · Neuer Eintrag verschwindet.** Mit zwei Teilnehmern, ohne Medikamente und mit „Alle“ starten. Im Editor die Vorgabe „Keine bestimmte Person“ belassen und täglich morgens speichern. Im Speicher liegt ein Eintrag, in Plan und Tagesansicht erscheint keiner. | Bei einem eingeschränkten Teilnehmerkreis vor dem Speichern eine gültige Person verlangen oder eine ausdrücklich sichtbare gemeinsame Zuordnung anbieten. Bereits unzugeordnete Einträge in der Verwaltung auffindbar machen. |
| **M4 · Rückwirkende Bewertung.** Heute einen täglichen Eintrag für Ben anlegen und die einzige Einnahme bestätigen. Die Anzeige meldet 1/1 und zugleich 7 %. Die Berechnung in [adherenceSummary](src/lib/meds.ts) wendet den heutigen Plan auf alle 14 Tage an. | Nur tatsächlich geplante Zeiträume auswerten. Vor dem Startdatum und vor dem Fälligkeitstermin keine Versäumnisse zählen. Fehlt eine belastbare Historie, die vorhandenen Einträge zeigen und die Quote weglassen. |

### Funktionale Nachprüfung von Dashboard und Medikamenten

Die Bilder und Befunde oben zeigen den Stand vor der Korrektur. Die Nachprüfung erfolgte lokal mit Testdaten im Browser bei 390 und 1280 px.

- **D1 und Tastaturzugang aus D3** · Beim Bearbeiten sind Widget-Inhalte für Touch und Tastatur gesperrt. Im Normalbetrieb öffnen Enter und Leertaste die Wapp einer fokussierten Kachel, einschließlich WG.
- **M1** · Widget, Terminvorschau, Kalender und Wapp berücksichtigen den Teilnehmerkreis. Eine Widget-Zeile öffnet das zugehörige Fach. Erst die Bestätigung in der Wapp verändert Protokoll und Vorrat.
- **M2** · Das bestätigte Fach bleibt offen. Zwei Tipps im Abstand von rund 190 ms erzeugten einen Eintrag. „Rückgängig“ stellte Protokoll und Vorrat wieder her.
- **M3** · Bei eingeschränktem Kreis ist eine gültige Person erforderlich. Ältere unzugeordnete Einträge lassen sich unter „Alle“ im Plan zuordnen. Sind nur solche Einträge vorhanden, erscheinen sie direkt.
- **M4** · Eine protokollierte von einer fälligen Einnahme ergibt 100 %. Ohne fällige oder bestätigte Einnahmen entfällt die Quote. Nach Planänderungen bleiben protokollierte Einnahmen erhalten. Frühere Versäumnisse lassen sich ohne den alten Plan nicht zuverlässig ermitteln.

Die spätere [gestalterische Nachprüfung](#gestalterische-nachprüfung-des-dashboards) dokumentiert D2 und die Bedienelemente aus D3. Die folgende Gegenüberstellung zeigt die ursprünglichen Befunde und die Umsetzung für Medikamente.

### Aufteilung und Bedienung

- **Optimieren.** Bei 390 px bleiben im Wally-Stil für „Mittags“ 9 px von benötigten 54 px. Bei 390 und 430 px ist die aktive Beschriftung in allen 16 Stil-Modus-Kombinationen gekürzt. Bei 360 × 740 stehen vier Fächer untereinander. Die Bestätigung beginnt bei y = 695 px, die untere Navigation bereits bei y = 677 px. Ein kompaktes Raster mit zwei Spalten und einem eigenen Platz für den Status soll die nächste Einnahme samt Bestätigung ohne Scrollen zeigen.
- **Überdenken.** Unter der Kassette folgen Tagesfortschritt, 14-Tage-Auswertung, Vorratswarnung, Tageskarussell, Bedarf und Plan. Auf 390 px beginnt der Plan erst bei y = 1677 px. Bei vielen Einträgen wächst bereits das offene Fach über den Bildschirm hinaus.
- **Potenzial.** „Heute“ bündelt Kassette, einen knappen Fortschritt und nur relevante Vorratswarnungen. „Plan & Vorrat“ erhält einen direkten Zugang. Die Rückschau gehört in „Verlauf“. Andere Tage bleiben über die Datumsauswahl erreichbar. Die Pfeile dafür von 36 auf mindestens 44 px vergrößern.

**Umgesetzt nach dem Review.** „Heute“ und „Plan & Vorrat“ sind die beiden sortierbaren Basisfunktionen. Der abschaltbare Verlauf öffnet die 14-Tage-Auswertung im Dialog gemäß [DS-17](DESIGN_SYSTEM.md#4-funktionen-werkzeuge-verwaltung-und-einstellungen). Eine frühere Startansicht „Verlauf“ fällt auf „Heute“ zurück.

Die gemeinsame Tageskassette gruppiert im offenen Fach nach Person. Tageszeit, Inhalt und Status haben getrennte Plätze. Ein vollständiges Fach schließt optisch, die bestätigten Einträge bleiben zum Prüfen und Rückgängigmachen stehen. Die Datumsnavigation wechselt die Kassette per Taste oder Wischgeste zwischen drei vergangenen und sieben kommenden Tagen. „Heute“ führt direkt zurück. Nachtragen ist nur für vergangene Tage erreichbar, die Vorschau bleibt schreibgeschützt.

Weitere Referenzen mit Beispieldaten zeigen Plan und Vorrat und den Verlauf im dunklen Glas-Stil.

## 13 WG

**Zielbild.** Wer ist gerade da und welche Nachricht soll ich vor dem Gehen sehen? Der aktuelle Status und der erste wichtige Zettel gehören gemeinsam in den ersten Blick.

**Beibehalten.** Auf dem Tablet passen drei Personen und zwei aktuelle Zettel gut zusammen. Pins und farbige Zettel geben der WG einen eigenen Charakter. Der Test umfasste Statuswechsel, Notiz anlegen, bearbeiten, anpinnen und löschen, Vorrat und Regel hinzufügen sowie Toilettenpapier auf die Einkaufsliste übernehmen. Ein ungespeicherter Entwurf überstand den Formatwechsel. Abbrechen erhielt den ursprünglichen Text.

| Befund | Empfehlung und Nachprüfung |
| --- | --- |
| W1 · Im frischen Zustand zeigt die Tafel ohne Statusangabe alle drei Personen als „Zuhause“. Auch das [Widget](src/dashboard/widgets/FlatshareWidget.tsx) zählt fehlende Angaben als anwesend. „WG-Vorlagen laden“ verdrängt den Wapp-Titel. | Fehlende Angaben als „Unbekannt“ behandeln. Erst ein gewählter Status zählt. Vorlagen direkt bei der leeren Pinnwand oder den Vorräten anbieten. |
| W2 · Die drei Personenkarten bieten ständig 15 Statusknöpfe an. Bei 390 px nimmt der Bereich 471 px Höhe ein. Bei 360 × 740 beginnt die erste Nachricht unterhalb der Navigation. Die Statusknöpfe sind 38 px hoch, der Pin misst 29 × 24 px. | Pro Person zunächst Avatar, Name und Status als eine gut treffbare Taste zeigen. Antippen öffnet die fünf beschrifteten Möglichkeiten für diese Person. Der angepinnte Zettel soll bei drei Personen bis einschließlich Autor sichtbar sein. Auf großen Flächen kann die direkte Auswahl bleiben. |
| W3 · Bei 360 px ist die untere Karte rund 375 px breit. Je nach Stil läuft der innere Bereich um 37–55 px über, bei 390 px um 7–25 px. Teile der Löschknöpfe liegen außerhalb der sichtbaren Fläche. | Das einspaltige [Raster](src/flatshare/flatshare.css) und seine Eingabefelder müssen schrumpfen können. Artikel umbrechen, Aktionen mit mindestens 44 px im sichtbaren Bereich halten. Ein Test nur auf Dokumentbreite übersieht den Fehler. |
| W4 · Ein Tipp auf das Kreuz entfernte den Zettel unmittelbar. Es gab weder Rückfrage noch Undo. Vorräte und Regeln zeigen ebenfalls dauerhafte Löschknöpfe und offene Eingaben. | Löschen in die Bearbeitung verlagern und Rückgängig anbieten. Vorräte und Regeln in der Übersicht knapp zusammenfassen. Die Verwaltung öffnet sich erst auf Wunsch. |
| W5 · Auf einem Ben zugeordneten Gerät wurde bei einem vorhandenen Zettel ohne persönlichen Absender im [Editor](src/flatshare/FlatshareModule.tsx) Ben vorausgewählt. Unverändertes Speichern schrieb Ben als Autor in die Daten. | Geräteperson nur bei neuen Notizen vorschlagen. Beim Bearbeiten bleibt „Alle“ erhalten, bis jemand die Auswahl ausdrücklich ändert. Bei einem persönlichen Zettel darf sich der Autor beim Bearbeiten auf einem fremden Gerät ebenfalls nicht ändern. |

**Potenzial.** Auf dem Smartphone reicht eine kompakte Anwesenheitsleiste über der Pinnwand. Eine kleine Zeile „2 Vorräte knapp“ bringt direkt zur Einkaufshilfe. Die Hausregeln bleiben erreichbar, ohne bei jedem Besuch alle Eingabefelder zu zeigen.

**Entscheidungsvorschlag.** Die WG bleibt eine gemeinsame Tafel. Die wichtigsten Zettel bekommen mobil mehr Raum, den aktiven Status ändert man direkt an der jeweiligen Person.

### WG im Direktvergleich

Lokaler Browserlauf auf `d42ff3a` mit denselben drei Bewohnern und zwei Nachrichten. Die Entwürfe sind statische Layoutproben im Browser. Die umgesetzten Ansichten folgen in der [Nachprüfung](#nachprüfung-der-wg-tafel).

| 390 × 844 · vor dem Umbau | 390 × 844 · Vorschlag |
| --- | --- |
|  |  |

**Smartphone.** Die Statuswahl belegt bei 360 und 390 px Breite vor dem Umbau 471 px, im Entwurf 172 px. Die erste Nachricht beginnt bei y = 260 statt 664 px. Bei 360 × 740 sind beide Zettel samt Absender im ersten Blick lesbar. Ein Tipp auf die Personenzeile soll die beschrifteten Möglichkeiten öffnen. Der zusätzliche Tipp beim Wechsel spart zwölf ständig sichtbare Schaltflächen bei drei Personen.

**Tablet.** Vor dem Umbau und Vorschlag bei 1280 × 800. Oben steht der Status jeder Person. Links bleiben die farbigen Zettel mit Pin, Datum und Autor. Rechts stehen knappe Vorräte mit Einkaufsaktion und die Abmachungen. Die vollständigen Listen und Eingaben öffnen sich auf Wunsch. Im Hochformat folgt dieser Bereich unter den Nachrichten.

**Funktionale Nachprüfung.** Auf einer frischen Tafel meldeten Wapp und kleines Widget alle drei Personen als zuhause, obwohl kein Status gespeichert war. Bei 360 px betrug die innere Überbreite 49 px, bei 390 px 19 px. Das Kreuz entfernte eine Testnotiz sofort. Statuswechsel, Notizentwurf beim Drehen, Speichern, Bearbeiten und Anpinnen funktionierten. Der Einkauf bestätigte die Übergabe. W5 trat beim erneuten Speichern einer gemeinsamen Notiz auf.

**Vorschlag aus der ersten Prüfrunde.** „Zuhause“ und „Besuch da“ zählen aktuell als anwesend. „Lernen / Ruhe“ sagt wenig über den Aufenthaltsort aus. Vorschlag für die kompakte Anzeige im Widget ist „1 zuhause gemeldet“. Bei fehlenden Angaben „Kein Status“ zeigen und ein Zurücksetzen ermöglichen. Vor Freigabe mit vier oder mehr Personen, langen Namen, Status ohne Angabe, Gerätezuordnung und eingeschränktem Bewohnerkreis prüfen.

### Nachprüfung der WG-Tafel

- **W1 · Status.** Ohne Meldung zeigen Tafel und Widget „Kein Status“. Die Auswahl erlaubt auch das Zurücksetzen. Nur „Zuhause“ und „Besuch da“ zählen für die Zahl der zuhause gemeldeten Personen im eingestellten Bewohnerkreis. Vorlagen stehen auf der leeren Tafel.
- **W2 · Einstieg.** Bei 360 × 740 und 390 × 844 in Wally hell belegen drei Statuszeilen 172 px. Die erste Nachricht beginnt bei y = 261 bzw. 260 px. Beide Testzettel sind vollständig lesbar. Ab vier Bewohnern lässt sich die Personenleiste auf dem Smartphone seitlich verschieben. Im Querformat bei 1024 × 768 und 1280 × 800 passt die Beispieltafel ohne Scrollen. Im Tablet-Hochformat folgen die Zusatzinformationen unter der Pinnwand.
- **W3 · Breite.** Die innere Überbreite beträgt bei 360 und 390 px jeweils 0 px. Für die Tafel wurden fünf Breiten von 360 bis 1280 px in acht Stilen, jeweils hell und dunkel, geprüft. Ein Durchlauf mit drei Personen und zwei Zetteln auf Deutsch, ein weiterer mit acht langen Namen und 17 Zetteln auf Englisch. Keine Überlagerung mit der Statusleiste. Pin und Einkauf sind mindestens 44 × 44 px groß.
- **W4 · Verwaltung.** Bis zu drei knappe Vorräte mit Einkaufsaktion und zwei Abmachungen sind direkt sichtbar. Die vollständigen Listen öffnen sich im Dialog. Anlegen, Ändern, Löschen und Rückgängig für alle drei Arten von Einträgen sowie Übergabe an den Einkauf im Browser geprüft.
- **W5 · Absender.** Ein gemeinsamer Zettel blieb auf Bens Gerät nach dem Speichern bei „Alle“. Für eine neue Nachricht war Ben vorausgewählt. Ein Entwurf blieb beim Drehen erhalten.
- **Widget.** Die kleinste Kachel zeigt die Zahl der zuhause gemeldeten Personen und ihre Avatare. Größere Kacheln zeigen Status und vorrangig die angeheftete Nachricht in ihrer Zettelfarbe. Bei wenig Höhe haben lesbare Nachrichten Vorrang vor weiteren Namen.

Offen bleiben der Praxistest am Android-Wand-Tablet und die Spracheingabe am Gerät.

## Bewertung der ersten Prüfrunde

Vorläufige Einzelnoten von 1 bis 5. Die Befunde zur Protokollierung und zum Teilnehmerkreis haben Vorrang vor jeder gestalterischen Note.

| Kriterium | Dashboard | Medikamente | WG |
| --- | --- | --- | --- |
| Orientierung | 4 · Uhr und Gruppen klar | 3 · aktives Fach teils unlesbar | 3 · Status ohne Angabe irreführend |
| Fokus | 4 · nächste Aufgaben oben | 3 · Kassette klar, Rückschau konkurriert | 3 · Statuswahl verdrängt Nachrichten |
| Einfachheit | 4 · direkter Einstieg | 2 · mehrere Darstellungen desselben Tages | 3 · Verwaltung ständig offen |
| Eigenständigkeit | 5 · frei kombinierbares Raster | 5 · verständliche Tageskassette | 4 · Zettel und Anwesenheit ergänzen sich |
| Konsistenz | 2 · andere Teilnehmer als in der Wapp | 2 · neuer Eintrag fehlt im Plan | 4 · Bewohner und Autoren stimmen im Test überein |
| Raumnutzung | 3 · schmale Kacheln verlieren Inhalte | 2 · Bestätigung bei 360 px außerhalb | 2 · Überbreite und lange Statusliste |
| Interaktion | 2 · Eingaben im Editor verändern Fachdaten | 1 · Doppeltipp verändert zweite Person | 2 · kleine Ziele und direktes Löschen |
| Ästhetik | 4 · ruhige Komposition | 4 · klare Fachformen und Objekte | 3 · viele parallele Symbole und Kreuze |

**Übergreifend.** Neben der jeweiligen Wapp immer den Weg aus dem Widget, den Bearbeitungsmodus und die Rückkehr prüfen. Innenflächen separat auf Überlauf testen. Beim nächsten Durchgang sind dieselben Fälle für Teilnehmerwechsel, Doppeltipp, Tastatur, lange Namen, leere Daten und 360 px die Abnahmekriterien.

## 02 Wetter

**Ziel.** Beim Vorbeigehen erkennen, ob es gleich regnet. Für einen Ausflug morgen mit wenigen Handgriffen den Nachmittag prüfen. Der Ort und der Zeitpunkt müssen bei jedem Schritt eindeutig sein.

**Ausgangslage auf `70588a8`.** Gleiche fiktive Berliner Wetterlage am 10. Juni um 11:30 Uhr. Wally hell auf 1280 × 800 und 390 × 844. Kein Abruf echter Standort- oder Wetterdaten.

**Beibehalten.** Himmelsfarbe, Wettersymbol, Temperatur und der Satz zum nächsten Regen beantworten die erste Frage sofort. Die Balken zeigen, wann der Regen einsetzt und wie lange er voraussichtlich bleibt. Die Kurve stellt Temperatur, Regen und Wind für dieselbe Stunde gegenüber. Auf breiten Geräten erlaubt die Ortsleiste einen schnellen Vergleich. Das Hauptwidget in vier Größen greift diese Darstellung gut auf.

### Befunde und Prioritäten

| Befund | Empfehlung und Nachprüfung |
| --- | --- |
| **WX1 · Datenstand, hohe Priorität.** Wenn alle gespeicherten Tage abgelaufen sind, erscheint beim Öffnen eine technische Fehlerseite. In [Forecast](src/weather/Forecast.tsx) wird vor der Prüfung auf einen vorhandenen Tag bereits `day.date` gelesen. Mit Daten vom Vortag und fehlgeschlagener Aktualisierung steht dort „Stand 11:29 · offline · keine Warnungen“. | Alte Daten beim Einstieg abfangen, Aktualisierung ermöglichen. Datum und Alter sichtbar kennzeichnen. Ohne aktuelle Warnabfrage den Warnstatus als unbekannt ausweisen. In der [Ortssuche](src/weather/Places.tsx) einen Netzfehler von einer leeren Trefferliste unterscheiden. |
| **WX2 · Tagesgrenze, hohe Priorität.** In der 24-Stunden-Kurve ab heute liefert „Morgen, 01:00“ 2,5 mm und 75 % als Tageswerte. Über Morgen → 01:00 stehen beim selben Zeitpunkt 0,0 mm und 10 %. Die Stundenwerte stimmen überein. | Tagesdaten und Kurven der Detailkarten vom Datum der gewählten Stunde ableiten. Die laufende 24-Stunden-Kurve beim Überschreiten von Mitternacht stehen lassen. Beide Wege müssen dieselben Werte ergeben. |
| **WX3 · Ortskontext.** Ein Tipp auf das Heimatort-Widget „Berlin 21°“ öffnete den zuletzt gewählten Ort Hamburg mit 14°. Nach Neuladen mit sieben Orten lag der aktive Ort auf dem 390-px-Display außerhalb des sichtbaren Bereichs. | Ein Wetterwidget öffnet den angezeigten Ort. Beim normalen Wapp-Aufruf bleibt der zuletzt gewählte Ort erhalten. Den aktiven Ort immer ins sichtbare Feld holen. |
| **WX4 · Spezialwidgets.** Auf 1280 × 800 überschneiden sich im Windwidget Beschreibung und Verlauf. Bei Sonne wird der Sonnenuntergang abgeschnitten. Auf 390 × 844 kollidieren weitere Beschriftungen. Das mittlere Wochenwidget trägt „7 Tage“, zeigt laut [Renderer](src/dashboard/widgets/WeatherCockpitWidgets.tsx) aber nur drei. | Bei 1 × 1 je ein Kernwert und eine passende Grafik, etwa Windrichtung mit Geschwindigkeit oder Sonnenlauf mit nächstem Ereignis. Im mittleren Wochenwidget „3 Tage“ oder „Ausblick“. Bei jeder Größe auf Überlappungen innerhalb der Kachel prüfen. |
| **WX5 · Morgen planen.** Bei 390 px beginnt die Woche bei y = 2294 px. Nach Tipp auf Morgen bleibt die Woche im Blick, die geänderte Kurve liegt weit oberhalb. Bei 1280 × 800 sind nur vier Tage vollständig sichtbar, bei 1024 × 768 zunächst keiner. | Woche und Stunden zusammenführen. Aktueller Himmel bleibt ausdrücklich „Jetzt“. Auswahl von Tag und Stunde steuert die Detailwerte. „Jetzt“ bringt zum aktuellen Zeitpunkt zurück. |
| **WX6 · Bedienung.** Stundenspalten sind 38 px breit, Warnungen 30 px hoch. In der Ortsverwaltung messen Ortsnamen 25–26 px und Aktionen 38 px in der Höhe. | Mindestens 44 × 44 px je Ziel. Horizontale Zeitachsen mit erkennbarer Fortsetzung, Pfeilen und Tastaturzugang. Aktive Auswahl auch beim Drehen sichtbar halten. |

### Layoutprobe zur Diskussion

**Tablet.** Oben bleibt das bestehende Paar aus Wetterkarte und Stundenkurve. Darunter stehen sieben Tage nebeneinander und sechs kompakte Messwerte mit ihren eigenen Grafiken. Bei 1280 × 800 sank der zusätzliche vertikale Scrollweg von 258 auf 0 px. Für die kompakten Werte würde ein Tipp die ausführliche Darstellung mit Verlauf öffnen. Warnungen haben Vorrang, auch wenn dadurch gescrollt werden muss.

**Smartphone.** Ortsmenü und Aktualität teilen sich eine Zeile. Zwischen Wetterkarte und Kurve liegen drei direkt wählbare Tage mit Pfeil zu den weiteren Tagen. So bleiben auch bei 360 × 740 alle drei Bereiche im Blick. Die sechs Detailkarten folgen darunter. Der Preis für die kürzere Ortszeile ist ein zusätzlicher Tipp zum Ortswechsel.

Die Bilder zeigen die ursprüngliche statische Layoutprobe im lokalen Browser. Die [umgesetzte Version](#nachprüfung-wetter) folgt unten. Die Messwerte gelten für die gezeigten Beispieldaten ohne Warnungen.

### Bewertung vor dem Umbau

| Kriterium | Note | Begründung |
| --- | --- | --- |
| Orientierung | 4 | Aktuelles Wetter sofort lesbar, aktiver Ort bei langer Liste teils unsichtbar |
| Fokus | 4 | Nächster Regen klar, Planung für morgen mobil weit entfernt |
| Einfachheit | 3 | Alle Detailgrafiken liegen vor der mobilen Wochenwahl |
| Eigenständigkeit | 5 | Wetterhimmel, Regenbalken und Temperaturkurve erklären die Wetterlage zusammen |
| Konsistenz | 2 | Ort beim Widget-Einstieg und Tageswerte über Mitternacht weichen ab |
| Raumnutzung | 3 | Tablet zeigt die Woche nur teilweise, Smartphone erfordert lange Wege |
| Interaktion | 3 | Stunden direkt wählbar, kleine Ziele und Rückweg zur Kurve erschweren den Wechsel |
| Ästhetik | 4 | Klare Hierarchie oben, zu dichte Spezialwidgets |

**Prüfumfang.** Lokaler Edge-Build mit simulierten Daten und blockierten externen Aufrufen. 256 Geometrieprüfungen der Wapp über acht Formate von 360 × 740 bis 1440 × 900 einschließlich 844 × 390 und 768 × 1024, acht Stile, zwei Modi und zwei Belegungen (DE mit drei Orten, EN mit sieben langen Ortsnamen und drei Testwarnungen). Keine horizontale Überbreite der Arbeitsfläche. Auswahl von „Morgen, 15:00“ überstand den Formatwechsel. Umbenennen, Heimatort ändern, Löschen nach Bestätigung und Warnungsdialog mit Escape funktionierten. Widgets separat stichprobenartig im Browser geprüft. Offen bleiben echte Wetterdienste, GPS, andere Zeitzonen, vollständiger Tastaturdurchlauf und Android am Gerät.

### Nachprüfung Wetter

- **WX8 · Einheitliche Ausrichtung.** Ohne Luftqualitätsdaten fehlt die Grafik. Durch die vertikale Zentrierung stand der Titel dadurch tiefer. Alle sechs Karten beginnen jetzt oben mit demselben Abstand. Der Browser-Smoke-Test vergleicht die Kopfpositionen relativ zur Kartenoberkante (maximal 1 px Abweichung). Tablet · Smartphone.
- **WX7 · Ruhige Kachelköpfe.** Die sechs Messwertkarten und ihre Detailansichten beginnen wie im Dashboard direkt mit dem Titel. Die farbigen Symbole entfielen; Öffnungspfeile, Wetterzustände und Messgrafiken bleiben erhalten. Alle sechs Dialoge ließen sich öffnen und mit Escape schließen. Wally hell: Tablet vorher · nachher, Smartphone vorher · nachher.

- **WX1 · Verlässliche Angaben.** Ältere Daten tragen Datum und Uhrzeit. Bei fehlender oder veralteter Warnabfrage bleibt der Warnstatus ausdrücklich ungewiss. Bei abgelaufener Vorhersage bleiben Ortswahl und Aktualisierung erreichbar. Eine fehlgeschlagene Ortssuche lässt sich von einer Suche ohne Treffer unterscheiden.
- **WX2 · Tageswechsel.** Bei „Morgen, 01:00“ ergeben die laufende 24-Stunden-Kurve und die direkte Tageswahl im Test beide 0 mm und 10 % für morgen. Die Kurve bleibt beim Überschreiten von Mitternacht stehen. „Jetzt“ bringt Auswahl und Zeitleiste zurück.
- **WX3 · Ortswechsel.** Der normale Einstieg zeigt den zuletzt gewählten Ort. Alle neun Wetterwidgets führen zum Heimatort. Im Test öffneten Tipp und Eingabetaste Berlin, obwohl zuvor Hamburg ausgewählt war. Nach dem Drehen bleibt auch der siebte Ort erreichbar.
- **WX4 · Widgets.** Wind, Niederschlag, Luft, Sonne, UV und Luftqualität verwenden dieselben kompakten Grafiken wie die Wapp. Das mittlere Wochenwidget heißt „Ausblick“. Das große Wetterwidget zeigt nur vollständige Tageszeilen. Auf schmalen Flächen rücken Himmel und Vorhersage untereinander.
- **WX5 · Vorhersage.** Auf 1280 × 800 und 1440 × 900 passen Wetterhimmel, Kurve, sieben Tage und sechs Werte in allen acht Stilen ohne vertikales Scrollen auf den Bildschirm, wenn keine Warnungen vorliegen. Bei 1024 × 768 bleiben die sieben Tage im Blick. Auf dem kleinen Smartphone stehen drei Tage vor der Kurve, weitere Tage sind horizontal erreichbar. Warnungen haben Vorrang. Die Messwerte darunter öffnen jeweils einen Detaildialog.
- **WX6 · Bedienung.** Wischen, Pfeile und Tastatur bedienen die Zeitachsen. Die Auswahl für morgen um 15 Uhr blieb beim Wechsel von 390 auf 1280 und zurück auf 360 px erhalten. Alle sechs Detaildialoge ließen sich bei 360 px öffnen und mit Escape schließen. Stunden, Warnungen und Ortsaktionen haben mindestens 44 px große Touch-Ziele.

**Prüfumfang.** Lokaler Edge-Build mit simulierten Daten. Je 256 Kombinationen für die Wapp, die Spezialwidgets und das Hauptwidget über acht Formate, acht Stile, zwei Modi und zwei Testbelegungen in Deutsch und Englisch. Die dauerhafte UI-Prüfung deckt auch die Tageswahl, den Winddialog und die Rückkehr zu „Jetzt“ ab. Echte Wetterdienste, GPS, abweichende Ortszeitzonen und die Bedienung am Android-Gerät bleiben für die Geräteabnahme offen.

## 03 To-dos

**Ziel.** Beim Vorbeigehen sehen, wer sich heute worum kümmert. Ein Zettel lässt sich direkt abhaken, an eine vertraute Stelle schieben oder durch Vergrößern hervorheben. Nach einem Personen- oder Formatwechsel soll man ihn zuverlässig wiederfinden.

**Ausgangslage auf `ef2f349`.** Vier fiktive Familienmitglieder, acht offene und vier erledigte Aufgaben, darunter eine gemeinsame und eine überfällige Aufgabe. Gleicher Inhalt in Wally hell, jeweils beim ersten Öffnen.

**Beibehalten.** Die freie Fläche ist Arbeitsraum. Punktmuster, farbige Oberkante, Avatare und Datumsmarken geben den Zetteln Charakter. Der Familienfilter zeigt auch gemeinsam zugewiesene Aufgaben. Verschieben und Vergrößern per Maus und Strg + Mausrad blieben nach Neuladen erhalten. Abhaken und Rückgängig funktionierten mit einem einzelnen Tipp in Wapp und Widget. Kalender und Erinnerung bleiben in den Einstellungen.

### Funktionale Befunde

| Priorität und Beobachtung | Empfehlung |
| --- | --- |
| **T1 · Unbeabsichtigtes Löschen.** Bei „Mia · Erledigt · 1“ entfernte Alle entfernen nach Bestätigung vier von vier erledigten Zetteln. [Die Ansicht](src/todos/TodoBoard.tsx) zählt gefiltert, [clearDone](src/lib/todos.ts) löscht familienweit. Beim Bearbeiten löscht bereits ein Tipp den einzelnen Zettel ohne Rückgängig. | Zuerst korrigieren. Im Dialog Person und Anzahl nennen. Ausschließlich die beim Öffnen bestätigten IDs löschen, die noch erledigt sind. Bei gemeinsamen Aufgaben auf die Wirkung für alle hinweisen. Einzelnes Löschen rückgängig machen können. |
| **T2 · Versteckte Aufgaben.** Nach „Bruno ausführen“ abhaken, „Tisch decken“ anlegen und Bruno wieder öffnen standen neun offene Zettel, acht sichtbar. Beide lagen exakt auf (14, 14). Ein Tipp traf den oberen. | Alten Platz wiederverwenden, wenn frei. Sonst den nächsten freien Platz wählen und den zurückgeholten Zettel kurz hervorheben. Selbst gewählte Überlappungen respektieren. |
| **T3 · Filter und Format.** „Aufräumen“ bei Mia veränderte auch die Positionen von fünf ausgeblendeten Zetteln. Beim Drehen von 1280 × 800 auf 768 × 1024 blieben manuell platzierte Zettel außerhalb des Blickfelds. Bei acht automatisch platzierten Zetteln waren nach dem Wechsel auf 390 × 844 nur zwei vollständig zu sehen. Bei Mia lagen beide Treffer außerhalb. [Canvas](src/todos/Canvas.tsx) platziert nur bei fehlenden Koordinaten neu. | Freie Positionen je Format erhalten. Personenwechsel bringt Treffer in Sichtweite. Aufräumen immer auf die aktuelle Ansicht begrenzen und rückgängig machen können. |
| **T4 · Falscher Einstieg.** Ein neuer Zettel im Tab „Erledigt“ war gespeichert, aber unsichtbar. Nach Rückkehr über das Widget mit offenen Aufgaben erschien erneut Erledigt. | Nach dem Anlegen den neuen Zettel zeigen. Wenn eine geänderte Zuordnung ihn ausblendet, einen direkten Weg zu „Alle“ anbieten. Über das Widget gezielt „Offen“ aufrufen. |
| **T5 · Widget meldet falschen Erfolg.** Der Doppelklick auf „Bruno ausführen“ zeigte „erledigt“, der Zettel blieb offen. Das [Widget](src/dashboard/widgets/TodosWidget.tsx) löst nach 350 ms zweimal einen Statuswechsel aus. | Ab dem ersten Tipp sperren, den gewünschten Zielzustand einmal setzen und erst die tatsächliche Änderung bestätigen. Rückgängig stellt den vorherigen Zustand wieder her. |
| **T6 · Bedienung.** Die Häkchen messen am Tablet 32 px, bei 390 px Breite 24 px, bei 360 px knapp 22 px. Enter auf dem Häkchen öffnete die Bearbeitung. Eine Tastaturalternative für Größe und Position fehlt. | Mindestens 44 × 44 px Trefferfläche unabhängig von der Zettelgröße. Häkchen und Bearbeitung getrennt fokussieren und mit der Aufgabe benennen. Größenwahl und Verschieben auch über Zettelaktionen und Tastatur anbieten. |

### Gestaltung zur Diskussion

**Pinnwand.** Drei Wege sind denkbar. A behält ein gemeinsames Koordinatensystem und ergänzt „Alles zeigen“. Das bewahrt räumliche Beziehungen, verkleinert aber Schrift und Bedienelemente. B ordnet bei jedem Formatwechsel automatisch neu und verliert die gewählte Position. **Empfehlung C** übernimmt das Prinzip der Dashboard-Seiten. Jede Breitenklasse bekommt eine eigene Anordnung auf dem Gerät. Beim ersten Wechsel werden freie Plätze gesucht, beim Zurückdrehen stehen die Zettel wieder am vertrauten Ort. Manuelles Verschieben, Skalieren und Überlagern bleiben möglich. Bei vielen Zetteln wächst die automatische Anordnung nach unten. Die Daten der Aufgabe bleiben gemeinsam.

**Personenwahl.** „Alle“ ist die Familienpinnwand. Eine einzelne Person bekommt ihre Zettel beim ersten Aufruf kompakt zusammengestellt. Änderungen der Anordnung dort lassen die Familienansicht unberührt. Gemeinsam zugewiesene Zettel bleiben dieselbe Aufgabe. Bei Mehrfachfiltern genügt eine temporäre Anordnung. So entstehen keine gespeicherten Varianten für jede mögliche Kombination.

**Smartphone.** Links der heutige Zustand bei Mia, mittig die vorgeschlagene Ansicht und rechts „Alle“. Zwei Spalten bleiben der Ausgangspunkt. Die Schrift und die Avatare bekommen eine Untergrenze. Termine bleiben lesbar, auch wenn der Zettel verkleinert wird. In der Bearbeitung „Ohne Termin“ statt des doppeldeutigen „Offen“ verwenden und Speichern und Abbrechen zusammenhalten.

**Erledigt.** Als Tab beibehalten, solange die Familie dort Aufgaben direkt wieder öffnet. Diese Handlung unterscheidet den Bereich von einem reinen Verlauf. Keine zusätzliche Chronik, Statistik oder dauerhafte zweite Übersicht neben der Pinnwand.

**Widget.** Bei 1280 × 800 kürzt das mittlere Widget alle acht Titel, auf dem Smartphone bleibt teilweise ein Buchstabe. Vorschlag für die vier Größen in der Reihenfolge des Bildes unten. S zählt offene und fällige Aufgaben. M zeigt zwei lesbare Zettel. T behält zwei bis drei untereinander. L zeigt vier in zwei Spalten. Die Gesamtzahl bleibt sichtbar. Dringlichkeit bestimmt die Reihenfolge, die tatsächliche Höhe die Zahl vollständiger Zettel. Große Trefferflächen ermöglichen direktes Abhaken. Ein Tipp auf die übrige Fläche öffnet die offenen Aufgaben.

Diese Bilder zeigen die ursprünglichen statischen Layoutproben. Die [umgesetzte Version](#nachprüfung-to-dos) folgt unten.

### Bewertung vor der Entscheidung

| Kriterium | / 5 | Begründung |
| --- | ---: | --- |
| Orientierung | 4 | Zuständigkeit und Termin direkt am Zettel. Der Zähler kann sichtbaren Inhalt versprechen, den man erst suchen muss. |
| Fokus | 4 | Die Aufgabe führt. Fälliges kann außerhalb des Bildschirms liegen. |
| Einfachheit | 4 | Kurzer Weg zum Anlegen und Abhaken. Der Umfang von Sammelaktionen ist unklar. |
| Eigenständigkeit | 5 | Verschieben, Größe und Überlagerung haben einen praktischen Nutzen. |
| Konsistenz | 2 | Filter, Sammelaktionen und Einstieg über das Widget widersprechen sich. |
| Raumnutzung | 3 | Gute erste Platzierung, deutliche Lücken beim Formatwechsel. |
| Interaktion | 2 | Direkte Bedienung funktioniert grundsätzlich. Löschumfang, Doppeltipp und Tastatur sind kritisch. |
| Ästhetik | 4 | Ruhige, gut erkennbare Zettel. Kleine Schrift und stark gekürzte Widget-Titel stören. |

**Prüfumfang.** Lokaler Edge-Build mit isolierten Testprofilen und blockierten externen Aufrufen. 256 Geometrieprüfungen der Pinnwand über acht Formate von 360 × 740 bis 1440 × 900 einschließlich 844 × 390, acht Stile, zwei Modi und zwei Belegungen (DE mit acht, EN mit 32 offenen Zetteln). Bei frischer Platzierung keine horizontale Überbreite. Leerzustand, Einzelzettel, Formatwechsel, Bearbeiten, Löschen, Wiederöffnen, Rückgängig, Tastatur und alle vier Widgetgrößen separat geprüft. Echte Zweifingergeste, Android-Systemränder und System-Zurück, Familien-Sync, Kalenderübergabe und gesprochene Befehle bleiben für die Nachprüfung offen.

### Nachprüfung To-dos

**Entscheidung.** Variante C. „Alle“ und jede einzelne Person behalten ihre eigenen Anordnungen auf dem jeweiligen Gerät. Hochformat, Querformat und Smartphone haben getrennte Plätze und Größen. Ein besonders niedriges Querformat bekommt eine eigene Anordnung, damit es die des Wand-Tablets nicht überschreibt. Mehrfachauswahl bleibt temporär. Ein gemeinsamer Zettel ist weiter eine Aufgabe. „Erledigt“ bleibt zum Wiederöffnen direkt zugänglich. Die Übersicht und Bearbeitung folgen dem gemeinsamen Rahmen.

| Fall | Nachprüfung |
| --- | --- |
| T1 · Löschen | Bei Mia mit einem erledigten Zettel blieben drei von vier erledigten Zetteln erhalten. Nur die bestätigten IDs kommen infrage. Inzwischen wieder geöffnete Aufgaben werden übersprungen. Einzelnes Löschen ließ sich rückgängig machen. |
| T2 · Wiederöffnen | Nach „Tisch decken“ kehrte „Bruno ausführen“ an einen freien Platz zurück. Beide Häkchen waren getrennt erreichbar. Bei einem freien alten Platz bleibt die Position erhalten. |
| T3 · Anordnung | Nach dem Drehen waren bei Mia beide Treffer sichtbar. Die persönliche Anordnung überstand Aufräumen mit Rückgängig, Formatwechsel und Neuladen. Die Familienpositionen blieben erhalten. Test mit zwei ausgewählten Personen ohne gespeichertes Kombinationslayout. |
| T4 · Einstieg | Anlegen aus „Erledigt“ zeigte den neuen offenen Zettel. Das Dashboard öffnete „Offen“ auch nach vorherigem Besuch von „Erledigt“. Bei geänderter Zuständigkeit wechselt die Wapp bei Bedarf auf „Alle“, damit der gespeicherte Zettel direkt sichtbar bleibt. |
| T5 · Widgets | S zählt, M zeigt zwei, T je nach Höhe zwei bis drei und L vier der dringendsten Zettel. Doppelklick ergab genau einen Abschluss, Rückgängig öffnete den Zettel erneut. Smartphone-Vergleich. |
| T6 · Bedienung | Die Häkchen messen 44 × 44 px, auch auf 360 × 740. Enter auf dem Häkchen erledigte die Aufgabe ohne Editor. Verschieben und Skalieren funktionieren per Geste, Pfeiltasten und +/− sowie in Position und Größe. |

**Prüfumfang.** Lokaler Edge-Build mit fiktiven Daten. Je 256 Geometrieprüfungen für Pinnwand und Widgets über acht Formate, acht Stile, zwei Modi und zwei Sprachen. Bei frischer Platzierung keine horizontale Überbreite. Acht Testzettel waren auf allen drei Smartphone-Breiten vollständig im Blick. Lange Texte haben eine begrenzte Vorschau und lassen sich im Editor vollständig lesen. Mit 32 Zetteln wächst die Pinnwand nach unten. Zweifingergeste, Ziehen und Tippen mit simulierten Touch-Eingaben geprüft. Die dauerhafte UI-Prüfung umfasst Tastaturverschieben, Abhaken und Rückgängig. Sicherung und Trennung der lokalen Positionen von geteilten Aufgabendaten sind automatisiert geprüft. Android-Gerät, Live-Synchronisierung zwischen Geräten und gesprochene Befehle bleiben für die Geräteabnahme offen.

## 04 Müll

**Ausgangspunkt des Reviews · `7555783`.** Welche Tonne muss als Nächstes raus, wann und wer kümmert sich darum? Stehen mehrere Tonnen an, muss sofort erkennbar sein, welche noch fehlt. Die große Tonne und das ruhige Wischen sind das stärkste Element dieser Wapp.

### Stand vor dem Umbau

**Beibehalten.** Deckel, Körper und Symbol machen die echte Tonne erkennbar. Zuständigkeit und Hinweis gehören direkt dazu. Ein Haushaltskalender braucht keinen Personenfilter. Wischen, Pfeile und die Terminliste steuern dieselbe Auswahl. Im Test führte eine Wischbewegung von der gelben Tonne zum Altpapier. Die Auswahl Restmüll blieb beim Drehen erhalten. Auf dem Tablet lohnt sich die Übersicht rechts.

**Vereinfachen.** „Nächste Abholungen“ steht zweimal über der Karte. Auf 390 px verbraucht die zusätzliche Zeile mit Zusammenfassung und Navigation rund 100 px Höhe. Die erste anstehende Abholung startet bei „4 / 16“, weil drei vergangene Tage mitzählen. Die Farbe des Deckels wiederholt sich in Rahmen, Leuchten, Markierungen und Datumsfeld. „+ Tonne“ und „ICS importieren“ bekommen dauerhaft viel Platz, obwohl sie vor allem beim Einrichten helfen.

### Befunde und Abnahmekriterien

| Fall | Beobachtung im aktuellen Stand | Ziel für die Nachprüfung |
| --- | --- | --- |
| MU1 · Bedienung, hoch | Bei zwei Tonnen auf 360 × 740 stand Altpapier schon draußen. Die offene Aktion für die gelbe Tonne begann bei y = 785 px und blieb auch nach vertikalem Wischen unerreichbar. Bei 844 × 390 lag schon die erste Aktion unter dem Bildschirm. | Zwei Tonnen im Hochformat mit eigenen, mindestens 44 px großen Aktionen. Flaches Querformat mit Tonne neben den Angaben. Bei vielen Tonnen darf die Tagesliste vertikal scrollen, der Tageswechsel bleibt horizontal erreichbar. |
| MU2 · Datum und Status, hoch | Altpapier heute und gelbe Tonne morgen wurden gemeinsam als „Heute“ angekündigt. Ein rein vergangener Termin trug ohne Bestätigung ein Häkchen und „Abgeholt“. | Pro Datum getrennt gruppieren. Vergangen, rausgestellt und tatsächlich abgeholt unterscheiden. Ohne kommenden Termin einen ehrlichen Leerzustand zeigen. |
| MU3 · Kalenderimport, hoch | Eine Testdatei mit einem Restmülltermin ersetzte den zweiwöchigen Rhythmus und aktivierte die pausierte Tonne. Der zweite Import meldete erneut einen hinzugefügten Termin, obwohl keiner hinzukam. Die Zuordnung nimmt die erste Tonne derselben Art. | Vorab Zuordnung und Auswirkungen zeigen. Unklare Treffer klären, Pausen erhalten, Rhythmus nur nach ausdrücklicher Auswahl ersetzen. Beim erneuten Import nur echte Änderungen zählen und Singular korrekt bilden. |
| MU4 · Verschieben, hoch | „+1d“ verschob den 11. auf den 12. Juni sofort. „Rausgestellt“ blieb am alten Datum gespeichert. Bei bereits belegtem Folgetag wurden zwei Abholungen derselben Tonne zu einer. | Über „…“ einen Termin mit altem und neuem Datum verschieben. Konflikt vor dem Speichern zeigen, Status mitnehmen und Rückgängig anbieten. |
| MU5 · Übersicht und Reichweite | Ein Termin in 26 Tagen fehlte in der Liste, ein Termin in 46 Tagen auch auf der Karte. Liste und Karussell verwenden 21 bzw. 35 Tage. Beim Blättern bis zum letzten Termin lag die Auswahl rund 99 px unter dem sichtbaren Listenende. | Den nächsten bekannten Termin auch bei großen Abständen zeigen. Karte, Übersicht und Widgets aus denselben Abholtagen ableiten. Gewählte Zeile nachführen und jederzeit zur nächsten Abholung zurückkehren können. |
| MU6 · Dashboard, hoch | S meldete „Rausgestellt“, obwohl die gelbe Tonne noch fehlte. M schnitt die zweite Zeile ab. Ohne nahen Termin zeigten M und L nur den Kopf. Pausierte Tonnen wirkten wie ein leerer Haushalt. Deaktivierte Zuständigkeiten ließen Avatare sichtbar. Nach Besuch von „Meine Tonnen“ öffnete die Kachel wieder die Verwaltung. | Den ganzen nächsten Tag berücksichtigen. Gleiche Freigabe für „Rausstellen“ in Widget und Wapp, Zuständigkeiten respektieren. Unterschiedliche Leerzustände für fehlende, pausierte und terminlose Tonnen. Vom Widget zur gezeigten Abholung springen. |

Relevante Stellen im Code sind [Zusammenfassung und Tageskarten](src/waste/WasteModule.tsx), [Import und Verschiebungen](src/lib/waste.ts) und [Widget](src/dashboard/widgets/WasteWidget.tsx).

### Entscheidung zum Aufbau

| Variante | Vorteil | Abwägung |
| --- | --- | --- |
| A · Vier Tabs behalten | Direkter Zugang zu Liste, Monat und Verwaltung. Wenig Umgewöhnung. | Auf dem Smartphone konkurrieren weiterhin vier Ziele mit den Aktionen. Auf dem Tablet erscheint dieselbe Liste an zwei Stellen. |
| **B · Abholungen und Monat** | **Empfehlung.** Wischen für den nächsten Tag, synchronisierte Übersicht zum gezielten Springen, Monat für die längerfristige Planung. „Meine Tonnen“ bleibt als benannter Button erreichbar. | Zum Import und Anlegen kommt nach der Einrichtung ein Tipp hinzu. Auf kleinen Geräten öffnet „Alle Termine“ die Übersicht. |
| C · Nur Abholungen | Maximale Fläche für die Tonnen. | Der Monat wäre nur über eine weitere Aktion erreichbar. Das erschwert den Vergleich mehrerer Wochen. |

**Variante B als statische Layoutprobe.** Die folgenden Bilder verwenden die vorhandenen HomeWally-Komponenten und Beispieldaten. Sie zeigen den Vorschlag vor der Umsetzung. Die [Nachprüfung](#nachprüfung-müll) zeigt das Ergebnis.

- **Ein Abholtag pro Karte.** „Morgen“ und das genaue Datum einmal zeigen. Eine Tonne darf groß sein. Bei zwei Tonnen zuerst die offene Aufgabe und „1 von 2 draußen“ zeigen. Während des Abhakens bleibt die Reihenfolge stabil. Bei mehr Tonnen die Zahl der noch offenen Aufgaben sichtbar halten.
- **Blättern.** Die Karte folgt dem Finger und rastet ruhig ein. Pfeile und Zähler unter der Karte zählen nur kommende Tage. Beim Vorblättern bleibt der tatsächlich nächste Tag in der Übersicht gekennzeichnet. Auf dem Smartphone führt „Zur nächsten Abholung“ zurück. Vergangenes bleibt über den Monat erreichbar.
- **Farbe.** Echte Farben auf Deckel und Körper, dezente Schatten für Tiefe. Stilakzent für Aktion und Auswahl, Personenfarbe am Avatar, Häkchen und Text für den Status.
- **Verwaltung.** „Meine Tonnen“ öffnet die Tonnenübersicht als Dialog. Anlegen, Pausieren und Kalenderimport gehören dorthin. Der Designer öffnet sich in derselben Ebene mit Rückweg zur Übersicht. Beim ersten Start bleiben Schnellstart und Import direkt erreichbar. Die Monatsansicht bleibt ein eigener Tab.

### Zwei Tonnen am selben Tag und Widgets

Links der Ausgangszustand auf 360 px, daneben der Vorschlag mit denselben Tonnen. Rechts der Widgetvergleich mit denselben Daten.

**S** zeigt beide Miniaturtonnen, Zeitpunkt und gemeinsamen Fortschritt. **M** bietet zwei vollständige Aktionen. **L** ergänzt die folgenden Termine. Wenn die Anzahl die sichtbaren Plätze übersteigt, führt eine kurze Angabe wie „2 weitere“ zum vollständigen Tag. Die vorhandene direkte Rückmeldung zwischen Widget und Wapp bleibt erhalten.

### Bewertung Müll vor der Umsetzung

| Kriterium | Punkte | Begründung |
| --- | --- | --- |
| Orientierung | 3/5 | Die Tonne ist eindeutig. Der Start bei 4 von 16 und das vermischte Datum irritieren. |
| Fokus | 3/5 | Die Einzelkarte funktioniert gut. Bei mehreren Tonnen kann genau die offene Aufgabe verschwinden. |
| Einfachheit | 3/5 | Liste und Verwaltung beanspruchen dauerhaft Platz. |
| Eigenständigkeit | 5/5 | Zweifarbige Tonnen, Deckel und Wischen passen zum Alltag. |
| Konsistenz | 2/5 | Wapp und Widgets weichen bei Terminen, Personen und Status voneinander ab. |
| Raumnutzung | 2/5 | Gute Tablet-Aufteilung, erhebliche Höhenprobleme auf kleinen Bildschirmen. |
| Interaktion | 2/5 | Blättern funktioniert gut. Verschieben und Import können bestehende Daten unerwartet verändern. |
| Ästhetik | 4/5 | Anschauliche Objekte. Mehrere farbige Hervorhebungen lenken von der Tonne ab. |

**Prüfumfang.** Lokaler Edge-Build mit fiktiven Daten am 10. Juni 2026. 256 Geometrieprüfungen der Hauptansicht über acht Formate, acht Stile, zwei Modi und zwei Belegungen (Deutsch mit vier Tonnen, Englisch mit acht Tonnen und langen Texten). Keine horizontale Überbreite der Seite. Die Höhenprobleme blieben unabhängig davon bestehen. Zusätzlich Touch-Simulation, Drehen, Umschalten, leere und pausierte Haushalte, Einzeltermine, lokaler ICS-Test und Stichproben der Widgets S, M und L. Offen bleiben echte Android-Hardware, kommunale Originaldateien, Live-Synchronisierung, Sprachbedienung sowie Kalender- und Erinnerungsabgleich. Die statischen Entwürfe sind keine Funktionsprüfung.

### Nachprüfung Müll

**Variante B ist umgesetzt.** „Abholungen“ und „Monat“ sind die beiden Tabs. Eine einzelne Tonne steht auf Tablet und Smartphone im Mittelpunkt. Auf dem Tablet folgt die Übersicht rechts der Auswahl. Auf dem Smartphone öffnet „Alle Termine“ dieselbe Übersicht. Bei mehr als zwei Tonnen scrollt die Liste innerhalb des Tages. Der Kalender zeigt vergangene Termine ohne erfundene Bestätigung.

| Fall | Nachprüfung |
| --- | --- |
| MU1 · Bedienung | Beide Tonnen und Aktionen passen auch ins flache Querformat. Bei acht Tonnen war auch die letzte Aktion nach vertikalem Wischen erreichbar. Simuliertes horizontales Wischen wechselte zum Altpapier. Meine Tonnen, Editor und Löschbestätigung belegen jeweils nur eine Dialogebene. |
| MU2 · Datum und Status | Jeder Tag hat eine eigene Karte. Die erste Abholung startet bei 1. Tests trennen heute, morgen, vergangene und pausierte Einträge. |
| MU3 · ICS | Die Vorschau wartete vor dem Ersetzen des Rhythmus auf Bestätigung. Nach dem Import blieb Restmüll pausiert. Derselbe Import ergab anschließend keine neuen Termine. Unbekannte oder mehrdeutige Zuordnungen erfordern eine Auswahl. |
| MU4 · Verschieben | Im Browser wanderte die Markierung vom 11. auf den 12. Juni und per Rückgängig wieder zurück. Bei belegtem Ziel blieb Speichern gesperrt. Tests prüfen auch weiter entfernte Ziele, Kalender, Vorabend-Erinnerung, Sicherung und veraltete Rücknahmen. |
| MU5 · Übersicht | Tag aus der Liste ausgewählt, Smartphone auf Tablet gedreht, letzten Termin und Rückkehr zur nächsten Abholung geprüft. Der gemeinsame Ausblick zeigt 35 Tage, dazu die nächste bekannte Abholung weiter entfernter Tonnen und spätere Verschiebungen. |
| MU6 · Dashboard | S, M und L unterscheiden „1 von 2 draußen“ von vollständig rausgestellt. Abhaken aus M aktualisierte den Tagesstatus. Im Bearbeitungsmodus waren die Widget-Aktionen gesperrt. Der Widget-Einstieg führte nach vorherigem Monatsbesuch zurück zur nächsten Abholung. Ohne Zuständigkeiten waren keine Avatare sichtbar. |

**Prüfumfang.** Je 256 Geometrieprüfungen der Tageskarte und der drei Widgets zusammen mit zwei gleichzeitig fälligen Tonnen. Acht Formate, acht Stile, zwei Modi und beide Sprachen im lokalen Edge-Build. Keine abgeschnittenen Aktionen in dieser Matrix. Der dauerhafte Browser-Test prüft zusätzlich die zweite Aktion, eine Terminkollision und den Wechsel in den Designer. Für die Geräteabnahme bleiben Android-Hardware, eine reale kommunale Datei, Live-Synchronisierung und gesprochene Befehle offen.

## 05 Timer

**Ausgangslage · 22. Dezember 2026 · `16d5858`.** In der Küche muss man im Vorbeigehen sehen, was als Nächstes klingelt. Am Handy will man diesen Timer sofort pausieren oder verlängern. Ohne laufenden Timer führt die Zeitwahl. Der Verlauf bleibt eine Nebenaktion im Kopf, die gemeinsame Wapp ohne Personenfilter.

### Erster Blick

Wally hell, identische Testdaten: Nudeln laufen noch 07:12, Tee pausiert bei 01:25. **15:00 ist die Vorgabe für einen neuen Timer**, nicht die Restzeit. Auf dem Tablet lässt sich das durch den Vergleich erkennen. Auf dem Smartphone sieht man zunächst nur die Vorgabe.

**Beibehalten.** Der Drehregler reagierte beim Ziehen über rechts, unten und links mit 15, 30 und 45 Minuten. Bild auf erhöhte die Vorgabe von 15 auf 20 Minuten. Zahlenfeld und Schritttasten ergänzen die Geste. Pause, Verlängern, Weiter und vorzeitiger Abschluss funktionierten bei einem kurzen Timer. Küche, Fokus und Alltag bieten je sechs passende Vorlagen.

### Befunde und Abnahmekriterien

| Fall | Beobachtung | Vorschlag zur Nachprüfung |
| --- | --- | --- |
| TM1 · Alarm, hoch | Zwei Stellen markieren abgelaufene Timer als fertig. Im simulierten Ablauf schrieb die [Wapp](src/timer/TimerModule.tsx) nach ihrem 500-ms-Takt den Verlauf, ohne die Benachrichtigung auszulösen. Der [globale Timer](src/timer/store.ts) fand danach keinen neuen Abschluss. In umgekehrter Reihenfolge kam der Vibrationsaufruf. | Nur eine Stelle soll abschließen und benachrichtigen. Die Ansicht aktualisiert nur die Anzeige. Bei geöffneter Wapp, auf dem Dashboard und nach Rückkehr genau ein Protokolleintrag je Timer und die erlaubte Rückmeldung. Ton, Ansage und Ruhezeit am Gerät prüfen. |
| TM2 · Bestehender Timer geht verloren, hoch | Erst Tee, dann achtmal Nudeln gestartet. Nach dem neunten Start blieben acht Nudeltimer. Tee verschwand ohne Warnung oder Abschluss, weil [addTimer](src/timer/store.ts) die Liste abschneidet. | Bei acht belegten Plätzen den nächsten Start verständlich ablehnen, keinen Timer verdrängen. Auch Vorlagen, Wiederholen und Sprachsteuerung dürfen dann keinen Erfolg melden. |
| TM3 · Sichtbarkeit | Das [Namensfeld](src/timer/timer.css) übernimmt in einer Spalte eine Höhe von 200 px. Auf 360 × 740 nach dem Start endet der Knopf bei y = 695, der sichtbare Inhalt bei 671. Bei 390 × 844 beginnt die erste Pause-Taste bei y = 885, auch beim Einstieg übers Widget. | Name einzeilig, Schritttasten in einer Reihe. Die beiden Testtimer mit Restzeit und Bedienung sowie den Start vollständig zeigen. Bei vielen Timern den angewählten Timer in Sicht bringen. |
| TM4 · Start und Grenzen | „Direkt starten“ war aus. Trotzdem lief „Tee ziehen“ sofort los. [Die Wapp](src/timer/TimerModule.tsx) erzwingt auch beim Wiederholen den Start. Der Regler reicht per Zeiger bis 60, das Zahlenfeld bis 180. Bei laufenden 180 Minuten ergab „+5m“ 3:05:00, gespeichert waren weiterhin 180 Minuten Gesamtdauer. | Vorlagen und Wiederholen sollen die Einstellung beachten. „Timer starten“ und ausdrückliche Sprachbefehle bleiben direkt. Die 60-Minuten-Skala erklären, über eine Stunde eindeutig anzeigen. Am 180-Minuten-Limit für laufende und pausierte Timer dieselbe Grenze anwenden. |
| TM5 · Aktionen und Verlauf | Pause ist 42 px hoch. Im Verlauf messen Wiederholen und Löschen 34 × 34 px. Einzeln löschen wirkt sofort. „Verlauf leeren“ öffnet einen zweiten Dialog. Von 32 Testeinträgen sind nur 30 sichtbar, die Sammelaktion betrifft alle. | Mindestens 44 × 44 px. Abschließen und Abbrechen eindeutig benennen. Einzelnes Löschen rückgängig machen, alle gespeicherten Zeilen mit Datum zugänglich machen, Leeren in derselben Dialogebene bestätigen. |
| TM6 · Widget, hoch | Bei pausiertem Tee und laufenden Nudeln führt die kürzere Pause. Kommt die fertige Pizza dazu, steht „Fertig!“ bei Tee und 01:25. Pizza fehlt in allen drei Größen. [Die Sortierung](src/dashboard/widgets/TimerWidget.tsx) trennt Status und zugehörigen Namen. | Name und Zustand zusammenhalten. Ohne offenen Abschluss führt der nächste tatsächlich laufende Timer. Nach dem Antippen muss der angezeigte Timer in der Wapp sichtbar sein. |

### Entwurf der Wapp

**A · Nur das Feld verkleinern** spart Platz, lässt die neue Zeit aber vor der laufenden stehen. **B · Empfehlung:** Auf dem Smartphone zuerst die Timer, danach der Regler. Ohne Timer entfällt die Liste. Auf dem Tablet bleibt der Regler links, rechts bekommt jeder Timer eine Zeile. Pause oder Weiter und „+5 Min.“ bleiben direkt erreichbar. „…“ bündelt Abschließen und Abbrechen. Das kostet dort einen Tipp, trennt aber die beiden Aktionen von den häufigen Zeitkorrekturen.

**Messung der statischen Layoutprobe.** Bei 390 px beginnt „Pause“ bei y = 118 statt 885. Auf 360 × 740 endet der Start bei y = 601 statt 695. Im flachen Querformat stehen Zeitwahl und Timer nebeneinander. Bei 1024 × 768 sinkt der zusätzliche Scrollweg mit den beiden Timern von 254 auf 0 px. Ab drei Timern mobil prüfen, ob eine Zusammenfassung mit „Alle Timer“ die Zeitwahl besser erreichbar hält als eine durchgehende Liste.

### Entwurf der Widgets

| Heute · S, M und L | Vorschlag · dieselben drei Timer |
| --- | --- |
|  |  |

**S** nennt die fertige Pizza und zählt weitere Timer. **M** hält die fertige Pizza im Kopf und zeigt im Ring die laufenden Nudeln samt Endzeit. **L** ergänzt den pausierten Tee mit Restzeit. Ein Tipp soll die Wapp öffnen, ohne den Alarm zu quittieren. Nach der Rückkehr bleibt die Dashboard-Seite erhalten.

### Vorläufige Bewertung vor der Entscheidung

| Kriterium | / 5 | Begründung |
| --- | ---: | --- |
| Orientierung | 3 | Mobil dominiert eine noch nicht gestartete Zeit. |
| Fokus | 2 | Die laufende Zeit und ihre Aktionen liegen zu weit unten. |
| Einfachheit | 4 | Regler, Schritttasten und Vorlagen sind direkt verständlich. |
| Eigenständigkeit | 5 | Drehregler und Ringe verbinden Zeitwahl und Countdown. |
| Konsistenz | 2 | Startoption, Zeitgrenze und Widget-Status widersprechen der Bedienung. |
| Raumnutzung | 2 | Viel Leerfläche im Namensfeld, Umbrüche bei den Aktionen. |
| Interaktion | 2 | Gute Gestenalternativen, aber kleine Ziele und unbemerkter Timerverlust. |
| Ästhetik | 4 | Ruhige Grundform, ungleich verteilte Inhalte in den Karten. |

**Prüfumfang.** Lokaler Produktionsbuild, isolierte Browserprofile und kontrollierte Testzeit. 256 Geometrieprüfungen der Ist-Ansicht: acht Formate von 360 × 740 bis 1440 × 900, acht Stile, hell und dunkel, Deutsch mit zwei und Englisch mit acht langen Timern. Keine horizontale Überbreite der Seite oder Timer-Scrollfläche. Auf allen drei Smartphone-Breiten lag die erste Pause-Taste in jeder Kombination außerhalb des ersten Blicks. Widgetvergleich und Layoutproben in Wally hell. Die Entwürfe sind keine Funktionsprüfung. Android-Hardware, Hintergrundbetrieb bei gesperrtem Bildschirm, hörbarer Alarm, Sprachbedienung und Live-Synchronisierung sind nicht abgenommen.

### Nachprüfung Timer

**Variante B ist umgesetzt.** Auf dem Tablet stehen die Timer neben der Zeitwahl, mobil davor. Zwei Timer sind direkt sichtbar, weitere lassen sich aufklappen. Fertige Timer bleiben bis zum Schließen sichtbar.

- **TM1 und TM2.** Nur die zentrale Ablaufprüfung schließt Timer automatisch ab. Simulierter Ablauf in der geöffneten Wapp: ein Protokolleintrag und ein Vibrationsaufruf. Der neunte Start ließ alle acht Einträge unverändert und meldete den Platzmangel. Die Sprachsteuerung meldet in diesem Fall keinen Erfolg.
- **TM3.** 256 Geometrieprüfungen mit je zwei Timern über acht Formate, acht Stile, beide Modi und zwei Belegungen (Deutsch, Englisch mit langen Namen und Stundenanzeige). Start und Countdown-Aktionen blieben sichtbar, die geprüften Ziele mindestens 44 × 44 px groß.
- **TM4 und TM5.** Bei ausgeschaltetem Direktstart warteten Vorlage und Wiederholung auf „Starten“. Der ausdrückliche Start lief sofort. Verlängerung endet auch laufend bei 180 Minuten. Einzelnes Löschen und Rückgängig, Abbruch des Leerens mit nur einem offenen Dialog und Wiederholen im Browser geprüft. Der Verlauf zeigt alle gespeicherten Einträge mit Datum.
- **TM6.** S, M und L benennen die fertige Pizza. M und L zeigen die laufenden Nudeln im Ring, L zusätzlich den pausierten Tee. Der Einstieg über M zeigte Pizza und Nudeln ohne Quittieren.

**Gerät offen.** Hörbarer Alarm, Sprache und Ruhezeit, Android im Hintergrund und bei gesperrtem Bildschirm sowie Live-Synchronisierung bleiben separat zu prüfen.

## 06 Einkauf

**Ist-Zustand · `2a953a8` · 22. Dezember 2026.** Beim Planen will der Haushalt sehen, was schon auf der Liste steht. Im Laden zählt, wie viel von welchem Artikel noch fehlt. Der erste Blick funktioniert: am Tablet stehen Produkt und gewählte Menge direkt nebeneinander, mobil führt die gruppierte Liste. Die Acht zählt verschiedene Artikel, nicht Stücke.

**Beibehalten.** Kein Personenfilter, kein globales Plus, keine neue Funktionszeile. Die Abteilungsfarben verbinden Liste und Vorrat. Dort erhöht ein Tipp die Menge, Minus korrigiert sie. In der Liste bedeutet ein Tipp dagegen „alles davon gekauft“. Der Hinweis erklärt diesen Wechsel. Bei 390 px passen alle acht Artikel, bei 1280 px reicht die letzte Kachel bis über den unteren Rand der linken Scrollfläche. Das Vollbild zeigt auch den langen Namen vollständig und führt mit Escape zurück. Kein Anlass, die [geschützte Arbeitsfläche](DESIGN_SYSTEM.md#ausnahme-einkauf) umzubauen.

### Funktionsrisiken und Gegenmaßnahmen

| Fall | Befund | Empfehlung und Kriterium für die Nachprüfung |
| --- | --- | --- |
| **E1 · Löschumfang, hoch** | Neun gespeicherte Positionen, darunter Handseife aus der WG. Nach Deaktivieren der WG zeigt die [Wapp](src/shopping/ShoppingModule.tsx) acht. Der Dialog bestätigt acht, [Leeren](src/lib/shoppingActions.ts) entfernt **alle neun**. Rückgängig stellte alle neun wieder her. | Nur die beim Öffnen sichtbaren und beim Bestätigen noch unveränderten Positionen entfernen. Unbekannte, geänderte und neue Einträge erhalten. Keine Namen gesperrter Inhalte verraten. WG wieder aktivieren: Die Seife muss auch ohne Rückgängig noch da sein. Rücknahme darf neue Mengen nicht überschreiben. |
| **E2 · Lesezugriff, hoch** | **Codebefund, kein Live-Test:** [Sitzung](src/lib/hooks.ts) merkt sich „Vorrat“. Bei Rollenwechsel entfällt der Vorrat samt Umschalter. Bis 760 px blendet [CSS](src/shopping/shopping.css) bei `shop-show-pantry` auch die Liste aus. Damit droht eine leere Ansicht ohne Rückweg. | Ohne Schreibrecht ausschließlich „Liste“ als gültige Ansicht zulassen. Wechsel im offenen Vorrat und nach Wiedereinstieg prüfen, auch beim Drehen. Kein schreibendes Widget, Lesestatus auch in S verständlich. |
| **E3 · Widget-Einstieg und Reihenfolge** | Bei 390 px: Vorrat → Übersicht → Kopf von M öffnet wieder Vorrat. Nach Abhaken und Rückgängig stehen Äpfel im [Widget](src/dashboard/widgets/ShoppingWidget.tsx) hinter Tomaten und Bananen. Die Wapp sortiert innerhalb der Abteilung nach `addedAt`, das Widget nicht. | Nur den gezielten Widget-Aufruf zur Liste führen. Normaler Wapp-Wechsel merkt sich weiterhin den Bereich. Gleiche Sortierung in beiden Ansichten, nach Rückgängig wieder Äpfel zuerst. Zurück zur selben Dashboard-Seite. |
| **E4 · Abhaken im Widget** | M, T und L haben bei 1280 px nur 34 px hohe Ziele. „Äpfel abhaken“ verschweigt die Menge 6. Der schmale Ausschnitt kürzt „Haferdrink ungesüßt“. Tippen entfernt die ganze Position. | Vollständige Namen und Mengen, mindestens 44 × 44 px, zugänglicher Name wie in der Wapp. Unklare oder abgeschnittene Zeilen nicht zum Abhaken anbieten. Doppeltipp, Rückgängig, Tastatur und gesperrte Inhalte im Dashboard-Editor prüfen. |
| **E5 · Treffsicherheit und Gesten** | Bei 390 px messen Leeren und Vollbild je 38 × 36 px, der Umschalter ist 40 px hoch. Bei 360 px misst Minus je nach Dichte 30, 24 oder 21 px im Quadrat. Daneben erhöht ein Tipp die Menge. Mehrere Abteilungen lassen sich über [langes Drücken](src/lib/hooks.ts) kombinieren. | Separater Barrierefreiheitsentscheid, kein Redesign. Nur kollisionsfreie Trefferflächen vergrößern. Kein unsichtbares Überdecken der Plus-Fläche. Wo das nicht passt, eine alternative Mengenbedienung gesondert abstimmen. Mehrfachwahl auch ohne Halten zugänglich machen. Umschalter, Dichte, sichtbare Artikel und Scrollpositionen als Vergleich festhalten. |

**Übergreifend.** E1 betrifft die Grenze zwischen Wapps: [Kataloge](src/modules/shoppingProviders.ts) hängen von der Aktivierung ab, die Einkaufsliste bleibt gespeichert. Auch Sprachaktion, Sicherungsimport und Familien-Sync auf denselben Löschumfang prüfen. Keine pauschale Auflösung ausgeblendeter Produktnamen. Die [Galerievorschau](src/dashboard/previewData.ts) verwendet `cheese`, der [Katalog](src/lib/shopping.ts) kennt etwa `gouda`, aber keine ID `cheese`. Für die Vorschau eine echte ID verwenden und alle fünf Positionen nachweisen.

### Entwurf für den Sonderfall beim Leeren

| Ist · neun gespeichert, acht sichtbar | Vorschlag · nur die acht sichtbaren entfernen |
| --- | --- |
|  |  |

Der Zusatz erscheint nur im Konfliktfall. Abbrechen ändert nichts. Nach der Bestätigung bleibt Rückgängig erreichbar. Alternative: Leeren bei unvollständigem Katalog ganz sperren. Das schützt die Daten, blockiert aber auch den Einkauf der sichtbaren Artikel.

### Entwürfe für die vier Widgets

**A · Dichte Darstellung behalten.** Die vorhandenen Artikel bleiben innerhalb der Kachel scrollbar, mit größeren Zielen und lesbaren Mengen. Vorteil: Jeder Artikel bleibt direkt abhakbar. Nachteil: Auf dem Smartphone konkurrieren zwei vertikale Scrollbereiche und die letzte Zeile kann angeschnitten bleiben.

**B · Vollständige Auswahl, empfohlen.** S zählt und zeigt Produktbilder. M zeigt hier vier von acht, T mobil fünf mit Hinweis auf drei weitere, am Tablet alle acht. L ergänzt bei ausreichender Höhe die Abteilungsnamen. Lange Namen dürfen umbrechen. Die tatsächliche Höhe entscheidet, nicht eine feste Zeilenzahl. Der Kopf und „weitere“ öffnen die Liste, nur eine vollständige Artikelzeile hakt ab. Der Preis ist ein zusätzlicher Tipp für Artikel außerhalb des Ausschnitts.

**Tablet · Ist und statischer Entwurf B** · Gleiche acht Artikel in S, M, T und L.

**Smartphone · Ist und statischer Entwurf B** · Erster Ausschnitt der scrollbaren Dashboard-Seite.

### Vorläufige Bewertung Einkauf

| Kriterium | / 5 | Begründung |
| --- | ---: | --- |
| Orientierung | 4 | Liste und Menge klar, Widget führt teils zum falschen Bereich. |
| Fokus | 5 | Im Laden steht das Abhaken im Mittelpunkt, beim Planen der direkte Vergleich. |
| Einfachheit | 4 | Ein Tipp genügt. Die Mehrfachwahl der Abteilungen ist schwer zu entdecken. |
| Eigenständigkeit | 5 | Produktbilder und Abteilungsfarben verbinden beide Arbeitsschritte. |
| Konsistenz | 2 | Löschumfang, Reihenfolge und Widget-Einstieg weichen von der Anzeige ab. |
| Raumnutzung | 4 | Gute Aufteilung, große Kachel nutzt den zusätzlichen Platz kaum. |
| Interaktion | 3 | Direkte Mengenwahl und Rückgängig helfen, kleine Ziele begünstigen Fehlgriffe. |
| Ästhetik | 4 | Ruhige Gruppen in der Liste, unregelmäßige Zeilen und gekürzte Namen im Widget. |

**Prüfumfang.** Lokaler Chrome-Produktionsbuild mit isolierten fiktiven Daten, externen Seitenaufrufen gesperrt und reduzierter Bewegung. Je 256 Geometrieproben für Wapp und Dashboard: acht Formate von 360 × 740 bis 1440 × 900 einschließlich 844 × 390 und 768 × 1024, acht Stilattribute, beide Modi, DE mit acht und EN mit 32 Positionen. Keine horizontale Überbreite des Dokuments. Vollbildtaste in allen Wapp-Proben unter Sollgröße, in jeder Dashboard-Probe mindestens ein gekürzter Artikelname und ein zu kleines Artikelziel. Kein vollständiger Kontrast- oder Bediennachweis.

**Bedienprobe.** Einstieg über Wapps und Widget, leere Liste, Milch trotz Obstfilter gesucht, Menge 2 → 3 → 2, Suche beim Drehen erhalten. Eigenen Artikel abgebrochen und anschließend angelegt. Symbolauswahl geöffnet und geschlossen. Vollbild, Abbruch des Leerens, Einzel- und Sammelrücknahme sowie Doppelklick im Widget mit anschließender Rücknahme geprüft. Die Entwürfe sind nur statische Browserbilder. Offen: Entscheidung E1–E5 und A/B, tatsächlicher Rollenwechsel, Live-Sync, Sprachbedienung, Barcode, Offline-Neustart, vollständige Tastatur- und Geräteabnahme. Keine Änderung der App.

### Nachprüfung Einkauf

**Entscheidung: E1–E5 und Variante B.** Die Aufteilung und der mobile Umschalter bleiben erhalten. Dieselben acht Artikel in Wally hell:

- **E1.** Acht sichtbare Artikel entfernt. Die WG-Handseife blieb gespeichert, Rückgängig stellte die anderen acht wieder her. Ein Mengenwechsel durch den lokalen Familienadapter machte die veraltete Bestätigung unwirksam. Der Sprachbefehl erhält nicht verfügbare Einträge ebenfalls. Die Rücknahme überschreibt keine neu eingetragene Menge.
- **E2.** Im Vorrat bei 390 px vom Editor zum Leser gewechselt. Liste sichtbar, Vorrat und Umschalter nicht vorhanden. Auch nach dem Wiedereinstieg aus den schreibgeschützten Widgets blieb die Liste sichtbar.
- **E3 und E4.** Das Widget öffnet die Liste. Nach Doppelklick und Rückgängig waren Äpfel wieder vor Tomaten und Bananen. Tablet: vier vollständige Artikel in M, acht in T und L, in L nach Abteilungen gruppiert. Smartphone: T zeigt fünf Artikel und nennt drei weitere. Die Galerie verwendet Gouda.
- **E5.** Leeren, Vollbild und Zoom haben größere Bedienflächen. Am Ende der Abteilungsleiste ermöglichen „Mehrfachauswahl“ und „Mengen ändern“ die Bedienung ohne langes Drücken oder Treffen des kleinen Minus. Zwei Abteilungen ausgewählt, sechs Äpfel auf fünf reduziert. Der Dialog korrigiert bis eins; Entfernen bleibt eine bewusste Aktion außerhalb des Dialogs. Die originalen Minus-Tasten bleiben wegen der angrenzenden Hinzufügen-Fläche kleiner als 44 px. Keine unsichtbare Überlagerung der Kachel.

**Umfang.** Je 256 Geometrieproben wie oben mit der fertigen Wapp und den Widgets. Keine horizontale Überbreite des Dokuments, keine angeschnittenen sichtbaren Widget-Artikel. Leeren, Vollbild und sichtbare Widget-Artikel mindestens 44 × 44 px. Dauerhafter Browserlauf mit unbekannter Artikel-ID, Rückgängig, Mengenansage im zugänglichen Namen und Widget-Einstieg. Der Rollenwechsel lief separat im lokalen Entwicklungsbuild ohne externes Backend. Android, echte Synchronisierung, gesprochene Befehle, Barcode und Offline-Neustart bleiben offen.

## 07 Kalender

**Ziel.** Dienstag, 22. Dezember 2026, 10:15 Uhr. Wer muss um elf wohin? Am Tablet die Woche im Blick behalten, unterwegs beide parallelen Termine lesen und einen weiteren für heute anlegen. Wally hell, vier fiktive Personen, zwölf lokale Einträge einschließlich einer wöchentlichen Serie. Lokaler Produktionsbuild, keine externen Kalender.

**Erster Blick.** Heute und die aktuelle Uhrzeit finde ich sofort. Wer um elf zum Zahnarzt muss, kann ich selbst auf dem Tablet nicht ablesen. Auf dem Smartphone bleiben zwei schmale Farbflächen. Erst die Agenda zeigt Zahnarzt und Elterngespräch getrennt mit Namen der Termine; rechts sind Avatare beschnitten. Der Reiter liegt zunächst außerhalb des sichtbaren Ausschnitts.

**Beibehalten.** Wochenraster am Tablet, Zeitlinie, Personenfarben, Heute und Schnellanlage. Der Filter „Mia“ zeigte den Zahnarzt, nicht das Elterngespräch; gemeinsame Termine behielten die anderen Beteiligten. Einstellungen trennen Quellen, Ansicht und Ferien. Beide Widgetköpfe öffneten den Kalender.

**Bewertung des Ist-Zustands** · Orientierung **4** – heute klar markiert. Fokus **3** – Plus sichtbar, Zieldatum unklar. Einfachheit **3** – lesbare Liste erst nach Ansichtswechsel. Eigenständigkeit **4** – Zeitlinie und Personenstreifen helfen. Konsistenz **2** – Heute aktiv, Anlage teils im Vormonat. Raumnutzung **2** – schmale Spalten verlieren Inhalte. Interaktion **2** – winzige Ziele, unklarer Löschumfang. Ästhetik **3** – ruhig am Tablet, viele Textfragmente mobil.

### Funktionsrisiken und Empfehlungen

1. **K1 · Serien schützen – höchste Priorität.** Zwei offene Dialoge, Frage nach einem einzelnen „lokalen Termin“. Nach Bestätigung fehlte der komplette Datensatz „Schwimmtraining“ einschließlich aller Folgetermine bis 26. Januar. Auch Bearbeiten öffnet den Seriendatensatz. Detail und Editor müssen den Umfang vorab benennen: nur dieses Vorkommen oder ganze Serie. Für Einzeländerungen vorhandene Ausnahmen und Überschreibungen mit ursprünglichem Vorkommensdatum nutzen. Serienlöschung in einem eigenen Schritt desselben Dialogs ausdrücklich bestätigen. Bei zwischenzeitlicher Änderung neu prüfen. Verschobene Vorkommen und Abbruch nachtesten.
2. **K2 · Datum vor der Anlage eindeutig machen.** Am 22.12. öffnete „+“ in der Woche den 21.12., im Monat den 30.11., im Jahr den 01.01.; drei Tage und Agenda den 22.12. Ursache: Rasteranfang statt Zieldatum. Explizit gewählten Tag bevorzugen, sonst heute im angezeigten Zeitraum, sonst ersten Tag der bezeichneten Periode ohne Randtage. Datum im Editor sichtbar lassen; direkt gewählte Uhrzeit und Personen erhalten. Keine falsche Speicherung behauptet: Anlage jeweils abgebrochen.
3. **K3 · Paralleltermine lesbar und erreichbar machen.** Bei 390 px maß der Zahnarzt 17 × 18 px, das Elterngespräch 17 × 38 px. Keine überlappenden unsichtbaren Trefferflächen. Mobil A bevorzugen; am Tablet bei Platzmangel eine lesbare gemeinsame Aktion „2 parallel“ mit Tagesliste. Zeitraster und expliziten Tageszugang erhalten.
4. **K4 · Monat, Jahr und Agenda an die Breite anpassen.** Im Monat sind „+4 weitere“ und Uhrzeiten abgeschnitten, im Jahr ist bereits die dritte Spalte unvollständig. Monat mit Anzahl statt Textresten und erreichbarer Tagesliste, Jahr mit passenden Spalten und Monatszugang, Agenda mit Platz für Teilnehmer und umbrechenden Titeln. Vor/zurück auch ohne Wischen erreichbar machen. Ansichtsreihenfolge und gespeicherte Startansicht nicht verändern.
5. **K5 · Termine: Morgen darf nicht verschwinden.** M/T/L am Tablet, mobil, XL unten. XL mobil: 663 px Inhalt bei 345 px Breite, horizontal verborgen. Beide morgigen Termine stehen außerhalb des sichtbaren Widgets. Zwei Spalten nur bei ausreichend Platz, sonst untereinander. In T Zeit über Titel statt „P…“, M nur ganze Zeilen und Restzahl nach Tag. Vollständige Liste weiter erreichbar halten.
6. **K6 · Familie heute: vollständige Personenzeilen.** Tablet, Smartphone, L/XL. In M verblasst Finn am Rand; in T fehlt Platz für die Titel. Vollständige Zeilen und „+1 weitere Person“ statt halbem Avatar, zusätzliche Personen weiter erreichbar. Personenanzahl von weiteren Terminen pro Person unterscheiden. Schulzeit, Aufgaben und Gerätefilter erhalten.

### Entwürfe und Entscheidung

**A – Empfehlung für die schmale Woche.** Sieben Tage bleiben direkt wählbar, darunter stehen alle Termine des gewählten Tages mit Uhrzeit und Beteiligten. Beide 11-Uhr-Termine sind ohne weiteren Tipp lesbar. Nachteil: Freie Zeitfenster über mehrere Tage erkennt man schlechter. Dafür bleibt die separate Mehrtagesansicht als Raster erhalten.

**B – Alternative.** Zeitraster im Vordergrund, parallele Einträge bündeln und Tagesliste auf Abruf. Die Skizze zeigt den Dreitagesausschnitt. B bewahrt den räumlichen Vergleich, braucht aber einen zusätzlichen Schritt für Details. Die Skizzen sind keine implementierten Ansichten oder maßstäblichen Abnahmen.

**Übergreifend und Potenzial.** Tagesliste aus der Agenda ableiten statt einen weiteren Ansichtsmodus einzuführen. Gerätebeschränkungen und aktive Filter beim Wechsel nicht stillschweigend aufheben. Widget-Restzahlen bei langen Namen und Textvergrößerung anhand der verfügbaren Fläche bestimmen.

### Nachprüfung Kalender

**Entscheidung: K1–K6 mit Variante A.** Gleiche Beispieldaten wie beim Ist-Vergleich. Die schmale Woche verwendet die bestehende Agenda für einen Tag. Kein zusätzlicher Startmodus. Das Tablet behält sein Zeitraster.

- **K1.** Einzeltermin oder Serie direkt im Detail wählen. Schwimmtraining vom 22. auf den 23. verschoben, dann nur dieses Vorkommen entfernt. Gespeichert blieb die Serie mit Ausnahme für das ursprüngliche Datum 22.12. Am 29.12. war das Training weiterhin sichtbar. Ganze Serie löschen öffnete genau einen Dialog; abgebrochen. Ein geänderter Quelldatensatz sperrt die veraltete Aktion. Dauer ganztägiger Termine, Zeitzone und Wiederholungsregel bleiben Serieneigenschaften. Sprachbefehle löschen keine Serien mehr; die Antwort verweist auf den Kalender.
- **K2.** „+“ öffnete in allen fünf Reitern den 22.12., nach Auswahl von Mittwoch den 23.12. Nach Scrollen in den Januar war der 01.01.2027 vorbelegt, nach „Heute“ wieder der 22.12.2026. „Probefahrt“ aus der Monats-Tagesliste am 22.12. gespeichert.
- **K3 und K4.** „2 parallel“ am Tablet öffnet die Tagesliste. Gebündelt werden enge, gleichzeitig überlappende Termine ohne Schulband. Bei gestaffelten Überschneidungen oder Schulfächern bleibt das Raster erhalten. Mehrtagessicht, Monat, Jahr und Agenda nach der Einzelabsage. Die Vor-/Zurück-Tasten ergänzen die Gesten. Kleine Zeitblöcke und einzelne Ziffern im Jahresraster können weiterhin unter 44 px bleiben; über Tageskopf bzw. Monatstitel gibt es größere Zugänge.
- **K5.** Termine Tablet, mobil, L/XL mobil. Beide morgigen Termine sind in XL sichtbar. Bei weniger Platz öffnet die Restzahl die vollständige Liste.
- **K6.** Familie Tablet, mobil, L/XL. Die Restzahl zählt Personen statt Termine. Alle vier Personen sind auch aus M erreichbar.

**Umfang.** 768 lokale Geometrieproben: Woche und beide Widgettypen, acht Stile × zwei Modi, DE/EN und acht Formate von 360 × 740 bis 1440 × 900 einschließlich Querformat. Geprüft wurden horizontale Überbreiten, sichtbare Widgetzeilen und Bedienflächen von Wochenleiste, Agenda, Restzahlen und Pfeilen. Kein Ersatz für eine Sichtabnahme jeder Kombination. Offen bleiben Android, reale Kalenderquellen und Synchronisationskonflikte, gesprochene Befehle sowie die vollständige Geräteabnahme mit Schulstunden und Gesten.

## 08 Geburtstage

**Ziel.** Wem gratulieren wir heute, wann ist die Feier und wie alt wird die Person im gewählten Jahr? Lokaler Produktionsbuild, Wally hell, 22. Dezember 2026, acht fiktive Geburtstage. Anna und Ben haben heute Geburtstag, Clara morgen. Anna hat noch eine Feier vom 24.12.2025 gespeichert, Ben feiert heute um 16 Uhr.

**Erster Blick.** Anna fällt sofort auf. Ben hat genauso heute Geburtstag, steht aber neben den kommenden Anlässen. „Dezember · 3“ zählt nur die übrigen drei. Auf dem Smartphone belegt das Plus eine eigene Zeile. Die Feier vom Vorjahr wirkt wie der nächste Termin.

**Beibehalten.** Persönlicher Charakter, Monatsgruppen, Suche, verdeckte Geschenkideen, optionale Jahresansicht und Kalenderfreigabe. Die Regel für den 29. Februar bleibt: Jonas erscheint 2027 am 28. Februar. Leerzustand und Import bieten einen direkten Einstieg; im Web nur die tatsächlich verfügbare vCard-Quelle erklären.

**Bewertung des Ist-Zustands.** Orientierung **3** – zweite Person leicht zu übersehen. Fokus **3** – eine Person dominiert unabhängig von der Zahl der Geburtstage. Einfachheit **3** – Jahresliste mobil weit entfernt. Eigenständigkeit **4** – festlich und persönlich. Konsistenz **2** – Alter wechselt beim Öffnen. Raumnutzung **3** – großzügiges Tablet, eigener Plus-Streifen mobil. Interaktion **2** – Geschenkaktionen klein und ohne Rücknahme. Ästhetik **3** – viele wiederholte Heute-Hinweise und farbige Marken.

### Funktionsrisiken und Empfehlungen

1. **G1 · Feierdatum und Uhrzeit.** Die Feier von 2025 steht ohne Jahr in Vorschau und Widget. Beginn 16:00, Ende 15:00 ließ sich speichern. Dabei entfiel die Endzeit; mit demselben Datensatz auf den Testtag gelegt zeigte der Kalender 16:00–18:00. Vergangene Feiern nur im Detail mit Jahr und „Vergangen“ anzeigen, nie automatisch fortschreiben oder löschen. Ende ohne Beginn und Ende vor oder gleich Beginn erklären und Speichern sperren. Bei bewusst leerem Ende die zweistündige Kalenderdauer vorab nennen.
2. **G2 · Jahresbezug erhalten.** 2027: Liste „wird 31“, Detail „Heute! · wird 30“. Die Detailansicht berechnet immer das nächste Vorkommen. Den gewählten Geburtstag mit Jahr, Alter und passendem Anlass aus Jahresliste, Raster und Mehrfachauswahl übernehmen. Geburtstag und einmalige Feier getrennt behandeln. Auch vergangene Jahre und Schaltjahre prüfen.
3. **G3 · Geschenke und Löschumfang.** Archivieren und Entfernen liegen als 30 × 30 px große Nachbarn zusammen. Ein Tipp auf × entfernte den Töpferkurs sofort. Das Archiv bewahrt nur Titel und Jahr. Ziele auf mindestens 44 px vergrößern, beide Aktionen mit vollständiger Rücknahme absichern, Geschenknamen nicht im Toast verraten. Geburtstag löschen öffnete zwei Dialoge gleichzeitig. Stattdessen Editorzustand erhalten und nur eine Bestätigung zeigen, die Feier, Ideen und Archiv einschließt. Bei zwischenzeitlich geändertem Datensatz erst erneut prüfen.
4. **G4 · Alle am selben Tag gleich gewichten.** Den frühesten Tag gruppieren, jede Person einzeln erreichbar machen. Danach nur verbleibende Anlässe zeigen, Monatszahlen eindeutig beschriften. Mobil Suche und Plus nebeneinander, Import im bestehenden Menü. Stilakzent statt eines zweiten Navigationsakzents.
5. **G5 · Jahresausblick mobil.** Auf 390 × 844 begann die Namensliste bei y = 3766 px. Zwölf Monatsziele mit Anzahl und direktem Sprung zu Namen, Raster auf Abruf. Tablet mit Raster und paralleler Liste erhalten. Suchtreffer und gewähltes Jahr beim Zurückkehren bewahren.
6. **G6 · Widgets und Einstieg.** Alle sechs Varianten, mobil, L und persönliches M. S zeigt nur Anna, M führt Ben unter „Demnächst“, T kürzt Namen, L schneidet Jonas an. Gemeinsamen Tag samt Anzahl priorisieren, vollständige Zeilen und Restzahl nach Platz. Persönliche Widgets ohne doppelte Namen und Altersangaben. Maximilians Countdown öffnete Annas Übersicht statt seiner Details. Personenwidget und Kalendereinstieg per stabiler ID gezielt öffnen. Bei fehlender Person keine andere einsetzen.

### Entwürfe und Entscheidung

**A – Empfehlung.** Ein gemeinsamer Tageskopf, darunter gleichwertige Personenzeilen. Datum und „Heute“ nur einmal. Bei einem Geburtstag bleibt die Einzelkarte erhalten. **B – Alternative.** Gleich große Einzelkarten mit eigenem Heute-Hinweis; stärker voneinander getrennt, aber mehr Platzbedarf. Der mittlere Entwurf zeigt bewusst 2027, die Tages- und Widgetentwürfe 2026.

**Entscheidung.** G1–G6 mit Variante A freigegeben.

### Nachprüfung Geburtstage

Lokaler Produktionsbuild mit denselben acht fiktiven Geburtstagen und festem Testdatum wie im Ist-Vergleich. Externe Browseranfragen blockiert.

- **G1 und G2.** Annas Detail 2027 zeigt „wird 31“. Die Feier vom 24.12.2025 ist als vergangen markiert und fehlt in den Vorschauen. Ende vor oder gleich Beginn und Ende ohne Beginn sperren Speichern. Bei leerem Ende wird die Kalenderdauer von zwei Stunden erklärt. Jahresliste, Mehrfachauswahl, Vorjahr, 29. Februar 2028 und Rückkehr zur gefilterten Liste geprüft.
- **G3.** Archivieren und Entfernen mit Rückgängig geprüft. Der Hinweis nennt keine Geschenkinhalte. Rücknahme gilt acht Sekunden für die letzte Aktion im offenen Detail. Die Löschbestätigung ersetzt den Editor, Abbrechen erhält den Entwurf. Eine simulierte Änderung aus einem zweiten Tab sperrte die Bestätigung.
- **G4 und G5.** Anna und Ben sind getrennt erreichbar und erscheinen nicht erneut unter Dezember. Auf 390 × 844 beginnt die Namensliste bei **470 statt 3766 px**. Mobil führen Monatstasten zu den Namen, das Raster lässt sich einblenden. Auf dem Tablet stehen Raster und Liste nebeneinander.
- **G6.** Alle sechs Widgetvarianten und Smartphone: gemeinsamer Tag, ganze Zeilen und Restzahl. Maximilians Countdown und Bens Kalenderfeier öffneten jeweils die richtige Person. Bei fehlender ID wurde kein fremdes Detail geöffnet.

**Nachweis.** `npm run check` (883 Tests), `npm run build` und `npm run test:ui` bestanden. 768 Geometrieproben (Tagesansicht, geöffnetes Jahresraster und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN). Nach Korrektur von 6 px Überbreite bei 360 px keine erfassten Überbreiten, zu kleinen geprüften Bedienelemente oder überlaufenden Widgetzeilen. Keine vollständige Funktionsabnahme von Import, Sprache, Familien-Sync oder Android-Kontakten. Echte Android-Geräteabnahme bleibt offen.

## 09 Essen

**Ziel.** Was essen wir als Nächstes, wer kocht und was fehlt noch? Am Wand-Tablet soll die Familie das im Vorbeigehen sehen. Am Telefon soll sie ein Gericht einplanen oder nur die Zuständigkeit ändern können, ohne das Rezept neu zu wählen.

**Ist-Zustand.** Lokaler Produktionsbuild, isoliertes Chrome-Profil, externe Anfragen blockiert. Wally hell, Dienstag 22. Dezember 2026, 17:15 Uhr. Vier fiktive Personen, 25 Rezepte, Mittagspasta von Ben, abends Mias Kartoffelsuppe. Die Suppe steht auch am Donnerstag im Plan.

**Erster Eindruck.** Das Karussell zeigt den heutigen Tag deutlich, aber nicht die Woche. Am Tablet nehmen zwei blasse, angeschnittene Nachbartage viel Platz ein. Am Telefon stehen zwei gleich beschriftete Pfeilpaare übereinander. Trotz hoher Karten ist der Pastaname abgeschnitten. Um 17:15 dominiert noch das Mittagessen.

**Beibehalten:** Gerichtssymbole, kochende Person, Freitext für „Bei Oma“, Rezeptvarianten, abhakbare Zutaten und Schritte. **Optimieren:** weniger Filter vor den Treffern, gut lesbare Namen und eindeutige Gesamtzeit. **Überdenken:** sofortiges Ersetzen und ungeprüftes Übertragen. **Potenzial:** Tabletfläche für Zutaten und nächste Tage verwenden. **Übergreifend:** dieselbe Mahlzeit in Plan, Kalender und Widget öffnen. Die geschützte Einkaufsarbeitsfläche einschließlich „Liste / Vorrat“ bleibt unverändert.

**Bewertung vor Umsetzung.** Orientierung **3** – heute deutlich, Woche schwer überblickbar. Fokus **2** – nächste Mahlzeit nicht hervorgehoben. Einfachheit **2** – Filtern verdrängt die Gerichte. Eigenständigkeit **4** – persönliche Rezeptkarten und Kochschritte. Konsistenz **2** – wechselnde Zeitangabe und verlorener Tag beim Einstieg. Raumnutzung **2** – große Karten, wenig sichtbare Planung. Interaktion **2** – abgeschnittene Aktionen, uneindeutiges Speichern. Ästhetik **3** – anschauliche Speisen, konkurrierende Rahmen und Farben.

### Befunde, Funktionsrisiken und Empfehlungen

1. **ES1 · Wochenplan und Vorschläge.** Wochen- und Tageswechsel trennen: eine Wochennavigation mit sieben direkt anwählbaren Tagen, Belegung auch ohne Farbe zeigen. Beim leeren Plan direkt zum Planen einladen. „Woche füllen“ trug am Dienstag auch am vergangenen Montag ein Gericht ein. Bei voller Woche kam erneut die Erfolgsmeldung. Stattdessen freie Abende ab heute vorab zeigen, nur bestätigte freie Plätze belegen, Änderungen seit Öffnen berücksichtigen und nur tatsächlich eingefügte Einträge rückgängig machen.
2. **ES2 · Gericht und Person.** Auf 360 × 740 blieben in Wally hell 28 px Rezeptliste, die Fußzeile ragte 43 px über den Dialog hinaus. Auch quer passt keine ganze Karte. Die Auswahl zeigt für die Suppe 10 statt 35 Minuten insgesamt. Ben wählen und „Schließen“ behielt Mia; erneuter Tipp auf dieselbe Suppe speicherte Ben, entfernte aber die Plan-Notiz „Ohne Pfeffer“. Empfehlung: Mahlzeit eindeutig benennen, Personenauswahl kompakt, Suche direkt, Filter und Freitext auf Abruf, keine Treffer erklären. Änderungen gemeinsam speichern oder abbrechen, Notizen erhalten, Entfernen rücknehmbar machen. Bei zwischenzeitlicher Änderung nicht überschreiben.
3. **ES3 · Rezeptbuch und Planintegrität.** Die Löschbestätigung öffnete einen zweiten Dialog und nannte beide Verwendungen nicht. Nach Löschen blieben zwei Verweise auf `soup` gespeichert, sichtbar war ein leerer Plan. Zufallsplanung übersprang den scheinbar freien Dienstag. Empfehlung: ein Dialog mit Anzahl und Folgen, betroffene Mahlzeiten bei Bestätigung als Freitext mit Name, Person und Notiz erhalten. Bereits fehlende Rezepte als reparierbar kennzeichnen. Editor bei Abbruch erhalten. Im Rezeptbuch öffnete Enter auf dem 32 × 32 px großen Herz das Rezept. Nach Bearbeiten und Speichern blieb ein abgewähltes Lieblingsrezept markiert (`favorite` und `favoriteIds`). Favoriten abwärtskompatibel vereinheitlichen, Karten- und Nebenaktionen trennen, mindestens 44 px. Filter bündeln und die Kochansicht quer weniger durch Kopf und Fuß einengen.
4. **ES4 · Einkauf vorab prüfen.** Im isolierten Wochenbeispiel war die Suppe zweimal geplant. Die Übertragung bündelte Kartoffeln und Milch korrekt nach Artikel, übergab aber je 1 ohne Angabe des Bedarfs. Ein zweiter Tipp erhöhte beide auf 2. Im Rezept wurden auch abgehakte Kartoffeln übertragen, die Meldung lag hinter dem Dialog. Empfehlung: eine prüfbare Auswahl in Essen, Rezeptbedarf etwa „2 × 800 g“ getrennt von Stückzahlen anzeigen. Vorhandene und abgehakte Zutaten abwählbar und zunächst nicht ausgewählt, keine automatische Umrechnung in Packungen. Mehrfachtipps sperren, Schreibrechte vor Übernahme prüfen, Teilerfolge und Fehler sichtbar melden. Kein Umbau von Einkauf.
5. **ES5 · Widgets S/M/L.** Tablet und Telefon: S zeigte um 17:15 Mittagspasta, mobil war der Avatar unten angeschnitten. M und L kürzten den Namen trotz freier Höhe. Bei alleiniger Samstagsplanung meldeten alle Größen am Dienstag „Noch keine Mahlzeiten geplant“, weil nur vier Tage betrachtet werden. „Woche füllen“ öffnet nur die Wapp. Empfehlung: nächste sieben Tage, Tag und Mahlzeit nennen, S auf die nächste Mahlzeit ausrichten, M/L mit ganzen Zeilen und Restzahl. Leertext zeitlich begrenzen und „Plan öffnen“ anbieten. Vorschlag für Plan und Widgets ohne gespeicherte Essenszeiten: ab 10 Uhr Mittag, ab 15 Uhr Abend priorisieren, frühere Mahlzeiten im Plan erreichbar lassen. Das ist eine Anzeigepriorität, keine automatische Erledigung.
6. **ES6 · Kontext bewahren.** Sowohl das Donnerstagswidget als auch der Donnerstagstermin öffneten Dienstag; beim Widget sogar zwei leere Felder. Datum und Mahlzeit übergeben, auch über Wochengrenzen. Bei entferntem Gericht den richtigen Tag statt eines Ersatzrezepts zeigen. Das in den Einstellungen ausgeblendete Frühstück blieb im Kalender sichtbar. Empfehlung: vorhandene Frühstückspläne behalten, bei deaktiviertem Frühstück in allen Vorschauen und im Kalender ausblenden; beim Einschalten wieder anzeigen.

**Messumfang.** 256 Geometrieproben der Gerichtsauswahl mit Frühstück und vier Personen: acht Formate × acht Stile × zwei Modi × DE/EN. In 96 Fällen war der Listenbereich niedriger als eine Rezeptkarte (360 × 740, 740 × 360 und 844 × 390). Bei 360 px überlief der Dialog in 26 von 32 Fällen. Die erste Personenauswahl „Offen“ blieb in allen 256 Fällen unter 44 px Höhe. Stichproben der übrigen Ansichten, keine vollständige Funktionsmatrix. URL-Import nur geöffnet, keine externe Übernahme. Live-Sync, Sprache und Android-Gerät offen.

### Entwürfe und Entscheidung

**A – Empfehlung.** Die nächste Mahlzeit steht im Mittelpunkt, sieben Tage bleiben direkt erreichbar. Das Tablet ergänzt Folgegerichte und Kochinformationen. **B – Alternative.** Eine Liste zeigt die ganze Woche mit freien Plätzen, dafür weniger Rezeptdetails auf den ersten Blick. Die Varianten sind Alternativen für den Wochenplan, keine zusätzliche Startansicht.

**Entscheidung.** Variante A „Tagesfokus mit Wochenleiste“ und ES1–ES6 freigegeben. Die beiden Bilder oben sind Entwürfe, die folgenden Aufnahmen zeigen die Umsetzung.

### Nachprüfung Essen

- **ES1 · Planung.** Im leeren Plan direkt ein Gericht wählen. Abendvorschläge ließen Montag und das belegte Dienstagabendessen aus. Rücknahme stellte den Ausgangsplan wieder her. Regressionstests sichern zusätzlich zwischenzeitlich belegte und nachträglich bearbeitete Plätze ab.
- **ES2 · Auswahl.** 360 × 740 und 844 × 390: erste Karte vollständig sichtbar, Gesamtzeit 35 Minuten. Wechsel von Mia zu Ben behielt „Ohne Pfeffer“. In der Folgewoche auf Englisch leere Suche, Freitext, Entfernen und Rücknahme geprüft.
- **ES3 · Rezepte.** Enter auf dem Herz im Rezeptbuch änderte nur den Favoriten. Eine Bestätigung nannte beide Verwendungen. Nach dem Löschen blieben Gericht, Person und Notiz im Plan. Alte Favoriten werden beim Einlesen in die gemeinsame ID-Liste übernommen.
- **ES4 · Einkauf.** Wochenbedarf zeigt zweimal 800 g Kartoffeln und zweimal 200 ml Milch, ohne Packungsgrößen anzunehmen. Beim erneuten Öffnen war nichts vorausgewählt. Aus dem Einzelrezept wurde nur Milch übernommen, die abgehakten Kartoffeln nicht. Rückmeldung im Dialog. Einkaufsarbeitsfläche unverändert.
- **ES5/ES6 · Einstieg.** Tablet, Telefon und leere Widgets: um 17:15 Uhr zuerst Abendessen. Die Pizza öffnete Mittwochabend, die einzige Mahlzeit am Samstag den Samstag und der Kalendereintrag Donnerstagmittag. Zeitgrenzen, sieben Tage und Aus-/Einblenden des Frühstücks zusätzlich per Regressionstest geprüft.

**Nachweis.** `npm run check` (887 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. 768 lokale Geometrieproben: Plan, Auswahl und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN. In allen 256 Auswahlproben war die erste Rezeptkarte vollständig sichtbar. Keine Überbreiten oder zu kleinen geprüften Schaltflächen. Die ausgeblendeten Aktionen des kompakten Mehr-Menüs vergrößerten die gemessene Scrollhöhe der Werkzeugleiste, sichtbare Aktionen überlappten den Plan nicht.

**Offen.** Bei Live-Sync Schreibrechte während der Einkaufsvorschau wechseln und eine unterbrochene Übertragung auf Teilerfolg prüfen. URL-Import und Sprachsteuerung nicht end-to-end geprüft. Android-Geräteabnahme einschließlich Bildschirmtastatur und System-Zurück steht aus.

## 10 Putzplan

**Ziel.** Wer ist heute dran, was ist noch zu tun und wer übernimmt danach? Am Tablet soll das ohne Öffnen des Editors erkennbar sein. Am Smartphone soll eine Person mit einer Hand die Arbeit fortsetzen oder für diesen Durchgang übergeben können.

**Ist-Zustand.** Lokaler Produktionsbuild `f7068be`, isoliertes Chrome-Profil, externe Anfragen blockiert, reduzierte Bewegung. Wally hell, Dienstag, 22. Dezember 2026, 17:15 Uhr. Vier fiktive Personen, sechs Aufgaben, vier frühere Abschlüsse. Das Bad ist seit zwei Tagen fällig, Mia hat den Spiegel bereits abgehakt. Heute stehen außerdem der offene Flur und Bens Küche an.

**Erster Eindruck.** Das Bad fällt sofort auf. Wer danach dran ist, bleibt verborgen. Die kurze Flurkarte ist auf dem Tablet so hoch wie die gesamte Bad-Checkliste. Rechts wiederholt die Familienliste den Personenfilter. Am Telefon konkurrieren drei gleich betonte Abschlussknöpfe, der dritte liegt teilweise unterhalb des sichtbaren Bereichs.

**Beibehalten:** Bereichssymbole, Checklisten, Startpaket, Personentafel und freiwilliger Punktemodus. **Optimieren:** kompakte Grundzeilen mit Fortschritt, größere Ziele. **Überdenken:** unmittelbarer Regelwechsel beim Tausch und Rücknahme beliebiger historischer Einträge. **Potenzial:** nächste Person mit Datum zeigen. **Übergreifend:** dieselbe Aufgabe, Sortierung und zulässige Personengruppe in Wapp, Widget, Kalender und Sprache.

**Bewertung vor Umsetzung.** Orientierung **3** – Fälligkeit klar, nächste Person fehlt. Fokus **3** – klare Gruppen, zu viele gleichrangige Hauptaktionen. Einfachheit **3** – direkte Checklisten, rätselhafte Kurzzeichen. Eigenständigkeit **4** – Raumsymbole und Personentafel. Konsistenz **2** – Filter und Widgetreihenfolge weichen ab. Raumnutzung **2** – Leerflächen neben abgeschnittenen Titeln. Interaktion **2** – kleine Ziele und riskante Rücknahme. Ästhetik **3** – sympathische Symbole, viele farbige Rahmen.

### Befunde, Funktionsrisiken und Empfehlungen

1. **P1 · Heute und nach Person.** Mia sieht Bad und offene Aufgabe, der Tab zählt weiterhin drei. Nach Person bleibt Mia markiert, zeigt aber alle. Empfehlung: beide Ansichten nach derselben Auswahl filtern, offene Aufgaben getrennt ausweisen, passende Zähler. Überfälliges von heute trennen. „Diese Woche“ umfasst technisch die nächsten sieben Tage, daher „Nächste 7 Tage“. Fortschritt, Hinweise und nächste Zuständigkeit an der Aufgabe zeigen. 44 px für alle Aktionen und Tastaturalternative zum Ziehen.
2. **P2 · Zuständigkeit und Rotation.** Im Tauschdialog wurde aus „abwechselnd“ über „Offen“ und zurück zu Mia dauerhaft „fest“. Im Editor bedeutet eine leere Wechselgruppe intern alle. Empfehlung: „Nur dieses Mal“ als Standard, Regeländerung ausdrücklich wählen. Ursprüngliche Reihe behalten, Vertretung gutschreiben und nächsten regulären Platz vor Bestätigung anzeigen. Aktuelle Person und Reihenfolge gemeinsam prüfen; „Alle“ explizit kennzeichnen. Bei Smart Fairness nur eine bedingte Vorschau zeigen, da weitere Abschlüsse die Reihenfolge ändern können.
3. **P3 · Abschluss und Rücknahme – hohe Priorität.** Abschluss wechselte zu Ben am 29. Dezember. Rückgängig brachte Mia und den 20. Dezember zurück, nicht aber den Spiegel-Haken. Rücknahme des älteren Bad-Eintrags im Verlauf setzte trotz neuerem Abschluss Lea und den 12. Dezember ein. Zweimaliges Abschließen des Flurs am selben Tag erzeugte zwei Protokolleinträge. Empfehlung: je Durchgang einmal buchen, vorzeitigen Abschluss und offene Schritte kenntlich machen. Nur den letzten unveränderten Abschluss dieser Aufgabe inklusive Checkliste zurücknehmen. Alte oder zwischenzeitlich geänderte Einträge vor Überschreiben schützen. Bei Sync Aufgaben und Protokolle getrennt prüfen, bei Konflikten nicht still überschreiben.
4. **P4 · Teilnehmerkreis und Punkte – hohe Priorität.** Obwohl nur Ben und Lea teilnahmen, blieb Mia am Bad und erhielt den Abschluss. Die Einstellungen versprechen nur ausgewählte Personen. Codebefund: Sprachabschluss nutzt den ganzen Haushalt, Kalender übernimmt die gespeicherte Person. Empfehlung: eine gemeinsame Teilnehmerprüfung, ungültige Zuordnungen als „Neu zuweisen“ zeigen und vor Buchung nachfragen. Historie nicht umschreiben. Fairness optional lassen, Zeitraum genau zählen: heute plus 29 bzw. 89 frühere Tage statt aktuell 31/91 Tagen. „Gesamt“ bezieht sich auf den gespeicherten Verlauf, lokal auf 250 Einträge begrenzt. Ohne Daten keine scheinbar perfekte Bilanz.
5. **P5 · Editor und Termine.** Auf 360 px und quer verdrängen zehn Symbole und Farben die Planung. Umsortieren verschob den Haken vom Spiegel auf den ungeputzten Boden. Ein leeres Datum ließ sich speichern, das Bad verschwand aus der fälligen Gruppe. Löschen öffnete zwei Dialoge. Empfehlung: Datum, Rhythmus und Zuständigkeit zuerst, Gestaltung auf Abruf. Gültiges Datum verlangen, Haken nur eindeutig passenden Schritten zuordnen, geänderte Entwürfe vor veralteten Schreibvorgängen schützen. Löschbestätigung statt zweitem Dialog, Abbruch erhält Entwurf. „+1d“ machte aus Sonntag Montag, nicht Mittwoch: Zieldatum nennen, „Auf morgen“ separat anbieten und Verschieben rücknehmbar machen.
6. **P6 · S/M/T/L und Direkteinstieg.** Alle vier Größen sortieren bei gleichem Datum nach Punkten, die Wapp nach Titel. Mobil ist im hohen Widget vom Bad fast nur „B“ zu erkennen. Mit Fairness verliert S den Titel, L lässt trotz zweier weiterer Aufgaben viel Fläche frei. Der Tipp auf die Küche im Widget öffnete den Listenanfang, der Kalendertermin Flur ebenfalls ohne Fokus. Empfehlung: S nennt Aufgabe, Person und Frist; M/T/L zeigen ganze, höhenabhängige Zeilen mit Restzahl. Schmale Formate stapeln Angaben, Punkte verdrängen keine Aufgabe. Gleiche Sortierung, direkter Einstieg zur gewählten Aufgabe ohne Abschluss; bei veraltetem Ziel verständlicher Hinweis. Leere Widgets führen zur Einrichtung.

**Messumfang.** 768 Geometrieproben: Aufgabenliste, Editor und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN mit denselben deutschen Aufgabentiteln. In allen 256 Listenproben gab es zu kleine Schritt-, Personen-, Abschluss- und Nebenaktionen. Bei 390 × 844 in Wally hell: Schritte 28 px hoch, Mia 32 px, Abschluss und Nebenaktionen 38 px. Mindestens ein gekürzter Titel in M und T jeweils 256/256, L 160/256. Kein genereller Seitenüberlauf daraus abgeleitet. `npm run check` (887 Tests), `npm run build` und `npm run test:ui` bestanden im Ausgangsstand. Sprache und Sync nur im Code untersucht; Live-Sync, reale Spracheingabe und Android-Gerät offen.

### Entwürfe und Entscheidung

**A – Empfehlung.** Eine Aufgabe direkt in der Tagesliste aufklappen. Beim Abhaken bleiben die übrigen Aufgaben im Blick. **B – Alternative.** Die kompakte Liste zeigt mehr Termine, öffnet die Checkliste aber separat. Keine zusätzliche Startansicht.

**Entschieden:** A und P1–P6. Die Checkliste bleibt in der Tagesliste, damit beim Arbeiten kein zusätzlicher Dialog den übrigen Plan verdeckt.

### Nachprüfung Putzplan

**P1–P2.** Überfällig und heute sind getrennt. Der Filter Mia bleibt beim Wechsel zur Personenansicht erhalten. Bei der einmaligen Übergabe erhielt Lea den Abschluss für das Bad. Wie angekündigt blieb Ben am 29. Dezember als Nächster dran.

**P3–P4.** Nach Bestätigung der offenen Schritte und Rücknahme war der Spiegel wieder abgehakt. Bei Teilnahme nur von Ben und Lea war der Abschluss bis zur Auswahl gesperrt; anschließend erhielt Ben den Eintrag. Regressionstests decken Doppelbuchung am selben Tag, veralteten Aufgabenstand, ältere Abschlüsse, Rücknahme nach Neuladen, Sprachzuordnung und die Grenzen der Fairnesszeiträume ab. Alte Einträge ohne gesicherten Schrittstand bleiben lesbar, aber nicht rücknehmbar.

**P5.** Im Editor auf 360 px sind alle fünf Rhythmen sichtbar. Löschen zeigte nur einen Dialog. Nach Abbruch blieb der Entwurf erhalten, der Haken folgte dem Spiegel beim Umsortieren. Quer auf 740 × 360 sperrte ein leeres Datum das Speichern; der 26. Dezember ließ sich speichern. Auf morgen setzte den 23. Dezember statt des Folgetags der alten Frist.

**P6.** Tablet und Telefon zeigen Aufgabe, Person und Frist auch bei eingeschalteter Fairness. Im Tablet-Test öffneten S, M, T und L jeweils die angetippte Aufgabe (Bad, Flur, Pflanzen, Kinderzimmer), mobil T die Küche. Der Kalendereinstieg klappte den Flur auf, das leere Widget führte zur Einrichtung.

**Nachweis und Grenzen.** 768 Geometrieproben wie im Ausgangsstand, ohne gemeldete Unterschreitung von 44 px bei den geprüften Schaltflächen oder Überlauf der geprüften Widgetcontainer. Das garantiert keine vollständige Anzeige beliebig langer Titel. `npm run check` (891 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Offen: echtes Android-Gerät, Spracheingabe und parallele Änderungen per Live-Sync. Die lokale Sperre verhindert keine gleichzeitigen Offline-Abschlüsse auf zwei Geräten. Vor Geräteabnahme denselben Durchgang offline doppelt abschließen, synchronisieren und Verlauf, Zuständigkeit, Frist und Rücknahme gemeinsam prüfen.

## 11 Reminder

**Ziel.** Am Wand-Tablet soll ein Blick reichen: Welches Fahrzeug braucht jetzt welche Prüfung, wer kümmert sich und bis wann? Am Telefon muss sich nach dem Werkstattbesuch das nächste Datum von der Bescheinigung übernehmen lassen, ohne versehentlich die andere TÜV-Frist zu verändern.

**Ist-Zustand.** Lokaler Produktionsbuild einschließlich Putzplan, isoliertes Chrome-Profil ohne externe Anfragen, Wally hell, reduzierte Bewegung. 22. Dezember 2026, 17:15 Uhr. Vier fiktive Personen, vier Objekte, sechs Fristen, ein alter Abschluss. Wohnwagen und Familienauto haben beide eine Hauptuntersuchung.

**Erster Eindruck.** Fahrzeug und Prüfung sind gut erkennbar. Aber die zwei Tage überfällige Gasprüfung, der heutige TÜV und die Vertragsfrist in 18 Tagen haben dieselbe kräftige Hauptaktion. Rechts steht eine Rücknahme für 2024, bevor klar ist, was sie heute ändern würde.

**Beibehalten:** Objektsymbole, genaues Datum neben dem Countdown, Objektakten, Vorlagen, optionale Kosten und ruhiger Zustand. **Optimieren:** Dringlichkeit, kompakte Zeilen, erreichbare Aktionen. **Überdenken:** ungeprüfte Terminfortschreibung und dauerhaft ausgeblendete Hinweise. **Potenzial:** nächste Frist direkt beim Abschluss bestätigen. **Übergreifend:** dieselbe Frist, Person und Reihenfolge in App, Widget, Kalender, Banner und Sprache.

**Bewertung vor Umsetzung.** Orientierung **3** – Objekt klar, Prioritäten vermischt. Fokus **2** – vier gleich starke Abschlussaktionen. Einfachheit **3** – Vorlagen helfen, unvollständige Auswahl geht verloren. Eigenständigkeit **4** – die Objektakte verbindet mehrere Fristen sinnvoll. Konsistenz **2** – Filter und Direkteinstieg weichen ab. Raumnutzung **2** – abgeschnittene Widgettitel trotz Leerraum. Interaktion **2** – kleine Ziele und ungeschützte Rücknahme. Ästhetik **3** – verständliche Symbole, konkurrierende Rahmen und Akzente.

### Befunde, Funktionsrisiken und Empfehlungen

1. **RM1 · Fristen ordnen.** „Überfällig“, „Heute“, „Im Vorlauf“ und „Später“ trennen. Die erste dringende Frist aufklappen, übrige mit Objekt, Titel, Person und Datum zeigen. Nur die offene Zeile bekommt eine Hauptaktion. Auf dem Tablet Ausblick daneben, mobil darunter. Objekte als zweite Ansicht mit nächster Frist und weiteren Terminen behalten. Für Titel, Aktionen und Auswahl mindestens 44 × 44 px, sichtbaren Tastaturfokus und keine Avatar-Ringe.
2. **RM2 · Abschluss und Verlauf – hohe Priorität.** Die Gasprüfung vom 20.12.2026 sprang beim Abschluss auf den 22.12.2028. Sofortiges Rückgängig funktionierte. Ein erneuter Abschluss am selben Tag verschob sie jedoch auf den 22.12.2030. Rücknahme des ältesten Eintrags im Verlauf setzte die Frist trotz neuerer Einträge auf den 20.12.2024. Empfehlung: bisheriges Fortschreibungsmodell als Vorschlag erhalten, konkretes Folgedatum vor dem Buchen prüfen und korrigieren lassen. Einmalige Termine als beendet kennzeichnen. Je Durchgang nur einmal buchen, veraltete und inaktive Ziele ablehnen. Nur letzten unveränderten Abschluss zurücknehmen; bei fehlendem Nachweis Verlauf lesbar lassen. Bei Sync Frist und Protokoll gemeinsam auf Konflikte prüfen.
3. **RM3 · „Später“ am Wand-Tablet – hohe Priorität.** Nach „Später“ am 22.12. blieb die täglich fällige Gasprüfung in derselben Sitzung am Folgetag ohne Banner. Das Widget zeigte bereits drei Tage Verzug. Nach Neuladen erschien sie wieder. `LifeReminderBanner` hält ausgeblendete IDs zusätzlich zum gerätelokalen Zeitplan ohne Ablauf fest. Empfehlung: nur bis zum nächsten berechneten Hinweis ausblenden. Zieldatum und früheste Uhrzeit nennen, Ruhezeiten wahren. Zwei Banner verdecken mobil einen großen Teil der App. Einen Hinweis mit Restzahl zeigen; „Prüfen“ öffnet die Frist, ohne sie zu erledigen oder wie „Später“ zu behandeln. In der geöffneten Akte keine nachrückenden Banner über dem Inhalt.
4. **RM4 · Personen und Sprache – hohe Priorität.** Mia sieht zwei dringende Fristen inklusive Haushalt, der Tab zählt vier. Objekte ignoriert die Auswahl. Trotz Beschränkung auf Mia und Ben bleibt Leas Vorsorge sichtbar. Im Editor steht „Haushalt“, obwohl die Frist Ben vom Wohnwagen erbt. Empfehlung: Vererbung ausdrücklich benennen, persönliche und gemeinsame Fristen unterscheiden, Zähler und Akten passend filtern. Nicht mehr zugelassene Personen nicht anzeigen oder still dem Haushalt zuordnen; betroffene Fristen in der Verwaltung zur Neuzuordnung kenntlich machen. Auch Widget, Banner, Kalender und Sprache berücksichtigen. Codebefund: `findReminderByQuery` nimmt bei „TÜV“ den ersten Treffer. Vor einer Änderung bei mehreren Treffern das Objekt klären, niemals raten.
5. **RM5 · Einrichtung und Bearbeitung.** Das leere Widget führt zum Leerzustand, dort dominiert ein Startpaket mit Beispieldaten. Besser „Eigenes Objekt anlegen“ zuerst und Vorschläge vor Übernahme prüfen. Im Auto-Assistenten blieben drei Vorlagen angehakt. Bei leerem TÜV-Datum blieb Speichern aktiv, nur zwei Fristen wurden angelegt. Beim Vertrag entfernte `39,9x` den bisherigen Betrag von 39,90 € ohne Warnung. Alle gewählten Zeilen und Beträge vor Speicherung validieren, Fehler am Feld erklären, Entwurf bewahren. Mobil und quer Titel und Termin vor die Objektwahl setzen. Löschen öffnete zwei Dialoge. Stattdessen eine Bestätigung mit Auswirkung, bei Objektlöschung inklusive Anzahl betroffener Fristen.
6. **RM6 · Widgets und Einstieg.** Tablet und Telefon: S meldet „4 bald dran“ ohne Objekt und Datum, M zeigt teils nur „W…“, T verliert den ersten Titel ganz, L lässt unter gekürzten Zeilen viel Platz. Tipp auf Zahnreinigung in L und Öffnen des Kalendertermins führten zum Listenanfang ohne Fokus. Empfehlung: S zeigt die nächste konkrete Frist, M/T/L so viele vollständige Einträge wie hineinpassen plus Restzahl. Bei Platzmangel Angaben stapeln, Zähler nachordnen. Gleiche Sortierung wie in der Wapp. Stabile Frist-ID aus Widget, Kalender und Banner übernehmen, Zeile fokussieren, ungültiges Ziel melden und nie automatisch abschließen.

**Messumfang.** 768 Geometrieproben: Liste, Editor und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN mit denselben deutschen Testtiteln. In allen 256 Listenproben mindestens ein zu kleiner Titel-, Abschluss- und Bearbeitungsknopf; auf 390 × 844 in Wally hell 19, 36 und 36 px Höhe. Editorchips dort 42 px. Mindestens ein gekürzter Zeilentext: S 152/256, M/T/L jeweils 256/256. Das misst Textkürzung, nicht Seitenüberlauf. Tageswechsel simuliert; keine echte Spracheingabe, kein Live-Sync, kein Android-Gerät.

### Entwürfe und Entscheidung

**A – Empfehlung:** Fristen zuerst. Die Familie sieht sofort, was heute zählt. **B – Alternative:** Objektakten zuerst. Das erleichtert die Vorbereitung eines Werkstattbesuchs, braucht aber mehr Platz für spätere Termine. Beide nutzen die vorhandenen Ansichten, keine zusätzliche Startoption.

**Entscheidung:** Variante A „Fristen zuerst“ und RM1–RM6 freigegeben und lokal umgesetzt.

### Nachprüfung Reminder

**RM1 und RM2.** Überfällig, heute und im Vorlauf sind getrennt. Nur die offene Frist zeigt die Abschlussaktion. Im Abschlussdialog ließ sich der vorgeschlagene 22.12.2028 auf den 01.12.2028 ändern, nicht auf heute. Rückgängig stellte den 20.12.2026 wieder her. Einmalige Fristen enden beim Abschluss. Der Verlauf bleibt lesbar, alte Einträge ohne Nachweis bieten keine Rücknahme. Regressionstests decken Neuladen, Doppelabschluss am selben Tag, veraltete Entwürfe und Rücknahme nach Bearbeitung ab.

**RM3.** Der einzelne Hinweis nennt die nächste frühestmögliche Anzeige. Die zurückgestellte Gasprüfung erschien am Folgetag ohne Neuladen. „Frist prüfen“ öffnete den heutigen TÜV ohne weiteres Banner und ohne den TÜV zurückzustellen. Nach Verlassen darf eine ungeklärte Frist deshalb wieder erscheinen.

**RM4.** Liste und Objekte folgen der Personenauswahl. Für ausgeschlossene Zuordnungen gibt es eine explizite Neuzuordnung. Kalender und Sprachsuche wurden mit eingeschränktem Teilnehmerkreis getestet. „TÜV“ allein trifft bei zwei Fahrzeugen keine Auswahl. Die Sprachsteuerung fordert vor dem Abschluss eine Bestätigung mit Objekt, Frist und ggf. Folgedatum an. Erst ein erneuter Aufruf für unveränderte Einträge nach weiterer Nutzereingabe kann buchen.

**RM5.** Vom Leerzustand geht es direkt zum eigenen Objekt. Ein fehlendes Datum sperrt die gesamte Auswahl. Im Editor stehen Titel und Termin zuerst. 39,9x ließ sich nicht speichern, der korrigierte Betrag schon. Löschen verwendet nur einen Dialog.

**RM6.** Tablet und Telefon zeigen konkrete Fristen und die Zahl der übrigen Einträge. S, M, T und L öffneten die gewählte Zeile. Mobil und aus dem Kalender öffnete sich die Zahnreinigung statt der ersten Frist.

**Nachweis und Grenzen.** 768 Geometrieproben wie im Ausgangsstand. Bei den geprüften Tasten keine Unterschreitung von 44 px, bei den geprüften Widgetzeilen und Testtiteln kein gemessener Überlauf. Auf 390 × 844 waren die erste Titelzeile 64 px, Abschluss, Bearbeiten und Editorchips je 44 px hoch. `npm run check` (896 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Offen: echtes Android-Gerät, tatsächlicher Sprachdialog einschließlich Ablehnung und paralleler Live-Sync. Vor Gerätefreigabe dieselbe Frist auf zwei Geräten offline abschließen, synchronisieren und Folgedatum, Verlauf und Rücknahme gemeinsam prüfen. Die lokale Tagessperre verhindert diesen Konflikt nicht.

## 12 Haustiere

**Ziel.** Beim Wechsel zwischen zwei Familienmitgliedern muss sofort klar sein: Hat Luna ihr Abendfutter schon bekommen? Was fehlt noch für Bruno und Pico? Am Telefon soll die Tierarztpraxis erreichbar sein, ohne eine Akte bearbeiten zu müssen.

**Ist-Zustand.** Lokaler Produktionsbuild auf `e482be8`, isoliertes Chrome-Profil ohne externe Anfragen. Wally hell, reduzierte Bewegung, 22.12.2026 um 17:15 Uhr. Vier fiktive Personen, drei Tiere, sechs Aufgaben und ein Abschluss vom Vortag.

**Erster Eindruck.** Die Tierarten erkennt man sofort. Aber „Jetzt kümmern · 5“ umfasst eine überfällige Aufgabe, drei heutige und eine Jahreskontrolle in sechs Tagen. Auf dem Telefon bleiben genau die beiden gleich benannten Fütterungen nebeneinander im Blickfeld, während Picos Wasser fehlt.

**Beibehalten:** Tierartsymbole, Namen, artspezifische Angaben und Pflegevorschläge. **Optimieren:** Tagesüberblick, Filter, Lesbarkeit und Touch-Ziele. **Überdenken:** zweite Buchung, historische Rücknahme und still verlorene Vorlagen. **Potenzial:** ein sichtbarer Tagesnachweis statt eines flüchtigen Hinweises. **Übergreifend:** gleiche Reihenfolge und eindeutige Zuordnung in Liste, Akte, Widget, Kalender und Sprache.

**Bewertung vor Umsetzung.** Orientierung **3** – Tiere klar, Dringlichkeit vermischt. Fokus **2** – fünf gleich starke Aktionen. Einfachheit **3** – gute Vorlagen, fehlende Prüfung. Eigenständigkeit **4** – passende Tierakten und Symbole. Konsistenz **2** – Zähler, Zuständigkeiten und Reihenfolge widersprechen sich. Raumnutzung **2** – verdeckte Aufgaben trotz freier Widgetfläche. Interaktion **2** – kleine Ziele und riskante Rücknahme. Ästhetik **3** – freundliche Figuren, viele konkurrierende Rahmen und Verläufe.

### Befunde, Funktionsrisiken und Empfehlungen

1. **HT1 · Tagespflege.** Überfällig und heute zählen zusammen vier, Vorlauf und spätere Termine separat zeigen. Eine offene Zeile mit der Hauptaktion im Stilakzent, sonst Tier, Aufgabe, Zuständigkeit und Zeitpunkt. Tierfarbe nur am harmonisierten Symbol. Zeile per Tipp oder Tastatur öffnen und wieder schließen; Bearbeiten getrennt halten. Tablet mit Akten rechts, mobil kompakte Liste. Luna-Filter: zwei Karten, Tab weiterhin fünf, fremde Akten rechts. Auswahl und Zähler synchronisieren, Filter beim Wechsel behalten, leere Auswahl erklären. Ziele mindestens 44 × 44 px.
2. **HT2 · Abschluss und Übergabe – hohe Priorität.** Nach Lunas Fütterung ließ sich der morgige Eintrag sofort erneut buchen. Zwei Protokolle am 22.12., nicht zwei Tage Fortschreibung. Die älteste Rücknahme setzte den 23. auf den 21.12. zurück. Pro Aufgabe und Tag nur eine Buchung, getrennte Aufgaben für Morgen- und Abendfütterung weiter erlauben. Heute erledigt mit Zeitpunkt und nächstem Termin zeigen; Zuständigkeit ist kein Nachweis der ausführenden Person. Vorzeitigen Abschluss und Einmaltermin ausdrücklich bestätigen. Nur letzten unveränderten Abschluss zurücknehmen, ältere Einträge lesbar lassen. Konflikte nach parallelen Offline-Buchungen auf zwei Geräten separat prüfen.
3. **HT3 · Anlegen und Löschen – hohe Priorität.** Vom Leerzustand zum Hund: bei angehaktem Vorschlag Datum entfernt. Erfolgsmeldung für drei Aufgaben, Wurmkur mit 1. Januar 1900; nach Neuladen nur noch zwei. Titel und echte Kalenderdaten aller gewählten Zeilen vor dem gemeinsamen Speichern prüfen, Fehler am Feld, Entwurf erhalten. Tier ohne Aufgaben bewusst zulassen. Eigenes Tier vor Beispielen anbieten. Aufgabe löschen entfernte sofort eine von sechs, Tier löschen öffnete zwei Dialoge. Jeweils eine Bestätigung mit Folgen und Rückweg in den Entwurf. Im Querformat Fußaktionen erreichbar halten.
4. **HT4 · Tierakten und Kontakte.** Tablet und Telefon: Bruno zeigt Chip und Police offen, Lunas gespeicherte Telefonnummer ohne Praxisnamen fehlt. Die Übersicht braucht Tierporträt, nächste Pflege und Kontakt statt Kennnummern. Telefonnummer auch ohne Praxisnamen anzeigen, Anruf nur auf bewussten Tipp. Kennnummern, Policen und Notizen erst in der einzelnen Akte aufdecken. Das reduziert Einblicke, ist aber keine Zugriffssperre. Zurück zur vorherigen Auswahl.
5. **HT5 · Zuständigkeit und Sprache – hohe Priorität.** Editor zeigt „Alle“, die Karte erbt Mia von Bruno. Vererbung ausdrücklich benennen, Personenwahl im Kopf und `PersonPicker` im Editor. Die Einstellungen bieten bislang nur den Kalender. Ein im Testprofil gesetzter Teilnehmerkreis nur für Mia schränkt die Ansicht nicht ein. Optionalen Kreis wie bei Reminder anbieten und in Akten, Pflege, Verlauf, Widgets, Kalender und Sprache anwenden. Ausgeschlossene Zuordnungen bewusst neu vergeben, nicht still dem Haushalt zuschlagen. Codebefund: `findPetCareTaskByQuery` nimmt bei „Abendfütterung“ den ersten exakten Titeltreffer. Bei Mehrdeutigkeit nach dem Tier fragen, bei Widerspruch nichts buchen.
6. **HT6 · Widgets und Direkteinstieg.** Tablet und Telefon: S nennt „5 bald fällig“ trotz Verzug. M kürzt auf „Br…“, T verliert den ersten Titel vollständig. Bei Gleichstand steht Pico im Widget vor Bruno, in der Liste dahinter. Picos Wasser öffnete aus Widget und Kalender den Listenanfang. S zeigt die erste Aufgabe, M/T/L stapeln vollständige Zeilen nach Platz mit Restzahl. Keine Avatar-Ringe. Gleiche Sortierung, gezielter Einstieg per Aufgaben-ID mit Fokus, ungültige Ziele melden. Kein automatisches Abhaken.

**Messumfang.** 768 Proben: Liste, Editor und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN mit gleichen deutschen Testtiteln. In jeder Listenprobe unterschritten Titel, Erledigt, Bearbeiten und Filter die Zielgröße, in jeder Editorprobe die Auswahlchips. Auf 390 × 844 in Wally hell: 19, 36, 36, 42 und 42 px Höhe. Mindestens ein gekürzter Widgettitel in S 252/256, M und T je 256/256, L 210/256. Gemessen wurde Textbreite, nicht Seitenüberlauf. Kein echter Sprachdialog, Live-Sync oder Android-Gerät.

### Entwürfe und Entscheidung

**A – Empfehlung:** Tagesliste zuerst. Alle vier jetzt relevanten Aufgaben sind gemeinsam sichtbar, die Tierakte bleibt für Details erreichbar. **B:** Nach Tier gruppieren. Praktisch, wenn eine Person ein Tier komplett versorgt; bei mehreren Tieren muss die Familie dringende Aufgaben über mehrere Gruppen hinweg suchen. Keine zusätzliche Startoption.

**Entscheidung:** Variante A „Tagesliste zuerst“ und HT1–HT6 freigegeben und lokal umgesetzt.

### Nachprüfung Haustiere

**HT1.** Alle vier heute relevanten Aufgaben sind bei 390 × 844 sichtbar. Die Jahreskontrolle zählt zum Vorlauf. Der Luna-Filter zeigt eine heutige Aufgabe und eine Akte. 30 Aufgaben mit langen Titeln auf 360 px ohne horizontalen Listenüberlauf. Aus der rechten Spalte öffnete sich Picos Akte mit Fokus, von dort gezielt „Wasser wechseln“.

**HT2.** Heute erledigt zeigte Lunas Fütterung um 17:15, Ben als zuständig und den nächsten Termin am 23.12. Kein zweiter Haken für morgen. Im Verlauf war nur die aktuelle Buchung umkehrbar. Rücknahme stellte den 22.12. wieder her. Die einmalige Jahreskontrolle endete nach Bestätigung. Beim simulierten Tageswechsel kehrte die App nach Inaktivität zum Dashboard zurück. Picos Wasser war am 23.12. ohne Neuladen wieder buchbar.

**HT3.** Im Leerzustand kommt das eigene Tier zuerst. Fehlendes Datum sperrte Speichern. Nach Korrektur blieben alle drei Aufgaben beim Neuladen erhalten. Bewusstes Abwählen aller Vorschläge legte nur die Akte an. Aufgabe und Tier haben eine einzelne Löschbestätigung. Nach Abbruch blieb der geänderte Titel erhalten. Die Fußaktionen im Querformat bleiben beim Scrollen sichtbar.

**HT4 und HT5.** Tierakten zeigen die Nummer auch ohne Praxisnamen. Chip und Police stehen in den aufgeklappten Details. Der Editor nennt die geerbte Person. Bei Ben blieb nur Lunas Akte. Teilnehmerkreis auf Mia beschränkt: nur Bruno in Pflege und Widget, danach Luna über Neuzuordnung an Mia vergeben. Automatisierte Tests prüfen mehrdeutige Fütterungen, widersprüchliche Namen und ausgeschlossene Aufgaben. Sprachabschlüsse vor Fälligkeit und Einmalaufgaben werden zur Bestätigung in die Wapp geleitet.

**HT6.** Tablet und Telefon zeigen konkrete Aufgaben und Restzahlen. Die jeweils letzte sichtbare Zeile in S/M/T/L fokussierte auf dem Tablet Brunos Krallen, Lunas Fütterung, Picos Wasser und Lunas Jahreskontrolle. Auch der Kalender fokussierte Picos Wasser. Ohne Aufgaben führte das Widget zu den Akten, ohne Tiere zur Einrichtung.

**Nachweis und Grenzen.** 768 Geometrieproben wie zuvor. Keine gemessenen Unterschreitungen bei den geprüften Tasten oder Überläufe der geprüften Widgettexte und Zeilen. Auf 390 × 844: Titelbereich 67 px, Abschluss, Bearbeiten, Filter und Editorchips je 44 px. Gemeinsame Widgetdarstellung auch mit der Reminder-Matrix in DE/EN nachgeprüft. `npm run check` (899 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Keine Garantie für beliebig lange Widgettitel. Offen: Android-Gerät einschließlich Telefonübergabe, echter Sprachdialog und Live-Sync. Auf zwei Geräten denselben Durchgang offline buchen, synchronisieren, Verlauf und nächste Fälligkeit vergleichen. Die lokale Sperre kann parallele Offline-Buchungen nicht verhindern. Bereits vor der Korrektur verlorene Vorschläge werden nicht rekonstruiert.

## 14 Ausgaben

**Ziel.** Lea sieht am Wand-Tablet, an wen sie ihren Anteil zahlt. Mia kann am Telefon eine Teilzahlung eintragen und vor dem Speichern prüfen, was danach offen bleibt. Taschengeld und Bonus sind davon unabhängige Beträge.

**Ist-Zustand.** Lokaler Produktionsbuild, Arbeitsbaum auf `e482be8`, isoliertes Chrome-Profil ohne externe Anfragen, Wally hell, reduzierte Bewegung, 22.12.2026 um 12:45 Uhr. Mia hat 90 € für drei Personen ausgelegt, Ben 48 € für die Reise zu zweit. Lea erhält heute 5 € und 2,50 € Bonus, Ben am Freitag 10 €.

**Erster Eindruck.** Die Gruppen sind sofort erkennbar. Aus „90,00 €“, drei Salden und drei Balken muss man selbst ableiten, dass Ben und Lea je 30 € an Mia zahlen können. Im Urlaub läuft die Zahlung in Gegenrichtung. Die Balken sind je Gruppe anders skaliert und zeigen keinen Fortschritt.

**Bewertung des Ausgangszustands.** Orientierung 3/5 (Gruppen klar, Richtung indirekt), Fokus 2/5 (Gruppe anlegen konkurriert mit Buchen), Einfachheit 3/5 (wenige Felder, keine Anteilsvorschau), Eigenständigkeit 3/5 (Gruppensymbole helfen, Balken kaum), Konsistenz 2/5 (Filter und Vorschlag widersprechen sich), Raumnutzung 2/5 (Umbruch und doppelte Auszahlungskarte), Interaktion 2/5 (kleine Ziele und ungeprüfte Überzahlung), Ästhetik 3/5 (ruhige Flächen, viele gleich gewichtete Akzente).

**Beibehalten:** getrennte Gruppen, Centrechnung, Verlauf und Funktionsreihenfolge. **Optimieren:** Aktionen und Rückkehr. **Überdenken:** automatische Vorauswahl und doppelte Auszahlung. **Potenzial:** den Restbetrag bereits vor dem Buchen zeigen. **Übergreifend:** Einstellungen müssen auch auf Dashboard und Kalender gelten.

### Befunde, Risiken und Gegenmaßnahmen

1. **AU1 · Gruppenübersicht.** Letzte Ausgabe mit Zahler und Betrag, darunter Ausgleichsvorschläge oder „Ausgeglichen“. Keine Verrechnung zwischen Gruppen. Salden und Verwaltung in Details, „+ Ausgabe“ direkt an der Gruppe. Leerzustand mit direktem Einstieg in die Gruppenerstellung. Alle Aktionen mindestens 44 × 44 px; die vier Gruppenaktionen sind am Telefon nur 36 px hoch.
2. **AU2 · Ausgleich – hohe Priorität.** Nur Lea zeigte −30 €, Ausgleichen wählte aber Ben → Mia. 40 € statt 30 € wurden für Ben gespeichert; Leas Saldo blieb unverändert. Vorschläge aus der vollständigen Gruppe berechnen, danach auf beteiligte Personen filtern. Genau das gewählte Paar übernehmen, Teilbetrag und Restsaldo zeigen. Überzahlung oder Richtungswechsel ausdrücklich bestätigen, bei geändertem Stand neu prüfen. Nur protokollieren, kein Geld transferieren.
3. **AU3 · Aufteilung und Verlauf – hohe Priorität.** Nach Beschränkung der Gruppe auf Mia und Ben blieb Lea vorausgewählt, weil sie im Altbeleg vorkommt. Für neue Ausgaben nur aktuelle Gruppenmitglieder vorwählen, alte Belege unverändert lesbar halten. Im Editor die Centverteilung vorab zeigen: bei 10 € für drei Personen 3,34 / 3,33 / 3,33 €. Nach Bearbeiten und Abbrechen zurück zum Verlauf statt zum Listenanfang.
4. **AU4 · Taschengeld und Bonus.** Leas 7,50 € sind zweimal buchbar dargestellt. Ein Tipp erfasste 5 € und den Bonus korrekt; danach steht „Auszahlen“ für Ben drei Tage vor Fälligkeit bereit. Eine Zeile je Person mit Gesamtbetrag, Bestandteilen und Termin, nur heute Fälliges und Überfälliges zählen. Vorzeitige Erfassung bestätigen. Zeitachse erhalten. Codebefund: × löscht einen offenen Bonus sofort. Löschen bestätigen, Auszahlung und Rücknahme an die tatsächlich gezeigten Einträge binden.
5. **AU5 · Teilnehmer und Abschalten – hohe Priorität.** Nur Ben eingestellt, dennoch blieb Leas Auszahlung verfügbar. Bei deaktiviertem Taschengeld zeigten Dashboard und Kalender weiterhin die Pläne. Einstellung eindeutig auf Taschengeld und Bonus beziehen, in Liste, Zählern, Verlauf und Einstiegen anwenden. Deaktivierte Funktion auch bei Sprachnavigation respektieren. Keine historischen Buchungen löschen oder Gruppenanteile neu berechnen.
6. **AU6 · Widgets S/M/L.** Tablet und Telefon: S zeigt „!“ und 7,50 €, M/L betonen 5 € plus separatem Bonus. Tipp auf Lea öffnete die Gruppen. Bonus ohne Plan: S meldet 0 € Gesamtausgaben, M/L bleiben unter dem Kopf leer. **Risiko:** Bei einer simulierten ausgelassenen Splid-Buchung zeigen alle Größen 90 € als Gesamtausgaben, obwohl die Gruppe ausdrücklich warnt. Unvollständige Summen nicht als Gesamtstand ausgeben. S zeigt die dringlichste Position, M danach einen Ausgleich, L weitere Zeilen nach Platz. Einheitliche Endbeträge, gezielt zur Person oder Gruppe, nie direkt buchen.

**Messumfang.** Gruppen, Editor und Dashboard × acht Formate × acht Stile × zwei Modi × DE/EN. In 256/256 Gruppenproben mindestens eine zu kleine Aktion. In 76/256 Dashboardproben war mindestens eine Widgetliste höher als der verfügbare Listenbereich, in 92/256 Editorproben war vertikales Scrollen nötig. Das allein belegt keine unerreichbaren Inhalte. Keine echte Splid-Verbindung, Sprachaufnahme, Android- oder parallele Sync-Abnahme.

### Entwürfe und Entscheidung

**A – Empfehlung:** Zahlungswege zuerst. Lea wählt ihre Zeile und sieht bei 20 € Teilzahlung sofort die verbleibenden 10 €. **B:** Personensalden zuerst. Gut zum Prüfen der eigenen Bilanz, die Gegenperson erscheint erst im nächsten Schritt. Keine weitere Startoption.

**Entscheidung:** Variante A „Zahlungswege“ und AU1–AU6 freigegeben und lokal umgesetzt.

### Nachprüfung Ausgaben

**AU1.** Im selben Szenario sind beide Gruppen auf 390 × 844 vollständig sichtbar. Auf dem Tablet stehen sie nebeneinander, damit Namen und Beträge näher beieinander bleiben. Salden und Verwaltung lassen sich aufklappen. Beim Löschen einer Gruppe war nur ein Dialog offen, Abbruch kehrte zum Editor zurück. Im Leerzustand öffnete die Aktion direkt die Gruppenerstellung.

**AU2.** Leas Filter zeigte nur Lea → Mia. Bei 40 € erschien die Warnung. Abbruch behielt die Eingabe. 20 € Teilzahlung wurden für Lea an Mia gespeichert, 10 € blieben offen. Bei einer simulierten Änderung des Belegs von 90 auf 120 € über ein Storage-Ereignis wies der Editor das veraltete Speichern ab. Es blieben zwei Belege. Die Wapp erfasst Zahlungen, sie überweist kein Geld.

**AU3.** Brot für 10 € ergab vor dem Speichern 3,34 / 3,33 / 3,33 €. Bearbeiten und Escape führten zurück zum Verlauf. Nach Einschränkung auf Mia und Ben war Lea trotz Altbeleg nicht mehr in der neuen Ausgabe ausgewählt.

**AU4.** Taschengeld zählt eine fällige Person statt zwei. Leas Auszahlung erfasste 5 € und 2,50 € Bonus gemeinsam, Rückgängig öffnete beide wieder. Vorzeitige Erfassung für Ben und Bonus löschen verlangen Bestätigung. Geänderte Auszahlungs- oder Bonusdaten verhindern eine veraltete Rücknahme.

**AU5.** Bei Teilnahme nur für Ben blieben Liste und Verlauf auf ihn beschränkt. Bei abgeschaltetem Taschengeld verschwanden die Pläne aus Widgets und Kalender, die Gruppenschulden blieben erhalten. Mit aktiver Funktion fokussierte „Ausgaben öffnen“ aus Leas Kalendertermin ihren Plan.

**AU6.** Tablet und Telefon: S/M/L zeigen für Lea einheitlich 7,50 €. M ergänzt Ben → Mia, L zeigt beide Gruppen und Bens nächsten Termin. Direkteinstieg zu Lea und Winterurlaub ohne Buchung. Bonus ohne Plan zeigte in allen Größen 2,50 € und führte zur Bonuszeile. Bei unvollständigem Splid-Stand erschien die Warnung statt der vermeintlichen Gesamtsumme.

**Nachweis und Grenzen.** 768 Geometrieproben wie zuvor. Keine gemessenen Unterschreitungen der 44 px bei sichtbaren Gruppenaktionen, Zahlungszeilen, Personenchips und Widgetzeilen. Keine gemessenen Überläufe der geprüften Widgetlisten und Texte. In 92/256 Editorproben weiterhin vertikales Scrollen. `npm run check` (902 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Offen: Android-Gerät und System-Zurück, echter Sprachdialog, echter Splid-Abgleich und paralleler Familien-Sync. Die lokale Prüfung erkennt bereits eingetroffene Änderungen, nicht gleichzeitige Offline-Buchungen auf zwei Geräten.

## 16 · Gesundheit

**Ausgangslage · A und GE1–GE6 freigegeben.** Die Profilwahl und die Gesundheitswidgets zeigen vor der Auswahl keine medizinischen Angaben. Im Kalenderdetail stehen dagegen Name, Anlass, Praxis und Privatnotiz. In der Dashboard-Agenda erscheint Mias Sprechstunde sogar neben den auf Ben eingeschränkten Widgets. Alle Beispiele sind fiktiv.

**A/B im Vergleich · Tablet und Widgets S/M/T/L.** Empfehlung A: Nach der Profilwahl steht eine dokumentierte starke Allergie knapp über dem heutigen Termin. Ohne solchen Hinweis beginnt A direkt mit dem Termin. B stellt immer den Tagesplan voran, verschiebt den Hinweis aber bei vielen offenen Einträgen aus dem Blickfeld. Die Bilder sind Entwürfe, keine Nachprüfung.

| Vorschlag | Risiko und Gegenmaßnahme |
| --- | --- |
| GE1 · Kalender und Agenda · kritisch | Bereits bei der Übergabe an den Kalender nur „Privater Termin“ und Zeit ausgeben, ohne Person, Fachrichtung, Ort oder Notiz. Zum Öffnen Profil wählen. Kalender aus bedeutet kein Eintrag. Auch ein neutraler Zeitblock verrät die Belegung. |
| GE2 · Teilnehmer und Sprache · kritisch | Teilnehmerkreis und aktive Bereiche in Akte, Kalender, Widgets und Sprachantworten einheitlich prüfen. Veraltete IDs dürfen den Kreis nicht auf alle erweitern. Vor der Profilwahl keine medizinischen Auskünfte, auch nicht bei Namensnennung. Die Profilwahl ist kein Zugriffsschutz. |
| GE3 · Impfpass · kritisch | Auffrischen mit bisherigem Enddatum, aber ohne Intervall erzeugte zehn weitere Jahre. Ein fehlendes Datum erscheint teils als „Dauerhafter Schutz“. Stattdessen Datum und Erinnerung vor dem Speichern prüfen, fehlende Folgeangaben offenlassen. Bestehende Daten nicht still umdatieren. |
| GE4 · Vorsorge und Termine | Abschlussdatum und nächste Erinnerung vor Bestätigung zeigen. Das hinterlegte Intervall beibehalten: zwölf Monate waren im Test korrekt konfiguriert. Auch andere Intervalle und Monatsenden nachprüfen. Vergangene offene Termine als „Status klären“ kennzeichnen, nicht automatisch erledigen. |
| GE5 · Persönliche Akte | Heute vor Archiv und ausführlichen Stammdaten zeigen. Erledigtes im Verlauf erhalten. Kontakte direkt erreichbar machen, „Akte schließen“ führt zur diskreten Profilwahl. |
| GE6 · Smartphone und Widgets | Zerhackte Termintitel durch Status in eigener Zeile entlasten. Lange Namen begrenzen, vollständige Namen zugänglich halten, mindestens 44 × 44 px je Aktion. Auch bei wenig Platz alle zugelassenen Profile erreichbar halten. |

**Prüfumfang.** 1.024 lokale Geometrieproben: acht Formate, acht Stile, hell/dunkel, DE/EN, jeweils Übersicht, Termine, Impfpass und Widgets. Nach Freigabe dieselben Fälle wiederholen, besonders bei deaktivierten Bereichen, Teilnehmerwechsel und ausgeschaltetem Kalender. Sprachlogik nur im Code beurteilt; echter Sprachdialog, Android-Gerät und paralleler Familien-Sync offen.

### Nachprüfung Gesundheit

- **GE1–GE2.** Der Kalenderdialog zeigt nur „Privater Termin“ und Zeit. Der Einstieg führt zur Profilwahl. Bei Beschränkung auf Ben, veralteter Teilnehmer-ID oder deaktivierten Bereichen erschien Mias Termin weder im Kalender noch in der Dashboard-Agenda. Der ausgeschaltete Kalender ist zusätzlich im Provider-Test abgedeckt. Der Sprachfilter akzeptiert nur die geöffnete, zugelassene Akte; abweichende oder mehrdeutige Namen geben keine Details frei.
- **GE3–GE4.** Auffrischung erst nach Speichern übernommen. Ohne Intervall blieb der Folgetermin leer. Bestehende, früher errechnete Fristen müssen mit den Unterlagen abgeglichen werden. Vorsorge abgebrochen und unverändert wiedergefunden, danach bestätigt: 22.12.2026 → 22.12.2027. Drei Monate ab 30. November und sechs Monate separat getestet.
- **GE5–GE6.** Tablet, Smartphone, Termine mit Verlauf und Widgets. Starker Hinweis und heutiger Termin im Blick, Profil schließen und alle fünf Personen über die Widget-Profilwahl erreichbar. 1.024 Geometrieproben wiederholt: keine gemessenen horizontalen Überläufe oder zu kleinen geprüften Aktionen. Der heutige Testtermin blieb auch im kurzen Querformat sichtbar.

`npm run check` (905 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Die Profilwahl verhindert versehentliches Anzeigen, ersetzt aber keine Authentifizierung. Offen: Android-Gerät, Telefonübergabe, echter Sprachdialog und paralleler Familien-Sync.

## 17 · Zyklus

**Ziel.** Vor der Profilwahl nichts Persönliches zeigen. Danach soll sofort erkennbar sein: Was habe ich heute eingetragen, wo stehe ich im Verlauf, was ist nur geschätzt?

**Ist-Zustand · 22. Dezember, fiktives Profil Mia.** Tablet 1280 × 800 · Smartphone 390 × 844. Das Rad beantwortet „Welcher Tag?“, nicht aber „Was habe ich eingetragen?“. Die dokumentierte Stimmung und Erschöpfung sind erst im Tagesdialog zusammen lesbar. Auf dem Smartphone füllt die Prognose den ersten Bildschirm.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Tag und Person erkennbar, Schätzung und Beobachtung nicht klar getrennt. |
| Fokus | 3/5 · Rad dominiert, aktueller Eintrag fehlt. |
| Einfachheit | 3/5 · Direktes Antippen, aber unklarer Speicherzeitpunkt. |
| Eigenständigkeit | 4/5 · Wiedererkennbares Rad, bei langen Verläufen irreführender Umlauf. |
| Konsistenz | 2/5 · Profilwahl, Dashboard und Kalender behandeln dieselbe Person unterschiedlich. |
| Raumnutzung | 2/5 · Viel freie Breite, heutige Kalenderzelle häufig unter dem sichtbaren Bereich. |
| Interaktion | 2/5 · Kleine Auswahlflächen, Escape verwirft Änderungen nicht. |
| Ästhetik | 3/5 · Ruhige Karten, konkurrierende Phasenfarben und doppelte Legenden. |

**Beibehalten:** bewusster Einstieg, lokaler Verlauf ohne Familien-Sync, Kalender standardmäßig aus. **Optimieren:** Heute samt Bearbeitung vor die Schätzung. **Überdenken:** Ein Umlauf des Rads ist kein Nachweis für einen neuen Beginn. **Potenzial:** A und B im Vergleich · Tablet A und Widgets. A zeigt Tagesprotokoll und Woche direkt, daneben den Monat auf breiten Geräten. B behält ein kleineres Rad, braucht aber mehr Höhe. **Übergreifend:** Keine Rückschlüsse über gemeinsam sichtbare Ausgaben. **Entscheidung:** A und ZY1–ZY6 freigegeben und umgesetzt.

| Vorschlag | Befund und empfohlene Absicherung |
| --- | --- |
| ZY1 · Profil und Widgets | Mit einem zugelassenen Profil oder Gerätezuordnung zeigen Widgets Zyklustag und Phase, M/L auch den Namen. Bei ungültiger Auswahl öffnet sich der unzugeordnete Altbestand. S/M/L und Vorschau nur als Profilzugang, im Diskretionsmodus neutral „Privat“. Ungültige Auswahl sperrt das Protokoll, Altbestand weder löschen noch automatisch zuordnen. |
| ZY2 · Kalender und Agenda | Bei eingeschalteter Kalenderanzeige und Diskretionsmodus sah man trotz Teilnehmerkreis nur Ben Mias Zyklus und ihren Avatar in der Agenda. Im Diskretionsmodus gar nicht veröffentlichen. Sonst bei aktivierter Freigabe nur neutralen privaten Hinweis für zugelassene Profile ohne Person, Quellbezeichnung oder verräterische Aktion. Auch Kalender-Sprachauskunft prüfen. Bereits das wiederkehrende Datum kann Rückschlüsse erlauben. |
| ZY3 · Schätzungen | Tag 33: „Heute“ neben dem vier Tage zurückliegenden 18. Dezember, Marker erneut am Ringanfang. Vergangene Schätzung als solche zeigen, keinen neuen Beginn oder sichere Phase ableiten. Ohne Daten keine Vorgaben als persönliche Mittelwerte ausgeben. Basis und Unsicherheit kennzeichnen, keine Verhütungsaussage. |
| ZY4 · Schalter und Datenschutztext | Trotz abgeschalteter Anzeige bleiben Eisprung und fruchtbares Fenster in Rad, Legende oder Hinweis erkennbar. Überall ausblenden. „Verlassen dieses Gerät niemals“ durch „Kein Familien-Sync; in manueller Sicherung enthalten“ ersetzen: [Backup](src/lib/backup.ts) exportiert Protokolle und Einstellungen. |
| ZY5 · Tagesprotokoll | Blutung am 23. Dezember blieb nach Escape gespeichert und verschob die angezeigte mittlere Dauer von vier auf drei Tage. Profil und vollständiges Datum zeigen, Entwurf erst beim Speichern übernehmen, Abbruch ohne Änderung. Künftige Tage nur ansehen; bestehende Zukunftseinträge nicht still löschen, aus heutiger Berechnung ausschließen und Korrektur erlauben. |
| ZY6 · Verlauf und Touch | Woche und heutiger Eintrag zuerst, Monatsansicht auf dem Tablet daneben, mobil aufklappbar. Profil direkt schließen. Einträge, Heute und Schätzungen nicht nur farblich unterscheiden, Datumsnamen für Screenreader, mindestens 44 × 44 px. |

**Messung.** 768 lokale Geometrieproben (acht Formate × acht Stile × hell/dunkel × DE/EN × Profil, Tagesdialog und Dashboard). 176/256 Profilproben zeigten die heutige Monatszelle nicht vollständig im sichtbaren Scrollbereich. In 256/256 Dialogproben unterschritt mindestens eine Stimmungs- oder Symptomtaste 44 px. Keine gemessene horizontale Überbreite der geprüften Widgetcontainer. Kein echter Sprachdialog, keine Android-Geräteabnahme. Die Entwürfe sind keine Nachher-Bilder.

### Nachprüfung Zyklus

- **ZY1–ZY2.** Widgets S/M/L führen auch bei Einzelprofil und Gerätezuordnung zur Profilwahl. Eine veraltete Teilnehmer-ID öffnete keinen Altbestand. Ohne Freigabe, im Diskretionsmodus oder bei ausgeschlossenem Profil erschien kein Hinweis. Bei Freigabe zeigten Kalenderdetail und Agenda nur „Private Erinnerung“ ohne Person. Laut [Sprachlogik](src/voice/answers.tsx) kann eine allgemeine Terminanfrage den neutralen Hinweis vorlesen, eine personenbezogene Anfrage ordnet ihn niemandem zu. Wiederkehrende Daten können Rückschlüsse erlauben.
- **ZY3–ZY4.** Überfällige Schätzung ohne neue Phase, leeres Protokoll ohne persönliche Prognose. Bei ausgeschalteter Fruchtbarkeitsanzeige blieben Eisprung und fruchtbare Tage verborgen. Kein Familien-Sync; manuelle Sicherungen enthalten die Daten.
- **ZY5–ZY6.** Im Tagesdialog verwarf Escape die Änderung, Speichern übernahm sie. Ein künftiger Alt-Eintrag ließ sich samt Notiz auf einen freien, nicht auf einen belegten Tag verschieben. Neue Zukunftseinträge waren gesperrt. Tablet · Smartphone · Monat aufgeklappt. In 768 wiederholten Geometrieproben keine gemessene Überbreite oder geprüfte Taste unter 44 × 44 px. Der heutige Tag war in der Wochenzeile aller 256 Profilproben sichtbar.

`npm run check` (906 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Die Profilwahl ist keine Zugriffssperre. Offen: echte Android-Geräteabnahme und gesprochene Kalenderabfrage.

## 18 · Vorsorge / Notfall

**Ziel.** Bei einem Stromausfall sofort Nummern, Leitfaden und Familienplan finden. Im Alltag erkennen, was wirklich vorhanden ist und was zuerst geprüft werden muss.

**Ist-Zustand · 22. Dezember 2026.** Tablet 1280 × 800 · Smartphone 390 × 844 · Widgets. Fünf fiktive Personen, Ziel zehn Tage. Vier Kennzahlen stehen vor der Soforthilfe. Die 112 beginnt auf dem Smartphone bei y = 1.647 px, der sichtbare Inhalt endet bei 775 px. Auf dem Tablet passt die Nummer ohne Warnung gerade noch ins Bild. „3 Tage“ bezieht sich allein auf Wasser mit überschrittenem MHD.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Bereiche klar, Bedeutung von „46 % vorbereitet“ unklar. |
| Fokus | 2/5 · Im Notfall stehen die Kennzahlen im Weg. |
| Einfachheit | 2/5 · Der Nachkauf führt trotz Fehlmenge zur leeren Liste. |
| Eigenständigkeit | 4/5 · Bebilderte Szenarien und Hausplan verbinden Wissen und lokale Angaben. |
| Konsistenz | 2/5 · Warnungen und ausgeschaltete Funktionen erscheinen je nach Oberfläche unterschiedlich. |
| Raumnutzung | 2/5 · Vier Karten untereinander mobil, abgeschnittener Titel im hohen Widget. |
| Interaktion | 2/5 · Unbestätigte Bestandsänderung und Kontaktlöschung, kleine Filter und Zuweisungen. |
| Ästhetik | 3/5 · Anschauliche Objekte, aber viele gleich gewichtete Balken, Rahmen und Abzeichen. |

**Beibehalten:** Sechs Offline-Leitfäden, Inventar nach Typ, Ort und Status, Checkliste und frei sortierbare Startansicht. **Optimieren:** konkrete Prüfanlässe statt Sammelwert. **Überdenken:** Bestandsdaten dürfen nicht aus einer Vorlage oder einem Tastendruck entstehen. **Potenzial:** A/B mobil · Tablet A und Widgets. **Übergreifend:** Warnungen unabhängig vom Inventar behandeln. **Entscheidung:** A (Soforthilfe vor Vorräten) und VN1–VN6 freigegeben. B verkürzt den Weg zur täglichen Vorratsprüfung, verschiebt aber die Leitfäden nach unten.

| Vorschlag | Beobachtung, Risiko und Gegenmaßnahme |
| --- | --- |
| VN1 · Soforthilfe | Nummern für Deutschland klar kennzeichnen, Plan von jeder Ansicht erreichbar machen, keine automatische Anwahl. Leitfäden kompakt vor die Bestandsliste. Abgehakte Schritte bleiben beim erneuten Öffnen erhalten: alten Stand kenntlich machen, neuen Vorfall mit bestätigtem Zurücksetzen beginnen. Die [Sprachzuordnung](src/voice/command.ts) öffnet bei Stromausfall nur die Wapp; gezielt zum Leitfaden führen. Inhalte vor fachlicher Freigabe mit offiziellen Quellen abgleichen. |
| VN2 · Tatsächliche Bestände | „Erneuert (+1 J.)“ machte aus 30 L mit Datum 19.12.2026 sofort 100 L bis 22.12.2027. Die Grundausstattung erzeugte zehn Artikel einschließlich 50 L Wasser mit Datum. Stattdessen Zielvorlage ohne Ist-Mengen oder erfundene MHD; beim Ersetzen tatsächliche Menge und Datum erfassen, erst nach Bestätigung schreiben. Alte Daten nicht umdeuten, zur Prüfung auffordern. |
| VN3 · Reichweite und Nachkauf | 100 Flaschen ohne Volumen werden zu 100 L und zehn Tagen. Nur eindeutige Volumina umrechnen, ungeklärte Mengen und überschrittene MHD separat zur Prüfung zeigen, keine Haltbarkeitsgarantie. [Berechnung](src/lib/prepping.ts) gewichtet Bestand und Checkliste 60:40; durch konkrete Lücken ersetzen. „1 nachkaufen“ ergab null Treffer, da MHD den Mengenstatus verdrängt. Beide Filter unabhängig zählen und verlinken. |
| VN4 · Warnungen und Widgets | Lokale NINA-Testwarnung: S/M addieren zwei MHD und eine Warnung zu „3“. T/L zeigen bei vollem Artikelbestand nur grünen Vorratsstatus, leere Widgets verschweigen die Warnung ganz. Alle Größen: eigene Warnzeile mit Region und direktem Einstieg, danach Vorratsaufgabe. Offline, Laden, veralteten Stand und erfolgreich leere Antwort unterscheiden. [Abruf](src/lib/nina.ts) bei dauerhaft offener App regelmäßig und nach Rückkehr erneuern, Zeitstempel anzeigen, ungültige Antworten nicht als Entwarnung werten. |
| VN5 · Familienplan | Kontakte und Dokumentenort stehen offen im Cockpit. Ein Tipp löschte den Testkontakt. Details erst im direkt zugänglichen Plan, Kontakt bearbeiten und Löschen bestätigen. Offline verfügbar heißt nicht ausschließlich lokal: [Familien-Sync](src/lib/familyDomainBridge.ts) kann Plan und Szenariofortschritt übertragen, [Backups](src/lib/backup.ts) enthalten sie. Beim Bearbeiten transparent machen. |
| VN6 · Funktionsgrenzen und Bedienung | Inventar und Checkliste ausgeschaltet: Kennzahlen bleiben, Bestandsklick zeigt keine Liste, der Kalender zeigt weiter den Artikel. Abgeschaltete Bereiche in Cockpit, Widgets und Kalender ausblenden, Daten erhalten. Filter und Personenzuweisung mindestens 44 × 44 px, direkte Personenwahl statt Durchschalten. Einkauf unverändert lassen. |

**Nachweise.** 1.024 lokale Geometrieproben: acht Formate × acht Stile × hell/dunkel × DE/EN × drei Startansichten und Dashboard. In 192/256 Cockpitproben war die 112 nicht vollständig sichtbar, in 128/256 bereits die erste Szenariokarte nicht. In jeweils 256/256 Inventar- und Checklistenproben mindestens ein Button unter 44 × 44 px, in 12/256 Dashboardproben vertikale Überbreite im Widget. Keine gemessene horizontale Überbreite der geprüften Container. Bearbeitung abgebrochen und gespeichert, eigene Aufgabe ergänzt, Widget geöffnet, bei 60 Artikeln 40 MHD-Treffer. Warnungen ausschließlich simuliert. Offen: Live-Aktualität, Android, echter Offline-Kaltstart, Sprachdialog, Scanner, paralleler Sync und fachliche Prüfung der Leitfäden. Keine Anrufe ausgelöst.

### Nachprüfung Vorsorge

- **VN1 · Gemeinsamer Rahmen.** Tablet mit erhabenem Segment, Smartphone mit neutraler Unterstreichung. Die orange Linie im ersten Entwurf war ein Darstellungsfehler. Beide Entwürfe verwenden nun Aufnahmen der echten Tab-Leiste. Auch künftig zentrale Tabs in Entwürfen übernehmen, nicht nachzeichnen. In der Wapp bleiben `ModuleHeader`, `WappToolbar` und `ViewTabs` maßgeblich. Gespeicherte Schritte nach Abbruch erhalten und nach Bestätigung zurückgesetzt.
- **VN2–VN3.** Vorlage mit zehn Zielmengen ohne fiktiven Bestand und ohne MHD. Abbruch ließ 30 L unverändert, Speichern übernahm 45 L. Wasser mit überschrittenem MHD oder unbekanntem Volumen zählt nicht zur Reichweite. Nachkaufen findet den Artikel auch bei gleichzeitigem MHD-Hinweis. Frühere automatische Einträge bitte am tatsächlichen Bestand prüfen.
- **VN4.** Alle Widgetgrößen zeigen die simulierte Warnung unabhängig vom Bestand, auch bei leerem Inventar. Einstieg zur regionalen Meldung und zu beiden MHD-Treffern geprüft. Bei ungültiger Folgeantwort blieb die vorige Warnung als veraltet gekennzeichnet.
- **VN5–VN6.** Familienplan aus dem Kopf erreichbar. Kontakt geändert, Löschung abgebrochen und anschließend bestätigt. Direkte Zuweisung an Kim geprüft. Bei ausgeschaltetem Inventar kein MHD-Eintrag im Kalender. Bei der Wiederholung der 1.024 Proben keine gemessenen Überläufe der geprüften Container oder zu kleinen geprüften Tasten. 112 und erste Szenariokarte in allen 256 Übersichtsfällen ohne NINA vollständig sichtbar.

`npm run check` (907 Tests in 117 Dateien), `npm run build` und `npm run test:ui` bestanden. Die technischen Änderungen sind keine fachliche Freigabe der Leitfäden. Externe und Geräteprüfungen wie oben bleiben offen.

## 19 · Schule

**Ziel.** Was haben Mia und Ben gerade, wann kommen sie aus der Schule und was müssen sie mitnehmen? Den Rest der Woche vergleichen, ohne die Übersicht zu verlassen.

**Ist-Zustand · Dienstag, 22. Dezember 2026, 09:12 Uhr.** Tablet · Smartphone · Widgets S/M/T/L · XL. Fiktive Pläne, Wally hell. Dienstag ist korrekt markiert. Auf dem Tablet sind beide Pläne vollständig sichtbar. Mobil steht Bens laufende Doppelstunde am unteren Rand, sein Unterrichtsende fehlt im ersten Bild. Im kleinen Widget ist es genau umgekehrt: beide Schlusszeiten, kein Fach.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 4/5 · Tag, Personen und Doppelstunden gut erkennbar. |
| Fokus | 3/5 · Das aktuelle Fach fällt auf, die Schlusszeit muss man aus der letzten belegten Zeile ablesen. |
| Einfachheit | 3/5 · Hausaufgaben lassen sich direkt abhaken. In den Arbeiten konkurrieren Filter, Symbole und Aktionen. |
| Eigenständigkeit | 5/5 · Fachfarben, zusammenhängende Stunden, Pausen und Zeitfortschritt machen den Plan gut lesbar. |
| Konsistenz | 2/5 · Ausgeschaltete Funktionen wirken nicht durchgängig auf andere Ansichten. |
| Raumnutzung | 3/5 · Gute Tabletaufteilung, mobil wiederholtes „Frau …“ statt lesbarer Namen. |
| Interaktion | 2/5 · Kleine Aktionen, sofortige Löschung und keine fokussierbaren Bearbeitungszellen. |
| Ästhetik | 3/5 · Ruhiges Wochenraster, deutlich mehr Rahmen und Abzeichen in den Zusatzansichten. |

**Beibehalten:** Wochenraster, Einzelansicht, Einrichtung und frei sortierbare Funktionen. **Optimieren:** laufendes Fach und Schlusszeit zusammen zeigen. **Überdenken:** Was wirkt für ein Kind, was für alle? **Potenzial:** A · Tageszeilen über der Woche gegen B · Tagesablauf mit separater Woche. **Übergreifend:** Kalender, Widget und Wapp müssen dieselben Funktionsgrenzen beachten.

**Empfehlung A** · Tablet · Widgets. Beide Kinder sind vor dem ersten Scrollen vergleichbar, die Woche bleibt direkt zugänglich. Mobil rutscht dafür die letzte Stunde weiter nach unten. B macht den restlichen Tag besser lesbar, verlangt aber einen zusätzlichen Schritt für morgen. Entwürfe im lokalen Browser mit unverändertem Originalkopf und echten `ViewTabs`, keine neue Startansicht.

**Messung.** Acht Größen × acht Stile × hell/dunkel × DE/EN. In 96 von 256 Stundenplanproben lag die Unterkante mindestens einer laufenden Stunde unter dem sichtbaren Planrand. In Lehrer, Aufgaben, Noten und Schulmitteln gab es jeweils in 256 von 256 Proben mindestens eine Taste unter 44 px Breite oder Höhe. In 160 Dashboardproben war der Widgetinhalt höher als der Innenbereich. Das misst Platzbedarf, nicht automatisch unerreichbare Inhalte.

| Vorschlag | Befund, Risiko und Gegenmaßnahme |
| --- | --- |
| SCH1 · Tageszeilen | Pro Kind laufendes Fach, nächste Stunde, Schlusszeit und aktivierte Packhinweise. Pausen, Doppelstunden und Unterrichtsende ausdrücklich unterscheiden. Lehrernamen nur bei Platz anzeigen, vollständig im Detail. |
| SCH2 · Widgets | S zeigt Fach und Schluss, M/T dazu Packhinweise, L/XL den Verlauf. Leerer Folgetag: „Morgen frei“ erhalten und nächsten belegten Tag nennen, sofern bekannt. Ferien und individuelle freie Tage beachten. Beim Öffnen des persönlichen Widgets erschienen beide Pläne. Das angezeigte Kind übernehmen, ohne die allgemeine Startreihenfolge zu ändern. |
| SCH3 · Funktionsgrenzen | **Hohe Priorität:** Trotz abgeschalteter Noten ließ sich bei einer Arbeit eine Note wählen und speichern. Bei ausgeschalteten Aufgaben blieb die Arbeit im Kalender, bei deaktiviertem Packen der Hinweis im Widget. Anzeige und Schreibwege sperren, Daten bei Reaktivierung erhalten. |
| SCH4 · Zuordnung | Nach Entfernen von Mias Stundenplan blieb ihre Arbeit im Kalender, nicht in der Aufgabenliste. Dauerhafte Schulteilnahme von temporärer Ansicht unterscheiden. Packhinweise gelten je Fach für alle: „Testmappe“ unter Mia erschien auch bei Ben. Gemeinsame Wirkung explizit beschriften, keine stillschweigende Umverteilung. |
| SCH5 · Löschen und Noten | Arbeit und Zeugnis verschwanden jeweils nach einem Klick. Die Note blieb mit Verweis auf die gelöschte Arbeit bestehen. Löschung mit Name und Folgen bestätigen, Note als eigenständigen Eintrag behalten und Verknüpfung lösen. Noten und Zeugnisse nach Abbruch, Löschen und Neuladen gegenprüfen. |
| SCH6 · Bedienung | Stundenplan bearbeiten: Übermalen blieb nach Tabwechsel und Neuladen erhalten, keine fokussierbare Zelle. Entwurf mit Speichern/Abbrechen, Wechsel bei Änderungen absichern, Tastatur zusätzlich zum Streichen. Lehrer, Aufgaben und Schulmittel auf 44 × 44 px bringen, Nebenaktionen bündeln. |

**Gegenprobe:** Hausaufgabe abhaken, neue Aufgabe mit Escape verwerfen und anschließend speichern funktionierten. Keine echten Schuldaten oder externen Schulzugänge verwendet.

### SCH7 · Fächer & Noten statt separatem Lehrer-Tab

**Freigegebener Nutzervorschlag · Entwürfe.** Tablet · Smartphone · Fächer verwalten. Fünf statt sechs Tabs. Die bisherige Lehreransicht zeigt Frau Weber doppelt, die Notenübersicht nur Mathe. Stattdessen alle belegten Fächer je Kind zeigen, auch ohne Note. Die zentrale Personenwahl genügt. Bei „Alle“ nach Kind gruppieren, nie stillschweigend dem ersten Kind zuordnen.

- **Alltag:** „+ Note“ übernimmt Kind und Fach. Test und Arbeit getrennt benennen, vorhandene Arbeiten direkt verknüpfen statt doppelt zählen. Mündliche Noten und Referate erhalten. Bei vielen Einträgen letzte Noten zeigen, Verlauf aufklappen.
- **Verwaltung:** Fächer aus dem Stundenplan übernehmen, weitere ergänzen. Raum je Kind und Fach statt nur an der Lehrkraft hinterlegen. Lehrkräfte wiederverwenden, mehrere je Fach erlauben. Klassenleitung auch ohne Fach, Kontaktnotizen und bisherige Räume erhalten. Ausblenden eines Fachs darf weder Plan noch Historie löschen.
- **Halbjahr:** Der bisherige Schnitt umfasst alle Jahre. Zeitraum pro Kind explizit wählen, alte Einträge ohne sichere Zuordnung erhalten. Test und Arbeit zunächst wie bisher schriftlich werten, Gewichtung kenntlich machen. Halbjahresnote manuell ins zugehörige Zeugnis eintragen, nicht aus dem Schnitt ableiten oder nochmals mitrechnen. Keine zweite Zeugnisablage.
- **Übergang:** Lehrkräfte und Noten getrennt schaltbar lassen. Ohne Noten heißt der Tab „Fächer“, ohne beide entfällt er. Frühere Reihenfolge am ersten aktivierten der beiden Plätze zusammenführen. Alte Sicherungen, Sync, Spracheinstiege sowie Wechsel zwischen Kindern und Halbjahren ausdrücklich nachprüfen. Keine Noten in Widgets.

### Nachprüfung Schule

**Variante A · SCH1–SCH7.** Tablet · Smartphone · Widgets · XL. Beide Tageszeilen mit Fach und Schulschluss waren in allen 256 Kombinationen vor dem Scrollen sichtbar. Dafür lag eine laufende Stunde im Wochenraster in 160 statt 96 Proben teilweise unter dem sichtbaren Rand. Das Raster bleibt scrollbar. Im Widget-Beispiel mit zwei Kindern benötigte keine der 256 Dashboardproben zusätzlichen vertikalen Platz (vorher 160). Längere Inhalte bleiben scrollbar.

- **Fächer & Noten:** Tablet · Mobil · Verwaltung. Raumwechsel nach Neuladen erhalten. Verknüpfte Arbeit nur einmal gewertet; nach bestätigtem Löschen blieb die Note eigenständig erhalten. Zeugnislöschung abgebrochen und anschließend bestätigt. Manuelle Halbjahresnoten zählen nicht zum Schnitt. Alte Noten ohne Zeitraum bleiben ohne Zuordnung.
- **Bedienung:** Planentwurf per Tastatur geändert, verworfen und gespeichert. Aufgaben, Kalenderfilter, Funktionsschalter und persönlicher Widget-Einstieg geprüft. In den vermessenen Schulansichten keine sichtbare Taste unter 44 × 44 px. Sprachbefehle öffnen Ansichten, lesen aber keine Noten vor.
- **Datenschutz:** Der bestehende [Familienadapter](src/lib/familyDomainBridge.ts) übergibt bei freigegebenem Schulbereich auch Noten und Zeugnisse. Das Abschalten der Notenansicht ist keine Sync-Sperre. Fachräume und Halbjahre lokal mit fiktiven Daten über Backup und Adapter geprüft, nicht über ein Live-Backend. Vor einer Freigabe den Teilnehmerkreis prüfen und den Umfang in der Familienfreigabe ausdrücklich benennen.

**Offen:** Bedienung auf echter Android-Hardware, Spracheingabe am Gerät sowie Import und Vertretungen mit einem externen Schulzugang.

## 20 · Training

**Ziel.** Am Wand-Tablet sehen, wer heute noch trainiert. Mobil die richtige Einheit mit Dauer und Notiz öffnen, ohne sie versehentlich abzuhaken. Bewegung sichtbar machen, ohne Körperwerte öffentlich zu zeigen.

**Ist-Zustand · Dienstag, 22. Dezember 2026, 09:12 Uhr.** Tablet · Smartphone · Widgets S/M/L · Einrichtung · Einstellungen. Wally hell, fiktive Daten. Lea war Montag Rad fahren, Ben hat Dienstag Krafttraining erledigt. Leas gleichnamige Einheit steht noch aus. Der Ring sagt trotzdem „3 von 6“. Auf 1280 × 800 sind die Titel in den sieben Spalten kaum erkennbar. Mobil stehen erst zwei Statistiken und der Montag vor der offenen Einheit.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Heute markiert, nächste offene Einheit nicht hervorgehoben. |
| Fokus | 2/5 · Vierwochenquote vor der heutigen Aufgabe. |
| Einfachheit | 3/5 · Vorlagen helfen, doch die Zuordnung bleibt implizit. |
| Eigenständigkeit | 4/5 · Wochenring, Trainingsarten und Aktivitätsraster prägen die Wapp. |
| Konsistenz | 1/5 · Ring, Plan, Kalender und Widget widersprechen sich. |
| Raumnutzung | 2/5 · Titel auf Tablet abgeschnitten, viel Leerraum in L. |
| Interaktion | 2/5 · Antippen verändert sofort den Verlauf, kleine Bearbeitungstasten. |
| Ästhetik | 3/5 · Ruhige Grundflächen, viele gleich gewichtete Karten und Symbole. |

**Messung.** Je 256 Browserproben (acht Größen × acht Stile × hell/dunkel × DE/EN). In 92 Planproben überstieg mindestens ein Titel seine Breite, in 96 lag die offene Einheit nicht vollständig im sichtbaren Bereich, in zwei war der Plan horizontal zu breit. Plan und Gewicht hatten jeweils in allen 256 Proben mindestens eine Taste unter 44 × 44 px. In acht Dashboardproben überstieg der Widgetinhalt die verfügbare Höhe.

**A · Heute plus Woche (empfohlen):** Tablet · Smartphone · Widgets. Gemeinsamer Kopf und Personenwahl bleiben. Stilakzent für die nächste offene Einheit; Zeilen mit Person, Dauer und Status statt sieben schmaler Spalten. Auf Tablet Wochenring daneben, mobil Verlauf unter dem Plan. **B · Tagesauswahl:** Tablet · Smartphone. Mehr Ruhe bei vielen Einheiten pro Tag, dafür sind andere Tage erst nach Auswahl vergleichbar. Statische Entwürfe mit korrigierter Zählung, keine Änderung am Produkt.

| Vorschlag | Befund, Risiko und Gegenmaßnahme |
| --- | --- |
| TR1 · Einstieg | „Einheit öffnen“ zeigt Dauer, Notizen und Person. Erst „Erledigt“ protokolliert, mit Rückgängig. Zurück führt an dieselbe Stelle. Bei mehreren offenen Einheiten Auswahl, bei Ruhetag nächste Einheit nennen. Kein zusätzlicher Timer. |
| TR2 · Woche und Motivation | Wochenring und Aktivitätsraster behalten, Minuten und aktive Tage vor „Zuverlässigkeit“ stellen. Die Quote rechnet den heutigen Plan vier Wochen zurück, auch bei neuen Plänen. Ohne historische Sollwerte nur echte Aktivitäten zeigen. Ohne Plan statt „0/0“ freie Einheiten zählen; ohne Daten Vorlagen zuerst. |
| TR3 · Zählung | **Hoch:** [Statistik](src/lib/training.ts) zählt den gleichen Titel für zwei Personen, Karten prüfen die Plan-ID. Einheit über Person, Plan-ID und Datum genau einmal zählen. Freie und importierte Einheiten nicht allein anhand des Titels anrechnen. Freitag ließ sich schon Dienstag abhaken. Zukunft nur planen, vergangene Tage nachtragen lassen. |
| TR4 · Teilnehmer und Widgets | **Hoch:** Nur Lea freigegeben, trotzdem zeigte das Widget Bens Messwerte und „Fertig“ entfernte seinen Eintrag. Auch im Kalender blieb sein Schwimmen. Dauerhaften Teilnehmerkreis überall vor Anzeige und Schreiben anwenden. Persönliches Widget öffnete wieder „Alle“. S zeigt nächste offene Einheit, M öffnet sie, L ergänzt Tagesliste und Woche. Keine Körperwerte oder direkten Löschaktionen. |
| TR5 · Persönliche Messwerte | **Hoch:** „Alle“ verbindet Leas 71 und Bens 82 kg zu „+11 kg“. Vor Anzeige und Eingabe eine Person wählen, Ziele und Verläufe trennen, Änderungen neutral darstellen. Altwerte ohne Zuordnung erhalten, nicht automatisch verteilen. [Sync-Adapter](src/lib/familyDomainBridge.ts) enthält auch Messwerte; Filter sind keine Zugriffssperre. Umfang bei Freigabe erklären, Sync-Regeln nicht still ändern. |
| TR6 · Schreiben und Löschen | Erneute Eingabe für Ben am selben Tag ersetzte 82 kg durch 81 kg und entfernte unbemerkt 19 % Körperfett. Bestehende Messung vorbefüllen, fehlende Felder erhalten, Ersetzen und Löschen bestätigen. Freie Logs und Messungen verschwanden mit einem Klick. Planlöschung hat bereits eine Bestätigung. |
| TR7 · Bedienung | Bearbeiten aktuell 30 × 30 px. Aktionen mindestens 44 × 44 px, zugänglich per Tastatur, sekundäre Aktionen bündeln. In Editor, Vorlagen und freiem Training Person oder „Allgemein“ ausdrücklich wählen. Bei „Alle“ erzeugte die erste Vorlage drei unzugeordnete Einheiten. |

**Gegenprobe vor dem Umbau:** Lea auswählen, abhaken, zurücknehmen, freies Training erfassen, „Pilates“ anlegen und Planlöschung abbrechen funktionierten.

### Nachprüfung Training

**Freigegeben und umgesetzt: A · Heute plus Woche, TR1–TR7.** Tablet · Smartphone · Einheitsdetails · Widgets S/M/L · Vorlagen.

- **Plan und Fortschritt.** Der Ring zeigt im selben Beispiel 2 von 6 statt 3 von 6. Leas Krafttraining bleibt offen, obwohl Ben seine gleichnamige Einheit erledigt hat. Öffnen ändert nichts. Abschluss und Rückgängig, Zukunftssperre sowie getrenntes Löschen von Plan und Protokoll geprüft. Freie Einheiten zählen zur Aktivität, nicht zum Plansoll.
- **Personen.** Das persönliche Widget öffnet Leas Ansicht. Bei Freigabe nur für Lea erscheint Bens Schwimmen nicht im Kalender. Das Widget auf Bens Gerät zeigt dann auch Leas Training nicht. Keine Körperwerte oder direkten Abschlussaktionen im Widget. Die Sprache öffnet nur den Plan oder die nächste Einheit.
- **Messwerte · mobil · Einstellungen.** Die Gewichtskorrektur erhält den Körperfettwert. Leas und Bens Ziele blieben nach Neuladen getrennt. Der Backup-Rundlauf erhält persönliche und frühere globale Ziele, ohne Altwerte einer Person zuzuschreiben.
- **Messung.** Je 256 Browserproben für Plan, Gewicht und Dashboard wie oben. Keine abgeschnittenen Plantitel, zu kleinen geprüften Tasten oder horizontalen Überläufe. Die nächste Aktion blieb sichtbar. Im niedrigen L-Widget entfällt die Wochenleiste; auch bei 740 × 360 im Stil Flow kein Höhenüberlauf mehr.

**Restrisiko:** Der Teilnehmerfilter ist keine Zugriffssperre. Bei aktiviertem Familien-Sync für Training werden auch Gewicht und Körperfett übertragen. Live-Sync und Health Connect auf einem echten Android-Gerät bleiben offen, insbesondere ein Wechsel der freigegebenen Person während des Imports.

## 21 · Studium

**Ziel.** Vor dem Aufbruch sehen, wer wann in welchen Raum muss und was noch abzugeben ist. Am Smartphone eine Frist öffnen oder eine Lernphase starten, ohne durch einen Personenwechsel den Eintrag jemand anderem zuzuordnen.

**Ist-Zustand · Dienstag, 22. Dezember 2026, 09:12 Uhr.** Tablet · Smartphone · Widgets · Leerzustand · Einstellungen. Wally hell, fiktive Daten. Leas nächster Kurs beginnt um 10 Uhr in H 3. Das M-Widget zeigt stattdessen die um 9 Uhr beendete Statistik. Auf dem Smartphone stehen drei Kennzahlen vor dem Kurs. Bens Portfolio ist um 12 Uhr fällig, Leas Laborbericht seit gestern offen. Beides fehlt im Plan.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Uhr und nächster Kurs stimmen, die Person fehlt im Hinweis. |
| Fokus | 2/5 · Semesterwerte vor Tagesaufgaben, überfällige Arbeit verschwindet. |
| Einfachheit | 3/5 · Drei Funktionen, aber Fortschrittsanzeige ändert unbemerkt den Status. |
| Eigenständigkeit | 4/5 · Wochenplan, Hörsaal, Semesterverlauf und Fokuszeit passen zusammen. |
| Konsistenz | 1/5 · Wapp, Kalender und Widgets zeigen unterschiedliche Personenkreise. |
| Raumnutzung | 2/5 · Schmale Kursspalten neben leeren Tagen, mobil kaum Plan im ersten Bild. |
| Interaktion | 2/5 · Kleine Ziele, falscher Wochentag und wechselnde Zuordnung beim Lernen. |
| Ästhetik | 3/5 · Gut erkennbare Kursfarben, viele gleich gewichtete Flächen. |

**Messung.** Je 256 Kombinationen für Plan, Fristen, Fokus und Dashboard (acht Größen, acht Stile, hell/dunkel, DE/EN). In allen drei Wapp-Ansichten je 256 Proben mit mindestens einer Taste unter 44 × 44 px. In 64 Planproben war die Live-Zeile nicht vollständig im ersten Blickfeld, in 96 Fokusproben der Startknopf. In 32 Plan- und 92 Dashboardproben überschritt mindestens ein Titel seine Breite. In 80 Dashboardproben war der Widgetinhalt höher als der verfügbare Platz.

**A · Tagesagenda mit Wochenvorschau (empfohlen).** Tablet · Smartphone · Widgets S/M/L. Nächster oder laufender Kurs im Stilakzent, überfällige Abgaben direkt darunter. Kurse und Fristen folgen in zeitlicher Reihenfolge. Wochenvorschau mit möglichen Kollisionen derselben Person rechts, mobil darunter. Tagesauswahl per Taste, „Heute“ führt zurück. Eine Zeile öffnet Details, Zurück erhält Tag, Filter und Position. **B · Tag zuerst wählen.** Tablet · Smartphone. Gut für wechselnde Blocktage, aber überfällige Aufgaben rutschen mobil nach unten und spätere Konflikte sind nicht direkt sichtbar. Statische Entwürfe, keine Produktänderung.

**Beibehalten:** gemeinsamer Kopf, Personenwahl, Start nach Funktionsreihenfolge, Wochen- und Einzeltermine. **Optimieren:** Tagesagenda und Widgets. **Überdenken:** stilles Abschließen und wechselnde Timerzuordnung. **Potenzial:** Konflikte vor dem Aufbruch erkennen. **Übergreifend:** dieselben Zeit-, Personen- und Funktionsfilter für alle Einstiege.

| Empfehlung | Befund, Risiko und Gegenmaßnahme |
| --- | --- |
| ST1 · Plan | „Plan · Fristen · Fokus“ statt abgeschnittener Tabs. Tagesagenda wie A, vergangene Kurse einklappbar. Den ersten Kurs oder eine Frist direkt öffnen. Ohne Daten Kursanlage und Import anbieten. Auf allen Größen Tastaturbedienung und 44 × 44 px sichern. |
| ST2 · Fristen | **Hoch:** Der Laborbericht fehlt in der Fristliste, obwohl er gespeichert ist. Antippen der 75 % erledigt das Portfolio sofort. Überfällig, heute, später und erledigt trennen. Uhrzeit berücksichtigen, ohne Uhrzeit bis Tagesende offen. Fortschritt getrennt vom ausdrücklichen Abschluss mit Rückgängig; bestehende Erledigungen erhalten. |
| ST3 · Teilnehmer und Widgets | **Hoch:** Widget und Kalender zeigen Bens Portfolio trotz Beschränkung auf Lea. Auch separat bei deaktivierten Fristen reproduziert. Das Widget zeigt zudem 45 Minuten trotz ausgeschaltetem Fokus. Freigabe vor Anzeige und Änderung anwenden, bei leerer Schnittmenge keine fremden Daten zeigen. Persönlicher Einstieg behält die Person und öffnet das passende Ziel. S: nächste Aktion und Warnung, M: zusätzlich nahe Frist, L: Tagesauszug. Kalender bei Änderungen an Zeit, Titel, Person und Freigabe aktualisieren. |
| ST4 · Fokus | **Hoch:** Lea startet AuD, Wechsel zu Ben, 25 Minuten werden für Ben mit Leas Kurs gespeichert (beschleunigter Sekundentakt). Neuladen setzt 21:27 auf 25:00 zurück. Person und Kurs beim Start festlegen, Zielzeit bzw. pausierte Restzeit lokal erhalten, beim Abschluss Berechtigung erneut prüfen und nur einmal buchen. Pausen nie zählen, Abbruch bewusst bestätigen. |
| ST5 · Kurseditor | **Hoch:** Die Woche endet laut Kopf am 26., obwohl Sonntag der 27. sichtbar ist. Sein Plus öffnet Montag; Sonntag fehlt im Wähler. Echte Tagesdaten verwenden, Endzeit und Zeitraum prüfen. Nach Kurslöschung blieb die Kurs-ID am Portfolio. Verknüpfungen nach Hinweis lösen, Fristen und Lernzeit erhalten. |
| ST6 · Semester und Zeit | 30/30 ECTS sind 20 geplante Punkte für Lea und 10 für Ben, kein persönlicher Abschluss. Pro Person geplante ECTS und tatsächliche Lernzeit unterscheiden, Semesterverlauf nachordnen. Zeitgleiche Klausur und Vorlesung derselben Person markieren. Eine Abgabe nicht wie im [Kalenderprovider](src/lib/study.ts) als pauschalen 90-Minuten-Termin behandeln. |
| ST7 · Import und Datenschutz | **Hoch, Codebefund:** Der [ICS-Import](src/lib/academicIcs.ts) ignoriert einzelne reguläre Kurstermine, leitet aus zwei passenden Terminen eine wöchentliche Serie ab und prüft Dubletten ohne Person. Vor dem Speichern Person, konkrete Daten, Zuordnung und ausgelassene Einträge zeigen. Der [Familien-Sync](src/lib/familyDomainBridge.ts) umfasst auch Fristnotizen und Lernprotokolle. Umfang erklären, nicht still ändern. Sprachzugriff nur zur Navigation. |

**Gegenprobe vor dem Umbau:** Dienstag für Lea angelegt, umbenannt, Löschen abgebrochen; Editor und Kurs blieben erhalten.

### Nachprüfung Studium

**Freigegeben und umgesetzt: A · Tagesagenda mit Wochenvorschau, ST1–ST7.** Tablet · Smartphone · Leerzustand · Widgets S/M/L.

- **Plan und Semester.** Um 09:12 steht Leas Kurs um 10:00 in H 3 an erster Stelle, auch im Widget. Die Woche endet am Sonntag, 27. Dezember. Der Plan markiert Leas gleichzeitige Klausur und Vorlesung, zeigt 20 bzw. 10 geplante ECTS statt eines gemeinsamen Abschlusses. Sonntagskurs mit ungültiger Endzeit gesperrt, korrigiert, angelegt und nach abgebrochener Löschung erneut geöffnet. Die Speichertaste blieb bei 360 × 740, 390 × 844 und 740 × 360 erreichbar.
- **Fristen.** Der überfällige Laborbericht bleibt sichtbar. 100 % Vorbereitung ließen das Portfolio offen. Erledigen und Rückgängig separat geprüft. Nach Zuordnung des Entwurfsstudios zu Lea blieb Bens Portfolio bei Ben, ohne Kursverweis. Abgaben mit Uhrzeit belegen eine Minute im Kalender statt 90.
- **Personen und Navigation.** Leas Widget öffnete ihren Kurs ohne Bens Plan. Bens Portfolio war bei Beschränkung auf Lea sowie separat bei deaktivierten Fristen in Kalender und Widgets ausgeblendet. Bei Freigabe öffnete der Kalender direkt das Portfolio. Sprache navigiert nur, ohne Timerstart oder Abschluss.
- **Fokus.** Nach drei Minuten pausiert, neu geladen und bei 22:00 fortgesetzt. Nach Wechsel zu Ben und Neuladen nach Ablauf erhielt nur Lea 25 Minuten für AuD. Der laufende Timer ist lokaler Sitzungszustand (`fc.study.focus`), kein zusätzlicher Sync-Bereich. Der Backup-Rundlauf bewahrt abgeschlossene Lernzeiten und offene Fristen mit 100 % Fortschritt, übernimmt aber keinen laufenden Timer.
- **ICS-Vorschau.** Eine lokale Datei mit Blockkurs und Abgabe blieb bis zur Bestätigung ohne Schreibwirkung. Der Kurs wurde für Lea nur am 27. Dezember gespeichert. Wiederholungen verwenden konkrete Daten im Importfenster. Die Zuordnung nach Titel bleibt eine Heuristik; bei Bedarf nach dem Import korrigieren.
- **Messung.** Je 256 Kombinationen für Plan, Fristen, Fokus und Dashboard. Keine zu kleinen geprüften Tasten, abgeschnittenen Beispieltitel oder gemessenen Überläufe. Nächster Kurs und Fokus-Startknopf im ersten Blickfeld.

**Offen:** Echte Android-Abnahme beim Standby und Aufwachen, externe Hochschul-Feeds und Live-Sync. Die Teilnehmerauswahl begrenzt die Anzeige, nicht den Zugriff anderer Geräte auf bereits synchronisierte Studieninhalte.

## 22 · Abfahrten

**Ziel.** Vor der Haustür entscheiden: Welche Fahrt erreiche ich noch, wann muss ich los und komme ich rechtzeitig an? Ein Ausfall muss auch ohne Farbe und ohne Öffnen der Wapp verständlich sein.

**Ist-Zustand · `bc55108`, Dienstag, 22. Dezember 2026, 07:40 Uhr.** Tablet · Smartphone · Widgets S/M/L · Leerzustand. Lokales Chrome, Wally hell, fiktive Fahrten, simulierte Antworten und Kartenkacheln, externe Anfragen blockiert. Sechs Minuten Fußweg zum Marktplatz: 07:43 ist zu knapp, 07:47 fällt aus, 07:51 ist erreichbar. Das S-Widget findet den richtigen Bus, nennt aber elf Minuten bis zur Abfahrt statt fünf bis zum Aufbruch. Die Route „Schule“ empfiehlt trotz Ausfall 07:57. Die passende Alternative fährt dann schon seit sechs Minuten.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Haltestelle und Richtung klar, Aufbruch und Abfahrt leicht zu verwechseln. |
| Fokus | 2/5 · Zwei unbrauchbare Fahrten vor der erreichbaren; Ausfall als Hauptroute. |
| Einfachheit | 3/5 · Direkte Bearbeitung, aber Anbieterwahl und zwei verschiedene Plus-Aktionen im Kopf. |
| Eigenständigkeit | 4/5 · Gehzeit, Linien, Umstiege und Karte machen die Tafel alltagstauglich. |
| Konsistenz | 1/5 · Dieselbe ausgefallene Verbindung erscheint im Widget ohne Warnung. |
| Raumnutzung | 3/5 · Gute Tablet-Spalten; mobil verdrängen weitere Haltestellen die erste Route. |
| Interaktion | 2/5 · Alternative öffnet ihre Karte, ist aber nur 36 px hoch. |
| Ästhetik | 3/5 · Gut erkennbare Linien; blasse Hinweise und viele gleich gewichtete Zeitangaben. |

**Messung.** Je 256 Kombinationen für Wapp und Dashboard (acht Formate zwischen 360 und 1440 px, acht Stile, hell/dunkel, DE/EN). In allen 256 Wapp-Proben mindestens eine Taste unter 44 × 44 px. In 64 lag die erste erreichbare Zeile nicht vollständig im ersten Blickfeld. In 96 Wapp- und 38 Dashboardproben war mindestens eine Richtung zu breit, in acht Dashboardproben der Widgetinhalt zu hoch. Karte der Alternative, Route und Haltestelle geöffnet und jeweils zur Tafel zurückgekehrt.

**A · Aufbruch zuerst (empfohlen).** Tablet · Smartphone · Widgets S/M/L. Die erste erreichbare Fahrt steht einmal hervorgehoben oben. Darunter bleiben Ausfall, zu knappe Fahrten und Alternativen sichtbar. Die Route zeigt ihre tatsächlichen Start- und Ankunftszeiten. Mobil folgt die erste Route vor weiteren Haltestellen. **B · Chronologische Tafel.** Tablet · Smartphone. Leichter mit dem Aushang zu vergleichen, aber bei mehreren Ausfällen muss man die passende Zeile suchen. Beide Varianten sind statische Entwürfe, keine Umsetzung.

| Empfehlung | Risiko und Gegenmaßnahme |
| --- | --- |
| AB1 · Aufbruch und Abfahrt | **Hoch.** Bei neun Minuten Gehzeit und elf Minuten bis zur Abfahrt lautet die Anzeige „Jetzt! (11m)“. [Gehzeit](src/lib/departures.ts) vor dem Runden abziehen, Restzeit und Uhrzeit des Aufbruchs von der Abfahrt trennen. Keine Empfehlung für vergangene oder zu knappe Fahrten. |
| AB2 · Zielzeit | **Hoch.** Die [Routenkarte](src/departures/DeparturesModule.tsx) zieht die Dauer der ersten Fahrt von der Zielzeit ab. Bei ÖPNV stattdessen nur tatsächlich angebotene, nicht ausgefallene Verbindungen vergleichen. 07:51 → 08:12 passt für 08:15. In den geladenen Treffern keine passende Fahrt? Das ausdrücklich sagen, nicht auf den ganzen Tag schließen. Gehzeit nicht doppelt zählen. Auto/Rad als Schätzung, ohne Verkehrsdaten entsprechend kennzeichnen. |
| AB3 · Datenstand | **Hoch.** Beim Teilausfall steht oben grün 07:42, obwohl der Schulbus noch von 07:40 stammt. Reine Planzeit wurde als „pünktlich“ ausgegeben. Je Halt und Route letzten Erfolg führen, alte Antworten nach Wechsel verwerfen, funktionierende Quellen weiter aktualisieren. Plan, Echtzeit, Laden, Fehler und veraltete Daten trennen. Bei veralteten Daten keinen Aufbruch empfehlen. |
| AB4 · Widgets und Sprache | **Hoch.** Ausfall, zu kurze Gehzeit und ausgefallene Route erscheinen als normale Fahrten. Beim Laden, offline und bei leerer Antwort dieselbe Meldung. Eine gemeinsame Auswahl für Wapp, [Widgets](src/dashboard/widgets/DeparturesWidget.tsx) und [Sprache](src/voice/answers.tsx). S zeigt Aufbruch und Bus, M zusätzlich Störung oder Alternative, L auch Route. Keine falsche Ersatzfahrt bei unbekanntem Sprachziel. |
| AB5 · Personen | **Mittel.** Bens Gerät zeigt Leas Schulbus, weil der erste Eintrag gewinnt. Auf dem Wandgerät „Alle“, auf persönlichen Geräten eigene und gemeinsame Einträge, eigene zuerst. Gleiche Auswahl für Ansage und Widget; beim Öffnen zur gewählten Karte. Keine fremde Fahrt als Ersatz. Filter sind kein Zugriffsschutz. |
| AB6 · Bedienung | **Mittel.** Ein Plus mit beschrifteter Wahl „Haltestelle“ oder „Route“, Anbieterwahl in den bestehenden Einstellungen. Lange Ziele umbrechen, Alternativen und Bearbeitung mit mindestens 44 × 44 px. Nach Karte und Bearbeitung Fokus, Person und Scrollposition wiederherstellen. |
| AB7 · Standort und Speicherung | **Hoch, Codebefund.** [Haltestellen-](src/departures/StopEditor.tsx) und [Routensuche](src/departures/RouteEditor.tsx) verwenden bei fehlgeschlagener Ortung ungefragt den ersten Wetterort. Nur nach ausdrücklicher Auswahl verwenden. Der erste Routenstart bleibt als separater Standardort auch nach Routenlöschung in [Backup](src/lib/backup.ts) und bei aktivem [Sync](src/lib/familyDomainBridge.ts). Künftig nur auf Wunsch speichern, vorhandenen Standard sichtbar und separat löschbar machen. Bestehende Routen erhalten, Schlüssel lokal belassen. |

### Nachprüfung Abfahrten

**Freigegeben und umgesetzt: A · Aufbruch zuerst, AB1–AB7.** Tablet · Smartphone · Widgets S/M/L · Leerzustand. Gleiche lokale Fahrpläne und Uhr wie bei der Bestandsaufnahme.

- **Aufbruch und Ziel.** Um 07:40 zeigen Tafel und Widgets für Linie 15 den Aufbruch um 07:45 und die Abfahrt um 07:51. Die Route nutzt die Verbindung 07:51 → 08:12 für das Ziel 08:15. 07:47 bleibt als Ausfall, 08:32 als zu spät sichtbar. Grenzfall knapp unter sechs Minuten Gehzeit und Ziel nach Mitternacht zusätzlich automatisiert geprüft. Eine Zielzeit bezieht sich auf ihr nächstes lokales Vorkommen, die Auswahl nur auf geladene Fahrten.
- **Datenstand.** Beim Teilausfall um 07:42 bleibt der Schulbus ohne Aufbruchsempfehlung mit Stand 07:40 sichtbar. Die zweite Haltestelle aktualisiert sich unabhängig. Nach Wiederverbindung erscheint der Schulbus wieder. Reine Planzeit, verzögerte Antwort, leere Treffer, Netzfehler, Ausfall und zu knappe Gehzeit sind unterscheidbar.
- **Personen und Sprache.** Ben sieht den Westbahnhof und die Bürostrecke. Sein Widget öffnete die Tafel ohne Leas Schulbus, die Routentaste im großen Haushaltswidget fokussierte die Schulroute. Die lokal abgefangenen Ansagetexte nannten 07:45 als Aufbruch, 07:51 als Abfahrt und für Ben die RE 4. Bei unbekanntem oder fremdem Ziel keine Ersatzroute.
- **Ortung und Standardstart.** Nach simulierter fehlgeschlagener Ortung lösten Haltestelle und Route erst nach Auswahl des Wetterorts die Umgebungssuche aus. Ohne Zustimmung kein neuer Standardstart. Nach expliziter Speicherung in den Einstellungen separat gelöscht, beide Routen blieben erhalten. Der Personenfilter begrenzt die Anzeige, nicht den Zugriff auf synchronisierte Daten.
- **Bedienung.** Je 256 Kombinationen für Wapp und Dashboard. Keine gemessenen Überläufe der geprüften Karten, Beispieltexte oder Widgetinhalte, keine geprüfte Taste unter 44 × 44 px. Die erste erreichbare Fahrt lag im ersten Blickfeld. Nach Schließen der Karte erhielt die gewählte Alternative wieder den Fokus. Speichertasten und Kartendetails bei 360 × 740, 390 × 844 und 740 × 360 erreichbar.

**Offen:** Reale Verkehrs- und Kartendienste, Standortberechtigungen und System-Zurück auf Android, gesprochene Audioausgabe sowie Live-Sync. Der lokale Browserlauf verwendete ausschließlich simulierte Anbieterantworten.

## 23 · Spiele

**Ziel.** Ein Spiel am Motiv erkennen, für die richtige Person und Stufe starten und bei einer Unterbrechung weder Zeit noch die Runde verlieren. Rekorde müssen auch im kleinen Widget fair vergleichbar sein.

**Ist-Zustand · `064dffa`.** Tablet · Smartphone · Gast ohne Rekorde · Widgets S/M/T/L · Widgets mobil. Lokales Chrome, externe Anfragen blockiert, reduzierte Bewegung, fiktive Familie. Lea, Ben und Mira führen mit je zwei Spitzenplätzen. Lea hat im Minenfeld auf Schwer 1:58 erreicht, Ben auf Leicht 0:29. Die Auswahl stellt beides ohne Stufenangabe nebeneinander.

| Kriterium | Ausgangslage |
| --- | --- |
| Orientierung | 3/5 · Motive schnell erkennbar, „Alle“ steht beim Spielen als Gast für die falsche Rolle. |
| Fokus | 2/5 · Start mobil: Design und Podium vor der Hauptaktion. |
| Einfachheit | 3/5 · Einheitlicher Start, aber Regeln hinter kleinem Info-Symbol. |
| Eigenständigkeit | 5/5 · Zwölf individuelle Motive und wählbare Spielwelten erhalten. |
| Konsistenz | 2/5 · Bei Gleichstand widersprechen sich Medaillen, Widget und Rangtext. |
| Raumnutzung | 2/5 · Im Querformat nehmen Navigation und zwei Leisten dem Spielfeld Platz. |
| Interaktion | 2/5 · Keine gemeinsame Pause, Rückkehr verliert Position und Fokus. |
| Ästhetik | 4/5 · Starke Illustrationen, aber viele konkurrierende Hinweise und wiederholte Überschriften. |

**Messung.** Je 256 Kombinationen für Auswahl mit Rekorden, Minenfeld-Start und Dashboard (acht Formate 360–1440 px, acht Stile, hell/dunkel, DE/EN). Auswahl und Start jeweils in 256 Fällen mit mindestens einer Taste unter 44 × 44 px. Beim Start 172 Fälle mit horizontalem Überlauf, in 160 war die Unterkante von „Spielen“ nicht direkt sichtbar. Im Dashboard in allen 256 Proben mindestens ein gekürzter Beispieltext über die vier Größen hinweg. Separat alle zwölf Startseiten geprüft: bei 390 × 844 und 740 × 360 jedes Mal Scrollen nötig, bei 1280 × 800 nie. Minenfeld bei 390 × 844: Taste beginnt bei y = 1003 px.

**A · Spielauswahl zuerst (empfohlen).** Tablet · Smartphone · Rekorde · Rekorde mobil. Alle zwölf Motive passen auf das Beispieltablet. Der zweite Tab zeigt Rang und einzelne Wettbewerbe. **B · Rang vor kompakter Liste.** Tablet · Smartphone. Gut zum Lesen der Namen, aber kleinere Motive und mehr Gewicht auf Wettbewerb. Gemeinsame Entwürfe: Start · Start mobil · Pause · Pause mobil · Widgets. Statische Entwürfe, keine Produktänderung.

| Empfehlung | Risiko und Gegenmaßnahme |
| --- | --- |
| SP1 · Auswahl | **Mittel.** Bei erstem Rekord ändert die Rangspalte das Raster. Stabile Auswahl und eigener Tab „Rekorde“, Gast statt „Alle“, Restzeit nur bei Limit. Beim Zurückgehen Tab, Position und Fokus erhalten: im Versuch fiel die Scrollposition von 1081 auf 0 px. |
| SP2 · Start | **Mittel.** Person, Solo/Duell, Stufe und passende Bestwerte vor „Spielen“. Taste auch quer erreichbar halten, Anleitung und Design aufklappbar. Person für die Runde festhalten, Zweispieler-Modus ohne Einzelrekord erhalten. |
| SP3 · Vergleichbare Rekorde | **Hoch.** „Spielen“ bei Minenfeld · Schwer öffnete Leicht. [Die Auswahl](src/games/GamesModule.tsx) übergibt nur die Spiel-ID. Exakte Stufe, Bahnenzahl oder Billardvariante bis zum Start übernehmen, beide Werte aus derselben Kategorie lesen. Bestehende Rekordschlüssel und Backup erhalten. |
| SP4 · Rang und Widgets | **Mittel.** Das [Ranking](src/games/leaderboard.ts) zählt korrekt, M/L verteilen trotzdem Gold, Silber und Bronze. Gleiche Werte erhalten denselben Rang, auch auf Startseite und Einzeltafeln. S zeigt geteilte Führung, M eine Auswahl, T/L weitere Ergebnisse mit eindeutiger Stufe. Bei Platzmangel Anzahl statt abgeschnittener Namen; Widget öffnet Rekorde, leer die Auswahl. Sprachansage für Gleichstände beibehalten. |
| SP5 · Spielzeit | **Hoch.** Vor „Spielen“ stieg der Verbrauch von 420 auf 430 Sekunden. Bei 1794 von 1800 Sekunden ersetzte die Sperre das Spiel bei 1804. Nur aktive sichtbare Runden zählen, auch kurze Teilintervalle. Vor Ablauf warnen, pünktlich sperren, keine unfertigen Rekorde. Gerätelimit und Öffnungszeiten weiter durchsetzen; keine Verlängerung durch Pause oder Sprachstart. |
| SP6 · Vollbild und Pause | **Hoch.** Laufende Runde: Escape pausiert nicht, „Alle Spiele“ verwirft die Runde. Navigation nur im Spiel ausblenden. Pause, Zurück und Hintergrund stoppen Spieluhren, Physik, Eingaben und Ton; Feld abdecken, bewusst fortsetzen. Bei Abbruch bestätigen, auch bei Spielwechsel per Sprache. Kein Versprechen einer Wiederherstellung nach Prozessende. |
| SP7 · Eingaben | **Hoch, Codebefund.** [Billard](src/games/Pool.tsx) und [Minigolf](src/games/Minigolf.tsx) behandeln `pointercancel` wie Loslassen und können einen gültigen Zug ausführen. Abbruch verwirft die Geste. Beschriftete Steuerung mit 44-px-Zielen, Tastatur- und Tippalternativen für Ziehen und Markieren, vergrößerbare enge Raster. Bestehende Ton-, Ruhezeit-, Haptik- und Bewegungseinstellungen respektieren. |

### Nachprüfung Spiele

**Variante A · SP1–SP4.** Tablet · Smartphone · Gast · Rekorde · Widgets S/M/T/L. Die Auswahl bleibt unabhängig von der Rangliste. Gleiche Ergebnisse teilen sich den Platz. Der Start aus einem Rekord übernimmt die genaue Kategorie, etwa „Minenfeld · Schwer“. Im Duell entfällt der Einzelrekord. Beim Zurückkehren bleiben Tab, Scrollposition und Fokus erhalten.

**SP5–SP7.** Nur sichtbare, aktive Spielzeit zählt, einschließlich Sekundenbruchteilen. Vorbereitung und Pause verbrauchen keine Zeit. Warnung, Sperre und Tageswechsel mit simulierter Uhr geprüft. Die Runde bleibt während der Pause erhalten. Über die Sprachsteuerungsbrücke einen Wechsel von Lea zu Ben angefordert: Abbrechen erhielt Leas geöffnetes Minenfeld, Bestätigen öffnete Bens Paddel-Duell. Zielsteuerung, abgebrochene Ziehgesten und Rasterzoom geprüft.

**Nachweis.** Alle zwölf Spiele bei 390 × 844, 740 × 360 und 1280 × 800 ohne Scrollen gestartet, auch quer, pausiert und nach Bestätigung verlassen. In der wiederholten Browser-Matrix für Auswahl, Start und Dashboard keine Beanstandungen bei den geprüften Größen und Überläufen. Vergrößerte Minenfeld-Zellen in 13 Stichproben mindestens 45 px. `npm run check` (935 Tests, 120 Dateien), `npm run build` und `npm run test:ui` bestanden.

**Offen:** Auf Android System-Zurück, Home, native Unterbrechungen, Gestenränder, Ton und Haptik prüfen. Nach Beenden des App-Prozesses ist die laufende Runde nicht wiederherstellbar.

## 24 · Standby

**Ist-Zustand ohne Fotos.** Tablet · Mobil · Quer · Vollbilduhr. Die Uhr funktioniert ohne Bilder. Der Einstellungsbereich zeigt von 1709 px nur 591 px, mobil 255 von 1539 px und quer 51 von 1327 px. Je 15 gerenderte Schaltflächen unterschreiten in mindestens einer Richtung 44 px.

**Statische Entwürfe.** A · Vorschau zuerst macht das Ergebnis vor dem Start sichtbar. B · Sammlung zuerst verkürzt den Weg zum Import. Die fünf Minuten sind ein Beispiel, keine Änderung des Standardwerts.

- **ST1 · A.** Mobil eine Scrollfläche, auf dem Tablet Vorschau und Sammlung nebeneinander. Aktuellen Modus und Startzeitpunkt nennen.
- **ST2 · Bedienung.** Optionen nach Bedarf öffnen, mindestens 44 × 44 px, Sortieren auch ohne Ziehen. Auswahl und Reihenfolge erhalten.
- **ST3 · Foto-Widget, hohes Risiko.** [Codebefund](src/dashboard/widgets/PhotosWidget.tsx): Bei leerer Auswahl erscheinen alle lokalen Fotos im Wechsel. Stattdessen „Fotos auswählen“ anbieten; bei Auswahl die Reihenfolge des Rahmens verwenden.
- **ST4 · Rückkehr.** Manuell Bedienung beim Start kurz zeigen, bei Tastaturfokus sichtbar halten. Automatisch mit einem Tipp zurück, ohne die darunterliegende Aktion auszulösen. Spiel bleibt pausiert.
- **ST5 · Energie, hohes Risiko.** [Getrennte Zeitgeber](src/App.tsx) erlauben einen Rahmenstart trotz Schlafzustand. Abdunkeln priorisieren, Bildwechsel im Schlaf stoppen und beim Aufwachen keinen zweiten automatischen Bildschirm verlangen. Manuell gestartete Anzeige erhalten.

**A · ST1–ST5 lokal umgesetzt.** Tablet · Mobil · Quer. In der Startansicht ohne Fotos in allen drei Formaten keine sichtbare Taste unter 44 × 44 px. Vollbilduhr geöffnet und per Escape verlassen. Noch offen: Fotoauswahl und Widget, Sortieren, Fokus und Spielpause im Zusammenspiel, Android-Dimmung, Ruhezeit und Aufwecken per Geräusch.

## 25 · Android

**Quelltextprüfung, keine Geräteabnahme.** Im [Launcher](src/apps/AppsModule.tsx) stehen bis zu zwei Rollenhinweise vor der Suche. Geräteinfo und Systemeinstellungen konkurrieren mit dem App-Start. Das [1×1-Widget](src/dashboard/widgets/AppWidget.tsx) hat einen Buchstabenersatz, aber das [Dashboard](src/dashboard/Dashboard.tsx) verwirft Startfehler.

**A · Raster behalten:** `Android  [Gerät ⋯]` → `[Apps suchen]` → `[Alle | Kategorien]  [Verwalten]` → Originalsymbole mit Namen. **B · Liste:** `[Symbol] Name … [⋯]` je Zeile. B erleichtert lange Namen, zeigt aber weniger Apps.

- **AN1:** A, Suche mobil über die volle Breite, auf Tablet neben den Tabs. Ansichtsreihenfolge erhalten.
- **AN2:** Geräteinfo, System und optionale Standardrollen bündeln. Keine automatische Änderung einer Android-Rolle.
- **AN3:** Verwalten als explizite Alternative zum langen Drücken. System-Apps schützen, Deinstallation nur im Android-Dialog, Abbruch nicht als Erfolg melden.
- **AN4:** Ladefehler mit Wiederholen von Aktionsfehlern trennen. Startfehler auch beim Widget als Toast anzeigen. Verknüpfung nicht automatisch löschen oder nach Anzeigename ersetzen.
- **AN5:** Zurück schließt erst Dialog, Verwaltung und Suche, dann Rückkehr zum Dashboard. Nach App-Wechsel Filter und Position erhalten. Auf Hardware mit Systemgesten, Tastatur, Rollenwechsel, Paketänderung und Widget prüfen. PWA ohne Android-Aktionen belassen.

**Nachprüfung · A und AN1–AN5 lokal umgesetzt.** Tablet · Mobil · Quer. Acht simulierte Apps mit Buchstaben statt nativer Symbole, kein horizontaler Überlauf im Raster. Nach „Kamera“ gesucht, Verwaltung geöffnet, bei System-App keine Deinstallation angeboten. Drei simulierte Zurück-Ereignisse schlossen Menü, Verwaltung und Suche; alle acht Apps wieder sichtbar. Keine native Geräteabnahme. `npm run check` (935 Tests), Build und UI-Smoke bestanden.
## 26 · Wapps Store

**Ist:** Tablet · Mobil · Timer. Lokal bei 1280 × 800 und 390 × 844 keine sichtbaren Katalogbuttons unter 44 × 44 px. Escape aus dem Detail erhielt die Suche „Timer“. A · Themenreihen bewahrt die Orientierung, B · Raster vermeidet horizontales Blättern. Statische Entwürfe.

- **WS1:** A behalten, „Nicht installiert“ unabhängig von Kategorie kombinierbar machen. Bei knapper Höhe Filter zusammenfassen.
- **WS2:** Suche und Kategorie beim Statuswechsel erhalten, Filter gemeinsam zurücksetzen. Rückkehrposition und Fokus erhalten.
- **WS3:** Demo mit Beispieldaten von Installation und Öffnen trennen. Widget-Vorschau als Beispiel kennzeichnen.
- **WS4:** Fehler beim Speichern von Berechtigungen nicht als Installationsfehler melden. Auswahl für erneuten Versuch erhalten, keine zusätzlichen Rechte gewähren.
- **WS5:** Entfernen je Typ erklären. Eingebaute Wapps werden deaktiviert, bei Paketen entfernt `uninstallBundledWapp` auch den Widget-Zustand. Keine pauschale Wiederherstellungszusage. Pflicht-Wapps schützen.

**Nachprüfung · A und WS1–WS5 umgesetzt.** Tablet · Mobil · Installation. Im lokalen Testprofil „Medikamente“ aus „Nicht installiert“ gewählt. Während der Installation war die Taste gesperrt, anschließend erschien „Wapp öffnen“. Die Animation zeigt Aktivität, keinen gemessenen Download. Bei reduzierter Bewegung entfällt die Mindestdauer von 850 ms. „Timer“ blieb beim Tabwechsel erhalten. Paketfehler und erneute Rechtevergabe nicht im Browser simuliert.

## 27 · Einstellungen

**Ist-Zustand.** Lokales Chrome, Wally hell, DE, drei fiktive Personen, externe Anfragen blockiert. Sieben Bereiche in drei Formaten geprüft, nicht sämtliche Wapp-Plugins. Tablet · Smartphone · Querformat. Orientierung 2/5, Raumnutzung 2/5, Bedienung 2/5, visuelle Konsistenz 4/5. Die Gruppierung am Tablet hilft, mobil verschwinden die Überschriften. Bei 390 × 844 passen zwei der 17 Ziele vollständig in die 348 px breite Leiste (Inhalt 2470 px).

**Befunde.** Der Familieninhalt ist mobil 537 statt 348 px breit, am Tablet 918 statt 842 px. Nach Scrollen ans Ende von Design starten Töne und Sicherung mobil jeweils 371 px unterhalb des Anfangs, quer 344 px. Damit verschwinden Hauptschalter und wichtige Hinweise. In Töne bzw. Gerät unterschreiten fünf bzw. vier sichtbare Button-Rechtecke 44 px in mindestens einer Richtung.

**Statische Entwürfe.** A · Übersicht mobil und Tablet mit Seitenleiste: Bereiche über Gruppen und Suche finden. B · Direkteinstieg mit Auswahl im Titel: ein Schritt weniger zur Familie, andere Ziele bleiben versteckt. Kompakter Personeneditor für beide Varianten, keine Entfernung vorhandener Funktionen.

| Empfehlung | Funktionsrisiko und Gegenmaßnahme |
| --- | --- |
| ES1 · A | **Mittel.** Übersicht nur beim allgemeinen Einstieg auf kleinen Geräten. Wapp-Zahnrad, Kalender-Unterseiten und Ersteinrichtung direkt öffnen. Nur verfügbare Bereiche und ihre Beschreibungen durchsuchen, keine Nutzerdaten. Externe Module nach tatsächlicher `miniapp:`-ID statt `ext:` sortieren. |
| ES2 · Orientierung | **Hoch.** Neue Bereiche oben beginnen, beim Rückweg Fokus, Suchbegriff und Position der Übersicht wiederherstellen. „Fertig“ schließt; Zurück nimmt zuerst die aktuelle Ebene zurück. Keine zusätzlichen Dialogstapel. |
| ES3 · Familie | **Hoch.** Personenauswahl mit Avatar-Tabs, Farbe und Avatar umbrechen. Kalenderanzahl, Demo-Markierung, Reihenfolge und Löschbestätigung erhalten. Änderungen über stabile Personen-ID zuordnen. |
| ES4 · Bedienung | **Mittel.** Mindestens 44 × 44 px, lange Beschriftungen umbrechen. Hauptschalter vor Detailoptionen, verborgene Werte erhalten. Ruhezeiten nicht an den allgemeinen Sound-Schalter koppeln. |
| ES5 · Speichern | **Hoch.** [Sprachsteuerung](src/settings/VoiceTab.tsx) hält Schlüssel zunächst lokal im Formular, Anbieterwechsel ersetzt den Entwurf. Ungespeicherte Änderungen kenntlich machen und vor Verwerfen schützen. Keine automatische Übermittlung; veraltete Prüfergebnisse nach Änderungen entfernen. |
| ES6 · Daten | **Hoch.** Sicherung zuerst, Demo und Zurücksetzen separat aufklappbar. [Import](src/lib/backup.ts) kann auch nach Dateiprüfung fehlschlagen; Fehler im [Formular](src/settings/BackupTab.tsx) auffangen, ebenso beim Entfernen der Demo. Rückmeldung als Overlay, Bestätigungen und Sicherungsformat erhalten. |

### Nachprüfung Einstellungen

**ES1–ES2 · Übersicht und Rückkehr.** Mobil · Tablet. Der allgemeine Einstieg zeigt bis 760 px eine durchsuchbare Übersicht, bei leerer Familie die Einrichtung. Der direkte Einstieg aus Einkauf öffnete ohne Umweg Einkauf. Nach der Rückkehr aus „Sprachsteuerung“ blieben Suchbegriff und Tastaturfokus erhalten. Nach Wechsel von Design zu Töne und Sicherung jeweils 0 statt 371 px Startversatz auf dem Smartphone.

**ES3–ES4 · Familie und Bedienung.** Smartphone · Querformat. Ben umbenannt, zurück zu Lea gewechselt und deren unveränderten Namen geprüft. In 64 Kombinationen (acht Stile, hell DE/dunkel EN, 360, 740, 820 und 1280 px) kein horizontaler Überlauf im Familieneditor und keine sichtbaren Tasten unter 44 × 44 px. Die sieben zuvor betrachteten Bereiche bei 390 × 844, 740 × 360 und 1280 × 800 erneut geprüft. Der UI-Smoke misst jetzt auch den inneren Familienbereich und prüft den Einstieg in die Sicherung.

**ES5–ES6 · Eingaben und Daten.** Verwerfen nach Anbieterwechsel und „Fertig“ abgebrochen, der Testentwurf blieb erhalten. Über Escape bewusst verworfen. Keine Übermittlung an einen Anbieter. Sicherung: ungültige Datei abgewiesen, Zurücksetzen abgebrochen, anschließend mit synthetischen Daten und simuliertem Dateidialog exportiert. Beim Einspielen einer geänderten Kopie einen Speicherfehler ausgelöst. Die Fehlermeldung erschien, der bisherige Name blieb gespeichert.

**Offen:** Android-System-Zurück und Bildschirmtastatur am Gerät, externe Wapps mit eigenen Einstellungen sowie die abschließende bereichsübergreifende Prüfung. Keine persönlichen Sicherungen oder echten Zugangsdaten verwendet.

### ES7 · Gewicht der Einstellungsnavigation · Variante B freigegeben und umgesetzt

Lokale Vergleiche mit gleicher fiktiver Familie in Edge, Wally hell, DE, externe Anfragen blockiert. [Tablet 1280 × 800](docs/design/settings-nav/1280.png) · [Telefon 390 × 844](docs/design/settings-nav/390.png). A und B sind temporäre CSS-Entwürfe. Der Einstieg in Familie und die Rückkehr zur mobilen Liste blieben gleich.

- **ES7a · Fokus 3/5 · mittel.** Neben der erhabenen Auswahl konkurrieren alle Wally-Symbole mit Akzentfläche, Kontur und farbigem Strich. A behält neutrale Symbolkacheln und reduziert inaktive Schrift auf 500. Empfehlung B zeigt freie neutrale Linien und Schriftgewicht 400, aktive Zeilen mit 700, erhöhter Fläche und Akzentsymbol. Gruppentitel in normaler Schreibweise. Erkennbar bleiben soll die Auswahl auch ohne Farbe.
- **ES7b · Raumnutzung 3/5 · mittel.** Im Nutzerbild steht der letzte Buchstabe von „Sprachsteuerung“ allein. In Edge bei 1280 px brach nur „Töne & Erinnerungen“ um, mit B blieb es einzeilig. Bei Freigabe mit Scrollleiste, größerer Schrift und auf dem Wand-Tablet prüfen. Keine isolierten Buchstaben, keine abgeschnittenen Titel, mindestens 44 px Touch-Höhe. Kontrast und Lesbarkeit bei Dunkelmodus sowie Übertragbarkeit auf weitere Stile offen.

#### Nachprüfung ES7

- **ES7a · Fokus 5/5.** Nur die aktive Zeile ist erhaben und trägt ein Akzentsymbol. Freie Linien-Icons auch in Classic, Schriftgewicht 400 bzw. 700, Gruppennamen in normaler Schreibweise. Bei frei wählbarem Akzent verwendet die Symbolfläche die zugehörige Kontrastfarbe für das Icon. Lokale Aufnahmen in Edge mit fiktiver Familie und gesperrten externen Anfragen – [Tablet Wally](docs/design/settings-nav/1280-wally-light.png), [Telefon Wally](docs/design/settings-nav/390-wally-light.png), [Classic dunkel](docs/design/settings-nav/390-classic-dark.png).
- **ES7b · Raumnutzung 5/5 im Browser.** In 480 Kombinationen aus acht Stilen, beiden Modi, DE/EN, 360, 390, 430, 820 und 1280 px Breite sowie 16, 20 und 24 px Grundschrift mit reserviertem Scrollleistenplatz keine isolierten Buchstaben, keine überlaufenden Menüzeilen und keine Zeilen unter 44 px. [Sprachsteuerung bei 150 %](docs/design/settings-nav/large-robot.png) trennt bei Bedarf zwischen „Sprach“ und „steuerung“. Suche nach dem ganzen Wort, Auswahl und Rückkehr geprüft. Der UI-Smoke prüft zusätzlich die Labelgrenzen und die Suche. Physische Geräte und externe Wapp-Namen bleiben offen.

## Zusatzreview Sprachbutton und Sprachbox

**22. Dezember 2026 · Variante A und S1–S5 freigegeben, umgesetzt und [lokal nachgeprüft](#nachprüfung-sprachbutton-und-sprachbox).** Globales Bedienelement, keine zusätzliche Wapp. [Sprachbutton](src/voice/VoiceButton.tsx) · [Layout](src/voice/voice.css) · [Android-Rückweg](src/App.tsx). Lokaler Browser mit simuliertem Android-Wortdienst und Gespräch, ohne Mikrofonzugriff, echte Schlüssel oder externe Verbindungen.

**Ist-Zustand.** Der runde Button bleibt mit 54 px mobil bzw. 60 px am Tablet gut erreichbar. Die helle Karte lässt den Kontext sichtbar. Allerdings sieht das Mikrofon bei manueller Aktivierung, lokalem Warten auf „OK Wally“ und laufendem Gespräch fast gleich aus. Gerade am gemeinsam genutzten Wandgerät lässt sich so kaum erkennen, ob ein Gespräch läuft oder nur das Aktivierungswort erkannt werden kann.

**Ausdrücklicher Wunsch:** Das frühere Fünf-Balken-Symbol aus dem Stand vor `1ef9606` wiederverwenden, einschließlich der sanft zeitversetzten Bewegung. Ist · Waveform-Entwurf. Die Bewegung signalisiert Bereitschaft, keinen gemessenen Audiopegel.

**Empfehlung A – schwebende Gesprächskarte.** Telefon · Tablet. Status und Schließen bleiben oben, nur der Inhalt scrollt, Eingabe und Senden bleiben unten. Das Stoppsymbol sitzt genau dort, wo man gestartet hat. **B – unteres Blatt** bietet größere Schrift, verdeckt aber die mobile Navigation und verschiebt den Gesprächsabbruch. Die Bilder sind Entwürfe, keine Funktionsnachweise.

| Punkt | Befund und Gegenmaßnahme |
| --- | --- |
| S1 · Status | Heute bleibt selbst bei „Wally spricht“ das Mikrofon sichtbar. Manuell: Mikrofon. Android mit erfolgreich gestartetem Aktivierungswort: alte Waveform. Ruhezeit: pausiert kennzeichnen. Verbindungsaufbau und Gespräch: Stopp. Keine laufende Welle bei Fehler, Worttest oder pausiertem Dienst. Bewegung bei reduzierter Bewegung abschalten. |
| S2 · hoch · Gespräch beenden | Simuliertes Android-Zurück aus dem Kalender öffnete das Dashboard, die Karte blieb offen und das Sitzungssignal war nicht abgebrochen. Zuerst die Sprachsitzung beenden, erst beim nächsten Zurück navigieren. Escape, Schließen und Stopptaste über denselben Abbruch führen; Fokus zurückgeben. |
| S3 · Bedienung | Schließen misst 34 × 34 px. Nach Scrollen lag die Oberkante bei 740 × 360 bei −112 px, bei 360 × 420 bei −188 px. Tablet bietet mehr Platz. Fixer Kopf mit mindestens 44 × 44 px Schließen, scrollbarer Inhalt, lange Wörter umbrechen (Stresstest: 1240 px innere Überbreite). |
| S4 · Text und Fehler | Ohne Mikrofon bleibt Text möglich, aber das Beispiel wird abgeschnitten. Nach Verbindungsabbruch erschienen zwei Fehler und zwei Einstellungswege. Kurze Eingabehilfe, „Senden“, Textmodus klar benennen. Nur den aktuellen Fehler mit passender Aktion zeigen. „Nochmal sprechen“ darf nicht als erfolgreicher Neustart des Wortdienstes erscheinen. |
| S5 · hoch · Entwurf | Nach 30 Sekunden ohne Aktivität leert `close()` auch ungesendeten Text. Mikrofon und Verbindung trotzdem pünktlich schließen, ungesendeten Entwurf nur flüchtig für den Wiedereinstieg halten. Bei bewusstem Schließen oder Hintergrundwechsel verwerfen. Nie automatisch senden oder einen Entwurf löschen, bevor der Sender bereit ist. |

### Nachprüfung Sprachbutton und Sprachbox

**S1 · Bereitschaft und Gespräch.** Fünf Balken nach erfolgreichem Android-Startaufruf, bei reduzierter Bewegung statisch. Ruhezeit mit Pausenzeichen, verspätetes Aktivierungsereignis ignoriert. Bei Startfehler keine Welle und kein versehentlicher Gesprächsstart beim Loslassen nach langem Druck. Die Anzeige ist eine Dienstbestätigung, kein Audiopegel.

**S2–S3 · Gesprächskarte A.** Antwort · Tablet · Querformat · geringe Höhe. Simuliertes Android-Zurück beendete die Sitzung, erhielt den Kalender und gab den Fokus an den Sprachbutton zurück. Schließen nach Scrollen 44 × 44 px und im sichtbaren Bereich. Langes Testwort ohne horizontale Überbreite. 48 Kombinationen aus acht Stilen, hell DE/dunkel EN und drei Größen (360 × 740, 740 × 360, 1280 × 800) mit simulierter Antwort ohne Überlauf oder zu kleine Sprachziele.

**S4–S5 · Eingabe.** Textmodus und Verbindungsfehler getrennt. Bis zur Sendebereitschaft bleibt „Senden“ gesperrt. Nach 30 Sekunden Inaktivität wurde die Verbindung abgebrochen; beim manuellen Neustart war der Entwurf ohne automatischen Versand vorhanden. Ablauf nach zwei Minuten, bewusstes Schließen, Seitenwechsel in den Hintergrund und Aktivierung per Wort verwarfen ihn. Adaptertests prüfen geschlossene Sendekanäle für beide Anbieter.

**Offen:** Echte Android-Aufnahmefreigabe, Worterkennung, Audiowechsel, System-Zurück, Bildschirmtastatur und Live-Anbieter. Die lokale Simulation ersetzt diese Abnahme nicht.

## Zusatzreview Ladebildschirm

**22.12.2026 · Ausgangsbefund und Entwürfe.** Am Wand-Tablet und am Smartphone soll die Familie erkennen, ob HomeWally noch startet oder Hilfe braucht. Das gewählte Ziel soll ohne zusätzlichen Schritt erreichbar sein. Kein eigener Widget-Einstieg. [Startansicht](index.html), [Zeitsteuerung](src/lib/boot.ts), [App-Start](src/main.tsx) und [Android-Startthema](android/app/src/main/res/values/styles.xml).

Lokaler Chrome, Produktionsbuild, externe Anfragen gesperrt, leeres Profil und fiktiver Haushalt. Ist Tablet · Ist Smartphone zeigen die Startfläche isoliert bei blockiertem Skript, Animation bei 1,2 s angehalten. Die Entwürfe sind temporäre Browseränderungen, keine Messung der neuen Übergänge.

**L1 · Gestaltung.** Haus, Farbverlauf und Tablet erklären die Marke besser als zwei englische Werbezeilen. Empfehlung A Tablet · A Smartphone: eine lokalisierte Statuszeile mit farbigem Lauflicht am Logo, auf schmalen Flächen ohne Tablet. B Tablet · B Smartphone: einheitliche zentrierte Marke, ruhiger, aber weniger Bezug zum Wandgerät. Beide führen direkt ins bisherige Ziel.

**L2 · Wartezeit.** Mit eingerichtetem Haushalt verschwand der Start nach 2,85 s, mit reduzierter Bewegung nach 2,40 s. Klick bei 0,54 s übersprang ihn erfolgreich. Vorschlag: regulär etwa 1 s Mindestanzeige statt 2,4 s, dann maximal 200 ms ausblenden; bei reduzierter Bewegung direkt nach Bereitschaft. Keine Verzögerung zusätzlich zur tatsächlichen Ladezeit. Überspringen erst bei bedienbarer App, ohne Folgeklick.

**L3 · hoch · Startstillstand.** Bei um 3,6 s verzögertem Skript stand der Balken nach 3 s bei 84 %, die App erschien nach 4,11 s. Bei blockierten Skripten gleicher Balken, leerer App-Container und wirkungsloser Klick nach über 4 s. CSS zeigt bei reduzierter Bewegung sogar sofort einen vollen Balken. Keine Messwerte vortäuschen: bewegtes Segment oder statischer Status. Bei langer Wartezeit nach etwa 8 s beruhigenden Hinweis und manuelles Neuladen anbieten, bei erkanntem Ladefehler sofort. Unabhängig vom Hauptbundle, keine automatische Schleife, kein Löschen lokaler Daten. Späte Bereitschaft muss den Hinweis entfernen.

**L4 · hoch · Fokus und Dialoge.** Mit Testhaushalt erreichte Tab bereits hinter der sichtbaren Startfläche einen App-Button. Im frischen Profil traf ein Klick bei 0,59 s dagegen den bereits darüberliegenden Einrichtungsdialog. Das ist kein Durchklick durch einen sichtbaren Dialog. Ziel: nur eine bedienbare Ebene. Einrichtungsdialog ohne konkurrierende Startfläche zeigen, verdeckte Aktionen sperren, Status für Screenreader zugänglich machen. Tastatur, Tipp, Doppeltipp und Zurück dürfen keine unbeabsichtigte Aktion auslösen.

**L5 · Plattformwechsel.** Android hat vor der Webansicht einen eigenen Systemstart. Laut Code wechselt der Systemleistenstatus bereits zu Beginn der Abschlussphase. Auf echtem Gerät Kaltstart, Wiederaufnahme, Zurück, Drehung, Hell/Dunkel und Launcher-Wiederherstellung prüfen: kein heller Zwischenblitz, kein doppeltes Intro, korrektes Ziel. Browserprüfung belegt weder diesen Übergang noch den installierten PWA-Start.

### Nachprüfung Ladebildschirm

**Entscheidung: A, L1–L5.** Lokaler Chrome mit Produktionsbuild, fiktiven Daten und gesperrten externen Anfragen.

- **L1–L2:** Tablet und Telefon mit lokalisiertem Status und farbigem Lauflicht. Startfläche nach rund 1,20 s statt 2,85 s entfernt (1 s ab Navigation plus 200 ms Übergang). Reduzierte Bewegung: statische Anzeige, keine Mindestzeit, im Test 86 ms bis zum Entfernen. Das sind lokale Einzelmessungen, keine garantierten Ladezeiten.
- **L3:** Blockiertes Hauptskript meldete den Fehler ohne App-Bundle. „Erneut versuchen“ in sechs Formaten von 320 × 568 bis 1280 × 800 erreichbar; nach Freigabe des Skripts erfolgreich neu geladen. Bei 8,8 s Verzögerung erschien die englische Wartehilfe nach 8 s, die App übernahm ohne manuellen Neustart nach 9,07 s.
- **L4:** Tab erreichte nur „Startbildschirm überspringen“, Enter schloss die Anzeige. Doppelklick über der Navigation löste nach der Korrektur nur den Startklick aus. Ersteinrichtung erst nach dem Übergang, Demo und separater Store ohne verbleibende Eingabesperre.
- **L5:** Startfarbe von PWA und HTML an das native Indigo angeglichen, Systemleistenwechsel erst nach dem Ausblenden. **Offen:** installierte PWA und echter Android-Start einschließlich System-Zurück, Drehung und Launcher-Wiederherstellung.
