---
name: create-design
description: Erstellt HomeWally-Stile oder ändert das globale Designsystem, Tokens und Modusvarianten. Für lokale Wapp-Layouts genügt der bestehende Stil.
---

# HomeWally-Design

Lies specs/frontend.md und die Design-, Layout- und Performance-Regeln in AGENTS.md. Ermittle vor dem Entwurf alle Registrierungsstellen mit einer Suche nach dem Stil aurora und den Attributen data-style und data-mode. Vergleiche src/themes.css mit src/wally.css. Ändere einen bestehenden Stil nur im eigenen Geltungsbereich.

1. Definiere die gestalterische Idee anhand einer realen Dashboard-Ansicht und eines Dialogs. Lege für light und dark Flächen, Akzent und Gegenfarbe, Kontrast, Typografie, Radien, Linien, Schatten und Fokus fest. Glas braucht deckende Dialoge. Schriften lokal bündeln und Nutzungsrechte dokumentieren.
2. Bei einem neuen Stil zusätzlich Typen, Config-Parser, Einstellungsauswahl, beide Sprachdateien, Initialdarstellung und gegebenenfalls Systemleisten, Demo, Backup und interne Wapp-Tokens anpassen. Altwerte müssen weiterhin laden. Nutze die bestehende Schichtenfolge app → modules → themes.
3. Prüfe Uhrzeit, große Zahlen, SVG/Glyph-Umschaltung, Avatar, getönte Chips, Eingabefelder, Modals, Galerie und Editor mit langen deutschen und englischen Texten. Vergleiche 360 px, 1280 × 800 und niedrige Fenster in beiden Modi. Teste Tab-Fokus, reduzierte Bewegung und Scrollen.
4. Prüfe bei geänderten Tokens die übrigen Stile auf Vererbung. Erweitere Tests für unterstützte IDs und Fallbacks sowie scripts/design-contracts.test.mjs bei neuen Invarianten. Halte die Stilmatrix in specs/frontend.md und AGENTS.md aktuell. Dokumentiere ungeprüfte Geräte separat.
