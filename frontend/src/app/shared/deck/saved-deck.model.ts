/** A deck the user saved on purpose. Names, types and images are not stored: they come from the card cache. */
export interface SavedDeck {
  /** crypto.randomUUID(); stays valid when a backend takes over. */
  id: string;
  name: string;
  /** Normalized: trimmed, no case-insensitive duplicates. */
  tags: string[];
  main: string[];
  extra: string[];
  side: string[];
  /** Default: first card of the main deck. */
  coverCardId?: string;
  /** ISO-8601 */
  createdAt: string;
  /** ISO-8601, for later sync */
  updatedAt: string;
  schemaVersion: 1;
}
