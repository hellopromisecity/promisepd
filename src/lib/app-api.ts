import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Shared plumbing for the mobile app's endpoints (src/app/api/app/…).
 *
 *  The app is not a browser session of this site, so it carries no cookie.
 *  A signed-in call sends the member's own Supabase access token instead
 *  (`Authorization: Bearer …`), which appCaller checks with the auth server.
 *  These endpoints read through the service role, so each route is itself the
 *  only gate on what a caller may see. */

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

/** Any origin may read: nothing here rides on a cookie, and the web build of
 *  the app is served from its own origin. */
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

export function appReply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

/** A reply that carries one member's own data (money figures, profile): never
 *  to be kept by a proxy or cache on the way. */
export function appPrivateReply(body: Record<string, unknown>, status = 200) {
  const res = appReply(body, status);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export function appOptions() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/** Who is calling.  Returns the service client plus the caller's user id, or
 *  the error response to send back (503 not configured, 401 no / bad token). */
export async function appCaller(
  request: NextRequest,
): Promise<{ admin: Admin; userId: string } | NextResponse> {
  const admin = createAdminClient();
  if (!admin) return appReply({ ok: false, code: "unavailable" }, 503);

  const header = request.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim();
  if (!token) return appReply({ ok: false, code: "unauthorized" }, 401);

  // getUser(jwt) only verifies the token; it never changes the shared client's own session.
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return appReply({ ok: false, code: "unauthorized" }, 401);
  return { admin, userId: data.user.id };
}
