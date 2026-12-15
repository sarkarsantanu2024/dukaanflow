import type { Metadata } from 'next';
import { LegalPage } from '@/components/ui/LegalPage';
import { COMPANY } from '@/lib/company';
import { BRAND_NAME } from '@/lib/brand';
import { supportDetails } from '@/lib/support';

/**
 * How to delete a Halkhata account — the public page Google Play asks for in
 * its Data safety form ("a link where users can request account deletion").
 * It must work for somebody who has already uninstalled the app, so it also
 * gives the phone route.
 */
export const metadata: Metadata = {
  title: `Delete your account — ${BRAND_NAME}`,
  description: `How to delete your ${BRAND_NAME} shop and all of its data.`,
  robots: { index: true, follow: true },
};

export default function DeleteAccountPage() {
  const support = supportDetails();

  return (
    <LegalPage
      title="Delete your account"
      intro={`How a shopkeeper deletes their ${BRAND_NAME} shop, and what is removed.`}
    >
      <h2>From inside the app</h2>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>Open the {BRAND_NAME} app and sign in to your shop.</li>
        <li>Tap <strong>Menu</strong> (top right).</li>
        <li>Tap <strong>Delete my shop</strong> at the bottom of the menu.</li>
        <li>Type <strong>DELETE</strong>, enter your 6-digit PIN, and tap
          <strong> Delete shop for ever</strong>.</li>
      </ol>
      <p>The shop is deleted at once.</p>

      <h2>Without the app</h2>
      <p>
        If you can no longer sign in, call or message us from the mobile number registered with
        your shop
        {support.phone && (
          <>
            {' '}on <a href={`tel:+91${support.phone}`}>+91 {support.phone}</a>
          </>
        )}
        , or use the <a href="/contact">contact page</a>, and tell us the shop name. We check that
        the number matches the shop and delete it within 7 days.
      </p>

      <h2>What is deleted</h2>
      <ul>
        <li>The shop page and its QR link.</li>
        <li>Every item, price and photo.</li>
        <li>All orders, counter sales, the credit book (khata) and the customer list.</li>
        <li>The shop&rsquo;s location, delivery settings, notices and notification subscriptions.</li>
        <li>The owner&rsquo;s name, phone number, photo and PIN.</li>
      </ul>
      <p>
        Nothing is kept afterwards, and it cannot be undone. Download your khata from the app
        first if you want a copy. Customers who ordered from a shop can ask that shop, or{' '}
        {COMPANY.name}, to remove their details.
      </p>
    </LegalPage>
  );
}
