/**
 * Table numbers, for a restaurant's dine-in orders.
 *
 * A QR sticker on each table opens the shop at `/shop/<slug>?table=4`. The
 * customer orders from their seat; the order arrives as "Table 4" with no
 * address, no area and no delivery, and the shop's minimum basket does not
 * apply (one chai at a table is a fine order).
 *
 * The number is free text, kept short and plain: tables are called "4", "12",
 * "A2" or "Roof-3", and anything else in a URL is somebody playing with it.
 */
export const TABLE_NO_PATTERN = /^[A-Za-z0-9-]{1,6}$/;

/** The table from a URL, or null if there is none or it is not a table number. */
export function cleanTableNo(raw: string | string[] | undefined | null): string | null {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
  return TABLE_NO_PATTERN.test(value) ? value.toUpperCase() : null;
}

/** Shop types that seat customers and are offered table QR codes. */
export const SEATED_SHOP_TYPES = ['RESTAURANT', 'ROLL_MOMO'] as const;

export function seatsCustomers(type: string): boolean {
  return (SEATED_SHOP_TYPES as readonly string[]).includes(type);
}

/** The most table codes printed at once. A small restaurant has 4–20 tables. */
export const MAX_TABLES = 40;

/** The web address a table's QR opens. */
export function tableUrl(origin: string, slug: string, tableNo: string): string {
  return `${origin}/shop/${slug}?table=${encodeURIComponent(tableNo)}`;
}
