import { describe, expect, it } from 'vitest';
import { compareCategories, sortByCategory } from '@/lib/category-order';

describe('category order', () => {
  it('puts staples before Baby Care and Art & Craft', () => {
    const sorted = ['Baby Care', 'Art & Craft', 'Spices', 'Rice & Atta', 'Dal & Pulses'].sort(compareCategories);
    expect(sorted).toEqual(['Rice & Atta', 'Dal & Pulses', 'Spices', 'Baby Care', 'Art & Craft']);
  });

  it("puts an owner's own categories after the known ones, A to Z, and blank last", () => {
    const sorted = ['', 'Zebra', 'Apple Things', 'Dairy'].sort(compareCategories);
    expect(sorted).toEqual(['Dairy', 'Apple Things', 'Zebra', '']);
  });

  it('keeps the order inside a category', () => {
    const items = [
      { name: 'Diaper', category: 'Baby Care' },
      { name: 'Basmati', category: 'Rice & Atta' },
      { name: 'Atta', category: 'Rice & Atta' },
    ];
    expect(sortByCategory(items).map((i) => i.name)).toEqual(['Basmati', 'Atta', 'Diaper']);
  });
});
