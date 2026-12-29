# HomeWally · Kann die Android-App in den Play Store?

Interne Klärung · Stand 30.12.2026 · Quellstand v0.30.1 mit nicht veröffentlichten Änderungen · [Release-Checkliste](RELEASE_CHECKLIST.md) · [Betriebsmodi](../specs/product.md)

> Technische Einschätzung nach Quellcode und öffentlich lesbaren Bedingungen. Keine Rechtsberatung. Die Play Console selbst wurde nicht eingesehen.

## Ergebnis

**Ja, als kostenlose App ohne Werbung und Verkäufe. Vor der öffentlichen Freigabe sind aber mehrere Punkte zu lösen.** Die verwendeten Open-Source-Pakete stehen einer Veröffentlichung nicht im Weg. Kritischer sind einzelne Online-Dienste, ein Sprachmodell mit unklarer Lizenz und Angaben gegenüber Google.

**Entschieden:** HomeWally bleibt kostenlos und werbefrei. Mehrere Dienste erlauben nur nichtkommerzielle Nutzung, eine kostenpflichtige App, Werbung oder Abos wären im heutigen Aufbau ohnehin nicht möglich.

## Vor der öffentlichen Freigabe lösen

| Nr. | Punkt | Warum | Was zu tun ist |
|---|---|---|---|
| P1 | **Transitous** (Abfahrten, ÖPNV-Routen) | Die [Nutzungsbedingungen](https://transitous.org/api/) verlangen eine passende Open-Source-Lizenz und ein nichtkommerzielles Projekt. | **Voraussichtlich gelöst** durch die Umstellung auf AGPL-3.0-or-later, sobald sie veröffentlicht ist. HomeWally muss kostenlos und werbefrei bleiben. |
| P2 | **Splid** (Ausgabengruppen) | Die App nutzt `splid.herokuapp.com` mit Client-Zugangsdaten, die aus dem Paket auslesbar sind. Eine Freigabe des Anbieters ist laut [Roadmap](../specs/roadmap.md#parallel-offen) offen. | Schriftliche Erlaubnis einholen oder die Anbindung im Store-Paket weglassen. Der Release-Workflow bricht heute ohne Splid-Zugangsdaten ab und müsste dafür angepasst werden. |
| P3 | **Sprachmodell für „OK Wally“** | Die Software sherpa-onnx steht unter Apache 2.0. Für das mitgelieferte Modell `kws-zipformer-gigaspeech-3.3M` haben wir keine Lizenzangabe gefunden. Der [Trainingsdatensatz](https://huggingface.co/datasets/speechcolab/gigaspeech) ist nur für nichtkommerzielle Forschung und Lehre zugänglich und überlässt die Klärung der Modelllizenz den Nutzern. | Bei den Entwicklern nachfragen oder ein Modell mit klarer Lizenz einsetzen. Bis dahin lässt sich das Aktivierungswort aus dem Store-Paket nehmen. |
| P4 | **Health Connect** | Auch das Lesen von Workouts braucht eine [Begründung und Freigabe](https://support.google.com/googleplay/android-developer/answer/16909972) durch Google. | **Teilweise erledigt:** Gewicht und Körperfett werden nicht mehr abgefragt, die App verlangt nur noch `READ_EXERCISE`. Offen ist die Erklärung für Workouts in der Play Console. |
| P5 | **Amtliche Warnungen** (BBK/NINA, DWD) | Google verlangt bei [Behördeninformationen](https://support.google.com/googleplay/android-developer/answer/9514050) sichtbare Quellen im Store-Eintrag und den Hinweis, dass die App keine Behörde vertritt. | Im Store-Text ergänzt. In der Play Console die Erklärung zu Behörden-Apps ausfüllen. |
| P6 | **KI-Gespräch** (Gemini, OpenAI) | Die [Richtlinie](https://support.google.com/googleplay/android-developer/answer/13985936) verlangt für Apps mit generativer KI eine Meldefunktion für anstößige Inhalte innerhalb der App. Sie nennt Chatbots als zentrale Funktion als Beispiel. Ob ein optionaler Assistent darunter fällt, ist offen. | Vorsorglich eine einfache Meldemöglichkeit im Gespräch ergänzen. |

## Angaben in der Play Console

| Angabe | Für HomeWally |
|---|---|
| **Testpflicht** | Persönliche Entwicklerkonten, die nach dem 13.11.2023 erstellt wurden, brauchen einen [geschlossenen Test](https://support.google.com/googleplay/android-developer/answer/14151465) mit mindestens 12 Personen über 14 Tage am Stück. Der heutige interne Test zählt dafür nicht als geschlossener Test. Kontotyp und Erstellungsdatum prüfen. |
| **Gesundheits-Apps** | [Pflicht für alle Apps](https://support.google.com/googleplay/android-developer/answer/14738291), auch im geschlossenen Test. Zutreffend sind voraussichtlich Aktivität und Fitness, Zyklus sowie Medikamentenverwaltung. |
| **Datensicherheit** | Muss zur Datenschutzerklärung passen. Zu betrachten sind Standort, Audio, Kontakte, Kalender, Gesundheit und die optionale Familienverbindung. |
| **Dienst im Vordergrund** | Das Aktivierungswort nutzt das Mikrofon dauerhaft. Dafür verlangt Google eine Erklärung, in der Regel mit Video. |
| **Zielgruppe** | HomeWally ist für Haushalte mit Kindern. Wer Kinder als Zielgruppe angibt, muss zusätzlich die Familienrichtlinien erfüllen. Naheliegend ist, sich an die einrichtenden Erwachsenen zu richten. Die Spiele und der Store-Text müssen dazu passen. |
| **Altersfreigabe, Werbung, Händlerstatus** | Fragebogen ausfüllen, „keine Werbung“ angeben und den Händlerstatus für die EU wahrheitsgemäß erklären. |
| **Ziel-API** | Gefordert ist [API 36](https://support.google.com/googleplay/android-developer/answer/11926878). HomeWally erfüllt das. |

## Lizenzen

### Eigener Code

HomeWally steht seit dem 30.12.2026 unter **AGPL-3.0-or-later** und ist damit Open Source. Vorher galt PolyForm Noncommercial 1.0.0. Bereits veröffentlichte Fassungen bleiben auch unter der alten Lizenz nutzbar.

- **Wirkung:** Wer eine veränderte Fassung weitergibt oder [über ein Netzwerk anbietet](https://www.gnu.org/licenses/agpl-3.0.html), muss deren Quellcode offenlegen. Das gilt auch für den geplanten Docker-Betrieb.
- **Verkauf durch andere ist erlaubt.** Eine Open-Source-Lizenz darf [kommerzielle Nutzung nicht ausschließen](https://opensource.org/osd). Rechte an Name und Logo als Marke sind nicht eingeräumt.
- **Play Store:** Als alleiniger Rechteinhaber bist du an die [Pflichten der eigenen Lizenz nicht gebunden](https://www.gnu.org/licenses/gpl-faq.html). Die Git-Historie enthält außer automatischen Paket-Updates nur Beiträge von dir. Kommen fremde Beiträge hinzu, gilt die AGPL insoweit auch für dich, und ein erneuter Lizenzwechsel braucht deren Zustimmung.
- **Bausteine:** Apache-2.0-Code ist laut [GNU](https://www.gnu.org/licenses/license-list.html) mit GPLv3 vereinbar. MIT, BSD und ISC sind es ebenfalls. In der Android-App wurden keine Google-Play-Dienste gefunden. Symbole und Schriften behalten ihre eigenen Lizenzen. Das Sprachmodell (P3) bleibt ungeklärt.

### Mitgelieferte Bausteine

| Baustein | Lizenz | Store-tauglich? |
|---|---|---|
| React, Capacitor, Leaflet, MapLibre, QR-Code-Pakete, Firebase SDK | MIT, BSD, ISC, Apache 2.0 | Ja, mit Lizenzhinweisen |
| Schriften | OFL 1.1 | Ja, auch gebündelt |
| Fluent, Noto, Tabler, Phosphor, Lucide, Meteocons, Material Symbols | MIT, Apache 2.0, ISC | Ja, mit Lizenzhinweisen |
| Twemoji | CC BY 4.0 | Ja, Namensnennung nötig |
| OpenMoji | CC BY-SA 4.0 | Ja, Namensnennung nötig. Bearbeitete Symbole müssen unter derselben Lizenz bleiben. Der App-Code ist davon nicht erfasst. |
| sherpa-onnx und ONNX Runtime | Apache 2.0, MIT | Ja, mit Lizenzhinweisen |
| Modell für das Aktivierungswort | Ungeklärt | Siehe P3 |

In den [Lizenzhinweisen](../THIRD_PARTY_NOTICES.md) fehlten Firebase, MapLibre, jsQR, die Schrift Doto und ONNX Runtime. Sie sind jetzt ergänzt. „Über HomeWally“ verlinkt jetzt den Lizenztext, den Quellcode und die Hinweise zu den Bausteinen.

## Online-Dienste

| Dienst | Bedingungen | Bewertung |
|---|---|---|
| [Open-Meteo](https://open-meteo.com/en/terms) | Nichtkommerziell, ohne Werbung und Abo. Unter 10.000 Abrufe pro Tag. CC BY 4.0. | Passt für die kostenlose App. Die Grenze gilt pro IP-Adresse und pro Anwendung. Bei vielen Nutzern vorher Kontakt aufnehmen. |
| [OSRM-Demoserver](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) | Angemessene, nichtkommerzielle Nutzung, höchstens eine Anfrage pro Sekunde, keine Garantie | Für wenige Nutzer vertretbar. Vor breiter Veröffentlichung ersetzen oder absichern. |
| [OpenStreetMap-Kacheln](https://operations.osmfoundation.org/policies/tiles/) | Sichtbare Quelle, eigene Kennung der App, kein Vorladen, keine Garantie | Wird als wählbarer Stil und als Ersatz genutzt. Prüfen, ob die Android-App eine eigene Kennung mitsendet. |
| Transitous, Splid | Siehe P1 und P2 | Transitous voraussichtlich gelöst, Splid offen |
| Photon, OpenFreeMap, CyclOSM, OpenTopoMap, OpenStreetMap DE und HOT, RainViewer, Bright Sky, BigDataCloud, OpenHolidays, Open Food Facts, WebUntis | Bedingungen in dieser Klärung **nicht geprüft** | Vor der Freigabe nachholen |
| Gemini, OpenAI, TomTom, Google Routes | Eigener Schlüssel der Nutzer | Vertrag zwischen Nutzer und Anbieter. In der App darauf hinweisen. |

## In diesem Durchgang korrigiert

- **Store-Text widersprach der App.** Er versprach, Gesundheits- und Finanzdaten würden nie über die Familienverbindung geteilt. Tatsächlich gehören `health`, `meds`, `training` und `finance` zu den abgeglichenen Bereichen. Solche Widersprüche können zur Ablehnung führen und täuschen Nutzer.
- **Datenschutzerklärung war unvollständig.** Es fehlten Kontakte, Kalender, Health Connect, Benachrichtigungen und mehrere Dienste. CARTO war genannt, wird aber nicht mehr verwendet.
- Ergänzt sind Quellen und Behördenhinweis, Wohngemeinschaften und die Nutzung auf dem eigenen Handy.

Die Änderungen liegen nur im Repository. Store-Eintrag und die gehostete Datenschutzseite müssen noch aktualisiert werden, siehe [Release-Checkliste](RELEASE_CHECKLIST.md#2-datenschutzseite--store-angaben).

## Empfohlene Reihenfolge

1. Lizenzwechsel veröffentlichen, damit P1 auch für die Web-App gilt.
2. Splid und die Entwickler von sherpa-onnx anschreiben. Antworten können dauern. Alternativ beides im Store-Paket weglassen.
3. Meldefunktion für das KI-Gespräch in der App ergänzen. Die noch nicht geprüften Online-Dienste prüfen.
4. Screenshots im Store erneuern. Die vorhandenen stammen vom November und zeigen den alten Stand, einer davon noch mit „Lädt …“.
5. Angaben in der Play Console ausfüllen und den geschlossenen Test starten.
6. Produktionszugang beantragen.

Falls sich P2 und P3 hinziehen, ist ein **reduziertes Store-Paket** ohne Splid und ohne Aktivierungswort der schnellste Weg.
