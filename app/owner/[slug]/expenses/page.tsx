import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { loadOwnerShop } from '@/lib/owner-page';
import { OwnerShell } from '@/components/owner/OwnerShell';
import { ExpensesScreen } from '@/components/owner/ExpensesScreen';
import { BRAND_NAME } from '@/lib/brand';
import { monthSummary } from '@/lib/expenses';
import { lastMonthWindow, monthWindow } from '@/lib/takings';
import { formatIsoDay } from '@/lib/time';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `${BRAND_NAME} — Expenses`,
    manifest: `/owner.webmanifest?slug=${encodeURIComponent(slug)}`,
    appleWebApp: { capable: true, statusBarStyle: 'default' },
  };
}

/** Money going out, and what this month and last month came to. Owner only. */
export default async function ExpensesPage({ params }: PageProps) {
  const { slug } = await params;
  const { shop, plan, settings, locale, roadblock } = await loadOwnerShop(slug);

  const now = new Date();
  const thisMonth = monthWindow(now);
  const prevMonth = lastMonthWindow(now);

  const [current, previous, rows] = await Promise.all([
    monthSummary(shop.id, thisMonth.from, thisMonth.to),
    monthSummary(shop.id, prevMonth.from, prevMonth.to),
    prisma.expense.findMany({
      where: { shopId: shop.id, spentAt: { gte: thisMonth.from, lt: thisMonth.to } },
      orderBy: [{ spentAt: 'desc' }, { createdAt: 'desc' }],
      take: 300,
      select: { id: true, amountPaise: true, kind: true, note: true, spentAt: true },
    }),
  ]);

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
    >
      <ExpensesScreen
        slug={shop.slug}
        locale={locale}
        today={formatIsoDay(now)}
        current={current}
        previous={previous}
        expenses={rows.map((row) => ({ ...row, day: formatIsoDay(row.spentAt), spentAt: undefined }))}
      />
    </OwnerShell>
  );
}
