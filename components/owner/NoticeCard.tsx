'use client';

/**
 * The notice a shopkeeper writes for their own customers.
 *
 * This replaced an open/close card. That card carried a shutter switch and the
 * shop's hours — but the hours are set once by the operator when the shop is
 * onboarded and then almost never change, and the switch duplicated the Pause
 * the console already has. Two controls for the operator's job, on the owner's
 * screen, doing nothing an owner needed.
 *
 * What an owner does need, weekly, is to tell their customers something: no
 * delivery this week, puja orders close Friday, back from the village on the
 * 5th. That is this card.
 *
 * THE DATES ARE THE POINT. A notice with no end is one nobody takes down, and a
 * stale notice is worse than none because customers believe it. The storefront
 * shows this only inside the range — see `lib/notice.ts`, which both sides read
 * so they can never disagree about whether it is running.
 *
 * Dates are "YYYY-MM-DD", the format `<input type="date">` speaks natively, so
 * the phone renders its own calendar and nothing has to parse "next Friday".
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { handledExpiredSession } from './sessionGuard';
import { ownerDict } from '@/lib/owner-i18n';
import { noticeState } from '@/lib/notice';
import { formatDay } from '@/lib/time';
import type { Locale } from '@/lib/i18n';

export function NoticeCard({
  slug,
  locale,
  noticeText,
  /** "YYYY-MM-DD" each, or blank when the owner gave no bound. */
  noticeFrom,
  noticeTo,
  onDone,
}: {
  slug: string;
  locale: Locale;
  noticeText: string;
  noticeFrom: string;
  noticeTo: string;
  /** Back to the Menu's list, after a save or a cancel. */
  onDone: () => void;
}) {
  const t = ownerDict(locale);
  const router = useRouter();
  const { push } = useToast();

  const editing = true;
  const setEditing = (open: boolean) => {
    if (!open) onDone();
  };
  const [text, setText] = useState(noticeText);
  const [from, setFrom] = useState(noticeFrom);
  const [to, setTo] = useState(noticeTo);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Read from the saved values, not from what is being typed: the card is
  // reporting what customers can see right now, which does not change until a
  // save goes through.
  const state = noticeState({
    noticeText,
    noticeFrom: noticeFrom ? new Date(`${noticeFrom}T00:00:00.000Z`) : null,
    noticeTo: noticeTo ? new Date(`${noticeTo}T00:00:00.000Z`) : null,
  });

  async function save(next: { text: string; from: string; to: string }) {
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/owner/${slug}/notice`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noticeText: next.text,
          noticeFrom: next.from,
          noticeTo: next.to,
        }),
      });
      if (handledExpiredSession({ response, slug, t, push })) return;

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        errors?: Record<string, string>;
      };
      if (!response.ok) {
        setError(
          payload.errors?.noticeTo ?? payload.errors?.noticeText ?? payload.error ?? t.networkError,
        );
        return;
      }

      push(next.text ? t.noticeSaved : t.noticeRemoved, 'success');
      setEditing(false);
      router.refresh();
    } catch {
      setError(t.networkError);
    } finally {
      setSaving(false);
    }
  }

  /** "From 01/09/2026 until 05/09/2026", or whichever half was given. */
  const when = [
    noticeFrom ? `${t.noticeFrom} ${formatDay(`${noticeFrom}T00:00:00.000Z`)}` : '',
    noticeTo ? `${t.noticeTo} ${formatDay(`${noticeTo}T00:00:00.000Z`)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="space-y-3">
      {/* THE PAGE OPENS STRAIGHT ON THE FORM (2026-12). The Menu's list row
          already showed the notice and opened this page, so a second "tap to
          write" step here would only be one more tap. What customers see now
          is said once, plainly, above the box — a notice written but not yet
          showing looks exactly like one that is. */}
      {noticeText && (
        <p
          className={
            'rounded-xl px-3 py-2 text-xs font-medium ' +
            (state === 'live' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')
          }
        >
          {state === 'live' ? t.noticeLive : state === 'scheduled' ? t.noticeScheduled : t.noticeFinished}
          {when && ` · ${when}`}
        </p>
      )}

      {editing && (
        <div className="space-y-4 rounded-2xl bg-card p-4 shadow-card">
          <div>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={t.noticePlaceholder}
              aria-label={t.noticeLabel}
              maxLength={200}
              rows={3}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
            />
            <p className="mt-1 text-xs text-slate-500">{t.noticeHint}</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-medium text-slate-600">
              {t.noticeFrom}
              <input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="mt-1 h-10 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-slate-600">
              {t.noticeTo}
              <input
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="mt-1 h-10 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-sm"
              />
            </label>
          </div>
          <p className="-mt-2 text-xs leading-relaxed text-slate-500">{t.noticeDatesHint}</p>

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}

          {/* No Cancel button: the back arrow above already leaves without
              saving. */}
          <Button loading={saving} onClick={() => save({ text, from, to })} className="w-full">
            {t.saveItem}
          </Button>
        </div>
      )}

      {/* Taking a notice down is one tap, and clears the dates with it: dates
          left behind a removed notice would silently re-hang the next one
          somebody writes. */}
      {noticeText && (
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            setText('');
            setFrom('');
            setTo('');
            void save({ text: '', from: '', to: '' });
          }}
          className="h-11 w-full rounded-2xl bg-card text-sm font-semibold text-rose-600 shadow-card transition hover:bg-rose-50 disabled:opacity-50"
        >
          {t.noticeRemove}
        </button>
      )}
    </section>
  );
}
