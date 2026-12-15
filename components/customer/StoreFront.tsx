'use client';

import { compareCategories } from '@/lib/category-order';
import { useEffect, useMemo, useRef, useState } from 'react';
import { rememberMyOrder } from '@/lib/my-orders';
import clsx from 'clsx';
import { MicIcon, SearchIcon } from '@/components/ui/Icon';
import { useVoice } from '@/components/voice/useVoice';
import { useScrolled } from '@/components/ui/useScrolled';
import type { VoiceLang } from '@/lib/speech';
import { ShopHeader, type ShopSummary } from './ShopHeader';
import { ItemCard, itemName, sellsAnyAmount, type CustomerItem } from './ItemCard';
import { CartBar } from './CartBar';
import { CartDrawer, type CartLine } from './CartDrawer';
import { CheckoutSheet, type CheckoutSubmit } from './CheckoutSheet';
import { RepeatOrder, rememberOrder } from './RepeatOrder';
import { MyOrderBar } from './MyOrderBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { formatDay } from '@/lib/time';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { voiceErrorText } from '@/components/voice/errors';
import { useHtmlLang } from '@/components/ui/useHtmlLang';
import { dict, LOCALES, type Locale } from '@/lib/i18n';
import { matchesSearch, searchRank, spokenSearchText, translateCategory } from '@/lib/speech';
import { isLooseUnit, MOST_PER_LINE, roundQuantity } from '@/lib/units';
import { linePaise } from '@/lib/money';
import { deliveryOpen, quoteDelivery } from '@/lib/delivery';
import { minBasketPaise } from '@/lib/basket';
import { rememberShop } from '@/lib/saved-shops';
import { OrderPlaced } from './OrderPlaced';
import { watchInstallPrompt } from '@/lib/install-prompt';
import { buildOfflineOrderMessage, buildWhatsAppUrl } from '@/lib/whatsapp';

const LOCALE_STORAGE_KEY = 'halkhata:locale';

/**
 * What this phone told a shop last time.
 *
 * Kept per browser, not per shop: a customer's name, number and para do not
 * change between the kirana and the tea stall next door, and asking twice for
 * the same three facts is the friction that makes somebody give up and walk in
 * instead.
 *
 * Deliberately NOT a gate on the shop page. Demanding a phone number before
 * anybody can see a price would cost more orders than retyping ever did — the
 * whole appeal of a QR on a counter is that it opens straight onto the goods.
 * So the form stays where it was always needed, at checkout, and simply
 * arrives filled in.
 */
const CUSTOMER_STORAGE_KEY = 'halkhata:customer';

type RememberedCustomer = {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  customerArea: string;
};

function readRemembered(): RememberedCustomer | null {
  try {
    const raw = window.localStorage.getItem(CUSTOMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberedCustomer>;
    // A phone number is the only field worth restoring on its own; without one
    // there is nothing here that saves anybody a keystroke.
    if (typeof parsed.customerPhone !== 'string' || !parsed.customerPhone) return null;
    return {
      customerName: parsed.customerName ?? '',
      customerPhone: parsed.customerPhone,
      customerAddress: parsed.customerAddress ?? '',
      customerArea: parsed.customerArea ?? '',
    };
  } catch {
    // Private browsing, cleared storage, or a value written by an older
    // version. Falling back to an empty form is always safe.
    return null;
  }
}

/**
 * What is in the basket: item id → how much of it, in multiples of that item's
 * own unit.
 *
 * FRACTIONAL, since a pack size is a rate and not a minimum — 0.05 against a
 * kilo-priced item is the fifty grams of posto the customer asked for. See the
 * note at the head of `lib/units.ts`.
 */
type Cart = Record<string, number>;

/**
 * How many items a shop needs before a search box earns its place on its page.
 */
/** The shop's language, as the recogniser names it. */
const SEARCH_LANG: Record<Locale, VoiceLang> = {
  en: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
};

const SEARCH_FROM = 15;

export function StoreFront({
  shop,
  items,
  tableNo = null,
}: {
  shop: ShopSummary;
  items: CustomerItem[];
  /** Opened from a restaurant table's QR: the order is "eat here, table N". */
  tableNo?: string | null;
}) {
  const { push } = useToast();
  // Bengali first, and remembered per shopper after that. A customer who
  // scans a code at a Kolkata counter should not have to pick a language
  // before they can read the menu.
  const [locale, setLocale] = useState<Locale>('bn');
  const [cart, setCart] = useState<Cart>({});
  const [query, setQuery] = useState('');
  /**
   * Searching the shop by saying the thing's name.
   *
   * It writes what it heard into `query` — the same box the keyboard writes
   * into — so the shopper can see it, fix a word, or clear it. Nothing is added
   * to the basket and nothing is bought: that is the floating mic's job, and
   * keeping the two apart is what makes having both on one screen safe.
   */
  /** Whether the sticky strip is floating over the list yet — see `useScrolled`. */
  const pageScrolled = useScrolled();

  const voiceSearch = useVoice({
    lang: SEARCH_LANG[locale],
    // The recogniser hands over its alternatives, best first. The first is what
    // it is most confident of, and that is what belongs in a box the shopper
    // can then edit.
    // What was heard, resolved against this shop's own items — see
    // `spokenSearchText`. The raw first guess used to go in as it was, and a
    // misheard spelling found nothing.
    onPhrase: (alternatives) =>
      setQuery(spokenSearchText(alternatives, items, (item) => itemName(item, locale))),
  });
  // A blocked mic used to answer a tap with nothing at all. Say why.
  useEffect(() => {
    if (voiceSearch.errorCode) push(voiceErrorText(voiceSearch.errorCode, t), 'error');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceSearch.errorCode]);
  const [category, setCategory] = useState<string>('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  /**
   * The idempotency key for the order being placed right now.
   *
   * Minted once, the first time this basket is submitted, and kept across every
   * retry of that submission — the network retries in `postOrder`, and a shopper
   * re-tapping after it gave up. That is the whole point: a first request that
   * succeeded on the server but whose reply was lost must, on retry, return the
   * same order rather than place a second. It is cleared only once an order is
   * actually confirmed, so the next, genuinely different order gets a fresh key.
   */
  const idempotencyKeyRef = useRef<string | null>(null);
  /** The order that just went through, so it can be tracked and followed. */
  const [placed, setPlaced] = useState<{
    orderId: string;
    orderType: 'DELIVERY' | 'PICKUP';
    totalPaise: number;
  } | null>(null);
  /**
   * The order that could not be sent, and the WhatsApp message that carries it
   * instead.
   *
   * A separate state from an error toast because it is not an error the shopper
   * can do anything about by trying harder. On one bar of 4G — which is where
   * this product lives — the basket they spent five minutes building has to go
   * somewhere, and WhatsApp is the thing that still works when nothing else
   * does.
   */
  const [offline, setOffline] = useState<{ url: string } | null>(null);
  const [remembered, setRemembered] = useState<RememberedCustomer | null>(null);
  /** Whether the details we prefilled were already on this phone. */
  const [wasRemembered, setWasRemembered] = useState(false);

  const t = dict(locale);
  // So a Bengali page is declared as Bengali. See `useHtmlLang`.
  useHtmlLang(locale);

  useEffect(() => {
    const saved = readRemembered();
    setRemembered(saved);
    setWasRemembered(Boolean(saved));
  }, []);

  /**
   * Register the worker and start listening for the browser's install offer.
   *
   * On the shop page rather than in the card that uses it, because
   * `beforeinstallprompt` fires seconds after load and the card appears
   * minutes later, after an order. This is also what puts the offline copy of
   * the shop in place — a shopper on a bad signal needs it before they know
   * they need it, not after. See lib/install-prompt.ts.
   */
  useEffect(() => {
    watchInstallPrompt();
  }, []);

  // Remember the shopper's language across visits to any Halkhata shop.
  useEffect(() => {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved && (LOCALES as readonly string[]).includes(saved)) setLocale(saved as Locale);
  }, []);

  function changeLocale(next: Locale) {
    setLocale(next);
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
  }

  const categories = useMemo(
    () => Array.from(new Set(items.map((item) => item.category).filter(Boolean))).sort(compareCategories),
    [items],
  );

  const visibleItems = useMemo(() => {
    const shown = items.filter((item) => {
      if (category && item.category !== category) return false;
      // All three names, and spelling-tolerant: "ata" has to find "Atta", and
      // "chawal" an item listed only as "Rice". See `matchesSearch`.
      return matchesSearch(
        [item.name, item.nameBn, item.nameHi, item.unit, item.category],
        query,
      );
    });
    if (!query.trim()) return shown;
    // The best answer first — a name that starts with what was said or typed
    // — then the rest in the shop's own order. See `searchRank`.
    return shown
      .map((item, index) => ({ item, index }))
      .sort(
        (a, b) =>
          searchRank([a.item.name, a.item.nameBn, a.item.nameHi], query) -
            searchRank([b.item.name, b.item.nameBn, b.item.nameHi], query) ||
          a.index - b.index,
      )
      .map(({ item }) => item);
  }, [items, query, category]);

  const { totalItems, totalAmountPaise } = useMemo(() => {
    let count = 0;
    let amount = 0;
    for (const item of items) {
      const quantity = cart[item.id] ?? 0;
      if (quantity > 0) {
        // ONE PER LINE, not the sum of the quantities. "0.05 items" is not a
        // number anybody wants on the basket button, and half a kilo of posto
        // plus a kilo of rice is two things in a bag either way.
        count += 1;
        amount += linePaise(item.pricePaise, quantity);
      }
    }
    return { totalItems: count, totalAmountPaise: amount };
  }, [cart, items]);

  /**
   * What is in the basket, as lines to show.
   *
   * Built from `items` rather than from the cart's own keys so the order
   * matches the menu the shopper just scrolled — a basket that lists things in
   * the order they happened to be tapped is a basket they have to re-read.
   */
  /**
   * What delivery would cost this basket.
   *
   * Quoted for DELIVERY while the shopper is still choosing, because that is
   * what they are assumed to be doing until they say otherwise — and because
   * the charge and the minimum are facts they need BEFORE the checkout form,
   * not after it. The checkout re-quotes on the actual choice, and the server
   * quotes again and is the only one that counts.
   */
  /** Whether this shopper may choose delivery. See `DELIVERY_AVAILABLE`. */
  const deliveryOffered = deliveryOpen(shop);

  const quote = useMemo(
    () => quoteDelivery(shop, totalAmountPaise, deliveryOffered ? 'DELIVERY' : 'PICKUP'),
    [shop, totalAmountPaise, deliveryOffered],
  );

  /**
   * The smallest order this shop will take, in paise.
   *
   * Derived from how much the shop actually lists rather than set by anybody —
   * see `lib/basket.ts`. `items` here is already only what a customer can order
   * (the page selects on `priced`), so a shop still filling in its list is
   * sized as the small shop it is, and below twenty-five items has no minimum
   * at all.
   */
  const minBasket = useMemo(
    // No floor at a table: one chai for somebody already sitting down is a
    // perfectly good order. The server applies the same exception.
    () => (tableNo ? 0 : minBasketPaise(items.filter((item) => item.inStock).length)),
    [items, tableNo],
  );

  const cartLines: CartLine[] = useMemo(
    () =>
      items
        .filter((item) => (cart[item.id] ?? 0) > 0)
        .map((item) => ({
          id: item.id,
          label: itemName(item, locale),
          unit: item.unit,
          quantity: cart[item.id]!,
          pricePaise: item.pricePaise,
          loose: sellsAnyAmount(item),
          // No `most`: the basket's + goes through `setQuantity`, which
          // holds it at the shelf and opens the popup that says why.
        })),
    [items, cart, locale],
  );

  /**
   * ADDING SOMETHING NEVER OPENS THE BASKET.
   *
   * It used to, and it was wrong in the ordinary case: a shopper picking eight
   * things had a panel thrown over the menu on the first tap and then went on
   * choosing behind it, or closed it and had it come back. The count and total
   * on the floating button already say the tap registered, which is all the
   * feedback an add actually needs.
   *
   * The basket opens on the basket button, and closes only on its own close or
   * on checkout — nothing here opens or shuts it.
   */

  /** Relative — ordering the same thing again adds to the line. */
  function addQuantity(itemId: string, more: number) {
    setCart((current) => ({
      ...current,
      [itemId]: withinStock(
        itemId,
        Math.min(roundQuantity((current[itemId] ?? 0) + more), MOST_PER_LINE),
      ),
    }));
  }

  /**
   * A counted item never goes into the basket beyond what the shop has. The
   * card's + already stopped there, but the basket's own + and its typed
   * amount did not, so a shopper could ask for nine of seven and only find out
   * at checkout, when the order was refused.
   */
  function withinStock(itemId: string, wanted: number, tell = false): number {
    const item = items.find((candidate) => candidate.id === itemId);
    if (!item || item.stockQty === null) return wanted;
    const have = Math.max(item.stockQty, 0);
    // THE FIRST TAP ON A WEIGHED ITEM IS "SOME OF THIS", not "exactly one
    // kilo". With 750 g of atta on a kilo-priced row it put 750 g in the basket
    // and in the same moment opened "no more than this in stock", which read as
    // the item being unavailable. What is there goes in quietly; the popup is
    // for a shopper who then asks for more than exists.
    const firstWeighedTap = isLooseUnit(item.unit) && !((cart[itemId] ?? 0) > 0) && have > 0;
    if (tell && wanted > have && !firstWeighedTap) setLimit(item);
    return Math.min(wanted, have);
  }

  /**
   * THE ITEM THE SHOPPER WANTED MORE OF THAN THE SHOP HAS. A popup says so, in
   * the shop's own words and with the day it is back when the owner has set
   * them from the till (`Item.backOn`, `Item.stockNote`). A + that simply
   * stopped said nothing, and the shopper did not know whether to wait or go
   * elsewhere.
   */
  const [limit, setLimit] = useState<CustomerItem | null>(null);

  function setQuantity(itemId: string, requested: number) {
    const next = withinStock(itemId, requested, true);
    setCart((current) => {
      const updated = { ...current };
      // Rounded to the thousandth on the way in, so a fraction of a pack
      // arrives at the server exactly as it was shown to the shopper — and so
      // no float tail can survive into a price.
      if (next <= 0) delete updated[itemId];
      else updated[itemId] = Math.min(roundQuantity(next), MOST_PER_LINE);
      return updated;
    });
  }

  /**
   * Send the order, and try more than once before giving up.
   *
   * A single failed fetch on a weak signal is not an answer — it is one packet
   * lost between a phone and a tower, and trying again a second later usually
   * works. Only a network failure is retried: a 409 saying an item has sold out
   * is a real answer and repeating it would only make the shopper wait longer
   * to hear it.
   */
  async function postOrder(body: string): Promise<Response> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await fetch('/api/order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });
      } catch (error) {
        lastError = error;
        // Half a second, then a second and a half. Long enough to outlast a
        // handover between towers, short enough that nobody puts the phone
        // down.
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      }
    }
    throw lastError;
  }

  async function placeOrder(values: CheckoutSubmit) {
    setSubmitting(true);
    // Minted here, not per fetch, so all three retries of one submission carry
    // one key. `crypto.randomUUID` is present on every browser this app targets;
    // the server treats a missing key as "no idempotency" and behaves as before.
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : null;
    }
    try {
      const response = await postOrder(
        JSON.stringify({
          shopSlug: shop.slug,
          customerName: values.customerName,
          customerPhone: values.customerPhone,
          customerAddress: values.customerAddress,
          customerArea: values.customerArea,
          orderType: values.orderType,
          ...(tableNo ? { tableNo } : {}),
          ...(values.orderType === 'DELIVERY' && values.deliveryPoint
            ? { deliveryLat: values.deliveryPoint.lat, deliveryLng: values.deliveryPoint.lng }
            : {}),
          // Only ids and quantities travel to the server. Prices are re-read
          // from the database there — the client never quotes a total.
          items: Object.entries(cart).map(([itemId, quantity]) => ({ itemId, quantity })),
          ...(idempotencyKeyRef.current ? { idempotencyKey: idempotencyKeyRef.current } : {}),
          locale,
        }),
      );

      const payload = (await response.json()) as { orderId?: string; totalAmountPaise?: number; error?: string };

      if (!response.ok || !payload.orderId) {
        push(payload.error ?? t.orderFailed, 'error');
        return;
      }

      // Remembered before the cart is cleared, so the next visit can offer it.
      rememberOrder(shop.slug, cart);
      // And its id, so the bell can show what the shop does with it.
      rememberMyOrder(payload.orderId, shop.slug);

      // And the shop itself, so the customer can find it again from the front
      // page of this site without the QR sticker in front of them. See
      // lib/saved-shops.ts for why this is storage and not an account.
      rememberShop({ slug: shop.slug, name: shop.name });

      // And the person, so the next order needs no typing at all.
      try {
        const keep: RememberedCustomer = {
          customerName: values.customerName,
          customerPhone: values.customerPhone,
          customerAddress: values.customerAddress,
          // A table order asks for no area; keep the one this phone already had.
          customerArea: values.customerArea || remembered?.customerArea || '',
        };
        window.localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(keep));
        setRemembered(keep);
      } catch {
        // Storage refused. The order still went through, which is what matters.
      }

      // The order is confirmed, so this key has done its job. Clearing it means
      // the shopper's NEXT order — a genuinely new one — mints a fresh key and
      // is not deduplicated against the one just placed.
      idempotencyKeyRef.current = null;

      setCheckoutOpen(false);
      setCart({});
      // The order used to end with a jump into WhatsApp. Now it ends here, so
      // something has to tell the customer it worked — an empty cart and no
      // message reads as a form that silently failed.
      // The server's total, not the basket's: it is what the shop will ask for.
      setPlaced({ orderId: payload.orderId, orderType: values.orderType, totalPaise: payload.totalAmountPaise ?? totalAmountPaise });
    } catch {
      /**
       * Three tries and the network never answered.
       *
       * THE BASKET IS NOT THROWN AWAY. It stays exactly as it is, so the
       * shopper can try again the moment a bar comes back — and beside that,
       * the whole order as a WhatsApp message, which is the one channel that
       * still works on a signal this bad and the one every shop in this market
       * already runs on.
       *
       * No Order row exists for that path, and that is honest: the shop has
       * been told by a person, not by the app, and the shopkeeper will take it
       * the way they took orders before Halkhata. Losing the sale would be
       * the alternative.
       */
      setOffline({
        url: buildWhatsAppUrl(
          shop.phone,
          buildOfflineOrderMessage({
            shopName: shop.name,
            orderType: values.orderType,
            lines: cartLines.map((line) => ({
              name: line.label,
              unit: line.unit,
              pricePaise: line.pricePaise,
              quantity: line.quantity,
              amountPaise: linePaise(line.pricePaise, line.quantity),
            })),
            totalAmountPaise: totalAmountPaise,
            customerName: values.customerName,
            customerPhone: values.customerPhone,
            customerAddress: values.customerAddress,
          }, t.orderMessage),
        ),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    // No bottom padding of its own. It used to reserve 7rem for the floating
    // buttons, `main` reserved another 7rem, and the footer then added its own
    // — three separate guesses at the same clearance, stacked into a screen of
    // empty grey. The footer is the last thing on the page now, so it is the
    // one place that has to clear the basket button.
    <div className="min-h-dvh bg-slate-100">
      <ShopHeader shop={shop} locale={locale} onLocaleChange={changeLocale} payLabel={t.payViaUpi} />

      {/* One column of controls above one grid of items, at every width — the
          same shape the rest of the product uses. Only the number of items in a
          row changes with the screen. */}
      {/* The basket floats OVER the menu and never reflows it. Reserving width
          for it moved every card sideways the moment it opened — the item the
          shopper was reaching for slid out from under their thumb, and the
          whole grid re-laid itself on each open and close. */}
      <main className="mx-auto max-w-6xl px-4 pb-4 pt-3">
        {/* The prices below may be the copy this phone saw last time. Nothing
            else on the page would say so, and a shopper deciding on a price
            deserves to know which one they are looking at. */}
        <div className="mb-2 empty:hidden">
          <OfflineBanner label={t.offlineTitle} />
        </div>

        {items.length === 0 ? (
          <EmptyState title={t.emptyShop} hint={t.emptyShopHint} />
        ) : (
          <>
            {/* FILTERS LIVE WITH THE LIST; ACTIONS FLOAT.
                That is the whole rule, and breaking it is what made the
                floating search box unusable. A search field parked in the
                empty space to the right of the grid has no visual
                relationship to the grid, so nothing on screen says what
                typing in it will do — the shopper has to guess. The
                basket floats because it DOES something; search and
                categories narrow what is below them, so they sit above it.

                Sticky, so both are still reachable ten items down. */}
            <div className="sticky top-[var(--sticky-top,0px)] z-10 -mx-4 bg-ground/95 px-4 pb-2 pt-3 backdrop-blur">
              {/* SEARCH ONLY WHEN THERE IS SOMETHING TO SEARCH.
                  A shop with a dozen items fits in a screen and a half of
                  scrolling, which is faster than typing and needs nothing
                  explained. A search box over it solves a problem the shopper
                  does not have and asks them to work out why it is there.

                  Same rule the category chips below have always followed:
                  they hide themselves when there is only one category,
                  because a filter that cannot change anything reads as
                  broken rather than as absent. */}
              {items.length >= SEARCH_FROM && (
              <div className={clsx(
                    // AT REST IT IS PART OF THE PAGE; PINNED IT IS AN OBJECT.
                    // A soft tint of the ground is right while the field sits
                    // on the ground — it is quiet and it belongs. The moment the
                    // strip is floating over a moving list, that same tint is
                    // translucent grey with cards sliding under it, and the
                    // field stops looking like a field. So it solidifies: an
                    // opaque surface with an edge and a lift.
                    'flex items-center gap-2 rounded-xl pl-3 pr-1.5 transition-[background-color,box-shadow] duration-200',
                    pageScrolled
                      ? 'bg-card shadow-raised ring-1 ring-slate-300/70'
                      : 'bg-slate-900/[.06] focus-within:bg-slate-900/[.09]',
                  )}>
                <SearchIcon className="pointer-events-none h-[18px] w-[18px] shrink-0 text-slate-500" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t.search}
                  aria-label={t.search}
                  className="min-w-0 flex-1 bg-transparent py-2 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none"
                />
                {/* FINDING A THING BY SAYING ITS NAME — the same control the
                    till has, for the same reason and then some: a shopper on a
                    phone they barely type on, standing in a shop, looking for
                    one thing among sixty.

                    IT IS NOT THE VOICE ORDER. The floating mic below builds a
                    basket from a spoken sentence; this only fills the search
                    box, so nothing is added and nothing is bought by accident.
                    Two mics on one screen is worth it precisely because they
                    do different things — and this one shows its work in a box
                    the shopper can edit or clear.

                    Only rendered where the browser has speech at all. */}
                {voiceSearch.supported && (
                  <button
                    type="button"
                    onClick={voiceSearch.toggle}
                    aria-label={t.searchByVoice}
                    aria-pressed={voiceSearch.listening}
                    className={clsx(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition',
                      voiceSearch.listening
                        ? 'bg-red-500 text-white'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700',
                    )}
                  >
                    <MicIcon className="h-5 w-5" />
                  </button>
                )}
              </div>
              )}

              {/* THE CATEGORY CHIPS ARE GONE, BY REQUEST — the same change the
                  till got. Search does the same narrowing in one gesture,
                  without a horizontal scroll nobody discovers, and the mic above
                  means a shopper can do it by saying the thing's name.

                  `category` and `categories` are still computed and still filter
                  `visibleItems`, so nothing in the data path changed and putting
                  the row back is putting this block back. */}
            </div>

            {/* What the search actually did. Without this a shopper who typed
                a stray letter sees a short list and no reason for it. */}
            {query.trim() !== '' && visibleItems.length > 0 && (
              <p className="mt-2 text-sm text-slate-500">
                {visibleItems.length} / {items.length}
              </p>
            )}

            {visibleItems.length === 0 ? (
              <div className="pt-6">
                <EmptyState title={t.noResults} />
              </div>
            ) : (
              /* Two across from a tablet, three from a laptop. Cards any
                 narrower than this and the price, the unit and the stock badge
                 start stacking on top of each other. */
              <ul className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                {visibleItems.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    quantity={cart[item.id] ?? 0}
                    onChange={(next) => setQuantity(item.id, next)}
                    onBeyondStock={() => setLimit(item)}
                    locale={locale}
                  />
                ))}
              </ul>
            )}
          </>
        )}

      </main>
      {/* "Powered by Halkhata" used to sit here, inside `main`, above the
          repeat-order panel — a footer in the middle of the page. It has moved
          to the real one, at the very bottom, beside the support details. */}

      {/* The basket button, in the one corner the shopper's thumb already
          rests in. It DOES something; search and categories only narrow the
          list, so they live above the list instead.

          There is no mic here. Shoppers did not need to speak an order — the
          voice tools are for the owner's till and khata.

          The wrapper is `pointer-events-none` and only the button itself
          takes a click — a fixed box here once swallowed taps and left a card
          underneath refusing to respond. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-end gap-3 px-4">
          {/* WHILE THE BASKET IS EMPTY: the way back to this phone's order
              (`MyOrderBar`), and "same as last time" (`RepeatOrder`). Both go
              the moment the first item is chosen — from then on the basket is
              the only thing worth the bottom of the screen. */}
          {totalItems === 0 && !cartOpen && (
            <>
              <MyOrderBar slug={shop.slug} locale={locale} refreshKey={placed?.orderId} />
              <RepeatOrder
                slug={shop.slug}
                items={items}
                locale={locale}
                onRepeat={(lines) => {
                  for (const line of lines) addQuantity(line.id, line.quantity);
                }}
              />
            </>
          )}
          {!cartOpen && (
            <CartBar
              totalItems={totalItems}
              totalAmountPaise={totalAmountPaise}
              onReview={() => setCartOpen(true)}
              locale={locale}
            />
          )}
      </div>

      <CartDrawer
        open={cartOpen}
        lines={cartLines}
        totalPaise={totalAmountPaise}
        locale={locale}
        onClose={() => setCartOpen(false)}
        onSetQuantity={setQuantity}
        onClear={() => setCart({})}
        onContinue={() => setCheckoutOpen(true)}
        quote={quote}
        minBasketPaise={minBasket}
      />

      <CheckoutSheet
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        onSubmit={placeOrder}
        submitting={submitting}
        totalItems={totalItems}
        totalAmountPaise={totalAmountPaise}
        locale={locale}
        deliveryEnabled={deliveryOffered}
        shopPoint={
          deliveryOffered && shop.shopLat !== null && shop.shopLng !== null
            ? { lat: shop.shopLat, lng: shop.shopLng }
            : null
        }
        terms={shop}
        minBasketPaise={minBasket}
        remembered={remembered}
        tableNo={tableNo}
      />

      {placed && (
        <OrderPlaced
          orderId={placed.orderId}
          shopSlug={shop.slug}
          orderType={placed.orderType}
          totalPaise={placed.totalPaise}
          locale={locale}
          wasRemembered={wasRemembered}
          onClose={() => setPlaced(null)}
        />
      )}

      {/* Not enough on the shelf: what the shop says, and when. */}
      <Modal
        open={limit !== null}
        title={limit ? `${itemName(limit, locale)} — ${!limit.inStock || (limit.stockQty ?? 1) <= 0 ? t.limitOut : t.limitFew}` : ''}
        onClose={() => setLimit(null)}
        closeOnBack
        footer={
          <Button onClick={() => setLimit(null)} data-autofocus>
            {t.limitOk}
          </Button>
        }
      >
        {limit?.stockNote ? (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
            <span className="block text-xs font-semibold text-amber-800">{t.limitShopSays}</span>
            {limit.stockNote}
          </p>
        ) : null}
        <p className={limit?.stockNote ? 'mt-3' : ''}>
          {limit?.backOn
            ? `${t.limitBackOn} ${formatDay(new Date(`${limit.backOn}T12:00:00+05:30`))}`
            : t.limitNoDate}
        </p>
      </Modal>

      {/* THE SIGNAL WENT, AND THE BASKET DID NOT.
          Not a toast: this needs a decision, and the decision is worth the
          screen. The order is already written into a WhatsApp message behind
          the button — one tap and the shop has it, exactly as shops in this
          market have always received orders. */}
      <Modal
        open={offline !== null}
        title={t.offlineTitle}
        onClose={() => setOffline(null)}
        closeOnBack
        footer={
          <>
            <a
              href={offline?.url ?? '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOffline(null)}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#25D366] px-4 text-sm font-semibold text-white"
            >
              {t.offlineWhatsApp}
            </a>
            <Button variant="secondary" onClick={() => setOffline(null)} data-autofocus>
              {t.back}
            </Button>
          </>
        }
      >
        {t.offlineBody}
      </Modal>
    </div>
  );
}
