import { describe, expect, it } from 'vitest';
import { splitSpokenItems } from '@/lib/spoken-names';
import { allStarterItems } from '@/lib/starter-catalogue';

const known = allStarterItems('OTHER').map((item) => ({ name: item.name, nameBn: item.nameBn, nameHi: item.nameHi }));

describe('splitSpokenItems', () => {
  it('splits names said in one breath, with no AI', () => {
    const items = splitSpokenItems(['চাল ডাল চিনি'], known);
    expect(items.length).toBe(3);
    expect(items.every((item) => item.known)).toBe(true);
    expect(items.every((item) => item.nameBn)).toBe(true);
  });

  it('keeps price and pack size with the name before them', () => {
    const items = splitSpokenItems(['চাল এক কেজি ষাট টাকা চিনি'], known);
    expect(items).toHaveLength(2);
    expect(items[0]!.unit).toBe('1 kg');
    expect(items[0]!.pricePaise).toBe(6000);
    expect(items[1]!.pricePaise).toBeNull();
  });

  it('keeps unknown words as a name, marked for checking', () => {
    const items = splitSpokenItems(['Burjer primer', 'চিনি'], known);
    expect(items).toHaveLength(2);
    expect(items[0]!.known).toBe(false);
    expect(items[0]!.name.toLowerCase()).toContain('primer');
    expect(items[1]!.known).toBe(true);
  });

  it('splits on "and" / "আর"', () => {
    const items = splitSpokenItems(['rice and sugar', 'চাল আর চিনি'], known);
    expect(items).toHaveLength(4);
  });
});
