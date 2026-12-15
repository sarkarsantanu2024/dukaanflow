import { prisma } from '@/lib/prisma';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { PaymentSettingsForm } from '@/components/admin/PaymentSettingsForm';
import {
  PaymentRequestsPanel,
  type AdminPaymentRequest,
} from '@/components/admin/PaymentRequestsPanel';
import { GiveCodePanel, type CodeShop } from '@/components/admin/GiveCodePanel';
import { canBePaid, operatorPayment } from '@/lib/payment-settings';
import { BRAND_NAME } from '@/lib/brand';
import type { Plan } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const metadata = { title: `${BRAND_NAME} — Payments` };

/**
 * One screen for the money side of the business: where shops send it, and who
 * says they have sent it.
 *
 * Together rather than as two pages, because they are one job done in one
 * sitting — an operator opens this to check payments, and the reason a payment
 * did not arrive is very often that the details at the top are wrong.
 *
 * The queue is deliberately first. Settings change twice a year; the queue is
 * why anybody opens this page.
 */
/** "12 Mar 2027", in Indian time, written once on the server. */
function day(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

/** One line on where a shop stands, for picking it out of the search. */
function standingLine(shop: {
  subscriptionStatus: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
}): string {
  const now = Date.now();
  if (shop.subscriptionStatus === 'TRIALING' && shop.trialEndsAt) {
    return shop.trialEndsAt.getTime() > now
      ? `Free until ${day(shop.trialEndsAt)}`
      : `Free time ended ${day(shop.trialEndsAt)}`;
  }
  if (shop.currentPeriodEnd) {
    return shop.currentPeriodEnd.getTime() > now
      ? `Paid until ${day(shop.currentPeriodEnd)}`
      : `Paid time ended ${day(shop.currentPeriodEnd)}`;
  }
  return shop.subscriptionStatus === 'CANCELED' ? 'Cancelled' : 'Not paid yet';
}

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ shop?: string }>;
}) {
  const { shop: initialSlug } = await searchParams;
  const [settings, rows, shopRows] = await Promise.all([
    operatorPayment(),
    prisma.paymentRequest.findMany({
      // Waiting-for-you first, then codes still out, then history. Postgres
      // cannot sort on the enum's declared order (it appends new values at the
      // end whatever the schema says), so the ranking is applied below.
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        plan: true,
        months: true,
        amountPaise: true,
        payerUpiId: true,
        payerPhone: true,
        screenshotData: true,
        status: true,
        attempts: true,
        reviewNote: true,
        createdAt: true,
        shop: { select: { name: true, slug: true, phone: true } },
      },
    }),
    // Every real shop, for the "Give a code" search. Small rows, no pictures.
    prisma.shop.findMany({
      where: { isDemo: false },
      orderBy: { name: 'asc' },
      select: {
        slug: true,
        name: true,
        ownerName: true,
        phone: true,
        customPricePaise: true,
        subscriptionStatus: true,
        trialEndsAt: true,
        currentPeriodEnd: true,
      },
    }),
  ]);

  const shops: CodeShop[] = shopRows.map((shop) => ({
    slug: shop.slug,
    name: shop.name,
    ownerName: shop.ownerName,
    phone: shop.phone,
    customPricePaise: shop.customPricePaise,
    standing: standingLine(shop),
  }));

  const RANK: Record<string, number> = { SUBMITTED: 0, CODE_ISSUED: 1, REJECTED: 2, ACTIVATED: 3 };

  const requests: AdminPaymentRequest[] = rows
    .map((row) => ({
      id: row.id,
      shopName: row.shop.name,
      shopSlug: row.shop.slug,
      shopPhone: row.shop.phone,
      plan: row.plan as Plan,
      months: row.months,
      amountPaise: row.amountPaise,
      payerUpiId: row.payerUpiId,
      payerPhone: row.payerPhone,
      screenshotData: row.screenshotData,
      status: row.status as AdminPaymentRequest['status'],
      attempts: row.attempts,
      reviewNote: row.reviewNote,
      createdAt: row.createdAt.toISOString(),
      // Written out here rather than in the browser: the two would disagree
      // about the timezone and React would discard the tree over it.
      createdLabel: row.createdAt.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      }),
    }))
    .sort((a, b) => {
      const byStatus = (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9);
      if (byStatus !== 0) return byStatus;
      return b.createdAt.localeCompare(a.createdAt);
    });

  const waiting = requests.filter((row) => row.status === 'SUBMITTED').length;

  return (
    <>
      <AdminHeader title="Payments" eyebrow="Super Admin" backHref="/admin" />

      <main className="space-y-8 px-4 py-5 lg:px-6">
        {!canBePaid(settings) && (
          // Loud, because until this is filled in every shop's payment screen
          // shows them nothing to pay against and the operator will never hear
          // about it — the shop simply stops.
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            No payment details are set, so shops have nothing to scan. Fill in the form below.
          </p>
        )}

        <section>
          <h2 className="text-base font-bold text-slate-900">Give a code</h2>
          <p className="mb-4 mt-1 max-w-2xl text-sm text-slate-600">
            For a shop that paid you by UPI or in cash without sending a request from its app. Find
            the shop, choose a month or a year, and <strong>Make code</strong>. Send the 4 digits on
            WhatsApp; the owner types them on their app&apos;s plan screen and the plan turns on.
          </p>
          <GiveCodePanel shops={shops} initialSlug={initialSlug} />
        </section>

        <section>
          <h2 className="text-base font-bold text-slate-900">
            Payment requests
            {waiting > 0 && (
              <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">
                {waiting} waiting
              </span>
            )}
          </h2>
          <p className="mb-4 mt-1 max-w-2xl text-sm text-slate-600">
            Each row is a shop telling you what it bought and showing you its payment. Check the
            amount against your bank, then <strong>Issue code</strong> — you get a 4-digit code and
            a WhatsApp link to send it. The shop types it into their app and the plan turns on.
          </p>
          <PaymentRequestsPanel requests={requests} />
        </section>

        <section>
          <h2 className="text-base font-bold text-slate-900">Where shops pay you</h2>
          <p className="mb-4 mt-1 max-w-2xl text-sm text-slate-600">
            This is what every shop sees on their payment screen. Upload your own PhonePe or Google
            Pay QR — it carries merchant details a generated code cannot.
          </p>
          <PaymentSettingsForm initial={settings} />
        </section>
      </main>
    </>
  );
}
