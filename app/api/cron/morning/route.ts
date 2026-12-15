import { prisma } from '@/lib/prisma';
import { fail, ok } from '@/lib/http';
import { pushConfigured, sendPush } from '@/lib/push';
import { khataNudgeNotification, lowStockNotification } from '@/lib/push-text';
import { customerBalances, totalOutstanding } from '@/lib/khata';
import { LOCALES, type Locale } from '@/lib/i18n';
import { formatIsoDay } from '@/lib/time';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const BATCH = 8;

/** A counted item at or below this many of its unit is on the morning list. */
const LOW_STOCK_AT = 2;

/** Under this, a weekly khata nudge is more nagging than help. */
const KHATA_NUDGE_FROM_PAISE = 10_000; // ₹100

/** Monday, by the shop's clock (India). */
function isMondayInIndia(now: Date): boolean {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000).getUTCDay() === 1;
}

/**
 * GET /api/cron/morning — 7 am IST (`vercel.json`), to each owner's phone:
 *
 * 1. EVERY DAY, "Buy today": the counted items at or below `LOW_STOCK_AT`, and
 *    anything marked out of stock. Stock tracking already knows this; the list
 *    just arrives before the owner goes to the wholesaler. Nothing low, nothing
 *    sent.
 *
 * 2. ON MONDAYS, "6 customers owe ₹8,400": a tap opens the khata, where each
 *    customer who owes has the WhatsApp reminder button beside them. The
 *    reminder itself still goes from the owner's own WhatsApp, with one tap
 *    each, because a message from the shopkeeper's number is what gets paid.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail('CRON_SECRET is not configured', 503);
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return fail('Not authenticated', 401);
  }
  if (!pushConfigured()) return ok({ checked: 0, skipped: 'push not configured' });

  const now = new Date();
  const day = formatIsoDay(now);
  const monday = isMondayInIndia(now);

  const shops = await prisma.shop.findMany({
    where: { active: true, subscriptions: { some: { role: 'OWNER' } } },
    select: { id: true, slug: true, locale: true },
  });

  let stockSent = 0;
  let khataSent = 0;

  for (let i = 0; i < shops.length; i += BATCH) {
    await Promise.all(
      shops.slice(i, i + BATCH).map(async (shop) => {
        const locale: Locale = (LOCALES as readonly string[]).includes(shop.locale)
          ? (shop.locale as Locale)
          : 'en';

        try {
          const low = await prisma.item.findMany({
            where: {
              shopId: shop.id,
              priced: true,
              OR: [{ stockQty: { lte: LOW_STOCK_AT } }, { inStock: false }],
            },
            orderBy: [{ stockQty: 'asc' }, { name: 'asc' }],
            take: 40,
            select: { name: true, nameBn: true, nameHi: true },
          });
          if (low.length > 0) {
            const names = low.map((item) =>
              (locale === 'bn' ? item.nameBn : locale === 'hi' ? item.nameHi : '') || item.name,
            );
            const { title, body } = lowStockNotification({ locale, names });
            const result = await sendPush(
              { shopId: shop.id, role: 'OWNER' },
              { title, body, url: `/owner/${shop.slug}/inventory`, tag: `lowstock:${shop.id}:${day}` },
            );
            if (result.sent > 0) stockSent += 1;
          }
        } catch {
          // One shop's failure must not stop the others.
        }

        if (!monday) return;
        try {
          const balances = await customerBalances(shop.id);
          const owing = balances.filter((row) => row.balancePaise > 0);
          const owed = totalOutstanding(balances);
          if (owing.length === 0 || owed < KHATA_NUDGE_FROM_PAISE) return;
          const { title, body } = khataNudgeNotification({ locale, customers: owing.length, owedPaise: owed });
          const result = await sendPush(
            { shopId: shop.id, role: 'OWNER' },
            { title, body, url: `/owner/${shop.slug}/khata`, tag: `khatanudge:${shop.id}:${day}` },
          );
          if (result.sent > 0) khataSent += 1;
        } catch {
          // As above.
        }
      }),
    );
  }

  return ok({ checked: shops.length, stockSent, khataSent, monday });
}
