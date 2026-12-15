import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { paymentReviewSchema } from '@/lib/validators';
import { issueCode } from '@/lib/issue-code';

export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };

/**
 * POST — the operator's verdict on one payment request.
 *
 * `issue` generates the 4-digit code and returns it ONCE, in plaintext, in this
 * response. It is never stored and never readable again — the row keeps only a
 * bcrypt hash — so the console has to show it at this moment and the operator
 * has to send it before they navigate away. That is a deliberate cost: a code
 * that could be re-read from a list is a code that leaks with the list.
 *
 * Re-issuing on an already-issued request is allowed and replaces the old code,
 * which is what "the shopkeeper never got the message" needs, and it resets the
 * attempt counter so a locked-out shop is unlocked by the same action.
 */
export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  if (!(await requireAdmin())) return fail('Not authenticated', 401);

  const { id } = await params;
  const parsed = paymentReviewSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const found = await prisma.paymentRequest.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!found) return fail('Request not found', 404);

  // Once a shop has redeemed a code, the money has bought time and a row in
  // Payment. Re-issuing against it would hand out a second month for the same
  // rupees; refusing it after the fact would not take the time back.
  if (found.status === 'ACTIVATED') {
    return fail('That request has already been activated', 409);
  }

  if (parsed.data.action === 'reject') {
    await prisma.paymentRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        reviewNote: parsed.data.reviewNote,
        // Any code that was out there stops working the moment it is refused.
        codeHash: null,
        codeExpiresAt: null,
      },
    });
    return ok({ success: true, status: 'REJECTED' });
  }

  // A refused request given a code after all loses its refusal reason.
  const issued = await issueCode(id, found.status === 'REJECTED' ? '' : undefined);
  if (!issued) return fail('Request not found', 404);
  // The only time this code exists outside the operator's screen.
  return ok(issued);
}
