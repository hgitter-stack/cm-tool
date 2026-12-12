# Tab „Gespeicherte Decks“: Plan

Stand: 11.12.2026. Nur Planung, noch nichts umgesetzt.

## Entscheidungen

| Frage | Entscheidung |
|---|---|
| Wie kommt ein Deck in die Liste? | Manuell über einen Button „Deck speichern“ im Deck-Tab |
| Funktionen | Öffnen, umbenennen, löschen, dazu Tags und Suche |
| Speicherort | Browser (IndexedDB), dazu Export/Import als Datei |
| Ansicht | Kompakte Zeilen (Tabelle) |
| Erneut speichern | Dialog fragt: überschreiben oder als neues Deck |
| Tags | Freie Tags mit Autovervollständigung aus bereits benutzten Tags |

## Zweck

Decks, die man öfter braucht, nicht jedes Mal neu als .ydk oder ydke-Link laden müssen. Man speichert ein geladenes Deck mit Namen und Tags, findet es über Suche und Tag-Filter wieder und öffnet es mit einem Klick im Deck-Tab. Sicherung und Umzug auf ein anderes Gerät laufen über eine Exportdatei.

## UI

### Im Deck-Tab (Kopfzeile)

- Neuer Button **„Deck speichern“** neben „Neues Deck“ (nur sichtbar, wenn ein Deck geladen ist).
- **Speichern-Dialog** (`mat-dialog`): Name (vorbefüllt mit Dateiname bzw. Deckname), Tags als `mat-chip-grid` mit Autocomplete aus allen vorhandenen Tags.
- **Erneut speichern:** Wenn das Deck aus „Gespeicherte Decks“ geöffnet wurde oder ein gespeichertes Deck mit gleichem Namen existiert, fragt der Dialog zuerst: **„Überschreiben“** (ersetzt Karten, Name und Tags; `createdAt` bleibt) oder **„Als neues Deck speichern“** (neue ID, Name bekommt „(Kopie)“ vorgeschlagen).
- Ist das geöffnete Deck unverändert gespeichert, zeigt die Kopfzeile ein kleines „Gespeichert“-Badge statt eines aktiven Buttons.

### Seite „Gespeicherte Decks“ (Route `/decks`)

- **Kopfzeile:** Titel, Suchfeld (Name und Tags, Teilstring, ohne Groß-/Kleinschreibung), Tag-Filter als Chips (Mehrfachauswahl, UND-Verknüpfung), Sortierung (zuletzt geändert, Name, Erstellt), rechts „Importieren“ und „Alle exportieren“.
- **Tabelle, eine Zeile pro Deck:** Cover-Thumbnail (erste Karte im Main Deck, gleiche Bild-Cache-Logik wie im Deck-Tab) | Name | Tags als kleine Chips | Main/Extra/Side-Anzahl in Mono (z. B. `40 · 15 · 15`) | „Geändert“ als relatives Datum | Drei-Punkte-Menü.
- **Klick auf Zeile** öffnet das Deck im Deck-Tab (`/deck?saved=<id>`).
- **Zeilenmenü:** Öffnen, Umbenennen, Tags bearbeiten, Duplizieren, Als .ydk herunterladen, ydke-Link kopieren, Löschen.
- **Löschen:** ohne Bestätigungsdialog, aber mit Snackbar „Deck gelöscht“ und **Rückgängig** (ca. 6 s).
- **Leerzustand:** kurzer Text „Noch keine Decks gespeichert“ mit Hinweis auf den Speichern-Button im Deck-Tab und einem Import-Button.
- **Keine Treffer:** „Keine Decks für diese Suche“ mit „Filter zurücksetzen“.
- Mobile: Tabelle wird zur Liste mit zwei Zeilen pro Deck (Name + Tags, darunter Anzahlen + Datum), Menü bleibt, Touch-Ziele 44px.
- Design nach `docs/design.md`: dunkle Flächen, feine Rahmen, Gold nur für Primär-Aktion und aktive Filter.

## Datenmodell

```ts
// shared/deck/saved-deck.model.ts
export interface SavedDeck {
  id: string;            // crypto.randomUUID(), auch später im Backend gültig
  name: string;
  tags: string[];        // normalisiert: getrimmt, Duplikate entfernt (case-insensitive)
  main: string[];        // Karten-IDs wie im bestehenden Deck-Modell, mit Wiederholungen
  extra: string[];
  side: string[];
  coverCardId?: string;  // Standard: erste Karte im Main Deck
  createdAt: string;     // ISO-8601
  updatedAt: string;     // ISO-8601, für spätere Synchronisation
  schemaVersion: 1;
}
```

- Kartennamen, Typen und Bilder werden **nicht** mitgespeichert. Sie kommen wie bisher aus dem Kartendienst-Cache.
- Der bestehende Typ `Deck` bleibt unverändert. Umwandlung über reine Funktionen `toSavedDeck(deck, meta)` und `toDeck(saved)`.
- „Unverändert gespeichert“ = gleiche Karten in gleicher Reihenfolge je Bereich (reine Funktion `sameCards(a, b)`).

## Speicherung

- **IndexedDB** über die kleine Bibliothek `idb`. Datenbank `cm-tool`, Object Store `savedDecks` (keyPath `id`), Index auf `updatedAt`. localStorage ist zu klein und synchron, deshalb nicht dafür.
- Beim ersten Speichern `navigator.storage.persist()` anfragen, damit der Browser die Daten nicht bei Speichermangel löscht.
- **Abstraktion:** Interface `DeckRepository` (`list`, `get`, `save`, `delete`) mit `InjectionToken`. Jetzt nur `IndexedDbDeckRepository`. Später ein `HttpDeckRepository` gegen das Kotlin/Spring-Boot-Backend, ohne UI-Änderungen. Client-seitige UUIDs und `updatedAt` machen den späteren Umzug einfach.
- **Zustand in der UI:** `SavedDecksStore` mit Signals (`decks`, `query`, `selectedTags`, `sort`, abgeleitet `filtered` und `allTags`). Suche, Filter und Sortierung als reine Funktionen in `saved-deck-filter.ts`.

### Export/Import

- **„Alle exportieren“:** eine JSON-Datei `cm-tool-decks-JJJJ-MM-TT.json`:
  `{ "app": "cm-tool", "kind": "saved-decks", "version": 1, "exportedAt": "...", "decks": [SavedDeck, ...] }`
- **Einzeln:** .ydk-Download und ydke-Link pro Deck (Serializer in `shared/deck`, Gegenstück zum bestehenden Parser, mit Rundlauf-Test).
- **„Importieren“** nimmt eine JSON-Sicherung oder eine bzw. mehrere .ydk-Dateien:
  - JSON: Format und Version prüfen. Deck mit gleicher ID vorhanden: das neuere `updatedAt` gewinnt. Danach Snackbar „X importiert, Y aktualisiert, Z übersprungen“.
  - .ydk: jede Datei wird ein neues Deck, Name aus dem Dateinamen, ohne Tags.
  - Ungültige Dateien brechen nichts ab, sondern werden in der Meldung gezählt.

## Wo es in der Struktur lebt

```
frontend/src/app/
  core/storage/
    deck-repository.ts               // Interface + InjectionToken
    indexeddb-deck-repository.ts     // idb-Implementierung
  shared/deck/
    saved-deck.model.ts
    saved-deck.mapper.ts             // toSavedDeck, toDeck, sameCards, normalizeTags
    deck-serializer.ts               // Deck -> .ydk / ydke
    deck-backup.ts                   // JSON-Export/-Import, Validierung, Merge
  features/saved-decks/
    saved-decks.routes.ts            // lazy, ersetzt den Platzhalter unter /decks
    saved-decks.store.ts
    saved-deck-filter.ts             // Suche/Filter/Sortierung, reine Funktionen
    saved-decks-page/                // Seite mit Kopfzeile + Tabelle
    save-deck-dialog/                // wird vom Deck-Tab benutzt
  features/wants-list/               // Deck-Tab: Speichern-Button, Laden über ?saved=<id>
```

Passt die tatsächliche Ordnerstruktur nicht genau, soll der Agent die vorhandenen Konventionen übernehmen.

## Bewusst später

- Backend und Synchronisation zwischen Geräten.
- Kachelansicht, frei wählbare Cover-Karte, Versionen/Vergleich, Ordner.
- Verknüpfung mit „Preise“ (Deckpreis in der Liste) und „Sammlung“ („fehlende Karten“).
