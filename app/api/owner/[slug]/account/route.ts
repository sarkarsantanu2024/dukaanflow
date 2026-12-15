import { cookies } from 'next/headers';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { OWNER_COOKIE, sessionCookieOptions } from '@/lib/auth';
import { currentOwnerSlug } from '@/lib/guard';
import { verifyOwnerPin } from '@/lib/password';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

const deleteSchema = z.object({
  pin: z.string().trim().regex(/^\d{6}$/, 'Enter your 6-digit PIN'),
  /** The owner types DELETE, so a stray tap can never get this far. */
  confirm: z.literal('DELETE'),
});

/**
 * DELETE — the shop owner deletes their shop and everything in it.
 *
 * Google Play requires an app that creates accounts to let people delete them
 * from inside the app. Every table that holds shop data (items, orders, khata,
 * customers, payments, push subscriptions, stats) is declared
 * `onDelete: Cascade` on Shop, so one delete removes all of it.
 *
 * OWNER ONLY, AND THE PIN AGAIN. A live session alone is not enough: a phone
 * left unlocked on the counter must not be one tap away from losing the shop.
 * The Super Admin is deliberately not allowed here — the console has its own
 * delete, and this one exists for the owner.
 */
export async function DELETE(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;

  if ((await currentOwnerSlug()) !== slug) return fail('Not authenticated', 401);

  const limit = await rateLimit(`owner-delete:${slug}:${clientIp(request)}`, 5, 15 * 60 * 1000);
  if (!limit.ok) return fail('Too many attempts. Please wait and try again.', 429);

  const parsed = deleteSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { id: true, isDemo: true, ownerPinHash: true },
  });
  if (!shop) return fail('Shop not found', 404);

  if (!(await verifyOwnerPin(parsed.data.pin, shop.ownerPinHash))) {
    return fail('Incorrect PIN', 401);
  }

  // The demonstration shops are shown to every prospect; one curious tap must
  // not take them away from everybody else.
  if (shop.isDemo) return fail('The demo shop cannot be deleted.', 403);

  await prisma.shop.delete({ where: { id: shop.id } });

  const store = await cookies();
  store.set(OWNER_COOKIE, '', sessionCookieOptions(0));

  return ok({ success: true });
}
