import { cookies } from 'next/headers';
import {
  createOwnerToken,
  createStaffToken,
  OWNER_COOKIE,
  OWNER_TTL_MS,
  sessionCookieOptions,
  STAFF_COOKIE,
  STAFF_TTL_MS,
} from './auth';
import { generateOwnerPin, hashOwnerPin, verifyOwnerPin } from './password';
import { prisma } from './prisma';

/**
 * Counter helpers. Node only (bcrypt, cookies).
 *
 * A helper signs in exactly where the owner does — the app's start screen,
 * with the SHOP's phone number, or the shop's own sign-in page — but with their
 * own PIN. What they can do is decided in the routes (`counterRole`): bill for
 * cash or UPI, move orders along, open and close the cash drawer. Never the
 * khata, credit, cancelling, prices, the takings, or any setting.
 */

/** A small shop has one or two people at the counter; five is plenty. */
export const MAX_STAFF = 5;

export const STAFF_NAME_MAX = 30;

/**
 * Who a PIN belongs to in this shop: the owner first, then each helper.
 * `null` when it matches nobody.
 */
export async function matchShopPin(
  shop: { id: string; ownerPinHash: string | null; ownerPinSetAt: Date | null },
  pin: string,
): Promise<{ role: 'owner'; pinVersion: number } | { role: 'staff'; staffId: string; pinVersion: number } | null> {
  if (shop.ownerPinHash && shop.ownerPinSetAt && (await verifyOwnerPin(pin, shop.ownerPinHash))) {
    return { role: 'owner', pinVersion: shop.ownerPinSetAt.getTime() };
  }
  const staff = await prisma.staffMember.findMany({
    where: { shopId: shop.id },
    select: { id: true, pinHash: true, pinSetAt: true },
    orderBy: { createdAt: 'asc' },
    take: MAX_STAFF,
  });
  for (const member of staff) {
    if (await verifyOwnerPin(pin, member.pinHash)) {
      return { role: 'staff', staffId: member.id, pinVersion: member.pinSetAt.getTime() };
    }
  }
  return null;
}

/**
 * Sets the cookie for whoever signed in, and clears the other one, so a phone
 * is only ever the owner's or a helper's, never both at once.
 */
export async function startCounterSession(
  slug: string,
  match: NonNullable<Awaited<ReturnType<typeof matchShopPin>>>,
): Promise<void> {
  const store = await cookies();
  if (match.role === 'owner') {
    store.set(OWNER_COOKIE, await createOwnerToken(slug, match.pinVersion), sessionCookieOptions(OWNER_TTL_MS / 1000));
    store.set(STAFF_COOKIE, '', sessionCookieOptions(0));
  } else {
    store.set(
      STAFF_COOKIE,
      await createStaffToken(slug, match.staffId, match.pinVersion),
      sessionCookieOptions(STAFF_TTL_MS / 1000),
    );
    store.set(OWNER_COOKIE, '', sessionCookieOptions(0));
  }
}

/**
 * A new six-digit PIN that is not already somebody else's in this shop.
 *
 * Two people sharing a PIN would make the sign-in pick one of them — and if one
 * of them is the owner, the helper would be signed in AS the owner. So every
 * existing PIN in the shop is checked, and a clash draws again.
 */
export async function freshStaffPin(shopId: string, exceptStaffId?: string): Promise<{ pin: string; hash: string }> {
  const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: { ownerPinHash: true } });
  const others = await prisma.staffMember.findMany({
    where: { shopId, ...(exceptStaffId ? { id: { not: exceptStaffId } } : {}) },
    select: { pinHash: true },
  });
  const hashes = [shop?.ownerPinHash, ...others.map((o) => o.pinHash)].filter((h): h is string => Boolean(h));

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const pin = generateOwnerPin();
    let clash = false;
    for (const hash of hashes) {
      if (await verifyOwnerPin(pin, hash)) {
        clash = true;
        break;
      }
    }
    if (!clash) return { pin, hash: await hashOwnerPin(pin) };
  }
  // Five clashes in a row among at most six PINs out of a million does not
  // happen; if it ever does, refuse rather than hand out a shared PIN.
  throw new Error('Could not draw a unique PIN');
}

/**
 * The owner's new PIN, drawn the same way: never one a helper already has,
 * which would sign that helper in as the owner.
 */
export async function freshOwnerPin(shopId: string): Promise<{ pin: string; hash: string }> {
  const staff = await prisma.staffMember.findMany({ where: { shopId }, select: { pinHash: true } });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const pin = generateOwnerPin();
    let clash = false;
    for (const member of staff) {
      if (await verifyOwnerPin(pin, member.pinHash)) {
        clash = true;
        break;
      }
    }
    if (!clash) return { pin, hash: await hashOwnerPin(pin) };
  }
  throw new Error('Could not draw a unique PIN');
}
