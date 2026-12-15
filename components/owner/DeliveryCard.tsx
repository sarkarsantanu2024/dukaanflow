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
import { PinIcon, TruckIcon } from '@/components/ui/Icon';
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
      router.refresh();
    } catch {
      setError(t.networkError);
    } finally {
      setSaving(false);
    }
  }

  if (!deliveryEnabled) {
    return <p className="rounded-2xl bg-card p-4 text-sm text-slate-600 shadow-card">{t.deliveryOff}</p>;
  }

  // ITS OWN PAGE INSIDE THE MENU (2026-12). It used to sit in the Menu's list
  // as a tinted box with a heading, a button, two lines of help and a link,
  // which made the whole list look busy. Now the list shows one row ("Home
  // delivery · On") and the detail lives here, in three plain cards.
  return (
    <div className="space-y-4">
      {/* THE OWNER'S OWN SWITCH, usable any time the shop is open: off when
          nobody can go out, on again when they are back. */}
      <section className="rounded-2xl bg-card p-4 shadow-card">
        <div className="flex items-center gap-3">
          <span
            className={
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' +
              (on ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500')
            }
          >
            <TruckIcon className="h-5 w-5" />
          </span>
          <p className="min-w-0 flex-1 font-semibold text-slate-900">{on ? dt.on : dt.off}</p>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {!hasLocation ? dt.needLocation : on ? dt.onHint : dt.offHint}
        </p>
        <button
          type="button"
          onClick={() => void setSwitch(!on)}
          disabled={switching}
          className={
            'mt-3 h-11 w-full rounded-xl text-sm font-semibold transition disabled:opacity-50 ' +
            (on ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' : 'bg-brand-600 text-white hover:bg-brand-700')
          }
        >
          {switching ? '…' : on ? dt.turnOff : dt.turnOn}
        </button>
      </section>

      {/* The shop's location, which the 2 km limit is measured from. */}
      <section className="rounded-2xl bg-card p-4 shadow-card">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <PinIcon className="h-5 w-5" />
          </span>
          <p className="min-w-0 flex-1 text-sm font-medium text-slate-800">
            {hasLocation ? dt.locationSaved : dt.noLocation}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void saveLocation(false)}
          disabled={switching}
          className="mt-3 h-10 w-full rounded-xl bg-slate-100 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50"
        >
          {hasLocation ? dt.updateLocation : dt.saveLocation}
        </button>
      </section>

      {/* What it costs the customer. Always open here: this page exists to
          set it, so a second "change" tap would only be in the way. */}
      <section className="space-y-3 rounded-2xl bg-card p-4 shadow-card">
        <h3 className="text-sm font-semibold text-slate-900">{dt.chargeTitle}</h3>
        <Field label={t.deliveryFee} hint={t.deliveryFeeHint} value={fee} onChange={setFee} />
        <Field label={t.deliveryFree} hint={t.deliveryFreeHint} value={free} onChange={setFree} />
        <Field label={t.deliveryMin} hint={t.deliveryMinHint} value={min} onChange={setMin} />
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
        <Button loading={saving} onClick={save} className="w-full">
          {t.save}
        </Button>
      </section>
    </div>
  );
}

/** "Within 2 km · ₹20 charge", the one grey line the Menu's list shows for delivery. */
export function deliverySummary(
  locale: Locale,
  s: { hasShopLocation: boolean; deliveryFeePaise: number },
): string {
  const dt = deliveryText(locale);
  if (!s.hasShopLocation) return dt.noLocation;
  const charge = s.deliveryFeePaise > 0 ? `${formatPaise(s.deliveryFeePaise)} ${dt.chargeWord}` : dt.freeWord;
  return `${dt.radius} · ${charge}`;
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
