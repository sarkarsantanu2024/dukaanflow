/**
 * Item names said one after another, split into items on the phone. Free.
 *
 * WHY THIS EXISTS. Shopkeepers list items by name and nothing else: "চাল ডাল
 * চিনি তেল". The phone's own speech-to-text (free) hears that as one line, and
 * the AI that could split it costs money on every call. Most of what a shop
 * says is already on a list we hold — the shop's own items and the starter
 * list for its kind of shop — so this matches the words against those lists,
 * longest name first ("মসুর ডাল" before "ডাল"), and only what is NOT on any
 * list needs the AI. When no AI is available, or it fails, the unknown words
 * are still kept, as a name the owner can correct before saving.
 *
 * A price or pack size said after a name stays with that name: "চাল এক কেজি
 * ষাট টাকা ডাল" is two items, the first one priced.
 */

import { parseSpokenListing, suggestNames, UNIT_WORD, wordsToDigits } from './speech';

export type KnownName = { name: string; nameBn?: string; nameHi?: string };

export type SplitItem = {
  name: string;
  nameBn: string;
  nameHi: string;
  unit: string;
  pricePaise: number | null;
  /** On one of the lists. False means the AI (if any) should check it. */
  known: boolean;
};

/** Words that only join two items: "চাল আর ডাল", "rice and dal". */
const JOINERS = new Set([
  'and', 'aur', 'or', 'also', 'then', 'next', 'phir', 'ar', 'aar',
  'আর', 'এবং', 'ও', 'তারপর', 'পরের',
  'और', 'तथा', 'फिर', 'अगला',
]);

/** Words that belong to the item before them: price, pack size, "per". */
const ATTRIBUTE_WORDS = new Set([
  '₹', 'rs', 'rs.', 'rupee', 'rupees', 'rupaye', 'rupaiya', 'rupya', 'taka', 'tk',
  'টাকা', 'টাকার', 'रुपये', 'रुपए', 'रुपया', 'टाका',
  'per', 'each', 'prati', 'প্রতি', 'प्रति', 'price', 'dam', 'daam', 'দাম', 'दाम',
  'ka', 'ki', 'ke', 'का', 'की', 'के', 'করে', 'kore', 'hisab', 'হিসাবে', 'हिसाब',
]);

const MAX_NAME_WORDS = 4;

function clean(token: string): string {
  return token
    .toLowerCase()
    .replace(/\/-$/, '')
    .replace(/^[("'“”‘’]+|[)"'“”‘’,.!?;:]+$/g, '');
}

function isAttribute(token: string): boolean {
  if (!token) return false;
  if (/^\d+(?:\.\d+)?$/.test(token)) return true;
  // "200g", "1kg", "4pc"
  if (/^\d+(?:\.\d+)?[a-zঀ-৿ऀ-ॿ]+$/i.test(token)) return true;
  return UNIT_WORD.test(token) || ATTRIBUTE_WORDS.has(token);
}

type Entry = { name: string; nameBn: string; nameHi: string };

function buildIndex(known: KnownName[]): Map<string, Entry> {
  const index = new Map<string, Entry>();
  for (const item of known) {
    const entry = { name: item.name, nameBn: item.nameBn ?? '', nameHi: item.nameHi ?? '' };
    for (const form of [item.name, item.nameBn, item.nameHi]) {
      const key = (form ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
      // The shop's own items come first in `known`, so they win over the
      // starter list for a name both carry.
      if (key && !index.has(key)) index.set(key, entry);
    }
  }
  return index;
}

type Draft = { words: string[]; entry: Entry | null; known: boolean };

/** Splits what was said into items. `phrases` are the recogniser's sentences. */
export function splitSpokenItems(phrases: string[], known: KnownName[]): SplitItem[] {
  const index = buildIndex(known);
  const drafts: Draft[] = [];

  for (const phrase of phrases) {
    // A pause, a comma or a danda always ends an item.
    for (const segment of phrase.split(/[,،।॥;\n!?]+|\s\.\s|\.$/)) {
      const tokens = wordsToDigits(segment.trim())
        .split(/\s+/)
        .map(clean)
        .filter(Boolean);

      let current: Draft | null = null;
      let unknown: string[] = [];
      const close = () => {
        if (current) drafts.push(current);
        current = null;
      };
      const flushUnknown = () => {
        if (unknown.length) drafts.push({ words: unknown, entry: null, known: false });
        unknown = [];
      };

      for (let i = 0; i < tokens.length; ) {
        const token = tokens[i]!;
        if (JOINERS.has(token)) {
          close();
          flushUnknown();
          i += 1;
          continue;
        }

        // The longest run of words, from here, that is a name on a list.
        let match: { entry: Entry; length: number } | null = null;
        for (let length = Math.min(MAX_NAME_WORDS, tokens.length - i); length >= 1; length -= 1) {
          const entry = index.get(tokens.slice(i, i + length).join(' '));
          if (entry) {
            match = { entry, length };
            break;
          }
        }
        // Then the built-in vocabulary, for everyday words the lists only
        // carry inside longer names: "চাল", "ডাল", "তেল".
        if (!match && !isAttribute(token)) {
          // One word at a time: the vocabulary matches loosely, and given two
          // names together it would answer with one of them.
          const names = suggestNames(token);
          if (names) {
            const listed = index.get(names.en.toLowerCase());
            match = { entry: listed ?? { name: names.en, nameBn: names.bn, nameHi: names.hi }, length: 1 };
          }
        }

        if (match) {
          close();
          // Unknown words right before a known name usually describe it
          // ("basmati চাল"), but may be an item of their own; let the AI
          // decide where there is one, by marking the result unsure.
          current = {
            words: [...unknown, ...tokens.slice(i, i + match.length)],
            entry: unknown.length ? null : match.entry,
            known: unknown.length === 0,
          };
          unknown = [];
          i += match.length;
          continue;
        }

        if (isAttribute(token)) {
          if (unknown.length) {
            close();
            current = { words: unknown, entry: null, known: false };
            unknown = [];
          }
          (current as Draft | null)?.words.push(token);
          i += 1;
          continue;
        }

        // A word on no list.
        close();
        unknown.push(token);
        i += 1;
      }
      close();
      flushUnknown();
    }
  }

  const out: SplitItem[] = [];
  for (const draft of drafts) {
    const parsed = parseSpokenListing(draft.words.join(' '));
    if (!parsed) continue;
    const name = draft.entry ? draft.entry.name : parsed.name;
    if (!/[\p{L}]/u.test(name) || name.length < 2) continue;
    out.push({
      name,
      nameBn: draft.entry?.nameBn ?? '',
      nameHi: draft.entry?.nameHi ?? '',
      unit: parsed.unit,
      pricePaise: parsed.pricePaise,
      known: draft.known,
    });
  }
  return out.slice(0, 50);
}
