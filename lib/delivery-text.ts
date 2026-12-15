/**
 * Words for the delivery switch, the shop location and the 2 km check, for
 * the owner and the customer, in all three languages. "{d}" is a distance.
 */

import type { Locale } from './i18n';

const TEXT = {
  en: {
    title: 'Home delivery',
    onWord: 'On',
    offWord: 'Off',
    radius: 'Within 2 km',
    freeWord: 'free',
    chargeWord: 'charge',
    noLocation: 'Shop location not saved',
    chargeTitle: 'Charges',
    on: 'Home delivery is ON',
    off: 'Home delivery is OFF',
    turnOn: 'Turn on',
    turnOff: 'Turn off',
    offHint: 'Customers can only pick up. Turn it on when someone can deliver.',
    onHint: 'Customers within 2 km can choose delivery.',
    needLocation: 'Stand inside your shop and tap “Save shop location”. You deliver within 2 km of it.',
    saveLocation: 'Save shop location',
    updateLocation: 'Update shop location',
    locationSaved: 'Shop location saved',
    locationFailed: 'Could not get the location. Turn on the phone’s location (GPS) and allow it.',
    // Customer
    shareLocation: 'Share my location',
    checking: 'Checking…',
    within: 'You are {d} from the shop. Delivery is available.',
    tooFar: 'You are {d} from the shop. This shop delivers only within 2 km. Please choose Pickup.',
    needShare: 'The shop delivers within 2 km. Share your location to check.',
    mapLink: 'Open in map',
  },
  bn: {
    title: 'হোম ডেলিভারি',
    onWord: 'চালু',
    offWord: 'বন্ধ',
    radius: '২ কিমির মধ্যে',
    freeWord: 'বিনা পয়সায়',
    chargeWord: 'চার্জ',
    noLocation: 'দোকানের লোকেশন রাখা হয়নি',
    chargeTitle: 'চার্জ',
    on: 'হোম ডেলিভারি চালু',
    off: 'হোম ডেলিভারি বন্ধ',
    turnOn: 'চালু করুন',
    turnOff: 'বন্ধ করুন',
    offHint: 'খদ্দের শুধু দোকান থেকে নিতে পারবেন। কেউ পৌঁছে দিতে পারলে চালু করুন।',
    onHint: '২ কিমির মধ্যের খদ্দের ডেলিভারি নিতে পারবেন।',
    needLocation: 'দোকানের ভেতরে দাঁড়িয়ে “দোকানের লোকেশন রাখুন” চাপুন। সেখান থেকে ২ কিমির মধ্যে ডেলিভারি হবে।',
    saveLocation: 'দোকানের লোকেশন রাখুন',
    updateLocation: 'দোকানের লোকেশন বদলান',
    locationSaved: 'দোকানের লোকেশন রাখা হয়েছে',
    locationFailed: 'লোকেশন পাওয়া গেল না। ফোনের লোকেশন (GPS) চালু করে অনুমতি দিন।',
    shareLocation: 'আমার লোকেশন দিন',
    checking: 'দেখা হচ্ছে…',
    within: 'আপনি দোকান থেকে {d} দূরে। ডেলিভারি পাবেন।',
    tooFar: 'আপনি দোকান থেকে {d} দূরে। এই দোকান শুধু ২ কিমির মধ্যে ডেলিভারি দেয়। দোকান থেকে নিন বেছে নিন।',
    needShare: 'দোকান ২ কিমির মধ্যে ডেলিভারি দেয়। দেখতে আপনার লোকেশন দিন।',
    mapLink: 'ম্যাপে দেখুন',
  },
  hi: {
    title: 'होम डिलीवरी',
    onWord: 'चालू',
    offWord: 'बंद',
    radius: '2 किमी तक',
    freeWord: 'मुफ़्त',
    chargeWord: 'चार्ज',
    noLocation: 'दुकान की लोकेशन सेव नहीं है',
    chargeTitle: 'चार्ज',
    on: 'होम डिलीवरी चालू है',
    off: 'होम डिलीवरी बंद है',
    turnOn: 'चालू करें',
    turnOff: 'बंद करें',
    offHint: 'ग्राहक सिर्फ़ दुकान से ले सकते हैं। कोई पहुँचा सके तब चालू करें।',
    onHint: '2 किमी के अंदर के ग्राहक डिलीवरी चुन सकते हैं।',
    needLocation: 'दुकान के अंदर खड़े होकर “दुकान की लोकेशन सेव करें” दबाइए। वहाँ से 2 किमी तक डिलीवरी होगी।',
    saveLocation: 'दुकान की लोकेशन सेव करें',
    updateLocation: 'दुकान की लोकेशन बदलें',
    locationSaved: 'दुकान की लोकेशन सेव हो गई',
    locationFailed: 'लोकेशन नहीं मिली। फ़ोन की लोकेशन (GPS) चालू करके अनुमति दें।',
    shareLocation: 'मेरी लोकेशन दें',
    checking: 'देख रहे हैं…',
    within: 'आप दुकान से {d} दूर हैं। डिलीवरी मिलेगी।',
    tooFar: 'आप दुकान से {d} दूर हैं। यह दुकान सिर्फ़ 2 किमी तक डिलीवरी करती है। पिकअप चुनें।',
    needShare: 'दुकान 2 किमी तक डिलीवरी करती है। जाँचने के लिए अपनी लोकेशन दें।',
    mapLink: 'मैप में देखें',
  },
} as const;

export function deliveryText(locale: Locale) {
  return TEXT[locale] ?? TEXT.en;
}

/** The phone's GPS position. Free: no map service is involved. */
export function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('no geolocation'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      reject,
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}

/** A free Google Maps link to a point, for the delivery boy. */
export function mapLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
