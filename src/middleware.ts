/** Edge middleware — keeps the Supabase session fresh on every request
 *  and gates the member area.
 *
 *   • Refreshes the auth cookie (required by @supabase/ssr so Server
 *     Components see a valid session).
 *   • /account (+ /en/account) → redirect guests to the login page,
 *     remembering where they were headed via ?next=.
 *   • /login + /signup → if already logged in, skip straight to
 *     /account (so the PWA, which opens on /login, doesn't show a
 *     sign-in form to members who are already authenticated).
 *
 *  No-ops gracefully when Supabase env vars aren't set. */

import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { AUTH_COOKIE_NAME } from "@/lib/supabase/cookie";
import { serverFetch } from "@/lib/supabase/private-route";

export async function middleware(request: NextRequest) {
  // Expose the pathname to server components — the dashboard layout uses it to
  // keep plain staff on Report / My Projects only.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookieOptions: { name: AUTH_COOKIE_NAME },
    // same server: take the private network when it is there (v3.0.3)
    global: { fetch: serverFetch },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  let {
    data: { user },
  } = await supabase.auth.getUser();

  // A member whose access token was not issued by this server (the site moved
  // to its own server at the end of 2026, and an access token lives for an
  // hour): the refresh token in the same cookie is still good, so trade it for
  // a fresh session once instead of sending the member to the login page.
  if (!user && request.cookies.getAll().some((c) => c.name.startsWith(AUTH_COOKIE_NAME))) {
    const { data } = await supabase.auth.refreshSession();
    user = data.user ?? null;
  }

  const path = request.nextUrl.pathname;
  const isEn = path === "/en" || path.startsWith("/en/");
  const bare = isEn ? path.replace(/^\/en/, "") || "/" : path;

  const isAccount = bare === "/account" || bare.startsWith("/account/");
  const isAdmin = path === "/dashboard" || path.startsWith("/dashboard/");
  const isAuthPage = bare === "/login" || bare === "/signup";

  // Guests can't see the member area or the admin dashboard.  (Admin
  // also enforces the role itself in its layout — this just blocks
  // logged-out visitors early.)
  if ((isAccount || isAdmin) && !user) {
    const to = request.nextUrl.clone();
    to.pathname = isEn ? "/en/login" : "/login";
    to.search = "";
    to.searchParams.set("next", path);
    return NextResponse.redirect(to);
  }

  // Members shouldn't sit on the login / signup screens.
  if (isAuthPage && user) {
    const to = request.nextUrl.clone();
    to.pathname = isEn ? "/en/account" : "/account";
    to.search = "";
    return NextResponse.redirect(to);
  }

  return response;
}

export const config = {
  // Only run on the auth-gated areas and the auth pages themselves.
  // Public marketing pages skip the middleware entirely, so they never
  // pay for a Supabase auth round-trip — they stay instant.
  matcher: [
    "/dashboard/:path*",
    "/account/:path*",
    "/login",
    "/signup",
    "/en/dashboard/:path*",
    "/en/account/:path*",
    "/en/login",
    "/en/signup",
  ],
};
