import { sortByCategory } from '@/lib/category-order';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { StoreFront } from '@/components/customer/StoreFront';
import { cleanTableNo } from '@/lib/tables';
import { formatClockRange } from '@/lib/hours';
import { liveNotice } from '@/lib/notice';
import { SHOP_TYPE_LABELS } from '@/lib/validators';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { BackButton } from '@/components/ui/BackButton';
import { entitlement, type Plan, type SubStatus } from '@/lib/plans';

// The menu changes whenever the admin edits an item, so this page is always
// rendered fresh. Reads go straight to Prisma — no API hop for GETs.
export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ slug: string }>;
  /** `?table=4` — the QR on a restaurant table. See `lib/tables.ts`. */
  searchParams?: Promise<{ table?: string | string[] }>;
};

async function loadShop(slug: string) {
  return prisma.shop.findUnique({
    where: { slug },
    select: {
      name: true,
      slug: true,
      type: true,
      phone: true,
      address: true,
      upiId: true,
      active: true,
      // The shopkeeper's own shutter, separate from the operator's `active`.
      // Either one down closes the page; it reopens only when both agree.
      ownerClosed: true,
      openTime: true,
      closeTime: true,
      closedNote: true,
      noticeText: true,
      noticeFrom: true,
      noticeTo: true,
      deliveryEnabled: true,
      ownerDeliveryOn: true,
      shopLat: true,
      shopLng: true,
      // The terms a shopper meets in the basket. All zero unless the
      // shopkeeper has set them, which is free delivery with no minimum.
      deliveryFeePaise: true,
      freeDeliveryAbovePaise: true,
      minOrderPaise: true,
      plan: true,
      subscriptionStatus: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
      ownerName: true,
      ownerImageData: true,
      items: {
        // An unpriced row is not a product yet, whatever its stock says.
        //
        // The guard used to be `price > 1`, which quietly hid every genuine one
        // rupee item a kirana sells — a toffee, a matchbox, one biscuit. A
        // placeholder price and a chosen price are different facts, so `priced`
        // records which this is and Re 1 can mean what it says.
        where: { priced: true },
        orderBy: [{ category: 'asc' }, { inStock: 'desc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          nameBn: true,
          nameHi: true,
          pricePaise: true,
          unit: true,
          category: true,
          inStock: true,
          // Shown as "only 2 left" where somebody is counting, so a shopper
          // asks for what the shop can actually hand over. Null everywhere
          // else, which is most of a kirana's list and stays silent.
          stockQty: true,
          // The shop's word on a finished item — see `Item.backOn`.
          backOn: true,
          stockNote: true,
        },
      },
    },
  });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { name: true, type: true, address: true, phone: true },
  });
  if (!shop) return { title: 'Shop not found' };

  /**
   * What a scanner, WhatsApp or a search result shows for this link.
   *
   * The card image itself is `opengraph-image.tsx` beside this file, which the
   * framework attaches on its own. This is the text under it: the trade, where
   * the shop is, and the number to ring — the same three things the page opens
   * with, for anyone who has only the link.
   */
  const description = [SHOP_TYPE_LABELS[shop.type], shop.address, `+91 ${shop.phone}`]
    .filter(Boolean)
    .join(' · ');

  return {
    // Not "Order on WhatsApp" any more — orders land in the owner's app, and
    // this title is what a customer sees in a link preview and a saved tab.
    title: `${shop.name} — Order online`,
    description,
    // So the shop can be kept on a customer's home screen and ordered from
    // again without the QR sticker in front of them. One icon per shop — see
    // app/shop.webmanifest/route.ts.
    manifest: `/shop.webmanifest?slug=${encodeURIComponent(slug)}`,
    appleWebApp: { capable: true, statusBarStyle: 'default', title: shop.name },
    openGraph: { title: shop.name, description, type: 'website' },
    twitter: { card: 'summary_large_image', title: shop.name, description },
  };
}

export default async function ShopPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const tableNo = cleanTableNo((await searchParams)?.table);
  const shop = await loadShop(slug);

  if (!shop) notFound();

  const hours = formatClockRange(shop.openTime, shop.closeTime);
  // Checked here, not in the browser: a notice whose run has ended must not
  // reach the page at all, and a client-side date is the shopper's clock rather
  // than the shop's.
  const notice = liveNotice(shop);

  // Three months unpaid takes the storefront offline. Derived on read rather
  // than stored, so it lifts the instant a payment is recorded — an owner who
  // has just paid must not wait on a nightly job to reopen.
  const billing = entitlement({
    plan: shop.plan as Plan,
    subscriptionStatus: shop.subscriptionStatus as SubStatus,
    trialEndsAt: shop.trialEndsAt,
    currentPeriodEnd: shop.currentPeriodEnd,
  });

  // Three ways a shop is shut, and the page cannot tell them apart on purpose:
  // the operator paused it, the subscription lapsed, or the shopkeeper pulled
  // their own shutter down this morning. A customer needs to know the shop is
  // closed and, where the owner said so, why — the rest is none of their
  // business and would only read as an accusation.
  if (!shop.active || shop.ownerClosed || billing.autoPaused) {
    return (
      <>
      {/* A way back: this page used to be a dead end with no header at all. */}
      <div className="mx-auto w-full max-w-md px-2 pt-2">
        <BackButton tone="light" fallback="/" label="Back · পিছনে · वापस" />
      </div>
      {/* `flex-1` rather than `min-h-dvh`: the page is now a column with a
          footer under it, and a main that is a full screen tall on its own
          would push that footer off the bottom of every closed shop. */}
      <main className="mx-auto flex min-h-[80dvh] max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="text-5xl">🔒</p>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">{shop.name}</h1>
        <p className="mt-2 text-slate-600">
          This shop is not accepting orders right now. / এই দোকান এখন অর্ডার নিচ্ছে না। / यह दुकान अभी
          ऑर्डर नहीं ले रही है।
        </p>

        {/* The shopkeeper's own words. The difference between a customer
            trying again tomorrow and deciding the shop has gone.

            Their running notice serves when there is no closure note, because a
            shop that is shut with something to say has usually said it there —
            "back from the village on the 5th" answers this page's question
            exactly. */}
        {(shop.closedNote || notice) && (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-base font-medium text-amber-900">
            {shop.closedNote || notice}
          </p>
        )}

        {hours && <p className="mt-3 text-sm text-slate-500">{hours}</p>}
      </main>
      <SiteFooter />
      </>
    );
  }

  const {
    items,
    active: _active,
    ownerClosed: _ownerClosed,
    closedNote: _note,
    noticeText: _noticeText,
    noticeFrom: _noticeFrom,
    noticeTo: _noticeTo,
    plan: _plan,
    subscriptionStatus: _status,
    trialEndsAt: _trialEnds,
    currentPeriodEnd: _periodEnd,
    ...summary
  } = shop;
  // `notice` rather than the three stored columns: the page has already decided
  // whether it is running, and handing the browser the dates would invite a
  // second, different answer.
  return (
    <>
      <StoreFront shop={{ ...summary, notice }} items={sortByCategory(items)} tableNo={tableNo} />
      {/* Outside the storefront, so it is the last thing on the page rather
          than another block inside the menu. */}
      {/* No spacer under it, by request (2 Oct): the bars fixed to the bottom
          (basket, your order, same as last time) float over the footer
          rather than leaving a band of empty space below it. */}
      <SiteFooter />
    </>
  );
}
