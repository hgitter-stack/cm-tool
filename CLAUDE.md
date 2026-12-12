# cm-tool: Hinweise für Agenten

Aufbau, Ordnerregeln und Design stehen in `README.md`. Halte dich an den Abschnitt **„Bundle-Größe“** dort:

- Shell schlank: `app.ts`, `app.config.ts`, `main.ts` importieren nur, was vor jeder Seite gebraucht wird.
- Features nur lazy (`loadComponent` in `app.routes.ts`).
- Root-Services importieren keinen Feature-Code.
- Dialoge und schwere Teile per `import()` oder `@defer` erst bei Bedarf laden, Typen mit `import type`.
- Vor neuen Abhängigkeiten die Größe prüfen.
- Das Budget in `frontend/angular.json` nur bewusst und in kleinen Schritten anheben.
- Analyse mit `npx ng build --stats-json` (in `frontend/`).

Nach Änderungen müssen `npm test` und `npm run build` in `frontend/` grün sein.
