import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { directCodeSchema } from '@/lib/validators';
import { quotePaise } from '@/lib/subscription';
import { STANDARD_PLAN } from '@/lib/plans';
import { issueCode } from '@/lib/issue-code';

export const runtime = 'nodejs';

/** Written on the request, so the Payments list says where it came from. */
const NOTE = 'Paid outside the app';

/** How long a shop's own claim stays open on its side — matches the owner's upgrade route. */
const OPEN_FOR_DAYS = 7;

/**
 * POST — a code for a shop that paid the operator directly.
 *
 * The usual path starts with the shop: it pays, sends a screenshot from its
 * app, and the operator answers that request. A shopkeeper who simply paid by
 * UPI, or handed over cash at the counter, has no request to answer. This
 * makes one on their behalf, priced by the server exactly as the shop's own
 * payment screen would price it, and issues the code on it at once. The owner
 * then types the code into the same box as always, and the same activation
 * route grants the time.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  if (!(await requireAdmin())) return fail('Not authenticated', 401);

  const parsed = directCodeSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);
  const { shopSlug, months } = parsed.data;

  const shop = await prisma.shop.findUnique({
    where: { slug: shopSlug },
    select: { id: true, isDemo: true, customPricePaise: true },
  });
  if (!shop) return fail('Shop not found', 404);
  if (shop.isDemo) return fail('A demo shop does not pay', 400);

  /**
   * ONE OPEN CLAIM PER SHOP.
   *
   * If the shop already sent a request from its app, that request is the one
   * to answer: it says what the owner chose and carries their screenshot. A
   * second request beside it would let the same payment be given two codes.
   */
  const waiting = await prisma.paymentRequest.findFirst({
    where: {
      shopId: shop.id,
      status: 'SUBMITTED',
      createdAt: { gte: new Date(Date.now() - OPEN_FOR_DAYS * 86_400_000) },
    },
    select: { id: true },
  });
  if (waiting) {
    return fail(
      'This shop has already sent a payment request. Issue the code on that request in the list below.',
      409,
    );
  }

  // An older code still out for this shop stops working: the shop can only use
  // its newest code, and the list should not show two codes waiting.
  await prisma.paymentRequest.updateMany({
    where: { shopId: shop.id, status: 'CODE_ISSUED' },
    data: { status: 'REJECTED', codeHash: null, codeExpiresAt: null, reviewNote: 'Replaced by a newer code' },
  });

  const created = await prisma.paymentRequest.create({
    data: {
      shopId: shop.id,
      plan: STANDARD_PLAN,
      months,
      amountPaise: quotePaise(STANDARD_PLAN, months, shop.customPricePaise),
      reviewNote: NOTE,
    },
    select: { id: true },
  });

  const issued = await issueCode(created.id);
  if (!issued) return fail('Could not make the code', 500);
  return ok(issued, 201);
}
