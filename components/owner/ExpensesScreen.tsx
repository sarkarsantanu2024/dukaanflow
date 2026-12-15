'use client';

/**
 * EXPENSES & EARNINGS — "how much did I actually make this month?"
 *
 * The owner notes money going out (stock bought, rent, electricity, wages) and
 * sees this month's sales, what went out, and what is left. Last month sits
 * underneath for comparison. The sales figure is the same one the Home screen
 * adds up (`takingsBetween`), so the two can never disagree.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { useToast } from '@/components/ui/Toast';
import { Spinner } from '@/components/ui/Spinner';
import { TrashIcon } from '@/components/ui/Icon';
import { formatPaise, parsePaise } from '@/lib/money';
import { EXPENSE_KINDS, type ExpenseKind, type MonthSummary } from '@/lib/expense-kinds';
import { expenseText } from '@/lib/expense-text';
import { ownerDict } from '@/lib/owner-i18n';
import type { Locale } from '@/lib/i18n';

type Row = { id: string; amountPaise: number; kind: string; note: string; day: string };

function Summary({ label, summary, locale }: { label: string; summary: MonthSummary; locale: Locale }) {
  const e = expenseText(locale);
  const negative = summary.earnedPaise < 0;
  return (
    <section className="rounded-2xl bg-card p-4 shadow-card">
      <h2 className="text-sm font-semibold text-slate-500">{label}</h2>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className="text-xs text-slate-500">{e.sales}</dt>
          <dd className="text-lg font-semibold tabular-nums text-slate-900">{formatPaise(summary.salesPaise)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{e.spent}</dt>
          <dd className="text-lg font-semibold tabular-nums text-rose-700">{formatPaise(summary.spentPaise)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{negative ? e.lost : e.earned}</dt>
          <dd
            className={clsx(
              'text-lg font-bold tabular-nums',
              negative ? 'text-rose-700' : 'text-emerald-700',
            )}
            data-testid="earned"
          >
            {formatPaise(Math.abs(summary.earnedPaise))}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function ExpensesScreen({
  slug,
  locale,
  today,
  current,
  previous,
  expenses,
}: {
  slug: string;
  locale: Locale;
  /** "YYYY-MM-DD" on the shop's clock, the date box's default. */
  today: string;
  current: MonthSummary;
  previous: MonthSummary;
  expenses: Row[];
}) {
  const e = expenseText(locale);
  const t = ownerDict(locale);
  const router = useRouter();
  const { push } = useToast();

  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<ExpenseKind>('STOCK');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState<string | null>(null);

  async function save() {
    const amountPaise = parsePaise(amount);
    if (amountPaise === null || amountPaise < 100) {
      push(e.amount, 'error');
      return;
    }
    setBusy('add');
    try {
      const response = await fetch(`/api/owner/${slug}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountPaise, kind, note: note.trim(), day }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        push(payload.error ?? t.networkError, 'error');
        return;
      }
      setAmount('');
      setNote('');
      push(e.saved, 'success');
      router.refresh();
    } catch {
      push(t.networkError, 'error');
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setBusy(id);
    try {
      const response = await fetch(`/api/owner/${slug}/expenses`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!response.ok) push(t.networkError, 'error');
      else router.refresh();
    } catch {
      push(t.networkError, 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-slate-900">{e.title}</h1>

      <Summary label={e.thisMonth} summary={current} locale={locale} />
      <p className="px-1 text-xs leading-relaxed text-slate-500">{e.earnedNote}</p>

      <form
        className="space-y-3 rounded-2xl bg-card p-4 shadow-card"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2 className="text-base font-semibold text-slate-900">{e.addTitle}</h2>

        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={e.kind}>
          {EXPENSE_KINDS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={kind === option}
              onClick={() => setKind(option)}
              className={clsx(
                'rounded-full border px-3 py-1.5 text-sm font-medium',
                kind === option
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700',
              )}
            >
              {e.kinds[option]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">{e.amount}</span>
            <input
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
              placeholder="0"
              aria-label={e.amount}
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">{e.date}</span>
            <input
              type="date"
              value={day}
              max={today}
              onChange={(event) => setDay(event.target.value)}
              aria-label={e.date}
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-slate-600">{e.note}</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={80}
            placeholder={e.notePlaceholder}
            aria-label={e.note}
            className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </label>

        <button
          type="submit"
          disabled={busy !== null || !amount.trim()}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-semibold text-white disabled:opacity-60"
        >
          {busy === 'add' && <Spinner className="h-4 w-4" />}
          {e.save}
        </button>
      </form>

      <section className="rounded-2xl bg-card shadow-card">
        {expenses.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">{e.none}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {expenses.map((row) => (
              <li key={row.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {e.kinds[row.kind as ExpenseKind] ?? row.kind}
                    {row.note && <span className="font-normal text-slate-500"> · {row.note}</span>}
                  </p>
                  <p className="text-xs text-slate-500">{row.day}</p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-rose-700">{formatPaise(row.amountPaise)}</span>
                <button
                  type="button"
                  onClick={() => void remove(row.id)}
                  disabled={busy !== null}
                  aria-label={e.remove}
                  title={e.remove}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-60"
                >
                  {busy === row.id ? <Spinner className="h-4 w-4" /> : <TrashIcon className="h-4 w-4" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Summary label={e.lastMonth} summary={previous} locale={locale} />
    </div>
  );
}
