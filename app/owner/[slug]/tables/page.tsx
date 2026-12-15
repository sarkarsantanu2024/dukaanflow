import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadOwnerShop } from '@/lib/owner-page';
import { OwnerShell } from '@/components/owner/OwnerShell';
import { TableQrScreen } from '@/components/owner/TableQrScreen';
import { BRAND_NAME } from '@/lib/brand';
import { seatsCustomers } from '@/lib/tables';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `${BRAND_NAME} — Table QR codes`,
    manifest: `/owner.webmanifest?slug=${encodeURIComponent(slug)}`,
    appleWebApp: { capable: true, statusBarStyle: 'default' },
  };
}

/** Printable QR codes, one per table, for shops where customers sit and eat. */
export default async function TablesPage({ params }: PageProps) {
  const { slug } = await params;
  const { shop, plan, settings, locale, roadblock } = await loadOwnerShop(slug);
  if (!seatsCustomers(shop.type)) notFound();

  return (
    <OwnerShell
      slug={shop.slug}
      shopName={shop.name}
      ownerImageData={shop.ownerImageData}
      roadblock={roadblock}
      locale={locale}
      plan={plan}
      settings={settings}
      ownerClosed={shop.ownerClosed}
    >
      <TableQrScreen slug={shop.slug} shopName={shop.name} locale={locale} />
    </OwnerShell>
  );
}
