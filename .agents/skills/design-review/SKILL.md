---
name: design-review
description: >-
  Führt ein HomeWally-Design- oder UX-Review bestehender Wapps, Widgets und gemeinsamer
  Bedienelemente durch. Verwenden, wenn ein Bereich visuell oder funktional bewertet,
  mit Varianten verglichen oder ein laufendes Design-Review fortgesetzt werden soll.
---

# HomeWally-Design-Review

Lies [AGENTS.md](../../../AGENTS.md), [specs/personas.md](../../../specs/personas.md), die jeweilige Wapp-Persona (`specs/personas/<id>.md`), [DESIGN_SYSTEM.md](../../../DESIGN_SYSTEM.md) und den bisherigen Stand in [DESIGN_REVIEW.md](../../../DESIGN_REVIEW.md). Bei Fortsetzung zuerst die letzte Entscheidung, offene Risiken und noch nicht geprüfte Geräte feststellen. Bereits freigegebene Punkte nicht erneut zur Entscheidung stellen. Die [Ausnahme Einkauf](../../../DESIGN_SYSTEM.md#ausnahme-einkauf) bleibt bindend.

## 1. Ist-Zustand und Aufgabe

- Prüfe zuerst die funktionale Persona (`specs/personas/<id>.md`): Wer nutzt die Wapp, welche Kern-Erwartungen und Prüfszenarien müssen sitzen, und welche **Ausdrücklichen Nicht-Erwartungen** dürfen nicht verletzt werden? Ergänze danach die gestalterischen Entwurfsfragen aus §9 und ermittle betroffene Wapp, Widgets, Einstellungen und weitere Einstiege im Code.
- Beantworte bei jeder Wapp ausdrücklich: **Is it fun to use?** Führe die häufigste Aufgabe dreimal hintereinander aus und halte fest, was Freude macht, was bremst und was beim dritten Mal nervt ([Prüffrage](../../../DESIGN_SYSTEM.md#1-gemeinsamer-rahmen-eigener-charakter)). Zeigt eine Ansicht dieselben Dinge zweimal, prüfe, ob daraus ein [Zusammenspiel](../../../DESIGN_SYSTEM.md#zusammenspiel) wird.
- Zeige dieselbe Aufgabe mit reproduzierbaren, fiktiven Daten in der echten App. Ausgangspunkt: Wally hell, 1280 × 800 und 390 × 844. Ergänze je nach Risiko schmale und flache Fenster, andere Stile, Sprachen und Modi. Keine persönlichen Daten, echten Schlüssel oder externen Übertragungen für Entwürfe verwenden.
- Spiele den Weg vom Einstieg bis zur Rückkehr durch. Vergleiche Wapp und Widgets einschließlich Bearbeitung sowie relevante Kalender-, Sprach- und Benachrichtigungswege. Prüfe die [Fachregeln](../../../specs/engineering.md#fachlogik-und-datenschutz) auch bei leerer Freigabe, Personenwechsel, Doppeltipp und Unterbrechung. Miss Innenflächen und betätige die sichtbaren Ziele.

## 2. Befunde und Entscheidung

- Trenne reproduzierte Beobachtung, Codebefund und gestalterisches Urteil. Nutze den [Bewertungsmaßstab](../../../DESIGN_REVIEW.md#bewertungsmaßstab). Halte fest, was gut funktioniert und erhalten bleiben soll.
- Gib jedem Vorschlag eine stabile Kennung. Beschreibe Auslöser, nachvollziehbare Folge, Priorität, Gegenmaßnahme und ein prüfbares Erfolgskriterium. Benenne Funktionsrisiken ausdrücklich, besonders Datenverlust, falsche Zuordnung und Rückschlüsse auf private Daten.
- Zeige Ist-Aufnahme und visuellen Entwurf mit denselben Inhalten. Bei echten Alternativen A/B gegenüberstellen, Unterschiede bei Bedienung und Rückweg erklären und eine Empfehlung geben. Entwürfe klar von implementierten Ansichten unterscheiden.
- **Vor der Umsetzung anhalten.** Befunde, Bilder und offene Entscheidungen in `DESIGN_REVIEW.md` verlinken. Erst nach ausdrücklicher Freigabe die gewählte Variante und die bestätigten Punkte umsetzen. Ein „weiter“ allein ist keine Freigabe für neue Vorschläge.

## 3. Umsetzung und Nachprüfung

- Entscheidung und Umfang festhalten. Nur freigegebene Änderungen umsetzen. Bei neuen wesentlichen Risiken die betroffene Entscheidung erneut vorlegen.
- Dieselben Daten, Größen und Schritte wie zuvor verwenden. Pro Kennung das tatsächliche Ergebnis mit Messung oder Bild belegen. Bei Schreibvorgängen den gespeicherten Zustand prüfen. Gemeinsame Änderungen an den betroffenen Nachbaransichten gegenprüfen.
- [Abnahme und Pflichtprüfungen](../../../AGENTS.md#3-verbindliches-abnahme---release-gate) durchführen. In `DESIGN_REVIEW.md` den Ausgangsbefund erhalten, Entscheidung und Nachprüfung ergänzen und den Fortschritt aktualisieren. Browser, simulierte Dienste, [echte Geräte](../../../docs/RELEASE_CHECKLIST.md#physisches-android-gerät) und offene Punkte getrennt ausweisen.
