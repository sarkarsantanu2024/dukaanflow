import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireShopWrite } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { EXPENSE_KINDS, MAX_EXPENSE_PAISE, spentAtFor } from '@/lib/expenses';

export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

/**
 * The owner's expenses: add one, remove one. Owner (or Super Admin) only — a
 * counter helper's session never satisfies `requireShopWrite`. Reading happens
 * on the page itself (`/owner/<slug>/expenses`), server-side.
 *
 * Not gated on the subscription, like the khata and the cash drawer: this is
 * the shopkeeper's own notebook.
 */

const addSchema = z.object({
  amountPaise: z.number().int().min(100, 'At least ₹1').max(MAX_EXPENSE_PAISE, 'That amount is too large'),
  kind: z.enum(EXPENSE_KINDS),
  note: z.string().trim().max(80).default(''),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
});
const idSchema = z.object({ id: z.string().uuid() });

async function shopId(slug: string): Promise<string | null> {
  if (!(await requireShopWrite(slug))) return null;
  const shop = await prisma.shop.findUnique({ where: { slug }, select: { id: true } });
  return shop?.id ?? null;
}

export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  const id = await shopId(slug);
  if (!id) return fail('Not authenticated', 401);

  const parsed = addSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const spentAt = spentAtFor(parsed.data.day);
  if (!spentAt) return fail('Pick a date', 422, { day: 'Pick a date' });
  // Not in the future: a bill not yet paid is not money spent.
  if (spentAt.getTime() - Date.now() > 24 * 60 * 60 * 1000) {
    return fail('That date has not come yet', 422, { day: 'That date has not come yet' });
  }

  const expense = await prisma.expense.create({
    data: {
      shopId: id,
      amountPaise: parsed.data.amountPaise,
      kind: parsed.data.kind,
      note: parsed.data.note,
      spentAt,
    },
    select: { id: true, amountPaise: true, kind: true, note: true, spentAt: true },
  });
  return ok({ ...expense, spentAt: expense.spentAt.toISOString() }, 201);
}

export async function DELETE(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  const id = await shopId(slug);
  if (!id) return fail('Not authenticated', 401);

  const parsed = idSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const gone = await prisma.expense.deleteMany({ where: { id: parsed.data.id, shopId: id } });
  if (gone.count === 0) return fail('Not found', 404);
  return ok({ success: true });
}
