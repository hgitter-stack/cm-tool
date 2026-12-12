import { Deck } from './deck.model';

type Cards = Pick<Deck, 'main' | 'extra' | 'side'>;

/** .ydk text, the counterpart of parseYdk. */
export function toYdk(deck: Cards): string {
  return ['#created by cm-tool', '#main', ...deck.main, '#extra', ...deck.extra, '!side', ...deck.side, ''].join('\n');
}

/** ydke:// link, the counterpart of parseYdke. */
export function toYdke(deck: Cards): string {
  return 'ydke://' + [deck.main, deck.extra, deck.side].map(encode).join('!') + '!';
}

function encode(ids: readonly string[]): string {
  let bin = '';
  for (const id of ids) {
    const n = Number(id) >>> 0;
    bin += String.fromCharCode(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
  }
  return btoa(bin);
}
