"use client";

/**
 * The owner app's top bar: ONE row, and every control on it has a word.
 *
 * WHY IT CHANGED (2026-12). Owners shown the app said it was too technical and
 * had too many options. This bar was the first thing they saw, and it was two
 * rows carrying a logo, a language box, a switch with no label, a sign-out
 * icon, a gear, a bell and a house. Most of those were pictures a shopkeeper
 * had to guess at, and the sign-out sat right next to the shop's open/closed
 * switch, one slip of the thumb away.
 *
 * WHAT STAYED IN THE BAR is what an owner uses every day:
 *   - the shop's picture and name (the phone gets handed around, and "which
 *     shop am I in" is a real question),
 *   - Open / Closed, now with the word beside the switch,
 *   - the new-order bell,
 *   - a "Menu" button, with the word under the icon.
 *
 * EVERYTHING ELSE MOVED INTO THE MENU (`OwnerMenu`), not away: language, plan,
 * customer notice, voice announcement, delivery terms, help and sign out. Home
 * moved to the bottom tab bar, which is where every phone app keeps it.
 */

import { useRef } from "react";
import { MenuIcon } from "@/components/ui/Icon";
import { ShopClock } from "./ShopClock";
import { OwnerBell } from "./OwnerBell";
import { useStickyTop } from "@/components/ui/useStickyTop";
import { ShutterSwitch } from "./ShutterSwitch";
import { ownerDict } from "@/lib/owner-i18n";
import type { Locale } from "@/lib/i18n";

export function OwnerHeader({
  slug,
  locale,
  shopName,
  ownerClosed,
  ownerImageData,
  atHome,
  onOpenMenu,
  hideShutter = false,
}: {
  /** A counter helper does not open or close the shop. */
  hideShutter?: boolean;
  slug: string;
  locale: Locale;
  /** The shop this owner is signed into, shown on every screen. */
  shopName: string;
  /** The shopkeeper's own shutter. True means customers see a closed sign. */
  ownerClosed: boolean;
  /**
   * The owner's photo as a data URL, or '' when they have not set one. Blank
   * falls back to the shop's initial on a brand tile, the same stand-in the
   * storefront uses.
   */
  ownerImageData: string;
  /** The home screen carries the date and time badge; nowhere else does. */
  atHome: boolean;
  onOpenMenu: () => void;
}) {
  const t = ownerDict(locale);
  // Things that stick under this header read its real height. See `useStickyTop`.
  const headerRef = useRef<HTMLElement>(null);
  useStickyTop(headerRef);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-20 border-b border-slate-200 bg-white"
    >
      {/* `relative` so the clock can hang off the bottom edge. See `ShopClock`. */}
      <div className="relative">
        {atHome && <ShopClock locale={locale} />}

        <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2 sm:px-4">
          {ownerImageData ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={ownerImageData}
              alt=""
              className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
            />
          ) : (
            <span
              aria-hidden
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-lg font-semibold text-brand-800"
            >
              {shopName.trim().charAt(0).toUpperCase()}
            </span>
          )}

          <span className="min-w-0 flex-1 truncate text-base font-semibold leading-tight text-slate-900">
            {shopName}
          </span>

          {!hideShutter && <ShutterSwitch slug={slug} locale={locale} ownerClosed={ownerClosed} />}

          <OwnerBell slug={slug} locale={locale} />

          {/* Icon only (the word under it came off, 2026-12, by request). The
              name is still there for screen readers. */}
          <button
            type="button"
            onClick={onOpenMenu}
            aria-haspopup="dialog"
            aria-label={t.menuOpen}
            title={t.menuOpen}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 active:scale-95"
          >
            <MenuIcon className="h-6 w-6" />
          </button>
        </div>
      </div>
    </header>
  );
}
