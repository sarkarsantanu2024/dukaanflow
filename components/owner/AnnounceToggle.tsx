'use client';

/**
 * The switch for "say new orders out loud" (`lib/order-announce.ts`).
 *
 * Turning it on says a sample sentence at once. That is not decoration: a
 * browser only lets a page speak after the person has tapped something on it,
 * and this tap is that permission — and the owner hears, there and then, that
 * the phone's voice speaks their language.
 */

import { useEffect, useState } from 'react';
import { speak } from '@/components/voice/useVoice';
import { ORDER_RING_MS, cueOrder } from '@/components/voice/cue';
import { BellIcon } from '@/components/ui/Icon';
import { ANNOUNCE_LANG, announceOn, setAnnounceOn, spokenNewOrders } from '@/lib/order-announce';
import { ownerDict } from '@/lib/owner-i18n';
import { menuText } from '@/lib/menu-text';
import { MenuRow, SwitchKnob } from './MenuRow';
import type { Locale } from '@/lib/i18n';

export function AnnounceToggle({ slug, locale }: { slug: string; locale: Locale }) {
  const t = ownerDict(locale);
  const [on, setOn] = useState(true);
  useEffect(() => setOn(announceOn(slug)), [slug]);

  function toggle() {
    const next = !on;
    setOn(next);
    setAnnounceOn(slug, next);
    if (next) {
      // The same ring a real order makes; this tap also unlocks the sound.
      cueOrder();
      window.setTimeout(() => speak(spokenNewOrders(locale, [20000]), ANNOUNCE_LANG[locale]), ORDER_RING_MS);
    }
  }

  return (
    <MenuRow
      icon={BellIcon}
      tone="amber"
      title={t.announceLabel}
      subtitle={menuText(locale).announceShort}
      right={<SwitchKnob on={on} />}
      onClick={toggle}
      role="switch"
      ariaChecked={on}
    />
  );
}
