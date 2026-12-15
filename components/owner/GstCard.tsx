'use client';

/**
 * The owner's "GST bill" page, inside the Menu: one box for the shop's GST
 * number. Once saved, every bill — the till's, the orders', the customer's
 * own — is headed "Tax Invoice" and carries the number.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';
import { Spinner } from '@/components/ui/Spinner';
import { gstText, isGstin, normaliseGstin } from '@/lib/gst';
import { ownerDict } from '@/lib/owner-i18n';
import type { Locale } from '@/lib/i18n';

export function GstCard({ slug, locale, gstin }: { slug: string; locale: Locale; gstin: string }) {
  const g = gstText(locale);
  const t = ownerDict(locale);
  const router = useRouter();
  const { push } = useToast();
  const [value, setValue] = useState(gstin);
  const [saved, setSaved] = useState(gstin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(next: string) {
    const clean = normaliseGstin(next);
    if (clean && !isGstin(clean)) {
      setError(g.bad);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/owner/${slug}/gstin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gstin: clean }),
      });
      if (response.status === 422) {
        setError(g.bad);
        return;
      }
      if (!response.ok) throw new Error('save');
      setSaved(clean);
      setValue(clean);
      push(clean ? g.saved : g.removed, 'success');
      router.refresh();
    } catch {
      push(t.networkError, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-3 rounded-2xl bg-card p-3.5 shadow-card"
      onSubmit={(event) => {
        event.preventDefault();
        void save(value);
      }}
    >
      <p className="text-sm leading-relaxed text-slate-600">{g.help}</p>
      <label className="block text-sm font-semibold text-slate-700" htmlFor="gstin">
        {g.label}
      </label>
      <input
        id="gstin"
        value={value}
        onChange={(event) => {
          setValue(event.target.value.toUpperCase());
          setError('');
        }}
        maxLength={20}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        placeholder="19ABCDE1234F1Z5"
        className="h-11 w-full rounded-xl border border-slate-300 px-3 font-mono text-base tracking-wide"
        aria-invalid={Boolean(error)}
      />
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <button
        type="submit"
        disabled={busy || !value.trim() || normaliseGstin(value) === saved}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy && <Spinner className="h-4 w-4" />}
        {g.save}
      </button>
      {saved && (
        <button
          type="button"
          onClick={() => void save('')}
          disabled={busy}
          className="h-10 w-full rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
        >
          {g.remove}
        </button>
      )}
    </form>
  );
}
