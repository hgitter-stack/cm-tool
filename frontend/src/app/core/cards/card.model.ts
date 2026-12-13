/** The parts of a YGOPRODeck /cardinfo.php card we use. */
export interface ApiCardImage {
  id: number;
  image_url?: string;
  image_url_small?: string;
}

export interface ApiCard {
  id: number;
  /** In the requested language (English without language=). */
  name: string;
  /** English name; only in answers with language=de. */
  name_en?: string;
  type: string;
  frameType: string;
  card_images?: ApiCardImage[];
  /** Lowest price across printings; cardmarket_price is euro as a string, "0.00" if unknown. */
  card_prices?: { cardmarket_price?: string; tcgplayer_price?: string }[];
  /** Only with misc=yes. */
  misc_info?: { formats?: string[]; tcg_date?: string; ocg_date?: string; konami_id?: number }[];
  banlist_info?: { ban_tcg?: string };
  /** Effect or flavour text, in the requested language. */
  desc?: string;
  atk?: number;
  def?: number;
  /** Level, or rank for Xyz monsters. */
  level?: number;
  linkval?: number;
  scale?: number;
  race?: string;
  attribute?: string;
  archetype?: string;
  linkmarkers?: string[];
}

export interface CardInfoResponse {
  data?: ApiCard[];
}
