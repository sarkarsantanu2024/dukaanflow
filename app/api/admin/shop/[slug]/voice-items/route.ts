import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireShopWrite } from '@/lib/guard';
import { fail, invalid, ok, readJson, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { SHOP_TYPE_LABELS } from '@/lib/validators';
import { starterCatalogue } from '@/lib/starter-catalogue';
import { understandSpokenItems, voiceCapability } from '@/lib/voice-items';

export const runtime = 'nodejs';
export const maxDuration = 60;

type Context = { params: Promise<{ slug: string }> };

/** About 70 seconds of 16 kHz mono WAV, as base64. Under Vercel's 4.5 MB body limit. */
const MAX_AUDIO_CHARS = 3_000_000;

const bodySchema = z
  .object({
    audio: z
      .object({
        data: z.string().min(100).max(MAX_AUDIO_CHARS),
        mime: z.enum(['audio/wav', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg']),
      })
      .optional(),
    transcript: z.string().max(4000).optional(),
  })
  .refine((body) => body.audio || body.transcript, { message: 'Nothing was recorded' });

/** GET — can this deployment understand speech with a model, and in which form? */
export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  if (!(await requireShopWrite(slug))) return fail('Not authenticated', 401);
  return ok(voiceCapability());
}

/**
 * POST — a recording (or the phone's transcript of one) in, the items in it
 * out. Writes nothing: the items go into the add form for the owner to check.
 */
export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail('Bad request', 403);
  const { slug } = await params;
  if (!(await requireShopWrite(slug))) return fail('Not authenticated', 401);

  // Each request costs money at the model provider. Plenty for a shop listing
  // its whole stock in an afternoon; not enough for a loop to run up a bill.
  const limit = await rateLimit(`voice-items:${slug}`, 40, 60 * 60 * 1000);
  if (!limit.ok) return fail('Too many recordings. Please wait a while, or type the items.', 429);

  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: { type: true, items: { select: { name: true }, take: 300 } },
  });
  if (!shop) return fail('Shop not found', 404);

  const knownNames = [
    ...new Set([...shop.items.map((item) => item.name), ...starterCatalogue(shop.type).map((item) => item.name)]),
  ];

  try {
    const result = await understandSpokenItems({
      audio: parsed.data.audio,
      transcript: parsed.data.transcript,
      shopTypeLabel: SHOP_TYPE_LABELS[shop.type as keyof typeof SHOP_TYPE_LABELS] ?? 'small shop',
      knownNames,
    });
    if (!result) return fail('Voice understanding is not available right now. Please type the items.', 503);
    return ok(result);
  } catch (error) {
    console.warn('voice-items failed', error instanceof Error ? error.message : error);
    return fail('Could not understand the recording. Please try again.', 502);
  }
}
