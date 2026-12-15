'use client';

/**
 * What the shop charges to send an order out, and the smallest one it will send.
 *
 * Three numbers, folded away behind one line, next to the notice card and for
 * the same reason: a fifth tab for three fields would cost every owner a slice
 * of a small screen so that some of them could use it. Most shops will set
 * these once, in the first week, and never open the card again.
 *
 * All three default to zero, which means free delivery with no minimum — what
 * nearly every kirana does inside its own para, and therefore what a shop that
 * never opens this card goes on doing.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { handledExpiredSession } from './sessionGuard';
import { TruckIcon } from '@/components/ui/Icon';
import { ownerDict } from '@/lib/owner-i18n';
import { formatPaise, paiseToInput, parsePaise } from '@/lib/money';
import type { Locale } from '@/lib/i18n';
import { currentPosition, deliveryText } from '@/lib/delivery-text';

export function DeliveryCard({
  slug,
  locale,
  deliveryEnabled,
  ownerDeliveryOn,
  hasShopLocation,
  deliveryFeePaise,
  freeDeliveryAbovePaise,
  minOrderPaise,
}: {
  slug: string;
  locale: Locale;
  /** Collection-only shops are told so, rather than shown three dead fields. */
  deliveryEnabled: boolean;
  ownerDeliveryOn: boolean;
  hasShopLocation: boolean;
  deliveryFeePaise: number;
  freeDeliveryAbovePaise: number;
  minOrderPaise: number;
}) {
  const t = ownerDict(locale);
  const router = useRouter();
  const { push } = useToast();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fee, setFee] = useState(paiseToInput(deliveryFeePaise));
  const [free, setFree] = useState(paiseToInput(freeDeliveryAbovePaise));
  const [min, setMin] = useState(paiseToInput(minOrderPaise));

  const dt = deliveryText(locale);
  const [on, setOn] = useState(ownerDeliveryOn);
  const [hasLocation, setHasLocation] = useState(hasShopLocation);
  const [switching, setSwitching] = useState(false);

  async function sendArea(body: Record<string, unknown>): Promise<boolean> {
    const response = await fetch(`/api/owner/${slug}/delivery-area`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (handledExpiredSession({ response, slug, t, push })) return false;
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      push(payload.error ?? t.networkError, 'error');
      return false;
    }
    return true;
  }

  /** Reads the phone's GPS and saves it as the shop's location; `thenOn` also switches delivery on. */
  async function saveLocation(thenOn: boolean) {
    setSwitching(true);
    try {
      let point: { lat: number; lng: number };
      try {
        point = await currentPosition();
      } catch {
        push(dt.locationFailed, 'error');
        return;
      }
      const saved = await sendArea({
        shopLat: point.lat,
        shopLng: point.lng,
        ...(thenOn ? { ownerDeliveryOn: true } : {}),
      });
      if (!saved) return;
      setHasLocation(true);
      if (thenOn) setOn(true);
      push(thenOn ? dt.on : dt.locationSaved, 'success');
      router.refresh();
    } catch {
      push(t.networkError, 'error');
    } finally {
      setSwitching(false);
    }
  }

  async function setSwitch(next: boolean) {
    // Switching on for the first time needs the shop's location.
    if (next && !hasLocation) {
      await saveLocation(true);
      return;
    }
    setSwitching(true);
    try {
      if (await sendArea({ ownerDeliveryOn: next })) {
        setOn(next);
        push(next ? dt.on : dt.off, 'success');
        router.refresh();
      }
    } catch {
      push(t.networkError, 'error');
    } finally {
      setSwitching(false);
    }
  }

  async function save() {
    // A blank box means zero, not "leave it alone". An owner clearing the
    // delivery charge is turning it off, and treating an empty field as
    // unchanged would leave them charging money they meant to stop charging.
    const numbers = {
      deliveryFeePaise: fee.trim() === '' ? 0 : parsePaise(fee),
      freeDeliveryAbovePaise: free.trim() === '' ? 0 : parsePaise(free),
      minOrderPaise: min.trim() === '' ? 0 : parsePaise(min),
    };

    if (Object.values(numbers).some((value) => value === null)) {
      setError(`${t.deliveryFee} — 20, 25.50…`);
      return;
    }

    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/owner/${slug}/delivery`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(numbers),
      });
      if (handledExpiredSession({ response, slug, t, push })) return;

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        errors?: Record<string, string>;
      };
      if (!response.ok) {
        setError(payload.errors?.freeDeliveryAbovePaise ?? payload.error ?? t.networkError);
        return;
      }

      push(t.deliverySaved, 'success');
      setEditing(false);
      router.refresh();
    } catch {
      setError(t.networkError);
    } finally {
      setSaving(false);
    }
  }

  /** The terms in one line, as a customer would meet them. */
  const summary = !deliveryEnabled
    ? t.deliveryOff
    : [
        deliveryFeePaise > 0 ? formatPaise(deliveryFeePaise) : t.deliveryFeeHint,
        freeDeliveryAbovePaise > 0 ? `${t.deliveryFree} ${formatPaise(freeDeliveryAbovePaise)}` : '',
        minOrderPaise > 0 ? `${t.deliveryMin} ${formatPaise(minOrderPaise)}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <section className="px-4 py-3.5">
      {/* The whole row opens it — same reason as the notice row above: the one
          underlined word at the far right was the hardest target on the panel
          to hit. A shop that does not deliver has nothing to open, so there it
          stays a plain heading rather than a control that leads nowhere. */}
      {!editing && deliveryEnabled ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="-m-1 flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg p-1 text-left transition hover:bg-brand-50"
        >
          <TruckIcon className="h-5 w-5 shrink-0 text-slate-400" />
          <span className="-ml-1 text-sm font-medium text-slate-800">{t.deliveryTitle}</span>
          <span className="ml-auto text-sm font-medium text-brand-700 underline">
            {t.noticeChange}
          </span>
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <TruckIcon className="h-5 w-5 shrink-0 text-slate-400" />
          <span className="-ml-1 text-sm font-medium text-slate-800">{t.deliveryTitle}</span>
        </div>
      )}

      {/* THE OWNER'S OWN SWITCH, usable any time the shop is open: off when
          nobody can go out, on again when they are back. And the shop's
          location, which the 2 km limit is measured from. */}
      {deliveryEnabled && (
        <div
          className={
            'mt-3 rounded-xl p-3 ' + (on ? 'bg-brand-50 ring-1 ring-brand-200' : 'bg-sunk ring-1 ring-slate-200')
          }
        >
          <div className="flex items-center gap-3">
            <p className={'min-w-0 flex-1 font-semibold ' + (on ? 'text-brand-800' : 'text-slate-700')}>
              {on ? dt.on : dt.off}
            </p>
            <button
              type="button"
              onClick={() => void setSwitch(!on)}
              disabled={switching}
              className={
                'h-10 shrink-0 rounded-lg px-4 text-sm font-semibold disabled:opacity-50 ' +
                (on ? 'bg-card text-slate-700 ring-1 ring-slate-300' : 'bg-brand-600 text-white')
              }
            >
              {switching ? '…' : on ? dt.turnOff : dt.turnOn}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {!hasLocation ? dt.needLocation : on ? dt.onHint : dt.offHint}
          </p>
          <button
            type="button"
            onClick={() => void saveLocation(false)}
            disabled={switching}
            className="mt-2 text-sm font-semibold text-brand-700 underline disabled:opacity-50"
          >
            📍 {hasLocation ? dt.updateLocation : dt.saveLocation}
          </button>
        </div>
      )}

      {!editing && <p className="mt-2 text-sm text-slate-500">{summary}</p>}

      {editing && (
        <div className="mt-3 space-y-3">
          <Field label={t.deliveryFee} hint={t.deliveryFeeHint} value={fee} onChange={setFee} />
          <Field label={t.deliveryFree} hint={t.deliveryFreeHint} value={free} onChange={setFree} />
          <Field label={t.deliveryMin} hint={t.deliveryMinHint} value={min} onChange={setMin} />

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}

          <div className="flex gap-2">
            <Button size="sm" loading={saving} onClick={save}>
              {t.save}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setFee(paiseToInput(deliveryFeePaise));
                setFree(paiseToInput(freeDeliveryAbovePaise));
                setMin(paiseToInput(minOrderPaise));
                setEditing(false);
                setError('');
              }}
            >
              {t.no}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * One money field with its explanation under it.
 *
 * `inputMode="decimal"` rather than `type="number"`: prices here can carry
 * paise, and a number spinner offers a keypad with no decimal point on some
 * Android keyboards — the same reason the item price field is text.
 */
function Field({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-700">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="0"
        className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-base tabular-nums"
      />
      <span className="mt-1 block text-xs text-slate-500">{hint}</span>
    </label>
  );
}
