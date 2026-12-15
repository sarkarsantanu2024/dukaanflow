import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireShopWrite } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { imageDataSchema } from '@/lib/validators';

export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

/**
 * The owner's two pictures: the shop's photo and their own.
 *
 * THE OWNER CHANGES THESE THEMSELVES, ANY TIME. A new signboard, a better
 * photo: nothing anyone else needs to check. The phone number and the address
 * are deliberately NOT here — customers call and walk to those, so a change
 * goes through the Super Admin, who can confirm it is really the shop asking.
 */
const schema = z
  .object({
    imageData: imageDataSchema.optional(),
    ownerImageData: imageDataSchema.optional(),
  })
  .refine((body) => body.imageData !== undefined || body.ownerImageData !== undefined, {
    message: 'Nothing to change',
  });

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  if (!(await requireShopWrite(slug))) return fail('Not authenticated', 401);
  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { imageData: true, ownerImageData: true },
  });
  if (!shop) return fail('Shop not found', 404);
  return ok(shop);
}

export async function PATCH(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  if (!(await requireShopWrite(slug))) return fail('Not authenticated', 401);

  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const updated = await prisma.shop.updateMany({ where: { slug }, data: parsed.data });
  if (updated.count === 0) return fail('Shop not found', 404);
  return ok({ success: true });
}
