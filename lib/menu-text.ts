/**
 * The few short words the owner Menu's list needs, in all three languages.
 * Each row of the list says one short line; the longer explanations live on
 * the page a row opens.
 */

import type { Locale } from './i18n';

const TEXT = {
  en: {
    back: 'Back',
    editPhotos: 'Change shop photo and your photo',
    announceShort: 'Ring and speak when an order comes',
    noticeShowing: 'Showing now',
    noticeLater: 'Starts later',
    noticeEnded: 'Ended',
  },
  bn: {
    back: 'ফিরে যান',
    editPhotos: 'দোকানের ছবি আর আপনার ছবি বদলান',
    announceShort: 'অর্ডার এলে বেল বাজবে আর বলে দেবে',
    noticeShowing: 'এখন দেখাচ্ছে',
    noticeLater: 'পরে শুরু হবে',
    noticeEnded: 'শেষ হয়ে গেছে',
  },
  hi: {
    back: 'वापस',
    editPhotos: 'दुकान की फ़ोटो और अपनी फ़ोटो बदलें',
    announceShort: 'ऑर्डर आने पर घंटी बजे और बोलकर बताए',
    noticeShowing: 'अभी दिख रही है',
    noticeLater: 'बाद में शुरू होगी',
    noticeEnded: 'ख़त्म हो गई',
  },
} as const;

export function menuText(locale: Locale) {
  return TEXT[locale] ?? TEXT.en;
}
