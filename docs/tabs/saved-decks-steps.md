# Gespeicherte Decks in Schritten

Vorbereitung: Lege `plan.md` als `docs/saved-decks.md` ins Repo. Darauf beziehen sich alle Schritte. Starte jeden Schritt in einer frischen Session (oder nach `/clear`) und committe nach jedem Schritt. Voraussetzung: Design-Schritte 1 bis 3 (App-Shell, Router, Deck-Seite) sind fertig.

---

## Schritt 1: Datenmodell und Speicher

Lies `docs/saved-decks.md` (Abschnitte „Datenmodell“, „Speicherung“, „Wo es in der Struktur lebt“), `docs/design.md`, `README.md` und `src/app`. Setze nur die Datenschicht um: `SavedDeck`-Modell, Mapper-Funktionen (`toSavedDeck`, `toDeck`, `sameCards`, `normalizeTags`), Interface `DeckRepository` mit InjectionToken und eine IndexedDB-Implementierung mit der Bibliothek `idb` (Datenbank `cm-tool`, Store `savedDecks`, Index `updatedAt`). Beim ersten Speichern `navigator.storage.persist()` anfragen. Tests für die Mapper und für das Repository (mit `fake-indexeddb`). Das bestehende `Deck`-Modell bleibt unverändert. Keine UI-Änderungen. `npm test` und `npm run build` müssen grün sein.

## Schritt 2: Store, Suche und Filter

Lies `docs/saved-decks.md`, Abschnitte „Speicherung“ und „Seite Gespeicherte Decks“. Baue den `SavedDecksStore` mit Signals (`decks`, `query`, `selectedTags`, `sort`, abgeleitet `filtered` und `allTags`) und Methoden zum Laden, Speichern, Überschreiben, Duplizieren, Umbenennen, Tags setzen, Löschen und Wiederherstellen (für Rückgängig). Suche (Name und Tags, Teilstring, ohne Groß-/Kleinschreibung), Tag-Filter (UND) und Sortierung (geändert, Name, erstellt) als reine Funktionen in `saved-deck-filter.ts` mit Tests. Noch keine UI.

## Schritt 3: Speichern im Deck-Tab

Lies `docs/saved-decks.md`, Abschnitt „Im Deck-Tab“. Füge in der Kopfzeile der Deck-Seite „Deck speichern“ hinzu und baue den Speichern-Dialog (Name vorbefüllt, Tags als Chips mit Autocomplete aus `allTags`). Wenn das Deck aus einem gespeicherten Deck stammt oder der Name schon existiert, fragt der Dialog zuerst „Überschreiben“ oder „Als neues Deck speichern“. Die Deck-Seite soll ein gespeichertes Deck über `?saved=<id>` laden können und ein „Gespeichert“-Badge zeigen, wenn die Karten unverändert sind (`sameCards`). Bestehende Logik (Parser, Export-Text, Kopieren) bleibt unverändert. Starte `npm start` und prüfe Speichern, erneutes Speichern und Öffnen per URL mit einer Beispiel-.ydk.

## Schritt 4: Seite „Gespeicherte Decks“

Lies `docs/saved-decks.md`, Abschnitt „Seite Gespeicherte Decks“, und `docs/design.md`. Ersetze den Platzhalter unter `/decks` durch die echte, lazy geladene Seite: Kopfzeile mit Suche, Tag-Filter-Chips, Sortierung; kompakte Tabelle mit Cover-Thumbnail (bestehender Bild-Cache), Name, Tags, Anzahlen in Mono, relatives Änderungsdatum und Zeilenmenü (Öffnen, Umbenennen, Tags bearbeiten, Duplizieren, Löschen mit Rückgängig-Snackbar). Klick auf eine Zeile öffnet das Deck im Deck-Tab. Leerzustand und „Keine Treffer“-Zustand. Mobile als zweizeilige Liste mit 44px Touch-Zielen. Aktiviere den Navigationspunkt „Gespeicherte Decks“ in der Sidebar. Prüfe im Browser in beiden Themes und in Mobile-Breite.

## Schritt 5: Export und Import

Lies `docs/saved-decks.md`, Abschnitt „Export/Import“. Schreibe einen Deck-Serializer (.ydk und ydke) in `shared/deck` mit Rundlauf-Tests gegen den bestehenden Parser, und `deck-backup.ts` für JSON-Export/-Import mit Validierung von Format und Version und Merge-Regel (gleiche ID: neueres `updatedAt` gewinnt). In der UI: „Alle exportieren“ (JSON-Download), „Importieren“ (JSON oder eine/mehrere .ydk-Dateien, ungültige Dateien nur zählen) und im Zeilenmenü „Als .ydk herunterladen“ und „ydke-Link kopieren“. Ergebnis als Snackbar „X importiert, Y aktualisiert, Z übersprungen“. Teste Export, Löschen aller Decks und Re-Import im Browser.

## Schritt 6: Feinschliff

Prüfe Tastaturbedienung (Tabelle, Menü, Dialog, Chips), Fokus-Stile, Kontraste in Light und Dark, Verhalten bei vielen Decks (z. B. 200 Test-Decks) und Fehlerfälle (IndexedDB nicht verfügbar, z. B. im privaten Modus: verständliche Meldung statt Absturz). `npm test` und `npm run build` müssen grün sein. Aktualisiere die README-Tabelle „Aufbau“ und liste am Ende alle Entscheidungen auf, die nicht im Plan standen.
