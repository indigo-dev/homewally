---
name: add-paid-feature
description: Plant und implementiert bezahlte HomeWally-Funktionen, Store-Käufe, Abos, Wiederherstellung und Familienberechtigungen. Für normale kostenlose Wapps nicht erforderlich.
---

# Bezahlfunktionen

Lies specs/commercialization.md, specs/backend.md und specs/frontend.md. Prüfe den tatsächlichen Implementierungsstand. Preise, Konten, SKU-IDs und Abo-Laufzeiten in Konzeptbeispielen sind keine Produktfreigabe. Prüfe aktuelle Store-Regeln im Zielmarkt. Weder Live-Käufe tätigen noch Produkte veröffentlichen, wenn nur Code beauftragt ist.

- Definiere Funktion, bisherigen Gratisumfang, Bestandskunden, Einmalkauf oder laufende Leistung und Reichweite der Lizenz. Trenne kanonische Berechtigung und Store-Produkt. Verwende Store-Preise und lokale Laufzeittexte. Keine fest verdrahteten Eurobeträge.
- Entwirf zunächst Tests für kostenfreie Nutzung, fehlenden Store, Abbruch, ausstehende Zahlung, Wiederholung, Erstattung, Kündigung bis Periodenende, Ablauf, Gerätewechsel und Offline-Frist. Ein zweites Ereignis mit gleicher Transaktion darf nichts doppelt gewähren.
- Verbinde die jeweilige native Kaufoberfläche mit dem gemeinsamen Dienst. Kaufe nur nach bewusster Aktion. Prüfe Berechtigungen bei UI, Sprachsteuerung, Widgets und Serveroperationen. Kein lokaler Premium-Schalter, keine Belege in Logs, Backups oder Familienabgleich. Plattformübergreifende Rechte nur nach serverseitiger Prüfung und verifizierter Haushaltsbindung.
- Prüfe Store-Restore, verzögerte und vertauschte Ereignisse im Sandboxbetrieb. Behalte bei Ablauf lesbaren Zugriff auf eigene Daten und Export. Aktualisiere Spezifikationen, Tests, Datenschutz und Store-Texte entsprechend dem ausgelieferten Zustand.
