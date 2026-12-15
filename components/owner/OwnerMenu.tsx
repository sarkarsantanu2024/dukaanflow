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
import {
  ArrowLeftIcon,
  CameraIcon,
  ChevronRightIcon,
  PhoneIcon,
  SignOutIcon,
  TrashIcon,
} from '@/components/ui/Icon';
import { DeleteShopCard } from './DeleteShopCard';
import { StaffCard } from './StaffCard';
import { GstCard } from './GstCard';
import { gstText } from '@/lib/gst';
import { staffText } from '@/lib/staff-text';
import { Spinner } from '@/components/ui/Spinner';
import { MoreDrawer, type MenuPage, type OwnerSettings } from './MoreDrawer';
import { MenuGroup, MenuRow } from './MenuRow';
import { NoticeCard } from './NoticeCard';
import { DeliveryCard } from './DeliveryCard';
import { OwnerPhotos } from './OwnerPhotos';
import { ownerDict } from '@/lib/owner-i18n';
import { menuText } from '@/lib/menu-text';
import { deliveryText } from '@/lib/delivery-text';
import { supportDetails } from '@/lib/support';
import { LOCALE_LABELS, LOCALES, type Locale } from '@/lib/i18n';

export function OwnerMenu({
  slug,
  locale,
  shopName,
  ownerImageData,
  settings,
  open,
  onClose,
  staffName = null,
}: {
  slug: string;
  locale: Locale;
  /**
   * Set when a counter helper is signed in. Their Menu is only who they are,
   * help, and signing out: every setting here is the owner's.
   */
  staffName?: string | null;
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
  const [page, setPage] = useState<'main' | MenuPage | 'delete'>('main');
  const m = menuText(locale);

  function close() {
    setConfirmingSignOut(false);
    setPage('main');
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

  const pageTitle =
    page === 'notice'
      ? t.noticeTitle
      : page === 'delivery'
        ? deliveryText(locale).title
        : page === 'photos'
          ? t.photosTitle
          : page === 'delete'
            ? m.deleteTitle
            : page === 'staff'
              ? staffText(locale).title
              : page === 'gst'
                ? gstText(locale).title
                : t.appMenuTitle;

  if (staffName) {
    const s = staffText(locale);
    return (
      <Drawer open={open} title={t.appMenuTitle} onClose={close} closeOnBack side>
        <div className="space-y-6">
          <div className="rounded-2xl bg-card p-3.5 shadow-card">
            <span className="block truncate text-base font-semibold text-slate-900">{shopName}</span>
            <span className="mt-0.5 block truncate text-sm text-slate-600">{s.signedInAs(staffName)}</span>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">{s.helperNote}</p>
          </div>
          <MenuGroup title={t.menuAppGroup}>
            {support.phone && (
              <MenuRow
                icon={PhoneIcon}
                tone="green"
                title={t.menuHelp}
                subtitle={`+91 ${support.phone}`}
                href={`tel:+91${support.phone}`}
              />
            )}
            {confirmingSignOut ? (
              <div className="space-y-3 px-3.5 py-3">
                <p className="text-sm font-medium text-slate-800">{t.menuSignOutConfirm}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingSignOut(false)}
                    className="h-10 rounded-xl bg-slate-100 text-sm font-semibold text-slate-700"
                  >
                    {t.menuSignOutNo}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    disabled={busy}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {busy && <Spinner className="h-4 w-4" />}
                    {t.menuSignOutYes}
                  </button>
                </div>
              </div>
            ) : (
              <MenuRow
                icon={SignOutIcon}
                tone="rose"
                title={t.signOut}
                danger
                right={null}
                onClick={() => setConfirmingSignOut(true)}
              />
            )}
          </MenuGroup>
        </div>
      </Drawer>
    );
  }

  return (
    // A SIDE DRAWER FROM THE RIGHT (2026-12, by request): it slides in from
    // the side the Menu button is on, and a tap on the shaded part of the
    // screen, Escape or the phone's back button closes it.
    //
    // A LIST, AND PAGES BEHIND IT (2026-12). Owners said the Menu looked busy
    // and not professional. Every setting is now one row of the same shape;
    // the notice, delivery and photos each open their own page here, with a
    // back arrow, the way a phone's own settings app works.
    <Drawer open={open} title={pageTitle} onClose={close} closeOnBack side>
      {page !== 'main' ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setPage('main')}
            className="-ml-1 inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            {m.back}
          </button>

          {page === 'notice' && (
            <NoticeCard
              slug={slug}
              locale={locale}
              noticeText={settings.noticeText}
              noticeFrom={settings.noticeFrom}
              noticeTo={settings.noticeTo}
              onDone={() => setPage('main')}
            />
          )}
          {page === 'delivery' && (
            <DeliveryCard
              slug={slug}
              locale={locale}
              deliveryEnabled={settings.deliveryEnabled}
              ownerDeliveryOn={settings.ownerDeliveryOn}
              hasShopLocation={settings.hasShopLocation}
              deliveryFeePaise={settings.deliveryFeePaise}
              freeDeliveryAbovePaise={settings.freeDeliveryAbovePaise}
              minOrderPaise={settings.minOrderPaise}
            />
          )}
          {page === 'photos' && <OwnerPhotos slug={slug} locale={locale} />}
          {page === 'delete' && <DeleteShopCard slug={slug} locale={locale} />}
          {page === 'staff' && <StaffCard slug={slug} locale={locale} />}
          {page === 'gst' && <GstCard slug={slug} locale={locale} gstin={settings.gstin ?? ''} />}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Whose shop this is, the way every phone's side menu opens: the
              picture and the name first. A tap changes the photos. */}
          <button
            type="button"
            onClick={() => setPage('photos')}
            className="flex w-full items-center gap-3.5 rounded-2xl bg-card p-3.5 text-left shadow-card transition hover:bg-slate-50"
          >
            <span className="relative shrink-0">
              {ownerImageData ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={ownerImageData} alt="" className="h-14 w-14 rounded-full object-cover" />
              ) : (
                <span
                  aria-hidden
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-xl font-semibold text-brand-800"
                >
                  {shopName.trim().charAt(0).toUpperCase()}
                </span>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-slate-600 shadow ring-1 ring-slate-200">
                <CameraIcon className="h-3.5 w-3.5" />
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-semibold text-slate-900">{shopName}</span>
              <span className="mt-0.5 block truncate text-xs text-slate-500">{m.editPhotos}</span>
            </span>
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-300" />
          </button>

          <MoreDrawer slug={slug} locale={locale} settings={settings} onOpenPage={setPage} />

          {/* LANGUAGE — one segmented control, each option in its own script:
              an owner finds their language by its letters. */}
          <section>
            <h3 className="px-1 pb-2 text-[0.7rem] font-semibold uppercase tracking-wide text-slate-400">
              {t.language}
            </h3>
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-card p-1 shadow-card">
              {LOCALES.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => void changeLocale(option)}
                  aria-pressed={option === locale}
                  className={clsx(
                    'h-10 rounded-xl text-[0.95rem] font-semibold transition',
                    option === locale ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50',
                  )}
                >
                  {LOCALE_LABELS[option]}
                </button>
              ))}
            </div>
          </section>

          <MenuGroup title={t.menuAppGroup}>
            {support.phone && (
              <MenuRow
                icon={PhoneIcon}
                tone="green"
                title={t.menuHelp}
                subtitle={`+91 ${support.phone}`}
                href={`tel:+91${support.phone}`}
              />
            )}

            {/* SIGNING OUT ASKS FIRST: one stray tap would lock an owner out
                until they find their PIN. */}
            {confirmingSignOut ? (
              <div className="space-y-3 px-3.5 py-3">
                <p className="text-sm font-medium text-slate-800">{t.menuSignOutConfirm}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingSignOut(false)}
                    className="h-10 rounded-xl bg-slate-100 text-sm font-semibold text-slate-700"
                  >
                    {t.menuSignOutNo}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    disabled={busy}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {busy && <Spinner className="h-4 w-4" />}
                    {t.menuSignOutYes}
                  </button>
                </div>
              </div>
            ) : (
              <MenuRow
                icon={SignOutIcon}
                tone="rose"
                title={t.signOut}
                danger
                right={null}
                onClick={() => setConfirmingSignOut(true)}
              />
            )}

            <MenuRow
              icon={TrashIcon}
              tone="slate"
              title={m.deleteRow}
              subtitle={m.deleteRowSub}
              onClick={() => setPage('delete')}
            />
          </MenuGroup>
        </div>
      )}
    </Drawer>
  );
}
