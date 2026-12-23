'use client';

import { useSyncExternalStore } from 'react';

/** `data-play-app` is set once, before first paint, and never changes. */
const noSubscription = () => () => {};

function isPlayApp(): boolean {
  return document.documentElement.hasAttribute('data-play-app');
}

/**
 * True inside the Google Play app, where no way to pay may be shown. Always
 * false on the server. See lib/play-app.ts.
 */
export function usePlayApp(): boolean {
  return useSyncExternalStore(noSubscription, isPlayApp, () => false);
}
