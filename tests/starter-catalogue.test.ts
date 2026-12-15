import { describe, expect, it } from 'vitest';
import { BUSINESSES } from '@/lib/business-types';
import { starterCatalogue } from '@/lib/starter-catalogue';

describe('starter catalogues', () => {
  it.each(BUSINESSES.map((b) => [b.type] as const))('%s lists each item once', (type) => {
    const keys = starterCatalogue(type).map((item) => `${item.name.toLowerCase()}|${item.unit}`);
    const repeated = keys.filter((key, index) => keys.indexOf(key) !== index);
    expect(repeated).toEqual([]);
  });

  it('every offered business has items to start from', () => {
    for (const b of BUSINESSES) expect(starterCatalogue(b.type).length).toBeGreaterThan(10);
  });
});
