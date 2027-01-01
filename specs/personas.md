# HomeWally · Personas (Funktionale Anwender-Spezifikation)

Personas stellen in HomeWally die **Anwendersicht vor Design und Code**. Jede Wapp (und jeder Kernbereich) besitzt eine eigene, kompakte Persona-Datei unter `specs/personas/<id>.md`. Sie beschreibt verbindlich, **wer** die Wapp im Alltag nutzt, **was** der Mensch konkret erwartet – und genauso klar, **was er ausdrücklich nicht erwartet**.

---

Den gemeinsamen Rahmen setzt die [Produktausrichtung](product.md): Das **Wand-Tablet** ist der Mittelpunkt für Familie oder WG. Das **eigene Handy** ergänzt es und startet mit der eigenen Person.

---

## 1. Grundprinzipien

1. **Schritt 0 vor jeder Umsetzung:** Vor jeder neuen Wapp und vor jeder funktionalen Änderung an einer bestehenden Wapp wird zuerst die Persona geprüft (bzw. neu erstellt und abgestimmt).
   - Passt die geplante Änderung zu den **Kern-Erwartungen**?
   - Verletzt sie eine **Ausdrückliche Nicht-Erwartung**?
   - Ändert sich das Produktversprechen bewusst, wird zuerst die Persona aktualisiert – nicht stillschweigend im Code.
2. **Kein Marketing-Steckbrief, sondern funktionale Spec:** Personas beschreiben reale Haushaltsrollen, Alltagssituationen (Wand-Tablet im Vorbeigehen vs. Smartphone unterwegs), soziale Dynamiken, Diskretionsgrenzen und nachspielbare Prüfszenarien.
3. **UI- und implementierungsfrei:** Eine Persona klärt das **Wer & Was**. Das **Wie** (Blickfang, Layout, Farbrollen, Gesten, Responsive-Verhalten) folgt erst danach in [DESIGN_SYSTEM.md §9](../DESIGN_SYSTEM.md#9-entwurf-und-abnahme). Die kurze **Geräteperspektive** (Wand-Tablet vs. Smartphone) am Ende von Abschnitt 3 benennt typische Schwerpunkte als Hilfe für Screen-gerechte Layouts – sie ist **nicht führend** und begründet niemals künstliche Funktionssperren auf einem der beiden Geräte. „Wand-Tablet“ meint das gemeinsame Gerät des Haushalts, „Smartphone“ das persönliche Gerät eines Mitglieds mit gewähltem Geräte-Profil. Situationen, in denen beide denselben Stand zeigen, setzen eine eingerichtete Familienverbindung voraus.
4. **Clean-Room-Regel (Blind-Erstellung):** Beim erstmaligen Erstellen einer Persona für eine bestehende Wapp entsteht der Entwurf **strikt blind** – ausschließlich aus Titel, Kurzbeschreibung, Kategorie/Thema und dem allgemeinen HomeWally-Kontext, **ohne** Blick in den bestehenden Code oder frühere Reviews. So entsteht ein unabhängiger Soll-Maßstab ohne nachträgliche Rechtfertigung des Ist-Zustands.
5. **Saubere Trennung von Soll und Ist:**
   - **Soll-Zustand:** `specs/personas/<id>.md` (zeitlos, fachlich, nutzerzentriert).
   - **Ist-Abgleich & qualitative Bewertung:** [PERSONA_AUDIT.md](../PERSONA_AUDIT.md) (dokumentiert Lücken, Treffer, Verletzungen von Nicht-Erwartungen und positive Überraschungen).
6. **Bewusste Produktgrenze – kein PIN- oder Passwortschutz:** HomeWally verzichtet bewusst auf PIN-Sperren, Kindersicherungs-Codes oder Admin-Passwörter im Alltag. Vertrauen, Fehlertoleranz und Diskretion entstehen stattdessen durch Bestätigungsdialoge (`<ConfirmDialog>`), Undo-Rücknahmen, gerätelokale Profile (`deviceMemberId`), ruhige visuelle Diskretion (z. B. Profilwahl, Spoiler-Schutz auf eigenen Geräten, neutrale Widgets) und klare Opt-in-Defaults. **Einzige Ausnahmen: eine freiwillige PIN pro Person für „Zyklus“ (entschieden am 30. Dezember 2026) und für „Gesundheit“ (entschieden am 31. Dezember 2026)** (`src/lib/pins.ts`), weil dort am gemeinsamen Tablet nur die Profilwahl zwischen Körperdaten und neugierigen Blicken steht. Standard aus, nur auf dem jeweiligen Gerät, kein Vorbild für weitere Sperren.

---

## 2. Verbindliche Struktur einer Persona (`specs/personas/<id>.md`)

Jede Persona-Datei bleibt kompakt (Richtwert: 60–95 Zeilen) und nutzt exakt diese sieben Pflichtabschnitte:

```markdown
# Persona · <Wapp-Titel>

> **ID:** `<id>` · **Kategorie:** <Kategorie> · **Erstellt:** blind (rein aus Thema, Titel & Beschreibung) | gemeinsam vor Umsetzung

## 1. Thema & Versprechen
<!-- 1–3 Sätze: Welches reale Alltagsproblem löst die Wapp – und wann ist sie erfolgreich? -->

## 2. Anwender & Haushaltstypen
<!-- Primär- und Sekundäranwender (z. B. Eltern, Kinder, Teenager, WG, Paar, pflegende Angehörige, Gast) inkl. typischer Rollenverteilung. -->

## 3. Typische Alltagssituationen
<!-- 3–4 konkrete Nutzungsmomente (Uhrzeit, Ort, Gerät: Wand-Tablet vs. Smartphone, Zeitdruck, Unterbrechungen). -->

**Geräteperspektive *(Schwerpunkt, keine Funktionseinschränkung)*:**
- **Wand-Tablet:** <!-- Typischer Schwerpunkt am gemeinsamen Bildschirm (im Vorbeigehen, aus Armeslänge, zu zweit). -->
- **Smartphone:** <!-- Typischer Schwerpunkt am privaten Bildschirm (einhändig unterwegs, diskret, entspannt auf dem Sofa). -->

## 4. Kern-Erwartungen
<!-- 4–7 präzise, überprüfbare Erwartungen: Was muss im Alltag selbstverständlich und reibungslos funktionieren? -->

## 5. Ausdrückliche Nicht-Erwartungen
<!-- 4–6 klare Anti-Ziele / No-Gos: Was überfordert, kostet unnötig Zeit, ist Over-Engineering oder gehört hier nicht hin? -->

## 6. Vertrauen, Rollen & Diskretion
<!-- Sichtbarkeit am gemeinsamen Wand-Tablet, Schutz privater Infos, versehentliche Änderungen durch Kinder/Mitbewohner, Verlässlichkeit. -->

## 7. Prüfszenarien
<!-- 3–5 konkrete, nachspielbare Alltagsaufgaben mit klarem Erfolgskriterium aus Nutzersicht für das qualitative Vertesten. -->
```

---

## 3. Qualitatives Vertesten (Ist vs. Persona)

Nach Freigabe der Persona wird die reale Wapp im laufenden Betrieb (Wand-Tablet- und Smartphone-Größe, mit realistischen Beispieldaten) gegen alle sieben Abschnitte geprüft und in `PERSONA_AUDIT.md` dokumentiert:

| Dimension | Bewertungsstufen | Bedeutung |
| --- | --- | --- |
| **Kern-Erwartungen & Prüfszenarien** | `Trifft` · `Teilweise` · `Lücke` · `Verfehlt` | Erfüllt die reale Wapp den realen Bedarf schnell, verständlich und verlässlich? |
| **Nicht-Erwartungen** | `Eingehalten` · `Grenzwertig` · `Verletzt` | Bleibt die Wapp fokussiert oder stört sie durch Ballast, Komplexität oder Diskretionsbrüche? |
| **Positive Überraschungen** | `Übernehmen` · `Behalten (optional)` · `Zurückbauen` | Was kann die reale Wapp über die blinde Persona hinaus? Hilft es dem Alltag wirklich (dann Persona bewusst ergänzen) oder bläht es die Wapp unnötig auf? |

Jedes Audit schließt mit einem knappen qualitativen Gesamturteil und priorisierten, konkreten Verbesserungsvorschlägen – **ohne** vorab automatisch Code umzubauen.

---

## 4. Verbindlichkeit & Pflege

- **Vollständigkeit:** Jede integrierte Wapp aus `src/wapps/builtInCatalog.ts` sowie `store` und `settings` besitzt eine eigene Persona-Datei unter `specs/personas/<id>.md`.
- **Automatischer Wächter:** Ein Contract-Test in `npm run check` prüft die Vollständigkeit aller Persona-Dateien und das Vorhandensein der sieben Pflichtabschnitte.
- **Weiterentwicklung:** Personas sind lebendige, aber stabile Leitplanken. Änderungen erfolgen bewusst im Dialog mit dem Produktziel, niemals als stilles Nachziehen an zufällige Implementierungsdetails.
