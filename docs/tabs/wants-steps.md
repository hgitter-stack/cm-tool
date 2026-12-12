# Wants-Listen in Schritten

Vorbereitung: Lege `plan.md` als `docs/tabs/wants.md` ins Projekt. Darauf beziehen sich alle Schritte. Starte jeden Schritt in einer frischen Session (oder nach `/clear`). Vor jedem Schritt eine Sicherung unter `vibe-slob/backups/` anlegen (kein Git).

---

## Schritt 1: Datenmodell und Speicher

Lies `docs/tabs/wants.md` (Abschnitte „Datenmodell“, „Speicherung“, „Wo es in der Struktur lebt“), `README.md`, `CLAUDE.md` und `core/storage`. Lege `WantsList`/`WantsListItem` an, die reinen Funktionen in `shared/wants/wants-list.ops.ts` (`fromDeck`, `openItems`, `progress`, `syncWithDeck`, `applyToCollection`) mit Tests, den Store `wantsLists` in `db.ts` (DB_VERSION 2 → 3, Version 2 vom Sammlungs-Tab nicht anfassen, nur Block `if (oldVersion < 3)` anhängen, bestehender Upgrade-Test bleibt grün) sowie Repository mit HTTP-Variante (`/api/wants-lists`, im Muster der Speicherschicht aus `tabs/storage/plan.md`, inkl. Server-Route, `data/wants-lists.json` und Aufnahme in die Sicherungen) und IndexedDB-Rückfall, beide mit Tests (`fake-indexeddb`). Voraussetzung: die Speicherschicht („Keep data after closing the browser“) ist fertig. Keine UI-Änderungen. `npm test` und `npm run build` müssen grün sein.

## Schritt 2: Store

Baue `WantsListsStore` (Signals wie im Plan) mit Laden, Anlegen, Umbenennen, Duplizieren, Löschen/Wiederherstellen, Karte hinzufügen/entfernen, Anzahl ändern, abhaken, „Abgehakte zur Sammlung“, „Ganze Liste zur Sammlung“, „Wieder offen“ und Abgleich. Änderungen laufen nacheinander (wie `CollectionStore`). Tests. Noch keine UI.

## Schritt 3: Modus-Umschalter und Erstellen aus dem Deck

Füge im Wants-Tab den Umschalter „Blitz“ | „Meine Listen“ ein (Modus in der URL). Der Blitz-Modus bleibt inhaltlich unverändert. Neuer Button „Als Wants-Liste speichern“ mit dem Erstellen-Dialog (in `features/common/create-wants-dialog`, auch an „Wants-Liste erstellen“ im Deck-Editor hängen; deck-list und deck-edit-bar liegen jetzt in `features/common`) (Name, „Nur fehlende“/„Ganzes Deck“, Bereiche, Vorschau). „Meine Listen“ ist hier noch ein einfacher Platzhalter mit den Namen der Listen. Prüfe im Browser mit einer Beispiel-.ydk.

## Schritt 4: Meine Listen (zweispaltig)

Baue die zweispaltige Ansicht lazy: links Listen mit Fortschritt und Suche, rechts die Liste mit Kartensuche (`CardSearch` aus `features/collection` an einen gemeinsamen Ort wie `features/common/card-search` verschieben, nicht nach `shared/`, da `shared/` kein `core/` importieren darf; Sammlung weiter funktionsfähig), Zeilen mit Haken, Anzahl, Besitz-Hinweis, erledigte Karten durchgestrichen am Ende, Aktionen „Abgehakte zur Sammlung“, „Ganze Liste zur Sammlung“, und Export-Panel mit den offenen Karten (Panel nur additiv ändern, der Preise-Tab nutzt es). Leerzustand, Löschen mit Rückgängig, Mobile-Ansicht. Prüfe in beiden Themes und Mobile-Breite.

## Schritt 5: Mit Deck abgleichen

Button „Mit Deck abgleichen“ mit Dialog „+X neu, Y nicht mehr gebraucht“. Neue Karten ergänzen, nicht mehr gebrauchte nur auf Wunsch entfernen, von Hand ergänzte nie. Gespeichertes Deck über `SavedDecksStore`, sonst Kartenstand aus `source`. Prüfe: Deck ändern, neu speichern, abgleichen; Karte in der Sammlung ergänzen, abgleichen.

## Schritt 6: Feinschliff

Kartenvorschau in `deck-list` (und in den Listenzeilen) wie im Sammlungs-Tab: große Vorschau nur beim Hover über das kleine Kartenbild, rechts neben dem Thumbnail, nie über der Sidebar (auch unter ca. 1000 px Breite); Umsetzung aus `features/collection` übernehmen. Tastaturbedienung, Fokus, Kontraste, viele Listen (z. B. 100) und lange Listen (z. B. 150 Karten), Fehlerfall IndexedDB nicht verfügbar. `npm test` und `npm run build` grün, Bundle-Budgets einhalten. Aktualisiere README („Aufbau“) und liste Entscheidungen auf, die nicht im Plan standen.
