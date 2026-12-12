/** One card in the collection. Name, type and image come from the card cache, not from here. */
export interface CollectionEntry {
  /** Canonical passcode (main artwork), see CardNameService.canonicalId. */
  cardId: string;
  /** >= 1; entries that reach 0 are deleted. */
  count: number;
  /** ISO */
  addedAt: string;
  /** ISO */
  updatedAt: string;
}
