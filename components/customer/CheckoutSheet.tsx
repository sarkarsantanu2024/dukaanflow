'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import clsx from 'clsx';
import { Button } from '@/components/ui/Button';
import { CloseIcon } from '@/components/ui/Icon';
import { useBackCloses } from '@/components/ui/useBackCloses';
import { Input, Textarea } from '@/components/ui/Input';
import { formatPaise } from '@/lib/money';
import { phoneSchema } from '@/lib/validators';
import { dict, type Locale } from '@/lib/i18n';
import {
  distanceMeters,
  formatDistance,
  quoteDelivery,
  withinDeliveryRadius,
  type DeliveryTerms,
} from '@/lib/delivery';
import { currentPosition, deliveryText } from '@/lib/delivery-text';
import { basketShortfallPaise } from '@/lib/basket';

const checkoutSchema = z.object({
  customerName: z.string().trim().min(1, 'Please give your name').max(60),
  customerPhone: phoneSchema,
  customerAddress: z.string().trim().max(200),
  customerArea: z.string().trim().min(1, 'Which area are you in?').max(60),
});

/** At a table nobody is asked which area they live in: they are sitting here. */
const tableSchema = checkoutSchema.extend({
  customerArea: z.string().trim().max(60),
});

export type CheckoutValues = z.infer<typeof checkoutSchema>;

export type CheckoutSubmit = CheckoutValues & {
  orderType: 'DELIVERY' | 'PICKUP';
  /** The customer's GPS point, for a delivery: the server checks the 2 km line. */
  deliveryPoint?: { lat: number; lng: number };
};

export function CheckoutSheet({
  open,
  onClose,
  onSubmit,
  submitting,
  totalItems,
  totalAmountPaise,
  locale,
  deliveryEnabled = true,
  shopPoint = null,
  terms,
  minBasketPaise = 0,
  remembered,
  tableNo = null,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (values: CheckoutSubmit) => void;
  submitting: boolean;
  totalItems: number;
  totalAmountPaise: number;
  locale: Locale;
  /** Collection-only shops never show the choice at all. */
  deliveryEnabled?: boolean;
  /** Where the shop is. Delivery goes only within 2 km of it. */
  shopPoint?: { lat: number; lng: number } | null;
  /**
   * What this shop charges to deliver, and its smallest delivery.
   *
   * Re-quoted here on every switch between Delivery and Pickup, because that
   * switch is exactly what changes the answer — and a customer who moves to
   * Pickup to escape a minimum has to see the minimum disappear, or they will
   * not believe it did.
   */
  terms: DeliveryTerms;
  /**
   * The smallest order this shop will take, in PAISE. Zero is silent.
   *
   * Re-checked here as well as in the basket because the basket is not the only
   * way in: a repeat order drops a whole previous basket in at once, and it may
   * be one the shop would no longer accept.
   */
  minBasketPaise?: number;
  /** What this phone gave last time, so nobody types it twice. */
  remembered?: Partial<CheckoutValues> | null;
  /** Ordered from a restaurant table's QR: eat here, no delivery, no area. */
  tableNo?: string | null;
}) {
  const t = dict(locale);
  const atTable = Boolean(tableNo);
  // A shop that cannot deliver starts and stays on pickup. Offering the choice
  // and then refusing it at the server would be a worse version of not
  // offering it. A table order is never a delivery.
  const [orderType, setOrderType] = useState<'DELIVERY' | 'PICKUP'>(
    deliveryEnabled && !atTable ? 'DELIVERY' : 'PICKUP',
  );
  const panelRef = useRef<HTMLDivElement>(null);

  // Recomputed as the shopper switches between Delivery and Pickup, from the
  // same function the order route uses. Two implementations of a discount rule
  // is two chances to charge somebody the wrong amount.
  const quote = quoteDelivery(terms, totalAmountPaise, orderType);
  /** Too small to deliver. Pickup is never blocked, so this only ever bites one way. */
  const belowMinimum = quote.shortfallPaise > 0;
  /**
   * Below the shop's smallest order, whichever way it is collected.
   *
   * On the goods alone, and unlike the DELIVERY minimum above, switching to
   * Pickup does not escape it — the picking and packing happen either way, and
   * that is what this rule is about.
   */
  const basketShort = basketShortfallPaise(minBasketPaise, totalAmountPaise);

  /**
   * Whether Place order can actually be pressed right now.
   *
   * Only used to decide whether the travelling ring is drawn: a lit, moving
   * edge on a button that refuses the tap is the interface inviting somebody to
   * do something it will not let them do. The `disabled` attribute below is
   * computed from the same two conditions — this one adds `submitting`, because
   * a ring still chasing round a button that has already been pressed reads as
   * "press me", not as "working".
   */
  /**
   * THE 2 KM CHECK, on the customer's own phone GPS (free). Asked for only
   * when Delivery is chosen; a customer picking up is never asked where they
   * are. The server checks the same point again.
   */
  const dt = deliveryText(locale);
  const [where, setWhere] = useState<{ lat: number; lng: number; distance: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateFailed, setLocateFailed] = useState(false);
  const needsPoint = orderType === 'DELIVERY' && shopPoint !== null;
  const tooFar = needsPoint && where !== null && !withinDeliveryRadius(where.distance);
  const pointMissing = needsPoint && where === null;

  async function locate() {
    if (!shopPoint) return;
    setLocating(true);
    setLocateFailed(false);
    try {
      const point = await currentPosition();
      setWhere({ ...point, distance: distanceMeters(shopPoint, point) });
    } catch {
      setLocateFailed(true);
    } finally {
      setLocating(false);
    }
  }

  const canPlaceOrder = !belowMinimum && basketShort === 0 && !submitting && !tooFar && !pointMissing;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CheckoutValues>({
    resolver: zodResolver(atTable ? tableSchema : checkoutSchema),
    defaultValues: {
      customerName: remembered?.customerName ?? '',
      customerPhone: remembered?.customerPhone ?? '',
      customerAddress: remembered?.customerAddress ?? '',
      customerArea: remembered?.customerArea ?? '',
    },
  });

  /**
   * Fill the form once the saved details have loaded.
   *
   * `defaultValues` is read on the very first render, and what this phone
   * remembers is read from localStorage in an effect a tick later — so without
   * this the prefill would arrive too late every single time and the boxes
   * would sit empty. Re-running on open also means a customer who cleared a
   * field and backed out gets their saved details again rather than the blanks
   * they left behind.
   */
  useEffect(() => {
    if (!open) return;
    reset({
      customerName: remembered?.customerName ?? '',
      customerPhone: remembered?.customerPhone ?? '',
      customerAddress: remembered?.customerAddress ?? '',
      customerArea: remembered?.customerArea ?? '',
    });
  }, [open, remembered, reset]);

  // Reopening the sheet starts from the summary again: having changed an
  // address once is not a standing instruction to be asked forever.
  const [editingDetails, setEditingDetails] = useState(false);
  useEffect(() => {
    if (open) setEditingDetails(false);
  }, [open]);

  // The phone's back button closes the sheet rather than leaving the shop.
  useBackCloses(open, onClose);

  // Lock background scroll and move focus into the sheet while it is open.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.querySelector<HTMLElement>('input')?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  /**
   * A RETURNING SHOPPER SHOULD NOT MEET AN EMPTY FORM.
   *
   * Their details were already prefilled — that much worked — but four filled
   * boxes still read as four questions, and re-reading your own address off a
   * form before every order is the friction that makes people phone the shop
   * instead. So when we know who this is, the form collapses to a line naming
   * them and a way to change it.
   *
   * A delivery order with no saved address is NOT enough to skip: the address
   * is the whole order for that shop, and confirming one that is not there
   * would send the goods nowhere.
   */
  const knowsCustomer = Boolean(
    remembered?.customerName?.trim() &&
      remembered?.customerPhone?.trim() &&
      (atTable || remembered?.customerArea?.trim()) &&
      (orderType !== 'DELIVERY' || remembered?.customerAddress?.trim()),
  );
  const showForm = editingDetails || !knowsCustomer;

  if (!open) return null;

  return (
    /* Centred rather than a bottom sheet. On a laptop the sheet sat glued to
       the bottom edge with the shop showing above it, which read as a browser
       notification rather than the checkout; on a phone `items-center` still
       fills the screen because the panel is taller than the space. */
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4">
      {/* Backdrop only — a tap here no longer closes the sheet, so a half-typed
          order is not lost to a misplaced tap. "পিছনে" and the X close it. */}
      <div className="absolute inset-0 bg-slate-900/50" aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t.yourOrder}
        className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-card p-5 pb-7 shadow-sheet sm:p-6 sm:pb-8"
      >
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-slate-300" />

        <div className="mb-5 flex items-center gap-3">
          <h2 className="text-lg font-semibold text-slate-900">{t.yourOrder}</h2>
          <p className="ml-auto text-sm text-slate-500">
            {totalItems} {t.items} ·{' '}
            <span className="font-semibold text-slate-900">{formatPaise(quote.totalPaise)}</span>
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.back}
            className="-mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* What the total is made of, once delivery has a price. Two lines, and
            only when there is something to explain — a shop that delivers free
            shows nothing here, as it always did. */}
        {quote.deliveryFeePaise > 0 && (
          <dl className="mb-4 space-y-1 rounded-xl bg-sunk px-3 py-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <dt>{t.goods}</dt>
              <dd className="tabular-nums">{formatPaise(quote.goodsPaise)}</dd>
            </div>
            <div className="flex justify-between text-slate-600">
              <dt>{t.deliveryCharge}</dt>
              <dd className="tabular-nums">{formatPaise(quote.deliveryFeePaise)}</dd>
            </div>
          </dl>
        )}

        <form
          onSubmit={handleSubmit((values) =>
            onSubmit({
              ...values,
              orderType,
              ...(orderType === 'DELIVERY' && where ? { deliveryPoint: { lat: where.lat, lng: where.lng } } : {}),
            }),
          )}
          className="space-y-5"
        >
          {/* A collection-only shop gets no chooser at all — not a disabled
              delivery button, which reads as something that might work later.
              One line saying where to come is the whole message. */}
          {atTable ? (
            <p className="rounded-xl bg-brand-50 px-4 py-3 text-center text-base font-semibold text-brand-800">
              🍽️ {t.eatHere} · {t.table} {tableNo}
            </p>
          ) : deliveryEnabled ? (
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Order type">
              {(['DELIVERY', 'PICKUP'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setOrderType(option)}
                  aria-pressed={orderType === option}
                  className={clsx(
                    'h-12 rounded-xl border-2 text-sm font-semibold transition',
                    orderType === option
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-slate-200 bg-card text-slate-600 hover:border-slate-300',
                  )}
                >
                  {option === 'DELIVERY' ? `🛵 ${t.delivery}` : `🏪 ${t.pickup}`}
                </button>
              ))}
            </div>
          ) : (
            <p className="rounded-xl bg-sunk px-4 py-3 text-center text-sm font-semibold text-slate-700">
              🏪 {t.pickup}
            </p>
          )}

          {needsPoint && (
            <div
              className={clsx(
                'rounded-xl px-4 py-3 text-sm',
                tooFar ? 'bg-amber-50 text-amber-900' : where ? 'bg-brand-50 text-brand-800' : 'bg-sunk text-slate-700',
              )}
            >
              <p className="font-medium">
                {where
                  ? (tooFar ? dt.tooFar : dt.within).replace('{d}', formatDistance(where.distance))
                  : locateFailed
                    ? dt.locationFailed
                    : dt.needShare}
              </p>
              {!where || locateFailed ? (
                <button
                  type="button"
                  onClick={() => void locate()}
                  disabled={locating}
                  className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-60"
                >
                  📍 {locating ? dt.checking : dt.shareLocation}
                </button>
              ) : null}
            </div>
          )}

          {!showForm && (
            <div className="flex items-start gap-3 rounded-xl bg-sunk px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {t.orderingAs}
                </p>
                <p className="mt-0.5 truncate font-semibold text-slate-900">
                  {remembered?.customerName}
                </p>
                <p className="truncate text-sm tabular-nums text-slate-600">
                  {remembered?.customerPhone}
                </p>
                {!atTable && (
                  <p className="mt-0.5 text-sm leading-snug text-slate-600">
                    {orderType === 'DELIVERY' && remembered?.customerAddress
                      ? `${remembered.customerAddress}, ${remembered?.customerArea}`
                      : remembered?.customerArea}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingDetails(true)}
                className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-brand-700 underline hover:bg-white"
              >
                {t.changeDetails}
              </button>
            </div>
          )}

          {/* A real spacing container, not `display:contents`: the form's
              `space-y` only reaches its direct children, so under `contents` the
              name / phone / area fields collapsed flush against each other. Its
              own `space-y-5` gives them room, and the form's `space-y-5` spaces
              this whole group from the buttons above and below. */}
          <div className={showForm ? 'space-y-5' : 'hidden'}>
          <Input
            label={t.name}
            hint={t.required}
            autoComplete="name"
            placeholder={t.namePlaceholder}
            error={errors.customerName?.message}
            {...register('customerName')}
          />

          <Input
            label={t.phone}
            hint={t.required}
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            maxLength={13}
            placeholder={t.phonePlaceholder}
            error={errors.customerPhone?.message}
            {...register('customerPhone')}
          />

          {orderType === 'DELIVERY' && (
            <Textarea
              label={t.address}
              hint={t.required}
              rows={2}
              autoComplete="street-address"
              placeholder={t.addressPlaceholder}
              error={errors.customerAddress?.message}
              {...register('customerAddress')}
            />
          )}

          {!atTable && (
            <Input
              label={t.area}
              hint={t.required}
              autoComplete="address-level3"
              placeholder={t.areaPlaceholder}
              error={errors.customerArea?.message}
              {...register('customerArea')}
            />
          )}
          </div>

          {/* Refused here rather than by the server after the form is filled
              in. The wording is an amount and a way out — "₹55 more, or choose
              Pickup" — because a shopper who is only told "too small" has to
              guess by how much. The shop's own rule is named above it so it
              does not read as a fault in the app. */}
          {belowMinimum && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
              {t.minOrder} {formatPaise(terms.minOrderPaise)}.{' '}
              {formatPaise(quote.shortfallPaise)} {t.addMoreToOrder}
            </p>
          )}

          {/* Below the shop's smallest order. Reached from a repeat order
              rather than from the basket panel, which stops this on its own —
              so it is said again here, where the shopper actually is. Going
              back to the menu is what fixes it, and Back is next to the button
              this disables. */}
          {basketShort > 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
              {t.minBasketBefore} {formatPaise(minBasketPaise)}.{' '}
              {formatPaise(basketShort)} {t.addMoreValue}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" size="lg" onClick={onClose} disabled={submitting}>
              {t.back}
            </Button>
            <Button
              type="submit"
              // Was `whatsapp` — WhatsApp's own green, on a button that has
              // not opened WhatsApp since the order handoff was removed. A
              // customer reading that green expects to be handed to a chat and
              // is instead shown a confirmation, which is the button lying
              // about where it goes. The primary action gets the primary style.
              variant="primary"
              size="lg"
              fullWidth
              // The counterpart of the owner's till button. These are the two
              // moments in the product where a person has finished deciding and
              // the only thing left is to commit — one per app, and never two on
              // a screen at once, or the ring stops meaning "this one".
              className={clsx(canPlaceOrder && 'btn-ring [--ring-fill:theme(colors.brand.600)]')}
              disabled={belowMinimum || basketShort > 0 || tooFar || pointMissing}
              loading={submitting}
            >
              {submitting ? t.sending : t.placeOrder}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
