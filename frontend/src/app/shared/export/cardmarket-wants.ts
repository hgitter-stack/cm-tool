import { countCards } from '../deck/deck-count';
import { ExportFormat } from './export-format';

/** "<qty> <English name>" per line, as Cardmarket's wants-list deck import expects. Unknown cards are left out. */
export const cardmarketWants: ExportFormat = {
  id: 'cardmarket-wants',
  label: 'Cardmarket Wants',
  render: ({ deck, sections, merge, nameOf }) => {
    const groups = merge ? [sections.flatMap((s) => deck[s])] : sections.map((s) => deck[s]);
    return groups
      .flatMap((ids) => countCards(ids, nameOf))
      .filter((c) => c.name !== undefined)
      .map((c) => `${c.qty} ${c.name}`)
      .join('\n');
  },
};
