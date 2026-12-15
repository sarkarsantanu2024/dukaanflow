import { describe, expect, it } from 'vitest';
import { isGstin, normaliseGstin } from '@/lib/gst';

describe('GSTIN', () => {
  it('accepts a well-formed number, typed loosely', () => {
    expect(isGstin(normaliseGstin(' 19abcde1234f1z5 '))).toBe(true);
    expect(isGstin(normaliseGstin('27 AAPFU 0939F 1ZV'))).toBe(true);
  });

  it('refuses the usual slips', () => {
    expect(isGstin('19ABCDE1234F1Z')).toBe(false); // one short
    expect(isGstin('19ABCDE1234F1X5')).toBe(false); // no Z
    expect(isGstin('I9ABCDE1234F1Z5')).toBe(false); // letter for a digit
    expect(isGstin('')).toBe(false);
  });
});
