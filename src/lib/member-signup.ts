import "server-only";
import { isOwnerEmail } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/** Member registration — the ONE place a new member account is created.
 *
 *  Two callers, same account either way:
 *    • the website's signup Server Action   (src/app/actions/auth.ts)
 *    • the mobile app's signup endpoint      (src/app/api/app/signup/route.ts)
 *
 *  Auth model: "mobile + password", NO OTP / SMS.  Supabase Auth's password
 *  flow is email-based, so every member is created under a deterministic
 *  SYNTHETIC email derived from their mobile (see syntheticEmail) and that
 *  address is never mailed — it's purely the internal auth key.  Existing
 *  accounts depend on this exact canonicalisation, so the normalisers below
 *  must not change shape. */

// ── Config / validators ───────────────────────────────────────────
export const MIN_PASSWORD = 6;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Internal domain for the synthetic auth email.  Never receives mail. */
export const AUTH_EMAIL_DOMAIN = "users.promisepd.app";
export const syntheticEmail = (mobile: string) => `${mobile}@${AUTH_EMAIL_DOMAIN}`;

/** Accepts every shape a Bangladeshi mobile is typed in:
 *    "01912345678" · "1912345678" · "+8801912345678" · "8801912345678"
 *    "00880 1912-345678" … (spaces, dashes, +, leading 00 all tolerated).
 *  Returns: canonical "8801912345678" or null if it isn't a BD mobile. */
export function normalizeBdMobile(raw: string): string | null {
  let digits = (raw || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2); // intl 00 prefix
  if (digits.length === 13 && digits.startsWith("8801")) return digits;
  if (digits.length === 11 && digits.startsWith("01")) return `880${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("1")) return `8801${digits.slice(1)}`;
  return null;
}

/** Canonicalise a phone for ANY country, given the selected dial code.
 *  Bangladesh (+880) delegates to normalizeBdMobile so existing accounts stay
 *  byte-for-byte identical (the synthetic auth email depends on it).  Other
 *  countries: strip a national trunk "0", prepend the dial code, sanity-check
 *  the E.164 length (8–15 digits).  Returns canonical digits-only, or null. */
export function normalizeMobile(dialCode: string, raw: string): string | null {
  const dc = (dialCode || "").replace(/\D/g, "");
  if (!dc || dc === "880") return normalizeBdMobile(raw);
  let local = (raw || "").replace(/\D/g, "");
  if (local.startsWith("00")) local = local.slice(2); // tolerate intl 00 prefix
  local = local.replace(/^0+/, ""); // drop national trunk zero(s)
  if (!local) return null;
  const full = dc + local;
  if (full.length < 8 || full.length > 15) return null;
  return full;
}

// ── Types ─────────────────────────────────────────────────────────
export type RegisterInput = {
  name: string;
  mobile: string;
  /** Country calling code (no "+"), e.g. "880" (BD, default), "1", "971". */
  dialCode?: string;
  email?: string;
  username?: string;
  password: string;
};

/** Stable reason codes — the mobile app maps these to its own language;
 *  `error` carries the website's Bangla wording. */
export type RegisterErrorCode =
  | "name"
  | "mobile"
  | "password"
  | "email"
  | "mobile_taken"
  | "username_taken"
  | "unavailable"
  | "failed";

export type RegisterResult =
  | { ok: true; mobile: string }
  | { ok: false; code: RegisterErrorCode; error: string };

/** Best-effort: give a brand-new member a zero-balance investor account so
 *  they appear in the admin "App Users" list (which reads investor_accounts)
 *  and get the investor dashboard on /account.  NEVER throws — signup must
 *  succeed even if this hiccups; the backfill script catches any misses.
 *
 *  UID is the next sequential "U…" id, paged past Supabase's 1000-row cap
 *  (an unpaged scan misses the newest ids and collides), with a few retries
 *  in case two signups race for the same id. */
async function seedInvestorAccount(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  profileId: string,
  name: string,
  mobile: string,
  email: string | null,
): Promise<void> {
  try {
    const { data: existing } = await admin
      .from("investor_accounts")
      .select("uid")
      .eq("profile_id", profileId)
      .maybeSingle();
    if (existing) return; // already linked (e.g. a ported investor)

    for (let attempt = 0; attempt < 5; attempt++) {
      let max = 100000;
      for (let from = 0; ; from += 1000) {
        const { data, error } = await admin
          .from("investor_accounts")
          .select("uid")
          .range(from, from + 999);
        if (error) return; // table unreachable — skip silently
        const rows = (data ?? []) as { uid?: string }[];
        for (const r of rows) {
          const n = parseInt(String(r.uid ?? "").replace(/\D/g, ""), 10);
          if (Number.isFinite(n) && n > max) max = n;
        }
        if (rows.length < 1000) break;
      }
      const { error } = await admin.from("investor_accounts").insert({
        uid: `U${max + 1}`,
        profile_id: profileId,
        full_name: name,
        phone_number: "+" + mobile,
        email,
        language: "bn",
        is_verified: false,
        is_active: true,
        balance: { total_investment: 0, total_profit: 0, total_withdrawn: 0, total_balance: 0 },
      });
      if (!error) return;
      // A uid race → recompute + retry.  Any other duplicate (e.g. phone
      // already used by a ported investor) isn't ours to resolve — stop.
      if (!/duplicate|unique/i.test(error.message)) return;
      const phoneClash = /phone/i.test(error.message);
      if (phoneClash) return;
    }
  } catch {
    /* best-effort — never block signup */
  }
}

/** Validate the details and create the member: the auth user (synthetic
 *  email, pre-confirmed), its profile (filled by the on_auth_user_created
 *  trigger) and a zero-balance investor account.  Does NOT sign anyone in —
 *  the caller does that with the returned canonical mobile. */
export async function registerMember(payload: RegisterInput): Promise<RegisterResult> {
  const name = payload.name?.trim();
  if (!name || name.length < 2) return { ok: false, code: "name", error: "পূর্ণ নাম দিন।" };

  const dialCode = (payload.dialCode || "880").replace(/\D/g, "") || "880";
  const mobile = normalizeMobile(dialCode, payload.mobile ?? "");
  if (!mobile) {
    return {
      ok: false,
      code: "mobile",
      error:
        dialCode === "880"
          ? "সঠিক বাংলাদেশী মোবাইল নম্বর দিন (০১XXXXXXXXX)।"
          : "সঠিক মোবাইল নম্বর দিন।",
    };
  }
  if (!payload.password || payload.password.length < MIN_PASSWORD) {
    return { ok: false, code: "password", error: `পাসওয়ার্ড কমপক্ষে ${MIN_PASSWORD} অক্ষরের হতে হবে।` };
  }

  const typedEmail = payload.email?.trim();
  if (typedEmail && !EMAIL_RE.test(typedEmail)) {
    return { ok: false, code: "email", error: "ইমেইল ফরম্যাট সঠিক নয়।" };
  }
  // An owner address (SUPER_ADMIN_EMAILS) is never stored from this public
  // form: the account is opened without an email instead.
  const email = isOwnerEmail(typedEmail) ? undefined : typedEmail;
  const username = payload.username?.trim().toLowerCase() || undefined;

  const admin = createAdminClient();
  if (!admin) {
    return {
      ok: false,
      code: "unavailable",
      error: "অ্যাকাউন্ট সার্ভিস এখন সচল নেই। একটু পরে চেষ্টা করুন বা সরাসরি যোগাযোগ করুন।",
    };
  }

  // Friendly pre-checks (best-effort; the DB unique constraints are the
  // real guard).  Skipped silently if the table isn't reachable.
  const { data: byMobile } = await admin
    .from("profiles")
    .select("id")
    .eq("mobile", mobile)
    .maybeSingle();
  if (byMobile) {
    return { ok: false, code: "mobile_taken", error: "এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট আছে। লগইন করুন।" };
  }
  if (username) {
    const { data: byUser } = await admin
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (byUser) {
      return { ok: false, code: "username_taken", error: "এই ইউজারনেমটি ইতিমধ্যে নেওয়া হয়েছে। অন্যটি দিন।" };
    }
  }

  // Create the auth user (email pre-confirmed; synthetic address never
  // mailed).  The on_auth_user_created trigger fills public.profiles.
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: syntheticEmail(mobile),
    password: payload.password,
    email_confirm: true,
    user_metadata: { name, mobile, username: username ?? null, email: email ?? null },
  });

  if (createErr) {
    const msg = createErr.message?.toLowerCase() ?? "";
    if (msg.includes("already") || msg.includes("registered") || msg.includes("exists")) {
      return { ok: false, code: "mobile_taken", error: "এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট আছে। লগইন করুন।" };
    }
    console.error("[auth/signup]", createErr.message);
    return { ok: false, code: "failed", error: "অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।" };
  }

  // Seed a zero-balance investor account so the new member shows up in the
  // admin "App Users" list and gets the investor dashboard.  Best-effort.
  if (created?.user?.id) {
    await seedInvestorAccount(admin, created.user.id, name, mobile, email ?? null);
  }

  return { ok: true, mobile };
}
