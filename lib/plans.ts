/**
 * Subscription plans.
 *
 * ONE FLAT PRICE, EVERYTHING INCLUDED (decided 2026-09-27). Halkhata used to
 * charge by catalogue size — Basic 20 items up to Enterprise unlimited — and
 * that stopped fitting the product the day every shop was given the whole
 * ready-made list of 500+ items for free. Handing an owner five hundred items
 * and then charging them for the room to keep them reads as a trap. So there is
 * one standard plan now: unlimited items, every feature, one monthly price
 * that is easy to say out loud in a village.
 *
 * THE CUSTOM PRICE STAYS, and is now the only way a shop pays less. A roadside
 * food counter selling three curries and a roti can be put on ₹99 a month for
 * four items — see `customSpec`, and the custom-price box in the console. An
 * item limit only ever exists on such a deal.
 *
 * The `Plan` enum keeps all five values because they are written into existing
 * shop and payment rows, and renaming or dropping an enum value needs a
 * destructive migration. Every one of them now reads as the same standard plan
 * (see `PLAN_SPECS`), so a shop stored as PRO from the old ladder simply shows
 * the flat plan. New payments are recorded against `STANDARD_PLAN`.
 *
 * Plan prices are whole rupees per month. The listing service below is priced
 * in paise like every other money column here — see lib/money.ts for which unit
 * a given number is in.
 */

export const PLANS = ['FREE', 'STARTER', 'PRO', 'EX', 'ENTERPRISE'] as const;
export type Plan = (typeof PLANS)[number];

export const SUB_STATUSES = ['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED'] as const;
export type SubStatus = (typeof SUB_STATUSES)[number];

export type PlanSpec = {
  id: Plan;
  name: string;
  /** Whole rupees per month. */
  price: number;
  /**
   * Maximum items in the catalogue.
   *
   * Still a real number on the unlimited plan — every allowance check compares
   * against it, and a null would mean teaching each of those to handle "no
   * ceiling" separately. `unlimited` says how to DISPLAY it; the arithmetic is
   * the same everywhere.
   */
  itemLimit: number;
  /** Show "Unlimited items" instead of the number. See `itemLimit`. */
  unlimited?: boolean;
  tagline: string;
  features: string[];
};

/**
 * HOW MANY MONTHS A YEAR COSTS.
 *
 * Ten, not twelve: paying for the year is two months cheaper than paying for it
 * a month at a time.
 *
 * This is not a discount for its own sake, it is the churn fix. Every product a
 * kirana already pays for — Vyapar, myBillBook, Vanij — bills once a year, and
 * we billed twelve times. That is twelve occasions a year for a shopkeeper
 * having a bad month to decide they will restart it later, against one. The
 * discount buys back eleven of those decisions, and two months of revenue is a
 * cheap price for a year of certainty.
 *
 * Priced against the market rather than plucked: ₹199 × 10 is ₹1,990 a year,
 * well under Vanij's ₹2,999 and Vyapar's ₹3,399 while leaving the monthly rate
 * untouched.
 */
export const MONTHS_PER_YEAR_PAID = 10;

/** Whole rupees for a year of a plan, paid up front. */
export function yearPrice(plan: Plan): number {
  return PLAN_SPECS[plan].price * MONTHS_PER_YEAR_PAID;
}

/** What paying yearly saves against twelve monthly payments, in whole rupees. */
export function yearSaving(plan: Plan): number {
  return PLAN_SPECS[plan].price * (12 - MONTHS_PER_YEAR_PAID);
}

/**
 * What a given number of months costs, in whole rupees.
 *
 * Twelve months and up are charged at the yearly rate — a shop buying two years
 * gets the same two-months-free deal twice, and nobody has to remember to apply
 * it. Anything under a year is simply the monthly rate, so no partial discount
 * has to be reasoned about.
 *
 * The remainder past whole years is charged monthly, which is the arithmetic
 * that makes 18 months land between one year and two rather than jumping.
 */
export function priceForMonths(plan: Plan, months: number): number {
  const monthly = PLAN_SPECS[plan].price;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return years * monthly * MONTHS_PER_YEAR_PAID + rest * monthly;
}

/**
 * What a given number of months costs this shop, in paise, when it may have a
 * custom price.
 *
 * A custom price REPLACES the plan's price. Recording a payment used to charge
 * the plan's own price, so a shop that had agreed ₹150 a month was recorded at
 * ₹99 while getting the custom deal's items. The custom rate follows the same
 * rule as the standard one: twelve months cost ten.
 */
export function amountForMonthsPaise(
  plan: Plan,
  months: number,
  customPricePaise?: number | null,
): number {
  if (customPricePaise === null || customPricePaise === undefined) {
    return priceForMonths(plan, months) * 100;
  }
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return years * customPricePaise * MONTHS_PER_YEAR_PAID + rest * customPricePaise;
}

/**
 * WHAT EVERY PLAN INCLUDES, WHICH IS EVERYTHING.
 *
 * The plans used to differ by feature as well as by size — order history on
 * Starter, photos on Pro, priority support on Business. That was the wrong
 * shape for this product. A shopkeeper with thirty items needs the khata and
 * the voice listing exactly as much as one with a thousand does; withholding
 * them does not sell an upgrade, it just makes the cheap plan feel like a
 * crippled demo and gives a shop on Basic a worse reason to stay.
 *
 * There is now one plan and it has all of it, with no item limit either — see
 * the note at the top of this file.
 */
export const EVERY_PLAN_INCLUDES: string[] = [
  'QR shop page and QR code PDF',
  'Voice listing in English, Hindi and Bengali',
  // NOT "orders on WhatsApp". Orders do not arrive on WhatsApp and never
  // have on this product: a customer scans the QR, orders on the shop's own
  // page, and the order lands in the owner's app with a notification. The
  // old line described a competitor's workflow and set up every new shop to
  // sit watching the wrong screen — and to think the app had lost an order
  // when nothing appeared in WhatsApp.
  'Unlimited QR orders, straight into your app',
  'A notification on your phone for every new order',
  'Udhaar khata with WhatsApp reminders',
  'Counter sales and the day’s cash drawer',
  'Order history in the app',
  'Bulk price and stock updates',
  'Storefront and owner photos',
  'Support on WhatsApp',
];

/**
 * How big this plan's catalogue is, in words — "300" or "Unlimited".
 *
 * Exported because four screens show it and every one of them was formatting
 * `itemLimit` itself. On the unlimited plan that number is a sentinel, so a
 * screen doing its own `toLocaleString` prints "1,000,000 items" and makes the
 * top plan look like a joke.
 */
export function planItems(plan: Plan): string {
  const spec = PLAN_SPECS[plan];
  return spec.unlimited ? 'Unlimited' : spec.itemLimit.toLocaleString('en-IN');
}

/** "Up to 4 items", the line a custom deal with an item limit carries. */
function catalogueLine(itemLimit: number): string {
  return `Up to ${itemLimit.toLocaleString('en-IN')} items`;
}

/**
 * A ceiling high enough that no shop reaches it — the standard plan's limit.
 *
 * Still a number rather than null for the reason given on `PlanSpec.itemLimit`:
 * every allowance check compares against it, and `unlimited` says how to show it.
 */
const NO_CEILING = 1_000_000;

/** THE monthly price, in whole rupees. Change it here and every screen follows. */
export const STANDARD_PRICE = 199;

/**
 * The enum value new payments are recorded against.
 *
 * FREE because it is the column's default — every new shop is already stored
 * as FREE — so the standard plan and a brand-new shop agree without a write.
 * The name is historical; nothing is free. What a shopkeeper reads is `name`.
 */
export const STANDARD_PLAN: Plan = 'FREE';

function standardSpec(id: Plan): PlanSpec {
  return {
    id,
    name: 'Standard',
    price: STANDARD_PRICE,
    itemLimit: NO_CEILING,
    unlimited: true,
    tagline: 'Every feature and unlimited items, for any kind of shop.',
    features: ['Unlimited items', ...EVERY_PLAN_INCLUDES],
  };
}

/**
 * Every stored plan value reads as the one standard plan.
 *
 * Kept as a record over all five values rather than one object so that
 * `PLAN_SPECS[shop.plan]` — read all over the app — still works for a shop or a
 * payment row stored under an old ladder value.
 */
export const PLAN_SPECS: Record<Plan, PlanSpec> = {
  FREE: standardSpec('FREE'),
  STARTER: standardSpec('STARTER'),
  PRO: standardSpec('PRO'),
  EX: standardSpec('EX'),
  ENTERPRISE: standardSpec('ENTERPRISE'),
};

/** The plans offered for sale, in order. One. */
export const PLAN_ORDER: Plan[] = [STANDARD_PLAN];

/**
 * What Halkhata charges to catalogue a shop's items for them.
 *
 * This sells against the onboarding failure the console already flags: a shop
 * onboarded, QR printed, and nothing ever listed. The operator does the
 * cataloguing and charges for it — ₹1 an item, and nothing else.
 *
 * NO MINIMUM. There used to be a ₹99 floor, on the argument that a twenty-item
 * job earns less than the phone call that arranges it. True, and beside the
 * point: the twenty-item shop is the one on the cheapest plan, the one most
 * likely to give up during cataloguing, and the one for whom "₹99 to list your
 * twenty things" reads as a penalty for being small. One rupee an item is a
 * price a shopkeeper can do in their head and check against the shelf. Losing a
 * few rupees on the smallest jobs is cheaper than losing the shop.
 */
export const LISTING_PAISE_PER_ITEM = 100;

/**
 * What it costs to have us fill a plan's catalogue, in paise.
 *
 * Shown on each plan so the shopkeeper can see the whole job priced, not just
 * the software. "Up to 300 items" is an allowance; "we will list all 300 for
 * ₹300" is an offer — and cataloguing is the step at which shops give up, so it
 * is the one worth pricing in front of them.
 *
 * Unlimited plans have no item count to quote against, so they get null and the
 * page says to ask instead — which, with one unlimited plan, is always.
 */
export function planListingPaise(plan: Plan): number | null {
  const spec = PLAN_SPECS[plan];
  return spec.unlimited ? null : listingChargePaise(spec.itemLimit);
}

/**
 * THE ONE-TIME SHOP SETUP FEE, in paise: ₹499, for every kind of shop
 * (decided 2026-09-28 by the owner).
 *
 * It pays for the work of starting a shop: the operator creates it, adds its
 * items from the ready-made list (a super-admin-only tool since the same day),
 * sends the owner the QR code as a PDF — shop name, number and owner photo on
 * it — and helps the owner sign in. Charged once per shop,
 * recorded as a Payment of kind SETUP, and it buys no subscription time — the
 * console refuses a second one for the same shop.
 */
export const SETUP_FEE_PAISE = 49_900;

/** What listing `items` items costs, in paise. */
export function listingChargePaise(items: number): number {
  const counted = Math.max(0, Math.trunc(items));
  return counted * LISTING_PAISE_PER_ITEM;
}

/**
 * Free days when a shop is created, so onboarding is never blocked: three
 * months, the same for every shop, whether the console made it or the owner
 * signed up at /start. The home page promises "3 months free", so both doors
 * must give it.
 *
 * The trial grants the standard plan — unlimited, like everything now. A shop
 * being evaluated must never hit a catalogue limit while deciding whether to
 * buy, and that includes one whose custom deal will cap it afterwards.
 */
export const TRIAL_DAYS = 90;
export const TRIAL_MONTHS = 3;
export const TRIAL_PLAN: Plan = STANDARD_PLAN;

/**
 * Free days for a shop its owner opened by themselves at /start. Kept as its
 * own name so the signup route reads plainly; it equals TRIAL_DAYS. The
 * activation code (`lib/activation-code.ts`) takes over after that.
 */
export const SIGNUP_TRIAL_DAYS = TRIAL_DAYS;

/**
 * Days after a period ends before item editing stops. A shop whose payment is
 * a few days late should not lose the ability to fix a price.
 */
export const GRACE_DAYS = 7;

/**
 * Days a shop may go unpaid before its storefront is taken offline.
 *
 * THIRTY, cut from ninety at the product owner's instruction.
 *
 * Ninety was chosen to protect the shopkeeper: taking a page down costs real
 * orders from customers who did nothing wrong, so it was made the last step and
 * a distant one. What it protected in practice was a shop trading for three
 * months on a subscription it had stopped paying, which is not a grace period,
 * it is a free tier nobody agreed to — and a lever that arrives three months
 * late is not a lever.
 *
 * A month is still a month. The owner is warned before the period ends, loses
 * editing after `GRACE_DAYS`, and has the rest of the thirty days to pay while
 * the shop goes on trading. After that the page goes to the closed screen and
 * no customer can see or order an item — and it reopens the instant a payment
 * is recorded, because nothing here is a deletion.
 *
 * The clock runs from the end of the last paid period — or from the end of the
 * trial for a shop that never paid at all.
 */
export const AUTO_PAUSE_DAYS = 30;

export type ShopBilling = {
  plan: Plan;
  subscriptionStatus: SubStatus;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  /**
   * A price agreed with this one shop, overriding the ladder. See the columns
   * on `Shop`. Optional so every existing caller keeps compiling and simply
   * gets the standard plan, which is what it had before.
   */
  customPricePaise?: number | null;
  customItemLimit?: number | null;
  customPlanName?: string | null;
};

/**
 * The shop's own plan, when one has been negotiated.
 *
 * Built as a `PlanSpec` rather than as a fifth thing for the rest of the app to
 * handle: every screen already knows how to render a plan's name, price, limit
 * and feature list, and a custom deal is not a different KIND of plan — it is
 * the same plan shape with different numbers in it. Returning null when there
 * is no custom price is what keeps this invisible to every shop without one.
 *
 * It carries the same feature list as everything else, because every plan
 * includes everything — see `EVERY_PLAN_INCLUDES`.
 */
export function customSpec(shop: ShopBilling, fallback: PlanSpec): PlanSpec | null {
  if (shop.customPricePaise === null || shop.customPricePaise === undefined) return null;

  // A deal with no item limit keeps the standard plan's: unlimited. A limit is
  // only ever part of a deal that asked for one — "₹99 for four items".
  const limited = shop.customItemLimit !== null && shop.customItemLimit !== undefined;
  const itemLimit = limited ? shop.customItemLimit! : fallback.itemLimit;
  return {
    id: fallback.id,
    name: shop.customPlanName?.trim() || fallback.name,
    // Whole rupees, to match `PlanSpec.price`. The paise figure is what is
    // charged and what the console edits; this is only what gets displayed.
    price: Math.round(shop.customPricePaise / 100),
    itemLimit,
    unlimited: limited ? undefined : fallback.unlimited,
    tagline: fallback.tagline,
    features: [
      limited || !fallback.unlimited ? catalogueLine(itemLimit) : 'Unlimited items',
      ...EVERY_PLAN_INCLUDES,
    ],
  };
}

export type Entitlement = {
  plan: PlanSpec;
  status: SubStatus;
  /** Items the shop may hold in total. */
  itemLimit: number;
  /** May the shop add or edit items right now? */
  canEdit: boolean;
  /** Set when editing is blocked, in plain words. */
  blockedReason: 'expired' | null;
  /** Days left in the trial, or null when not trialing. */
  trialDaysLeft: number | null;
  /** True once the period has ended but grace has not. */
  inGrace: boolean;
  expiresOn: Date | null;
  /**
   * The shop has been unpaid past `AUTO_PAUSE_DAYS` and its storefront is off.
   *
   * Derived, never stored. A stored flag would need something to run on a
   * schedule to set it, and a shop whose pause depended on a cron that missed a
   * night would be live when it should not be — or, worse, still paused for
   * hours after the owner paid. Computed from the dates, it is correct on every
   * read and it un-pauses the instant a payment lands.
   */
  autoPaused: boolean;
  /** Days until the storefront goes offline, or null once it has. */
  daysUntilAutoPause: number | null;
  /**
   * Where the shop stands TODAY, worked out from the dates, not the stored status.
   *
   * The stored status only changes when somebody writes it, so a trial that ran
   * out yesterday is still stored as TRIALING. Screens printed that stored word,
   * and a shop whose trial had ended — editing about to stop — showed a
   * reassuring blue "TRIALING" badge.
   */
  standing: Standing;
};

export type Standing = 'trial' | 'active' | 'overdue' | 'blocked' | 'paused' | 'cancelled';

/**
 * A short label for the operator, e.g. "Trial ended · grace".
 *
 * `neverPaid` separates a trial that ran out from a paid month that ran out.
 * They are handled the same way but mean different things to the person on the
 * phone.
 */
export function standingLabel(standing: Standing, neverPaid: boolean): string {
  const lapsed = neverPaid ? 'Trial ended' : 'Payment overdue';
  switch (standing) {
    case 'trial':
      return 'Free trial';
    case 'active':
      return 'Paid';
    case 'overdue':
      return `${lapsed} · grace`;
    case 'blocked':
      return `${lapsed} · editing stopped`;
    case 'paused':
      return `${lapsed} · shop offline`;
    case 'cancelled':
      return 'Cancelled';
  }
}

function daysBetween(from: Date, to: Date): number {
  return Math.ceil((to.getTime() - from.getTime()) / 86_400_000);
}

/**
 * Works out what a shop may do right now.
 *
 * Three steps down, not one: a trial or paid period runs normally; when it ends
 * the owner loses *editing* and meets the roadblock, but the shop page stays up
 * and customers can still order; and only after `AUTO_PAUSE_DAYS` unpaid does
 * the storefront go offline too.
 *
 * The middle step is the one that matters. Taking a live shop down the day a
 * payment is late costs the owner real sales from customers who did nothing
 * wrong, and nobody renews software that did that to them. Three months is long
 * enough that a shop only reaches the last step by having genuinely stopped.
 */
export function entitlement(shop: ShopBilling, now = new Date()): Entitlement {
  const trialing =
    shop.subscriptionStatus === 'TRIALING' && shop.trialEndsAt !== null && shop.trialEndsAt > now;

  if (trialing) {
    return {
      plan: PLAN_SPECS[TRIAL_PLAN],
      status: 'TRIALING',
      itemLimit: PLAN_SPECS[TRIAL_PLAN].itemLimit,
      canEdit: true,
      blockedReason: null,
      trialDaysLeft: Math.max(0, daysBetween(now, shop.trialEndsAt!)),
      inGrace: false,
      expiresOn: shop.trialEndsAt,
      autoPaused: false,
      daysUntilAutoPause: null,
      standing: 'trial',
    };
  }

  /**
   * THE ONE PLACE A NEGOTIATED PLAN REPLACES A STANDARD ONE.
   *
   * Everything downstream — the roadblock, the item allowance, the console, the
   * owner's plan banner, the upgrade dialog — reads `entitlement().plan` and
   * `.itemLimit`, so swapping the spec here is the whole feature. Not one of
   * those screens has to learn that custom plans exist, and none of them can
   * disagree with another about what this shop is paying.
   *
   * Deliberately AFTER the trial branch: a shop still inside its fourteen days
   * gets the trial plan as before. Taking a trial away because a price was
   * agreed for afterwards would be a strange reward for signing early.
   */
  const standard = PLAN_SPECS[shop.plan] ?? PLAN_SPECS.FREE;
  const spec = customSpec(shop, standard) ?? standard;

  // The free plan has no period to expire — it simply is what it is.
  if (spec.price === 0 && shop.subscriptionStatus !== 'PAST_DUE') {
    return {
      plan: spec,
      status: shop.subscriptionStatus === 'TRIALING' ? 'ACTIVE' : shop.subscriptionStatus,
      itemLimit: spec.itemLimit,
      canEdit: shop.subscriptionStatus !== 'CANCELLED',
      blockedReason: shop.subscriptionStatus === 'CANCELLED' ? 'expired' : null,
      trialDaysLeft: null,
      inGrace: false,
      expiresOn: null,
      autoPaused: false,
      daysUntilAutoPause: null,
      standing: shop.subscriptionStatus === 'CANCELLED' ? 'cancelled' : 'active',
    };
  }

  // A shop that never paid is measured from the end of its trial, not from
  // never: without this its unpaid clock would have no start and it could sit
  // blocked but live forever.
  const lapsedFrom = shop.currentPeriodEnd ?? shop.trialEndsAt;
  const expired = !lapsedFrom || lapsedFrom <= now;
  const graceEnds = lapsedFrom ? new Date(lapsedFrom.getTime() + GRACE_DAYS * 86_400_000) : null;
  const inGrace = expired && graceEnds !== null && graceEnds > now;

  const cancelled = shop.subscriptionStatus === 'CANCELLED';
  const canEdit = cancelled ? false : !expired || inGrace;

  // Cancelling is a decision somebody made, so it takes effect now rather than
  // waiting out three months of a clock that is no longer counting anything.
  const pauseOn = lapsedFrom
    ? new Date(lapsedFrom.getTime() + AUTO_PAUSE_DAYS * 86_400_000)
    : null;
  const autoPaused = cancelled || (expired && pauseOn !== null && pauseOn <= now);

  return {
    plan: spec,
    status: shop.subscriptionStatus,
    itemLimit: spec.itemLimit,
    canEdit,
    blockedReason: canEdit ? null : 'expired',
    trialDaysLeft: null,
    inGrace,
    expiresOn: lapsedFrom,
    autoPaused,
    daysUntilAutoPause:
      autoPaused || !pauseOn ? null : Math.max(0, daysBetween(now, pauseOn)),
    standing: cancelled
      ? 'cancelled'
      : autoPaused
        ? 'paused'
        : !canEdit
          ? 'blocked'
          : inGrace || shop.subscriptionStatus === 'PAST_DUE'
            ? 'overdue'
            : 'active',
  };
}

/**
 * The plan to sell a shop of this size.
 *
 * Always the standard plan now — it holds any catalogue. Kept as a function,
 * with its argument, because the owner app and the roadblock ask it and a
 * different answer may one day depend on the count again.
 */
export function planFor(_itemCount: number): PlanSpec {
  return PLAN_SPECS[STANDARD_PLAN];
}

/**
 * What one month costs THIS shop, in paise: its custom price when it has one,
 * else the standard price.
 *
 * The owner's payment dialog and the server's quote both read this, so the
 * figure an owner is shown is the figure their request is priced at. Before the
 * flat plan, the owner's side ignored custom prices entirely and quoted the
 * ladder — a shop agreed at ₹99 would have been asked for the list price.
 */
export function monthlyPaiseFor(customPricePaise?: number | null): number {
  return amountForMonthsPaise(STANDARD_PLAN, 1, customPricePaise);
}

export function formatPlanPrice(spec: PlanSpec): string {
  return spec.price === 0 ? 'Free' : `₹${spec.price}/month`;
}
