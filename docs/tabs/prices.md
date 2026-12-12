# Preise-Tab: Plan

Stand: 11.12.2026. Gilt für das Angular-Projekt (`frontend/src/app` mit `core/`, `shared/`, `features/`). Noch nicht umgesetzt.

## Entscheidungen aus dem Interview

| Frage | Antwort |
|---|---|
| Hauptzweck | Deckpreis berechnen |
| Welche Karten | Grundsätzlich alle, einzeln an- und abwählbar |
| Preisquelle | Nur Cardmarket, in Euro |
| Abwählen | Von Hand, zusätzlich per Knopf „Was ich habe abwählen“ (Sammlung) |
| Preisverlauf | Jetzt nicht. Später per Backend |
| Umgang mit Auswahl | Nur anzeigen. Knopf „Wants-Liste erstellen“ nur aus den angewählten Karten |

Annahme (nicht gefragt): Der Tab bepreist das Deck, das gerade im Deck-Tab geladen ist. Sobald es gespeicherte Decks gibt, kommt oben eine Deck-Auswahl dazu.

## Zweck

„Was kostet mich dieses Deck, und was muss ich davon noch kaufen?“ Der Tab zeigt Einzelpreise, Zeilensummen und eine große Gesamtsumme der angewählten Karten. Aus der Auswahl lässt sich mit einem Klick eine Cardmarket-Wants-Liste erzeugen.

## Preisquelle und ihre Grenzen

- **Cardmarket-API:** nimmt aktuell keine neuen Anwendungen an ([Cardmarket Help](https://help.cardmarket.com/en/cardmarket-api)). Scraping der Cardmarket-Seiten verstößt gegen deren AGB. Beides fällt weg.
- **YGOPRODeck** ([API-Guide](https://ygoprodeck.com/api-guide/)) liefert in `card_prices[0].cardmarket_price` einen Euro-Preis pro Karte. Das ist der Preis, den wir nutzen.
  - Es ist der **niedrigste Preis über alle Versionen** der Karte. Keine Unterscheidung nach Set, Seltenheit, Sprache oder Zustand. Für Staples mit teuren Prints ist der Wert also eher eine Untergrenze.
  - Kein Verlauf, nur der aktuelle Wert. YGOPRODeck cacht selbst 2 Tage, der Preis kann also bis zu 2 Tage alt sein.
  - Rate-Limit 20 Anfragen/Sekunde, bei Überschreitung 1 Stunde Sperre. YGOPRODeck bittet ausdrücklich darum, Daten lokal zu speichern statt sie ständig neu abzufragen.
  - Preis kommt als String (`"0.25"`). `"0.00"` oder fehlend heißt: kein Preis bekannt.
- **Konsequenz für die UI:** Immer sichtbar dazuschreiben „Günstigste Version laut YGOPRODeck, Stand <Datum>“. Kein Versprechen, dass man zu dem Preis kaufen kann.

## UI

Route `/prices` (Platzhalter existiert schon), Seite in `features/prices/`. Desktop first, dunkles Theme, Gold-Akzent wie in `docs/design.md`.

**Kopfzeile**
- Deckname und Quelle („aus Deck-Tab“). Ohne geladenes Deck: Leerzustand mit Link zum Deck-Tab.
- Große Summe: „87,40 € für 31 von 45 Karten“ (angewählt), darunter klein „gesamtes Deck: 112,90 €“.
- Stand der Preise als Uhrzeit/Datum plus Knopf „Preise aktualisieren“ (ignoriert den lokalen Cache, respektiert das Rate-Limit).

**Werkzeugleiste**
- „Alle anwählen“ / „Alle abwählen“
- „Was ich habe abwählen“: zieht die Anzahl aus der Sammlung ab. Ausgeblendet oder deaktiviert mit Tooltip, solange es den Sammlungs-Tab noch nicht gibt.
- Sortierung: Deck-Reihenfolge / Preis absteigend / Name
- Primärknopf „Wants-Liste erstellen“ (deaktiviert, wenn nichts angewählt)

**Kartenliste**, gruppiert nach Main / Extra / Side (gleiche Panels und Typ-Streifen wie der Deck-Tab, Bereichssumme im Panel-Kopf):
- Checkbox
- Anzahl-Stepper 0 bis Anzahl im Deck (z. B. „2 / 3“). Checkbox aus = 0, Checkbox an = volle Anzahl, Stepper erlaubt Teilmengen.
- Thumbnail, Name (Hover-Vorschau wie im Deck-Tab)
- Einzelpreis, Zeilensumme (Einzelpreis mal gewählte Anzahl), rechtsbündig, Tabellenziffern
- Ohne Preis: „–“ und Hinweis-Icon. Zählt nicht in die Summe. Oben ein Hinweis „3 Karten ohne Preis, Summe ist unvollständig“.
- Optional: kleiner Link-Icon zur Cardmarket-Suche nach dem englischen Namen (nur ein normaler Link, kein Abruf).

**Wants-Liste erstellen**
- Öffnet einen Dialog (oder ein Seitenpanel) mit dem fertigen Text aus dem bestehenden Wants-Export, aber nur mit den angewählten Karten und gewählten Anzahlen. Knopf „Kopieren“, Snackbar „Kopiert“.
- Gleiche Export-Optionen wie im Deck-Tab (die bestehende Komponente wiederverwenden, nicht nachbauen).

## Daten und Modell

**Preis im Kartendienst (`core/cards`)**
- `CardInfo` bekommt `cardmarketPriceEur: number | null` und `priceFetchedAt: string` (ISO). Kommt aus derselben `cardinfo.php?id=…`-Anfrage wie Name, Typ und Bild, also keine zusätzlichen Requests.
- Cache: Name, Typ, Bild wie bisher dauerhaft. Preis mit Ablaufzeit 24 h. Ist der Preis älter, wird er beim Öffnen des Preise-Tabs gebündelt neu geholt (IDs sammeln, kommagetrennt, in Blöcken, nicht pro Karte einzeln).
- Parser: `"0.00"`, leerer String oder fehlend wird zu `null`.
- Hinter einem Interface `PriceSource` (`getPrices(ids): Observable<Map<id, PriceInfo>>`), damit später ein Backend die Quelle ersetzen kann, ohne die UI anzufassen.

**Auswahl (`features/prices`)**
- `PriceSelection = Record<sectionKey, Record<cardId, number>>`: gewählte Anzahl pro Karte und Bereich.
- Wird pro Deck in `core/storage` gespeichert (Schlüssel: Deck-ID, solange es keine gibt ein Hash der Deckliste), damit die Auswahl beim nächsten Öffnen noch da ist.
- Reine Funktionen mit Tests:
  - `initialSelection(deck)`: alles angewählt
  - `applyOwned(selection, owned: (id) => number)`: zieht Besitz ab, nie unter 0, über alle Bereiche hinweg verrechnet (Main zuerst, dann Extra, dann Side)
  - `computeTotals(deck, prices, selection)`: Summe angewählt, Summe gesamt, Summe pro Bereich, Anzahl Karten ohne Preis
  - `selectionToWantsInput(deck, selection)`: Eingabe für den bestehenden Wants-Export
- Geld als Cent-Integer rechnen, erst bei der Anzeige formatieren (`de-DE`, `€`), damit keine Rundungsfehler entstehen.

**Sammlung**
- Der Preise-Tab kennt nur ein schmales Interface, z. B. `OwnedCardsSource { ownedCount(cardId): number; available: boolean }` in `core/`. Bis der Sammlungs-Tab existiert, gibt es eine Stub-Implementierung mit `available = false`. Der Sammlungs-Thread liefert später die echte Implementierung.

## Wo es in der Struktur liegt

```
core/cards/        CardInfo um Preis erweitern, PriceSource-Interface + YGOPRODeck-Implementierung, Preis-Cache mit TTL
core/storage/      Speicherung der Auswahl pro Deck
core/collection/   OwnedCardsSource-Interface + Stub (wird vom Sammlungs-Tab ersetzt)
shared/export/     bestehender Wants-Export, unverändert wiederverwendet
shared/ui/         Geldformat-Pipe (Cent -> "1,25 €"), ggf. Anzahl-Stepper
features/prices/   PricesPage, Kopfzeile, Werkzeugleiste, Kartenliste, Wants-Dialog, price-selection.ts (reine Funktionen) + Tests
```

## Braucht es ein Backend?

**Jetzt nicht.** YGOPRODeck erlaubt CORS-Abfragen direkt aus dem Browser, Cache im Browser reicht für Deckpreise.

**Später ja, für den Preisverlauf.** Vorschlag Kotlin/Spring Boot:
- Täglicher `@Scheduled`-Job holt Preise für alle Karten, die in gespeicherten Decks oder der Sammlung vorkommen (gebündelt, unter dem Rate-Limit), und speichert `PriceSnapshot(cardId, eurCents, fetchedAt)`.
- Endpunkte: `GET /api/prices?ids=…` (aktueller Stand) und `GET /api/prices/history?ids=…&days=90`.
- Das Frontend tauscht nur die `PriceSource`-Implementierung. Danach möglich: „seit letztem Mal +4,20 €“, Verlaufsdiagramm pro Karte und Deck.
- Passt auch zu YGOPRODeck-Bitte, Daten lokal zu speichern.

## Filter für Cardmarket-Links (umgesetzt 11.12.2026)

Wunsch: nach Verkäuferland, Mindestzustand und Sprache filtern. Unsere Preise lassen sich so nicht filtern: YGOPRODeck kennt nur den günstigsten Preis über alle Versionen, die Cardmarket-API nimmt keine neuen Anwendungen an, Scraping verbieten die AGB. Deshalb:

- Oben im Preise-Tab drei Auswahlfelder (Verkäuferland, Mindestzustand, Sprache, jeweils auch „egal“). Gespeichert in localStorage (`cmPriceFilters`), gilt für alle Decks.
- Jede Karte mit bekanntem Namen hat einen Link (neuer Tab) auf die Cardmarket-Suche nach dem englischen Namen, mit den Filtern als URL-Parameter `sellerCountry`, `language`, `minCondition`. Nur ein normaler Link, kein Abruf.
- Die Summe heißt „Richtwert YGOPRODeck“, der Hinweis sagt, dass die Filter nur für die Links gelten.
- Der Wants-Dialog zeigt die gewählten Filter und erklärt, wo man sie nach dem Import auf Cardmarket einstellt (Wants-Liste bearbeiten bzw. Sammelbearbeitung für Sprache und Zustand, Shopping Wizard für Verkäuferländer). Der Import-Text kann Sprache und Zustand nicht mitnehmen: dafür gibt es keine dokumentierte Syntax, er bleibt „Anzahl Name“.
- Code: `features/prices/cardmarket-filters.ts` (Optionen, Prüfen der gespeicherten Werte, Link-Bau) mit Tests.

**Nur TCG-Sprachen (seit 11.12.2026):** Die Sprachauswahl enthält nur Englisch, Deutsch, Französisch, Italienisch, Spanisch und Portugiesisch. Standard ist „Alle TCG-Sprachen“: Dann steht im Link `language=1,3,2,5,4,8`, damit keine japanischen oder koreanischen (OCG-)Angebote erscheinen. Alte gespeicherte Einstellungen mit einer OCG-Sprache werden beim Laden zu „Alle TCG-Sprachen“. Ob Cardmarket mehrere Sprachen per Komma annimmt, ist nicht verifiziert. Falls nicht, wirkt nur die erste oder gar keine. Die Summe (YGOPRODeck) kann OCG nicht ausschließen.

**Nicht verifiziert:** Die IDs für Sprache (1 Englisch, 2 Französisch, 3 Deutsch, …) und Zustand (1 Mint bis 7 Poor) stammen aus der Cardmarket-API-Doku. Dass die Website dieselben Parameter annimmt, ist nur durch Beispiele Dritter belegt. Die Länder-IDs (z. B. 7 = Deutschland) sind nicht belegt. Ob die Suchergebnisseite die Filter an die Produktseite weitergibt, ist ebenfalls offen. Bitte einmal von Hand prüfen und bei Bedarf die IDs in `cardmarket-filters.ts` korrigieren.

## Gespeicherte Decks bepreisen (umgesetzt 11.12.2026)

- Oben im Preise-Tab ein Suchfeld „Deck“ (Autocomplete, `features/prices/components/deck-picker`): „Aktuelles Deck aus Wants-Tab“ plus alle gespeicherten Decks, nach Name sortiert, Suche über Name und Tags (`filterDecks`/`sortDecks` aus `shared/deck`). Daten kommen aus `SavedDecksStore`, umgewandelt mit `toDeck`. Suche und Sortierung des Stores werden nicht verändert, damit die Seite „Gespeicherte Decks“ ihren Filter behält.
- Ohne gespeicherte Decks ist das Feld ausgeblendet. Ohne Deck im Wants-Tab zeigt der Leerzustand das Feld zusätzlich zum Link.
- Ein im Preise-Tab gewähltes gespeichertes Deck ändert das Deck im Wants-Tab nicht. Die Wahl gilt nur, solange die Seite offen ist; beim nächsten Öffnen steht wieder das Deck aus dem Wants-Tab.
- Auswahl-Speicherung: gespeicherte Decks unter `cmPriceSelection:saved:<id>`, auch wenn das Deck im Wants-Tab aus einem gespeicherten geöffnet wurde (`CurrentDeckService.savedId`). Andere Decks weiter unter dem Hash der Kartenliste.

## Nur TCG-legale Karten (umgesetzt 11.12.2026)

- `cardinfo.php` wird jetzt mit `misc=yes` abgefragt (dieselbe gebündelte Anfrage). Geprüft an echten Antworten: `misc_info[0].formats` enthält z. B. `["TCG","OCG",…]`, dazu `tcg_date`/`ocg_date`. Eine reine OCG-Karte hat `formats: ["OCG"]`, kein `tcg_date`, keine `card_sets` und `cardmarket_price: "0.00"`. `banlist_info.ban_tcg` ist z. B. `"Forbidden"`.
- `CardInfo.tcgReleased` (TCG in `formats` oder `tcg_date` vorhanden) und `CardInfo.banTcg`. Alte Cache-Einträge ohne `tcgReleased` werden beim Öffnen des Preise-Tabs einmal nachgeladen.
- Karten mit `tcgReleased === false` zählen nirgends mit (Summen, „X von Y Karten“, „ohne Preis“), sind in der Liste als „nicht im TCG“ markiert, nicht wählbar, ohne Cardmarket-Link und landen nicht in der Wants-Liste. Oben ein Hinweis mit der Anzahl.
- Auf der TCG-Banlist verbotene Karten bekommen das Badge „verboten (TCG)“ und bleiben wählbar.
- **Grenze:** `cardmarket_price` ist ein Wert pro Karte, der günstigste über alle Versionen. Ob Cardmarket-Angebote japanischer oder anderer Nicht-TCG-Prints darin stecken, dokumentiert YGOPRODeck nicht, und pro Print filtern lässt er sich nicht. `card_sets` listet nur TCG-Sets, ihr `set_price` ist aber kein Cardmarket-Euro-Preis (nach unserem Kenntnisstand ein Dollar-Wert, nicht verifiziert). Die Beschriftung des Richtwerts sagt das.

## JP-Prints im Cardmarket-Preis (umgesetzt 11.12.2026)

Belegt: `cardmarket_price` enthält JP-Prints. Beispiel „Squeeze, the New Moon of Raise Moon“: API 0,50 € = DBGV-JP Common, die TCG-Versionen (GLVI) liegen bei 12,93 € bzw. 81,36 €. Preise pro Set in Euro gibt es in der öffentlichen API nicht (`card_sets` nur TCG-Sets, `set_price` fast immer „0“).

Gewählte Lösung (Option B):
- `tcgplayer_price` (US-Dollar, TCGplayer verkauft nur TCG-Prints) kommt aus derselben Anfrage, als `CardInfo.tcgplayerPriceUsd` bzw. `PriceInfo.usd`.
- Verdacht auf JP-Print, wenn der Cardmarket-Preis unter 33 % des umgerechneten TCGplayer-Preises liegt und TCGplayer über 1 $ ist (`JP_SUSPECT_RATIO`, `JP_SUSPECT_MIN_USD` in `price-selection.ts`). Dann zählt in Summen und Sortierung der umgerechnete TCGplayer-Preis. Die Zeile zeigt „vermutlich JP-Print“ und beide Werte, oben steht ein Hinweis mit Anzahl und verwendetem Kurs.
- Kurs: `core/rates/usd-eur-rate.service.ts`, Frankfurter-API (`https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR`, EZB-Referenzkurse, kein Key, CORS offen; die alte Domain frankfurter.app leitet dorthin um). Höchstens einmal pro Tag, in localStorage (`cmUsdEur`) mit Datum. Fällt die API aus: letzter gespeicherter Kurs, sonst fester Ersatzkurs `FALLBACK_USD_EUR` (0,92123, EZB 10.12.2026). Die UI nennt Kurs und Datum.
- Grenzen: Die Schwelle ist eine Faustregel. US- und EU-Preise weichen auch ohne JP-Print ab, es kann also Fehlalarme geben (bei 50 % wurde z. B. „Carol, the Elegance of Raise Moon“ mit 5,00 € gegen 11,18 $ markiert, seit 33 % nicht mehr). Ein JP-Print, der nur wenig billiger ist als der TCG-Print, fällt nicht auf. Ohne TCGplayer-Preis bleibt der Cardmarket-Wert stehen.

## Offene Punkte für später

- Ob Preisverlauf auch pro Deck (Summe über Zeit) gewünscht ist
- Ob irgendwann Preise pro Seltenheit/Set nötig werden (geht nur mit einer anderen Quelle)
