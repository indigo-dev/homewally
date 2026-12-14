---
name: google-backend
description: Entwickelt HomeWally-Dienste auf Google Cloud und Firebase, einschließlich Hosting, Familienabgleich, Datenmodell, Zugriffsregeln und Tests.
---

# Google-Dienste

Lies specs/backend.md. Unterscheide Projekt, App-Registrierung, Hosting-Site und Deployment-Target. Prüfe den aktuellen Zustand vor Änderungen. Das bestehende AI-Studio-Projekt enthält fremde Ressourcen. Nutze explizite Projekt-IDs und benannte Ziele. Kein pauschales firebase deploy, kein Überschreiben des Standard-Hostings und keine Änderung fremder Regeln.

Für statische Datenschutzhinweise nur das freigegebene Verzeichnis mit scripts/prepare-privacy.mjs erzeugen und prüfen. Für Funktionsdienste zuerst Datenfluss, Zweck, Speicherort, Löschfrist, Kostenobergrenze und Offlineverhalten klären. Vor Live-Deployments, neuen kostenpflichtigen Ressourcen und IAM-Änderungen den konkreten Auftrag prüfen.

Begrenze Rechte auf Dienst und Haushalt. Prüfe Mitgliedschaft serverseitig, auch beim Admin SDK. Schreibe Emulator-Tests für fremde Familien, manipulierte IDs, entzogene Geräte, doppelte Zustellung und konkurrierende Offline-Änderungen. Trenne Lizenz- von Inhaltsdaten. Vermeide geheime Werte in Frontend, URLs und Protokollen. Nutze Secret Manager und kurzlebige CI-Identitäten.

Dokumentiere getestete Umgebung, verbleibende Schritte, Rollback und Kostenannahmen in specs/backend.md und specs/roadmap.md. Ein lokaler Test ist kein Nachweis einer aktiven Cloud-Ressource.
