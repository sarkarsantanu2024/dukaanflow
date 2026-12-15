import { describe, expect, it } from 'vitest';
import { cleanTableNo, seatsCustomers, tableUrl } from '@/lib/tables';
import { orderSchema } from '@/lib/validators';
import { dailySummaryNotification, newOrderNotification } from '@/lib/push-text';

const base = {
  shopSlug: 'qa-restaurant',
  customerName: 'Rekha',
  customerPhone: '9800000011',
  items: [{ itemId: '6f1b0b9e-2f4a-4b8e-9a51-2b1b6a0c1d11', quantity: 1 }],
};

describe('table numbers', () => {
  it('accepts short plain table names and upper-cases them', () => {
    expect(cleanTableNo('4')).toBe('4');
    expect(cleanTableNo(' a2 ')).toBe('A2');
    expect(cleanTableNo(['12', '9'])).toBe('12');
  });

  it('refuses anything else in the URL', () => {
    expect(cleanTableNo(undefined)).toBeNull();
    expect(cleanTableNo('')).toBeNull();
    expect(cleanTableNo('<script>')).toBeNull();
    expect(cleanTableNo('1234567')).toBeNull();
  });

  it('is offered to restaurants, not groceries', () => {
    expect(seatsCustomers('RESTAURANT')).toBe(true);
    expect(seatsCustomers('GROCERY')).toBe(false);
  });

  it('builds the link the table QR opens', () => {
    expect(tableUrl('https://x.in', 'dhaba', '4')).toBe('https://x.in/shop/dhaba?table=4');
  });
});

describe('order rules for a table', () => {
  it('a table order needs no area', () => {
    const parsed = orderSchema.safeParse({ ...base, orderType: 'PICKUP', tableNo: '4' });
    expect(parsed.success).toBe(true);
  });

  it('an ordinary order still needs an area', () => {
    const parsed = orderSchema.safeParse({ ...base, orderType: 'PICKUP' });
    expect(parsed.success).toBe(false);
  });

  it('a table order cannot be a delivery', () => {
    const parsed = orderSchema.safeParse({
      ...base,
      orderType: 'DELIVERY',
      customerAddress: 'Somewhere',
      tableNo: '4',
    });
    expect(parsed.success).toBe(false);
  });

  it('refuses a made-up table value', () => {
    const parsed = orderSchema.safeParse({ ...base, orderType: 'PICKUP', tableNo: 'DROP TABLE' });
    expect(parsed.success).toBe(false);
  });
});

describe('notifications', () => {
  it('a new table order names the table first', () => {
    const { body } = newOrderNotification({
      locale: 'en',
      customerName: 'Rekha',
      customerArea: '',
      orderType: 'PICKUP',
      tableNo: '4',
      totalAmountPaise: 12000,
    });
    expect(body).toBe('Table 4 · Rekha');
  });

  it('the daily summary shows only the parts that happened', () => {
    const { title, body } = dailySummaryNotification({
      locale: 'en',
      totalPaise: 425000,
      cashPaise: 180000,
      upiPaise: 245000,
      khataPaise: 0,
      orders: 12,
      openOrders: 2,
      khataCollectedPaise: 0,
    });
    expect(title).toContain("Today's sales");
    expect(title).toContain('₹4250');
    expect(body).toContain('Cash');
    expect(body).toContain('UPI');
    expect(body).not.toContain('Khata');
    expect(body).toContain('12 orders');
    expect(body).toContain('2 still open');
  });
});
