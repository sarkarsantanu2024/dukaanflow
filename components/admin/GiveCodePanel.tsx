'use client';

/**
 * A code for a shop that paid you without sending a request from its app.
 *
 * Find the shop, choose a month or a year, press the button: the server prices
 * it, makes the 4-digit code, and the same "Send this code" dialog as the
 * Payments list opens with the WhatsApp message written. The owner types the
 * code into their app and the plan turns on.
 */

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { SearchIcon } from '@/components/ui/Icon';
import { SendCodeModal, type IssuedCode } from '@/components/admin/SendCodeModal';
import { formatPaise } from '@/lib/money';
import { STANDARD_PLAN, amountForMonthsPaise } from '@/lib/plans';

export type CodeShop = {
  slug: string;
  name: string;
  ownerName: string;
  phone: string;
  customPricePaise: number | null;
  /** "Free until 12 Mar 2027", "Paid until …", "Expired 2 Jan 2027" — written on the server. */
  standing: string;
};

const PERIODS = [1, 12] as const;

export function GiveCodePanel({ shops, initialSlug }: { shops: CodeShop[]; initialSlug?: string }) {
  const router = useRouter();
  const { push } = useToast();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<CodeShop | null>(
    () => shops.find((shop) => shop.slug === initialSlug) ?? null,
  );
  const [months, setMonths] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedCode | null>(null);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    const digits = needle.replace(/\D/g, '');
    return shops
      .filter(
        (shop) =>
          shop.name.toLowerCase().includes(needle) ||
          shop.ownerName.toLowerCase().includes(needle) ||
          shop.slug.includes(needle) ||
          (digits.length >= 3 && shop.phone.includes(digits)),
      )
      .slice(0, 8);
  }, [query, shops]);

  async function make() {
    if (!picked) return;
    setBusy(true);
    try {
      const response = await fetch('/api/admin/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopSlug: picked.slug, months }),
      });
      const result = await response.json();
      if (!response.ok) {
        push(result.error ?? 'Could not make the code', 'error');
        return;
      }
      setIssued(result as IssuedCode);
      router.refresh();
    } catch {
      push('Network problem — please try again', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-glass p-4 shadow-raised">
      {picked ? (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold text-slate-900">{picked.name}</p>
              <p className="text-sm text-slate-600">
                {picked.ownerName && <>{picked.ownerName} · </>}
                {picked.phone}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{picked.standing}</p>
            </div>
            <button
              type="button"
              onClick={() => setPicked(null)}
              className="shrink-0 text-sm font-semibold text-brand-700 underline"
            >
              Change shop
            </button>
          </div>

          <div role="group" aria-label="How long they paid for" className="grid grid-cols-2 gap-2 sm:max-w-sm">
            {PERIODS.map((option) => {
              const active = months === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMonths(option)}
                  className={clsx(
                    'rounded-xl border-2 px-3 py-2.5 text-left transition',
                    active ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-card',
                  )}
                >
                  <span className="block text-sm font-semibold text-slate-900">
                    {option === 12 ? '1 year' : '1 month'}
                  </span>
                  <span className="block text-lg font-semibold tabular-nums text-slate-900">
                    {formatPaise(amountForMonthsPaise(STANDARD_PLAN, option, picked.customPricePaise))}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-sm text-slate-600">
            Check that{' '}
            <strong className="tabular-nums text-slate-900">
              {formatPaise(amountForMonthsPaise(STANDARD_PLAN, months, picked.customPricePaise))}
            </strong>{' '}
            reached your bank or your hand before you make the code.
          </p>

          <Button size="lg" onClick={() => void make()} loading={busy}>
            Make code
          </Button>
        </div>
      ) : (
        <>
          <label className="relative block sm:max-w-md">
            <span className="sr-only">Find the shop</span>
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Shop name, owner or phone number"
              className="w-full rounded-xl border border-slate-300 bg-card py-2.5 pl-10 pr-3"
            />
          </label>

          {query.trim() !== '' && (
            <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-card sm:max-w-md">
              {matches.length === 0 && <li className="px-3 py-3 text-sm text-slate-500">No shop found</li>}
              {matches.map((shop) => (
                <li key={shop.slug}>
                  <button
                    type="button"
                    onClick={() => {
                      setPicked(shop);
                      setMonths(1);
                      setQuery('');
                    }}
                    className="block w-full px-3 py-2.5 text-left hover:bg-slate-50"
                  >
                    <span className="block font-semibold text-slate-900">{shop.name}</span>
                    <span className="block text-xs text-slate-500">
                      {shop.ownerName && <>{shop.ownerName} · </>}
                      {shop.phone} · {shop.standing}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <SendCodeModal
        issued={issued}
        onClose={() => {
          setIssued(null);
          setPicked(null);
        }}
      />
    </div>
  );
}
