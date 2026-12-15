'use client';

/**
 * The owner deletes their own shop. Required by Google Play for any app that
 * creates accounts, and the owner's right besides.
 *
 * Two locks before anything happens: the word DELETE typed out, and the PIN
 * entered again. Both are checked by the server too.
 */

import { useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { AlertIcon } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import { menuText } from '@/lib/menu-text';
import type { Locale } from '@/lib/i18n';

export function DeleteShopCard({ slug, locale }: { slug: string; locale: Locale }) {
  const m = menuText(locale);
  const { push } = useToast();
  const [word, setWord] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const ready = word.trim().toUpperCase() === 'DELETE' && /^\d{6}$/.test(pin);

  async function remove() {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/owner/${slug}/account`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, confirm: 'DELETE' }),
      });
      if (res.ok) {
        push(m.deleteDone, 'success');
        // A full page load, not a client navigation: every screen that knew
        // about this shop must forget it.
        window.location.replace('/');
        return;
      }
      if (res.status === 401) setError(m.deleteWrongPin);
      else if (res.status === 403) setError(m.deleteDemo);
      else {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? 'Something went wrong');
      }
    } catch {
      setError('Network error');
    }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-200">
        <AlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        <p className="text-sm leading-relaxed text-rose-900">{m.deleteWarn}</p>
      </div>

      <div className="space-y-3 rounded-2xl bg-card p-4 shadow-card">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">{m.deleteTypeLabel}</span>
          <input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base tracking-widest focus:border-rose-500 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">{m.deletePinLabel}</span>
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            type="password"
            autoComplete="current-password"
            className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base tracking-[0.4em] focus:border-rose-500 focus:outline-none"
          />
        </label>
        {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
        <button
          type="button"
          onClick={() => void remove()}
          disabled={!ready || busy}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-600 text-base font-semibold text-white disabled:opacity-40"
        >
          {busy && <Spinner className="h-4 w-4" />}
          {m.deleteButton}
        </button>
      </div>
    </div>
  );
}
