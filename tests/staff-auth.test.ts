import { describe, expect, it } from 'vitest';
import {
  createOwnerToken,
  createStaffToken,
  readOwnerToken,
  readStaffToken,
  STAFF_TTL_MS,
} from '@/lib/auth';

process.env.COOKIE_SECRET = 'test-cookie-secret-that-is-long-enough';

const STAFF_ID = '0b9a4a52-4b8e-4a7a-9d3c-2f1e8f6b1c11';

describe('counter helper token', () => {
  it('round-trips the shop, the helper and the PIN version', async () => {
    const token = await createStaffToken('sarkar-stores', STAFF_ID, 1234);
    expect(await readStaffToken(token)).toEqual({ slug: 'sarkar-stores', staffId: STAFF_ID, pinVersion: 1234 });
  });

  it('cannot be repointed at another shop', async () => {
    const token = await createStaffToken('sarkar-stores', STAFF_ID, 1234);
    const forged = token.replace('sarkar-stores', 'other-shop');
    expect(await readStaffToken(forged)).toBeNull();
  });

  it('cannot carry a different PIN version', async () => {
    const token = await createStaffToken('sarkar-stores', STAFF_ID, 1234);
    const parts = token.split('.');
    parts[3] = '9999';
    expect(await readStaffToken(parts.join('.'))).toBeNull();
  });

  it('expires', async () => {
    const token = await createStaffToken('sarkar-stores', STAFF_ID, 1234, Date.now() - STAFF_TTL_MS - 1000);
    expect(await readStaffToken(token)).toBeNull();
  });

  it('is never an owner token, and an owner token is never a helper token', async () => {
    const staff = await createStaffToken('sarkar-stores', STAFF_ID, 1234);
    const owner = await createOwnerToken('sarkar-stores', 1234);
    expect(await readOwnerToken(staff)).toBeNull();
    expect(await readStaffToken(owner)).toBeNull();
  });

  it('a helper token whose slug part is moved into the owner shape still fails', async () => {
    // `<exp>.<slug>.<staffId>.<pin>.<sig>` cut down to four parts must not
    // verify as an owner session signed by the same secret.
    const staff = await createStaffToken('sarkar-stores', STAFF_ID, 1234);
    const [exp, slug, , pin, sig] = staff.split('.');
    expect(await readOwnerToken([exp, slug, pin, sig].join('.'))).toBeNull();
  });
});
