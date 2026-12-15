import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/guard';

/**
 * Every console page, checked on the server against the CURRENT admin
 * credentials. Middleware runs on the Edge and can only check the cookie's
 * signature; this also refuses a session issued before the password was
 * changed — the laptop that went missing can no longer read shop data.
 *
 * The login page sits outside this group, so it is never redirected to itself.
 */
export const dynamic = 'force-dynamic';

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  if (!(await requireAdmin())) redirect('/admin/login?stale=1');
  return <>{children}</>;
}
