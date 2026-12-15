import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireShopWrite } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { freshStaffPin, MAX_STAFF, STAFF_NAME_MAX } from '@/lib/staff';

export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

/**
 * The owner's counter helpers: list, add, new PIN, remove.
 *
 * Owner (or Super Admin) only — `requireShopWrite`, which a helper's own
 * session never satisfies, so a helper cannot add a second helper or read
 * anybody's PIN. A PIN is shown ONCE, in the answer to the request that made
 * it; only its hash is kept.
 */

const addSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Please type a name')
    .max(STAFF_NAME_MAX, `At most ${STAFF_NAME_MAX} letters`),
});
const idSchema = z.object({ id: z.string().uuid('Unknown helper') });

async function ownedShop(slug: string) {
  if (!(await requireShopWrite(slug))) return null;
  return prisma.shop.findUnique({ where: { slug }, select: { id: true, phone: true } });
}

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const shop = await ownedShop(slug);
  if (!shop) return fail('Not authenticated', 401);

  const staff = await prisma.staffMember.findMany({
    where: { shopId: shop.id },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true },
  });
  return ok({ staff, phone: shop.phone });
}

export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  const shop = await ownedShop(slug);
  if (!shop) return fail('Not authenticated', 401);

  const limit = await rateLimit(`staff-write:${slug}:${clientIp(request)}`, 20, 60 * 60 * 1000);
  if (!limit.ok) return fail('Too many attempts. Please wait and try again.', 429);

  const parsed = addSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const count = await prisma.staffMember.count({ where: { shopId: shop.id } });
  if (count >= MAX_STAFF) return fail(`You can have up to ${MAX_STAFF} helpers.`, 409);

  const { pin, hash } = await freshStaffPin(shop.id);
  const member = await prisma.staffMember.create({
    data: { shopId: shop.id, name: parsed.data.name, pinHash: hash },
    select: { id: true, name: true },
  });

  return ok({ ...member, pin }, 201);
}

/** A new PIN for one helper. Their old one, and every session on it, stops. */
export async function PATCH(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  const shop = await ownedShop(slug);
  if (!shop) return fail('Not authenticated', 401);

  const limit = await rateLimit(`staff-write:${slug}:${clientIp(request)}`, 20, 60 * 60 * 1000);
  if (!limit.ok) return fail('Too many attempts. Please wait and try again.', 429);

  const parsed = idSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const member = await prisma.staffMember.findFirst({
    where: { id: parsed.data.id, shopId: shop.id },
    select: { id: true, name: true },
  });
  if (!member) return fail('Helper not found', 404);

  const { pin, hash } = await freshStaffPin(shop.id, member.id);
  await prisma.staffMember.update({
    where: { id: member.id },
    data: { pinHash: hash, pinSetAt: new Date() },
  });

  return ok({ ...member, pin });
}

/** Removing a helper signs them out everywhere: their session finds no row. */
export async function DELETE(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  const shop = await ownedShop(slug);
  if (!shop) return fail('Not authenticated', 401);

  const parsed = idSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const gone = await prisma.staffMember.deleteMany({ where: { id: parsed.data.id, shopId: shop.id } });
  if (gone.count === 0) return fail('Helper not found', 404);
  return ok({ success: true });
}
