import { prisma } from '@/lib/prisma';
import { verifyOwnerPin } from '@/lib/password';
import { matchShopPin, startCounterSession } from '@/lib/staff';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { ownerLoginSchema } from '@/lib/validators';

export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);

  const { slug } = await params;

  // Six digits is only a million codes, so the PIN leans on these limits far
  // more than the admin password does. Two buckets: one stops a single phone
  // guessing, the other caps total guesses against one shop no matter how many
  // addresses they come from.
  const [perClient, perShop] = await Promise.all([
    rateLimit(`owner-login:${slug}:${clientIp(request)}`, 5, 15 * 60 * 1000),
    rateLimit(`owner-login-shop:${slug}`, 30, 60 * 60 * 1000),
  ]);
  if (!perClient.ok || !perShop.ok) {
    return fail('Too many attempts. Please wait and try again.', 429);
  }

  const parsed = ownerLoginSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { id: true, active: true, ownerPinHash: true, ownerPinSetAt: true },
  });

  // A missing shop still runs a PIN comparison via the decoy hash, so this
  // endpoint cannot be used to enumerate which slugs exist. The owner's PIN is
  // tried first, then each counter helper's.
  if (!shop) {
    await verifyOwnerPin(parsed.data.pin, null);
    return fail('Incorrect PIN', 401);
  }
  const match = await matchShopPin(shop, parsed.data.pin);
  if (!match) return fail('Incorrect PIN', 401);

  if (!shop.active) return fail('This shop is currently deactivated.', 403);

  await startCounterSession(slug, match);

  return ok({ success: true, staff: match.role === 'staff' });
}
