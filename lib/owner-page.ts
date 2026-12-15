import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { prisma } from './prisma';
import { currentStaff, requireAdmin, type CurrentStaff } from './guard';
import { OWNER_COOKIE, readOwnerToken } from './auth';
import { entitlementFrom, type ShopEntitlement } from './billing';
import { PLAN_SPECS, planFor } from './plans';
import type { Locale } from './i18n';
import type { PlanState } from '@/components/owner/PlanBanner';
import type { OwnerSettings } from '@/components/owner/MoreDrawer';
import type { RoadblockState } from '@/components/owner/SubscriptionRoadblock';
import { dateInputValue } from './notice';
import { formatDay } from './time';
import { BRAND_NAME } from './brand';
import { seatsCustomers } from './tables';

/**
 * Everything the three owner screens share: the access check, the shop, and
 * the plan state that decides what they may do.
 *
 * Middleware has already checked the cookie's signature on the Edge. This
 * re-check runs on Node with a database, which is the only place a PIN that
 * has since been revoked can actually be noticed.
 */
/**
 * ONE ROUND TRIP, NOT THREE.
 *
 * This used to read the same Shop row three times, one after another: once in
 * `currentOwnerSlug` to check the PIN version, once here for the shop itself,
 * and once inside `shopEntitlement` for the plan columns — each waiting on the
 * one before it. Every owner screen paid for all three before it could begin
 * rendering, so switching from Items to Sell sat on a blank page for as long as
 * the database took to answer three sequential questions about one row. On a
 * phone talking to a serverless function talking to a pooled Postgres that is
 * most of a second of nothing, and it is the whole reason the app felt slow.
 *
 * They are one query now, running alongside the item count, and the session is
 * verified against the row in memory — exactly the comparison `currentOwnerSlug`
 * was making, on data we were fetching anyway.
 */
export async function loadOwnerShop(slug: string, options: { allowStaff?: boolean } = {}) {
  const store = await cookies();
  const [session, admin] = await Promise.all([
    readOwnerToken(store.get(OWNER_COOKIE)?.value),
    requireAdmin(),
  ]);

  const [shop, itemCount] = await Promise.all([
    prisma.shop.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        type: true,
        phone: true,
        // For the shop QR the owner downloads from the home screen.
        address: true,
        upiId: true,
        upiQrData: true,
        // Printed on bills, and set from the Menu.
        gstin: true,
        labourPhone: true,
        ownerImageData: true,
        locale: true,
        active: true,
        openTime: true,
        closeTime: true,
        closedNote: true,
        noticeText: true,
        noticeFrom: true,
        noticeTo: true,
        // The terms the shop trades on, which the shopkeeper sets themselves.
        deliveryEnabled: true,
        ownerDeliveryOn: true,
        shopLat: true,
        shopLng: true,
        deliveryFeePaise: true,
        freeDeliveryAbovePaise: true,
        minOrderPaise: true,
        // The shopkeeper's own shutter, for the switch in the header.
        ownerClosed: true,
        // Read here rather than in a second query: the PIN version is what
        // makes revocation real, and the plan columns are what decide whether
        // this owner may still edit anything.
        ownerPinHash: true,
        ownerPinSetAt: true,
        plan: true,
        subscriptionStatus: true,
        trialEndsAt: true,
        currentPeriodEnd: true,
        // A deal agreed with this shop alone — its price, name and any item
        // limit. Without these the owner app showed the standard plan to a
        // shop the console had put on a custom one.
        customPricePaise: true,
        customItemLimit: true,
        customPlanName: true,
      },
    }),
    prisma.item.count({ where: { shop: { slug } } }),
  ]);
  if (!shop) notFound();

  /**
   * The same test `currentOwnerSlug` ran, against the row already in hand.
   *
   * A signature that is merely valid is not enough — middleware checked that on
   * the Edge. The PIN behind the session has to still exist and still be the
   * one it was issued against, or clearing a shop's PIN would leave every phone
   * holding a 30-day token signed in regardless.
   */
  const ownsThisShop =
    session !== null &&
    session.slug === slug &&
    shop.active &&
    shop.ownerPinHash !== null &&
    shop.ownerPinSetAt !== null &&
    shop.ownerPinSetAt.getTime() === session.pinVersion;

  /**
   * A counter helper, on the two screens that take them (Sell and Orders).
   * Every other screen leaves `allowStaff` off and a helper is sent to the
   * sign-in — middleware already turns them back to the counter before that.
   */
  const staff: CurrentStaff | null =
    !ownsThisShop && !admin && options.allowStaff ? await currentStaff(slug) : null;

  // `stale`: the cookie's signature is fine but its PIN has changed since (or
  // the helper was removed). Middleware would bounce a signed cookie straight
  // back here from the sign-in page, for ever; the flag makes it show the form.
  if (!ownsThisShop && !admin && !staff) redirect(`/owner/${slug}/login?stale=1`);

  const billing: ShopEntitlement = entitlementFrom(shop, itemCount);

  const plan: PlanState = {
    planName: billing?.plan.name ?? PLAN_SPECS.FREE.name,
    status: billing?.status ?? 'ACTIVE',
    itemCount: billing?.itemCount ?? 0,
    itemLimit: billing?.itemLimit ?? 25,
    unlimited: billing?.plan.unlimited ?? false,
    canEdit: billing?.canEdit ?? true,
    trialDaysLeft: billing?.trialDaysLeft ?? null,
    // The cheapest plan that actually holds this shop's catalogue, so the
    // payment dialog opens on the right one instead of making an owner work out
    // which tier they are. Quoting the entry tier to a shop with 180 items and
    // then refusing those items after they pay is how a first payment becomes a
    // refund.
    suggested: planFor(billing.itemCount).id,
    helpUrl: supportUrl(shop.name, shop.slug, {
      planName: billing?.plan.name ?? PLAN_SPECS.FREE.name,
      itemCount: billing?.itemCount ?? 0,
      itemLimit: billing?.itemLimit ?? 25,
      unlimited: billing?.plan.unlimited ?? false,
      trialDaysLeft: billing?.trialDaysLeft ?? null,
      paidTo: shop.currentPeriodEnd,
    }),
  };

  /**
   * What the folded-away block at the foot of every owner screen shows.
   *
   * Built here rather than in each page for the reason everything else in this
   * function is: there are five owner screens, they all render the same shell,
   * and a settings object assembled five times is five chances for one screen
   * to show a stale notice.
   */
  const settings: OwnerSettings = {
    noticeText: shop.noticeText,
    noticeFrom: dateInputValue(shop.noticeFrom),
    noticeTo: dateInputValue(shop.noticeTo),
    deliveryEnabled: shop.deliveryEnabled,
    ownerDeliveryOn: shop.ownerDeliveryOn,
    hasShopLocation: shop.shopLat !== null && shop.shopLng !== null,
    deliveryFeePaise: shop.deliveryFeePaise,
    freeDeliveryAbovePaise: shop.freeDeliveryAbovePaise,
    minOrderPaise: shop.minOrderPaise,
    seatsCustomers: seatsCustomers(shop.type),
    gstin: shop.gstin,
  };

  return {
    shop,
    plan,
    settings,
    /** A super admin viewing an owner screen — see `InventoryScreen.isAdmin`. */
    isAdmin: Boolean(admin),
    /** The counter helper signed in, or null for the owner or the admin. */
    staff: staff ? { name: staff.name } : null,
    roadblock: roadblockFor(shop, billing),
    locale: (shop.locale as Locale) ?? 'en',
  };
}

/**
 * The roadblock to show, or null when the owner may carry on working.
 *
 * The plan quoted is the cheapest one that actually fits this shop's catalogue,
 * not the one they were last on. An owner who listed 180 items during the trial
 * should be quoted for 180 items; quoting them the entry tier and then refusing
 * their items after they pay is how a first payment becomes a refund.
 */
function roadblockFor(
  shop: { name: string; slug: string; currentPeriodEnd: Date | null },
  billing: ShopEntitlement | null,
): RoadblockState | null {
  if (!billing || billing.canEdit) return null;

  return {
    reason: billing.autoPaused ? 'paused' : 'trial-over',
    planName: planFor(billing.itemCount).name,
    itemCount: billing.itemCount,
    suggested: planFor(billing.itemCount).id,
    // A locked-out owner is the one most likely to press this, so the operator
    // gets the standing that explains why they are locked out.
    helpUrl: supportUrl(shop.name, shop.slug, {
      planName: billing.plan.name,
      itemCount: billing.itemCount,
      itemLimit: billing.itemLimit,
      unlimited: billing.plan.unlimited ?? false,
      trialDaysLeft: billing.trialDaysLeft,
      paidTo: shop.currentPeriodEnd,
    }),
  };
}

/**
 * A chat with the operator, or nothing at all.
 *
 * IT NO LONGER FALLS BACK TO /pricing. It used to, and that was the wrong end
 * of the product to send a signed-in shopkeeper to: /pricing is a page for
 * somebody deciding whether to buy, it does not know which shop is reading it,
 * and it cannot take a payment. An owner who tapped "Upgrade" and landed on a
 * marketing page had been sent backwards.
 *
 * Blank when there is no support number, and every caller hides its WhatsApp
 * button on blank rather than rendering one that goes nowhere. Paying does not
 * depend on this — the payment dialog does that on its own.
 */
function supportUrl(
  shopName: string,
  slug: string,
  state: {
    planName: string;
    itemCount: number;
    itemLimit: number;
    unlimited: boolean;
    trialDaysLeft: number | null;
    paidTo: Date | null;
  },
): string {
  const support = process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? '';
  if (!support) return '';

  /**
   * THE MESSAGE CARRIED THE SHOP'S NAME AND NOTHING ELSE.
   *
   * "Halkhata — Sarkar Stores (sarkar-stores-badamtala)." is what arrived, and
   * an operator reading it on their phone had to open the console, find the
   * shop and work out what state it was in before they could even guess what
   * the owner wanted. Every one of those facts was already on the screen the
   * owner tapped the button from.
   *
   * So the message brings them: the plan, how much of it is used, and where the
   * shop stands on time. The operator can answer from the notification without
   * opening anything, and the one thing they genuinely cannot know — what the
   * owner actually wants — is left as an empty line for the owner to type into,
   * with their cursor already sitting in it.
   *
   * Deliberately no PIN, no token, no link that grants anything. This text goes
   * through WhatsApp and sits in two phones' chat history for years.
   */
  const standing =
    state.trialDaysLeft !== null
      ? `Trial: ${state.trialDaysLeft} day${state.trialDaysLeft === 1 ? '' : 's'} left`
      : state.paidTo
        ? `Paid to: ${formatDay(state.paidTo)}`
        : 'Not paid';

  const text = encodeURIComponent(
    [
      `${BRAND_NAME} — ${shopName} (${slug})`,
      state.unlimited
        ? `Plan: ${state.planName} · ${state.itemCount} items`
        : `Plan: ${state.planName} · ${state.itemCount}/${state.itemLimit} items`,
      standing,
      '',
      '', // Where the owner types. The blank line above it is the whole point.
    ].join('\n'),
  );

  return `https://wa.me/${support}?text=${text}`;
}
