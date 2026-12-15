import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { OWNER_COOKIE, readOwnerToken, readStaffToken, STAFF_COOKIE } from '@/lib/auth';
import { currentStaff } from '@/lib/guard';
import { StartScreen } from '@/components/owner/StartScreen';
import { supportDetails } from '@/lib/support';
import { LOCALES, type Locale } from '@/lib/i18n';
import { BRAND_NAME } from '@/lib/brand';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: `${BRAND_NAME} — Open your shop` };

type PageProps = { searchParams: Promise<{ lang?: string; mode?: string }> };

/**
 * /start — where an owner opens their own shop, or comes back to it by phone.
 *
 * This is the page the Android app opens on, so it has to work for both kinds
 * of person who taps the icon: somebody who has never used the product, and an
 * owner on a new phone. Somebody already signed in on this phone never sees it:
 * they go straight to their shop, which is the "never asked again" promise.
 */
export default async function StartPage({ searchParams }: PageProps) {
  const session = await readOwnerToken((await cookies()).get(OWNER_COOKIE)?.value);
  if (session) {
    // The token is signed, but the shop may have gone or its PIN been changed
    // since. Only a session that would actually open the shop skips this page.
    const shop = await prisma.shop.findUnique({
      where: { slug: session.slug },
      select: { ownerPinSetAt: true },
    });
    if (shop?.ownerPinSetAt && shop.ownerPinSetAt.getTime() === session.pinVersion) {
      redirect(`/owner/${session.slug}`);
    }
  }

  // A counter helper opening the app goes back to the counter, the same way.
  const staffSession = await readStaffToken((await cookies()).get(STAFF_COOKIE)?.value);
  if (staffSession && (await currentStaff(staffSession.slug))) {
    redirect(`/owner/${staffSession.slug}/sell`);
  }

  const params = await searchParams;
  const locale: Locale = (LOCALES as readonly string[]).includes(params.lang ?? '')
    ? (params.lang as Locale)
    : 'bn';

  return (
    <StartScreen
      initialLocale={locale}
      initialMode={params.mode === 'login' ? 'login' : 'signup'}
      supportPhone={supportDetails().phone}
    />
  );
}
