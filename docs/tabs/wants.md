# Wants-Tab: Blitz und gespeicherte Wants-Listen – Plan

Stand: 11.12.2026. Nur Planung, noch nichts umgesetzt.

## Entscheidungen

| Frage | Entscheidung |
|---|---|
| Blitz-Option | Bleibt unverändert: Deck laden, Liste kopieren, in Cardmarket einfügen |
| Wie entsteht eine Liste? | Beides: aus einem Deck erstellen und danach von Hand Karten ergänzen oder entfernen |
| Wo liegen die Listen? | Im Wants-Tab selbst, zwei Modi oben: „Blitz“ und „Meine Listen“ |
| Karten bekommen | Liste ändert sich nicht automatisch. Einzelne Karten abhaken, dann gesammelt übernehmen |
| Zur Sammlung | Zwei Buttons: „Abgehakte zur Sammlung“ und „Ganze Liste zur Sammlung“ |
| Nach dem Übernehmen | Karten bleiben sichtbar als „erledigt“, fallen aber aus dem Cardmarket-Export |
| Aus Deck erstellen | Auswahl „Nur fehlende Karten“ oder „Ganzes Deck“ (Vorauswahl: fehlende, wenn die Sammlung nicht leer ist) |
| Verbindung zum Deck | Liste merkt sich das Deck, Button „Mit Deck abgleichen“ |
| Ansicht „Meine Listen“ | Zweispaltig: links die Listen, rechts die geöffnete Liste |
| Preise | Erst mal nicht |

## Zweck

Der Blitz-Modus bleibt der schnelle Weg für einmal kopieren und fertig. Dazu kommen Wants-Listen, die im Tool bleiben: man sieht, was noch fehlt, hakt gekaufte Karten ab, übernimmt sie in die Sammlung und exportiert jederzeit die noch offenen Karten für Cardmarket.

## UI

### Modus-Umschalter

- Oben im Wants-Tab ein `mat-button-toggle-group`: **Blitz** | **Meine Listen**. Der Modus steht in der URL (`/deck` bzw. `/deck?mode=lists`, eine Liste direkt über `/deck?list=<id>`).
- **Blitz** ist exakt die heutige Seite (Upload, Kartenansicht mit „2/3“, Export-Panel, „Nur fehlende Karten“, „Deck speichern“).
- Neu im Blitz-Modus: Button **„Als Wants-Liste speichern“** neben „Deck speichern“ (nur bei geladenem Deck).

### Liste aus einem Deck erstellen (Dialog)

- Name (vorbefüllt: Deckname), Auswahl **„Nur fehlende Karten“** / **„Ganzes Deck“** (Radio), Bereiche Main/Extra/Side als Checkboxen (Vorauswahl wie im Export-Panel).
- „Nur fehlende“ ist vorausgewählt, wenn die Sammlung nicht leer ist, sonst deaktiviert mit Hinweis „Deine Sammlung ist leer“.
- Vorschau-Zeile: „Ergibt 14 Karten (23 Exemplare)“.
- Danach öffnet sich die neue Liste unter „Meine Listen“.
- Derselbe Dialog hängt auch am Button „Wants-Liste erstellen“ im Deck-Editor (`/decks/:id`, Tab Gespeicherte Decks). Der Dialog liegt deshalb in `features/common/create-wants-dialog`.
- Ist das Deck noch nicht gespeichert, wird nur der Deckname und die Kartenliste als Quelle gemerkt (siehe Datenmodell), damit „Mit Deck abgleichen“ trotzdem geht.

### Meine Listen (zweispaltig)

- **Links:** Liste der Wants-Listen, je Zeile Name, Fortschritt („5/12 erledigt“ in Mono, dünner Fortschrittsbalken), Quell-Deck klein darunter. Oben „Neue Liste“ (leer, von Hand) und Suchfeld. Abgeschlossene Listen (alles erledigt) rutschen nach unten und sind ausgegraut. Sortierung: zuletzt geändert.
- **Rechts:** die geöffnete Liste.
  - Kopfzeile: Name (inline umbenennen), Quell-Deck als Link (öffnet es im Blitz-Modus bzw. über `?saved=<id>`), Menü: Duplizieren, Löschen (mit Rückgängig-Snackbar).
  - **Karten hinzufügen:** bestehende `CardSearch` (`app-card-search`) aus `features/collection` wiederverwenden (sucht über `CardNameService.search` in `core/cards`). Weil `shared/` laut README nichts aus `core/` importieren darf, an einen gemeinsamen Ort verschieben, der `core` nutzen darf (z. B. `features/common/card-search`, README-Regeln prüfen). Inklusive der dort geplanten Suche nach deutschen und englischen Namen, keine eigene Suche bauen. Karte schon in der Liste: Anzahl +1.
  - **Zeilen:** Checkbox (abhaken), Bild-Thumbnail, Name, Anzahl mit −/+ , Besitz-Hinweis aus der Sammlung („du hast 1“), Entfernen. Bei Anzahl > 1 kann man über das Abhaken hinaus auch nur einen Teil abhaken („2 von 3 bekommen“, kleiner Stepper beim Haken).
  - Erledigte Karten (schon in die Sammlung übernommen): durchgestrichen, Badge „In Sammlung“, am Ende der Liste, Rückgängig über Zeilenmenü „Wieder offen“ (nimmt sie aus der Sammlung wieder raus, nur wenn sie dort noch sind).
  - **Aktionen unten/rechts:** **„Abgehakte zur Sammlung“** (primär, zeigt Anzahl), **„Ganze Liste zur Sammlung“** (alle offenen Karten, mit kurzer Bestätigung „12 Karten zur Sammlung hinzufügen?“), **„Mit Deck abgleichen“** (nur bei Quell-Deck).
  - **Export:** das bestehende Export-Panel mit den **offenen** Karten (nicht abgehakt und nicht erledigt) für Cardmarket. Inputs des Panels bleiben kompatibel, der Preise-Tab nutzt es auch.
- **Mit Deck abgleichen:** rechnet neu, was laut Modus (fehlend oder ganzes Deck) gebraucht wird, und zeigt einen kleinen Dialog: „+3 neu, 2 nicht mehr gebraucht“. Neue Karten werden ergänzt, nicht mehr gebrauchte nur auf Wunsch entfernt. Von Hand ergänzte Karten bleiben immer.
- **Leerzustand:** „Noch keine Wants-Listen“ mit „Aus einem Deck erstellen“ (wechselt in Blitz) und „Leere Liste anlegen“.
- **Zurück-Button:** oben links in der geöffneten Liste die gemeinsame Komponente `features/common/back-link` (wie im Deck-Editor), führt zur Übersicht „Meine Listen“. Auf dem Desktop schließt sie die rechte Spalte, auf Mobile führt sie zurück zur Listen-Übersicht.
- **Mobile:** statt zwei Spalten erst die Listen, Tippen öffnet die Liste mit dem Zurück-Button. Touch-Ziele 44px.

## Datenmodell

```ts
// shared/wants/wants-list.model.ts
export interface WantsListItem {
  cardId: string;        // kanonische Passcode (CardNameService.canonicalId)
  qty: number;           // gewünschte Anzahl, >= 1
  checked: number;       // abgehakt, 0..qty (noch nicht übernommen)
  done: number;          // schon in die Sammlung übernommen, 0..qty
  manual: boolean;       // von Hand ergänzt, beim Abgleich nie entfernen
}

export interface WantsList {
  id: string;            // crypto.randomUUID()
  name: string;
  items: WantsListItem[];
  source?: {
    savedDeckId?: string;      // wenn das Deck gespeichert ist
    deckName: string;
    main: string[]; extra: string[]; side: string[]; // Kartenstand beim Erstellen/letzten Abgleich
    mode: 'missing' | 'all';
    sections: ('main' | 'extra' | 'side')[];
  };
  createdAt: string;
  updatedAt: string;
  schemaVersion: 1;
}
```

- Offen = `qty - checked - done`. Export nimmt `qty - done` minus `checked`, also nur, was noch gekauft werden muss.
- „Abgehakte zur Sammlung“: je Karte `collection.add(cardId, checked)`, dann `done += checked; checked = 0`.
- „Ganze Liste zur Sammlung“: wie oben, aber mit allen offenen Exemplaren.
- „Wieder offen“: `collection.setCount` um `done` verringern (nicht unter 0), `done = 0`.
- Abgleich mit gespeichertem Deck: aktuelle Karten aus `SavedDecksStore`, sonst aus `source.main/extra/side`.

## Speicherung

- Folgt der neuen Speicherschicht aus dem Plan „Daten dauerhaft speichern“ (`tabs/storage/plan.md`): lokaler Node-Server auf `localhost:4300`, Daten als Dateien in `cm-tool/data/`.
- `WantsListRepository` (Interface + InjectionToken, `list`, `get`, `save`, `delete`) mit zwei Varianten, gewählt wie bei Decks und Sammlung automatisch beim Start:
  - **`HttpWantsListRepository`** gegen `/api/wants-lists` (GET alle, GET/PUT/DELETE `/api/wants-lists/:id`), Server schreibt `data/wants-lists.json`, Prüfung eingehender Daten wie bei Decks, Teil von `latest.json` und den Tagessicherungen.
  - **`IndexedDbWantsListRepository`** als Rückfall ohne Server: Object Store **`wantsLists`** (keyPath `id`, Index `updatedAt`), `DB_VERSION` 2 → 3, nur Block `if (oldVersion < 3)` anhängen.
- Server-Seite (Route, Datei, Validierung, Sicherung) mit dem Thread „Keep data after closing the browser“ abstimmen: entweder dort mitbauen oder danach in dessen Muster ergänzen.
- Umzug vorhandener Browserdaten und die Komplett-Sicherung schließen Wants-Listen mit ein.
- `WantsListsStore` mit Signals (`lists`, `selectedId`, `query`, abgeleitet `selected`, `filtered`, Fortschritt je Liste), Änderungen nacheinander wie im `CollectionStore`.
- Reine Funktionen in `shared/wants/`: `fromDeck(deck, owned, mode, sections)`, `openItems`, `progress`, `syncWithDeck(list, deck, owned)`, `applyToCollection(list, which)` – mit Tests.

## Wo es in der Struktur lebt

```
frontend/src/app/
  core/storage/
    db.ts                                  // + wantsLists, DB_VERSION 3 (Rückfall ohne Server)
    http-wants-list-repository.ts          // /api/wants-lists
    wants-list-repository.ts
    indexeddb-wants-list-repository.ts
  core/wants/
    wants-lists.store.ts
  shared/wants/
    wants-list.model.ts
    wants-list.ops.ts                      // fromDeck, syncWithDeck, progress, ...
  features/common/card-search/             // aus features/collection verschoben (shared/ darf core/ nicht importieren)
  features/wants-list/
    wants-list.page.*                      // Modus-Umschalter, Blitz = heutiger Inhalt
    (create-wants-dialog liegt in features/common, auch vom Deck-Editor genutzt)
    components/my-lists/                   // zweispaltige Ansicht, lazy (@defer)
    components/wants-list-detail/
    components/sync-dialog/
```

- Bundle-Regeln aus `README.md`/`CLAUDE.md` beachten: „Meine Listen“ per `@defer` bzw. lazy, keine `MatList`/`MatTooltip` in der Shell.
- Export-Panel (`shared/ui/export-panel`) nur additiv ändern, der Preise-Tab nutzt es.

## Bewusst später

- Preise pro Karte und Summe pro Liste.
- Mehrere Decks zu einer Liste zusammenfassen.
- Bestimmte Editionen, Sprache oder Zustand pro Karte.
