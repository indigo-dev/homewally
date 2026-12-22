---
name: create-design
description: Erstellt HomeWally-Stile oder ändert das globale Designsystem, Tokens und Modusvarianten. Für lokale Wapp-Layouts genügt der bestehende Stil.
---

# HomeWally-Design

Prüfe für jeden Stil den [Tablet-Kopf](../../../DESIGN_SYSTEM.md#tablet-design-patterns). Eine gewählte Person füllt ihr ganzes Segment mit der harmonisierten Personenfarbe, ohne Avatar-Ring. „Alle“ und die Hauptaktion nutzen den Stilakzent. Der aktive Funktions-Tab bleibt neutral und hebt sich in beiden Modi durch seine erhabene Fläche ab.

Lies zuerst [DESIGN_SYSTEM.md](../../../DESIGN_SYSTEM.md). Die Regeln für Aufbau, Interaktion und Farbrollen gelten für jeden Stil. Prüfe am selben Beispiel mit mehreren Personen, Kategorien, einem zweifarbigen Objekt und einer Warnung, wie der Stil die Hierarchie erhält. Harmonisiere Personen- und Kategoriefarben nur bei der Darstellung. Bewahre die Originalfarben der Objekte. Für Navigation, Hauptaktionen und Widget-Köpfe gilt der zentrale Stilakzent ohne Wapp-spezifische Palette.

Lies die Design-, Layout- und Performance-Regeln in AGENTS.md. Ermittle vor dem Entwurf alle Registrierungsstellen mit einer Suche nach dem Stil aurora und den Attributen data-style und data-mode. Vergleiche src/themes.css mit src/wally.css. Ändere einen bestehenden Stil nur im eigenen Geltungsbereich.

1. Definiere die gestalterische Idee anhand einer realen Dashboard-Ansicht und eines Dialogs. Lege für light und dark Flächen, Akzent und Gegenfarbe, Kontrast, Typografie, Radien, Linien, Schatten und Fokus fest. Glas braucht deckende Dialoge. Schriften lokal bündeln und Nutzungsrechte dokumentieren.
2. Bei einem neuen Stil zusätzlich Typen, Config-Parser, Einstellungsauswahl, beide Sprachdateien, Initialdarstellung und gegebenenfalls Systemleisten, Demo, Backup und interne Wapp-Tokens anpassen. Altwerte müssen weiterhin laden. Nutze die bestehende Schichtenfolge app → modules → themes.
3. Prüfe Uhrzeit, große Zahlen, SVG/Glyph-Umschaltung, Avatar, getönte Chips, Eingabefelder, Modals, Galerie und Editor mit langen deutschen und englischen Texten. Vergleiche 360 px, 1280 × 800 und niedrige Fenster in beiden Modi. Teste Tab-Fokus, reduzierte Bewegung und Scrollen.
4. Prüfe bei geänderten Tokens die übrigen Stile auf Vererbung. Erweitere Tests für unterstützte IDs und Fallbacks sowie scripts/design-contracts.test.mjs bei neuen Invarianten. Halte die Stilmatrix in AGENTS.md aktuell. Dokumentiere ungeprüfte Geräte separat.
5. Prüfe nach [§9](../../../DESIGN_SYSTEM.md#9-entwurf-und-abnahme) auch die Innenflächen: lange Titel, kleine Widgets und einen bis zum Ende gescrollten Dialog. Bediene Schließen und Hauptaktion bei geringer Höhe. Vergleiche Bereitschaft, Aktivität, Pause und Fehler ohne Bewegung und ohne Farbinformation. Zeige zwei gleichzeitige Hinweise und prüfe, ob beide Aktionen erreichbar bleiben.
