import { Routes } from '@angular/router';

const placeholder = () => import('./shared/ui/placeholder-page/placeholder-page').then((m) => m.PlaceholderPage);

/** Also drives the side navigation. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'deck' },
  {
    path: 'deck',
    title: 'Wants',
    data: { icon: 'style' },
    loadComponent: () => import('./features/wants-list/wants-list.page').then((m) => m.WantsListPage),
  },
  {
    path: 'preise',
    title: 'Preise',
    data: { icon: 'euro' },
    loadComponent: () => import('./features/prices/prices.page').then((m) => m.PricesPage),
  },
  {
    path: 'decks',
    title: 'Gespeicherte Decks',
    data: { icon: 'bookmarks', short: 'Decks' },
    loadComponent: () => import('./features/saved-decks/saved-decks.page').then((m) => m.SavedDecksPage),
  },
  // deck editor: no title, so it stays out of the navigation; "Gespeicherte Decks" stays highlighted
  ...['decks/neu', 'decks/:id'].map((path) => ({
    path,
    loadComponent: () => import('./features/saved-decks/deck-editor/deck-editor.page').then((m) => m.DeckEditorPage),
    canDeactivate: [(page: { canLeave(): boolean }) => page.canLeave()],
  })),
  {
    path: 'sammlung',
    title: 'Sammlung',
    data: { icon: 'inventory_2', title: 'Sammlung', short: 'Sammlung' },
    loadComponent: () => import('./features/collection/collection.page').then((m) => m.CollectionPage),
  },
  {
    path: 'testing',
    title: 'Testing',
    data: { icon: 'casino' },
    loadComponent: () => import('./features/testing/testing.page').then((m) => m.TestingPage),
  },
  {
    path: 'rechner',
    title: 'Rechner',
    data: { icon: 'calculate' },
    loadComponent: () => import('./features/calculator/calculator.page').then((m) => m.CalculatorPage),
  },
  // data folder and backups: no title, so it stays out of the navigation; reached from the toolbar
  {
    path: 'daten',
    loadComponent: () => import('./features/data/data.page').then((m) => m.DataPage),
  },
  { path: '**', redirectTo: 'deck' },
];
