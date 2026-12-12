# Plan: Tab „Sammlung“

Stand: 11.12.2026. Gilt für das Angular-Projekt (`frontend/src/app` mit `core/`, `shared/`, `features/`). Noch nicht umgesetzt. Im Repo als `docs/tabs/collection.md` ablegen.

## Entscheidungen

| Frage | Entscheidung |
|---|---|
| Wie kommen Karten rein? | Einzeln suchen und hinzufügen |
| Detailgrad | Nur Karte und Anzahl (kein Druck, Zustand, Sprache) |
| Wirkung auf Wants-Liste | Schalter „Nur fehlende Karten“ im Export-Panel |
| Speicherort | Browser (IndexedDB) hinter einem Repository-Interface, später Kotlin/Spring-Backend möglich |
| Karten in mehreren Decks | Jedes Deck wird gegen die ganze Sammlung geprüft, nichts wird „reserviert“ |
| Ansicht | Liste wie im Deck-Tab und Bilder-Raster, umschaltbar |

## Zweck

Ich trage ein, welche Karten ich besitze. Danach zeigt der Deck-Tab, was mir für ein Deck fehlt, und die Wants-Liste kann auf genau diese Karten reduziert werden. Der Preise-Tab nutzt denselben Abgleich („Was ich habe abwählen“).

## UI (Route `/sammlung`, `features/collection/`)

- **Kopfzeile:** Titel „Sammlung“, Kennzahlen in Mono (X verschiedene Karten, Y Karten gesamt), Umschalter Liste/Raster (`mat-button-toggle`, Wahl in localStorage).
- **Hinzufügen:** Suchfeld mit Autocomplete (`mat-autocomplete`) oben. Ab 3 Zeichen, 300 ms Debounce, Treffer mit Thumbnail, Typ-Streifen und Name. Enter oder Klick fügt 1 Exemplar hinzu, erneut hinzufügen erhöht die Anzahl. Fokus bleibt im Feld, damit man schnell viele Karten nacheinander eintippen kann. Snackbar „Ash Blossom & Joyous Spring: jetzt 3×“ mit „Rückgängig“.
- **Filter:** Textfilter über die eigene Sammlung, Filter-Chips nach Kartentyp (Monster, Zauber, Falle, Extra), Sortierung Name / Anzahl / zuletzt hinzugefügt.
- **Listenansicht:** gleiche Kartenzeile wie im Deck-Tab (Typ-Streifen | Thumbnail | Anzahl | Name), rechts ein Stepper (−/+) und ein Löschen-Icon. Anzahl 0 entfernt die Karte (mit Rückgängig). Hover zeigt die große Kartenvorschau.
- **Rasteransicht:** Kartenbilder im Raster (ca. 100–120 px breit), Anzahl als Badge unten rechts, Stepper bei Hover/Fokus. Gleiche Filter und Sortierung.
- **Leerzustand:** kurzer Text „Noch keine Karten. Suche oben nach einer Karte, um sie hinzuzufügen.“, Fokus direkt im Suchfeld.
- **Sicherung:** Menü „⋮“ mit „Sammlung exportieren“ (JSON) und „Sammlung importieren“ (JSON, zusammenführen oder ersetzen). Klein gehalten, schützt vor Datenverlust im Browser.

**Im Deck-Tab (`features/wants-list`)**
- Jede Kartenzeile bekommt rechts eine Besitz-Anzeige in Mono, z. B. „2/3“, grün bei vollständig, gedämpft bei 0. Nur sichtbar, wenn die Sammlung nicht leer ist.
- Export-Panel: Schalter „Nur fehlende Karten“ (`mat-slide-toggle`), Standard aus. Wahl in localStorage. Bei leerer Sammlung deaktiviert mit Tooltip „Deine Sammlung ist leer“. Unter dem Schalter: „Dir fehlen X von Y Karten“.

## Datenmodell

```ts
// core/collection/collection.model.ts
export interface CollectionEntry {
  cardId: string;     // kanonische ID (Haupt-Artwork), siehe unten
  count: number;      // >= 1, Einträge mit 0 werden gelöscht
  addedAt: string;    // ISO
  updatedAt: string;  // ISO
}
```

- Name, Typ und Bild werden **nicht** gespeichert, sondern über den bestehenden Kartendienst (`core/cards`, Cache) aufgelöst.
- **Kanonische ID:** Alternative Artworks haben bei YGOPRODeck eigene IDs (`card_images[].id`), sind aber dieselbe Karte. Der Kartendienst bekommt eine Zuordnung `artworkId -> kanonische ID` (`card.id` der API-Antwort), damit 1× Dark Magician (Alt-Art) im Deck mit Dark Magician in der Sammlung übereinstimmt. Gespeichert und abgeglichen wird immer die kanonische ID.

## Abgleich (wiederverwendbar, auch für den Preise-Tab)

Reine Funktionen in `core/collection/collection-matching.ts`:

```ts
type OwnedCounts = ReadonlyMap<string, number>;         // kanonische ID -> Anzahl

/** Wie viele von jeder Karte fehlen, Besitz wird über Main, dann Extra, dann Side verteilt. */
missingBySection(deck: Deck, owned: OwnedCounts, canonical: (id) => string): Record<SectionKey, string[]>;
ownedCountFor(deck, owned, canonical): Map<string, { needed: number; owned: number }>;
```

- Pro kanonischer ID: benötigt = Vorkommen im Deck, fehlend = max(0, benötigt − besitz).
- Verteilung über die Bereiche in der Reihenfolge Main → Extra → Side (gleiche Regel wie `applyOwned` im Preise-Plan). Beispiel: 3× im Main, 1× im Side, 3 im Besitz → Main fehlt 0, Side fehlt 1.
- Jedes Deck gegen die ganze Sammlung, keine Reservierung zwischen Decks.
- Der Wants-Export in `shared/export` bleibt unverändert. Bei aktivem Schalter bekommt er einfach das reduzierte Deck (`missingBySection`) als Eingabe.

**Schnittstelle für den Preise-Tab:** Der Preise-Plan sieht `OwnedCardsSource { available: boolean; ownedCount(id): number }` in `core/collection` mit Stub vor. Der Sammlungs-Tab liefert die echte Implementierung (`CollectionStore` implementiert das Interface, `available = true` sobald geladen), `ownedCount` löst die ID dabei selbst kanonisch auf.

## Speicherung

- **Interface** `CollectionRepository` mit InjectionToken in `core/storage/`: `getAll()`, `upsert(entry)`, `remove(cardId)`, `replaceAll(entries)`.
- **Jetzt:** `IndexedDbCollectionRepository` mit `idb`, gleiche Datenbank `cm-tool` wie Gespeicherte Decks, neuer Object Store `collection` (keyPath `cardId`). **Achtung:** Beide Features teilen sich die DB, daher eine zentrale DB-Öffnung mit Versionsnummer und `upgrade`-Funktion in `core/storage/db.ts`, die alle Stores anlegt. Wer zuerst baut, legt sie an, der andere erhöht die Version.
- `navigator.storage.persist()` beim ersten Hinzufügen anfragen.
- **Zustand:** `CollectionStore` (Service, `providedIn: 'root'`) hält die Sammlung als Signal `Map<string, CollectionEntry>`, lädt einmal beim Start, schreibt jede Änderung sofort durch. Abgeleitete Signals: `ownedCounts`, `totalCards`, `distinctCards`.
- **Später:** `HttpCollectionRepository` gegen das Backend (`GET/PUT /api/collection`, `PATCH /api/collection/{cardId}`), ohne UI-Änderungen.

## Kartensuche

- YGOPRODeck `cardinfo.php?fname=<text>` (Teilstring-Suche, englische Namen). Ergebnisse auf 20 begrenzen, Treffer gleich in den Karten-Cache schreiben (Name, Typ, Bild, Artwork-IDs).
- Vor dem Bauen die aktuellen Regeln unter https://ygoprodeck.com/api-guide/ lesen (Rate-Limit, Bilder nicht hotlinken). Debounce plus Abbruch alter Anfragen (`switchMap`) halten die Last klein.
- Keine Treffer oder Netzwerkfehler: Hinweis direkt unter dem Feld.

## Wo es in der Struktur lebt

```
core/cards/          Suche nach Name (fname), Artwork-ID -> kanonische ID
core/collection/     collection.model.ts, collection-matching.ts (+ Tests),
                     collection.store.ts (implementiert OwnedCardsSource), collection-backup.ts
core/storage/        db.ts (gemeinsame idb-Öffnung), collection-repository.ts, indexeddb-collection-repository.ts
features/collection/ CollectionPage, CardSearch, CollectionList, CollectionGrid, Filterleiste
features/wants-list/ Besitz-Anzeige pro Zeile, Schalter „Nur fehlende Karten“ im Export-Panel
shared/ui/           Kartenzeile und Anzahl-Stepper gemeinsam für Deck, Sammlung, Preise
```

## Bewusst später

- Ganze Decks oder Listen (CSV, Cardmarket-Export) in die Sammlung importieren.
- Drucke, Seltenheit, Zustand, Sprache.
- Reservierung von Karten für gebaute Decks.
- Sammlungswert (Preise × Anzahl), sobald der Preise-Tab steht.
- Sync über das Backend, mehrere Geräte.
