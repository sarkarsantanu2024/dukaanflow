import { describe, expect, it } from 'vitest';
import { deliveryOpen, distanceMeters, formatDistance, withinDeliveryRadius } from '@/lib/delivery';

// Esplanade, Kolkata, and points roughly 1 km and 5 km north of it.
const shop = { lat: 22.5646, lng: 88.3509 };
const near = { lat: 22.5736, lng: 88.3509 };
const far = { lat: 22.6096, lng: 88.3509 };

describe('delivery radius', () => {
  it('measures straight-line distance', () => {
    expect(distanceMeters(shop, near)).toBeGreaterThan(950);
    expect(distanceMeters(shop, near)).toBeLessThan(1050);
    expect(distanceMeters(shop, shop)).toBe(0);
  });

  it('allows 2 km, refuses 5 km', () => {
    expect(withinDeliveryRadius(distanceMeters(shop, near))).toBe(true);
    expect(withinDeliveryRadius(2100)).toBe(true); // GPS leeway
    expect(withinDeliveryRadius(distanceMeters(shop, far))).toBe(false);
  });

  it('offers delivery only with operator, owner and location all set', () => {
    const base = { deliveryEnabled: true, ownerDeliveryOn: true, shopLat: shop.lat, shopLng: shop.lng };
    expect(deliveryOpen(base)).toBe(true);
    expect(deliveryOpen({ ...base, deliveryEnabled: false })).toBe(false);
    expect(deliveryOpen({ ...base, ownerDeliveryOn: false })).toBe(false);
    expect(deliveryOpen({ ...base, shopLat: null })).toBe(false);
  });

  it('formats distances', () => {
    expect(formatDistance(1430)).toBe('1.4 km');
    expect(formatDistance(604)).toBe('600 m');
  });
});
