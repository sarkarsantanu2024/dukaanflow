/**
 * Item names in Bengali and Hindi, translated properly.
 *
 * WHY THIS EXISTS. Names the ready-made lists and the vocabulary do not know
 * used to be spelt letter by letter, so "Chicken with Skin" came out as
 * মুরগি ভিথ স্কিন: Bengali letters for English words that a customer reading
 * Bengali cannot understand. A brand should be spelt (Maggi is ম্যাগি), but
 * ordinary words have to be translated (with skin is চামড়া সহ). Only a language
 * model can tell those apart for every name a shop will ever type, so the
 * names the local rules had to guess are sent to Claude here.
 *
 * ORDER, CHEAPEST AND SUREST FIRST:
 *   1. the ready-made lists (hand-made translations),
 *   2. the vocabulary,
 *   3. Claude, for whatever is left,
 *   4. the old letter-by-letter spelling, if Claude cannot be reached.
 *
 * Every answer from the model goes through the same slur filter as a guessed
 * spelling (`safe` in lib/transliterate.ts), and must be in the right script.
 * Results are remembered per server instance, so a shop adding "Rui Fish"
 * twice asks once.
 */

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod/v4';
import { BENGALI, DEVANAGARI } from './script';
import { localNamesDetailed, safe } from './transliterate';

const MODEL = process.env.TRANSLATE_MODEL || 'claude-opus-5-5';

/** An owner is waiting on the Save button; past this, the spelling is used. */
const TIMEOUT_MS = 12_000;

/** One request carries at most this many names; a long pasted list is split. */
const BATCH = 60;

type Local = { bn: string; hi: string };

const SYSTEM = `You translate the names of items sold in small Indian shops (grocery, sweets, meat and fish, stationery, puja and flowers, rolls and momos, home kitchens) into Bengali and Hindi, the way the shopkeeper and their customers would write them on a price list.

Rules:
- Translate ordinary words into the everyday word people actually use: "Chicken with Skin" is "চামড়া সহ মুরগি" / "चमड़ी वाला चिकन"; "Rice" is "চাল" / "चावल".
- Where shoppers normally say the English word, keep it, written in the script: "Boneless Chicken" is "বোনলেস চিকেন" / "बोनलेस चिकन".
- Brand names are never translated; write them as they sound: "Maggi" is "ম্যাগি" / "मैगी", "Surf Excel" is "সার্ফ এক্সেল" / "सर्फ एक्सेल".
- Keep any number or pack size that is part of the name, written short: "Coke 2 L" is "কোক ২ লিটার" / "कोक 2 लीटर".
- A name already in Bengali or Hindi: keep it as written in its own language and translate it into the other.
- Short names only, no explanations. Bengali in Bengali script, Hindi in Devanagari script.`;

const ResultSchema = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      bn: z.string(),
      hi: z.string(),
    }),
  ),
});

let client: Anthropic | null = null;
const remembered = new Map<string, Local>();

/** Which model translates, the same choice the photo reader makes. Null: keep the spelling. */
function provider(): 'claude' | 'gemini' | null {
  if (process.env.TRANSLATE_NAMES === 'off') return null;
  const forced = process.env.PHOTO_PROVIDER;
  if (forced === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (forced === 'claude' && process.env.ANTHROPIC_API_KEY) return 'claude';
  if (process.env.ANTHROPIC_API_KEY) return 'claude';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  return null;
}

const GEMINI_MODELS = [process.env.GEMINI_MODEL || 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];

const GEMINI_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, bn: { type: 'string' }, hi: { type: 'string' } },
        required: ['name', 'bn', 'hi'],
      },
    },
  },
  required: ['items'],
};

/** The question, the same for either model. */
function question(names: string[]): string {
  return `Translate each item name. Return one entry per name, with "name" exactly as given.\n\n${names
    .map((name) => `- ${name}`)
    .join('\n')}`;
}

/** The same request to Gemini's free tier, lighter model when the first is busy. Throws on failure. */
async function askGemini(names: string[]): Promise<Map<string, { bn: string; hi: string }>> {
  let lastStatus = 0;
  for (const model of GEMINI_MODELS) {
    let response: Response;
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: 'user', parts: [{ text: question(names) }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: GEMINI_SCHEMA, temperature: 0 },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      lastStatus = 408;
      continue;
    }
    lastStatus = response.status;
    if (response.status === 429 || response.status === 503) continue;
    if (!response.ok) throw new Error(`gemini ${response.status}`);
    const payload = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
    const parsed = ResultSchema.safeParse(JSON.parse(text || '{"items":[]}'));
    const out = new Map<string, { bn: string; hi: string }>();
    if (parsed.success) for (const item of parsed.data.items) out.set(keyOf(item.name), item);
    return out;
  }
  throw new Error(`gemini busy (${lastStatus})`);
}

const keyOf = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** A translation is used only when it is in the right script and passes the filter. */
function accept(answer: { bn: string; hi: string }, fallback: Local): Local {
  const bn = answer.bn.trim().slice(0, 80);
  const hi = answer.hi.trim().slice(0, 80);
  const goodBn = bn && BENGALI.test(bn) && !/[A-Za-zऀ-ॿ]/.test(bn) ? safe(bn) : '';
  const goodHi = hi && DEVANAGARI.test(hi) && !/[A-Za-zঀ-৿]/.test(hi) ? safe(hi) : '';
  return { bn: goodBn || fallback.bn, hi: goodHi || fallback.hi };
}

/** One request to Claude for up to `BATCH` names. Throws on any failure. */
async function ask(names: string[]): Promise<Map<string, { bn: string; hi: string }>> {
  client ??= new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 1 });
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    // Naming groceries is not a hard problem: low effort keeps Save quick.
    output_config: { effort: 'low', format: betaZodOutputFormat(ResultSchema) },
    // If the model ever declines, the request is retried on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: question(names),
      },
    ],
  });
  const out = new Map<string, { bn: string; hi: string }>();
  if (response.stop_reason === 'refusal' || !response.parsed_output) return out;
  for (const item of response.parsed_output.items) out.set(keyOf(item.name), item);
  return out;
}

/**
 * The Bengali and Hindi names for each of `names`, translated where the local
 * rules could only guess. Never throws: on any failure the guess is returned.
 */
export async function translateNames(names: string[]): Promise<Map<string, Local>> {
  const result = new Map<string, Local>();
  const toAsk: string[] = [];
  const guesses = new Map<string, Local>();

  for (const name of names) {
    const key = keyOf(name);
    if (!key || result.has(key)) continue;
    const local = localNamesDetailed(name);
    if (!local.guessed) {
      result.set(key, { bn: local.bn, hi: local.hi });
      continue;
    }
    const known = remembered.get(key);
    if (known) {
      result.set(key, known);
      continue;
    }
    guesses.set(key, { bn: local.bn, hi: local.hi });
    result.set(key, { bn: local.bn, hi: local.hi });
    toAsk.push(name.trim());
  }

  const which = provider();
  if (toAsk.length === 0 || !which) return result;

  for (let start = 0; start < toAsk.length; start += BATCH) {
    const chunk = toAsk.slice(start, start + BATCH);
    try {
      const answers = which === 'gemini' ? await askGemini(chunk) : await ask(chunk);
      for (const name of chunk) {
        const key = keyOf(name);
        const answer = answers.get(key);
        if (!answer) continue;
        const local = accept(answer, guesses.get(key)!);
        remembered.set(key, local);
        result.set(key, local);
      }
    } catch (error) {
      // The guess stands. Logged so a missing key or an outage shows up.
      console.warn('translateNames failed; keeping the spelling', error instanceof Error ? error.message : error);
    }
  }
  return result;
}

/** The same for one name. */
export async function translateName(name: string): Promise<Local> {
  const map = await translateNames([name]);
  return map.get(keyOf(name)) ?? { bn: '', hi: '' };
}
