import { prisma } from './prisma';
import { takingsBetween } from './takings';
import { formatIsoDay, shopDayStart } from './time';
import { EXPENSE_KINDS, type ExpenseKind, type MonthSummary } from './expense-kinds';

/**
 * Money going out, and what the month comes to once it is taken off.
 *
 * "Earned" here is SALES LESS WHAT WAS SPENT in the same month — cash
 * accounting, the way a shopkeeper keeps a notebook. It is not an accountant's
 * profit (stock bought this month may be sold next month), and the screen says
 * so in plain words rather than calling it profit and being wrong.
 */

export { EXPENSE_KINDS, MAX_EXPENSE_PAISE } from './expense-kinds';
export type { ExpenseKind, MonthSummary } from './expense-kinds';

/** "2026-12-17" → midday of that day on the shop's clock. */
export function spentAtFor(isoDay: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!match) return null;
  const start = shopDayStart(Number(match[1]), Number(match[2]), Number(match[3]));
  const midday = new Date(start.getTime() + 12 * 60 * 60 * 1000);
  // "2026-02-31" would quietly become 3 March; refuse it instead.
  return formatIsoDay(midday) === isoDay ? midday : null;
}


export async function monthSummary(shopId: string, from: Date, to: Date): Promise<MonthSummary> {
  const [takings, rows] = await Promise.all([
    takingsBetween(shopId, from, to),
    prisma.expense.groupBy({
      by: ['kind'],
      where: { shopId, spentAt: { gte: from, lt: to } },
      _sum: { amountPaise: true },
    }),
  ]);
  const byKind = Object.fromEntries(EXPENSE_KINDS.map((kind) => [kind, 0])) as Record<ExpenseKind, number>;
  let spentPaise = 0;
  for (const row of rows) {
    const kind = (EXPENSE_KINDS as readonly string[]).includes(row.kind) ? (row.kind as ExpenseKind) : 'OTHER';
    const amount = row._sum.amountPaise ?? 0;
    byKind[kind] += amount;
    spentPaise += amount;
  }
  return {
    salesPaise: takings.totalPaise,
    spentPaise,
    earnedPaise: takings.totalPaise - spentPaise,
    byKind,
  };
}
