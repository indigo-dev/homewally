# HomeWally · Produktausrichtung und Betriebsmodi

Stand 29.12.2026 · [Personas](personas.md) · [Plattformen](multiplatform.md) · [Backend](backend.md) · [Roadmap](roadmap.md)

Diese Datei ist die verbindliche Quelle für die Frage, was HomeWally ist und wie man es betreibt. README, Anleitungen, Store-Texte und Onboarding geben sie in Alltagssprache wieder. Ändert sich die Ausrichtung, wird zuerst diese Datei angepasst.

## Ausrichtung

**HomeWally ist die gemeinsame Übersicht für Familien und Wohngemeinschaften auf einem Wand-Tablet. Jedes Mitglied kann sie zusätzlich auf dem eigenen Handy nutzen, dort auf die eigene Person eingestellt.**

| | Wand-Tablet | Eigenes Handy |
|---|---|---|
| Rolle | Mittelpunkt, reicht allein aus | Wichtige Ergänzung, freiwillig |
| Wem gehört es? | Dem ganzen Haushalt | Einer Person |
| Startansicht | „Alle“ | Eigene Person, über **Wem gehört dieses Gerät?** |
| Typische Nutzung | Im Vorbeigehen lesen, kurz abhaken, gemeinsam planen | Unterwegs nachsehen, eintragen, abhaken |
| Diskretion | Raum ist halböffentlich, vertrauliche Inhalte bleiben verdeckt | Privater Bildschirm, trotzdem kein Zugriffsschutz |

Daraus folgt für jede Wapp:

- Das Tablet funktioniert vollständig ohne Handys, ohne Konto und ohne Familienverbindung.
- Das Handy ist keine verkleinerte Wand. Es beginnt bei der eigenen Person und zeigt den Haushalt auf Wunsch.
- Dieselbe Aufgabe bleibt auf beiden Geräten erledigbar. Es gibt keine künstlichen Sperren.
- Familien und WGs sind gleichrangig. Neue Texte sprechen vom Haushalt, wenn beide gemeint sind. WGs haben keine Eltern-Kind-Hierarchie.
- Das Geräte-Profil ist eine Vorauswahl. Es ist weder Login noch Berechtigung. Rechte hängen am gekoppelten Gerät.

## Betriebsmodi

Zwei unabhängige Entscheidungen: womit HomeWally geöffnet wird und wo die Daten liegen.

### App

| Modus | Stand | Einordnung |
|---|---|---|
| **Android-App** | Im Fokus. Verteilung über den internen Test bei Google Play. | Voller Funktionsumfang, optional als Startbildschirm. Bedingungen für die Veröffentlichung stehen in der [Play-Store-Klärung](../docs/PLAY_STORE_READINESS.md). |
| **Web-App (PWA)** | Verfügbar über [GitHub Pages](https://indigo-dev.github.io/homewally/) | Gleiche Oberfläche. Einschränkungen durch den Browser stehen in der [README](../README.md#android-vs-pwa-feature-overview). |

iOS und Windows als native Apps sind pausiert. Beide Systeme nutzen die Web-App.

### Daten

| Modus | Stand | Was der Haushalt bekommt |
|---|---|---|
| **Nur auf dem Gerät** | Standard | Kein Konto, keine Einrichtung. Jedes Gerät hat seinen eigenen Stand. |
| **Eigenes Firebase-Projekt** | Verfügbar | Tablet und Handys teilen einen Stand. Die Daten liegen im Projekt der Familie bei Google, ohne Ende-zu-Ende-Verschlüsselung. |
| **Eigener Server über Docker** | **In Planung, nicht nutzbar** | Derselbe Abgleich auf eigener Hardware, ohne Google. |

Einen zentralen HomeWally-Server gibt es in keinem Modus. Die öffentliche Demo ist kein Betriebsmodus, ihre Daten verschwinden beim Neuladen.

**Ehrlich benennen.** Mehrere Geräte zeigen erst dann denselben Stand, wenn die Familienverbindung eingerichtet ist. Diese Einrichtung braucht heute einen Computer und etwas technische Erfahrung. Wer das Handy bewirbt, nennt diese Voraussetzung im selben Zusammenhang. „Bleibt auf dem Gerät“ gilt nur ohne Familienverbindung.

## Eigener Server · Rahmen für die Planung

Es gibt noch keinen Code, kein Image und keinen Termin. Fest stehen nur die Anforderungen aus dem bestehenden Vertrag:

- Eigener, geprüfter Adapter unter `backends/<name>/` gemäß [create-backend](../.agents/skills/create-backend/SKILL.md). Die Oberfläche bleibt unabhängig vom Backend.
- Gleiche Fachregeln wie bei Firebase: 23 `SYNC_DOMAINS`, `EXCLUDED_LOCAL_DOMAINS` bleiben lokal, Rollen pro Gerät, QR-Kopplung, Entzug, Konflikte und Offlinejournal.
- Ein Haushalt nutzt genau ein Backend. Für den Umzug zwischen Firebase und eigenem Server ist ein bewusster, geprüfter Weg nötig.

Vor der Umsetzung zu entscheiden:

1. **Verschlüsselte Verbindung im Heimnetz.** Die Web-App läuft über HTTPS und darf keinen unverschlüsselten Server ansprechen. Android sperrt unverschlüsselte Verbindungen ohne eigene Freigabe ebenfalls. Nötig ist ein Weg zu einem gültigen Zertifikat, den auch Laien schaffen.
2. **Erreichbarkeit unterwegs.** Nur im WLAN, über VPN oder öffentlich? Ohne Zugriff von außen gleicht das Handy erst zu Hause ab.
3. **Umfang des Containers.** Nur der Abgleich oder zusätzlich die Web-App und der Kalender-Proxy? Letzteres würde GitHub Pages und den Cloudflare Worker für diesen Haushalt ersetzen.
4. **Betrieb.** Updates, Sicherung, Wiederherstellung und Ausfall des Servers.

## Einheitliche Sprache

| Verwenden | Vermeiden |
|---|---|
| Wand-Tablet und eigenes Handy | Beliebige Geräte, Multi-Device |
| Familie oder WG, Haushalt | Nur „Familie“, wenn WGs mitgemeint sind |
| Familienverbindung, eigenes Firebase-Projekt | „Cloud-Sync“ ohne Angabe, wo die Daten liegen |
| Eigener Server über Docker (in Planung) | „Self-hosted“ für das Firebase-Projekt |
| Open Source unter AGPL-3.0, kostenlos und werbefrei | „Nur für nichtkommerzielle Nutzung“, denn die AGPL erlaubt auch kommerzielle Nutzung |

## Erklärmaterial

Die [Einstiegsanleitung](../docs/GETTING_STARTED.de.md) ([English](../docs/GETTING_STARTED.md)) erklärt das Zusammenspiel für Anwender. Die Bilder unter `docs/images/` entstehen mit `npm run images:explain` aus der echten Demo. Nach sichtbaren Änderungen an Übersicht, Mein Tag oder Betriebsmodi neu erzeugen. Texte und Status stehen in `scripts/explain-scenes.mjs`.
