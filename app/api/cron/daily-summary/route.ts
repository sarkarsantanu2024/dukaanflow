import { prisma } from '@/lib/prisma';
import { fail, ok } from '@/lib/http';
import { pushConfigured, sendPush } from '@/lib/push';
import { dailySummaryNotification } from '@/lib/push-text';
import { takingsBetween, todayWindow } from '@/lib/takings';
import { LOCALES, type Locale } from '@/lib/i18n';
import { formatIsoDay } from '@/lib/time';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Shops summarised at once. Each is three small queries and a push. */
const BATCH = 8;

/**
 * GET /api/cron/daily-summary — every evening, each owner's phone is told how
 * the day went: the total, and how it came in (cash, UPI, khata).
 *
 * Runs at 16:00 UTC (9:30 pm IST) from `vercel.json`. The figures are the same
 * `takingsBetween` the Home screen shows, so the notification and the app can
 * never disagree.
 *
 * Only shops with an owner device that has notifications on are read at all,
 * and a shop with nothing recorded today is skipped: "₹0 today" every night on
 * a shop that does not use the app is how an owner learns to ignore us.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail('CRON_SECRET is not configured', 503);
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return fail('Not authenticated', 401);
  }
  if (!pushConfigured()) return ok({ checked: 0, sent: 0, skipped: 'push not configured' });

  const now = new Date();
  const { from, to } = todayWindow(now);

  const shops = await prisma.shop.findMany({
    where: { active: true, subscriptions: { some: { role: 'OWNER' } } },
    select: { id: true, slug: true, locale: true },
  });

  let sent = 0;
  let quiet = 0;

  for (let i = 0; i < shops.length; i += BATCH) {
    await Promise.all(
      shops.slice(i, i + BATCH).map(async (shop) => {
        try {
          const [takings, orders] = await Promise.all([
            takingsBetween(shop.id, from, to),
            prisma.order.count({
              where: { shopId: shop.id, status: { not: 'CANCELLED' }, createdAt: { gte: from, lt: to } },
            }),
          ]);

          if (takings.totalPaise === 0 && orders === 0 && takings.khataCollectedPaise === 0) {
            quiet += 1;
            return;
          }

          const locale: Locale = (LOCALES as readonly string[]).includes(shop.locale)
            ? (shop.locale as Locale)
            : 'en';
          const { title, body } = dailySummaryNotification({
            locale,
            totalPaise: takings.totalPaise,
            cashPaise: takings.cashPaise,
            upiPaise: takings.upiPaise,
            khataPaise: takings.khataPaise,
            orders,
            openOrders: takings.pendingCount,
            khataCollectedPaise: takings.khataCollectedPaise,
          });

          const result = await sendPush(
            { shopId: shop.id, role: 'OWNER' },
            {
              title,
              body,
              url: `/owner/${shop.slug}/khata`,
              // One per shop per day: a re-run replaces it instead of stacking.
              tag: `daily:${shop.id}:${formatIsoDay(now)}`,
            },
          );
          if (result.sent > 0) sent += 1;
        } catch {
          // One shop's bad day must not stop everyone else's summary.
        }
      }),
    );
  }

  return ok({ checked: shops.length, sent, quiet });
}
