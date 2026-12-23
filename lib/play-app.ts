/**
 * Is this page running inside the Google Play app (the TWA in `android/`)?
 *
 * WHY IT MATTERS. Google Play's Payments policy: an app on Play that charges
 * for its own digital service must use Google Play Billing, and must not lead
 * users to any other way to pay. Halkhata's plan is paid by UPI to the
 * operator (`UpgradeFlow`). So inside the Play app every price, "Pay" button
 * and payment flow is hidden; the owner sees where their plan stands and
 * nothing more. In a normal browser nothing changes, and that is where an
 * owner pays.
 *
 * HOW IT KNOWS. Either sign marks this browser tab for the rest of its life:
 *  - the app's start address carries `?src=play` (android/…/strings.xml);
 *  - Chrome gives a Trusted Web Activity the referrer
 *    `android-app://<package>`, which also covers links opened in the app.
 * The mark lives in sessionStorage, which belongs to one tab. The app's tab
 * and the owner's ordinary Chrome tabs share cookies but not this, so paying
 * on the website in Chrome keeps working on the same phone.
 *
 * `PLAY_APP_SCRIPT` runs in <head> before the first paint and sets
 * `data-play-app` on <html>. Anything marked `data-pay-ui` is hidden by CSS
 * at once (globals.css), so a Pay button never flashes up before React
 * hydrates. After that, components drop it entirely through `usePlayApp()`
 * (lib/use-play-app.ts; kept apart so this file stays importable from the
 * server-rendered root layout).
 */

export const PLAY_APP_PACKAGE = 'in.co.nexvoratechnologies.halkhata';
export const PLAY_APP_KEY = 'hk-play-app';

export const PLAY_APP_SCRIPT = `try{var s=sessionStorage;if(new URLSearchParams(location.search).get('src')==='play'||document.referrer.indexOf('android-app://${PLAY_APP_PACKAGE}')===0)s.setItem('${PLAY_APP_KEY}','1');if(s.getItem('${PLAY_APP_KEY}')==='1')document.documentElement.setAttribute('data-play-app','')}catch(e){}`;
