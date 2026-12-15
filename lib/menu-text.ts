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
    deleteRow: 'Delete my shop',
    deleteRowSub: 'Remove the shop and all its data',
    tablesRow: 'Table QR codes',
    tablesRowSub: 'Print one for each table',
    deleteTitle: 'Delete my shop',
    deleteWarn:
      'This removes your shop page, every item, order, khata, customer and photo for ever. Customers will no longer be able to order. This cannot be undone.',
    deleteTypeLabel: 'Type DELETE to confirm',
    deletePinLabel: 'Your 6-digit PIN',
    deleteButton: 'Delete shop for ever',
    deleteDone: 'Your shop has been deleted.',
    deleteDemo: 'The demo shop cannot be deleted.',
    deleteWrongPin: 'Incorrect PIN',
  },
  bn: {
    back: 'ফিরে যান',
    editPhotos: 'দোকানের ছবি আর আপনার ছবি বদলান',
    announceShort: 'অর্ডার এলে বেল বাজবে আর বলে দেবে',
    noticeShowing: 'এখন দেখাচ্ছে',
    noticeLater: 'পরে শুরু হবে',
    noticeEnded: 'শেষ হয়ে গেছে',
    deleteRow: 'আমার দোকান মুছে দিন',
    deleteRowSub: 'দোকান আর তার সব তথ্য মুছে যাবে',
    tablesRow: 'টেবিলের QR কোড',
    tablesRowSub: 'প্রতিটা টেবিলের জন্য একটা প্রিন্ট করুন',
    deleteTitle: 'আমার দোকান মুছে দিন',
    deleteWarn:
      'আপনার দোকানের পাতা, সব জিনিস, অর্ডার, খাতা, খদ্দের আর ছবি চিরকালের মতো মুছে যাবে। খদ্দেররা আর অর্ডার দিতে পারবেন না। এটা আর ফেরানো যাবে না।',
    deleteTypeLabel: 'নিশ্চিত করতে DELETE লিখুন',
    deletePinLabel: 'আপনার ৬ সংখ্যার PIN',
    deleteButton: 'দোকান চিরকালের মতো মুছুন',
    deleteDone: 'আপনার দোকান মুছে দেওয়া হয়েছে।',
    deleteDemo: 'ডেমো দোকান মোছা যায় না।',
    deleteWrongPin: 'PIN ভুল',
  },
  hi: {
    back: 'वापस',
    editPhotos: 'दुकान की फ़ोटो और अपनी फ़ोटो बदलें',
    announceShort: 'ऑर्डर आने पर घंटी बजे और बोलकर बताए',
    noticeShowing: 'अभी दिख रही है',
    noticeLater: 'बाद में शुरू होगी',
    noticeEnded: 'ख़त्म हो गई',
    deleteRow: 'मेरी दुकान हटाएँ',
    deleteRowSub: 'दुकान और उसका सारा डेटा हट जाएगा',
    tablesRow: 'टेबल के QR कोड',
    tablesRowSub: 'हर टेबल के लिए एक प्रिंट कीजिए',
    deleteTitle: 'मेरी दुकान हटाएँ',
    deleteWarn:
      'आपकी दुकान का पेज, सारे सामान, ऑर्डर, खाता, ग्राहक और फ़ोटो हमेशा के लिए हट जाएँगे। ग्राहक फिर ऑर्डर नहीं दे पाएँगे। यह वापस नहीं होगा।',
    deleteTypeLabel: 'पक्का करने के लिए DELETE लिखें',
    deletePinLabel: 'आपका 6 अंकों का PIN',
    deleteButton: 'दुकान हमेशा के लिए हटाएँ',
    deleteDone: 'आपकी दुकान हटा दी गई है।',
    deleteDemo: 'डेमो दुकान हटाई नहीं जा सकती।',
    deleteWrongPin: 'PIN गलत है',
  },
} as const;

export function menuText(locale: Locale) {
  return TEXT[locale] ?? TEXT.en;
}
