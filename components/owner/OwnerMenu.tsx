'use client';

/**
 * THE MENU — every once-in-a-while thing, behind one labelled button.
 *
 * WHY THIS EXISTS. Shop owners shown the app said it was "too technical" and
 * had "too many options". The header alone carried a logo, a language box, an
 * unlabelled switch, a sign-out icon, a gear, a bell and a house — seven
 * controls, five of them pictures with no words. A shopkeeper who does not read
 * icons had no way to tell the gear from the sign-out.
 *
 * NOTHING WAS REMOVED. The plan, the customer notice, the voice announcement,
 * the delivery terms, the language and signing out are all here, as big rows
 * with words on them, reachable from EVERY screen (the gear used to exist on
 * the home screen only). The header keeps only what is used daily: the shop's
 * name, open/closed, new orders, and this.
 *
 * SIGNING OUT ASKS FIRST. It used to be one tap on an icon beside the shutter
 * switch, and a shopkeeper who taps it by mistake is locked out until they find
 * their PIN.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { Drawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/Toast';
import { PhoneIcon, SignOutIcon } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import { MoreDrawer, type OwnerSettings } from './MoreDrawer';
import { OwnerPhotos } from './OwnerPhotos';
import { ownerDict } from '@/lib/owner-i18n';
import { supportDetails } from '@/lib/support';
import { LOCALE_LABELS, LOCALES, type Locale } from '@/lib/i18n';

function GroupTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="px-1 pb-1.5 pt-1 text-sm font-semibold text-slate-500">{children}</h3>;
}

export function OwnerMenu({
  slug,
  locale,
  shopName,
  ownerImageData,
  settings,
  open,
  onClose,
}: {
  slug: string;
  locale: Locale;
  /** Who is signed in, shown at the top of the drawer. */
  shopName: string;
  ownerImageData: string;
  settings: OwnerSettings;
  open: boolean;
  onClose: () => void;
}) {
  const t = ownerDict(locale);
  const router = useRouter();
  const { push } = useToast();
  const support = supportDetails();
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [busy, setBusy] = useState(false);

  function close() {
    setConfirmingSignOut(false);
    onClose();
  }

  /**
   * The owner's language is stored on the shop, so it follows them to any
   * phone they sign in from rather than living in one browser's storage.
   */
  async function changeLocale(next: Locale) {
    if (next === locale) return;
    try {
      await fetch(`/api/owner/${slug}/locale`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: next }),
      });
      router.refresh();
    } catch {
      push(t.networkError, 'error');
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await fetch('/api/owner/logout', { method: 'POST' });
      router.replace(`/owner/${slug}/login`);
      router.refresh();
    } catch {
      push(t.networkError, 'error');
      setBusy(false);
    }
  }

  return (
    // A SIDE DRAWER FROM THE RIGHT (2026-12, by request), not a pop-up in the
    // middle of the screen: it slides in from the side the Menu button is on,
    // and a tap on the shaded part of the screen, Escape or the phone's back
    // button closes it.
    <Drawer open={open} title={t.appMenuTitle} onClose={close} closeOnBack side>
      <div className="space-y-5">
        {/* Whose shop this is, the way every phone's side menu opens: the
            picture and the name first. */}
        <div className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-sm ring-1 ring-slate-200">
          {ownerImageData ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ownerImageData} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
          ) : (
            <span
              aria-hidden
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-xl font-semibold text-brand-800"
            >
              {shopName.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <p className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">{shopName}</p>
        </div>

        {/* MY SHOP — the plan, voice announcement, notice and delivery rows,
            exactly as they were under the gear. */}
        <section>
          <GroupTitle>{t.menuShopGroup}</GroupTitle>
          <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
            <MoreDrawer slug={slug} locale={locale} settings={settings} open onClose={close} />
          </div>
          <div className="mt-2">
            <OwnerPhotos slug={slug} locale={locale} />
          </div>
        </section>

        {/* LANGUAGE — three big buttons, each in its own script, instead of a
            small drop-down box. An owner finds their language by its letters. */}
        <section>
          <GroupTitle>{t.language}</GroupTitle>
          <div className="grid grid-cols-3 gap-2">
            {LOCALES.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => void changeLocale(option)}
                aria-pressed={option === locale}
                className={clsx(
                  'h-12 rounded-xl text-base font-semibold transition',
                  option === locale
                    ? 'bg-brand-600 text-white shadow-raised'
                    : 'bg-card text-slate-700 ring-1 ring-slate-200 hover:bg-brand-50',
                )}
              >
                {LOCALE_LABELS[option]}
              </button>
            ))}
          </div>
        </section>

        <section>
          <GroupTitle>{t.menuAppGroup}</GroupTitle>
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl bg-card ring-1 ring-slate-200">
            {support.phone && (
              <a
                href={`tel:+91${support.phone}`}
                className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-brand-50"
              >
                <PhoneIcon className="h-5 w-5 shrink-0 text-brand-600" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-slate-700">{t.menuHelp}</span>
                  <span className="block text-xs text-slate-500">{t.menuHelpHint}</span>
                </span>
              </a>
            )}

            {confirmingSignOut ? (
              <div className="space-y-3 px-4 py-3.5">
                <p className="text-sm font-medium text-slate-800">{t.menuSignOutConfirm}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingSignOut(false)}
                    className="h-11 rounded-xl bg-card font-semibold text-slate-700 ring-1 ring-slate-300"
                  >
                    {t.menuSignOutNo}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    disabled={busy}
                    className="flex h-11 items-center justify-center gap-2 rounded-xl bg-red-600 font-semibold text-white disabled:opacity-60"
                  >
                    {busy && <Spinner className="h-4 w-4" />}
                    {t.menuSignOutYes}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingSignOut(true)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-red-50"
              >
                <SignOutIcon className="h-5 w-5 shrink-0 text-red-600" />
                <span className="font-medium text-red-700">{t.signOut}</span>
              </button>
            )}
          </div>
        </section>
      </div>
    </Drawer>
  );
}
