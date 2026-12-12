import { Deck, DeckSection, NameLookup } from '../deck/deck.model';

export interface ExportInput {
  deck: Deck;
  /** Sections to include, in output order. */
  sections: readonly DeckSection[];
  /** Merge identical cards across sections into one line. */
  merge: boolean;
  nameOf: NameLookup;
}

/** One export format per file in this folder; render must be a pure function. */
export interface ExportFormat {
  id: string;
  label: string;
  render(input: ExportInput): string;
}
