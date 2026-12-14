export type DeckSection = 'main' | 'extra' | 'side';

export const DECK_SECTIONS: readonly DeckSection[] = ['main', 'extra', 'side'];

/** A deck as a list of card passcodes (as strings, without leading zeros) per section. */
export interface Deck {
  name: string;
  main: string[];
  extra: string[];
  side: string[];
}

/** Looks up the English card name for a passcode; undefined if unknown. */
export type NameLookup = (id: string) => string | undefined;

/** What we know about one passcode (one artwork). */
export interface CardInfo {
  name: string;
  /** e.g. "Effect Monster", "Spell Card" */
  type: string;
  /** Card frame, e.g. "effect", "xyz_pendulum", "spell" */
  frameType: string;
  /** Full-size and small artwork for this passcode; may be missing. */
  imageUrl?: string;
  imageUrlSmall?: string;
  /** Cheapest Cardmarket price over all printings, in euro; null if YGOPRODeck has none. Missing in caches from before prices. */
  cardmarketPriceEur?: number | null;
  /** TCGplayer price in US dollar (TCG prints only, unlike the Cardmarket value); null if unknown. */
  tcgplayerPriceUsd?: number | null;
  /** ISO time the price was fetched; prices expire after 24 h, the rest never does. */
  priceFetchedAt?: string;
  /** The card's main passcode (API card.id); alternate artworks share it. Missing in caches from before the collection. */
  canonicalId?: string;
  /** German name, known once the card turned up in a German search. Display and search only; exports use name. */
  nameDe?: string;
  /** Released in the TCG (misc_info formats has "TCG" or a tcg_date). false = OCG only. Missing in older caches. */
  tcgReleased?: boolean;
  /** Released in the OCG (misc_info formats has "OCG" or an ocg_date). false with tcgReleased = TCG only. Missing in older caches. */
  ocgReleased?: boolean;
  /** TCG banlist status, e.g. "Forbidden", "Limited", "Semi-Limited"; missing if unrestricted. */
  banTcg?: string;
  /** Effect text as YGOPRODeck sends it; missing in caches from before the card details. */
  desc?: string;
  /** German effect text, known like nameDe once the card turned up in a German search. */
  descDe?: string;
  atk?: number;
  def?: number;
  level?: number;
  linkval?: number;
  scale?: number;
  race?: string;
  attribute?: string;
  archetype?: string;
  /** Link arrows, e.g. "Top", "Bottom-Left". */
  linkmarkers?: string[];
}

export type InfoLookup = (id: string) => CardInfo | undefined;
