/**
 * The shop's GST number, and the words around it, in all three languages.
 * Database-free so the Menu card can import it.
 */

import type { Locale } from './i18n';

/**
 * A GSTIN: 2-digit state code, the 10-character PAN, the entity number, a
 * "Z", and a check character. Checked for shape only — the check character's
 * arithmetic is not run, so a typo in it gets through; the owner reads it off
 * their own certificate and a shape check catches the usual slips (a missing
 * character, an O for a 0 in the digits).
 */
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Spaces dropped and capitals made, as people type it off the certificate. */
export function normaliseGstin(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export function isGstin(value: string): boolean {
  return GSTIN_RE.test(value);
}

const TEXT = {
  en: {
    row: 'GST bill',
    rowOff: 'Add your GST number to the bill',
    title: 'GST bill',
    label: 'GST number (GSTIN)',
    help: 'With a GST number, every bill says "Tax Invoice" and shows the number. Prices stay as they are.',
    bad: 'That does not look like a GST number. It has 15 letters and numbers, like 19ABCDE1234F1Z5.',
    save: 'Save',
    saved: 'Saved',
    remove: 'Remove GST number',
    removed: 'Removed',
  },
  bn: {
    row: 'GST বিল',
    rowOff: 'বিলে আপনার GST নম্বর দিন',
    title: 'GST বিল',
    label: 'GST নম্বর (GSTIN)',
    help: 'GST নম্বর দিলে প্রতিটি বিলে "Tax Invoice" আর নম্বরটা থাকবে। দাম যেমন আছে তেমনই থাকবে।',
    bad: 'এটা GST নম্বর মনে হচ্ছে না। এতে ১৫টা অক্ষর আর সংখ্যা থাকে, যেমন 19ABCDE1234F1Z5।',
    save: 'রাখুন',
    saved: 'রাখা হয়েছে',
    remove: 'GST নম্বর সরান',
    removed: 'সরানো হয়েছে',
  },
  hi: {
    row: 'GST बिल',
    rowOff: 'बिल पर अपना GST नंबर लगाएँ',
    title: 'GST बिल',
    label: 'GST नंबर (GSTIN)',
    help: 'GST नंबर डालने पर हर बिल पर "Tax Invoice" और नंबर छपेगा। दाम वही रहेंगे।',
    bad: 'यह GST नंबर नहीं लगता। इसमें 15 अक्षर और अंक होते हैं, जैसे 19ABCDE1234F1Z5।',
    save: 'सेव करें',
    saved: 'सेव हो गया',
    remove: 'GST नंबर हटाएँ',
    removed: 'हटा दिया',
  },
} as const;

export function gstText(locale: Locale) {
  return TEXT[locale] ?? TEXT.en;
}
