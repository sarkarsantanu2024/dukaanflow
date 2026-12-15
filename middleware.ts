import { NextResponse, type NextRequest } from 'next/server';
import {
  OWNER_COOKIE,
  readOwnerToken,
  readStaffToken,
  SESSION_COOKIE,
  STAFF_COOKIE,
  verifySessionToken,
} from '@/lib/auth';

/**
 * Gate for the two signed-in areas.
 *
 * `/admin/*` is the Super Admin's. `/owner/<slug>` belongs to one shop owner
 * and is reachable with that shop's PIN session — or by the Super Admin, who
 * can already do everything an owner can and often needs to look.
 *
 * Cookies are verified here (Web Crypto, Edge-safe) so an unauthenticated
 * request never reaches a page that queries the database. `/admin/login`,
 * `/owner/<slug>/login` and the login/logout API routes stay open.
 */

/** `/api/admin/shop/<slug>/…` and `/owner/<slug>/…` → `<slug>`. */
function slugAt(pathname: string, index: number): string | null {
  const segment = pathname.split('/')[index];
  return segment && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(segment) ? segment : null;
}

async function isAdmin(request: NextRequest): Promise<boolean> {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
}

/**
 * Signature and expiry only — the Edge has no database. Whether the PIN behind
 * this session still exists is re-checked in `lib/guard.ts`, on Node, before
 * anything is written.
 */
async function ownerSlug(request: NextRequest): Promise<string | null> {
  const session = await readOwnerToken(request.cookies.get(OWNER_COOKIE)?.value);
  return session?.slug ?? null;
}

/** A counter helper's session, for this slug — signature and expiry only. */
async function staffSlug(request: NextRequest): Promise<string | null> {
  const session = await readStaffToken(request.cookies.get(STAFF_COOKIE)?.value);
  return session?.slug ?? null;
}

/** `/owner/<slug>/<page>` a helper may open. */
const STAFF_PAGES = new Set(['sell', 'orders']);
/** `/api/admin/shop/<slug>/<route>` a helper may call. */
const STAFF_APIS = new Set(['sale', 'order', 'cash']);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  /* ---------------- Shop owner ---------------- */
  if (pathname.startsWith('/owner/')) {
    // "/owner/<slug>" → slug is segment 2.
    const slug = slugAt(pathname, 2);
    if (!slug) return NextResponse.redirect(new URL('/', request.url));

    if (pathname === `/owner/${slug}/login`) {
      // `stale` comes from `loadOwnerShop`: the cookie is signed but its PIN
      // has changed. Sending it back to the shop would loop, so show the form.
      if (request.nextUrl.searchParams.has('stale')) return NextResponse.next();
      // Already signed in for this shop? Skip the form.
      if ((await ownerSlug(request)) === slug) {
        return NextResponse.redirect(new URL(`/owner/${slug}`, request.url));
      }
      if ((await staffSlug(request)) === slug) {
        return NextResponse.redirect(new URL(`/owner/${slug}/sell`, request.url));
      }
      return NextResponse.next();
    }

    if ((await ownerSlug(request)) === slug || (await isAdmin(request))) {
      return NextResponse.next();
    }

    // A counter helper sees the counter and the orders, and nothing else: not
    // the khata, the takings on the home screen, the items or any setting.
    if ((await staffSlug(request)) === slug) {
      if (STAFF_PAGES.has(pathname.split('/')[3] ?? '')) return NextResponse.next();
      return NextResponse.redirect(new URL(`/owner/${slug}/sell`, request.url));
    }
    return NextResponse.redirect(new URL(`/owner/${slug}/login`, request.url));
  }

  /* ---------------- Item APIs ---------------- */
  // Shared by both roles. The owner's token must name this exact shop; the
  // handlers re-check, and shop-level PATCH/DELETE still demand the admin.
  if (pathname.startsWith('/api/admin/shop')) {
    if (await isAdmin(request)) return NextResponse.next();

    const slug = slugAt(pathname, 4);
    if (slug && (await ownerSlug(request)) === slug) return NextResponse.next();

    // A helper reaches only the counter's three routes, and each of those
    // re-checks what a helper may do there (no credit, no cancelling).
    if (
      slug &&
      STAFF_APIS.has(pathname.split('/')[5] ?? '') &&
      pathname.split('/').length === 6 &&
      (await staffSlug(request)) === slug
    ) {
      return NextResponse.next();
    }

    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  /* ---------------- Console APIs ---------------- */
  // Super Admin only, and no owner exception: a report spans every shop. An API
  // answers 401 rather than redirecting to a sign-in form nobody can render.
  if (pathname.startsWith('/api/admin/')) {
    if (await isAdmin(request)) return NextResponse.next();
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  /* ---------------- Super Admin ---------------- */
  if (pathname === '/admin/login') {
    // `stale` comes from app/admin/(console)/layout.tsx: the cookie's signature
    // is fine but the password has changed since. Bouncing back to /admin
    // here would loop for ever, so show the form.
    if (request.nextUrl.searchParams.has('stale')) return NextResponse.next();
    if (await isAdmin(request)) return NextResponse.redirect(new URL('/admin', request.url));
    return NextResponse.next();
  }

  if (await isAdmin(request)) return NextResponse.next();

  const loginUrl = new URL('/admin/login', request.url);
  if (pathname !== '/admin') loginUrl.searchParams.set('next', pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/owner/:path*',
    // Protect admin mutations too — belt and braces alongside the per-route check.
    '/api/admin/shop/:path*',
    '/api/admin/reports/:path*',
    '/api/admin/occasions/:path*',
    // Where every shop sends its money, and the queue that issues activation
    // codes. Super Admin only, with no owner exception.
    '/api/admin/payments/:path*',
    // Changing the Super Admin's own sign-in. The handler re-checks, but this
    // is the last endpoint that should depend on a single check.
    '/api/admin/account/:path*',
  ],
};
