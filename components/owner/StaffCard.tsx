'use client';

/**
 * The owner's "Counter helpers" page, inside the Menu.
 *
 * Add a helper by name and the app draws them a six-digit PIN, shown once.
 * The helper then signs in on the app's start screen with the SHOP's phone
 * number and that PIN, and gets the counter and the orders and nothing else.
 */

import { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { Spinner } from '@/components/ui/Spinner';
import { KeyIcon, TrashIcon } from '@/components/ui/Icon';
import { ownerDict } from '@/lib/owner-i18n';
import { staffText } from '@/lib/staff-text';
import type { Locale } from '@/lib/i18n';

type Helper = { id: string; name: string };

export function StaffCard({ slug, locale }: { slug: string; locale: Locale }) {
  const t = ownerDict(locale);
  const s = staffText(locale);
  const { push } = useToast();

  const [helpers, setHelpers] = useState<Helper[] | null>(null);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  /** The PIN just drawn, shown once until the owner taps Done. */
  const [shown, setShown] = useState<{ name: string; pin: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void fetch(`/api/owner/${slug}/staff`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('load'))))
      .then((data: { staff: Helper[]; phone: string }) => {
        if (!alive) return;
        setHelpers(data.staff);
        setPhone(data.phone);
      })
      .catch(() => alive && push(t.networkError, 'error'));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function call(method: 'POST' | 'PATCH' | 'DELETE', body: object) {
    const response = await fetch(`/api/owner/${slug}/staff`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : t.networkError);
    return data;
  }

  async function add() {
    if (!name.trim()) return;
    setBusy('add');
    try {
      const made = (await call('POST', { name: name.trim() })) as Helper & { pin: string };
      setHelpers((list) => [...(list ?? []), { id: made.id, name: made.name }]);
      setShown({ name: made.name, pin: made.pin });
      setName('');
    } catch (error) {
      push((error as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  async function newPin(helper: Helper) {
    setBusy(helper.id);
    try {
      const made = (await call('PATCH', { id: helper.id })) as Helper & { pin: string };
      setShown({ name: made.name, pin: made.pin });
    } catch (error) {
      push((error as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  async function remove(helper: Helper) {
    setBusy(helper.id);
    try {
      await call('DELETE', { id: helper.id });
      setHelpers((list) => (list ?? []).filter((h) => h.id !== helper.id));
      setRemoving(null);
    } catch (error) {
      push((error as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  if (shown) {
    return (
      <div className="space-y-4 rounded-2xl bg-card p-4 text-center shadow-card">
        <p className="text-sm font-semibold text-slate-700">{s.pinFor(shown.name)}</p>
        <p className="font-mono text-4xl font-bold tracking-[0.3em] text-slate-900" data-testid="staff-pin">
          {shown.pin}
        </p>
        {phone && <p className="text-sm text-slate-700">{s.signInHow(phone)}</p>}
        <p className="text-xs text-amber-700">{s.pinNote}</p>
        <button
          type="button"
          onClick={() => setShown(null)}
          className="h-11 w-full rounded-xl bg-brand-600 text-sm font-semibold text-white"
        >
          {s.done}
        </button>
      </div>
    );
  }

  const full = (helpers?.length ?? 0) >= 5;

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-slate-600">{s.intro}</p>

      <div className="divide-y divide-slate-100 rounded-2xl bg-card shadow-card">
        {helpers === null ? (
          <div className="flex justify-center p-4">
            <Spinner className="h-5 w-5" />
          </div>
        ) : helpers.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">{s.none}</p>
        ) : (
          helpers.map((helper) => (
            <div key={helper.id} className="space-y-2 p-3.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">{helper.name}</span>
                <button
                  type="button"
                  onClick={() => void newPin(helper)}
                  disabled={busy !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-sm font-semibold text-slate-700 disabled:opacity-60"
                >
                  {busy === helper.id ? <Spinner className="h-4 w-4" /> : <KeyIcon className="h-4 w-4" />}
                  {s.newPin}
                </button>
                <button
                  type="button"
                  onClick={() => setRemoving(helper.id)}
                  disabled={busy !== null}
                  aria-label={s.remove}
                  title={s.remove}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>
              {removing === helper.id && (
                <div className="space-y-2 rounded-xl bg-rose-50 p-3">
                  <p className="text-sm font-medium text-rose-800">{s.removeConfirm(helper.name)}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRemoving(null)}
                      className="h-10 rounded-xl bg-white text-sm font-semibold text-slate-700"
                    >
                      {s.no}
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(helper)}
                      disabled={busy !== null}
                      className="flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      {busy === helper.id && <Spinner className="h-4 w-4" />}
                      {s.yes}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {full ? (
        <p className="text-sm text-slate-500">{s.limit}</p>
      ) : (
        <form
          className="space-y-2 rounded-2xl bg-card p-3.5 shadow-card"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <label className="block text-sm font-semibold text-slate-700" htmlFor="staff-name">
            {s.nameLabel}
          </label>
          <input
            id="staff-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={30}
            placeholder={s.namePlaceholder}
            className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
          />
          <button
            type="submit"
            disabled={busy !== null || !name.trim()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy === 'add' && <Spinner className="h-4 w-4" />}
            {s.add}
          </button>
        </form>
      )}
    </div>
  );
}
