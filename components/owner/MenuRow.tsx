'use client';

/**
 * One row of the owner Menu, the way a phone's own settings list looks:
 * a small coloured icon tile, a title, one short grey line under it, and on
 * the right an arrow, a switch or a small label. Every row has the same
 * height and the same parts, which is what makes the list read as calm
 * rather than busy (2026-12, after owners called the old menu "too busy").
 */

import Link from 'next/link';
import clsx from 'clsx';
import { ChevronRightIcon } from '@/components/ui/Icon';

export type RowTone = 'green' | 'amber' | 'sky' | 'violet' | 'rose' | 'slate';

const TONES: Record<RowTone, string> = {
  green: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  sky: 'bg-sky-50 text-sky-600',
  violet: 'bg-violet-50 text-violet-600',
  rose: 'bg-rose-50 text-rose-600',
  slate: 'bg-slate-100 text-slate-500',
};

export function MenuRow({
  icon: Icon,
  tone,
  title,
  subtitle,
  right,
  href,
  onClick,
  danger = false,
  role,
  ariaChecked,
}: {
  icon: (props: { className?: string }) => React.ReactNode;
  tone: RowTone;
  title: string;
  subtitle?: React.ReactNode;
  /** What sits on the right. Leave it out for an arrow. Pass `null` for nothing. */
  right?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  role?: 'switch';
  ariaChecked?: boolean;
}) {
  const body = (
    <>
      <span className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', TONES[tone])}>
        <Icon className="h-[1.15rem] w-[1.15rem]" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={clsx(
            'block text-[0.95rem] font-medium leading-snug',
            danger ? 'text-rose-700' : 'text-slate-800',
          )}
        >
          {title}
        </span>
        {subtitle && <span className="mt-0.5 block truncate text-xs text-slate-500">{subtitle}</span>}
      </span>
      {right === undefined ? <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-300" /> : right}
    </>
  );

  const className = 'flex min-h-[3.75rem] w-full items-center gap-3 px-3.5 py-2.5 text-left transition active:bg-slate-100 hover:bg-slate-50';

  if (href) {
    if (href.startsWith('tel:')) {
      return (
        <a href={href} className={className}>
          {body}
        </a>
      );
    }
    return (
      <Link href={href} className={className}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} role={role} aria-checked={ariaChecked} className={className}>
      {body}
    </button>
  );
}

/** The on/off pill a switch row shows on its right. Drawn only; the row is the control. */
export function SwitchKnob({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx('relative h-6 w-11 shrink-0 rounded-full transition', on ? 'bg-brand-600' : 'bg-slate-300')}
    >
      <span
        className={clsx(
          'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all',
          on ? 'left-[1.375rem]' : 'left-0.5',
        )}
      />
    </span>
  );
}

/** A small status word on the right of a row, before its arrow. */
export function StatusTag({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      <span
        className={clsx(
          'rounded-full px-2 py-0.5 text-[0.7rem] font-semibold',
          on ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
        )}
      >
        {children}
      </span>
      <ChevronRightIcon className="h-4 w-4 text-slate-300" />
    </span>
  );
}

/** A white rounded card that holds rows, with hairlines between them. */
export function MenuGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section>
      {title && (
        <h3 className="px-1 pb-2 text-[0.7rem] font-semibold uppercase tracking-wide text-slate-400">{title}</h3>
      )}
      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-card shadow-card">{children}</div>
    </section>
  );
}
