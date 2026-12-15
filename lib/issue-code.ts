import { prisma } from '@/lib/prisma';
import {
  activationExpiry,
  generateActivationCode,
  hashActivationCode,
} from '@/lib/activation-code';
import { activationMessage } from '@/lib/activation-message';
import { periodFor } from '@/lib/subscription';
import { PLAN_SPECS, type Plan } from '@/lib/plans';
import { LOCALES, type Locale } from '@/lib/i18n';

/**
 * Puts a fresh 4-digit code on one payment request and returns everything the
 * console needs to send it: the code (this is the only time it exists in
 * plaintext), and the WhatsApp message in all three languages.
 *
 * Shared by the two ways a code is made: the operator answering a shop's own
 * request in the Payments queue, and the operator giving a code to a shop that
 * paid them outside the app. Both have to say the same thing and grant the
 * same time, so they go through this one function.
 *
 * Re-issuing replaces the old code and resets the attempt counter, so a shop
 * locked out by wrong tries is unlocked by the same action.
 */
/**
 * `note`, when given, replaces the request's note: "" clears a refusal's reason
 * when a refused request is given a code after all. Left out, the note stays,
 * so a request marked "Paid outside the app" keeps saying so through a re-issue.
 */
export async function issueCode(requestId: string, note?: string) {
  const found = await prisma.paymentRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      plan: true,
      months: true,
      amountPaise: true,
      shop: {
        select: {
          name: true,
          phone: true,
          ownerName: true,
          locale: true,
          currentPeriodEnd: true,
          trialEndsAt: true,
          customItemLimit: true,
          customPricePaise: true,
          customPlanName: true,
        },
      },
    },
  });
  if (!found) return null;

  const code = generateActivationCode();
  await prisma.paymentRequest.update({
    where: { id: requestId },
    data: {
      status: 'CODE_ISSUED',
      codeHash: await hashActivationCode(code),
      codeIssuedAt: new Date(),
      codeExpiresAt: activationExpiry(),
      attempts: 0,
      ...(note !== undefined && { reviewNote: note }),
    },
  });

  /**
   * All three languages rather than only the shop's: the operator knows things
   * the `locale` column does not (this shopkeeper reads Hindi, or the number
   * belongs to a son who reads English). The shop's own is what the console
   * opens on. Composed here so the renewal date is written once, in Indian time,
   * from the same `periodFor` arithmetic that will grant the time.
   */
  const { periodEnd } = periodFor(found.shop, found.months);
  const spec = PLAN_SPECS[found.plan as Plan];
  const custom = found.shop.customPricePaise !== null;

  const common = {
    shopName: found.shop.name,
    ownerName: found.shop.ownerName,
    planName: custom && found.shop.customPlanName ? found.shop.customPlanName : (spec?.name ?? found.plan),
    // Zero means no limit: the standard plan and most custom deals.
    planItemLimit:
      custom && found.shop.customItemLimit !== null
        ? found.shop.customItemLimit
        : spec?.unlimited
          ? 0
          : (spec?.itemLimit ?? 0),
    months: found.months,
    amountPaise: found.amountPaise,
    renewsOn: periodEnd,
    code,
  };

  const messages = Object.fromEntries(
    LOCALES.map((locale) => [locale, activationMessage({ locale, ...common })]),
  ) as Record<Locale, string>;

  return {
    success: true,
    status: 'CODE_ISSUED' as const,
    code,
    shopName: found.shop.name,
    shopPhone: found.shop.phone,
    ownerName: found.shop.ownerName,
    planName: common.planName,
    months: found.months,
    amountPaise: found.amountPaise,
    // The console's own summary line, read by the operator, so in English.
    renewsOn: periodEnd.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }),
    defaultLocale: ((found.shop.locale as Locale) ?? 'en') as Locale,
    messages,
  };
}
