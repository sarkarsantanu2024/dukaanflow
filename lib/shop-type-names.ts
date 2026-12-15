import type { Locale } from './i18n';
import type { SHOP_TYPES } from './validators';

/**
 * The kinds of shop an owner can pick at /start, in the owner's language.
 *
 * `SHOP_TYPE_LABELS` in validators.ts is the console's English. This is the
 * owner's side: the same eight offered types, named the way a shopkeeper
 * would name their own shop, plus an emoji so the choice can be made by
 * picture as well as by word.
 */
type OfferedType = (typeof SHOP_TYPES)[number];

export const SHOP_TYPE_EMOJI: Record<OfferedType, string> = {
  GROCERY: '🛒',
  RESTAURANT: '🍛',
  SWEET_SHOP: '🍬',
  MEAT_FISH: '🐟',
  STATIONERY: '📚',
  PUJA_FLOWER: '🌼',
  ROLL_MOMO: '🥟',
  HOME_KITCHEN: '🍲',
  OTHER: '🏪',
};

export const SHOP_TYPE_NAMES: Record<Locale, Record<OfferedType, string>> = {
  en: {
    GROCERY: 'Grocery / Kirana',
    RESTAURANT: 'Small restaurant / dhaba',
    SWEET_SHOP: 'Sweet shop',
    MEAT_FISH: 'Meat & fish',
    STATIONERY: 'Stationery & xerox',
    PUJA_FLOWER: 'Flowers & puja items',
    ROLL_MOMO: 'Roll & momo',
    HOME_KITCHEN: 'Home kitchen',
    OTHER: 'Other',
  },
  bn: {
    GROCERY: 'মুদির দোকান',
    RESTAURANT: 'ছোট রেস্টুরেন্ট / ধাবা',
    SWEET_SHOP: 'মিষ্টির দোকান',
    MEAT_FISH: 'মাছ ও মাংস',
    STATIONERY: 'স্টেশনারি ও জেরক্স',
    PUJA_FLOWER: 'ফুল ও পুজোর জিনিস',
    ROLL_MOMO: 'রোল ও মোমো',
    HOME_KITCHEN: 'হোম কিচেন',
    OTHER: 'অন্য দোকান',
  },
  hi: {
    GROCERY: 'किराना दुकान',
    RESTAURANT: 'छोटा रेस्टोरेंट / ढाबा',
    SWEET_SHOP: 'मिठाई की दुकान',
    MEAT_FISH: 'मछली और मांस',
    STATIONERY: 'स्टेशनरी और ज़ेरॉक्स',
    PUJA_FLOWER: 'फूल और पूजा सामग्री',
    ROLL_MOMO: 'रोल और मोमो',
    HOME_KITCHEN: 'होम किचन',
    OTHER: 'अन्य दुकान',
  },
};
