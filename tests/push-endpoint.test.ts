import { describe, expect, it } from 'vitest';
import { isPushServiceUrl } from '@/lib/validators';

describe('isPushServiceUrl', () => {
  it('accepts the real browser push services', () => {
    expect(isPushServiceUrl('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isPushServiceUrl('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(isPushServiceUrl('https://web.push.apple.com/QW')).toBe(true);
    expect(isPushServiceUrl('https://wns2-par02p.notify.windows.com/w/?token=1')).toBe(true);
  });

  it('refuses anything else', () => {
    expect(isPushServiceUrl('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
    expect(isPushServiceUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isPushServiceUrl('https://localhost/x')).toBe(false);
    expect(isPushServiceUrl('https://fcm.googleapis.com.evil.com/x')).toBe(false);
    expect(isPushServiceUrl('https://evilnotify.windows.com/x')).toBe(false);
    expect(isPushServiceUrl('https://fcm.googleapis.com:8443/x')).toBe(false);
    expect(isPushServiceUrl('not a url')).toBe(false);
  });
});
