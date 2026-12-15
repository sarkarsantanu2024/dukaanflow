import { describe, expect, it } from 'vitest';
import { rasterCommands } from '@/lib/bt-printer';

/** An RGBA picture, white except for the pixels listed as black. */
function picture(width: number, height: number, black: [number, number][]) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y] of black) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return data;
}

describe('receipt printer bytes', () => {
  it('resets, sends the picture in bands, and feeds past the tear bar', () => {
    const parts = rasterCommands(picture(16, 70, [[0, 0], [9, 0], [15, 69]]), 16, 70);
    expect([...parts[0]]).toEqual([0x1b, 0x40]);
    expect(parts).toHaveLength(4); // reset, 64 rows, 6 rows, feed

    const first = parts[1];
    expect([...first.slice(0, 8)]).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 64, 0]);
    expect(first[8]).toBe(0x80); // x = 0
    expect(first[9]).toBe(0x40); // x = 9

    const second = parts[2];
    expect([...second.slice(0, 8)]).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 6, 0]);
    expect(second[8 + 5 * 2 + 1]).toBe(0x01); // x = 15, last row
    expect([...parts[3]]).toEqual([0x1b, 0x64, 0x04]);
  });
});
