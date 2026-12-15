/**
 * The bill link's preview: the SHOP's card, not Halkhata's banner.
 *
 * Sent from the shop's WhatsApp as "your bill", so the picture should be the
 * shop the customer bought from. The same card the shop's own link shows,
 * drawn by the same code.
 */

import { prisma } from '@/lib/prisma';
import ShopCard from '@/app/(customer)/shop/[slug]/opengraph-image';

export const runtime = 'nodejs';
export const contentType = 'image/png';
export const size = { width: 1200, height: 630 };
export const alt = 'Your bill';

export default async function BillCard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = /^[0-9a-f-]{36}$/i.test(id)
    ? await prisma.order.findUnique({ where: { id }, select: { shop: { select: { slug: true } } } })
    : null;
  // An unknown order still answers with an image (the plain card), never a broken preview.
  return ShopCard({ params: Promise.resolve({ slug: order?.shop.slug ?? '' }) });
}
