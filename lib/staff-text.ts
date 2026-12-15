/**
 * Words for counter helpers: the owner's "Counter helpers" page in the Menu,
 * and the few things a helper sees about themselves.
 */

import type { Locale } from './i18n';

const TEXT = {
  en: {
    row: 'Counter helpers',
    rowSub: 'Let a helper sell with their own PIN',
    title: 'Counter helpers',
    intro:
      "A helper signs in on the app with the shop's phone number and their own PIN. They can sell for cash or UPI and handle orders. They cannot see the khata, give udhaar, cancel an order, change prices or see your takings.",
    none: 'No helpers yet.',
    nameLabel: "Helper's name",
    namePlaceholder: 'e.g. Raju',
    add: 'Add helper',
    limit: 'You can have up to 5 helpers.',
    pinFor: (name: string) => `PIN for ${name}`,
    pinNote: 'Write it down or tell them now. It will not be shown again.',
    signInHow: (phone: string) => `Sign in with phone ${phone} and this PIN.`,
    done: 'Done',
    newPin: 'New PIN',
    remove: 'Remove',
    removeConfirm: (name: string) => `Remove ${name}? They are signed out at once.`,
    yes: 'Yes, remove',
    no: 'No',
    helper: 'Helper',
    signedInAs: (name: string) => `Signed in as ${name}`,
    helperNote: 'Helpers can sell and handle orders. For anything else, ask the owner.',
  },
  bn: {
    row: 'কাউন্টারের সহকারী',
    rowSub: 'সহকারী নিজের PIN দিয়ে বিক্রি করবে',
    title: 'কাউন্টারের সহকারী',
    intro:
      'সহকারী অ্যাপে দোকানের ফোন নম্বর আর নিজের PIN দিয়ে ঢুকবে। সে নগদ বা UPI-তে বিক্রি করতে আর অর্ডার সামলাতে পারবে। খাতা দেখা, ধার দেওয়া, অর্ডার বাতিল, দাম বদলানো বা আপনার বিক্রির হিসেব দেখা — এগুলো পারবে না।',
    none: 'এখনও কোনো সহকারী নেই।',
    nameLabel: 'সহকারীর নাম',
    namePlaceholder: 'যেমন রাজু',
    add: 'সহকারী যোগ করুন',
    limit: 'সর্বোচ্চ ৫ জন সহকারী রাখা যায়।',
    pinFor: (name: string) => `${name}-এর PIN`,
    pinNote: 'এখনই লিখে রাখুন বা বলে দিন। এটা আর দেখানো হবে না।',
    signInHow: (phone: string) => `ফোন ${phone} আর এই PIN দিয়ে ঢুকবে।`,
    done: 'হয়ে গেছে',
    newPin: 'নতুন PIN',
    remove: 'সরান',
    removeConfirm: (name: string) => `${name}-কে সরাবেন? সঙ্গে সঙ্গে বেরিয়ে যাবে।`,
    yes: 'হ্যাঁ, সরান',
    no: 'না',
    helper: 'সহকারী',
    signedInAs: (name: string) => `${name} হিসেবে ঢুকেছেন`,
    helperNote: 'সহকারী বিক্রি আর অর্ডার সামলাতে পারে। বাকি সব কিছুর জন্য মালিককে বলুন।',
  },
  hi: {
    row: 'काउंटर सहायक',
    rowSub: 'सहायक अपने PIN से बिक्री करे',
    title: 'काउंटर सहायक',
    intro:
      'सहायक ऐप में दुकान के फ़ोन नंबर और अपने PIN से साइन इन करेगा। वह नकद या UPI में बिक्री कर सकता है और ऑर्डर संभाल सकता है। खाता देखना, उधार देना, ऑर्डर रद्द करना, दाम बदलना या आपकी बिक्री का हिसाब देखना — ये नहीं कर सकता।',
    none: 'अभी कोई सहायक नहीं है।',
    nameLabel: 'सहायक का नाम',
    namePlaceholder: 'जैसे राजू',
    add: 'सहायक जोड़ें',
    limit: 'ज़्यादा से ज़्यादा 5 सहायक रख सकते हैं।',
    pinFor: (name: string) => `${name} का PIN`,
    pinNote: 'अभी लिख लीजिए या बता दीजिए। यह फिर नहीं दिखेगा।',
    signInHow: (phone: string) => `फ़ोन ${phone} और इस PIN से साइन इन करें।`,
    done: 'हो गया',
    newPin: 'नया PIN',
    remove: 'हटाएँ',
    removeConfirm: (name: string) => `${name} को हटाएँ? वह तुरंत बाहर हो जाएगा।`,
    yes: 'हाँ, हटाएँ',
    no: 'नहीं',
    helper: 'सहायक',
    signedInAs: (name: string) => `${name} के नाम से साइन इन`,
    helperNote: 'सहायक बिक्री और ऑर्डर संभाल सकता है। बाकी किसी काम के लिए मालिक से कहें।',
  },
} as const;

export function staffText(locale: Locale) {
  return TEXT[locale] ?? TEXT.en;
}
