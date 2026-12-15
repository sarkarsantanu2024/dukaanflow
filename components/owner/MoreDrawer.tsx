'use client';

/**
 * The "My shop" rows of the owner Menu: plan, new-order alert, customer
 * notice and home delivery.
 *
 * WHAT BELONGS IN HERE IS DECIDED BY HOW OFTEN IT IS TOUCHED, not by how
 * important it is. Paying for the plan is the most important thing in the
 * product to us and among the rarest to an owner; the customer notice is
 * rewritten every few weeks; the delivery terms are set once.
 *
 * ONE ROW EACH, ONE SHORT LINE EACH (2026-12). Owners said the Menu looked
 * busy and not professional: the notice and delivery used to open in place,
 * with coloured boxes, buttons and paragraphs of help inside the list. Now
 * each is a single row showing its state ("Off", "No notice"), and a tap
 * opens its own page inside the Menu — see `OwnerMenu`.
 */

import { AlertIcon, ChartIcon, PdfIcon, QrIcon, RupeeIcon, TruckIcon, UsersIcon } from '@/components/ui/Icon';
import { expenseText } from '@/lib/expense-text';
import { gstText } from '@/lib/gst';
import { staffText } from '@/lib/staff-text';
import { AnnounceToggle } from './AnnounceToggle';
import { deliverySummary } from './DeliveryCard';
import { MenuGroup, MenuRow, StatusTag } from './MenuRow';
import { DELIVERY_AVAILABLE } from '@/lib/delivery';
import { deliveryText } from '@/lib/delivery-text';
import { menuText } from '@/lib/menu-text';
import { noticeState } from '@/lib/notice';
import { ownerDict } from '@/lib/owner-i18n';
import type { Locale } from '@/lib/i18n';

/** The once-a-shop settings, carried through the shell to here. */
export type OwnerSettings = {
  noticeText: string;
  /** "YYYY-MM-DD" each, or blank. */
  noticeFrom: string;
  noticeTo: string;
  deliveryEnabled: boolean;
  /** The owner's own switch; delivery runs only when this and the above are on. */
  ownerDeliveryOn: boolean;
  /** Whether the shop's GPS location is saved, which the 2 km limit needs. */
  hasShopLocation: boolean;
  deliveryFeePaise: number;
  freeDeliveryAbovePaise: number;
  minOrderPaise: number;
  /** A restaurant or other sit-down shop, offered table QR codes. */
  seatsCustomers?: boolean;
  /** The shop's GST number, or blank. */
  gstin?: string;
};

export type MenuPage = 'notice' | 'delivery' | 'photos' | 'staff' | 'gst';

export function MoreDrawer({
  slug,
  locale,
  settings,
  onOpenPage,
}: {
  slug: string;
  locale: Locale;
  settings: OwnerSettings;
  onOpenPage: (page: MenuPage) => void;
}) {
  const t = ownerDict(locale);
  const m = menuText(locale);
  const dt = deliveryText(locale);

  const state = noticeState({
    noticeText: settings.noticeText,
    noticeFrom: settings.noticeFrom ? new Date(`${settings.noticeFrom}T00:00:00.000Z`) : null,
    noticeTo: settings.noticeTo ? new Date(`${settings.noticeTo}T00:00:00.000Z`) : null,
  });
  const hasNotice = Boolean(settings.noticeText);
  const delivering = settings.ownerDeliveryOn && settings.hasShopLocation;

  return (
    <MenuGroup title={t.menuShopGroup}>
      {/* THE PERMANENT WAY TO PAY US. `PlanBanner` only appears near the end
          of a trial or a limit, so a shop comfortably inside its plan still
          needs a route to the payment screen. */}
      <MenuRow icon={RupeeIcon} tone="green" title={t.renewOpen} href={`/owner/${slug}/renew`} />

      {/* Money going out, and what the month comes to. */}
      <MenuRow
        icon={ChartIcon}
        tone="green"
        title={expenseText(locale).row}
        subtitle={expenseText(locale).rowSub}
        href={`/owner/${slug}/expenses`}
      />

      {/* The GST number, which turns every bill into a tax invoice. */}
      <MenuRow
        icon={PdfIcon}
        tone="green"
        title={gstText(locale).row}
        subtitle={settings.gstin || gstText(locale).rowOff}
        onClick={() => onOpenPage('gst')}
      />

      <AnnounceToggle slug={slug} locale={locale} />

      <MenuRow
        icon={AlertIcon}
        tone="sky"
        title={t.noticeTitle}
        subtitle={hasNotice ? settings.noticeText : t.noticeNone}
        onClick={() => onOpenPage('notice')}
        right={
          hasNotice ? (
            <StatusTag on={state === 'live'}>
              {state === 'live' ? m.noticeShowing : state === 'scheduled' ? m.noticeLater : m.noticeEnded}
            </StatusTag>
          ) : undefined
        }
      />

      {/* Only for shops that deliver: turning delivery on for a shop is a
          Super Admin setting, so a collection-only shop never sees this. */}
      {DELIVERY_AVAILABLE && settings.deliveryEnabled && (
        <MenuRow
          icon={TruckIcon}
          tone="violet"
          title={dt.title}
          subtitle={deliverySummary(locale, settings)}
          onClick={() => onOpenPage('delivery')}
          right={<StatusTag on={delivering}>{delivering ? dt.onWord : dt.offWord}</StatusTag>}
        />
      )}

      {/* Somebody else at the counter, with their own PIN and less reach. */}
      <MenuRow
        icon={UsersIcon}
        tone="violet"
        title={staffText(locale).row}
        subtitle={staffText(locale).rowSub}
        onClick={() => onOpenPage('staff')}
      />

      {/* Dine-in: a QR for each table, so the order says which table. */}
      {settings.seatsCustomers && (
        <MenuRow
          icon={QrIcon}
          tone="sky"
          title={m.tablesRow}
          subtitle={m.tablesRowSub}
          href={`/owner/${slug}/tables`}
        />
      )}
    </MenuGroup>
  );
}
