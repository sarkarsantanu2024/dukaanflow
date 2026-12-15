/**
 * Items spoken by a shopkeeper, understood by a model instead of by rules.
 *
 * WHY. The phone's speech recogniser hears one language at a time and turns
 * what it heard into text; hand-written rules then hunt that text for a name,
 * a pack size and a price. Each step loses something: a Bengali sentence with
 * an English brand in it, "আধা কেজি", "সাড়ে বারো টাকা", a word the recogniser
 * got slightly wrong. A model that hears the whole recording (Gemini), or
 * reads the whole transcript (Claude), with this shop's own list beside it,
 * gets most of those right.
 *
 * Two inputs:
 *   - audio: the recording, for Gemini (Claude does not take audio);
 *   - transcript: the phone's text, for either model.
 *
 * The result goes into the add form for the owner to check, never straight to
 * the shop: nothing here writes anything.
 */

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod/v4';
import { BENGALI, DEVANAGARI } from './script';
import { safe } from './transliterate';

const CLAUDE_MODEL = process.env.VOICE_MODEL || 'claude-opus-5-5';
const GEMINI_MODELS = [process.env.GEMINI_MODEL || 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
const TIMEOUT_MS = 40_000;

/** The most items one recording may produce. */
export const VOICE_MAX_ITEMS = 50;

export type SpokenItem = {
  name: string;
  nameBn: string;
  nameHi: string;
  unit: string;
  /** Null when no price was said. */
  pricePaise: number | null;
};

export type VoiceCapability = { audio: boolean; text: boolean };

/** What this deployment can do. Neither: the old on-phone rules are used. */
export function voiceCapability(): VoiceCapability {
  if (process.env.VOICE_AI === 'off') return { audio: false, text: false };
  const gemini = Boolean(process.env.GEMINI_API_KEY);
  const claude = Boolean(process.env.ANTHROPIC_API_KEY);
  return { audio: gemini, text: gemini || claude };
}

const SYSTEM = `You help a small shopkeeper in India add items to their shop's list by speaking.

The shopkeeper speaks Bengali, Hindi or English, often mixed in one sentence, and lists items one after another, usually as: item name, then an amount or pack size, then a price in rupees. For example "চাল এক কেজি ষাট টাকা, মসুর ডাল আধা কেজি পঞ্চাশ টাকা" or "Maggi ek packet bees rupaye".

Return every item they named, in the order said:
- name: the item's name in English, short, Title Case, as it would appear on a price list ("Masoor Dal", "Rice", "Maggi Noodles"). If the item is on the shop's list given to you, use that exact name.
- nameBn: the same item in Bengali script, the everyday word a Bengali customer would read ("মসুর ডাল"). Brands are written as they sound ("ম্যাগি").
- nameHi: the same in Hindi, Devanagari script ("मसूर दाल").
- unit: the amount or pack the price is for, written short in English: "1 kg", "500 g", "250 g", "1 L", "500 ml", "1 pc", "1 dozen", "1 packet", "1 plate". "আধা কেজি" / "aadha kilo" is "500 g", "পোয়া" / "pav" is "250 g". Empty if none was said.
- price: the price in rupees for that unit, as a number ("সাড়ে বারো" is 12.5). Null if no price was said.

Ignore anything that is not an item being listed: talk with a customer, "okay", "next", coughs, background noise. Do not invent items, amounts or prices that were not said. If nothing was listed, return no items.`;

const ResultSchema = z.object({
  heard: z.string(),
  items: z.array(
    z.object({
      name: z.string(),
      nameBn: z.string(),
      nameHi: z.string(),
      unit: z.string(),
      price: z.number().nullable(),
    }),
  ),
});
type Result = z.infer<typeof ResultSchema>;

const GEMINI_SCHEMA = {
  type: 'object',
  properties: {
    heard: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          nameBn: { type: 'string' },
          nameHi: { type: 'string' },
          unit: { type: 'string' },
          price: { type: 'number', nullable: true },
        },
        required: ['name', 'nameBn', 'nameHi', 'unit', 'price'],
      },
    },
  },
  required: ['heard', 'items'],
};

/** The shop's own list, so a spoken "চাল" lands on the name the shop already uses. */
function context(shopTypeLabel: string, knownNames: string[]): string {
  const names = knownNames.slice(0, 300).join(', ');
  return `This shop is a ${shopTypeLabel}.${names ? `\nItems this shop or shops like it list: ${names}` : ''}`;
}

let client: Anthropic | null = null;

async function withClaude(transcript: string, extra: string): Promise<Result | null> {
  client ??= new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 1 });
  const response = await client.beta.messages.parse({
    model: CLAUDE_MODEL,
    max_tokens: 8000,
    output_config: { effort: 'low', format: betaZodOutputFormat(ResultSchema) },
    // If the model ever declines, the request is retried on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: `${extra}\n\nThe phone's speech recogniser heard this (it may have misheard some words; use the shop's list and common sense to correct them). Put the corrected sentence in "heard".\n\n"""${transcript}"""`,
      },
    ],
  });
  if (response.stop_reason === 'refusal') return null;
  return response.parsed_output ?? null;
}

async function withGemini(
  input: { audio?: { data: string; mime: string }; transcript?: string },
  extra: string,
): Promise<Result | null> {
  const parts: unknown[] = [];
  if (input.audio) {
    parts.push({ inline_data: { mime_type: input.audio.mime, data: input.audio.data } });
    parts.push({ text: `${extra}\n\nListen to the recording. Put what was said, in its own language, in "heard".` });
  } else {
    parts.push({
      text: `${extra}\n\nThe phone's speech recogniser heard this (it may have misheard some words; use the shop's list and common sense to correct them). Put the corrected sentence in "heard".\n\n"""${input.transcript ?? ''}"""`,
    });
  }

  let lastStatus = 0;
  for (const model of GEMINI_MODELS) {
    let response: Response;
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: 'user', parts }],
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
    const parsed = ResultSchema.safeParse(JSON.parse(text || '{"heard":"","items":[]}'));
    return parsed.success ? parsed.data : null;
  }
  throw new Error(`gemini busy (${lastStatus})`);
}

/** The model's answer, cleaned: right scripts, the slur filter, sane prices. */
function tidy(result: Result): SpokenItem[] {
  const out: SpokenItem[] = [];
  for (const item of result.items.slice(0, VOICE_MAX_ITEMS)) {
    const name = item.name.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (name.length < 2) continue;
    const bn = item.nameBn.trim().slice(0, 80);
    const hi = item.nameHi.trim().slice(0, 80);
    const price = item.price;
    out.push({
      name,
      nameBn: bn && BENGALI.test(bn) && !/[A-Za-zऀ-ॿ]/.test(bn) ? safe(bn) : '',
      nameHi: hi && DEVANAGARI.test(hi) && !/[A-Za-zঀ-৿]/.test(hi) ? safe(hi) : '',
      unit: item.unit.trim().toLowerCase().slice(0, 30),
      pricePaise:
        typeof price === 'number' && Number.isFinite(price) && price > 0 && price < 1_000_000
          ? Math.round(price * 100)
          : null,
    });
  }
  return out;
}

/**
 * The items in a recording or a transcript. Null when no model is configured
 * or the model could not be reached, so the caller can say "try again".
 */
export async function understandSpokenItems(input: {
  audio?: { data: string; mime: string };
  transcript?: string;
  shopTypeLabel: string;
  knownNames: string[];
}): Promise<{ heard: string; items: SpokenItem[] } | null> {
  const can = voiceCapability();
  const extra = context(input.shopTypeLabel, input.knownNames);
  let result: Result | null = null;
  if (input.audio) {
    if (!can.audio) return null;
    result = await withGemini({ audio: input.audio }, extra);
  } else if (input.transcript?.trim()) {
    if (process.env.ANTHROPIC_API_KEY) result = await withClaude(input.transcript, extra);
    else if (process.env.GEMINI_API_KEY) result = await withGemini({ transcript: input.transcript }, extra);
    else return null;
  } else {
    return { heard: '', items: [] };
  }
  if (!result) return null;
  return { heard: result.heard.trim().slice(0, 2000), items: tidy(result) };
}
