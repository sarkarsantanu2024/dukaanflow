/**
 * The order categories are shown in: what a shop sells most, first.
 *
 * They used to be sorted A to Z, so a grocery opened on "Art & Craft" and
 * "Baby Care" while rice, atta and dal sat a long scroll below. Shoppers and
 * owners both look for staples first. Categories not named here (an owner's own,
 * or a rarer one) follow in A to Z order, after the ranked ones.
 */

const RANK: string[] = [
  // Grocery staples
  'Rice & Atta',
  'Dal & Pulses',
  'Oil & Ghee',
  'Spices',
  'Staples',
  'Dairy',
  'Eggs',
  'Vegetables',
  'Fruits',
  'Tea & Coffee',
  'Snacks',
  'Packaged Food',
  'Beverages',
  'Sweets',
  'Dry Fruits',
  'Frozen Food',
  'Household',
  'Personal Care',
  'Baby Care',
  'Pet Care',
  'Puja Items',
  'Flowers',
  // Food shops
  'Meals',
  'Biryani',
  'Rolls',
  'Momo',
  'Chinese',
  'Chicken',
  'Mutton',
  'Fish',
  'Non-veg',
  // Everything else
  'Stationery',
  'Office',
  'Art & Craft',
  'Electricals',
  'Services',
  'Extras',
];

const POSITION = new Map(RANK.map((name, index) => [name.toLowerCase(), index]));

function rank(category: string): number {
  return POSITION.get(category.trim().toLowerCase()) ?? RANK.length;
}

/** Sort comparator for category names. Blank (no category) goes last. */
export function compareCategories(a: string, b: string): number {
  if (!a !== !b) return a ? -1 : 1;
  return rank(a) - rank(b) || a.localeCompare(b);
}

/**
 * Items in category order, keeping their order inside each category (the
 * database already sorts by name there). A stable sort, so nothing else moves.
 */
export function sortByCategory<T extends { category: string }>(items: T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((x, y) => compareCategories(x.item.category, y.item.category) || x.index - y.index)
    .map(({ item }) => item);
}
