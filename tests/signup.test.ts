import { describe, expect, it } from 'vitest';
import { ownerPhoneLoginSchema, ownerSignupSchema } from '@/lib/validators';
import { OWNER_TTL_MS } from '@/lib/auth';
import { SIGNUP_TRIAL_DAYS } from '@/lib/plans';

/**
 * Self-signup at /start: the three things required, the rest optional, and the
 * promises made to the owner (three months free, not asked for the PIN again).
 */

const base = { ownerName: 'Ramesh Das', phone: '9830012345', type: 'GROCERY', pin: '482915' };

describe('owner signup', () => {
  it('needs only a name, a number, a kind of shop and a PIN', () => {
    const parsed = ownerSignupSchema.safeParse(base);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.shopName).toBe('');
      expect(parsed.data.ownerImageData).toBe('');
      expect(parsed.data.locale).toBe('bn');
    }
  });

  it('accepts a number typed with +91, spaces or Bengali digits', () => {
    for (const phone of ['+91 98300 12345', '09830012345', '৯৮৩০০১২৩৪৫']) {
      const parsed = ownerSignupSchema.safeParse({ ...base, phone });
      expect(parsed.success && parsed.data.phone).toBe('9830012345');
    }
  });

  it('refuses a number that is not an Indian mobile', () => {
    expect(ownerSignupSchema.safeParse({ ...base, phone: '12345' }).success).toBe(false);
    expect(ownerSignupSchema.safeParse({ ...base, phone: '5830012345' }).success).toBe(false);
  });

  it('refuses a PIN a stranger would try first', () => {
    for (const pin of ['123456', '000000', '777777', '654321']) {
      const parsed = ownerSignupSchema.safeParse({ ...base, pin });
      expect(parsed.success).toBe(false);
    }
  });

  it('refuses a PIN that is not six digits', () => {
    expect(ownerSignupSchema.safeParse({ ...base, pin: '4829' }).success).toBe(false);
    expect(ownerSignupSchema.safeParse({ ...base, pin: 'abcdef' }).success).toBe(false);
  });

  it('needs the kind of shop, from the offered list', () => {
    const { type: _type, ...noType } = base;
    expect(ownerSignupSchema.safeParse(noType).success).toBe(false);
    // A retired kind is refused; the small restaurant is offered again (2026-12-15).
    expect(ownerSignupSchema.safeParse({ ...base, type: 'TEA_STALL' }).success).toBe(false);
    expect(ownerSignupSchema.safeParse({ ...base, type: 'RESTAURANT' }).success).toBe(true);
  });

  it('needs a name of at least two letters', () => {
    expect(ownerSignupSchema.safeParse({ ...base, ownerName: ' R ' }).success).toBe(false);
  });

  it('does not refuse an easy PIN at sign-in, only at signup', () => {
    // An owner whose PIN the Super Admin issued before these rules must still
    // get in, whatever it is.
    expect(ownerPhoneLoginSchema.safeParse({ phone: base.phone, pin: '123456' }).success).toBe(true);
  });
});

describe('the promises made at signup', () => {
  it('gives three months free', () => {
    expect(SIGNUP_TRIAL_DAYS).toBe(90);
  });

  it('keeps the owner signed in on their phone for a year', () => {
    expect(OWNER_TTL_MS).toBe(365 * 24 * 60 * 60 * 1000);
  });
});
