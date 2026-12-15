'use client';

import { compareCategories } from '@/lib/category-order';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { toAsciiDigits } from '@/lib/digits';
import { Badge } from '@/components/ui/Badge';
import { CameraIcon, ChevronRightIcon, PlusIcon, TrashIcon, SearchIcon } from '@/components/ui/Icon';
import { SearchMic } from '@/components/voice/SearchMic';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, PriceRateField } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useConfirm } from '@/components/ui/useConfirm';
import { VoiceItemAdder } from './VoiceItemAdder';
import { SmartVoiceAdder, type SmartDraft } from './SmartVoiceAdder';
import { PhotoItemAdder, type Identified } from './PhotoItemAdder';
import {
  alreadyOwned,
  categoryForNames,
  duplicateNameIds,
  ownedNames,
  starterName,
  type StarterItem,
} from '@/lib/starter-catalogue';
import { formatPaise, paiseToInput, parsePaise } from '@/lib/money';
import { spokenSearchText, suggestNames, translateCategory, matchesSearch, rankBySearch } from '@/lib/speech';
import { localUnit, parseStockAmount, rateUnit, stockAmountLabel, unitsFor, UNIT_LIST_ID } from '@/lib/units';
import { Drawer } from '@/components/ui/Drawer';
import { FloatingTools } from './FloatingTools';
import { useSimpleMode } from '@/components/owner/SimpleMode';
import type { ShopType } from '@prisma/client';
import { ownerDict } from '@/lib/owner-i18n';
import type { Locale } from '@/lib/i18n';
import { handledExpiredSession } from '@/components/owner/sessionGuard';

export type AdminItem = {
  id: string;
  name: string;
  nameBn: string;
  nameHi: string;
  pricePaise: number;
  /** False while the price is still the placeholder nobody chose. */
  priced: boolean;
  unit: string;
  category: string;
  inStock: boolean;
  /**
   * How many are left, or null for "nobody is counting this one".
   *
   * Null is the normal state and stays right for everything sold loose off a
   * scale. See the note on `Item.stockQty` in the schema.
   */
  stockQty: number | null;
};

type NewItem = {
  name: string;
  nameBn: string;
  nameHi: string;
  price: string;
  unit: string;
  category: string;
  /**
   * How much is on the shelf, as typed — "12", "4.5 kg", "700 g" — or blank.
   *
   * A STRING, like `price`, because it is what is in the box rather than what
   * it means. It is read against the row's own pack size on save, and blank
   * stays blank: most of a kirana's list is never counted and an item that
   * arrives with a count of zero would list itself as sold out.
   */
  stock: string;
};

/**
 * The item's name in the reader's own language, falling back to the primary
 * name. The Super Admin console passes 'en' and so still reads in English.
 */
function displayName(item: AdminItem, locale: Locale): string {
  if (locale === 'bn') return item.nameBn || item.name;
  if (locale === 'hi') return item.nameHi || item.name;
  return item.name;
}

/**
 * The names *not* being shown as the heading, for the subtitle line. Kept as a
 * set so an item named the same in two languages is not listed twice, and so
 * the heading is never repeated underneath itself.
 */
function otherNames(item: AdminItem, locale: Locale): string[] {
  const shown = displayName(item, locale);
  return [...new Set([item.name, item.nameBn, item.nameHi])].filter(
    (name) => name && name !== shown,
  );
}

/**
 * The category an item belongs in, worked out rather than asked for.
 *
 * A shopkeeper knows they sell rice. Whether rice files under "Rice & Atta" or
 * "Staples" is a taxonomy question they never asked to be given, and a field
 * they leave blank — or fill with a different word every time — makes the
 * customer's category filter worse than having none at all. The shop-type
 * catalogue already answers it for the things a shop of this kind carries.
 *
 * The work itself is `categoryForNames` in `lib/starter-catalogue.ts`, which is
 * where the categories are defined and is therefore the only place that can be
 * kept honest about them. It used to be a four-line exact match on the English
 * name alone, and almost nothing a shopkeeper actually types survived it — see
 * the note over that function.
 */
function categoryFor(names: string[], catalogue: StarterItem[]): string {
  return categoryForNames(names, catalogue);
}

/**
 * The pack size a shop of this kind usually sells this item in.
 *
 * The catalogue has carried a unit for every one of its entries all along —
 * rice is priced per kg, maida per 500 g, eggs per piece — and the add sheet
 * was asking the owner to tell it what it already knew. A pack size is the one
 * box of the three whose question a first-time owner has not been asked before,
 * so answering it from the catalogue is the difference between forty decisions
 * and forty confirmations.
 *
 * DELIBERATELY AN EXACT MATCH, not the fuzzy one `categoryForNames` runs. A
 * wrong category is invisible and costs a mis-filed row; a wrong pack size is
 * arithmetic, and "500 g" guessed onto an item sold by the kilo misprices
 * every sale of it. Certain, or nothing.
 */
function catalogueUnit(names: string[], catalogue: StarterItem[]): string {
  const wanted = names.map((name) => name.trim().toLowerCase()).filter(Boolean);
  if (wanted.length === 0) return '';

  const forms = (entry: StarterItem) =>
    [entry.name, entry.nameBn, entry.nameHi].filter(Boolean).map((form) => form.trim().toLowerCase());

  const hit = catalogue.find((entry) => forms(entry).some((form) => wanted.includes(form)));
  if (hit) return hit.unit;

  // NO EXACT ENTRY, SO A WHOLE-WORD ONE. "Flour" translates to আটা, and the
  // catalogue lists গমের আটা at 1 kg: the owner saying the short name should
  // still get the pack size a kirana sells it in. Whole words only, and three
  // letters at least, so "tea" never matches "steam" and a one-letter word
  // matches nothing.
  const partial = catalogue.find((entry) =>
    forms(entry).some((form) => {
      const words = form.split(/\s+/);
      return wanted.some((name) => name.length >= 3 && words.includes(name));
    }),
  );
  return partial?.unit ?? '';
}

/**
 * A stock figure as the shopkeeper says it: "5.5 kg", "700 g", "12".
 *
 * `stockQty` is a multiple of the item's own unit, so the raw number is only
 * meaningful next to that unit — 0.5 against a "1 kg" row is half a kilo and
 * against a "500 g" row is 250 g. `amountLabel` already does that arithmetic
 * for every quantity in the product; weighed and poured goods get the words,
 * and counted goods keep the plain number, where "12 × 1 packet" needs no
 * translating.
 */
function stockLabel(unit: string, quantity: number): string {
  return stockAmountLabel(unit, quantity);
}

/**
 * The item's own unit, written faintly inside the stock box.
 *
 * "কত আছে" was three boxes along from the only thing that said what to measure
 * in, and empty it said nothing at all — so the owner either typed the unit out
 * for every item on the list or guessed whether a bare number meant kilos or
 * packets. The price box has answered exactly this question since it grew its
 * "/ kg"; this is the same answer in the same faded grey, one box over.
 *
 * SHOWN ONLY WHEN WHAT IS TYPED CARRIES NO UNIT OF ITS OWN. A bare number is
 * already in multiples of the pack — `parseStockAmount` reads it that way — so
 * "5" beside a faded "kg" is true as well as legible. The moment the owner
 * writes "700 g" themselves the hint would be arguing with them, so it goes;
 * and an item with no pack size gets the word for pieces, which is what a
 * bare number against it means.
 */
function stockUnitHint(unit: string, text: string, piece: string): string {
  const typed = toAsciiDigits(text).trim();
  if (typed && !/^\d+(?:\.\d+)?$/.test(typed)) return '';
  return rateUnit(unit) || piece;
}

const EMPTY_NEW_ITEM: NewItem = {
  name: '',
  nameBn: '',
  nameHi: '',
  price: '',
  unit: '',
  category: '',
  stock: '',
};

/**
 * HOW MANY THINGS AN OWNER LISTS AT ONE SITTING: MORE THAN ONE.
 *
 * The add sheet held a single set of three boxes, and the mic wrote into them.
 * So an owner who tapped the mic and said seven items in a row watched each one
 * overwrite the last, and saved the seventh — the other six were spoken, shown,
 * and thrown away. The only workaround was save, reopen, speak, save, six more
 * times, which is not what anybody does with a microphone.
 *
 * Three blank rows to start with, more on request, and one Save that writes all
 * of them. Three because it is enough to make the shape obvious — this is a list
 * you fill, not a form you submit — without making an owner adding one item
 * scroll past two empty ones to reach the button.
 */
const BLANK_ROWS = 3;

function blankRows(count: number = BLANK_ROWS): NewItem[] {
  return Array.from({ length: count }, () => ({ ...EMPTY_NEW_ITEM }));
}

/** A row nobody has touched — neither typed into nor dictated into. */
function isBlankRow(row: NewItem): boolean {
  return !row.name.trim() && !row.price.trim() && !row.unit.trim() && !row.stock.trim();
}

/** The spelling two rows are compared on. Case and stray spaces are not a product. */
function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function unitKey(unit: string): string {
  return unit.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * TWO ROWS FOR ONE SHELF.
 *
 * The add sheet let an owner build "Sugar / 48", "Sugar / 500" and "Sugar / 500"
 * one under the other and press Save, and what came back was a single item at
 * whichever price happened to go last — because the server's key is
 * (shop, name, unit) and upserts, so rows two and three overwrote row one in
 * silence. The owner was shown three rows, told "3 ✓", and got one item at a
 * price they had already corrected away from. Every repeat of a name while
 * dictating produced it: say "চিনি", think better of the price, say "চিনি"
 * again, and the sheet grew instead of changing.
 *
 * So rows are compared here, the same way the server compares them, BEFORE
 * anything is sent.
 *
 * A blank unit matches any unit, which is the server's rule and not a shortcut:
 * an empty pack-size box is the absence of a pack size, not a second one, and a
 * save without a unit lands on the row that already carries the name. Two real
 * and different pack sizes — Dal 500 g beside Dal 1 kg — are a kirana doing its
 * job and are left alone.
 */
function sameShelf(a: NewItem, b: NewItem): boolean {
  if (!a.name.trim() || nameKey(a.name) !== nameKey(b.name)) return false;
  const unitA = unitKey(a.unit);
  const unitB = unitKey(b.unit);
  return !unitA || !unitB || unitA === unitB;
}

/**
 * The API's field names, mapped onto this form's.
 *
 * THIS IS WHY A REJECTED SAVE SAID NOTHING. The route answers 422 with
 * `{ errors: { pricePaise: 'Price must be at least 50 paise' } }`, the form
 * renders `errors.price`, and the two never met — so a zero, a negative or a
 * mistyped price produced a dead button and no explanation at all. The generic
 * toast ("please check the highlighted fields") made it worse by promising a
 * highlight that was not there.
 */
const FIELD_FOR: Record<string, string> = { pricePaise: 'price', stockQty: 'stock' };

/**
 * The server's reasons are English ("Price must be at least 50 paise"), and the
 * owner reads Bengali or Hindi. Where the field is known, the owner is told in
 * their own language; `words` is left out on the console, which stays English.
 */
function formErrors(
  errors: Record<string, string> | undefined,
  words?: Record<string, string>,
): Record<string, string> {
  const mapped: Record<string, string> = {};
  for (const [field, message] of Object.entries(errors ?? {})) {
    const box = FIELD_FOR[field] ?? field;
    mapped[box] = words?.[box] ?? message;
  }
  return mapped;
}

export function ItemsManager({
  slug,
  items,
  locale = 'en',
  wide = false,
  shopType = 'OTHER',
  catalogue = [],
  suggestions = true,
  tools,
  catalogueEntry,
  startAdding = false,
}: {
  slug: string;
  items: AdminItem[];
  /** The owner's language. The Super Admin console stays English. */
  locale?: Locale;
  /**
   * The console has a desk's worth of width; the owner has a phone. Wide mode
   * moves the adding tools into a column beside the list instead of stacking
   * them on top of it, so the list starts at the top of the screen.
   */
  wide?: boolean;
  /** Drives which units this shop is offered. A tea stall is not weighed in kg. */
  shopType?: ShopType;
  /** The shop-type catalogue, matched against when reading a photographed packet. */
  catalogue?: StarterItem[];
  /**
   * Heavy tools for the wide column — the common-items list, the bulk editor.
   * Each opens in a drawer rather than sitting in the column: stacked, they ran
   * to thousands of pixels and scrolled the whole page to show them, which
   * stranded the item list at the top beside an empty gutter.
   */
  tools?: { id: string; label: string; hint?: string; content: React.ReactNode }[];
  /**
   * The common-items catalogue, offered as one row inside the add sheet. It
   * used to be a card of its own under the item list; adding from the
   * catalogue is a way of adding, so it lives with the other ways.
   */
  catalogueEntry?: { label: string; count: number; open: () => void };
  /**
   * Open the add sheet straight away. The Sell screen's "Add item" button
   * lands here with `?add=1`, so the owner arrives at the form, not at a list
   * they have to find the + on.
   */
  startAdding?: boolean;
  /**
   * Offer the ready-made items a shelf is missing ("also sold")? Off in the
   * owner's app: the ready-made list is the super admin's setup tool (see the
   * starter route). The catalogue still fills units and categories as typed.
   */
  suggestions?: boolean;
}) {
  const router = useRouter();
  const { push } = useToast();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const t = ownerDict(locale);
  // The typed form is secondary to the mic on a phone, so it starts folded
  // away and opens on request.
  const [typing, setTyping] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  /** The add sheet's rows. One item each; the mic writes into them too. */
  const [rows, setRows] = useState<NewItem[]>(() => blankRows());
  /** Field errors from the last save, by row index. */
  const [rowErrors, setRowErrors] = useState<Record<number, Record<string, string>>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** Which drawer is open, by tool id. `form` is this component's own. */
  const [drawer, setDrawer] = useState<string | null>(startAdding ? 'add' : null);
  // Take `?add=1` off the address once it has done its job, so a reload or
  // the back button does not open the sheet a second time.
  useEffect(() => {
    if (!startAdding) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('add');
    window.history.replaceState(window.history.state, '', url);
  }, [startAdding]);
  const [scanning, setScanning] = useState(false);
  /** Filled by the hidden file input, called by the floating camera button. */
  const openPhoto = useRef<(() => void) | null>(null);
  // Price edits are local until blur/Enter, so typing "6" of "68" doesn't save.
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [unitDrafts, setUnitDrafts] = useState<Record<string, string>>({});
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  /** Same as the others: a stock edit saves on blur, not on every keystroke. */
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  /** Rows ticked for deleting together. Empty is the normal state. */
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  /**
   * Which category sections are open, or null for "nobody has touched these".
   *
   * Null rather than a pre-filled set, because the answer to "which is open by
   * default" is *the first one*, and which section is first depends on the
   * items — a set built at mount would be wrong the moment a category empties.
   */
  const [openCategories, setOpenCategories] = useState<Set<string> | null>(null);
  /** The suggestion chip currently being added, keyed name|unit. */
  const [addingSuggestion, setAddingSuggestion] = useState<string | null>(null);
  const units = unitsFor(shopType);

  /**
   * THE PARED-BACK LIST.
   *
   * `wide` is the Super Admin console, and the console is never leaned out: an
   * operator at a desk setting up somebody else's shop by telephone wants every
   * control on the screen at once, and they are not the person who found this
   * screen bewildering. Gating on it also means the console keeps working
   * correctly outside the owner app's provider, where `useSimpleMode` answers
   * with its default rather than with a real preference.
   *
   * What `lean` puts away is listed at each site below. The rule in every case
   * is the same one: it goes only if it is something an owner does rarely,
   * cannot undo a mistake in, or would not miss on the morning they list their
   * first item. A price, a name, the mic and the in/out switch are none of
   * those and never move.
   */
  const { simple } = useSimpleMode();
  const lean = !wide && simple;

  /**
   * A dead owner session sends the owner to the PIN screen with a sentence in
   * their language, the same as every other owner screen. Items used to show
   * the middleware's raw "Not authenticated" and stay put. The console has its
   * own login, so it is left alone.
   */
  const expired = (response: Response) => !wide && handledExpiredSession({ response, slug, t, push });
  const fieldWords = wide
    ? undefined
    : { price: t.itemErrPrice, name: t.itemErrName, unit: t.itemErrUnit, stock: t.itemErrStock };
  /** The item whose name edit Escape just abandoned. See `commitName`. */
  const cancelledName = useRef<string | null>(null);

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /**
   * Items a customer cannot tell apart.
   *
   * Two pack sizes of one product is normal for a kirana — Dal 500 g beside Dal
   * 1 kg is a shop doing its job, and merging them would destroy a real price.
   * What is not normal is the same name where at least one row has no pack
   * size, because then the menu simply lists the word twice and a customer
   * picking either has no idea which they are getting.
   *
   * So this flags only the ambiguous case, and the fix is the unit box already
   * sitting on the row.
   */
  const clashes = useMemo(() => {
    const byName = new Map<string, AdminItem[]>();
    for (const item of items) {
      const key = item.name.trim().toLowerCase();
      const group = byName.get(key);
      if (group) group.push(item);
      else byName.set(key, [item]);
    }

    return [...byName.values()].filter(
      (group) => group.length > 1 && group.some((item) => !item.unit.trim()),
    );
  }, [items]);

  /** Rows a customer cannot see, because nobody has priced them yet. */
  const unpricedCount = useMemo(() => items.filter((item) => !item.priced).length, [items]);

  const categories = useMemo(
    () => Array.from(new Set(items.map((item) => item.category).filter(Boolean))).sort(compareCategories),
    [items],
  );

  // The same spelling-tolerant match and best-first order as the shop page
  // and the till — see `matchesSearch` and `rankBySearch`.
  const visible = useMemo(() => {
    const shown = items.filter((item) => {
      if (category && item.category !== category) return false;
      return matchesSearch([item.name, item.nameBn, item.nameHi, item.unit, item.category], query);
    });
    return rankBySearch(shown, query, (item) => [item.name, item.nameBn, item.nameHi]);
  }, [items, query, category]);

  /**
   * The list cut into its categories, each with what this kind of shop
   * usually carries and this one has not listed.
   *
   * Sixty cards in one column is a scroll nobody finishes: an owner looking for
   * their spices went past their dals, their oils and their vegetables to reach
   * them, every time. Categories are already on every item and already
   * translated, so the sections cost nothing to derive.
   *
   * Only categories the shop already has something in get a section. The whole
   * catalogue belongs behind "Add common items"; here it is trimmed to the
   * gaps in shelves the owner has actually started, which is a list they can
   * read rather than a hundred and thirty checkboxes.
   */
  /**
   * Rows that name the same thing as another row. Computed over the WHOLE list,
   * not the filtered view: a duplicate hidden behind a search is still a
   * duplicate, and flagging only one half of a pair says nothing useful.
   */
  const duplicates = useMemo(() => duplicateNameIds(items), [items]);

  const groups = useMemo(() => {
    const byCategory = new Map<string, AdminItem[]>();
    for (const item of visible) {
      const key = item.category || '';
      const bucket = byCategory.get(key);
      if (bucket) bucket.push(item);
      else byCategory.set(key, [item]);
    }

    // Matched on the whole list, not the filtered view: an item hidden by a
    // search is still listed, and offering to add it again would create a twin.
    //
    // By NAME, in any language, and regardless of pack size — see `ownedNames`.
    // Keying on name+unit meant a shop selling "Rice — 5 kg" was offered
    // "Rice — 1 kg" as a gap, and keying on English alone meant a shop that had
    // typed "মুড়ি" was offered "Muri".
    const owned = ownedNames(items);

    return [...byCategory.entries()]
      .sort(([a], [b]) => compareCategories(a, b))
      .map(([key, groupItems]) => ({
        key,
        label: key ? translateCategory(key, locale) : t.categoryNone,
        items: groupItems,
        missing: suggestions
          ? catalogue.filter((entry) => entry.category === key && !alreadyOwned(entry, owned))
          : [],
      }));
  }, [visible, items, catalogue, suggestions, locale, t.categoryNone]);

  /**
   * Add-sheet rows that name a shelf an EARLIER row already named.
   *
   * Only the later one is flagged. The first row is the one the owner filled
   * first and the one they are being sent back to; painting both red asks them
   * which of two identical complaints to fix.
   *
   * The mic can no longer produce these — it merges onto the matching row (see
   * `applySpokenDraft`) — so what is left is a name typed twice, and there the
   * two prices are both deliberate and only the owner knows which they meant.
   * Guessing would throw away a price they typed on purpose.
   */
  const duplicateRows = useMemo(() => {
    const flagged = new Set<number>();
    rows.forEach((row, index) => {
      if (!row.name.trim()) return;
      if (rows.slice(0, index).some((earlier) => sameShelf(earlier, row))) flagged.add(index);
    });
    return flagged;
  }, [rows]);

  /** A search or a category filter is a request to see matches, not headings. */
  const filtering = query.trim() !== '' || category !== '';

  function isOpen(key: string, index: number): boolean {
    if (filtering) return true;
    if (openCategories === null) return index === 0;
    return openCategories.has(key);
  }

  function toggleCategory(key: string) {
    setOpenCategories((current) => {
      // The untouched state is "the first one is open", so the first tap has to
      // start from that rather than from an empty set — otherwise opening a
      // second section silently closes the first.
      const base = current ?? new Set(groups.length > 0 ? [groups[0]!.key] : []);
      const next = new Set(base);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  /**
   * Lists one suggested item, at the catalogue's price and on sale.
   *
   * The same thing the common-items picker does, one at a time and in place —
   * so an owner who notices they never listed jeera taps it while looking at
   * their spices instead of opening a hundred-and-thirty-row sheet.
   */
  async function addSuggested(suggestion: StarterItem) {
    const key = `${suggestion.name}|${suggestion.unit}`;
    setAddingSuggestion(key);
    try {
      const response = await fetch(`/api/admin/shop/${slug}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: suggestion.name,
          nameBn: suggestion.nameBn,
          nameHi: suggestion.nameHi,
          pricePaise: suggestion.pricePaise,
          priced: true,
          unit: suggestion.unit,
          category: suggestion.category,
          inStock: true,
        }),
      });
      if (expired(response)) return;
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        push(payload.error ?? t.networkError, 'error');
        return;
      }
      push(`${starterName(suggestion, locale)} ✓`, 'success');
      router.refresh();
    } catch {
      push(t.networkError, 'error');
    } finally {
      setAddingSuggestion(null);
    }
  }

  /**
   * Fills the add form from one spoken sentence.
   *
   * The mic hands over everything it heard, and anything it did not hear is
   * taken from the catalogue rather than left blank: an owner who says only
   * "চাল" gets rice, at the pack size and price this kind of shop usually sells
   * it at, and reads all three before saving. What they said always wins over
   * what the catalogue guesses — the whole point of saying it was to say it.
   */
  function applySpokenDraft(spoken: {
    name: string;
    unit: string;
    pricePaise: number | null;
    /** The AI mic gives real translations; the older mic leaves these out. */
    nameBn?: string;
    nameHi?: string;
  }) {
    const known = suggestNames(spoken.name);
    const suggestion = catalogue.find(
      (entry) =>
        entry.name.toLowerCase() === spoken.name.toLowerCase() ||
        entry.nameBn === spoken.name ||
        entry.nameHi === spoken.name ||
        (known && entry.name.toLowerCase() === known.en.toLowerCase()),
    );

    const pricePaise = spoken.pricePaise ?? suggestion?.pricePaise ?? null;

    const spokenRow: NewItem = {
      name: spoken.name,
      nameBn: spoken.nameBn || known?.bn || '',
      nameHi: spoken.nameHi || known?.hi || '',
      price: pricePaise === null ? '' : paiseToInput(pricePaise),
      unit: spoken.unit || suggestion?.unit || '',
      // All three names, not just what was said. The Bengali and Hindi forms
      // the vocabulary just filled in are often the ones the catalogue knows —
      // an owner who says "puffed rice" has also, by this line, been given
      // "মুড়ি", which is the spelling that matches.
      category:
        suggestion?.category ??
        categoryFor([spoken.name, known?.bn ?? '', known?.hi ?? ''], catalogue),
      // Never guessed from a sentence. The mic hears a name, a pack size and a
      // price; a count is a statement about a shelf that nobody said out loud,
      // and inventing one would put a number on the shop that no shopkeeper
      // typed. The owner fills it in if they want it.
      stock: '',
    };

    /**
     * Into the first untouched row, never over one the owner has already
     * spoken or typed into. This is the whole of the "I said seven items and
     * six vanished" bug: with one set of boxes there was nowhere else for the
     * second sentence to go.
     *
     * And a blank row is always left waiting underneath, so the owner never has
     * to stop dictating to press "one more row".
     *
     * SAYING A NAME TWICE CORRECTS THE ROW; IT DOES NOT ADD A SECOND ONE.
     * A shopkeeper who says "চিনি ৪৮" and then "চিনি ৫০০" has changed their
     * mind about the price, and nothing else could sensibly be meant by it —
     * one shelf cannot hold two prices, and the server would have merged them
     * anyway, silently and in whatever order the requests finished. Merging
     * here instead means the owner watches it happen in the box, with the
     * number they actually said in it, before anything is saved. See
     * `sameShelf`.
     */
    setRows((current) => {
      const next = [...current];

      const existing = next.findIndex((row) => sameShelf(row, spokenRow));
      if (existing >= 0) {
        const was = next[existing]!;
        // Only what was heard this time wins. A sentence with no price in it
        // ("চিনি শেষ হয়ে গেছে, চিনি") must not blank a price the owner gave a
        // moment ago, and a name said without its pack size keeps the one
        // already on the row.
        next[existing] = {
          ...was,
          name: spokenRow.name,
          nameBn: spokenRow.nameBn || was.nameBn,
          nameHi: spokenRow.nameHi || was.nameHi,
          price: spokenRow.price || was.price,
          unit: spokenRow.unit || was.unit,
          category: spokenRow.category || was.category,
        };
        if (!next.some(isBlankRow)) next.push({ ...EMPTY_NEW_ITEM });
        return next;
      }

      const slot = next.findIndex(isBlankRow);
      if (slot >= 0) next[slot] = spokenRow;
      else next.push(spokenRow);
      if (!next.some(isBlankRow)) next.push({ ...EMPTY_NEW_ITEM });
      return next;
    });
  }

  function updateRow(index: number, changes: Partial<NewItem>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...changes } : row)));
  }

  /**
   * Fills the two translations when the typed name is one we know, without
   * ever overwriting something the shopkeeper entered by hand.
   */
  function nameChanged(index: number, name: string) {
    const known = suggestNames(name);
    // Category is derived, never asked for. A shopkeeper knows they sell rice;
    // whether rice belongs under "Rice & Atta" or "Staples" is a taxonomy
    // question they did not ask to be given, and a field they leave blank -- or
    // fill with something new every time -- is worse than one that fills itself
    // from the catalogue this shop type already has.
    const bn = known?.bn ?? '';
    const hi = known?.hi ?? '';

    // The pack size, filled in from the catalogue ONLY while the box is still
    // empty. An owner who has typed their own — because they sell rice in 5 kg
    // sacks, whatever the catalogue thinks — must never watch it be corrected
    // back under them on the next keystroke of the name.
    const suggested = catalogueUnit([name, bn, hi], catalogue);
    const untouched = !(rows[index]?.unit ?? '').trim();

    updateRow(index, {
      name,
      nameBn: bn,
      nameHi: hi,
      category: categoryFor([name, bn, hi], catalogue),
      ...(suggested && untouched ? { unit: suggested } : {}),
    });
  }

  /**
   * ONE SAVE, EVERY ROW.
   *
   * Rows are written one at a time rather than in parallel, for the same reason
   * bulk delete is: a phone on a village connection holding twenty simultaneous
   * requests starts dropping them, and a half-written list with no report of
   * which half is worse than a slow one.
   *
   * Rows that saved are cleared away and rows that failed stay exactly where
   * they are, with the server's own reason against the field that caused it —
   * so a mistyped price on the fourth row costs the owner that row and not the
   * other six. The sheet closes only when everything went in; there is nothing
   * to look at then, and leaving it open over a list the owner cannot see is
   * how a save comes to look like it did nothing.
   */
  async function addItem(event: React.FormEvent) {
    event.preventDefault();

    const pending = rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => row.name.trim() !== '');

    if (pending.length === 0) {
      push(t.nothingToSave, 'error');
      return;
    }

    /**
     * A SHEET WITH ONE ITEM ON TWO ROWS DOES NOT GO.
     *
     * Refused rather than merged, and refused before a single request leaves
     * the phone. The server upserts on (shop, name, unit), so sending both rows
     * would write one item at whichever price finished last and then report
     * "2 ✓" — an owner told their correction saved when what saved was the
     * thing they were correcting. Two prices typed by hand are two deliberate
     * acts; which one survives is the owner's call and nobody else's.
     */
    if (duplicateRows.size > 0) {
      setRowErrors(
        Object.fromEntries([...duplicateRows].map((index) => [index, { name: t.duplicateRow }])),
      );
      push(t.duplicateRowsHint, 'error');
      return;
    }

    setAdding(true);
    setRowErrors({});

    const kept: NewItem[] = [];
    const failures: Record<number, Record<string, string>> = {};
    let saved = 0;
    let firstProblem = '';

    for (const { row } of pending) {
      /**
       * The count, read against this row's own pack size — "700 g" on a "1 kg"
       * row is 0.7. Blank stays null: nobody is counting, which is the honest
       * answer for most of a kirana's list and is NOT the same as zero, which
       * would list the item as sold out the moment it was created.
       *
       * An unreadable count is refused here rather than sent, because the
       * server would only see a number and could not tell the owner which of
       * their forty rows the bad one was.
       */
      const stock = parseStockAmount(row.stock, row.unit);
      // The server refuses more than a million; say so on the row, in the
      // owner's language, rather than after a round trip.
      if (typeof stock === 'number' && stock > 1_000_000) {
        const why = fieldWords?.stock ?? t.stockBadNumber;
        failures[kept.length] = { stock: why };
        firstProblem ||= `${row.name || ''} — ${why}`.trim();
        kept.push(row);
        continue;
      }
      if (stock === 'bad') {
        // Which refusal depends on whether there is a pack size to measure
        // against at all. Sending a simple-mode owner to a box that screen
        // never shows them is how "1kg" became an error they could not clear.
        const why = row.unit.trim() ? t.stockBadNumber : t.stockNoPack;
        failures[kept.length] = { stock: why };
        firstProblem ||= `${row.name || ''} — ${why}`.trim();
        kept.push(row);
        continue;
      }

      try {
        const response = await fetch(`/api/admin/shop/${slug}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: row.name,
            nameBn: row.nameBn,
            nameHi: row.nameHi,
            pricePaise: parsePaise(row.price) ?? 0,
            unit: row.unit,
            category: row.category,
            stockQty: stock,
            // A count of zero is the shop saying the shelf is empty, and the
            // items route turns `inStock` off for it on its own. Anything else
            // arrives on sale.
            inStock: stock === null || stock > 0,
          }),
        });
        if (expired(response)) {
          setAdding(false);
          return;
        }
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
          errors?: Record<string, string>;
        };

        if (!response.ok) {
          // The specific reason, not "check the highlighted fields". The server
          // knows exactly what was wrong with the price; saying so is the whole
          // difference between a form a shopkeeper can fix and one that ignores
          // them.
          const fields = formErrors(payload.errors, fieldWords);
          const message = Object.values(fields)[0] ?? payload.error ?? t.networkError;
          failures[kept.length] = Object.keys(fields).length > 0 ? fields : { name: message };
          firstProblem ||= message;
          kept.push(row);
          continue;
        }

        saved += 1;
      } catch {
        failures[kept.length] = { name: t.networkError };
        firstProblem ||= t.networkError;
        kept.push(row);
      }
    }

    setAdding(false);
    setRowErrors(failures);

    if (kept.length > 0) {
      // The failures, still editable, plus one blank row to carry on into.
      setRows([...kept, { ...EMPTY_NEW_ITEM }]);
      push(firstProblem || t.networkError, 'error');
      if (saved > 0) router.refresh();
      return;
    }

    push(`${saved} ✓`, 'success');
    setRows(blankRows());
    setDrawer(null);
    router.refresh();
  }

  async function patchItem(id: string, changes: Record<string, unknown>) {
    setBusyId(id);
    try {
      const response = await fetch(`/api/admin/shop/${slug}/items`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...changes }),
      });
      if (expired(response)) return false;
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        push(payload.error ?? t.networkError, 'error');
        return false;
      }
      router.refresh();
      return true;
    } catch {
      push(t.networkError, 'error');
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function deleteItem(item: AdminItem) {
    if (
      !(await confirm({
        title: item.name,
        message: t.deleteConfirm,
        confirmLabel: t.delete,
        cancelLabel: t.no,
        danger: true,
      }))
    ) {
      return;
    }
    setBusyId(item.id);
    try {
      const response = await fetch(`/api/admin/shop/${slug}/items`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      });
      if (expired(response)) return;
      if (!response.ok) {
        push(t.networkError, 'error');
        return;
      }
      push(`${item.name} ✓`, 'success');
      router.refresh();
    } catch {
      push(t.networkError, 'error');
    } finally {
      setBusyId(null);
    }
  }

  /**
   * Removes every ticked row, behind one confirmation instead of sixty.
   *
   * The thing that makes this necessary is the starter list: an owner ticks
   * "add the usual items", gets sixty rows, and finds a dozen they do not
   * actually sell. One at a time, with a dialog each, that is a job people
   * abandon halfway — which leaves the shop page listing things the shop has
   * never stocked.
   *
   * Sequential rather than parallel. Sixty simultaneous requests from a phone
   * on a village connection is how a browser starts dropping them, and a
   * half-deleted list with no report of which half is worse than a slow one.
   * Failures are counted and said out loud rather than swallowed.
   */
  async function deleteSelected() {
    const doomed = items.filter((item) => selected.has(item.id));
    if (doomed.length === 0) return;

    if (
      !(await confirm({
        title: `${doomed.length} ${doomed.length === 1 ? t.itemOne : t.itemMany}`,
        message: t.deleteConfirm,
        confirmLabel: t.delete,
        cancelLabel: t.no,
        danger: true,
      }))
    ) {
      return;
    }

    // One request, not sixty. The server takes the whole list and deletes it in
    // a single statement, so a phone on a village connection makes one round
    // trip instead of holding sixty open and dropping some of them.
    await removeMany({ ids: doomed.map((item) => item.id) }, doomed.length);
  }

  /**
   * Empties the shop.
   *
   * Deliberately separate from the ticked-rows path and deliberately noisier:
   * this is the one button here that can undo an evening of dictation, and it
   * is reached without ticking anything, so the confirmation has to carry the
   * number. "Delete 66 items?" is a question an owner can answer; "Are you
   * sure?" is one they click through.
   */
  async function deleteEverything() {
    if (items.length === 0) return;

    if (
      !(await confirm({
        title: `${items.length} ${items.length === 1 ? t.itemOne : t.itemMany}`,
        message: t.deleteAllConfirm,
        confirmLabel: t.deleteAll,
        cancelLabel: t.no,
        danger: true,
      }))
    ) {
      return;
    }

    await removeMany({ all: true }, items.length);
  }

  /** The single request both paths make, and the one report they both give. */
  async function removeMany(body: { ids: string[] } | { all: true }, expected: number) {
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/shop/${slug}/items`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (expired(response)) return;
      const payload = (await response.json().catch(() => ({}))) as {
        deleted?: number;
        error?: string;
      };

      if (!response.ok) {
        push(payload.error ?? t.networkError, 'error');
        return;
      }

      const removed = payload.deleted ?? expected;
      // Said as a fraction when the two disagree — a row deleted from another
      // tab in the meantime is not a failure, but the owner should still see
      // that the number they were shown is not the number that went.
      push(removed === expected ? `${removed} ✓` : `${removed} / ${expected} ✓`, 'success');
      setSelected(new Set());
      router.refresh();
    } catch {
      push(t.networkError, 'error');
    } finally {
      setDeleting(false);
    }
  }

  /**
   * Pack size is the shop's own decision — a starter item arrives at "1 kg"
   * and the shop selling rice by the 5 kg bag has to be able to say so. Until
   * this existed the only way to change a unit was to delete the item.
   */
  async function commitUnit(item: AdminItem) {
    const next = unitDrafts[item.id];
    if (next === undefined) return;

    setUnitDrafts((current) => {
      const copy = { ...current };
      delete copy[item.id];
      return copy;
    });

    const unit = next.trim();
    if (unit === item.unit) return;
    if (await patchItem(item.id, { unit })) push(`${displayName(item, locale)} · ${unit || '—'}`, 'success');
  }

  /**
   * How much is on the shelf, typed straight into the row.
   *
   * THIS REPLACED THREE CONTROLS, and the point of it is that it is one. There
   * used to be a "say it is finished" button, a "start counting this" link, a
   * −/+ counter and a "stop counting" link, spread over two lines of every row.
   * Four ways to say something about stock, none of which was simply writing
   * down how much there is — which is the only one a shopkeeper asked for.
   *
   * MEASURED IN THE ITEM'S OWN UNIT, exactly as an order quantity is. 2.5 on a
   * "1 kg" row is two and a half kilos; 12 on a "1 packet" row is twelve
   * packets. That is how the number can mean kg, gram, litre, packet, plate or
   * piece without the shop ever choosing a second unit for it.
   *
   * Blank clears the count back to null, which is not the same as zero: "I am
   * not counting this" leaves the item on sale, and "there are none" takes it
   * off. Most of a kirana's list is the first of those and always will be —
   * rice comes out of a sack and nobody weighs the sack each morning.
   */
  async function commitStock(item: AdminItem) {
    const next = stockDrafts[item.id];
    if (next === undefined) return;

    setStockDrafts((current) => {
      const copy = { ...current };
      delete copy[item.id];
      return copy;
    });

    // Reads "12", "4.5 kg" and "700 g" alike, against this row's own pack size
    // — see `parseStockAmount`. An owner with 700 g of posto left should be
    // able to write that, not work out that it is 0.7 of a kilo.
    const parsed = parseStockAmount(next, item.unit);

    if (parsed === null) {
      if (item.stockQty === null) return;
      // Back to uncounted, and back on sale — clearing a count is not the same
      // as saying the shelf is empty.
      if (await patchItem(item.id, { stockQty: null, inStock: true })) {
        push(`${displayName(item, locale)} · ${t.stockStop}`, 'success');
      }
      return;
    }

    if (parsed === 'bad') {
      const why = item.unit.trim() ? t.stockBadNumber : t.stockNoPack;
      push(`${displayName(item, locale)} — ${why}`, 'error');
      return;
    }

    const stockQty = parsed;
    if (stockQty === item.stockQty) return;

    // `inStock` follows the count on the server (see the items route), so it is
    // not sent here — one place decides it, and this row cannot disagree.
    if (await patchItem(item.id, { stockQty })) {
      push(`${displayName(item, locale)} · ${stockLabel(item.unit, stockQty)}`, 'success');
    }
  }

  /**
   * Corrects a name in place.
   *
   * Names arrive from three places that can each be slightly wrong — the mic
   * hears "Chini" as "Cheeni", a photographed packet reads the brand instead of
   * the product, the starter list spells it the way the catalogue does and not
   * the way the shop says it. Before this the only cure was deleting the item,
   * which threw away its price, its stock count and its history along with the
   * typo.
   *
   * The edit lands on whichever field is being read: an owner working in
   * Bengali is looking at `nameBn`, so that is the one their correction fixes.
   * The English name stays as the fallback every other reader sees.
   */
  async function commitName(item: AdminItem) {
    // Escape blurs the box to leave it, and blurring commits, so without this
    // the edit being abandoned was saved. The draft in state is still the old
    // one at that moment; the ref says it was cancelled.
    if (cancelledName.current === item.id) {
      cancelledName.current = null;
      return;
    }
    const next = nameDrafts[item.id];
    if (next === undefined) return;

    setNameDrafts((current) => {
      const copy = { ...current };
      delete copy[item.id];
      return copy;
    });

    const name = next.trim();
    if (name === displayName(item, locale)) return;
    // Emptying the box is not a rename, and an item with no name at all is one
    // no customer can order. Put the old one back.
    if (name.length < 2) {
      push(`${t.name} — ${t.nameTooShort}`, 'error');
      return;
    }

    // Which column the shown name came from. Falling back to `name` matters:
    // an owner reading in Bengali who sees the English name (because `nameBn`
    // is blank) is correcting the English one, not filling in a translation.
    const field =
      locale === 'bn' && item.nameBn ? 'nameBn' : locale === 'hi' && item.nameHi ? 'nameHi' : 'name';

    /**
     * A corrected name is a second chance at the other two languages.
     *
     * Names typed in roman — "Basmoti", "Musurir Dal" — reach the vocabulary
     * now that it matches on spelling rather than on the exact string, so a
     * name that was unknown when the item was created is often known once it
     * has been fixed. Only blanks are filled: a translation somebody typed by
     * hand is theirs, and this must never overwrite it.
     */
    const known = suggestNames(name);
    const translations = known
      ? {
          ...(!item.nameBn && known.bn !== name ? { nameBn: known.bn } : {}),
          ...(!item.nameHi && known.hi !== name ? { nameHi: known.hi } : {}),
        }
      : {};

    if (await patchItem(item.id, { [field]: name, ...translations })) push(`${name} ✓`, 'success');
  }

  async function commitPrice(item: AdminItem) {
    const raw = priceDrafts[item.id];
    if (raw === undefined) return;

    const pricePaise = parsePaise(raw);
    setPriceDrafts((current) => {
      const next = { ...current };
      delete next[item.id];
      return next;
    });

    // 50 paise is the floor, so a toffee is listable — see priceSchema.
    if (pricePaise === null || pricePaise < 50) {
      push(`${t.price} — 10, 12.50, 68…`, 'error');
      return;
    }
    // Typing the same number back is still an act of pricing: it is how an
    // owner confirms that a placeholder Re 1 really is one rupee.
    if (pricePaise === item.pricePaise && item.priced) return;

    // New rows arrive in stock now, so pricing one no longer has to switch it
    // on — but a row the owner had marked out *while* unpriced still should,
    // since the missing price was the only reason it was hidden.
    const changes = {
      pricePaise,
      priced: true,
      ...(!item.priced && !item.inStock ? { inStock: true } : {}),
    };

    if (await patchItem(item.id, changes)) {
      push(`${displayName(item, locale)} → ${formatPaise(pricePaise)}`, 'success');
    }
  }

  /**
   * The add sheet: a short list of rows, three boxes each, and one Save.
   *
   * Deliberately the same on the owner's phone and in the Super Admin console.
   * They were two different sheets — the console had the mic in a side column
   * and the boxes behind a separate "type instead" drawer, the phone had both
   * on one sheet — which meant two layouts to learn, two places for a bug to
   * live, and an operator on the phone to a shopkeeper working differently from
   * the shopkeeper. One panel, one shape, both screens.
   */
  /**
   * The grey example in the empty boxes, from this shop's own list: "Chicken
   * with Skin · 180 / kg" at a meat shop, not "Rice · 68" everywhere. A shop
   * with no list of its own (Other) keeps the old example.
   */
  const example = catalogue[0];
  const exampleName = example ? starterName(example, locale) : 'Rice';
  const examplePrice = example ? paiseToInput(example.pricePaise) : '68';
  const exampleUnit = example?.unit || t.unit;

  const typedForm = (
    <form id="add-item-form" onSubmit={addItem} className="space-y-2">
      {rows.map((row, index) => (
        <div
          key={index}
          className="rounded-2xl border border-glass-edge bg-glass p-3 shadow-raised"
        >
          {/* THE NAME GETS A LINE OF ITS OWN.
              It was the first cell of a four-column grid, so on a phone — and
              in this drawer, which is narrower than a phone — "চুনার চাল" came
              out as "চুনার চ" and the owner could not read back what they had
              just dictated. The name is the one field on this row whose whole
              value is being able to see it; the other three are short numbers
              that sit happily side by side underneath. */}
          <Input
            // Labelled once, on the first row. Repeating "Name / Price / Unit"
            // down six rows is a form that reads as six forms.
            label={index === 0 ? t.name : undefined}
            aria-label={t.name}
            value={row.name}
            onChange={(event) => nameChanged(index, event.target.value)}
            // Said while the second name is being typed, not held back until
            // Save. An owner who finishes a row, fills its price and only then
            // learns the row was never going to go has done that work for
            // nothing.
            error={duplicateRows.has(index) ? t.duplicateRow : rowErrors[index]?.name}
            placeholder={exampleName}
          />

          <div
            className={clsx(
              'mt-2 grid gap-2',
              // Two boxes and the width of the remove button, so every row's
              // boxes line up with the row above whether or not it has one.
              // The price carries its own pack size now, so there is no third
              // column to drop in simple mode — the rate half of the box goes
              // instead, and the row keeps its shape either way.
              'grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_2.5rem]',
            )}
          >
            {/* The price and the pack size it is a price for, in one box.
                LEAN: the name and the price, and nothing else.
                "চাল · ৬৮ · কী?" is where a first-time owner stops, because a
                pack size is the one question of the three they have not been
                asked before — and leaving it empty is already the right answer
                for everything sold loose off a scale. The item saves without
                it, the row on the list can take one later, and an owner who
                wants it on the way in taps Show everything. */}
            <PriceRateField
              // Labelled on every row, like the stock box beside it: an owner
              // on row six should not have to scroll up to learn which box is
              // which.
              label={t.price}
              error={rowErrors[index]?.price ?? rowErrors[index]?.unit}
              price={{
                value: row.price,
                onChange: (value) => updateRow(index, { price: value }),
                placeholder: examplePrice,
                'aria-label': t.price,
              }}
              // "₹ 20 / packet", in simple mode too, exactly as the saved row
              // shows it: the owner sees what the price is per while typing it,
              // and the unit filled in from the name is visible and fixable
              // here instead of arriving unseen. Left empty it still saves.
              unit={{
                value: row.unit,
                onChange: (value) => updateRow(index, { unit: value }),
                listId: UNIT_LIST_ID,
                placeholder: exampleUnit,
                'aria-label': t.unit,
              }}
            />

            {/* HOW MUCH IS ON THE SHELF, ASKED WHILE THE ITEM IS BEING ADDED.
                It was only on the saved row, so an owner listing forty things
                had to go back down the finished list and fill in forty counts.
                Optional here as it is there: blank means nobody is counting,
                which stays the honest answer for most of a kirana's list.
                Takes "12", "4.5 kg" or "700 g" against the pack size in the box
                beside it — see `parseStockAmount`. */}
            <Input
              label={t.stockShort}
              aria-label={t.stockShort}
              type="text"
              inputMode="text"
              value={row.stock}
              onChange={(event) => updateRow(index, { stock: event.target.value })}
              error={rowErrors[index]?.stock}
              // No placeholder: the label above already says what this is, and
              // in a box this narrow the words were cut to "কত আ".
              // The unit the count will be read in, from the box beside this
              // one. Empty until the owner names a pack size, and in simple
              // mode they are never asked for one — so on the quiet screen this
              // is blank and the row keeps the shape it has always had.
              suffix={stockUnitHint(row.unit, row.stock, t.pieceShort)}
            />

            {/* THROWING ONE ROW AWAY.
                The mic mishears — a scrap of counter conversation lands as a
                row named "দেশ নাই" — and until now the only cure was emptying
                its three boxes by hand or clearing the whole sheet and starting
                the dictation again. Neither is a thing to ask of somebody
                halfway through listing forty items.

                Aligned with the boxes rather than the labels, so it sits beside
                the row it removes on the first row too. Never offered on the
                last remaining row: a sheet with no rows at all has nothing to
                type into and no way back except reopening it. */}
            <div className="flex items-end justify-end">
              <button
                type="button"
                disabled={rows.length <= 1}
                onClick={() => {
                  setRows((current) => current.filter((_, i) => i !== index));
                  // The errors are keyed by position, so everything below the
                  // removed row would otherwise inherit its neighbour's message.
                  setRowErrors({});
                }}
                aria-label={`${t.delete} — ${row.name || index + 1}`}
                title={t.delete}
                className="inline-flex h-11 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-30"
              >
                <TrashIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={() => setRows((current) => [...current, { ...EMPTY_NEW_ITEM }])}
          className="text-sm font-semibold text-brand-700 underline"
        >
          + {t.addRow}
        </button>
        {/* Only where a row could be lost: with everything blank there is
            nothing to clear, and the button would be a dead control. */}
        {rows.some((row) => !isBlankRow(row)) && (
          <button
            type="button"
            onClick={() => {
              setRows(blankRows());
              setRowErrors({});
            }}
            className="text-sm text-slate-400 underline"
          >
            {t.clearLog}
          </button>
        )}
      </div>

      <p className="text-xs text-slate-500">{t.upsertHint}</p>
    </form>
  );

  /**
   * SAVE IS A FULL-WIDTH BAR PINNED TO THE BOTTOM OF THE SHEET (2026-12, by
   * request). It sat as a small button in the header, which is the far end of
   * the screen from the thumb and easy to miss beside the close cross. The
   * drawer's footer stays put while the rows scroll, so Save is always in
   * the same place and always in reach. `form` ties it to the form it submits
   * from outside.
   */
  const saveAction = (
    <Button type="submit" form="add-item-form" size="lg" fullWidth loading={adding}>
      {t.saveItem}
    </Button>
  );

  /**
   * Several packets at once become several rows, unpriced and out of stock —
   * the same landing place voice and the starter list use. Pricing one puts it
   * on sale, so the owner works down the list once rather than stopping at a
   * form between every photograph.
   */
  async function addIdentified(found: Identified[], unreadable: number) {
    let created = 0;
    // Read but not saved, named back to the owner, so a dropped connection
    // does not quietly throw away what the camera read.
    const failed: string[] = [];

    for (const item of found) {
      let response: Response;
      try {
        response = await fetch(`/api/admin/shop/${slug}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: item.name,
          nameBn: item.nameBn,
          nameHi: item.nameHi,
          // The catalogue's suggestion where the packet matched one, and the
          // Re 1 placeholder where it did not. Either way `priced: false` keeps
          // the row off the shop page until somebody says the number is right.
          pricePaise: item.pricePaise || 100,
          priced: false,
          unit: item.unit,
          category: item.category,
          inStock: true,
        }),
      });
      } catch {
        failed.push(identifiedName(item));
        continue;
      }
      if (expired(response)) return;
      if (response.ok) created += 1;
      else failed.push(identifiedName(item));
    }

    if (failed.length > 0) {
      push(t.photoSaveFailed.replace('{names}', failed.join(', ')), 'error');
    }
    if (created > 0) {
      push(
        unreadable > 0
          ? `${created} ${t.voiceSetPrice} · ${unreadable} ✗`
          : `${created} ${t.voiceSetPrice}`,
        'success',
      );
      router.refresh();
    }
  }

  function identifiedName(item: Identified): string {
    if (locale === 'bn') return item.nameBn || item.name;
    if (locale === 'hi') return item.nameHi || item.name;
    return item.name;
  }

  /**
   * Photographing a packet is the shop owner's tool, not the console's.
   *
   * The Super Admin is at a desk with the shop on the phone; they have no
   * packet to point a camera at, so the button was dead weight on that screen
   * and read as a feature that did not work. The owner, standing in front of
   * the shelf, is exactly who it was built for — so it stays there and goes
   * from here, rather than being deleted.
   *
   * `wide` is the console's layout, which makes it the honest test of which of
   * the two is rendering this.
   */
  /**
   * LEAN: one button, not two. Reading a packet with the camera is the
   * cleverest thing on this screen and the least likely to work first time —
   * it depends on the light, the wrapper and the print — so a beginner who
   * tries it before the mic is a beginner whose first impression of the product
   * is a scan that came back wrong. The mic is the route that works, and in
   * simple mode it is the only one offered.
   */
  // Not tied to the retired simple/full mode any more: the "add by photo" option
  // lives in the add sheet and should be there whenever there is a catalogue to
  // match a scanned packet against, on the owner's phone (never the console).
  const photoAvailable = !wide && catalogue.length > 0;

  // Only offered when there is a catalogue to match against — without one the
  // scan can do no better than the largest text on the wrapper.
  const photoAdder = photoAvailable && (
    <PhotoItemAdder
      slug={slug}
      onExpired={expired}
      catalogue={catalogue}
      onBatch={addIdentified}
      onBusyChange={setScanning}
      openRef={openPhoto}
      onError={(message) => push(message, 'error')}
      locale={locale}
      words={{ unreadPacket: t.photoUnreadPacket, unreadPhoto: t.photoUnreadPhoto, which: t.photoWhich, skip: t.photoSkip }}
    />
  );

  const floatingTools = (
    <FloatingTools
      onVoice={() => setDrawer('add')}
      // The camera is no longer a second floating button; it moved inside the
      // add sheet (below), so there is one thing to tap to add an item and the
      // ways to do it — speak, type, photograph — all live together in the sheet.
      addLabel={t.addItem}
      photoLabel={t.photoAdd}
      photoBusy={scanning}
      aboveTabBar
    />
  );

  /**
   * One item's card.
   *
   * Lifted out of the list so the same markup can be dealt into whichever
   * category accordion the item belongs to, instead of the flat run of
   * sixty cards this used to be.
   */
  function itemRow(item: AdminItem) {
    return (
      <li
        key={item.id}
        className={clsx(
          'rounded-2xl border border-glass-edge bg-glass p-3 shadow-raised',
          busyId === item.id && 'opacity-60',
        )}
      >
        {/* Two rows, both edge to edge. The controls were a wrapping
            strip of four fixed-width things, which left a ragged gap
            down the right of every card and put the delete button on a
            line of its own. Now the two fields share the free width and
            the two actions sit at a fixed size against the right edge,
            so every card lines up with the one above it. All controls
            are the same 40px height. */}
        <div className="flex items-start gap-2">
          {/* Ticking rows lives in the column the row numbers vacated,
              so selection costs no width. Always visible rather than
              behind a "select" mode: a mode has to be discovered, and
              the owner who needs this is the one staring at sixty
              starter items they did not want. */}
          {/* LEAN: no tick box. Ticking rows exists to delete sixty starter
              items in one go, which is a job an owner does once if ever — and
              a column of empty boxes down the left of the list is the single
              loudest way to make a list of prices look like a form. The trash
              can on each row still removes one. */}
          {!lean && (
            <input
              type="checkbox"
              checked={selected.has(item.id)}
              onChange={() => toggleSelected(item.id)}
              aria-label={`${t.delete} — ${displayName(item, locale)}`}
              className="mt-1 h-4 w-4 shrink-0 accent-brand-600"
            />
          )}

          <div className="min-w-0 flex-1">
            {/* The owner reads their own language first — and edits it
                here. Styled as the heading it replaced rather than as a
                form field: a box on every row would make the list look
                like a form to fill in, when almost every row is only
                ever read. The border appears on hover and focus, which
                is where "you can change this" needs to be said.

                EXCEPT THAT A PHONE HAS NO HOVER. This is a phone product —
                almost every owner is on a touch screen, where the hover
                border never appears at all, so the name looked like plain
                text and nobody discovered they could fix it. An owner
                staring at "ছোলাchatu" would delete the whole item and
                retype it, losing its price, its stock count and its
                history, because the one-tap fix was invisible. On a coarse
                pointer the border is simply always there. */}
            <input
              type="text"
              aria-label={`${t.name} — ${displayName(item, locale)}`}
              value={nameDrafts[item.id] ?? displayName(item, locale)}
              onChange={(event) =>
                setNameDrafts((current) => ({ ...current, [item.id]: event.target.value }))
              }
              onBlur={() => commitName(item)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
                // Escape abandons the edit rather than saving it.
                if (event.key === 'Escape') {
                  cancelledName.current = item.id;
                  setNameDrafts((current) => {
                    const copy = { ...current };
                    delete copy[item.id];
                    return copy;
                  });
                  event.currentTarget.blur();
                }
              }}
              className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 -ml-1 font-semibold leading-tight text-slate-900 transition hover:border-slate-200 focus:border-brand-500 focus:bg-white focus:outline-none [@media(pointer:coarse)]:border-slate-200"
            />
            <p className="truncate text-xs leading-tight text-slate-500">
              {[...otherNames(item, locale), item.category && translateCategory(item.category, locale)]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          {/* An unpriced row is invisible to customers, so saying
              "In stock" about it is the most misleading thing this
              screen could do — the shop looks stocked and the shop
              page is empty. The missing price is the fact that
              matters, so it is the one shown. */}
          {/* TWO ROWS FOR ONE SACK, SAID OUT LOUD.
              A shop ends up with "Matar Dal" and "Motor dal" — different
              English spellings, the same মটর ডাল, typed weeks apart at two
              different prices. A customer meeting both has to guess which is
              real. Flagged rather than merged: both prices were typed on
              purpose and only the owner knows which one stands, so the bin
              beside it is the answer and this is only the pointing. */}
          {duplicates.has(item.id) && (
            <Badge tone="amber">{t.duplicateName}</Badge>
          )}

          <Badge tone={!item.priced ? 'amber' : item.inStock ? 'green' : 'red'}>
            {!item.priced ? t.notOnSale : item.inStock ? t.inStock : t.outOfStock}
          </Badge>
        </div>

        <div className="mt-2.5 flex items-end gap-2">
          {/* ONE BOX: the price and what it is a price for. The pack size used
              to be a second box beside this one, saying "1 kg" next to a price
              box that already said "/ kg" — the same fact twice, the second
              time looking like another price field. The rate IS the control
              now; see `PriceRateField`. */}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {/* A visible word over the price too (2026-12), matching the stock
                box beside it. Two boxes on a row with a label on only one
                left owners guessing what the other was. Owner's phone only,
                the same as the stock label, so both rows line up. */}
            {!wide && <span className="px-0.5 text-xs font-medium text-slate-500">{t.price}</span>}
            <PriceRateField
              price={{
                value: priceDrafts[item.id] ?? paiseToInput(item.pricePaise),
                onChange: (value) =>
                  setPriceDrafts((current) => ({ ...current, [item.id]: value })),
                onBlur: () => commitPrice(item),
                'aria-label': `${t.price} — ${displayName(item, locale)}`,
              }}
              unit={{
                value: unitDrafts[item.id] ?? item.unit,
                onChange: (value) =>
                  setUnitDrafts((current) => ({ ...current, [item.id]: value })),
                onBlur: () => commitUnit(item),
                listId: UNIT_LIST_ID,
                placeholder: t.unit,
                // Read in the owner's language; typed and stored in roman.
                display: (value: string) => localUnit(rateUnit(value), locale),
                'aria-label': `${t.unit} — ${displayName(item, locale)}`,
              }}
            />
          </div>


          {/* WHAT IS ON THE SHELF IS THE OWNER'S WORD.
              The console keeps the catalogue — the names, the prices,
              the pack sizes — because those arrive by phone and an
              operator can set them on the shop's behalf. How much rice
              is left this afternoon is not something anybody at a desk
              can know, and a stale answer set from here is worse than
              none: it sells a customer something that is not there. The
              badge above still reports the state, so the operator can
              see it and cannot set it.

              ONE BOX INSTEAD OF FOUR CONTROLS. This replaced a "say it
              is finished" button here and, on the line below, a "start
              counting", a −/+ counter and a "stop counting". Four ways
              to talk about stock, and not one of them was writing down
              how much there is. Zero takes the item off the shop page
              by itself; blank means nobody is counting, which stays
              the honest answer for most of a kirana's list. */}
          {!wide && (
            <label className="flex shrink-0 flex-col gap-1">
              {/* A visible label, not just a placeholder: owners did not know
                  what this box was for, and a placeholder vanishes the moment
                  they type. Only this field is labelled — the price and pack
                  fields read for themselves — so the row keeps its shape. */}
              <span className="px-0.5 text-xs font-medium text-slate-500">{t.stockShort}</span>
              {(() => {
                const stockText =
                  stockDrafts[item.id] ??
                  (item.stockQty === null ? '' : stockLabel(item.unit, item.stockQty));
                const hint = stockUnitHint(item.unit, stockText, t.pieceShort);
                return (
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="text"
                      aria-label={`${t.stockShort} — ${displayName(item, locale)}`}
                      title={t.stockHint}
                      value={stockText}
                      onChange={(event) =>
                        setStockDrafts((current) => ({ ...current, [item.id]: event.target.value }))
                      }
                      onBlur={() => commitStock(item)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur();
                      }}
                      className={clsx(
                        // A little narrower on the smallest phones, so the
                        // price box beside it keeps room for its digits.
                        'h-10 w-[4.5rem] rounded-lg border pl-2 text-sm tabular-nums min-[360px]:w-20 min-[390px]:w-24 min-[390px]:pl-2.5',
                        hint ? 'pr-11 min-[390px]:pr-12' : 'pr-2 min-[390px]:pr-2.5',
                        // Empty reads as "nobody is counting" and must not look like
                        // a field somebody failed to fill in; zero is the shop
                        // saying it has run out, which is worth the red.
                        item.stockQty === 0
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : 'border-slate-300 text-slate-900',
                      )}
                    />
                    {hint && (
                      <span className="pointer-events-none absolute right-2 top-1/2 max-w-[2.75rem] -translate-y-1/2 truncate text-xs text-slate-400">
                        {hint}
                      </span>
                    )}
                  </div>
                );
              })()}
            </label>
          )}

          {/* An icon, not the word. "Delete" spelled out in three
              languages was the widest thing on the row and the least
              often wanted. */}
          <button
            type="button"
            disabled={busyId === item.id}
            onClick={() => deleteItem(item)}
            aria-label={`${t.delete} — ${displayName(item, locale)}`}
            title={t.delete}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          >
            <TrashIcon className="h-5 w-5" />
          </button>
        </div>

        {/* THE STOCK COUNTER THAT USED TO LIVE HERE IS GONE.
            It was a "start counting" link, a −/+ counter and a "stop
            counting" link on a second line of every row — three controls
            that could only move stock one whole pack at a time, which is
            not how any of it is sold. It is one box on the row above now,
            beside the pack size, and it takes 5.5 as readily as 12. */}
      </li>
    );
  }

  /**
   * LEAN: no search box until there is something to search.
   *
   * A search box over eleven items is a control that cannot do anything the
   * eye cannot already do, sitting in the most valuable row on the screen. The
   * threshold is the point at which the list stops fitting on a phone; above
   * it the box comes back by itself, with no setting to find and nothing for
   * the owner to have learned.
   */
  const SEARCHABLE_FROM = 12;
  const showSearch = !lean || items.length >= SEARCHABLE_FROM;

  const list = (
    <section className="min-w-0">
      {showSearch && (
      // STUCK UNDER THE HEADER, so the search is still there forty items
      // down. It used to scroll away with the list, which is exactly when an
      // owner looking for one item needs it. The ground colour behind it keeps
      // the rows from showing through as they pass underneath.
      <div className="sticky top-[var(--sticky-top,0px)] z-10 -mx-1 mb-3 flex flex-col gap-2 bg-ground/95 px-1 py-2 backdrop-blur sm:flex-row sm:items-center">
          {/* The same search field as the shop page and the till. */}
          <div className="flex items-center gap-2 rounded-xl bg-slate-900/[.06] pl-3 pr-1.5 transition-colors focus-within:bg-slate-900/[.09] w-full">
            <SearchIcon className="pointer-events-none h-[18px] w-[18px] shrink-0 text-slate-500" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.searchItems}
              aria-label={t.searchItems}
              className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none"
            />
            <SearchMic
              locale={locale}
              onText={setQuery}
              label={t.searchItems}
              resolve={(heard) => spokenSearchText(heard, items, (item) => displayName(item, locale))}
            />
          </div>
          {/* THE CATEGORY FILTER IS GONE, BY REQUEST. The list is already grouped
              under its categories, each group can be folded, and the search
              above finds any item by name — a dropdown under it was a third
              way to do the same thing. `category` stays in state (always ""),
              so the filtering path is unchanged and putting it back is putting
              this block back. */}
        </div>
      )}

        {/* HOW MANY THINGS ARE ON THIS LIST.
            Each row used to carry its own number, which answered "which one am
            I looking at" — a question nobody asks — at the cost of a column of
            digits down the left of every card. The question owners do ask is
            how many items their shop has, and once a search or a category is
            on, how many of them are on screen.

            The owner's screen has its own count strip carrying the same number
            and the plan limit beside it, so this line would be the second
            answer to one question. It is for the console, which has no strip;
            a filter narrowing the view is worth saying on either. */}
        {/* WHAT IS TICKED, AND THE ONE THING TO DO WITH IT.
            Absent entirely until something is ticked, because a toolbar over an
            untouched list is a row of screen spent on an action nobody has
            started. Deleting sixty starter items one confirmation at a time was
            the thing this replaces. */}
        {/* LEAN: no bulk toolbar at all. Its whole contents are Select all and
            Delete everything — the two most destructive controls in the owner's
            app, sitting above the list on every visit, on a screen whose
            complaint was that it offered too much. An owner can still empty a
            row at a time, and the day they need to empty the shop is the day
            they can afford to tap Show everything. */}
        {lean ? null : selected.size > 0 ? (
          <div className="sticky top-2 z-10 mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-slate-300 bg-glass px-3 py-2 shadow-raised">
            <span className="text-sm font-semibold tabular-nums text-slate-900">
              {selected.size} {t.selectedCount}
            </span>
            {/* Ticks everything the filter is currently showing, not everything
                the shop has — the list in front of the owner is the list they
                mean. Emptying the whole shop has its own button, which says so
                and counts what it will take. */}
            {selected.size < visible.length && (
              <button
                type="button"
                onClick={() => setSelected(new Set(visible.map((item) => item.id)))}
                className="text-sm font-medium text-brand-700 underline"
              >
                {t.selectAll}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="text-sm font-medium text-slate-500 underline"
            >
              {t.clearSelection}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={deleteSelected}
              className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
            >
              <TrashIcon className="h-4 w-4" />
              {t.delete}
            </button>
          </div>
        ) : (
          items.length > 0 && (
            /* EMPTYING THE SHOP, AND TICKING ROWS TO GET THERE.
               This was a scrap of grey underlined text floating on the right,
               and it could not be found — which is the correct outcome for
               something that looks like a caption. It is a bordered row now,
               labelled, with the count on the left, so it reads as the list's
               own toolbar. Still not a filled red button: an owner doing their
               prices should never have "delete everything" under their thumb.
               The confirmation names the number. */
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-slate-200 bg-card px-3 py-2">
              <span className="text-sm font-medium tabular-nums text-slate-500">
                {visible.length === items.length
                  ? `${items.length} ${items.length === 1 ? t.itemOne : t.itemMany}`
                  : `${visible.length} / ${items.length} ${t.itemMany}`}
              </span>
              <button
                type="button"
                onClick={() => setSelected(new Set(visible.map((item) => item.id)))}
                className="text-sm font-medium text-brand-700 underline"
              >
                {t.selectAll}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={deleteEverything}
                className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
              >
                <TrashIcon className="h-4 w-4" />
                {t.deleteAll}
              </button>
            </div>
          )
        )}

        {items.length === 0 ? (
          <EmptyState title={t.noItems} hint={t.noItemsHint} />
        ) : visible.length === 0 ? (
          <EmptyState title={t.noMatch} />
        ) : (
          <div className="space-y-2">
            {groups.map((group, index) => {
              const open = isOpen(group.key, index);
              return (
                <div
                  key={group.key}
                  className="overflow-hidden rounded-2xl border border-glass-edge bg-glass shadow-raised"
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(group.key)}
                    aria-expanded={open}
                    className="flex w-full items-center gap-2 px-4 py-3 text-left transition hover:bg-sunk"
                  >
                    <ChevronRightIcon
                      className={clsx(
                        'h-4 w-4 shrink-0 text-slate-400 transition-transform',
                        open && 'rotate-90',
                      )}
                    />
                    <span className="min-w-0 truncate font-semibold text-slate-900">
                      {group.label}
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-slate-400">
                      {group.items.length}
                    </span>
                    {/* How many things this kind of shop usually carries that
                        this one has not listed. On the closed header because it
                        is the reason to open a section you thought was done. */}
                    {group.missing.length > 0 && (
                      <span className="ml-auto shrink-0 text-xs font-medium text-brand-700">
                        +{group.missing.length}
                      </span>
                    )}
                  </button>

                  {open && (
                    <div className="border-t border-slate-100 bg-sunk p-2">
                      {/* WHAT IS MISSING, WHERE IT IS MISSING FROM.
                          The common-items picker lists all hundred and thirty at
                          once, which is a thing an owner does on day one and
                          never opens again. This is the same catalogue cut into
                          the section it belongs to, so an owner checking their
                          spices is told which spices they have not listed while
                          they are looking at spices. One tap lists it, priced.
                          The row disappears from here once it exists. */}
                      {/* LEAN: not offered inside the sections. It is a good
                          idea and it is the wrong moment for it — an owner who
                          opened their spices to fix a price meets a strip of
                          things to buy into instead. The common-items picker
                          above the fold still lists every one of them, and the
                          "+n" count stays on the section header, so nothing is
                          hidden, only un-asked. */}
                      {!lean && group.missing.length > 0 && (
                        <div className="mb-2 rounded-xl border border-dashed border-slate-300 p-2">
                          <p className="mb-1.5 px-1 text-xs font-medium text-slate-500">
                            {t.alsoSold}
                          </p>
                          <ul className="flex flex-wrap gap-1.5">
                            {group.missing.map((suggestion) => {
                              const key = `${suggestion.name}|${suggestion.unit}`;
                              return (
                                <li key={key}>
                                  <button
                                    type="button"
                                    disabled={addingSuggestion === key}
                                    onClick={() => addSuggested(suggestion)}
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-card px-2.5 py-1 text-sm font-medium text-slate-700 transition hover:border-brand-500 hover:text-brand-700 disabled:opacity-50"
                                  >
                                    <span className="text-brand-600">+</span>
                                    {starterName(suggestion, locale)}
                                    {suggestion.unit && (
                                      <span className="text-xs text-slate-400">
                                        {localUnit(suggestion.unit, locale)}
                                      </span>
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      <ul
                        className={clsx(
                          'space-y-2',
                          wide && 'xl:grid xl:grid-cols-2 xl:gap-2 xl:space-y-0',
                        )}
                      >
                        {group.items.map((item) => itemRow(item))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      {/* THE WARNINGS GO UNDER THE LIST, NOT OVER IT.
          Both of these are about a handful of rows out of sixty, and both sat
          above the search box — so every owner opening the tab read a warning
          before reaching a single item, every time, for as long as one row
          anywhere was unpriced. Underneath, they are still found by anyone who
          scrolls the list they are about, and they cost nobody the top of the
          screen. */}
      {unpricedCount > 0 && (
        <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3">
          <p className="text-sm font-semibold text-amber-900">
            {t.unpricedTitle} — {unpricedCount}
          </p>
          <p className="mt-0.5 text-sm text-amber-800">{t.unpricedHint}</p>
        </div>
      )}

      {/* LEAN: the unpriced warning above stays — an unpriced row means the
          shop page is empty and the owner cannot see why, which is the single
          most expensive thing that can be wrong here. This one goes: a repeated
          name is now stopped in the add sheet before it is ever saved (see
          `sameShelf`), so what is left is historical, and it is a subtlety
          about pack sizes rather than a thing costing the shop money today. */}
      {!lean && clashes.length > 0 && (
        <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3">
          <p className="text-sm font-semibold text-amber-900">{t.clashTitle}</p>
          <p className="mt-0.5 text-sm text-amber-800">{t.clashHint}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {clashes.map((group) => (
              <li
                key={group[0]!.id}
                className="rounded-full bg-card px-2.5 py-1 text-sm font-medium text-amber-900 ring-1 ring-amber-200"
              >
                {displayName(group[0]!, locale)} × {group.length}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );

  // One datalist serves every unit field on the page.
  const unitOptions = (
    <datalist id={UNIT_LIST_ID}>
      {units.map((option) => (
        <option key={option} value={option} />
      ))}
    </datalist>
  );

  /**
   * One panel for adding something, however the owner prefers to do it. The
   * mic and the form were two drawers with a link between them, and the outer
   * one repeated its own title back at itself. Speaking and typing are the same
   * job; they belong on the same sheet.
   */
  const addDrawer = (
    <Drawer
      open={drawer === 'add'}
      title={t.addItem}
      footer={saveAction}
      onClose={() => setDrawer(null)}
    >
      <div className="space-y-4">
        {/* Say item names: matched on the phone (free), the AI only for names
            on no list; the older mic where the phone has no speech at all. */}
        <SmartVoiceAdder
          slug={slug}
          locale={locale}
          known={[...items, ...catalogue]}
          onItems={(spoken: SmartDraft[]) => spoken.forEach((item) => applySpokenDraft(item))}
          fallback={
            <VoiceItemAdder
              slug={slug}
              items={items}
              locale={locale}
              lean={lean}
              onDraft={applySpokenDraft}
            />
          }
        />
        {/* Add from a packet photo — the third way to add, beside speaking and
            typing, and now living in the same sheet rather than as a lone
            floating camera that read as its own separate feature. Only where
            there is a catalogue to match the scan against. */}
        {photoAvailable && (
          <button
            type="button"
            onClick={() => openPhoto.current?.()}
            disabled={scanning}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-card px-4 py-3 text-sm font-semibold text-brand-700 transition hover:bg-sunk disabled:opacity-60"
          >
            {scanning ? <Spinner className="h-5 w-5" /> : <CameraIcon className="h-5 w-5" />}
            {t.photoAdd}
          </button>
        )}
        {/* The fourth way: pick from the ready-made list. Closes this sheet
            and opens the catalogue in its own drawer, which needs the screen. */}
        {catalogueEntry && catalogueEntry.count > 0 && (
          <button
            type="button"
            onClick={() => {
              setDrawer(null);
              catalogueEntry.open();
            }}
            className="flex w-full items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-left text-sm font-semibold text-brand-700 transition hover:bg-brand-100"
          >
            <PlusIcon className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">{catalogueEntry.label}</span>
            <span className="shrink-0 rounded-full bg-brand-600 px-2 py-0.5 text-xs tabular-nums text-white">
              {catalogueEntry.count}
            </span>
          </button>
        )}
        {/* Said once, above the rows. The mic no longer answers each item with
            a line of its own — the row filling itself in is the answer — so
            something has to tell a first-time owner that they may keep going. */}
        <p className="text-sm text-slate-600">{t.rowsHint}</p>
        {typedForm}
      </div>
    </Drawer>
  );

  if (!wide) {
    return (
      // No bottom room of its own any more: the Items screen pads its own foot
      // for the floating buttons, and this padding stacked on top of it left a
      // screen-height gap between the list and the cards under it.
      <div className="space-y-4">
        {unitOptions}
        {photoAdder}
        {list}
        {floatingTools}
        {addDrawer}
        {/* WITHOUT THIS, DELETE DID NOTHING AT ALL.
            `useConfirm` hands back a promise and the dialog that resolves it.
            Only the console's branch rendered the dialog, so on the owner's
            phone — the screen where deleting actually happens — the trash
            button awaited an answer from a dialog that was never on the page.
            No error, no prompt, nothing: the tap looked ignored, because it
            was. */}
        {confirmDialog}
      </div>
    );
  }

  const openTool = tools?.find((tool) => tool.id === drawer);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      {unitOptions}
      {list}

      {/* The column holds the mic and a row of triggers, and nothing tall. It
          is sticky and stays roughly one screen high, so the page scrolls with
          the list rather than with the tools. */}
      <div className="space-y-3 max-lg:order-first lg:sticky lg:top-[4.25rem]">
        {/* THE CONSOLE OPENS THE SAME SHEET THE OWNER'S PHONE DOES.
            It used to have its own arrangement: the mic parked in this column,
            the boxes behind a second drawer, and a spoken item bouncing between
            the two. That was a different tool from the one the operator is
            talking a shopkeeper through on the phone, and it had the same
            single-row limit — speaking six items saved the sixth. Both screens
            now open `addDrawer`: mic on top, rows underneath, one Save. */}
        <button
          type="button"
          onClick={() => setDrawer('add')}
          className="w-full rounded-2xl border border-glass-edge bg-glass px-4 py-3 text-left shadow-raised transition hover:bg-sunk"
        >
          <span className="block font-semibold text-slate-900">{t.addItem}</span>
          <span className="mt-0.5 block text-sm text-slate-500">{t.typeInstead}</span>
        </button>

        {tools?.map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => setDrawer(tool.id)}
            className="w-full rounded-2xl border border-glass-edge bg-glass px-4 py-3 text-left shadow-raised transition hover:bg-sunk"
          >
            <span className="block font-semibold text-slate-900">{tool.label}</span>
            {tool.hint && <span className="mt-0.5 block text-sm text-slate-500">{tool.hint}</span>}
          </button>
        ))}
      </div>

      {photoAdder}

      {addDrawer}

      <Drawer
        open={Boolean(openTool)}
        title={openTool?.label ?? ''}
        onClose={() => setDrawer(null)}
      >
        {openTool?.content}
      </Drawer>

      {confirmDialog}
    </div>
  );
}
