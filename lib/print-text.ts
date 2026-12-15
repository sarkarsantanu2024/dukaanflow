/** Words for printing a bill on a Bluetooth receipt printer, in all three languages. */

import type { Locale } from './i18n';

const TEXT = {
  en: {
    print: 'Print',
    printed: 'Sent to the printer',
    unsupported: 'This printer cannot be reached from the app. It needs Bluetooth Low Energy (BLE).',
    failed: 'Could not print. Is the printer on and nearby?',
  },
  bn: {
    print: 'প্রিন্ট',
    printed: 'প্রিন্টারে পাঠানো হয়েছে',
    unsupported: 'এই প্রিন্টারে অ্যাপ থেকে পৌঁছানো যাচ্ছে না। Bluetooth Low Energy (BLE) প্রিন্টার লাগবে।',
    failed: 'প্রিন্ট হল না। প্রিন্টার চালু আর কাছে আছে তো?',
  },
  hi: {
    print: 'प्रिंट',
    printed: 'प्रिंटर को भेज दिया',
    unsupported: 'यह प्रिंटर ऐप से नहीं जुड़ रहा। Bluetooth Low Energy (BLE) वाला प्रिंटर चाहिए।',
    failed: 'प्रिंट नहीं हुआ। प्रिंटर चालू और पास में है?',
  },
} as const;

export function printText(locale: Locale) {
  return TEXT[locale] ?? TEXT.en;
}
