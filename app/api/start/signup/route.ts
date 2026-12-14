import { cookies } from 'next/headers';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createOwnerToken, OWNER_COOKIE, OWNER_TTL_MS, sessionCookieOptions } from '@/lib/auth';
import { hashOwnerPin } from '@/lib/password';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { ownerSignupSchema } from '@/lib/validators';
import { uniqueSlug } from '@/lib/slug';
import { SIGNUP_TRIAL_DAYS } from '@/lib/plans';

export const runtime = 'nodejs';

/**
 * POST /api/start/signup — an owner opens their own shop.
 *
 * Until now only the Super Admin could create a shop, which made the operator
 * the bottleneck on every sale: somebody had to visit, type the shop in, issue
 * a PIN and send a WhatsApp link. Here the owner gives their name, their phone
 * number and a PIN they choose, and they are inside their own shop with three
 * months free before this request returns.
 *
 * NO OTP, deliberately (decided with the product owner, 2026-12): an SMS code
 * costs money on every signup, needs DLT registration, and fails on exactly
 * the cheap phones and weak signal these shops have. What stands in for it:
 *
 *  - ONE SHOP PER NUMBER. A number that already has a shop is sent to sign in,
 *    so nobody can open a second free shop on somebody else's number by
 *    accident, and a shop's owner cannot be "re-signed-up" over the top.
 *  - RATE LIMITS in Postgres, per network and overall, so a script cannot fill
 *    the console with junk shops.
 *  - THE SUPER ADMIN SEES EVERY NEW SHOP in the console and can pause it.
 *  - PAYMENT IS THE REAL CHECK. After the free months the activation code is
 *    only issued against money that actually arrived.
 *
 * The response signs the owner in on this phone. They are never asked for the
 * PIN again on it; the PIN is for a new phone.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail('Bad request', 403);

  const [perClient, overall] = await Promise.all([
    rateLimit(`owner-signup:${clientIp(request)}`, 5, 24 * 60 * 60 * 1000),
    rateLimit('owner-signup:all', 300, 60 * 60 * 1000),
  ]);
  if (!perClient.ok || !overall.ok) {
    return fail('Too many attempts. Please wait and try again.', 429, { form: 'busy' });
  }

  const parsed = ownerSignupSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);
  const { ownerName, phone, type, pin, shopName, ownerImageData, locale } = parsed.data;

  // Demo shops share numbers with real ones on purpose, so they do not count.
  const existing = await prisma.shop.findFirst({
    where: { phone, isDemo: false },
    select: { id: true },
  });
  if (existing) {
    return fail('This number already has a shop. Please sign in.', 409, { phone: 'exists' });
  }

  const name = shopName || ownerName;
  const slug = await uniqueSlug(name, async (candidate) =>
    Boolean(await prisma.shop.findUnique({ where: { slug: candidate }, select: { id: true } })),
  );
  const pinSetAt = new Date();

  try {
    await prisma.shop.create({
      data: {
        name,
        ownerName,
        phone,
        type,
        locale,
        slug,
        ownerImageData,
        ownerPinHash: await hashOwnerPin(pin),
        ownerPinSetAt: pinSetAt,
        // The same shape the console stamps (see `app/api/admin/shop`), with
        // the longer free period a self-started shop gets.
        plan: 'PRO',
        subscriptionStatus: 'TRIALING',
        trialEndsAt: new Date(pinSetAt.getTime() + SIGNUP_TRIAL_DAYS * 86_400_000),
      },
    });
  } catch (error) {
    // Two signups racing for the same name: ask them to try once more rather
    // than inventing a second slug scheme for a once-a-year collision.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return fail('Please try again.', 409, { form: 'retry' });
    }
    throw error;
  }

  const store = await cookies();
  store.set(
    OWNER_COOKIE,
    await createOwnerToken(slug, pinSetAt.getTime()),
    sessionCookieOptions(OWNER_TTL_MS / 1000),
  );

  return ok({ slug }, 201);
}
