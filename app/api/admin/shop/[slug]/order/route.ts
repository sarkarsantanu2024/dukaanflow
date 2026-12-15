import { after } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { counterRole, requireShopWrite } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { orderDeleteSchema, orderReviseSchema, orderStatusSchema } from '@/lib/validators';
import { upsertCustomer } from '@/lib/khata';
import { sendPush } from '@/lib/push';
import { customerLocale, orderRevisedNotification, orderStatusNotification } from '@/lib/push-text';
import { quoteDelivery } from '@/lib/delivery';
import { linePaise } from '@/lib/money';
import { amountLabel, roundQuantity } from '@/lib/units';
import type { Locale } from '@/lib/i18n';

export const runtime = 'nodejs';

type Context = { params: Promise<{ slug: string }> };

/** One line of an order's snapshot, once it has been read back out of JSON. */
type SnapshotLine = {
  itemId: string;
  name: string;
  nameBn: string;
  nameHi: string;
  unit: string;
  pricePaise: number;
  quantity: number;
  amountPaise: number;
};

/**
 * PATCH — move an order through its states.
 *
 * This is what turns an arriving order into a queue the owner can actually
 * work: placed, being prepared, done — or cancelled.
 *
 * COMPLETING WITHOUT PAYMENT POSTS TO THE KHATA. Goods that left the shop
 * unpaid are a debt whether or not anybody wrote it down, and not writing it
 * down is the exact thing Halkhata exists to end. So an order marked done
 * with `paymentReceived: false` creates a DEBIT against that customer in the
 * same breath, the way a counter sale rung up on credit already does.
 *
 * `LedgerEntry.orderId` is unique, so this is safe to call twice: a second tap
 * on "not paid yet" finds the entry already there rather than doubling what the
 * customer owes.
 */
export async function PATCH(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  const who = await counterRole(slug);
  if (!who) return fail('Not authenticated', 401);

  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { id: true, name: true, locale: true },
  });
  if (!shop) return fail('Shop not found', 404);

  const parsed = orderStatusSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const { id, status, paymentReceived, paymentMode } = parsed.data;

  // A helper moves orders along and takes the money for them. Turning an order
  // away, or letting it go on credit, stays with the owner.
  if (who.role === 'staff') {
    if (status === 'CANCELLED') return fail('Only the owner can cancel an order', 403);
    if (status === 'COMPLETED' && !paymentReceived) return fail('Only the owner can give udhaar', 403);
  }

  // Read it back scoped by shopId, so one shop can never touch another's orders.
  const order = await prisma.order.findFirst({
    where: { id, shopId: shop.id },
    select: {
      id: true,
      status: true,
      orderType: true,
      totalAmountPaise: true,
      customerName: true,
      customerPhone: true,
      itemsJson: true,
      locale: true,
    },
  });
  if (!order) return fail('Order not found', 404);

  /**
   * AN ORDER IS SETTLED ONCE.
   *
   * There are now two screens that can finish one — its card in the queue, and
   * the till it was carried over to — which means two tabs, or two phones, can
   * be looking at the same order. Without this, the second one to be tapped
   * would re-run everything below: another completion, another push, and on a
   * cancelled order a completion that quietly contradicts stock already put
   * back on the shelf.
   *
   * The khata itself was already safe (`LedgerEntry.orderId` is unique). This
   * is about everything else, and about the owner being told rather than left
   * to wonder which tap counted.
   */
  //
  // And not only for a second completion. Moving a COMPLETED order to
  // CANCELLED put goods that had left the shop back on the shelf and deleted
  // the khata debt for them; moving it back to CONFIRMED deleted the debt too.
  // No screen sends either, so a finished order is simply final here.
  if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
    return fail('This order is already finished.', 409);
  }

  // Conditional on the status just read, so of two requests racing on one
  // order only the first moves it and runs what follows; the other is told.
  const moved = await prisma.order.updateMany({
    where: { id: order.id, status: order.status },
    // Payment only means anything on a completed order. Recording it on a
    // cancelled or still-preparing one would leave a stale "paid" behind if the
    // order later moved somewhere else.
    data: {
      status,
      /**
       * THE MOMENT THE GOODS WENT OUT, stamped here and nowhere else.
       *
       * This is the day the money belongs to — see `takingsBetween`. An order
       * placed at 11pm Monday and handed over Tuesday morning is Tuesday's
       * takings, because Tuesday is when the shopkeeper had the cash in their
       * hand, and Monday's figures were closed and read hours ago.
       *
       * Cleared when an order leaves COMPLETED, for the same reason
       * `paymentReceived` is: an order moved back to preparing has not been
       * handed over, and a stale completion date would keep its money in a day
       * it never belonged to. Re-completing it stamps the new day, which is
       * correct — that is when it actually went out.
       */
      completedAt: status === 'COMPLETED' ? new Date() : null,
      paymentReceived: status === 'COMPLETED' ? paymentReceived : false,
      /**
       * How the money came in, INCLUDING when it did not.
       *
       * A completed unpaid order used to record a blank here, so an order that
       * went out on credit was the one transaction in the shop that named no
       * payment mode at all. Every reckoning of cash-versus-UPI-versus-khata
       * reads this column, and a blank is skipped — so a counter sale rung up
       * on credit landed in "khata" while an ORDER given on credit landed
       * nowhere, and the day's three figures did not add up to the day.
       *
       * "KHATA" is written by the server and never accepted from the client:
       * whether a debt exists is decided here, alongside the ledger entry that
       * records it, and not by whoever sent the request.
       *
       * Still blank on anything not completed. Keeping a mode on an order that
       * moved back to preparing would leave a stale "paid by UPI" behind it.
       */
      paymentMode:
        status !== 'COMPLETED' ? '' : paymentReceived ? paymentMode : 'KHATA',
    },
  });
  if (moved.count === 0) return fail('This order is already finished.', 409);

  /**
   * A cancelled order puts its goods back on the shelf.
   *
   * Only on the way IN to cancelled — a cancelled order is refused above, and
   * the conditional update let only one racing request through — because an
   * owner tapping a cancelled order again must not credit the shop with a
   * second packet of biscuits it never had.
   *
   * Items nobody is counting are skipped, and an item whose count was raised
   * back above zero comes back on sale, which is the same rule the sale itself
   * used in reverse.
   */
  if (status === 'CANCELLED') {
    await restoreStock(shop.id, readSnapshot(order.itemsJson));
  }

  let khataAmountPaise = 0;

  if (status === 'COMPLETED' && !paymentReceived && order.totalAmountPaise > 0) {
    const existing = await prisma.ledgerEntry.findUnique({
      where: { orderId: order.id },
      select: { id: true },
    });

    if (!existing) {
      const customer = await upsertCustomer(shop.id, order.customerPhone, order.customerName);
      await prisma.ledgerEntry.create({
        data: {
          shopId: shop.id,
          customerId: customer.id,
          kind: 'DEBIT',
          amountPaise: order.totalAmountPaise,
          note: summarise(order.itemsJson),
          orderId: order.id,
        },
      });
      khataAmountPaise = order.totalAmountPaise;
    }
  }

  // Paid after all? Take the debt back off the book rather than leaving the
  // customer owing for something they have settled.
  if (status !== 'COMPLETED' || paymentReceived) {
    await prisma.ledgerEntry.deleteMany({ where: { orderId: order.id } });
  }

  /**
   * And the customer is told, without the owner having to remember to tell them.
   *
   * The WhatsApp button beside this is not going anywhere and stays the channel
   * that actually delivers — but it needs a shopkeeper to press it, in a rush,
   * on every order, and mostly it does not get pressed. This costs nobody a tap.
   *
   * Only on the states that are news. Moving an order to "preparing" is not
   * worth interrupting somebody for; `orderStatusNotification` returns null for
   * those and nothing is sent.
   */
  if (status !== order.status) {
    after(async () => {
      const notification = orderStatusNotification({
        locale: customerLocale(order.locale, shop.locale),
        shopName: shop.name,
        status,
        orderType: order.orderType,
      });
      if (!notification) return;
      await sendPush(
        { shopId: shop.id, role: 'CUSTOMER', customerPhone: order.customerPhone },
        { ...notification, url: `/track/${order.id}`, tag: `order-${order.id}` },
      );
    });
  }

  return ok({ success: true, khataAmountPaise });
}

/**
 * PUT — the shop has one kilo and the customer asked for two.
 *
 * THE CASE THIS EXISTS FOR. A customer orders 2 kg of basmati; the sack has 1 kg
 * in it. Cancelling is wrong — the shop wants to send the kilo and the customer
 * wants it — and until now the only way to say so was a phone call, with the app
 * still insisting on a total nobody was going to pay and a khata that would post
 * the wrong debt if the order were completed unpaid.
 *
 * So the owner cuts the line to what they have. The snapshot is rewritten, the
 * total and the delivery charge are recomputed from the shop's current terms,
 * the difference goes back on the shelf, and the customer is told what changed
 * and what they now owe — by push if they allowed it, and by a WhatsApp message
 * the owner sends either way. Both sides then agree on one number, which is the
 * whole job.
 *
 * QUANTITIES MAY ONLY GO DOWN. Adding to somebody's order on their behalf is
 * the shop deciding what a customer buys, and no amount of good intention makes
 * that acceptable.
 */
export async function PUT(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  if (!(await requireShopWrite(slug))) return fail('Not authenticated', 401);

  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      locale: true,
      deliveryFeePaise: true,
      freeDeliveryAbovePaise: true,
      minOrderPaise: true,
    },
  });
  if (!shop) return fail('Shop not found', 404);

  const parsed = orderReviseSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const order = await prisma.order.findFirst({
    where: { id: parsed.data.id, shopId: shop.id },
    select: {
      id: true,
      status: true,
      orderType: true,
      itemsJson: true,
      totalAmountPaise: true,
      customerPhone: true,
      locale: true,
    },
  });
  if (!order) return fail('Order not found', 404);

  // A finished order is a record, not a worklist. Editing what a customer
  // already took home would rewrite history — and the khata entry that may
  // already have been posted against it.
  if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
    return fail('This order is finished and can no longer be changed.', 409);
  }

  const before = readSnapshot(order.itemsJson);
  if (before.length === 0) return fail('This order has nothing to change.', 409);

  const wanted = new Map(parsed.data.lines.map((line) => [line.itemId, line.quantity]));

  const after_: SnapshotLine[] = [];
  const removed: SnapshotLine[] = [];
  /** What goes back on the shelf, by item id. */
  const returning = new Map<string, number>();

  for (const line of before) {
    // A line the request did not mention is left exactly as it was. The screen
    // sends every line, but a partial payload must not silently drop goods.
    const next = wanted.has(line.itemId) ? Math.min(wanted.get(line.itemId)!, line.quantity) : line.quantity;

    if (next < line.quantity) {
      returning.set(line.itemId, Math.round((line.quantity - next) * 1000) / 1000);
    }

    if (next <= 0) {
      removed.push(line);
      continue;
    }
    after_.push({ ...line, quantity: next, amountPaise: linePaise(line.pricePaise, next) });
  }

  if (after_.length === 0) {
    return fail(
      'Nothing would be left. Cancel the order instead, so the customer is told properly.',
      409,
    );
  }

  const unchanged =
    removed.length === 0 && after_.every((line, index) => line.quantity === before[index]?.quantity);
  if (unchanged) return ok({ success: true, changed: false, totalAmountPaise: order.totalAmountPaise });

  const goodsPaise = after_.reduce((sum, line) => sum + line.amountPaise, 0);
  // Re-quoted, not carried over. A shorter order may now fall under the
  // free-delivery threshold, and charging a customer a waiver they no longer
  // qualify for is as wrong as charging them for rice they did not get.
  const quote = quoteDelivery(shop, goodsPaise, order.orderType);

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: {
        itemsJson: after_,
        totalAmountPaise: quote.totalPaise,
        deliveryFeePaise: quote.deliveryFeePaise,
        revisedAt: new Date(),
      },
    });

    // What the customer is not getting goes back on the shelf, so the next
    // person can be sold it.
    for (const [itemId, quantity] of returning) {
      // Exactly what was taken, fractions included. `stockQty` is a decimal in
      // multiples of the item's own unit now, so 300 g cut from a line puts
      // 0.3 of a kilo back rather than rounding it up to a whole one and
      // inventing stock the shop does not have.
      const back = roundQuantity(quantity);
      if (back <= 0) continue;
      await tx.item.updateMany({
        where: { id: itemId, shopId: shop.id, stockQty: { not: null } },
        data: { stockQty: { increment: back }, inStock: true },
      });
    }

    // A khata entry posted against the old total is now wrong. It can only
    // exist on a COMPLETED order, which is refused above — this is belt and
    // braces against a future path that completes and revises in one go.
    await tx.ledgerEntry.deleteMany({ where: { orderId: order.id } });
  });

  after(async () => {
    const notification = orderRevisedNotification({
      locale: customerLocale(order.locale, shop.locale),
      shopName: shop.name,
      totalAmountPaise: quote.totalPaise,
    });
    await sendPush(
      { shopId: shop.id, role: 'CUSTOMER', customerPhone: order.customerPhone },
      { ...notification, url: `/track/${order.id}`, tag: `order-${order.id}` },
    );
  });

  return ok({
    success: true,
    changed: true,
    totalAmountPaise: quote.totalPaise,
    deliveryFeePaise: quote.deliveryFeePaise,
    lines: after_,
    removed,
  });
}

/**
 * DELETE — the owner turned an order away, and it leaves for good.
 *
 * A cancelled order used to stay on the queue as a greyed-out card forever. By
 * the evening the list an owner works is mostly orders that are not happening,
 * and the shop's own screen reads as busier than the shop is.
 *
 * SO IT IS DELETED, NOT ARCHIVED — the owner asked for exactly that, and this
 * note is here so the cost is not rediscovered later as a bug:
 *
 *  - The customer's tracking page for it stops existing. They are pushed and
 *    messaged first (see below), so they learn from the shop rather than from
 *    a dead link.
 *  - Reporting loses cancellations entirely. `orderStatuses` and the completion
 *    rate in `lib/analytics.ts` can only count orders that still exist, so a
 *    shop that turns away five orders a day now looks like a shop that turns
 *    away none. Rolled-up history already written keeps what it recorded.
 *
 * The goods go back on the shelf BEFORE the row goes, because the snapshot is
 * the only record of what was taken off it.
 */
export async function DELETE(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  if (!(await requireShopWrite(slug))) return fail('Not authenticated', 401);

  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { id: true, name: true, locale: true },
  });
  if (!shop) return fail('Shop not found', 404);

  const parsed = orderDeleteSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const order = await prisma.order.findFirst({
    where: { id: parsed.data.id, shopId: shop.id },
    select: {
      id: true,
      status: true,
      orderType: true,
      itemsJson: true,
      customerPhone: true,
      locale: true,
    },
  });
  if (!order) return fail('Order not found', 404);

  // A finished order is a record of goods that left the shop and money that
  // changed hands. Deleting it would delete that, and the khata entry pointing
  // at it — so this refuses, and the screen offers it on nothing else.
  if (order.status === 'COMPLETED') {
    return fail('A completed order cannot be removed.', 409);
  }

  /**
   * THE ROW GOES FIRST, AND ONLY ITS DELETER PUTS THE GOODS BACK.
   *
   * Two phones, or a double tap, can send this for one order at the same
   * moment. Restoring the stock before deleting meant both requests put the
   * goods back and then one of them failed on the delete — the shelf gained a
   * packet it never had. The conditional delete below succeeds for exactly one
   * request, inside the same transaction as the restore, so the goods go back
   * once. `LedgerEntry.orderId` is a plain column, not a relation, so nothing
   * cascades it; an order can only carry one if it was completed unpaid, which
   * is refused above and again by the condition here.
   */
  const lines = readSnapshot(order.itemsJson);
  const deleted = await prisma.$transaction(async (tx) => {
    const gone = await tx.order.deleteMany({
      where: { id: order.id, shopId: shop.id, status: { not: 'COMPLETED' } },
    });
    if (gone.count === 0) return false;
    await tx.ledgerEntry.deleteMany({ where: { orderId: order.id } });
    await restoreStock(shop.id, lines, tx);
    return true;
  });
  if (!deleted) return fail('Order not found', 404);

  /**
   * Told AFTER the row goes, now that it is certain this request removed it.
   *
   * `sendPush` reads nothing from the order except the phone and the id, but
   * the customer's notification links to a tracking page that is about to stop
   * existing — so the message has to be the one that carries the news, and the
   * link is a courtesy that may 404. The owner's WhatsApp message, which the
   * screen puts in their hand straight after this, is what actually lands.
   */
  after(async () => {
    const notification = orderStatusNotification({
      locale: customerLocale(order.locale, shop.locale),
      shopName: shop.name,
      status: 'CANCELLED',
      orderType: order.orderType,
    });
    if (!notification) return;
    await sendPush(
      { shopId: shop.id, role: 'CUSTOMER', customerPhone: order.customerPhone },
      // NOT the tracking page: that page is about to stop existing, and a
      // notification whose tap lands on "not found" is worse than one that
      // lands nowhere. The shop's own page is the useful destination — the
      // commonest thing to want after "we cannot do your order" is to see what
      // the shop does have.
      { ...notification, url: `/shop/${slug}`, tag: `order-${order.id}` },
    );
  });

  return ok({ success: true });
}

/**
 * The order's snapshot, narrowed out of JSON.
 *
 * Defensive about the money for the same reason `snapshotPaise` on the orders
 * page is: rows written since money moved to paise carry `amountPaise`, older
 * ones carry `amount` in RUPEES, and there is no compiler between this and the
 * column. A revision that misread an old row would rewrite a ₹130 order as
 * ₹1.30 and post that to somebody's khata.
 */
function readSnapshot(itemsJson: unknown): SnapshotLine[] {
  if (!Array.isArray(itemsJson)) return [];
  const num = (value: unknown) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  return itemsJson.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const row = raw as Record<string, unknown>;
    /**
     * NOT rounded to a whole number any more.
     *
     * Quantities are multiples of the item's unit and may be fractional — 0.05
     * of a kilo-priced item is the fifty grams the customer asked for — and
     * `Math.round` turned every one of those into nothing at all, which on this
     * path would have quietly deleted the line and re-quoted the order without
     * it. Three decimal places, the same grain the API accepts.
     */
    const quantity = Math.max(0, Math.round(num(row.quantity) * 1000) / 1000);
    const amountPaise =
      row.amountPaise !== undefined
        ? num(row.amountPaise)
        : Math.round(num(row.lineTotal ?? row.amount) * 100);
    const pricePaise =
      row.pricePaise !== undefined
        ? num(row.pricePaise)
        : quantity > 0
          ? Math.round(amountPaise / quantity)
          : 0;

    return [
      {
        itemId: String(row.itemId ?? ''),
        name: String(row.name ?? ''),
        nameBn: String(row.nameBn ?? ''),
        nameHi: String(row.nameHi ?? ''),
        unit: String(row.unit ?? ''),
        pricePaise,
        quantity,
        amountPaise,
      },
    ];
  });
}

/** Puts a cancelled order's goods back, for the items somebody is counting. */
async function restoreStock(
  shopId: string,
  lines: SnapshotLine[],
  db: Pick<Prisma.TransactionClient, 'item'> = prisma,
): Promise<void> {
  for (const line of lines) {
    if (!line.itemId || line.quantity <= 0) continue;
    // Fractions included: see the note in the revise transaction.
    const back = roundQuantity(line.quantity);
    if (back <= 0) continue;
    await db.item.updateMany({
      // `stockQty: { not: null }` is the whole guard: an item nobody counts must
      // stay uncounted rather than acquiring a total out of a cancellation.
      where: { id: line.itemId, shopId, stockQty: { not: null } },
      data: { stockQty: { increment: back }, inStock: true },
    });
  }
}

/** "Rice x2, Dal x1" — enough to recognise the entry in the credit book. */
function summarise(itemsJson: unknown): string {
  if (!Array.isArray(itemsJson)) return '';
  return itemsJson
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return '';
      const row = raw as Record<string, unknown>;
      const name = typeof row.name === 'string' ? row.name : '';
      if (!name) return '';
      const unit = typeof row.unit === 'string' ? row.unit : '';
      const quantity = Number(row.quantity) || 1;
      // "Posto 50 g" rather than "Posto x0.05": this line is read in the credit
      // book by the shopkeeper and on a statement by the customer who owes it.
      return `${name} ${amountLabel(unit, quantity) ?? `x${quantity}`}`;
    })
    .filter(Boolean)
    .join(', ')
    .slice(0, 120);
}
