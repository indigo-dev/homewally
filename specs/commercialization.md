# HomeWally · Kommerzialisierung und Anbieterprüfung

Stand 14.12.2026 · [Roadmap](roadmap.md) · [Google-Dienste](backend.md)

## Produktentscheidung

Ein proprietäres Produkt in einem privaten Repository. HomeWally entwickelt und liefert alle Wapps. Kein Drittmarktplatz, keine fremden Pakete oder öffentliches SDK. LICENSE ist der Repository-Hinweis. Frühere Rechte, fremde Assets und Datenlizenzen bleiben bestehen. Vor Vertrieb eigene Rechtekette, frühere Beiträge, Drittanbieterhinweise und Endnutzerbedingungen prüfen. Eine private GitHub-Sichtbarkeit schützt ausgeliefertes JavaScript und eingebettete Schlüssel nicht.

**Vorschlag, noch nicht freigegeben:** Free mit Kalender, Listen, lokalem Export und Offline-Betrieb. Pro als dauerhafter Einmalkauf für lokale Extras, beispielhaft 19,99 EUR. Family als optionales Abo mit laufender Leistung, beispielhaft 2,99 EUR monatlich oder 24,99 EUR jährlich. Über Umfang, Bestandsschutz, Upgrade von Pro, Haushaltsgröße, Testphase und Preise erst nach Kostenmodell entscheiden. Keine Lifetime-Zusage für dauerhaft kostenpflichtige Dienste. Eigene Daten bleiben nach Ablauf lesbar und exportierbar.

## Verkauf und Lizenzierung

Planungsannahmen für reguläre Store-Zahlungen. Konditionen nach Region, Produktart und Programm vor Einrichtung erneut prüfen.

| Store | Umsetzung und Gebühren | Besonderheiten |
|---|---|---|
| Google Play | [Billing](https://support.google.com/googleplay/android-developer/answer/9858738), [Gebühren](https://support.google.com/paymentscenter/answer/112622). Bei Programmteilnahme 15 % auf die erste Mio. USD Jahresumsatz, darüber 30 %. Automatisch erneuerte Abos regulär 15 %. | [Kauf bestätigen](https://developer.android.com/google/play/billing/lifecycle/one-time) innerhalb von drei Tagen ab abgeschlossenem Kauf. [Familienmediathek](https://support.google.com/googleplay/answer/7007852) teilt In-App-Käufe nicht. |
| Apple | StoreKit 2, [Developer Program](https://developer.apple.com/programs/whats-included/) 99 USD jährlich. Regulär 30 %, [Small Business](https://developer.apple.com/app-store/small-business-program/) nach Aufnahme 15 %. [Abos](https://developer.apple.com/app-store/subscriptions/) regulär 15 % nach einem bezahlten Jahr. | [Richtlinien](https://developer.apple.com/app-store/review/guidelines/) 3.1.3(b) für entsprechende plattformübergreifende Dienste mit gleichwertigen IAPs, 4.7 für Mini-Apps, 5.1 für Datenweitergabe an KI. [Family Sharing](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/turn-on-family-sharing-for-in-app-purchases/) optional und auf Apple beschränkt. |
| Microsoft | [StoreContext](https://learn.microsoft.com/en-us/uwp/api/windows.services.store), [Provision](https://learn.microsoft.com/windows/apps/publish/faq/get-started-with-the-microsoft-store) 15 % für Apps, 12 % für Spiele. [Registrierung](https://learn.microsoft.com/en-us/windows/apps/publish/prepare-developer-account) im neuen Ablauf kostenlos. | Geschäftlichen Kontotyp vor Registrierung klären. Bei Spielen und Spielepaketen Einstufung separat prüfen. Für den Start Store-Abrechnung vorsehen. |

Beispiel mit 19,99 EUR brutto bei angenommenen 19 % USt. und 15 % Provision auf netto ergeben sich etwa 14,28 EUR vor Betriebskosten, Rückerstattungen und Ertragsteuern. Kein Erlösversprechen. App- und Haushaltsbindung getrennt von Zahlungsanbieter und Familieninhalten behandeln.

Eine gemeinsame Berechtigung pro Leistung statt Store-IDs in Wapps. Kauf, ausstehende Zahlung, geprüfte Aktivierung, Offline-Frist, gekündigt bis Ablauf, Erstattung und Entzug testen. Kein zweiter Kauf bei gültiger Familienlizenz. Ein Store-Kauf allein belegt keine Mitgliedschaft. Erst nach Prüfung und Zuordnung im [Backend](backend.md) übertragen. Bei Wiederherstellung keine Doppelgewährung. Kündigung über den ursprünglichen Store. Keine Kontodaten oder Kaufbelege in Backup oder Wapp-Speicher.

## Wetter ohne Pollen

Stand 14.12.2026. WeatherAPI Free ist für den Start gewählt. Ohne konfigurierten Endpunkt bleibt Open-Meteo vorerst angebunden. Im bisherigen Open-Meteo-Modus werden Wetter und Warnungen alle 20 Minuten geladen. Das ergibt bei 30 Tagen rechnerisch 2.160 Zyklen. Mit dem neuen Endpunkt sind es 720 reguläre Wetterabrufe pro dauerhaft aktivem Ort und 30 Tage. Der Warnungstakt bleibt unabhängig. Mehrere aktive Geräte zählen einzeln. Dazu kommen Bright Sky/DWD, Ortssuche, BigDataCloud und Transitous. Preise ohne Steuern, Wechselkursumrechnung, Google-Cloud-Betrieb, Warnungen und Ortssuche. App-Check-geschützter Wetterdienst aktiv. Maximal 90.000 Weiterleitungen pro UTC-Monat. Das 10-EUR-Warnbudget erfasst markierte Google-Kosten, keine garantierte Ausgabensperre. [Details zum Betrieb](backend.md). Keine Tarifbuchung.

### Startbudget und Empfehlung

Maximal 10 EUR pro Monat zum Start. Stündliche Vorhersagewerte sind Pflicht, Luftqualität ist optional, Pollen entfallen. Kein kostenpflichtiger Tarif beschlossen. Die folgende Auswahl ersetzt die frühere Empfehlung für den vollen Funktionsumfang.

- [WeatherAPI Free](https://www.weatherapi.com/pricing.aspx) als Starttarif einsetzen. Kommerzielle Nutzung, 100.000 Abrufe pro Monat, drei Vorhersagetage einschließlich heute, Tages- und Stundenwerte in einer [Antwort](https://www.weatherapi.com/docs/). Bei stündlicher Aktualisierung pro Gerät und Ort in 31 Tagen sind das 744 Abrufe, bei 100 Geräten mit je einem Ort 74.400. Rest für Ortssuche, Aktualisierung und Wiederholungen einplanen. Den tatsächlichen Gratisumfang nach dem Business-Test prüfen.
- Bei Bedarf Starter für 7 USD monatlich mit sieben Tagen und 3 Mio. Abrufen. Automatische Aufladung ausschalten. Erst buchen, wenn Wechselkurs, Steuern und anteiliger Cloud-Betrieb ins Budget passen. Vor Erreichen des Limits warnen. Nach Verbrauch pausiert die API bis zum Monatswechsel ohne Aufladung.
- Google als Alternative für eine rollierende 24-Stunden-Vorschau. Ein Stundenabruf je Gerät und Stunde ergibt bei 100 Geräten und 31 Tagen 74.400 Abrufe bzw. 9,66 USD allein für diese SKU bei ungenutztem Freikontingent. Für das Kostenlimit zusätzliche Abrufe begrenzen.
- [WeatherAPI-Bedingungen](https://www.weatherapi.com/terms.aspx) verlangen auch im Dashboard einen gut sichtbaren und verständlichen Sicherheitshinweis. Im Gratistarif zusätzlich WeatherAPI.com als Quelle nennen. Vor dem Start Geltung eines Schlüssels für die drei Plattformen klären.

### Historischer Vergleich mit dem früheren Funktionsumfang

Die Preise für Luftqualität und Minutenregen dienen dem Vergleich. Diese Zusatzabfragen entfallen im Starttarif.

### Monatliche Listenpreise und Modell für 1.000 dauerhaft aktive Orte

| Anbieter | Alle 20 Minuten | Stündlich | Umfang und Grenzen |
|---|---:|---:|---|
| [Google Weather Essentials](https://developers.google.com/maps/billing-and-pricing/pricing) | 402,74 USD | 176,10 USD | Je Zyklus drei erfolgreiche Abrufe für aktuelle Werte, 24 Stunden und acht Tage. Keine Luftqualität, kein Minutenregen. |
| [Google Air Quality](https://developers.google.com/maps/documentation/air-quality/forecast) zusätzlich | 3.630 USD | 2.490 USD | Eine erfolgreiche Seite je Zyklus. Bei nur einem Abruf täglich 100 USD. Weitere Seiten kosten extra. |
| [Google Weather Pro](https://developers.google.com/maps/billing-and-pricing/sku-details/environment) zusätzlich | 1.063 USD | 547 USD | Ein Minutenabruf je Zyklus. Regionalen Umfang prüfen. |
| [Open-Meteo](https://open-meteo.com/en/pricing) | ca. 12,74 Mio. Einheiten, Staffel über 10 Mio. prüfen | ca. 4,25 Mio., 99 EUR | Bestehende Felder einschließlich Luftqualität und 15-Minuten-Regen. Mengen sind Planungsschätzungen. |
| [WeatherAPI Pro+](https://www.weatherapi.com/pricing.aspx) | 25 USD | 25 USD | Ein kombinierter Abruf je Zyklus, 5 Mio. pro Monat. Vortag und Minutendaten ggf. separat. |

Google rechnet je SKU gestaffelt ab. Essentials und Luft haben jeweils 10.000 freie Abrufe, danach zunächst 0,15 bzw. 5 USD je 1.000. Pro hat 5.000 frei, danach zunächst 1 USD je 1.000. Das Modell verwendet alle Mengenstufen ohne weiteren Kontoverbrauch. Für 2,16 Mio. Essentials ergeben sich 90 × 0,15 + 400 × 0,12 + 500 × 0,09 + 1.160 × 0,06 USD. Die reduzierte Vorschau ist kein vollständiger Ersatz. [Stunden](https://developers.google.com/maps/documentation/weather/reference/rest/v1/forecast.hours/lookup) liefern maximal 24 Werte pro Seite, [Tage](https://developers.google.com/maps/documentation/weather/reference/rest/v1/forecast.days/lookup) maximal zehn. Für 192 Stunden wären acht Stundenseiten nötig. Vortag, DWD-Abdeckung, Zeitzonen, EWR-Vertrag, [Speicherung und Kennzeichnung](https://developers.google.com/maps/documentation/weather/policies) vor Wechsel prüfen. Den lokalen Offline-Cache nicht ungeprüft übernehmen.

Open-Meteo kostet monatlich 29 EUR für 1 Mio., 99 EUR für 5 Mio. oder ab 160 EUR für 10 Mio. gewichtete Einheiten. Die [Gratis-API](https://open-meteo.com/en/terms) ist nicht für kommerzielle Nutzung vorgesehen. Schätzung mit 14 aktuellen, 2 Viertelstunden-, 16 Stunden- und 17 Tagesfeldern, geteilt durch zehn, plus einem Luftabruf für europäischen AQI, PM2,5, PM10, NO₂ und Ozon. Das ergibt 5,9 Einheiten pro Zyklus, sofern jedes Feld einzeln zählt. Gewicht wiederholter Felder im Kundenkonto messen. Die Streichung der Pollen spart keinen eigenen HTTP-Aufruf. Bei 100 Orten und stündlichem Abruf wären etwa 425.000 Einheiten im Standardtarif enthalten.

WeatherAPI Starter kostet 7 USD für 3 Mio. Aufrufe, liefert aber nur sieben Tage. Pro+ deckt acht Tage ab. [Kombinierte Vorhersagen](https://www.weatherapi.com/docs/) auf europäischen AQI, 15-Minuten-Regen, Warnungen und Vortag testen. [Vertragsbedingungen](https://www.weatherapi.com/terms.aspx) verlangen einen sichtbaren Warnhinweis und begrenzen den Cache auf 60 Minuten für aktuelle Werte und 24 Stunden für Prognosen. Vor Vertrag klären, ob alle drei Clients als ein Dienst gelten.

Unabhängig vom Anbieter Schlüssel in Google Secret Manager, Zugriff über Cloud Run mit Quoten und Kostenüberwachung. Aktualität für Regen und Warnungen unabhängig von langsameren Tageswerten planen. Vor einem Wechsel Ausfall, Offline-Anzeige, DE/EN, Attribution, Datenschutz und Preis je aktivem Ort prüfen.

## Gemeinsame Ausgaben

Keine Splid-Verbindung, keine Partner-API, kein Excel-Import. HomeWally verwaltet Gruppen, Beteiligte, Euro-Ausgaben und Ausgleichszahlungen lokal. Der Vorschlag ist editierbar, löst keine Überweisung aus und wird erst nach Bestätigung gebucht. Kein automatischer Familienabgleich.

Beim Laden alter Daten bleiben Buchungen, frühere Teilnehmende und leere Gruppen erhalten. Eindeutige Gruppen-IDs trennen gleichnamige Gruppen. Ältere Buchungen ohne eindeutige Zuordnung bleiben separat. Beide Einladungscode-Felder entfallen beim Import und in neuen Sicherungen. Bereits exportierte Dateien bleiben vertraulich. Bereits ausgelieferte Versionen und externe Worker-Installationen werden durch die Entfernung im Repository nicht aktualisiert.

## Weitere offene Freigaben

Vor Umsatz Geschäfts- und Händlerdaten, Store-Datenschutz, Steuern, Verbraucherrechte, Rechte an Marken, Spielen und Covern klären. Transitous, BigDataCloud, OSRM-Demoserver, OpenStreetMap-Tiles, Bright Sky/DWD, OpenHolidays, TomTom, Google Routes, Gemini, OpenAI, Demo-Fotos, Schriften, Icons und Wakeword-Modell samt Laufzeit individuell prüfen. Für jedes Angebot Quelle, Datum, kommerziellen Umfang, Datenfluss, Attribution, Quoten, Speicherung und Ausweichlösung festhalten. Sprachkontext enthält derzeit u. a. installierte App-Namen. Daten minimieren und Zustimmung vor Übertragung prüfen. Diese Bestandsaufnahme ist keine abschließende Rechtsprüfung.
