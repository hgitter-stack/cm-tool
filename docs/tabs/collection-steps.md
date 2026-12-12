# Sammlung: Prompts für Claude Code

Vorbereitung: `plan.md` als `docs/tabs/collection.md` ins Repo legen. Jeden Schritt in einer frischen Session (oder nach `/clear`) starten und nach jedem Schritt committen.

---

## Schritt 1: Datenschicht und Abgleich

Lies `docs/tabs/collection.md` (Abschnitte „Datenmodell“, „Abgleich“, „Speicherung“), `README.md` und `frontend/src/app/core`. Setze nur die Datenschicht um:
- `CollectionEntry`-Modell in `core/collection`.
- Im Kartendienst (`core/cards`) eine Zuordnung Artwork-ID -> kanonische ID (`card.id` der API, `card_images[].id` als Artwork-IDs), mit Cache, plus Funktion `canonicalId(id)`.
- Reine Funktionen `missingBySection` und `ownedCountFor` in `core/collection/collection-matching.ts`: Besitz pro kanonischer ID, verteilt über Main, dann Extra, dann Side, nie unter 0. Ausführliche Tests (Alt-Artworks, Karte in mehreren Bereichen, leere Sammlung, mehr Besitz als benötigt).
- Interface `CollectionRepository` mit InjectionToken und `IndexedDbCollectionRepository` mit `idb`: Datenbank `cm-tool`, Store `collection`, keyPath `cardId`. Falls es schon eine DB-Öffnung für gespeicherte Decks gibt, erweitere diese (Version erhöhen, Store im `upgrade` anlegen), sonst lege `core/storage/db.ts` als zentrale Stelle an. Tests mit `fake-indexeddb`.
- `CollectionStore` mit Signals (`entries`, `ownedCounts`, `totalCards`, `distinctCards`) und Methoden `add(id, n = 1)`, `setCount(id, n)`, `remove(id)`. Er implementiert `OwnedCardsSource` aus `core/collection` (falls der Stub vom Preise-Tab existiert, ersetze ihn per Provider). Beim ersten Hinzufügen `navigator.storage.persist()` anfragen.

Keine UI-Änderungen. `npm test` und `npm run build` müssen grün sein.

## Schritt 2: Sammlungs-Seite

Lies `docs/tabs/collection.md` (Abschnitte „UI“ und „Kartensuche“), `docs/design.md` und vorher die aktuellen Regeln unter https://ygoprodeck.com/api-guide/. Baue die Seite unter der bestehenden Route `/sammlung` in `features/collection/`:
- Suchfeld mit `mat-autocomplete` über `cardinfo.php?fname=…` (ab 3 Zeichen, 300 ms Debounce, `switchMap`, max. 20 Treffer, Treffer in den Karten-Cache). Enter/Klick fügt 1 Exemplar hinzu, Fokus bleibt im Feld, Snackbar mit „Rückgängig“.
- Kopfzeile mit Kennzahlen in Mono und Umschalter Liste/Raster (Wahl in localStorage).
- Listenansicht mit der Kartenzeile aus dem Deck-Tab (falls nötig nach `shared/ui` verschieben) plus Stepper und Löschen. Rasteransicht mit Bildern und Anzahl-Badge.
- Textfilter, Typ-Chips, Sortierung. Leerzustand mit Fokus im Suchfeld.

Starte `npm start` und prüfe: 10 Karten hinzufügen, Anzahl ändern, löschen, Rückgängig, Neuladen (Daten bleiben), beide Ansichten, beide Themes.

## Schritt 3: Abgleich im Deck-Tab

Lies `docs/tabs/collection.md`, Abschnitt „Im Deck-Tab“. In `features/wants-list`:
- Besitz-Anzeige „besitz/benötigt“ in Mono rechts in jeder Kartenzeile (über `ownedCountFor`), nur wenn die Sammlung nicht leer ist.
- Schalter „Nur fehlende Karten“ im Export-Panel (Standard aus, Wahl in localStorage), bei leerer Sammlung deaktiviert mit Tooltip. Bei aktivem Schalter bekommt der bestehende Wants-Export das reduzierte Deck aus `missingBySection`. Der Export-Code selbst bleibt unverändert. Darunter „Dir fehlen X von Y Karten“.

Test im Browser: Deck laden, ein paar Karten daraus in die Sammlung legen (auch ein Alt-Artwork), Schalter an/aus, Export-Text vergleichen. `npm test` und `npm run build` müssen grün sein.

## Schritt 4: Sicherung und Feinschliff

- „Sammlung exportieren“ (JSON mit `format`, `version`, `entries`) und „Sammlung importieren“ mit Wahl „Zusammenführen“ (höhere Anzahl gewinnt) oder „Ersetzen“ (mit Bestätigungsdialog). Validierung und Tests in `core/collection/collection-backup.ts`.
- Prüfe Tastaturbedienung (Suche, Stepper, Raster), Fokus-Stile, Kontraste in Light und Dark, Mobile-Layout, Verhalten mit 2.000 Einträgen (Liste flüssig? sonst `cdk-virtual-scroll`), IndexedDB nicht verfügbar (verständliche Meldung statt Absturz).
- README-Tabelle „Aufbau“ aktualisieren. Liste am Ende alle Entscheidungen auf, die nicht im Plan standen.
