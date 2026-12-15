import { toAsciiDigits } from '@/lib/digits';
import type { ShopType } from '@prisma/client';
import { z } from 'zod';
import { isStateCode } from './states';
import { TABLE_NO_PATTERN } from './tables';
import { MOST_PER_LINE, QUANTITY_DP, roundQuantity } from './units';

/**
 * The shop types the console offers. Retired values (restaurant, tea stall,
 * bakery, street food, vegetables & fruits, dairy, cosmetics, hardware,
 * garments — 2026-09-28) stay in the database enum but are not offered here.
 */
export const SHOP_TYPES = [
  'GROCERY',
  // Offered again from 2026-12-15 as the small restaurant / dhaba.
  'RESTAURANT',
  'SWEET_SHOP',
  'MEAT_FISH',
  'STATIONERY',
  'PUJA_FLOWER',
  'ROLL_MOMO',
  'HOME_KITCHEN',
  'OTHER',
] as const;

/**
 * A name for every stored type, offered or retired, so a row written under a
 * retired value still reads as something rather than as blank.
 */
export const SHOP_TYPE_LABELS: Record<ShopType, string> = {
  GROCERY: 'Grocery / Kirana',
  SWEET_SHOP: 'Sweet Shop',
  MEAT_FISH: 'Meat & Fish',
  STATIONERY: 'Stationery & Xerox',
  PUJA_FLOWER: 'Flowers & Puja Items',
  ROLL_MOMO: 'Roll & Momo',
  HOME_KITCHEN: 'Home Kitchen',
  RESTAURANT: 'Small Restaurant / Dhaba',
  OTHER: 'Other',
  // Retired 2026-09-28 — not offered in the console.
  TEA_STALL: 'Tea Stall',
  BAKERY: 'Bakery',
  STREET_FOOD: 'Street Food',
  FRUIT_VEG: 'Vegetables & Fruits',
  DAIRY: 'Dairy',
  COSMETICS: 'Cosmetics',
  HARDWARE: 'Hardware',
  GARMENTS: 'Garments',
};

/** Indian mobile: exactly 10 digits starting 6-9. Accepts +91 / 0 prefixes and strips them. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => toAsciiDigits(value).replace(/[\s()-]/g, ''))
  .transform((value) => value.replace(/^(\+?91|0)/, ''))
  .pipe(
    z
      .string()
      .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  );

/**
 * Is this a number `phoneSchema` will accept? Asked on the CLIENT, before a
 * round trip.
 *
 * THE RULE HAS TO BE SHARED OR IT DRIFTS, and it had. Forms tested a phone by
 * counting digits — `phone.replace(/\D/g, '').length < 10` — while the server
 * required a real Indian mobile, ten digits starting 6-9. Every number in
 * between passed the button and failed the save: 1234567890 is exactly ten
 * digits and is not a mobile number, so the owner got a rejection for a field
 * the app had just told them was fine by letting them press the button.
 *
 * Same schema, one source of truth. A client check that disagrees with the
 * server is worse than no client check at all.
 */
export function isValidMobile(value: string): boolean {
  return phoneSchema.safeParse(value).success;
}

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Slug is too short')
  .max(60, 'Slug is too long')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens only');

/**
 * A price in PAISE, 50 paise to ₹1,00,000.
 *
 * Integer paise, not rupees: the client parses what the shopkeeper typed with
 * `parsePaise` and sends the paise figure, so "12.50" arrives here as 1250. The
 * floor is 50 paise rather than a rupee because a kirana really does sell a
 * toffee at fifty paise, and the old whole-rupee rule made that unlistable.
 */
export const priceSchema = z
  .number({ invalid_type_error: 'Price must be a number' })
  .int('Price must be a whole number of paise')
  .min(50, 'Price must be at least 50 paise')
  .max(10_000_000, 'Price looks too large');

/**
 * How much of one item, as a multiple of that item's own unit.
 *
 * NOT an integer any more. A shop that prices poppy seeds at ₹1,500 per kg is
 * quoting a rate, not setting a minimum, and the customer who wants fifty grams
 * of it sends 0.05 — see the note at the head of `lib/units.ts`. The route is
 * what decides whether a given item may be split at all: a packet of biscuits
 * or a plate of chowmein cannot, and only whole numbers are accepted for those.
 *
 * Three decimal places, so a gram of a kilo is expressible and nothing finer
 * can arrive to be rounded away silently. The floor is one thousandth rather
 * than something friendlier because the unit could be "5 kg", where a thousandth
 * is still five grams.
 */
export const quantitySchema = z
  .number({ invalid_type_error: 'Quantity must be a number' })
  .finite('Quantity must be a number')
  .min(0.001, 'Minimum 0.001')
  .max(MOST_PER_LINE, `Maximum ${MOST_PER_LINE} per item`)
  .transform((value) => Math.round(value * 10 ** QUANTITY_DP) / 10 ** QUANTITY_DP);

export const itemNameSchema = z
  .string()
  .trim()
  .min(1, 'Item name is required')
  .max(80, 'Item name is too long');

/** VPA format: handle@bank. Empty string allowed — UPI is optional. */
export const upiSchema = z
  .string()
  .trim()
  .max(80)
  .refine(
    (value) => value === '' || /^[\w.\-]{2,64}@[a-zA-Z]{2,32}$/.test(value),
    'Enter a valid UPI ID like ramu@okaxis',
  );

/** "HH:MM" on a 24-hour clock, or blank for "not said". */
export const clockTimeSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
    'Use a time like 09:30',
  )
  .default('');

/** "YYYY-MM-DD", or blank for "not said". What `<input type="date">` speaks. */
export const calendarDateSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value),
    'Use a date like 2026-08-30',
  )
  .default('');

/**
 * The notice a shopkeeper writes for their own customers, and the days it runs.
 *
 * Deliberately separate from `shopUpdateSchema`, which is the operator's. When
 * a shop opens and closes is set once by the operator and rarely changes; what
 * the shop wants to *tell* its customers this week changes constantly, and is
 * nobody's business but the shopkeeper's.
 *
 * Both dates blank is allowed and means "until I clear it". One date on its own
 * is allowed too — "from Friday" and "until the 14th" are both real notices.
 */
export const shopNoticeSchema = z
  .object({
    noticeText: z.string().trim().max(200, 'Keep the notice short').default(''),
    noticeFrom: calendarDateSchema,
    noticeTo: calendarDateSchema,
  })
  .refine(
    (value) => !value.noticeFrom || !value.noticeTo || value.noticeFrom <= value.noticeTo,
    { message: 'The last day cannot be before the first', path: ['noticeTo'] },
  )
  // Dates without words say nothing to a customer. Clearing the text is how a
  // notice is taken down, so the dates go with it rather than lingering.
  .refine((value) => value.noticeText !== '' || (!value.noticeFrom && !value.noticeTo), {
    message: 'Write the notice, or clear the dates',
    path: ['noticeText'],
  });

/**
 * What a shop charges to send an order out, and the smallest one it will send.
 *
 * The shopkeeper's own, like the notice and unlike the rest of the shop's
 * settings: a delivery charge changes with the price of petrol and with who is
 * free to run the round this week, and routed through the operator it would
 * simply never be changed.
 *
 * PAISE throughout, parsed from what was typed by `parsePaise` on the client.
 * The ceiling is ₹5,000 for the charge and the free-delivery bar, and ₹50,000
 * for the minimum — high enough for a wholesaler, low enough that a slipped
 * decimal point is refused rather than quietly charged to somebody.
 */
export const deliveryTermsSchema = z
  .object({
    deliveryFeePaise: z.number().int().min(0).max(500_000).default(0),
    freeDeliveryAbovePaise: z.number().int().min(0).max(500_000).default(0),
    minOrderPaise: z.number().int().min(0).max(5_000_000).default(0),
  })
  // A bar set below the minimum can never be reached the hard way: every order
  // the shop accepts would already be free, which is a free-delivery shop that
  // thinks it charges. Almost always a typo, so it is refused rather than
  // silently obeyed.
  .refine(
    (value) =>
      value.freeDeliveryAbovePaise === 0 ||
      value.minOrderPaise === 0 ||
      value.freeDeliveryAbovePaise > value.minOrderPaise,
    {
      message: 'Free delivery would apply to every order. Raise it above your minimum.',
      path: ['freeDeliveryAbovePaise'],
    },
  );

/**
 * The two things a shopkeeper decides about trading, rather than about identity.
 *
 * Both are theirs and neither is the operator's: whether the shutter is up this
 * afternoon, and the smallest basket they are willing to pick. Routed through
 * the console they would never be changed, which is the same reasoning that put
 * the notice and the delivery terms on the owner's side.
 *
 * BOTH OPTIONAL, because the two controls sit on one card but save separately —
 * flicking the shutter must not also rewrite a minimum the owner was midway
 * through typing, so each PATCH sends only the field it changed.
 *
 * The ceiling on the minimum is 50. Above that no basket in a kirana would ever
 * qualify and the shop would have silently closed itself to every customer,
 * which is a slipped keypress rather than a decision.
 */
/**
 * The owner's delivery switch and the shop's location, saved separately from
 * the charges so flicking the switch never rewrites a fee mid-edit.
 */
export const deliveryAreaSchema = z
  .object({
    ownerDeliveryOn: z.boolean().optional(),
    shopLat: z.number().min(-90).max(90).optional(),
    shopLng: z.number().min(-180).max(180).optional(),
  })
  .refine((value) => (value.shopLat === undefined) === (value.shopLng === undefined), {
    message: 'Location needs both latitude and longitude',
  });

export const tradingTermsSchema = z.object({
  ownerClosed: z.boolean(),
});

/**
 * A mobile number that may simply not have been given.
 *
 * `phoneSchema` refuses a blank, which is right for a shop's own WhatsApp — a
 * shop with no number cannot take an order. It is wrong for the delivery
 * helper's, which most shops will not have at all.
 */
export const optionalPhoneSchema = z
  .string()
  .trim()
  .transform((value) => toAsciiDigits(value).replace(/[\s()-]/g, ''))
  .transform((value) => value.replace(/^(\+?91|0)/, ''))
  .refine(
    (value) => value === '' || /^[6-9]\d{9}$/.test(value),
    'Enter a valid 10-digit mobile number, or leave it blank',
  )
  .default('');

export const shopCreateSchema = z.object({
  name: z.string().trim().min(2, 'Shop name is required').max(80),
  ownerName: z.string().trim().max(60).default(''),
  // Bengali by default: that is where the shops are, and an owner handed an
  // English app has to find the switch before they can read the screen that
  // holds it.
  locale: z.enum(['en', 'bn', 'hi']).default('bn'),
  slug: slugSchema.optional().or(z.literal('')),
  type: z.enum(SHOP_TYPES),
  phone: phoneSchema,
  /// Whoever runs the deliveries. Optional — most shops have nobody.
  labourPhone: optionalPhoneSchema,
  address: z.string().trim().max(200).default(''),
  /// Collection-only shops turn this off; the storefront then never offers
  /// delivery and the order route refuses it.
  openTime: clockTimeSchema,
  closeTime: clockTimeSchema,
  deliveryEnabled: z.boolean().default(true),
  /// A demonstration shop. Hidden from the console behind a toggle.
  isDemo: z.boolean().default(false),
  /// A code from `lib/states.ts`; blank means nobody has said yet. Occasion
  /// reporting is scoped by state, so a blank shop sees only all-India ones.
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine((value) => value === '' || isStateCode(value), 'Pick a state')
    .default(''),
  upiId: upiSchema.default(''),
  active: z.boolean().default(true),
});
export type ShopCreateInput = z.input<typeof shopCreateSchema>;

export const shopUpdateSchema = shopCreateSchema.partial().extend({
  slug: slugSchema.optional(),

  /**
   * A price agreed with this one shop, instead of one of the four plans.
   *
   * NULLABLE ON PURPOSE, and null is not the same as absent: leaving the field
   * out changes nothing, while sending null is how the console takes a shop OFF
   * a negotiated price and puts it back on the ladder. A schema that could only
   * set a custom price and never clear one would make every special deal
   * permanent.
   *
   * Paise, because a negotiated figure is exactly the kind that turns out to be
   * ₹174.50. Capped at ₹1,00,000/month — far past any real deal, and low enough
   * that a slipped decimal point is refused rather than billed.
   */
  customPricePaise: z.number().int().min(0).max(10_000_000).nullable().optional(),
  customItemLimit: z.number().int().min(1).max(100_000).nullable().optional(),
  customPlanName: z.string().trim().max(40).optional(),
});

/** Optional per-language name. Empty means "fall back to `name`". */
const altNameSchema = z.string().trim().max(80).default('');

export const itemUpsertSchema = z.object({
  name: itemNameSchema,
  nameBn: altNameSchema,
  nameHi: altNameSchema,
  pricePaise: priceSchema,
  /**
   * Did a human choose this price?
   *
   * True by default because the typed form and the bulk paste always carry a
   * deliberate one. The starter catalogue, voice and photo adders send `false`
   * explicitly: those land at a placeholder Re 1, and a placeholder must never
   * put an item on sale.
   */
  priced: z.boolean().default(true),
  unit: z.string().trim().max(24).default(''),
  category: z.string().trim().max(40).default(''),
  inStock: z.boolean().default(true),
  /**
   * How much is on the shelf as the item is created, in multiples of its own
   * unit, or null for "nobody is counting".
   *
   * NULL IS THE DEFAULT AND MUST STAY NULL RATHER THAN ZERO. Most of a kirana's
   * list is never counted — rice comes out of a sack — and an item created with
   * a count of nought would list itself as sold out the moment it was saved,
   * which is the opposite of what adding an item means.
   *
   * The owner types it as "12", "4.5 kg" or "700 g"; `parseStockAmount` on the
   * client turns that into this number against the row's own pack size.
   */
  stockQty: z
    .number()
    .min(0)
    .max(1_000_000)
    .transform(roundQuantity)
    .nullable()
    .default(null),
});

export const itemPatchSchema = z.object({
  id: z.string().uuid('Unknown item'),
  /**
   * Editable for the same reason the unit is: a name arrives from the starter
   * list, the mic or a photographed packet, and any of the three can get it
   * slightly wrong. Until this existed the only way to correct a spelling was
   * to delete the item — which takes its price, its stock count and its place
   * in every report with it.
   */
  name: itemNameSchema.optional(),
  pricePaise: priceSchema.optional(),
  priced: z.boolean().optional(),
  // Editable because the pack size is the shop's own decision: a starter item
  // arrives at "1 kg" and the shop that sells rice by the 5 kg bag must be able
  // to say so. Without this the only fix was deleting the item and re-adding it.
  unit: z.string().trim().max(24).optional(),
  inStock: z.boolean().optional(),
  /**
   * How many are left, or `null` to stop counting this item altogether.
   *
   * Three states, and they are all needed: a number, `null` for "sold loose,
   * nobody counts it", and the field being absent for "this request is about
   * something else". `.nullable().optional()` is what distinguishes the last
   * two — without the `optional`, every re-price would silently wipe the count.
   *
   * The cap is generous rather than tight. A tea stall counts twelve cups; a
   * wholesaler counts four thousand bidis. Neither of them counts a million.
   */
  /**
   * How much is on the shelf, in multiples of the item's own unit. Null means
   * nobody is counting.
   *
   * No longer an integer. A shop's stock is 5.5 kg of rice or 700 g of posto,
   * and rounding that to whole packs made the count a lie about the shelf —
   * see the note on `Item.stockQty`. Rounded to the same 3 dp every quantity
   * in the product is, so a count and an order line can be subtracted from one
   * another without either drifting.
   */
  stockQty: z
    .number()
    .min(0)
    .max(1_000_000)
    .transform(roundQuantity)
    .nullable()
    .optional(),
  category: z.string().trim().max(40).optional(),
  nameBn: altNameSchema.optional(),
  nameHi: altNameSchema.optional(),
  /** When a finished item is back, and what the shop says about it. See `Item.backOn`. */
  backOn: calendarDateSchema.optional(),
  stockNote: z.string().trim().max(140, 'Keep the message short').optional(),
});

/**
 * One item, a chosen handful, or the whole list.
 *
 * Three shapes rather than three endpoints, because they are one act with
 * different sizes. `all` is spelled out as its own flag rather than being
 * inferred from an empty `ids` — "delete the ones I picked", with nothing
 * picked, must never mean "delete everything", and an accidentally empty array
 * is exactly how that would happen.
 */
export const itemDeleteSchema = z.union([
  z.object({ id: z.string().uuid('Unknown item') }),
  z.object({
    ids: z
      .array(z.string().uuid('Unknown item'))
      .min(1, 'Nothing selected')
      // A whole catalogue at once, and no more: the largest plan caps items
      // well below this, so a longer list is a bug or a script.
      .max(2000, 'Too many at once'),
  }),
  z.object({ all: z.literal(true) }),
]);

export const bulkSchema = z.object({
  mode: z.enum(['price', 'stock']),
  text: z.string().min(1, 'Paste at least one line').max(20000),
});

export const orderSchema = z
  .object({
    shopSlug: slugSchema,
    // Every field is now required. A shop that cannot name or find the person
    // who ordered has to ring them to ask, which is the phone call the order
    // was supposed to replace — and the details are typed once per phone, ever.
    customerName: z.string().trim().min(1, 'Please give your name').max(60),
    customerPhone: phoneSchema,
    customerAddress: z.string().trim().max(200).default(''),
    // Required below for everything except a table order — see the refine.
    customerArea: z.string().trim().max(60).default(''),
    orderType: z.enum(['DELIVERY', 'PICKUP']),
    /**
     * The restaurant table this was ordered from, off the table's QR. A table
     * order is eaten here: never a delivery, and nobody is asked for an area.
     * See `lib/tables.ts`.
     */
    tableNo: z
      .string()
      .trim()
      .regex(TABLE_NO_PATTERN, 'Unknown table')
      .transform((value) => value.toUpperCase())
      .optional(),
    items: z
      .array(z.object({ itemId: z.string().uuid(), quantity: quantitySchema }))
      .min(1, 'Add at least one item')
      .max(60, 'Too many items in one order'),
    /**
     * A client-minted UUID that makes this submission idempotent — see the note
     * on `Order.idempotencyKey`. Optional: a non-browser client or an older app
     * may not send one, and an order without a key behaves exactly as before.
     */
    idempotencyKey: z.string().uuid().optional(),
    /** The language the shopper was reading in, so the shop can write back in it. */
    locale: z.enum(['en', 'bn', 'hi']).optional(),
    /** Where the delivery goes, from the customer's phone GPS. Delivery only. */
    deliveryLat: z.number().min(-90).max(90).optional(),
    deliveryLng: z.number().min(-180).max(180).optional(),
  })
  // Only a delivery needs somewhere to be delivered to. Demanding an address
  // from somebody walking in to collect would be asking for nothing.
  .refine((value) => value.orderType !== 'DELIVERY' || value.customerAddress.length > 0, {
    message: 'Where should we deliver it?',
    path: ['customerAddress'],
  })
  .refine((value) => Boolean(value.tableNo) || value.customerArea.length > 0, {
    message: 'Which area are you in?',
    path: ['customerArea'],
  })
  .refine((value) => !value.tableNo || value.orderType === 'PICKUP', {
    message: 'A table order is eaten here, not delivered.',
    path: ['orderType'],
  });

/**
 * A browser's push subscription, as `PushSubscription.toJSON()` hands it over.
 *
 * The endpoint is a URL on the push service — Google's, Mozilla's, Microsoft's
 * — and is restricted to https so a subscription can never be recorded against
 * something we would then post a customer's order to in the clear.
 */
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
];

export function isPushServiceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.port !== '') return false;
    const host = url.hostname.toLowerCase();
    return PUSH_HOSTS.includes(host) || host.endsWith('.notify.windows.com') || host.endsWith('.push.apple.com');
  } catch {
    return false;
  }
}

export const pushSubscribeSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url('That is not a push endpoint')
    .max(600)
    .refine((value) => value.startsWith('https://'), 'Push endpoints must be https')
    // Only the real browser push services. Our server POSTs to this URL, so an
    // open field would let anybody point it at any address on the internet.
    .refine(isPushServiceUrl, 'That is not a push endpoint'),
  keys: z.object({
    p256dh: z.string().trim().min(1).max(200),
    auth: z.string().trim().min(1).max(100),
  }),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().trim().url().max(600),
});

/**
 * Cutting an order down to what the shop actually has.
 *
 * Quantities only, by item id, and only downwards — the server enforces that.
 * An owner may reduce two kilos to one, or drop a line to zero; they may not
 * add to somebody's order on their behalf, which would be the shop deciding
 * what a customer buys.
 */
export const orderReviseSchema = z.object({
  id: z.string().uuid('Unknown order'),
  lines: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        /**
         * Zero removes the line — "we have none of this at all".
         *
         * Fractional for the same reason an order is: an owner with 700 g of
         * posto left, against an order for a kilo, should be able to send the
         * 700 g rather than choose between a kilo and nothing.
         */
        quantity: z
          .number()
          .finite()
          .min(0)
          .max(MOST_PER_LINE)
          .transform((value) => Math.round(value * 10 ** QUANTITY_DP) / 10 ** QUANTITY_DP),
      }),
    )
    .min(1, 'Nothing to change')
    .max(60),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required').max(60),
  password: z.string().min(1, 'Password is required').max(200),
});

/**
 * The Super Admin changing their own sign-in.
 *
 * The current password is required even though the caller is already signed in.
 * A 12-hour session on a laptop somebody walked away from is exactly the
 * situation where an account takeover happens quietly, and re-typing the
 * password is the cheapest way to make sure the person at the keyboard is the
 * person who owns the account.
 *
 * THE RULE WAS SET ON REQUEST (2026-09-10): four characters, at least one
 * letter and at least one number. It was twelve characters before.
 *
 * WHAT THAT LEAVES, WRITTEN DOWN SO NOBODY HAS TO REDERIVE IT. Four characters
 * of letters and digits is on the order of a million combinations, and the only
 * thing standing in front of them is `rateLimit` on the login route — which
 * keeps its counter in ONE serverless instance's memory. Attempts spread across
 * instances walk straight past it. This password opens every shop, every
 * customer's phone number, every ledger, and the queue that issues subscription
 * codes.
 *
 * Compare the four-digit activation codes, which are genuinely safe at that
 * length: each is bound to one payment request, only exists after a human saw
 * the money, is redeemed behind that shop's own PIN session, and counts its
 * attempts in POSTGRES, on the row. Four guards, not one — and the comment on
 * `verifyActivationCode` says to lengthen the code if any of them is removed.
 *
 * So the repair here is not a longer regex. It is to move the login attempt
 * counter into Postgres the same way, at which point a short password is a
 * defensible choice rather than a bet on nobody looking.
 */
export const adminAccountSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(60)
      // Compared case-insensitively at sign-in, so two spellings of one name
      // must never be storable as two different usernames.
      .regex(/^[A-Za-z0-9._@-]+$/, 'Letters, numbers, and . _ - @ only'),
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(4, 'Use at least 4 characters')
      .max(200)
      // Two separate checks rather than one combined regex, so the message can
      // say which half is missing instead of restating the rule at somebody who
      // has already read it once.
      .regex(/[A-Za-z]/, 'Use at least one letter')
      .regex(/[0-9]/, 'Use at least one number'),
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match',
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    path: ['newPassword'],
    message: 'The new password must be different from the current one',
  });

/** The owner's sign-in: one 6-digit PIN, nothing else to remember. */
export const ownerLoginSchema = z.object({
  pin: z
    .string()
    .trim()
    // Phone keyboards and copy-paste both like to add spaces and hyphens.
    .transform((value) => toAsciiDigits(value).replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6-digit PIN')),
});

/** A counter sale rung up by the owner. Prices are re-read server-side. */
export const saleSchema = z.object({
  items: z
    .array(z.object({ itemId: z.string().uuid(), quantity: quantitySchema }))
    .min(1, 'Add at least one item')
    .max(60, 'Too many items in one sale'),
  // KHATA means the goods left on credit: the sale is recorded and the amount
  // is added to that customer's udhaar in the same breath.
  paymentMode: z.enum(['CASH', 'UPI', 'KHATA']).default('CASH'),
  customerPhone: phoneSchema.optional(),
  customerName: z.string().trim().max(60).default(''),
  /** Which para or lane — the same field the khata page collects. */
  customerArea: z.string().trim().max(60).default(''),
});

/** One line of the credit book. */
export const ledgerSchema = z.object({
  customerPhone: phoneSchema,
  customerName: z.string().trim().max(60).default(''),
  /** Which para or lane — free text, to tell two Rekhas apart. */
  customerArea: z.string().trim().max(60).default(''),
  kind: z.enum(['DEBIT', 'CREDIT']),
  /** PAISE. The client parses what was typed with `parsePaise`. */
  amountPaise: z
    .number({ invalid_type_error: 'Enter an amount' })
    .int('Whole paise only')
    .min(1, 'Enter an amount')
    .max(100_000_000, 'That looks too large'),
  note: z.string().trim().max(120).default(''),
  /**
   * How a repayment came in. Only meaningful on a CREDIT, and blank is allowed.
   *
   * It exists for the cash drawer: a repayment is money walking in without
   * being a sale, so a day cannot be reconciled without knowing which
   * repayments were cash. Blank stays legal because the owner must never be
   * blocked from writing down that somebody paid.
   */
  paymentMode: z.enum(['', 'CASH', 'UPI']).default(''),
});

export const ledgerDeleteSchema = z.object({ id: z.string().uuid('Unknown entry') });

/**
 * The day's cash drawer: what it opened with, and what was counted in it.
 *
 * Both are optional, because they are typed at opposite ends of the day — the
 * float before the shutter goes up, the count after it comes down — and a
 * request carrying one must not blank the other.
 */
export const cashDaySchema = z.object({
  /** PAISE. Zero is a real answer: a drawer can genuinely start empty. */
  openingPaise: z
    .number()
    .int('Whole paise only')
    .min(0, 'Cannot be less than zero')
    .max(100_000_000, 'That looks too large')
    .optional(),
  /** PAISE, or null to undo a count that was typed wrong. */
  countedPaise: z
    .number()
    .int('Whole paise only')
    .min(0, 'Cannot be less than zero')
    .max(100_000_000, 'That looks too large')
    .nullable()
    .optional(),
});

/** Turning an order away removes it — see the DELETE handler on the order route. */
export const orderDeleteSchema = z.object({ id: z.string().uuid('Unknown order') });

export const orderStatusSchema = z.object({
  id: z.string().uuid('Unknown order'),
  // THE "READY" STEP IS GONE, BY REQUEST. An order goes from waiting straight
  //    to done, and the customer hears about it from the bill the owner sends. The
  //    database keeps the status so old orders stay valid; one still marked READY
  //    reads as "being prepared" everywhere, and nothing can set it any more.
  status: z.enum(['NEW', 'CONFIRMED', 'COMPLETED', 'CANCELLED']),
  /**
   * Did the money arrive? Only read when completing an order.
   *
   * Defaults to false, and false is the consequential answer: completing an
   * order the customer has not paid for posts the total to their khata. The
   * default is deliberate — an owner who taps past this question has still
   * given goods away, and the debt should exist whether or not they told us.
   */
  paymentReceived: z.boolean().default(false),
  /** How it was paid. Blank while unpaid or not yet completed. */
  paymentMode: z.enum(['', 'CASH', 'UPI']).default(''),
});

/** A calendar day as `YYYY-MM-DD`, which is what a date input sends. */
const daySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');

/**
 * One occasion: a name, and whether it moves.
 *
 * No dates. An occasion is entered once and left alone — "Durga Puja" is one
 * row forever. When it falls is a separate, yearly matter, and for the many
 * occasions that never move it is not a matter at all.
 */
export const occasionSchema = z.object({
  name: z.string().trim().min(2, 'Name the occasion').max(60),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine((value) => value === '' || isStateCode(value), 'Pick a state')
    .default(''),
  /** Both together, or neither: a half-set fixed date could not be resolved. */
  fixedMonth: z.number().int().min(1).max(12).nullable().default(null),
  fixedDay: z.number().int().min(1).max(31).nullable().default(null),
  // A festival is days, not seasons. Sixty days is already generous — Ramzan is
  // thirty — and a longer span would swallow ordinary trade into a festival.
  spanDays: z.number().int().min(1, 'At least one day').max(60, 'At most 60 days').default(1),
  note: z.string().trim().max(200).default(''),
}).refine((value) => (value.fixedMonth === null) === (value.fixedDay === null), {
  message: 'Give both the month and the day, or neither',
  path: ['fixedDay'],
});

export const occasionUpdateSchema = z.object({ id: z.string().uuid('Unknown occasion') });

/** The days one moving occasion fell on, in one year. */
export const occasionDateSchema = z
  .object({
    occasionId: z.string().uuid('Unknown occasion'),
    startsOn: daySchema,
    endsOn: daySchema,
  })
  .refine((value) => value.endsOn >= value.startsOn, {
    message: 'The last day cannot be before the first',
    path: ['endsOn'],
  })
  .refine(
    (value) =>
      (Date.parse(`${value.endsOn}T00:00:00Z`) - Date.parse(`${value.startsOn}T00:00:00Z`)) /
        86_400_000 <=
      60,
    { message: 'An occasion cannot run longer than 60 days', path: ['endsOn'] },
  )
  .refine((value) => value.startsOn.slice(0, 4) === value.endsOn.slice(0, 4), {
    // The year is taken from the start date, so a span crossing new year would
    // be filed under one year and half-lived in another.
    message: 'An occasion cannot cross into the next year',
    path: ['endsOn'],
  });

/** Names picked from the shop-type starter catalogue. */
export const starterSchema = z.object({
  names: z.array(z.string().trim().min(1).max(80)).min(1, 'Pick at least one').max(200),
});

export const subscriptionSchema = z.object({
  /// Only a payment needs it. Corrections, trial days and listing charges never
  /// change the plan, so they must not send one.
  plan: z.enum(['FREE', 'STARTER', 'PRO', 'EX', 'ENTERPRISE']).optional(),
  months: z.number().int().min(1).max(24).default(1),
  /// Set to change plan/state without recording money — corrections and cancellations.
  status: z.enum(['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED']).optional(),
  /**
   * Set to bill the cataloguing service instead of subscription time: how many
   * items the operator listed for this shop. Priced at ₹1 each, no minimum
   * (lib/plans.ts), and recorded as a one-off that buys no period.
   *
   * The server prices it from this count rather than taking an amount, so the
   * console can never record a figure the price list does not agree with.
   */
  listedItems: z.number().int().min(1).max(5000).optional(),
  /**
   * Set to give a shop more free trial, in days, at the owner's request.
   *
   * ADDED TO THE TRIAL, NOT TO PAID TIME, and it records no money — a shop that
   * asks for another week because the son who reads English is away has not
   * bought anything, and a payment row saying otherwise would put a figure in
   * the month's takings that nobody was ever given.
   *
   * Capped at 90 days a time. Beyond that an operator is not extending a trial,
   * they are running a shop for free, and that is a decision that should be
   * made as a custom price rather than by typing a large number into a box.
   */
  trialDays: z.number().int().min(1).max(90).optional(),
  /**
   * Record the one-time shop setup fee (`SETUP_FEE_PAISE`). Priced by the
   * server, like everything else here; recorded once per shop.
   */
  setupFee: z.literal(true).optional(),
  method: z.string().trim().max(20).default('UPI'),
  reference: z.string().trim().max(60).default(''),
  note: z.string().trim().max(200).default(''),
});

/**
 * A resized photo as a data URL. Held in the database rather than a blob store
 * so Halkhata needs no second service; the client resizes before upload and
 * this is the backstop.
 */
export const imageDataSchema = z
  .string()
  .trim()
  .max(400_000, 'Image is too large — please choose a smaller photo')
  .refine(
    (value) => value === '' || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value),
    'That does not look like an image',
  );

export const shopImagesSchema = z.object({
  // The storefront photo was removed in 2026-09. It cost ~100KB of Postgres
  // per shop to say something the shop's own name already said, and the owner's
  // face does the job of "this is the right shop" far better than a picture of
  // a shutter does. `ownerImageData` stays; nothing accepts a storefront one.
  ownerImageData: imageDataSchema.optional(),
  upiQrData: imageDataSchema.optional(),
});

/* ------------------------------------------------------------------ */
/* An owner starting their own shop, and coming back to it by phone   */
/* ------------------------------------------------------------------ */

/** A PIN a stranger would try first. Refused at signup, never at sign-in. */
const OBVIOUS_PINS = new Set(['123456', '654321', '000000', '111111', '121212', '123123', '112233']);

const newPinSchema = z
  .string()
  .trim()
  .transform((value) => toAsciiDigits(value).replace(/[\s-]/g, ''))
  .pipe(
    z
      .string()
      .regex(/^\d{6}$/, 'Enter a 6-digit PIN')
      // Six of one digit, or a run like 123456, is the first thing anybody
      // holding the phone would try.
      .refine((pin) => !OBVIOUS_PINS.has(pin) && !/^(\d)\1{5}$/.test(pin), 'easy'),
  );

/**
 * The whole of signing up: who, which number, a PIN. Everything else is
 * optional and can be filled in later from the Menu or by the Super Admin.
 * The shop's name falls back to the owner's own name, which is what most
 * small shops are called anyway.
 */
export const ownerSignupSchema = z.object({
  ownerName: z.string().trim().min(2, 'name').max(60),
  phone: phoneSchema,
  /** One of the offered kinds. It decides the units and the ready-made items. */
  type: z.enum(SHOP_TYPES, { message: 'type' }),
  pin: newPinSchema,
  shopName: z.string().trim().max(80).default(''),
  ownerImageData: imageDataSchema.default(''),
  locale: z.enum(['en', 'bn', 'hi']).default('bn'),
});
export type OwnerSignupInput = z.input<typeof ownerSignupSchema>;

/** Coming back on a new phone: the number they signed up with, and the PIN. */
export const ownerPhoneLoginSchema = ownerLoginSchema.extend({ phone: phoneSchema });


/* ------------------------------------------------------------------ */
/* Paying the operator                                                 */
/* ------------------------------------------------------------------ */

/** A 10-digit Indian mobile, or blank. The same shape shops and customers use. */
const optionalMobile = z
  .string()
  .trim()
  .refine((value) => value === '' || /^[6-9]\d{9}$/.test(value), 'Enter a 10-digit mobile number');

/** The operator's own payment details, set from the console. */
export const paymentSettingsSchema = z.object({
  upiId: z
    .string()
    .trim()
    .max(80)
    .refine(
      (value) => value === '' || /^[\w.\-]{2,64}@[a-zA-Z]{2,32}$/.test(value),
      'That does not look like a UPI id (name@bank)',
    ),
  payeeName: z.string().trim().max(60).default(''),
  phone: optionalMobile.default(''),
  qrImageData: imageDataSchema.default(''),
  note: z.string().trim().max(300).default(''),
});

/**
 * A shop telling us it has paid.
 *
 * Note what is NOT here: an amount. The server prices the plan and months from
 * `lib/plans.ts`, so a browser cannot name its own figure — a request that
 * carried a price would let anybody buy a year for a rupee and hand the
 * operator a number that looks checked because it came from the system.
 */
export const paymentRequestSchema = z.object({
  plan: z.enum(['FREE', 'STARTER', 'PRO', 'EX', 'ENTERPRISE']),
  months: z.number().int().min(1).max(24),
  payerUpiId: z
    .string()
    .trim()
    .max(80)
    .refine(
      (value) => value === '' || /^[\w.\-]{2,64}@[a-zA-Z]{2,32}$/.test(value),
      'That does not look like a UPI id (name@bank)',
    )
    .default(''),
  payerPhone: optionalMobile.default(''),
  screenshotData: imageDataSchema.default(''),
});

/** The 4 digits the operator sent on WhatsApp. */
export const activationSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Enter the 4-digit code'),
});

/** What the operator does with a request they are looking at. */
export const paymentReviewSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('issue') }),
  z.object({ action: z.literal('reject'), reviewNote: z.string().trim().max(200).default('') }),
]);

/** The operator giving a code to a shop that paid them outside the app. */
export const directCodeSchema = z.object({
  shopSlug: z.string().trim().min(1).max(80),
  // The two periods a shop can buy, the same as the owner's own payment screen.
  months: z.union([z.literal(1), z.literal(12)]),
});

/** Flattens a ZodError into `{ field: message }` for the client. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
