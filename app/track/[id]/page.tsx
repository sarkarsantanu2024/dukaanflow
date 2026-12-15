import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { SiteFooter } from '@/components/ui/SiteFooter';
import { TrackScreen, type TrackedOrder } from '@/components/customer/TrackScreen';
import { BRAND_NAME } from '@/lib/brand';
import { appStatus } from '@/lib/order-status';
import { formatPaise } from '@/lib/money';

/**
 * One order, as its customer sees it.
 *
 * NO LOGIN, AND THERE NEVER WILL BE ONE. Asking somebody to register before a
 * kirana can tell them their rice is ready would cost more orders than the
 * whole page is worth. The order id is a random uuid, it is handed to exactly
 * one person — the one who placed the order — and nothing else on the site
 * reveals it. That is the authorisation, and it is the same reasoning the push
 * subscribe route runs on.
 *
 * Nothing here is indexed. An order is one household's business, and a search
 * engine that found one would be a leak with no upside.
 */
export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ id: string }> };

/**
 * The link preview is the SHOP's, not Halkhata's.
 *
 * This link is sent from the shop's WhatsApp as "your bill". With the site's
 * own banner on it, the customer saw an advert for an app; with the shop's
 * card (the same one its shop link shows) they see the shop they bought from,
 * and the title carries the total.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const robots = { index: false, follow: false };
  const order = /^[0-9a-f-]{36}$/i.test(id)
    ? await prisma.order.findUnique({
        where: { id },
        select: { totalAmountPaise: true, shop: { select: { name: true, slug: true } } },
      })
    : null;
  if (!order) return { title: `Your order — ${BRAND_NAME}`, robots };

  const title = `${order.shop.name} — বিল ${formatPaise(order.totalAmountPaise)}`;
  const description = 'Your bill. Tap to see it or save it as a PDF.';
  // The picture itself is `opengraph-image.tsx` beside this page: the shop's card.
  return {
    title,
    description,
    robots,
    openGraph: { title, description, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

/** The snapshot, narrowed out of JSON — see the note in the order PUT route. */
function toLines(itemsJson: unknown): TrackedOrder['lines'] {
  if (!Array.isArray(itemsJson)) return [];
  const num = (value: unknown) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  return itemsJson.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const row = raw as Record<string, unknown>;
    return [
      {
        name: String(row.name ?? ''),
        nameBn: String(row.nameBn ?? ''),
        nameHi: String(row.nameHi ?? ''),
        unit: String(row.unit ?? ''),
        quantity: num(row.quantity),
        // Old rows carry rupees under a bare name. Reading one as paise would
        // show a ₹130 order as ₹1.30 to the person who paid it.
        amountPaise:
          row.amountPaise !== undefined
            ? num(row.amountPaise)
            : Math.round(num(row.lineTotal ?? row.amount) * 100),
      },
    ];
  });
}

export default async function TrackPage({ params }: PageProps) {
  const { id } = await params;

  // A malformed id is a 404 rather than a database error — this link is pasted
  // between phones and truncated by every chat app that has ever existed.
  const order = /^[0-9a-f-]{36}$/i.test(id)
    ? await prisma.order.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          orderType: true,
          totalAmountPaise: true,
          deliveryFeePaise: true,
          revisedAt: true,
          createdAt: true,
          paymentMode: true,
          itemsJson: true,
          customerName: true,
          shop: { select: { name: true, slug: true, gstin: true } },
        },
      })
    : null;

  return (
    <>
      <TrackScreen
        orderId={id}
        order={
          order && {
            id: order.id,
            status: appStatus(order.status),
            orderType: order.orderType,
            totalAmountPaise: order.totalAmountPaise,
            deliveryFeePaise: order.deliveryFeePaise,
            revised: order.revisedAt !== null,
            placedAt: order.createdAt.toISOString(),
            // Only once it is done: before that nobody has said how it was paid.
            paymentMode:
              order.status === 'COMPLETED' && ['CASH', 'UPI', 'KHATA'].includes(order.paymentMode ?? '')
                ? (order.paymentMode as 'CASH' | 'UPI' | 'KHATA')
                : null,
            customerName: order.customerName,
            shopName: order.shop.name,
            shopSlug: order.shop.slug,
            gstin: order.shop.gstin,
            lines: toLines(order.itemsJson),
          }
        }
      />
      <SiteFooter />
    </>
  );
}
