import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireShopWrite } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { isGstin, normaliseGstin } from '@/lib/gst';

export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

/**
 * The shop's GST number, printed on its bills. Owner (or Super Admin) only.
 * A blank value removes it, and the bills go back to plain "Bill".
 */
const schema = z.object({ gstin: z.string().max(40) });

export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  if (!(await requireShopWrite(slug))) return fail('Not authenticated', 401);

  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const gstin = normaliseGstin(parsed.data.gstin);
  if (gstin && !isGstin(gstin)) {
    return fail('That does not look like a GST number', 422, { gstin: 'That does not look like a GST number' });
  }

  const updated = await prisma.shop.updateMany({ where: { slug }, data: { gstin } });
  if (updated.count === 0) return fail('Not found', 404);
  return ok({ gstin });
}
