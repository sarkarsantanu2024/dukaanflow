import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { createOwnerToken, OWNER_COOKIE, OWNER_TTL_MS, sessionCookieOptions } from '@/lib/auth';
import { verifyOwnerPin } from '@/lib/password';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { ownerPhoneLoginSchema } from '@/lib/validators';

export const runtime = 'nodejs';

/**
 * POST /api/start/login — back into your shop with the phone number and PIN.
 *
 * The existing sign-in (`/owner/<slug>/login`) needs the shop's web address,
 * which an owner who installed the app on a new phone has never seen. They do
 * know their own number. So this finds the shop by number and checks the PIN
 * against it.
 *
 * A number can belong to more than one shop (an owner with two counters, or
 * shops the operator created before numbers were checked). Each is tried, and
 * the first whose PIN matches is the one signed into. The cap keeps that loop
 * from becoming a way to make the server compare a thousand hashes.
 *
 * Six digits is a small space, so the limits are tighter than the slug
 * sign-in's: per phone network, and per NUMBER, so guesses spread across many
 * networks still stop at the shop.
 */
const MAX_SHOPS_PER_NUMBER = 5;

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail('Bad request', 403);

  const parsed = ownerPhoneLoginSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);
  const { phone, pin } = parsed.data;

  const [perClient, perNumber] = await Promise.all([
    rateLimit(`owner-phone-login:${clientIp(request)}`, 5, 15 * 60 * 1000),
    rateLimit(`owner-phone-login-number:${phone}`, 10, 60 * 60 * 1000),
  ]);
  if (!perClient.ok || !perNumber.ok) {
    return fail('Too many attempts. Please wait and try again.', 429);
  }

  const shops = await prisma.shop.findMany({
    where: { phone, ownerPinHash: { not: null }, ownerPinSetAt: { not: null } },
    select: { slug: true, active: true, ownerPinHash: true, ownerPinSetAt: true },
    orderBy: { createdAt: 'desc' },
    take: MAX_SHOPS_PER_NUMBER,
  });

  let match: (typeof shops)[number] | null = null;
  for (const shop of shops) {
    if (await verifyOwnerPin(pin, shop.ownerPinHash)) {
      match = shop;
      break;
    }
  }
  // No shop on this number still costs one comparison against the decoy, so
  // "no such number" and "wrong PIN" take the same time to answer.
  if (shops.length === 0) await verifyOwnerPin(pin, null);

  if (!match || !match.ownerPinSetAt) return fail('Wrong phone number or PIN', 401);
  if (!match.active) return fail('This shop is currently paused. Please call us.', 403);

  const store = await cookies();
  store.set(
    OWNER_COOKIE,
    await createOwnerToken(match.slug, match.ownerPinSetAt.getTime()),
    sessionCookieOptions(OWNER_TTL_MS / 1000),
  );

  return ok({ slug: match.slug });
}
