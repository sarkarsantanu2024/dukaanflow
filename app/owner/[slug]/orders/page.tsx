import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { startOfBusinessDay } from '@/lib/time';
import { loadOwnerShop } from '@/lib/owner-page';
import { OwnerShell } from '@/components/owner/OwnerShell';
import { OrdersScreen, type OwnerOrder } from '@/components/owner/OrdersScreen';
import { KeepScreenAwake } from '@/components/owner/KeepScreenAwake';
import { BRAND_NAME } from '@/lib/brand';
import { readOrderLines, type SnapshotNames } from '@/lib/order-snapshot';
import { appStatus } from '@/lib/order-status';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ slug: string }> };

/** How far back finished orders stay on the Orders screen: three months. */
const HISTORY_DAYS = 90;

function historySince(): Date {
  const since = startOfBusinessDay();
  since.setDate(since.getDate() - HISTORY_DAYS);
  return since;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `${BRAND_NAME} — Orders`,
    manifest: `/owner.webmanifest?slug=${encodeURIComponent(slug)}`,
    appleWebApp: { capable: true, statusBarStyle: 'default' },
  };
}

export default async function OrdersPage({ params }: PageProps) {
  const { slug } = await params;
  const { shop, plan, settings, roadblock, locale, staff } = await loadOwnerShop(slug, { allowStaff: true });

  /**
   * Three questions, asked together.
   *
   * These ran one after another — orders, then the item names, then who can be
   * reached by push — and none of them needs an answer from the one before it,
   * so the screen was waiting out three round trips to render one page. On a
   * phone this is the difference between the Orders tab appearing and the
   * Orders tab seeming not to have registered the tap.
   */
  const [rows, current, subscriptions] = await Promise.all([
    prisma.order.findMany({
    /**
     * Cancelled orders are not on this screen at all.
     *
     * Turning one away deletes it now, so nothing new can be cancelled and
     * survive — but rows cancelled before that change are still in the
     * database, and they were the whole complaint: by the evening the list an
     * owner works was mostly orders that were not happening. They are hidden
     * rather than deleted behind the owner's back; a cleanup, if it is wanted,
     * is a decision to take deliberately and not a side effect of a query.
     */
    /**
     * THE SCREEN IS TODAY'S WORK, NOT AN ARCHIVE.
     *
     * A completed order is finished business, and by the end of a busy week the
     * list an owner scrolls to find the one order they still owe somebody was
     * mostly orders they had already handed over. So a COMPLETED order falls off
     * this screen when the day rolls over. It is not deleted — it is in the
     * reports, the takings and the khata exactly as before.
     *
     * BUT AN UNFINISHED ORDER NEVER FALLS OFF, however old. A NEW order from
     * three days ago is a customer still waiting, and hiding it because of its
     * age would be the app quietly losing the one thing this screen exists to
     * prevent. Only the finished ones age out.
     */
    /*
     * NOW THREE MONTHS OF THEM, BY REQUEST. Completed orders no longer vanish
     * at the day's end: the screen lists them compactly under the live cards,
     * grouped by day, so a bill can be sent again weeks later. See the
     * "finished orders" section in `OrdersScreen`.
     */
    where: {
      shopId: shop.id,
      status: { not: 'CANCELLED' },
      OR: [
        { status: { not: 'COMPLETED' } },
        { createdAt: { gte: historySince() } },
        // The Completed tab files an order under the day it went out.
        { completedAt: { gte: historySince() } },
      ],
    },
    // The screen groups by status itself and counts today's takings across the
    // whole set. The cap is well above three months of a kirana's orders; it
    // exists so one runaway shop cannot make the page unbounded.
    orderBy: { createdAt: 'desc' },
    take: 1500,
    select: {
      id: true,
      customerName: true,
      customerPhone: true,
      customerAddress: true,
      deliveryLat: true,
      deliveryLng: true,
      deliveryDistanceM: true,
      orderType: true,
      tableNo: true,
      status: true,
      totalAmountPaise: true,
      deliveryFeePaise: true,
      revisedAt: true,
      createdAt: true,
      completedAt: true,
      paymentMode: true,
      locale: true,
      itemsJson: true,
    },
    }),
    // Only the names, and only for items still on the list.
    prisma.item.findMany({
      where: { shopId: shop.id },
      select: { id: true, nameBn: true, nameHi: true },
    }),
    prisma.pushSubscription.findMany({
      where: { shopId: shop.id, role: 'CUSTOMER' },
      select: { customerPhone: true },
      distinct: ['customerPhone'],
    }),
  ]);

  const known: SnapshotNames = new Map(
    current.map((item) => [item.id, { nameBn: item.nameBn, nameHi: item.nameHi }]),
  );

  /**
   * Which customers this shop can reach without the owner lifting a finger.
   *
   * THIS IS WHAT DECIDES WHETHER A WHATSAPP BUTTON APPEARS AT ALL. The server
   * already tells these phones when their order is ready or has changed — so
   * showing the owner a "message the customer" button as well is asking them to
   * do, by hand, in a rush, a job that is already done. Two messages for one
   * event is also two interruptions for the customer.
   *
   * A phone number rather than a customer id, because that is what both an
   * order and a subscription carry, and a `Customer` row can be purged and
   * remade underneath both of them.
   */
  const reachable = new Set(subscriptions.map((row) => row.customerPhone));

  const orders: OwnerOrder[] = rows.map((row) => ({
    id: row.id,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    customerAddress: row.customerAddress,
    deliveryPoint:
      row.deliveryLat !== null && row.deliveryLng !== null
        ? { lat: row.deliveryLat, lng: row.deliveryLng, distanceM: row.deliveryDistanceM ?? 0 }
        : null,
    orderType: row.orderType,
    tableNo: row.tableNo,
    status: appStatus(row.status),
    totalAmountPaise: row.totalAmountPaise,
    deliveryFeePaise: row.deliveryFeePaise,
    revised: row.revisedAt !== null,
    reachable: reachable.has(row.customerPhone),
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    paymentMode: row.paymentMode,
    customerLocale: row.locale,
    lines: readOrderLines(row.itemsJson, known),
  }));

  return (
    <OwnerShell
      slug={shop.slug}
      shopName={shop.name}
      ownerImageData={shop.ownerImageData}
      roadblock={roadblock}
      locale={locale}
      plan={plan}
      settings={settings}
      ownerClosed={shop.ownerClosed}
      staff={staff}
    >
      <KeepScreenAwake openTime={shop.openTime} closeTime={shop.closeTime} ownerClosed={shop.ownerClosed} />
      <OrdersScreen
        slug={shop.slug}
        shopName={shop.name}
        orders={orders}
        locale={locale}
        upiId={shop.upiId}
        upiQrData={shop.upiQrData}
        gstin={shop.gstin}
        labourPhone={shop.labourPhone}
        staff={Boolean(staff)}
      />
    </OwnerShell>
  );
}
