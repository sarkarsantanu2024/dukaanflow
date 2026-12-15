import { describe, expect, it } from 'vitest';
import { localNamesDetailed } from '@/lib/transliterate';
import { translateNames } from '@/lib/translate-names';

describe('local names', () => {
  it('uses the ready-made list translation, in any case', () => {
    const names = localNamesDetailed('Chicken With Skin');
    expect(names).toEqual({ bn: 'চামড়া সহ মুরগি', hi: 'चमड़ी वाला चिकन', guessed: false });
  });

  it('finds a list item typed in Bengali and gives its Hindi', () => {
    expect(localNamesDetailed('চামড়া সহ মুরগি').hi).toBe('चमड़ी वाला चिकन');
  });

  it('marks a letter-by-letter spelling as a guess', () => {
    expect(localNamesDetailed('Veg Momo Steamed').guessed).toBe(true);
  });

  it('keeps the guess when no model is configured', async () => {
    const before = { a: process.env.ANTHROPIC_API_KEY, g: process.env.GEMINI_API_KEY };
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const map = await translateNames(['Chicken With Skin', 'Veg Momo Steamed']);
      expect(map.get('chicken with skin')?.bn).toBe('চামড়া সহ মুরগি');
      expect(map.get('veg momo steamed')?.bn).toBeTruthy();
    } finally {
      if (before.a !== undefined) process.env.ANTHROPIC_API_KEY = before.a;
      if (before.g !== undefined) process.env.GEMINI_API_KEY = before.g;
    }
  });
});
