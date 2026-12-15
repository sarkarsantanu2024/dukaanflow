import { describe, expect, it } from 'vitest';
import { khataNudgeNotification, lowStockNotification } from '@/lib/push-text';

describe('morning notifications', () => {
  it('lists what to buy, and counts the rest', () => {
    const names = ['Mustard oil', 'Dal', 'Milk', 'Sugar', 'Salt', 'Atta', 'Rice', 'Tea'];
    const n = lowStockNotification({ locale: 'en', names });
    expect(n.title).toBe('Buy today');
    expect(n.body).toBe('Mustard oil, Dal, Milk, Sugar, Salt, Atta · +2 more');
  });

  it('a short list has no "more"', () => {
    expect(lowStockNotification({ locale: 'bn', names: ['ডাল'] })).toEqual({ title: 'আজ কিনতে হবে', body: 'ডাল' });
  });

  it('weekly khata nudge names the count and amount', () => {
    const n = khataNudgeNotification({ locale: 'en', customers: 6, owedPaise: 840000 });
    expect(n.title).toContain('6 customers owe');
    expect(n.title).toContain('8400');
  });
});
