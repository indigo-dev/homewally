# Frontend und interne Wapps

Stand 14.12.2026 · [Roadmap](roadmap.md) · [Plattformmatrix](multiplatform.md)

## Ausgelieferte Anwendung

Ein React-/TypeScript-Kern in Vite. Übersicht und Kalender bilden die Basis. HomeWally entwickelt, prüft und liefert jede Wapp mit einem App-Update. Im integrierten Wapps Store bedeutet Installieren das Aktivieren lokaler Inhalte. Deinstallation behält eigene Daten. Kein öffentliches Portal, QR-Link, Fremdimport oder Nachladen von Code. Bestehende lokale Daten beim Umstieg bewahren.

Neue Wapps bevorzugt in src/<id> mit Registry, Einstellungen, Dashboard, Sprachsteuerung, Sicherung und Demo. Interne Pakete nur aus wapps/ mit Freigabe in wapps/catalog.json. Bei unbekannter ID, Netzwerkberechtigung oder ungültiger Vorschau muss der Build scheitern. Sandbox, minimale Berechtigungen und Prüfung eingehender Nachrichten bleiben auch für eigenen Code erhalten. Eine Sicherung darf keine ausführbaren Pakete oder zusätzlichen Rechte mitbringen.

## Design und Interaktion

- Einfach starten. Basis immer aktiv, Erweiterungen optional. Erste aktive Funktion in FeatureOrderList ist Startansicht. Haushaltsbezug vorab festlegen. Personen mit Avatar-Pills und bereinigten Referenzen.
- Sechs Stile mal zwei Modi, deckende Sheets, Schrift- und Farbtokens, große Touch-Ziele, reduzierte Bewegung. DE/EN inklusive TTS, Zeitangaben, Plural und Leerzuständen.
- 360 px, Querformat 1280 × 800, niedrige Fenster, Maus, Tastatur und Touch prüfen. Widgets in allen angebotenen Größen, Editor und Galerie testen. Keine neue Uhrzeit-Subscription an der Modulwurzel.
- Lokale Stores und JSON-Backup bleiben kompatibel. Lokale Fotos, Zugangsdaten, Lizenzstatus und Gerätesitzungen nie über neue Backup-Felder übertragen. Neue Ausgabengruppen verwenden stabile IDs. Alte Buchungen und Personen bleiben lokal erhalten. Ausgleichen schlägt die nächste Zahlung vor und erfordert Speichern. Risiken bei Proxy-Schlüssel und Kalenderlinks siehe [Anbieterprüfung](commercialization.md).

## Geplante Kaufoberfläche

Berechtigungen über einen gemeinsamen Dienst anfragen. Dieselbe Regel für Navigation, Widgets, Deep Links und Sprache. Kauf nur nach expliziter Interaktion eines Erwachsenen. Preise und Perioden aus dem Store, klare Bedingungen, Wiederherstellen und Abo-Verwaltung. Bei Ablauf Datenansicht und Export erhalten. Fehler, ausstehende Zahlung und Offline-Status unterscheidbar machen. Keine Kaufaufforderung beim Start des Familien-Dashboards.

## Pflege

Die projektspezifischen Skills unter .agents/skills/ konkretisieren Umsetzung und Abnahme. Für neue sichtbare Funktionen Tests, README, Sprachübersicht und diese Spezifikation gemeinsam aktualisieren.

## Wetter zum Marktstart

[Tarif und Budget](commercialization.md) bestimmen den verfügbaren Zeitraum. Stundenwerte aus einer Antwort darstellen. Bei drei verfügbaren Kalendertagen keine leeren Folgetage oder erfundenen Messwerte zeigen. Luftqualität, Regenverlauf und Vortag nur mit passenden Daten anzeigen. Bei WeatherAPI den Hinweis in Wetteransicht und Dashboard lesbar platzieren, im Gratis-Tarif mit Quellenangabe. Ein Link in den Einstellungen allein reicht dafür nicht aus. Vertragliche Cache-Fristen auch offline anwenden.

Bei konfiguriertem Wetterdienst teilen sich Widgets, Kalender, Sprachkarten und Wetter-Wapp den stündlichen Abruf eines Orts. DWD-Warnungen werden weiterhin alle 20 Minuten angefragt. Nur Orte bleiben dauerhaft gespeichert. Die zuletzt geladenen Werte verfallen nach einer Stunde auch offline. Bei Ausfall keine Ersatzabfrage an Open-Meteo. Das alte Luftqualitäts-Widget bleibt in vorhandenen Layouts gespeichert und ausgeblendet. Neue Layouts nutzen UV. Für Stundenregen wird die Wahrscheinlichkeit aus der Prognose verwendet. Keine geschätzten Sonnenstunden anzeigen.

Android verwendet für den konfigurierten Endpunkt WeatherAccessPlugin mit Firebase App Check und Play Integrity. Der Token bleibt in der nativen Schicht. Bei fehlendem Nachweis keine Weiterleitung an einen alternativen Anbieter. Der Endpunkt ist erst für Android freigeschaltet.
