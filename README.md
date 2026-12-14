# cm-tool

Liest Yu-Gi-Oh!-Decks (.ydk-Datei oder ydke://-Link) ein, holt die englischen Kartennamen von der YGOPRODeck-API und erzeugt einen Text für Cardmarket-Wants-Listen.

Frontend in Angular (Standalone-Komponenten, Signals, TypeScript strict), dazu ein kleiner lokaler Datenserver in `server/` (reines Node.js, keine Abhängigkeiten). Er liefert die fertige App aus und speichert alle Daten als Dateien in `data/`, damit nichts verloren geht, wenn der Browser geschlossen oder seine Daten gelöscht werden.

## Schnellstart

1. [Node.js](https://nodejs.org) installieren (Version 20 oder neuer, die „LTS“-Version passt).
2. Dieses Repository herunterladen: oben auf GitHub „Code“ → „Download ZIP“ und entpacken, oder `git clone https://github.com/hgitter-stack/cm-tool.git`.
3. Im Terminal in den Ordner wechseln und starten:

```sh
npm start
```

Beim ersten Start werden die Abhängigkeiten installiert und die App gebaut (dauert etwa eine Minute). Danach öffnet sich das Tool im Browser unter http://localhost:4300. Läuft auf macOS, Windows und Linux.

> Dieses Projekt ist ein privates Fan-Tool und steht in keiner Verbindung zu Konami, Cardmarket oder YGOPRODeck. Kartendaten und -bilder kommen von der [YGOPRODeck-API](https://ygoprodeck.com/api-guide/). Yu-Gi-Oh! ist eine Marke von Konami.

Lizenz: [MIT](LICENSE)

## Loslegen (Nutzer)

Voraussetzung: [Node.js](https://nodejs.org) ab Version 20.

```sh
cd cm-tool
npm start        # baut die App beim ersten Mal, startet sie auf http://localhost:4300 und öffnet den Browser
```

- Alle Daten liegen in `cm-tool/data/` (Decks, Sammlung, offenes Deck, Einstellungen). Zum Umziehen den Ordner mitkopieren.
- Automatische Sicherungen in `data/backups/`: `latest.json` nach jeder Änderung, `backup-JJJJ-MM-TT.json` mit dem Stand vom Tagesbeginn (30 Tage aufgehoben), `vor-wiederherstellung-….json` vor jedem Wiederherstellen (die letzten 10).
- In der App über das Disketten-Symbol oben rechts (`/daten`): Speicherort, Komplett-Sicherung herunterladen oder einspielen, automatische Sicherungen wiederherstellen.
- Anderer Port oder Datenordner: `PORT=4400 npm start`, `CM_TOOL_DATA=/pfad npm start`. Nach einem Update baut `npm start` die App selbst neu (oder erzwingen mit `npm start -- --rebuild`).
- Der Server lauscht nur auf `127.0.0.1` und nimmt nur Anfragen an `localhost` an, ist also von außen nicht erreichbar.

## Entwickeln

```sh
cd cm-tool
npm run dev      # Datenserver (nur API, Port 4300) + ng serve mit Live-Reload auf http://localhost:4200
npm test         # Tests des Datenservers (node --test)

cd frontend
npm install
npm start        # nur ng serve; /api geht per proxy.conf.json an Port 4300
npm test         # Vitest
npm run build    # nach frontend/dist/cm-tool
```

Läuft kein Datenserver (z. B. reines `ng serve`), speichert die App wie früher nur im Browser (IndexedDB, localStorage) und zeigt oben rechts ein Warnsymbol.

### Datenserver (`server/`)

| Datei | Inhalt |
|---|---|
| `collections.mjs` | Die gespeicherten Bereiche (`decks`, `collection`, `state`) mit Datei, Schlüsselfeld und Prüfung. **Ein neuer Bereich ist ein Eintrag hier** plus ein Http-Repository im Frontend; Router, Dateien und Sicherungen übernehmen ihn automatisch |
| `store.mjs` | `DataStore`: Daten im Speicher, jede Änderung sofort als Datei (Temp-Datei + Umbenennen), Sicherungen, Format der Komplett-Sicherung (`{ app: 'cm-tool', kind: 'full-backup', version: 1, data: { <bereich>: [...] } }`). Startet nie über einer beschädigten Datei |
| `app.mjs` | HTTP-Handler: `GET /api/health`, `GET/PUT /api/<bereich>`, `GET/PUT/DELETE /api/<bereich>/<id>`, `GET /api/backup`, `POST /api/backup/restore`, `GET /api/backups`, `GET /api/backups/<name>`, `POST /api/backups/<name>/restore`; sonst die gebaute App (unbekannte Routen → `index.html`) |
| `start.mjs`, `dev.mjs` | `npm start` und `npm run dev` |

Ein späteres Online-Backend mit Login (z. B. Spring) bietet dieselben `/api`-Pfade an, das Frontend bleibt gleich.

## Struktur (`frontend/src/app`)

| Ordner | Inhalt | Regel |
|---|---|---|
| `core/` | App-weite Singletons (`providedIn: 'root'`) | dürfen `shared/` nutzen |
| `core/cards/` | `CardNameService`: Name, Typ, frameType, Bild-URLs und Cardmarket-Preis von YGOPRODeck, Cache in localStorage (`cmCardInfo`), höchstens ~13 Anfragen/s. Preise laufen nach 24 h ab und werden gebündelt nachgeladen, der Rest bleibt dauerhaft. `canonicalId(id)` ordnet Alt-Artworks der Haupt-ID zu, `search(text)` sucht per `fname` (max. 20 Treffer, landen im Cache). `PriceSource` (Token `PRICE_SOURCE`) kapselt die Preisquelle | ein Backend ersetzt nur die `PriceSource`-Implementierung |
| `core/deck/` | `CurrentDeckService`: das im Deck-Tab geladene Deck als Signal, damit andere Tabs es sehen; wird in `StorageService` gespeichert (`cmCurrentDeck`) und beim Start wieder geladen, dazu `savedId`: aus welchem gespeicherten Deck es stammt | |
| `core/saved-decks/` | `SavedDecksStore`: gespeicherte Decks als Signals (`decks`, `query`, `selectedTags`, `sort`, abgeleitet `filtered`, `allTags`), Speichern, Überschreiben, Duplizieren, Umbenennen, Tags, Löschen/Wiederherstellen. Schreibt erst ins Repository, dann ins Signal | Plan: `docs/tabs/saved-decks.md` |
| `core/collection/` | `CollectionStore`: Sammlung als Signals (`entries`, `ownedCounts`, `totalCards`, `distinctCards`), `add`/`setCount`/`remove`/`restore`/`replaceAll`, Änderungen nacheinander und sofort ins Repository. Implementiert `OwnedCardsSource` (Token `OWNED_CARDS`, Standard-Factory). Reine Funktionen: `collection-matching.ts` (`missingBySection`, `ownedCountFor`, Besitz Main → Extra → Side), `collection-backup.ts` (JSON-Sicherung, Zusammenführen) | Plan: `docs/tabs/collection.md`. Gespeichert wird immer die kanonische ID |
| `core/images/` | registriert `public/card-image-sw.js`, der Kartenbilder nach dem ersten Laden im Browser speichert | |
| `core/theme/` | `ThemeService`: Dark/Light, gespeichert, setzt `<html data-theme>` | |
| `core/storage/` | Beim Start fragt `storage-init.ts` (`initStorage`, App-Initializer) `/api/health`: Mit Datenserver nutzen alle Repositories `Http…Repository` (`api.ts`) und `StorageService` liest und schreibt über `/api/state` (gebündelt in `state-sync.ts`); beim ersten Start werden Decks, Sammlung, Wants-Listen und Einstellungen dieses Browsers einmal übernommen (`cmBrowserDataMigrated`). Ohne Server: IndexedDB `cm-tool` (`db.ts`, `openCmToolDb()`, Stores `savedDecks`, `collection` und `wantsLists`, Version 3) und localStorage. `StorageModeService` sagt, welcher Fall gilt. `DeckRepository` (Token `DECK_REPOSITORY`), `CollectionRepository` (Token `COLLECTION_REPOSITORY`), `WantsListRepository` (Token `WANTS_LIST_REPOSITORY`, `/api/wants-lists`) | Kartencache (`cmCardInfo`) und Kurs (`cmUsdEur`) bleiben immer im Browser (`LOCAL_ONLY_KEYS`). Weitere Schlüssel: Preis-Auswahl pro Deck (`cmPriceSelection:<Hash>`), gewähltes Deck im Preise-Tab (`cmPricesDeck`), offenes Deck (`cmCurrentDeck`), Ansicht der Sammlung (`cmCollectionView`), „Nur fehlende Karten“ (`cmWantsOnlyMissing`), Theme (`cmTheme`), Filter (`cmPriceFilters`), Sortierung (`cmDeckOrder`). IndexedDB öffnet nur `db.ts` |
| `shared/` | Reiner Code ohne State und ohne Services | importiert nichts aus `core/` oder `features/` |
| `shared/deck/` | `Deck`- und `CardInfo`-Model, Parser für .ydk und ydke, `countCards`, Typ-Zuordnung (`card-type.ts`), Verteilung pro Bereich (`deck-distribution.ts`), `SavedDeck`-Model mit Mapper (`saved-deck.mapper.ts`), Suche/Filter/Sortierung (`saved-deck-filter.ts`), Serializer für .ydk und ydke (`deck-serializer.ts`), JSON-Sicherung mit Merge (`deck-backup.ts`), Anzeige-Sortierung „Deck/Typ/Name“ mit Typ-Gruppen (`deck-sort.ts`), Bearbeiten und Regel-Warnungen (`deck-edit.ts`: hinzufügen, Anzahl, entfernen, verschieben, `validateDeck`) | reine Funktionen |
| `shared/calc/` | Hypergeometrische Rechnung (`hypergeometric.ts`: Verteilung, UND/ODER über Kategorien mit Überschneidung) und Zustand des Rechners mit Prüfung beim Lesen (`calc-state.ts`) | reine Funktionen |
| `shared/export/` | `ExportFormat`-Interface, ein Format pro Datei (`cardmarket-wants.ts`) | neues Format = neue Datei, die `ExportFormat` umsetzt |
| `shared/ui/` | Gemeinsame UI-Bausteine: `placeholder-page` für noch leere Routen, `distribution-bar` (gestapelter Balken mit Legende), `export-panel` (Export-Optionen, Text, Kopieren; genutzt vom Deck-Tab und vom Wants-Dialog im Preise-Tab), `money`-Pipe (Cent → „1,25 €“), `save-deck-dialog` (Name und Tags, fragt bei vorhandenem Deck „Überschreiben“ oder „Als neues Deck“) | ohne State |
| `features/` | Eine Seite pro Ordner, per Lazy Loading in `app.routes.ts` | nutzt `core/` und `shared/`, importiert nie ein anderes Feature |
| `features/prices/` | Route `/preise`: Preise des Decks aus dem Deck-Tab. Kopfzeile mit Summe der angewählten Karten, Werkzeugleiste (alle an/ab, Sammlung abziehen, Sortierung, Wants-Liste), `price-list` mit Checkbox und Anzahl-Stepper pro Karte, `wants-dialog`, Deck-Auswahl über `deck-picker` aus `features/common/`. Reine Logik in `price-selection.ts` (Cent-Integer) | Plan: `docs/tabs/prices.md` |
| `features/wants-list/` | Route `/deck`, oben Umschalter „Blitz“ | „Meine Listen“ (`?ansicht=blitz|listen`). **Meine Listen** (`components/my-lists`, per `@defer`): links gespeicherte Wants-Listen mit Fortschritt und Suche, rechts `wants-list-detail` (`?liste=<id>`): Karten abhaken (auch teilweise), „Abgehakte zur Sammlung“, „Ganze Liste zur Sammlung“, erledigte Karten durchgestrichen mit „Wieder offen“, Karten per `card-search` ergänzen, −/+, „Mit Deck abgleichen“, Export-Panel nur mit offenen Karten. Daten über `core/wants/WantsListsStore`, reine Logik in `shared/wants/wants-list.ops.ts`. Plan: `docs/tabs/wants.md`. **Blitz**: „Als Wants-Liste speichern“ öffnet `create-wants-dialog` (nur fehlende oder ganzes Deck, Bereiche). Leerzustand mit Drop-Zone, danach Kopfzeile, Panels pro Deck-Bereich (`deck-list`, mit Verteilung, Typ-Streifen, Thumbnail, Hover-Vorschau) und Export-Panel rechts (sticky), das auch die Optionen enthält. Meldungen kommen als Snackbar. `save-deck-button` in der Kopfzeile („Deck speichern“ bzw. Badge „Gespeichert“), `?saved=<id>` öffnet ein gespeichertes Deck. Bearbeitet wird nur im Deck-Editor: „Im Editor öffnen“ führt zu `/decks/<id>` (gespeichertes Deck) bzw. `/decks/neu?aus=wants` (geladenes Deck als Vorlage), „Neues Deck erstellen“ im Leerzustand zu `/decks/neu`. Sortierung der Kartenzeilen (Deck, Typ, Name) nur in der Anzeige, gemerkt in localStorage (`cmDeckOrder`); Export und Deck-Reihenfolge bleiben. Ist die Sammlung nicht leer: Besitz „x/y“ pro Zeile und Schalter „Nur fehlende Karten“ (im Export-Panel per `<ng-content>`) | State als Signals in `wants-list.page.ts` |
| `features/common/` | Von mehreren Seiten genutzte Feature-Bausteine: `card-search` (Kartensuche deutsch und englisch, als Autocomplete oder mit Trefferliste, dazu der erweiterte Filter `card-filter-panel`, auch nach Text in der Beschreibung, und die große Karte beim Hover; Sammlung und Deck-Editor), `deck-list` (Panels pro Deck-Bereich als Liste oder Raster, mit Sortierung und optionalem Bearbeiten; Wants-Tab und Deck-Editor), `deck-edit-bar` (Suche zum Hinzufügen; Deck-Editor), `deck-picker` (Deck aus Wants-Tab oder gespeichertes Deck wählen; Preise und Testing) | einzige Ausnahme von „importiert nie ein anderes Feature“; importiert selbst keine Seite |
| `features/collection/` | Route `/sammlung`: Kartensuche mit erweitertem Filter (`card-search` aus `features/common/`), die per Checkbox stattdessen die eigene Sammlung filtert, Kennzahlen, Liste/Raster, Sortierung, Stepper und Löschen mit Rückgängig, Menü mit JSON-Export/-Import (`import-dialog`: Zusammenführen oder Ersetzen). Filterlogik in `collection-filter.ts` | Daten über `CollectionStore` |
| `features/saved-decks/` | Route `/decks`: Suche, Tag-Filter (UND), Sortierung, kompakte Tabelle (auf dem Handy zweizeilige Liste) mit Zeilenmenü, Löschen mit Rückgängig, Import (JSON-Sicherung oder .ydk), „Deck erstellen“ und „Alle exportieren“; im Zeilenmenü Einzel-Export (.ydk, ydke, JSON-Sicherung). Deck-Editor `deck-editor/` unter `/decks/neu` und `/decks/<id>`: Name und Tags, Karten hinzufügen, −/+, Verschieben, Entfernen mit Rückgängig, Regel-Warnungen samt TCG-Banlist (sperren nichts), Speichern; oben das Menü „Exportieren“ mit Einzel-Export und „Wants-Liste erstellen“, rechts die Suchspalte „Karten hinzufügen“ mit erweitertem Filter. Fragt beim Verlassen mit ungespeicherten Änderungen nach (`canDeactivate`, `beforeunload`). Export-Helfer in `deck-export.ts` | Daten über `SavedDecksStore` |
| `features/data/` | Route `/daten` (nicht in der Navigation, Disketten- bzw. Warnsymbol in der Toolbar): Speicherort, Komplett-Sicherung herunterladen/einspielen, automatische Sicherungen herunterladen/wiederherstellen (mit Rückfrage, danach Neuladen). Ohne Datenserver ein Hinweis, wie man das Tool richtig startet | spricht direkt mit `/api` |
| `features/testing/` | Route `/testing`: Testhände. Deck wählen (`deck-picker` aus `features/common/`: Deck aus dem Wants-Tab oder gespeichertes Deck), „Neue Hand“ mischt das Main Deck und zieht 5 Karten, „+1“ zieht eine weitere. Links die übrigen Karten nach Typ mit Thumbnail und Hover-Vorschau. Extra und Side Deck werden nie gezogen. Mischen und Aufteilen in `shared/deck/test-hand.ts` | Daten nur über `SavedDecksStore` und `CurrentDeckService` |
| `features/calculator/` | Route `/rechner`: Starthand-Rechner (hypergeometrisch, exakt). Deck wählen (`deck-picker`) oder ohne Deck mit eigenen Zahlen, Deckgröße und gezogene Karten (1 bis 10, Schnellwahl 5/6). Gruppen (z. B. Starter) per Klick auf Karten des Main Decks oder „Anzahl von Hand“, eine Karte darf in mehreren Gruppen sein. Bedingungen mindestens/höchstens/genau, UND im Block, ODER zwischen Blöcken. Große %-Zahl plus `hit-chart` pro Gruppe (genau 0, 1, 2 … Treffer, ohne Chart-Bibliothek). Rechnung in `shared/calc/` (`hypergeometric.ts`, `calc-state.ts`) | Gruppen und Bedingungen pro Deck über `StorageService` (Schlüssel `cmCalc:saved:<id>`, `cmCalc:<Hash>`, `cmCalc:manual`) |
| `app.ts` | App-Shell: Skip-Link, Toolbar, Seitennavigation (`mat-sidenav`) ab 821 px, darunter Bottom-Nav, Theme-Umschalter | Navigation wird aus `app.routes.ts` gebaut (`title`, `data.icon`, `data.short` für die Bottom-Nav) |

## Design

- Angular Material mit Material-3-Theme in `src/styles.scss`. Standard ist Dark, Light lässt sich umschalten. Primärfarbe Gold (`src/styles/_theme-colors.scss`, erzeugt mit `ng generate @angular/material:theme-color`).
- Eigener Look über `mat.*-overrides` in `styles.scss`: Controls mit 10 px Radius und 44 px Höhe, Karten mit 18 px Radius, Button-Labels in Space Grotesk, Haarlinien statt Flächen bei Toolbar und Navigation. Die Komponenten nutzen nur Tokens, keine festen Farben.
- Eigene Tokens in `src/styles/_tokens.scss` als `--cm-*`: Kartentyp-Farben (teils mit `light-dark()`, damit Synchro-Weiß und Xyz-Schwarz auf beiden Themes sichtbar bleiben), Abstände, Radien, Fokusring, Touch-Größe, Typografie. Material-Tokens heißen `--mat-sys-*`.

### Barrierefreiheit

- Kontraste: Alle Texte erreichen in beiden Themes mindestens 4,5:1 (WCAG AA), gemessen mit axe-core und nachgerechnet. Ausgeblendete Deck-Bereiche blenden nur Bilder ab, nie den Text.
- Fokus: ein einheitlicher 3-px-Ring in Primärfarbe auf allen Bedienelementen (Material zeigt sonst nur eine schwache Fläche). Skip-Link „Zum Inhalt springen“. Nach dem Laden eines Decks springt der Fokus auf den Decknamen, nach „Anderes Deck“ auf „Datei auswählen“.
- Tastatur: Kartenzeilen sind keine Tab-Stopps, damit man vom Kopf direkt zum Export kommt. Die Bildvorschau beim Hover ist nur eine Ergänzung, alles Wichtige steht als Text in der Zeile.
- Mobil (bis 820 px): Bottom-Nav statt Seitenleiste, Export unter der Liste, Touch-Ziele mindestens 44 px (Checkboxen 48 px), Snackbar über der Bottom-Nav.
- `prefers-reduced-motion`: Material schaltet seine Animationen selbst ab. Zusätzlich setzt eine globale Regel alle Übergänge auf null, und die Drop-Zone zoomt nicht mehr.
- Schriften kommen über `@fontsource` (Inter, Space Grotesk, Material Symbols), also ohne Google-CDN.

Routen: `/deck`, `/preise`, `/decks` (Gespeicherte Decks, Editor unter `/decks/neu` und `/decks/<id>`), `/sammlung`, `/testing`, `/rechner`, `/daten` (Daten & Sicherung, nicht in der Navigation).
Tests liegen als `.spec.ts` neben der getesteten Datei.

## Bundle-Größe

Das initiale Bundle (`main.js` + `styles.css`, alles was vor der ersten Seite lädt) hat in `angular.json` ein Budget: Warnung ab 500 kB, Fehler ab 1 MB (Rohgröße, komprimiert etwa ein Viertel). Stand 13.12.2026: 494 kB roh, 118 kB gzip (davon rund 10 kB für die Speicherschicht mit Datenserver).

- **Shell schlank:** `app.ts`, `app.config.ts` und `main.ts` importieren nur, was vor jeder Seite gebraucht wird. Jedes Material-Modul in der Shell landet im initialen Bundle, und alles, was die Tabs aus demselben Modul nutzen, gleich mit.
- **Features nur lazy:** jede Seite per `loadComponent` in `app.routes.ts`, nie statisch importiert.
- **Root-Services importieren keinen Feature-Code** (`providedIn: 'root'` in `core/` zieht nur `shared/` nach).
- **Dialoge und schwere Teile erst bei Bedarf:** per `import()` beim Klick (Beispiel: `save-deck-button.ts`, Import/Export in `saved-decks.page.ts`, Typen nur mit `import type`) oder per `@defer` im Template.
- **Vor neuen Abhängigkeiten** die Größe prüfen und schauen, ob es schon etwas Passendes im Projekt gibt.
- **Budget nur bewusst und in kleinen Schritten anheben**, mit Begründung, nie stillschweigend.
- **Komponenten-CSS:** Warnung ab 5 kB, Fehler ab 8 kB. Am 13.12.2026 von 4 auf 5 kB angehoben, weil `deck-list.css` (Rasteransicht, 5,0 kB) und `collection.page.css` (4,2 kB) darüber liegen; beide laden nur mit ihren Seiten, nicht im initialen Bundle.
- **Analyse:** `npx ng build --stats-json`, dann `dist/cm-tool/browser-stats.json` auf https://esbuild.github.io/analyze/ öffnen und schauen, über welchen Import ein Paket in `main` landet.

## YGOPRODeck-Regeln

Die [API-Regeln](https://ygoprodeck.com/api-guide/) verlangen: höchstens 20 Anfragen pro Sekunde (sonst 1 h Sperre), Daten lokal speichern, jedes Bild nur einmal laden und selbst ablegen statt es dauerhaft zu hotlinken.
Kartendaten bleiben in localStorage. Bilder speichert der Service Worker `card-image-sw.js` dauerhaft in der Cache Storage des Browsers. Ein späteres Backend sollte die Bilder einmal serverseitig ablegen und ausliefern. Dann ändern sich nur die Bild-URLs in `CardNameService`, und der Service Worker kann weg.

## Geplante Erweiterungen und wo sie hingehören

- **Preisverlauf**: Backend mit täglichen Preis-Snapshots, im Frontend nur eine neue `PriceSource` (siehe `docs/tabs/prices.md`).
- **Weitere Exportformate**: neue Datei in `shared/export/`, Auswahl im Export-Panel.
