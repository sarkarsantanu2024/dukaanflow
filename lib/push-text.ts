/**
 * What a notification says, in three languages.
 *
 * Kept apart from `owner-i18n` and `i18n` because these are the only strings in
 * the product written by the SERVER, into a payload, for a phone that may read
 * them hours later with the app shut. They have to stand alone: no surrounding
 * screen, no context, and a lock screen's worth of room.
 *
 * The customer's notification is in the language THE SHOPPER CHOSE, which the
 * order has carried since `Order.locale` was added (see `customerLocale`). It
 * used to be the shop's, from before the server knew the shopper's choice.
 */

import { LOCALES, type Locale } from './i18n';
import { plainPaise } from './money';
import type { OrderStatus } from './order-status';

/**
 * The language to write to a customer in: the one they ordered in, or the
 * shop's for an order placed before orders carried it.
 */
export function customerLocale(orderLocale: string, shopLocale: string): Locale {
  if ((LOCALES as readonly string[]).includes(orderLocale)) return orderLocale as Locale;
  return (LOCALES as readonly string[]).includes(shopLocale) ? (shopLocale as Locale) : 'en';
}

type PushDictionary = {
  /** Title of the owner's "an order has come in". */
  newOrderTitle: string;
  /** "Rekha · Bazaar side" — who and where, under the title. */
  newOrderPickup: string;
  newOrderDelivery: string;

  /** Titles for what the customer is told. */
  confirmedTitle: string;
  confirmedBody: string;
  readyPickupTitle: string;
  readyPickupBody: string;
  readyDeliveryTitle: string;
  readyDeliveryBody: string;
  cancelledTitle: string;
  cancelledBody: string;
  /** The order is finished and the bill is on WhatsApp — the one news a customer waits for. */
  completedTitle: string;
  completedBody: string;
  revisedTitle: string;
  /** Followed by the new total. */
  revisedBody: string;

  /** The owner's free trial has run out. */
  trialOverTitle: string;
  trialOverBody: string;
  /** The last few days of it, so the end is not a surprise. */
  trialEndingTitle: string;
  /** "3 days left" — the number is put in front of this. */
  trialEndingDays: string;
  trialEndingBody: string;

  /** The owner's nightly "how did today go". */
  dailyTitle: string;
  dailyCash: string;
  dailyUpi: string;
  dailyKhata: string;
  /** "3 orders" — the number goes in front. */
  dailyOrders: string;
  /** "2 still open" — orders taken today nobody has finished. */
  dailyOpen: string;
  /** Old credit paid back today. */
  dailyCollected: string;
  /** "Table 4" — the number goes after. */
  table: string;
  /** Morning list of what is running out. */
  lowStockTitle: string;
  /** "and 4 more" — the number goes in the middle. */
  lowStockMore: string;
  /** Weekly nudge to chase what is owed. {n} customers, {amount}. */
  khataNudgeTitle: string;
  khataNudgeBody: string;
};

const DICTIONARIES: Record<Locale, PushDictionary> = {
  en: {
    newOrderTitle: 'New order',
    newOrderPickup: 'Pickup',
    newOrderDelivery: 'Delivery',
    confirmedTitle: 'Order received',
    confirmedBody: 'is getting your order ready.',
    readyPickupTitle: 'Your order is ready',
    readyPickupBody: 'Please collect it from',
    readyDeliveryTitle: 'Your order is on its way',
    readyDeliveryBody: 'It has left',
    cancelledTitle: 'Order could not be taken',
    cancelledBody: 'could not take your order this time.',
    completedTitle: 'Order completed',
    completedBody: '— check your bill on WhatsApp.',
    trialOverTitle: 'Your free trial has ended',
    trialOverBody:
      'Your shop page and QR keep working. To add or change items again, choose a plan in the app.',
    trialEndingTitle: 'Your free trial is nearly over',
    trialEndingDays: 'days left',
    trialEndingBody: 'Choose a plan in the app to carry on without a break.',
    revisedTitle: 'Your order has changed',
    revisedBody: 'did not have everything. New total:',
    dailyTitle: "Today's sales",
    dailyCash: 'Cash',
    dailyUpi: 'UPI',
    dailyKhata: 'Khata',
    dailyOrders: 'orders',
    dailyOpen: 'still open',
    dailyCollected: 'Khata paid back',
    table: 'Table',
    lowStockTitle: 'Buy today',
    lowStockMore: 'more',
    khataNudgeTitle: '{n} customers owe {amount}',
    khataNudgeBody: 'Tap to send them a WhatsApp reminder.',
  },
  bn: {
    newOrderTitle: 'নতুন অর্ডার',
    newOrderPickup: 'দোকান থেকে',
    newOrderDelivery: 'ডেলিভারি',
    confirmedTitle: 'অর্ডার পেয়েছি',
    confirmedBody: 'আপনার অর্ডার তৈরি করছে।',
    readyPickupTitle: 'আপনার অর্ডার তৈরি',
    readyPickupBody: 'নিয়ে আসুন —',
    readyDeliveryTitle: 'অর্ডার রওনা হয়েছে',
    readyDeliveryBody: 'বেরিয়ে গেছে —',
    cancelledTitle: 'অর্ডার নেওয়া গেল না',
    cancelledBody: 'এবার আপনার অর্ডারটি নিতে পারল না।',
    completedTitle: 'অর্ডার সম্পূর্ণ',
    completedBody: '— বিল WhatsApp-এ দেখুন।',
    trialOverTitle: 'আপনার ফ্রি সময় শেষ',
    trialOverBody:
      'দোকানের পাতা আর QR ঠিকই চলবে। আবার জিনিস যোগ বা বদল করতে অ্যাপে একটা প্ল্যান নিন।',
    trialEndingTitle: 'ফ্রি সময় প্রায় শেষ',
    trialEndingDays: 'দিন বাকি',
    trialEndingBody: 'কাজ না থামিয়ে চালিয়ে যেতে অ্যাপে একটা প্ল্যান নিন।',
    revisedTitle: 'অর্ডার বদলেছে',
    revisedBody: 'সব জিনিস ছিল না। নতুন মোট:',
    dailyTitle: 'আজকের বিক্রি',
    dailyCash: 'নগদ',
    dailyUpi: 'UPI',
    dailyKhata: 'খাতা',
    dailyOrders: 'টা অর্ডার',
    dailyOpen: 'টা বাকি',
    dailyCollected: 'খাতার টাকা ফেরত',
    table: 'টেবিল',
    lowStockTitle: 'আজ কিনতে হবে',
    lowStockMore: 'আরও',
    khataNudgeTitle: '{n} জন খদ্দেরের কাছে পাওনা {amount}',
    khataNudgeBody: 'ছুঁয়ে WhatsApp-এ মনে করিয়ে দিন।',
  },
  hi: {
    newOrderTitle: 'नया ऑर्डर',
    newOrderPickup: 'दुकान से',
    newOrderDelivery: 'डिलीवरी',
    confirmedTitle: 'ऑर्डर मिल गया',
    confirmedBody: 'आपका ऑर्डर तैयार कर रहे हैं।',
    readyPickupTitle: 'आपका ऑर्डर तैयार है',
    readyPickupBody: 'यहाँ से ले जाइए —',
    readyDeliveryTitle: 'ऑर्डर रवाना हो गया',
    readyDeliveryBody: 'निकल चुका है —',
    cancelledTitle: 'ऑर्डर नहीं लिया जा सका',
    cancelledBody: 'इस बार आपका ऑर्डर नहीं ले सका।',
    completedTitle: 'ऑर्डर पूरा',
    completedBody: '— बिल WhatsApp पर देखें।',
    trialOverTitle: 'आपका फ्री समय खत्म',
    trialOverBody:
      'दुकान का पेज और QR चलता रहेगा। दोबारा सामान जोड़ने या बदलने के लिए ऐप में प्लान चुनिए।',
    trialEndingTitle: 'फ्री समय लगभग खत्म',
    trialEndingDays: 'दिन बचे',
    trialEndingBody: 'बिना रुकावट चलाने के लिए ऐप में प्लान चुनिए।',
    revisedTitle: 'ऑर्डर बदल गया',
    revisedBody: 'सब सामान नहीं था। नया कुल:',
    dailyTitle: 'आज की बिक्री',
    dailyCash: 'नकद',
    dailyUpi: 'UPI',
    dailyKhata: 'खाता',
    dailyOrders: 'ऑर्डर',
    dailyOpen: 'बाकी',
    dailyCollected: 'खाते का पैसा वापस',
    table: 'टेबल',
    lowStockTitle: 'आज खरीदना है',
    lowStockMore: 'और',
    khataNudgeTitle: '{n} ग्राहकों पर {amount} बाकी',
    khataNudgeBody: 'छूकर WhatsApp पर याद दिलाइए।',
  },
};

function pushDict(locale: Locale): PushDictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES.en;
}

/**
 * What the shopkeeper's phone shows when an order lands.
 *
 * The total is in the title beside the word, not the body — a lock screen
 * truncates the body first, and the size of the order is what decides whether
 * this is worth putting a customer on hold for.
 */
export function newOrderNotification(input: {
  locale: Locale;
  customerName: string;
  customerArea: string;
  orderType: 'DELIVERY' | 'PICKUP';
  /** A restaurant table, or blank. Named first: it is where the food goes. */
  tableNo?: string;
  totalAmountPaise: number;
}): { title: string; body: string } {
  const t = pushDict(input.locale);
  const who = (
    input.tableNo
      ? [`${t.table} ${input.tableNo}`, input.customerName || null]
      : [
          input.customerName || null,
          input.customerArea || null,
          input.orderType === 'DELIVERY' ? t.newOrderDelivery : t.newOrderPickup,
        ]
  )
    .filter(Boolean)
    .join(' · ');

  return {
    title: `${t.newOrderTitle} · ${plainPaise(input.totalAmountPaise)}`,
    body: who,
  };
}

/**
 * What the customer's phone shows when their order moves.
 *
 * Returns null for the states that are not worth interrupting somebody for. An
 * order going from NEW to CONFIRMED at the instant it is placed is not news to
 * the person who just placed it, and a notification that says nothing is how a
 * customer turns notifications off.
 */
export function orderStatusNotification(input: {
  locale: Locale;
  shopName: string;
  status: OrderStatus;
  orderType: 'DELIVERY' | 'PICKUP';
}): { title: string; body: string } | null {
  const t = pushDict(input.locale);

  /**
   * Two things reach the customer's phone: an order the shop could not take,
   * and an order that is done with its bill on WhatsApp. There is no "ready"
   * step any more (see `orderStatusSchema`), and "the shop has your order" is
   * news to nobody who just placed it.
   */
  if (input.status === 'CANCELLED') {
    return { title: t.cancelledTitle, body: `${input.shopName} ${t.cancelledBody}` };
  }
  // DONE, AND THE BILL IS ON WHATSAPP. With the ready step gone, this is the
  // moment the customer's phone should hear about: the same words their bell
  // shows (see `CustomerBell`).
  if (input.status === 'COMPLETED') {
    return { title: t.completedTitle, body: `${input.shopName} ${t.completedBody}` };
  }
  return null;
}

/** What the customer is told when the shop cut the order down to what it had. */
export function orderRevisedNotification(input: {
  locale: Locale;
  shopName: string;
  totalAmountPaise: number;
}): { title: string; body: string } {
  const t = pushDict(input.locale);
  return {
    title: t.revisedTitle,
    body: `${input.shopName} ${t.revisedBody} ${plainPaise(input.totalAmountPaise)}`,
  };
}

/**
 * The owner's nightly summary: the day's total in the title, how it came in
 * underneath. Only the parts that are not zero are named, so a cash-only shop
 * reads "Cash ₹2,400 · 6 orders", not a row of empty UPI and khata figures.
 */
export function dailySummaryNotification(input: {
  locale: Locale;
  totalPaise: number;
  cashPaise: number;
  upiPaise: number;
  khataPaise: number;
  /** Orders placed today, whatever became of them (cancelled ones excluded). */
  orders: number;
  /** Of those, the ones nobody has finished yet. */
  openOrders: number;
  khataCollectedPaise: number;
}): { title: string; body: string } {
  const t = pushDict(input.locale);
  const parts = [
    input.cashPaise > 0 ? `${t.dailyCash} ${plainPaise(input.cashPaise)}` : null,
    input.upiPaise > 0 ? `${t.dailyUpi} ${plainPaise(input.upiPaise)}` : null,
    input.khataPaise > 0 ? `${t.dailyKhata} ${plainPaise(input.khataPaise)}` : null,
    input.orders > 0 ? `${input.orders} ${t.dailyOrders}` : null,
    input.openOrders > 0 ? `${input.openOrders} ${t.dailyOpen}` : null,
    input.khataCollectedPaise > 0
      ? `${t.dailyCollected} ${plainPaise(input.khataCollectedPaise)}`
      : null,
  ].filter(Boolean);
  return {
    title: `${t.dailyTitle} · ${plainPaise(input.totalPaise)}`,
    body: parts.join(' · '),
  };
}

/**
 * The owner's morning list: "Buy today: Mustard oil, Dal, Milk and 4 more".
 * Names arrive already in the owner's language.
 */
export function lowStockNotification(input: { locale: Locale; names: string[] }): { title: string; body: string } {
  const t = pushDict(input.locale);
  const SHOWN = 6;
  const shown = input.names.slice(0, SHOWN).join(', ');
  const extra = input.names.length - SHOWN;
  return {
    title: t.lowStockTitle,
    body: extra > 0 ? `${shown} · +${extra} ${t.lowStockMore}` : shown,
  };
}

/** The weekly "6 customers owe ₹8,400 — send reminders?". */
export function khataNudgeNotification(input: {
  locale: Locale;
  customers: number;
  owedPaise: number;
}): { title: string; body: string } {
  const t = pushDict(input.locale);
  return {
    title: t.khataNudgeTitle.replace('{n}', String(input.customers)).replace('{amount}', plainPaise(input.owedPaise)),
    body: t.khataNudgeBody,
  };
}

/** "Table 4" in the owner's language, for the new-order notification. */
export function tableLabel(locale: Locale, tableNo: string): string {
  return `${pushDict(locale).table} ${tableNo}`;
}

/**
 * What the owner's phone shows about their free trial.
 *
 * TWO MOMENTS, NOT ONE. The day it ends is too late to be the first anybody
 * hears of it — an owner who opens the app to a locked item list on a Tuesday
 * morning has been ambushed by us, and the fix takes a payment they have not
 * arranged. So there is a warning while there is still time to act on it, and
 * the plain fact when it happens.
 *
 * Neither says the shop has stopped, because it has not: the storefront and the
 * QR go on working when a trial lapses. Only editing stops. Saying "your shop
 * is closed" would be a lie that costs the owner a day of panic.
 */
export function trialNotification(input: {
  locale: Locale;
  /** Days remaining. Zero or less means it has already run out. */
  daysLeft: number;
}): { title: string; body: string } {
  const t = pushDict(input.locale);

  if (input.daysLeft <= 0) {
    return { title: t.trialOverTitle, body: t.trialOverBody };
  }

  return {
    title: `${t.trialEndingTitle} · ${input.daysLeft} ${t.trialEndingDays}`,
    body: t.trialEndingBody,
  };
}
