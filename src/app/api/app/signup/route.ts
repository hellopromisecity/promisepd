import { NextResponse, type NextRequest } from "next/server";
import { registerMember, type RegisterErrorCode } from "@/lib/member-signup";

/** Signup for the mobile app (Promise PD, React Native).
 *
 *  The app can't create accounts itself — public sign-ups are switched off on
 *  the auth server and only the service role may create users — so it posts
 *  the form here and this runs the very same registerMember the website's
 *  signup form uses.  An account opened in the app is therefore identical to
 *  one opened on the site, and works for sign-in on both.
 *
 *  POST { name, mobile, dialCode?, email?, username?, password }
 *    → 200 { ok: true }
 *    → 4xx/5xx { ok: false, code, error }   (code: see RegisterErrorCode,
 *       plus "invalid" for a malformed body and "too_many" when rate-limited)
 *
 *  No session is created and no cookie is set: the app signs in on its own
 *  right after, with the mobile number and password the member just chose.
 *  That is also why any origin may call it (CORS *) — there is no cookie or
 *  credential for another site to ride on. */
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

// ── Rate limit ────────────────────────────────────────────────────
// A plain guard against scripted mass sign-ups.  Kept generous because
// mobile carriers put many real people behind one address.  In-memory: the
// site runs as a single long-lived server process.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;
const attempts = new Map<string, number[]>();

function allowAttempt(ip: string): boolean {
  const now = Date.now();
  const recent = (attempts.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    attempts.set(ip, recent);
    return false;
  }
  recent.push(now);
  attempts.set(ip, recent);
  // Keep the map from growing without bound: drop addresses gone quiet.
  if (attempts.size > 5000) {
    for (const [key, times] of attempts) {
      if (times.every((t) => now - t >= WINDOW_MS)) attempts.delete(key);
    }
  }
  return true;
}

// ── Helpers ───────────────────────────────────────────────────────
const STATUS: Record<RegisterErrorCode, number> = {
  name: 400,
  mobile: 400,
  password: 400,
  email: 400,
  mobile_taken: 409,
  username_taken: 409,
  unavailable: 503,
  failed: 500,
};

/** Longest value accepted per field — anything longer is not a real form. */
const MAX_LENGTH = { name: 120, mobile: 32, dialCode: 6, email: 254, username: 60, password: 200 };

function reply(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

/** A string field within its length limit, "" when absent, or null when the
 *  value is the wrong type or too long. */
function field(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.length > max) return null;
  return value;
}

// ── Handlers ──────────────────────────────────────────────────────
export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allowAttempt(ip)) {
    return reply(
      { ok: false, code: "too_many", error: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" },
      429,
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return reply({ ok: false, code: "invalid", error: "অনুরোধটি সঠিক নয়।" }, 400);
  }

  const name = field(body.name, MAX_LENGTH.name);
  const mobile = field(body.mobile, MAX_LENGTH.mobile);
  const dialCode = field(body.dialCode, MAX_LENGTH.dialCode);
  const email = field(body.email, MAX_LENGTH.email);
  const username = field(body.username, MAX_LENGTH.username);
  const password = field(body.password, MAX_LENGTH.password);
  if (name === null || mobile === null || dialCode === null || email === null || username === null || password === null) {
    return reply({ ok: false, code: "invalid", error: "অনুরোধটি সঠিক নয়।" }, 400);
  }

  const result = await registerMember({
    name,
    mobile,
    dialCode: dialCode || undefined,
    email: email || undefined,
    username: username || undefined,
    password,
  });

  if (!result.ok) {
    return reply({ ok: false, code: result.code, error: result.error }, STATUS[result.code]);
  }
  return reply({ ok: true }, 200);
}
