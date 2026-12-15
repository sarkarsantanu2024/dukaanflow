import { prisma } from '@/lib/prisma';
import { requireShopWrite } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { deliveryAreaSchema } from '@/lib/validators';

export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

/**
 * PATCH — the owner's home-delivery switch, and where the shop stands.
 *
 * The owner can switch delivery off any moment (the delivery boy is out, it is
 * raining) and on again. Switching ON needs the shop's location, because the
 * 2 km line is drawn from it; the app asks for it first.
 *
 * The operator's `deliveryEnabled` is not touched here: a shop the operator
 * has not allowed to deliver stays that way whatever this switch says.
 */
export async function PATCH(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  if (!(await requireShopWrite(slug))) return fail('Not authenticated', 401);

  const parsed = deliveryAreaSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { deliveryEnabled: true, shopLat: true },
  });
  if (!shop) return fail('Shop not found', 404);

  if (parsed.data.ownerDeliveryOn) {
    if (!shop.deliveryEnabled) return fail('Home delivery is not part of your plan. Please call Halkhata.', 409);
    if (shop.shopLat === null && parsed.data.shopLat === undefined) {
      return fail('Save your shop location first.', 409);
    }
  }

  await prisma.shop.update({ where: { slug }, data: parsed.data });
  return ok({ success: true });
}
