---
name: persona-audit
description: >-
  Erstellt funktionale Anwender-Personas für neue oder bestehende HomeWally-Wapps
  (Clean-Room / blind aus Thema, Titel & Beschreibung) und führt qualitative
  Ist-vs.-Persona-Audits der realen Wapps in PERSONA_AUDIT.md durch.
---

# HomeWally · Persona & Qualitatives Audit

Lies [AGENTS.md](../../../AGENTS.md) und [specs/personas.md](../../../specs/personas.md). Personas definieren die **Anwendersicht vor Design und Code** – strikt getrennt vom Ist-Abgleich.

## A. Neue Persona erstellen (`specs/personas/<id>.md`)

1. **Bei einer neuen Wapp:** Gemeinsam mit dem Nutzer vor Design (§9) und Umsetzung anlegen. Exakt die sieben Pflichtabschnitte aus [specs/personas.md](../../../specs/personas.md) ausfüllen (inkl. kompakter Geräteperspektive Wand-Tablet vs. Smartphone als nicht-führende Orientierung am Ende von Abschnitt 3).
2. **Bei einer bestehenden Wapp (Clean-Room / Blind-Regel):**
   - Niemals aus bestehendem Code, bestehenden Widgets oder `DESIGN_REVIEW.md` ableiten!
   - Ausschließlich **ID, Titel, Kurzbeschreibung, Kategorie/Thema** und den allgemeinen HomeWally-Produktkontext als Eingabe nutzen (am besten über einen frischen, code-blinden Subagenten ohne Dateizugriff).
   - Erstentwurf gemeinsam mit dem Nutzer schärfen und als unabhängigen Soll-Maßstab freigeben.
3. **Qualitätsregeln:** Keine Marketing-Steckbriefe, keine UI-/Implementierungsdetails, besonders scharfe **Ausdrückliche Nicht-Erwartungen**, konkrete und nachspielbare **Prüfszenarien**.

## B. Qualitatives Persona-Audit (Ist vs. Soll → `PERSONA_AUDIT.md`)

1. **Voraussetzung:** Die zugehörige Soll-Persona `specs/personas/<id>.md` liegt freigegeben vor.
2. **Echte Prüfung am laufenden Produkt:**
   - Reale Wapp (plus zugehörige Widgets, Einstellungen und Einstiege) auf Wand-Tablet-Größe (z. B. `1280 × 800`) und Smartphone-Größe (z. B. `390 × 844`) mit realistischen Daten praktisch durchspielen – nicht nur Code lesen.
   - Jedes **Prüfszenario** aus Abschnitt 7 real nachspielen und Dauer, Verständlichkeit, Reibung sowie tatsächliches Speicherergebnis prüfen.
3. **Strukturierte qualitative Bewertung in `PERSONA_AUDIT.md`:**
   - **Kern-Erwartungen & Prüfszenarien:** jeweils `Trifft` · `Teilweise` · `Lücke` · `Verfehlt` mit knapper, konkreter Beobachtung.
   - **Ausdrückliche Nicht-Erwartungen:** jeweils `Eingehalten` · `Grenzwertig` · `Verletzt` (Over-Engineering, Pflichtfelder-Ballast, Diskretionsbruch, Störung im Alltag).
   - **Vertrauen, Rollen & Diskretion:** Prüfen, ob Wand-Tablet-Sichtbarkeit, Fehlertoleranz und Privatsphäre wirklich halten.
   - **Positive Überraschungen:** Reale Stärken der Wapp, die über die blinde Persona hinausgehen, bewusst einordnen (`Übernehmen` in Persona · `Behalten (optional)` · `Zurückbauen`).
   - **Gesamturteil & priorisierte Maßnahmen:** Klarer qualitativer Befund und konkrete, priorisierte Vorschläge.
4. **Vor der Umsetzung anhalten:** Befunde in `PERSONA_AUDIT.md` dokumentieren und gemeinsam entscheiden, welche Lücken geschlossen, welche Ballast-Funktionen verschlankt und welche positiven Überraschungen bewusst in die Persona aufgenommen werden.
