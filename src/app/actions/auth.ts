"use server";

/** Authentication Server Actions — LIVE (Supabase Auth).
 *
 *  Auth model: "mobile / username + password", NO OTP / SMS.  Supabase
 *  Auth's password flow is email-based, so every member is created
 *  under a deterministic SYNTHETIC email derived from their mobile
 *  (see syntheticEmail) and that address is never mailed — it's purely
 *  the internal auth key.  The real identifiers (name, mobile, optional
 *  username / email) live in public.profiles (see 0004_profiles.sql).
 *
 *    signup  -> registerMember (src/lib/member-signup.ts): admin.createUser(
 *               { email_confirm:true, user_metadata }), then sign the new
 *               member in (sets the session cookie)
 *    login   -> resolve identifier (mobile | username | email) to the
 *               synthetic email, then signInWithPassword
 *    logout  -> signOut
 *
 *  Phone format: stored as country-coded digits-only e.g. "8801912345678".
 *  We normalise leading 0 / +880 / 880 so users can type whichever form
 *  they're used to. */

import bcrypt from "bcryptjs";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AUTH_EMAIL_DOMAIN,
  EMAIL_RE,
  MIN_PASSWORD,
  normalizeBdMobile,
  registerMember,
  syntheticEmail,
} from "@/lib/member-signup";

export type LoginPayload = {
  /** Mobile (preferred), username, or email. */
  identifier: string;
  password: string;
};

export type SignupPayload = {
  name: string;
  mobile: string;
  /** Country calling code (no "+"), e.g. "880" (BD, default), "1", "971". */
  dialCode?: string;
  email?: string;
  username?: string;
  password: string;
};

export type AuthResult =
  | { ok: true; message: string; dest?: string }
  | { ok: false; error: string };

/** Build the ordered list of Supabase auth emails to try for a login
 *  identifier.  A member can be reached several ways:
 *    • mobile (any format)  → synthetic email of the canonical mobile
 *    • username / id        → synthetic email of the profile's mobile
 *    • email                → the address itself (real-email accounts)
 *                             AND the synthetic email of whatever profile
 *                             lists it as a contact address
 *  Trying each in turn (same password) means the owner gets in no matter
 *  which identifier — or which of their accounts — they sign in with. */
async function candidateEmails(identifier: string): Promise<string[]> {
  const id = identifier.trim();
  const out: string[] = [];

  const mobile = normalizeBdMobile(id);
  if (mobile) out.push(syntheticEmail(mobile));

  // Generic international fallback: a non-BD member may have signed up with
  // only their number (no email/username) and logs in by typing it in full.
  // Accept the digits (tolerating +, 00, spaces, dashes) when it reads like an
  // E.164 number.  De-duped below, so it never double-tries a BD match.
  if (!EMAIL_RE.test(id)) {
    const rawDigits = id.replace(/\D/g, "");
    let intl = rawDigits;
    if (intl.startsWith("00")) intl = intl.slice(2);
    if (intl.length >= 8 && intl.length <= 15) out.push(syntheticEmail(intl));
    // Legacy shape: intl accounts created before the 00-strip fix kept the 00
    // inside the synthetic email — try that too, so those owners still get in
    // whether they type 00…, +… or the bare country-coded number.
    if (rawDigits !== intl && rawDigits.length >= 8 && rawDigits.length <= 15) out.push(syntheticEmail(rawDigits));
  }

  const admin = createAdminClient();
  if (admin) {
    if (EMAIL_RE.test(id)) {
      out.push(id.toLowerCase()); // a real-email auth account
      const { data } = await admin
        .from("profiles")
        .select("mobile")
        .ilike("email", id)
        .maybeSingle();
      if (data?.mobile) out.push(syntheticEmail(data.mobile));
    } else if (!mobile) {
      // Treat anything else (username, member id, code) as a username.
      const { data } = await admin
        .from("profiles")
        .select("mobile")
        .eq("username", id.toLowerCase())
        .maybeSingle();
      if (data?.mobile) out.push(syntheticEmail(data.mobile));
    }
  }

  return [...new Set(out)]; // de-dupe, keep order
}

/** Legacy password migration.  For each candidate synthetic email, find the
 *  profile (by the mobile encoded in the address), read its auth user's
 *  user_metadata.legacy_pw (the old bcrypt hash), and if the typed password
 *  verifies, set it as the real Supabase password and clear the legacy hash.
 *  Returns true once a sign-in succeeds. */
async function tryLegacyLogin(
  candidates: string[],
  password: string,
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const suffix = `@${AUTH_EMAIL_DOMAIN}`;

  for (const email of candidates) {
    if (!email.endsWith(suffix)) continue;
    const mobile = email.slice(0, -suffix.length);
    const { data: prof } = await admin
      .from("profiles")
      .select("id")
      .eq("mobile", mobile)
      .maybeSingle();
    if (!prof?.id) continue;

    const { data: got } = await admin.auth.admin.getUserById(prof.id as string);
    const meta = (got?.user?.user_metadata ?? {}) as Record<string, unknown>;
    const legacy = typeof meta.legacy_pw === "string" ? meta.legacy_pw : null;
    if (!legacy) continue;

    let valid = false;
    try {
      valid = bcrypt.compareSync(password, legacy);
    } catch {
      valid = false;
    }
    if (!valid) continue;

    const { error: upErr } = await admin.auth.admin.updateUserById(prof.id as string, {
      password,
      user_metadata: { ...meta, legacy_pw: null },
    });
    if (upErr) {
      console.error("[auth/login] legacy migrate", upErr.message);
      continue;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return true;
  }
  return false;
}

// ── Actions ───────────────────────────────────────────────────────

/** Where a fresh login should land: staff/admins go STRAIGHT to the dashboard
 *  (no /account flash-then-redirect), members to their account. */
async function loginDest(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string> {
  try {
    const { data } = await supabase.auth.getUser();
    const id = data.user?.id;
    const admin = createAdminClient();
    if (!id || !admin) return "/account";
    const { data: prof } = await admin.from("profiles").select("role").eq("id", id).maybeSingle();
    const role = (prof as { role?: string } | null)?.role ?? "member";
    return role && role !== "member" ? "/dashboard" : "/account";
  } catch {
    return "/account";
  }
}

export async function login(payload: LoginPayload): Promise<AuthResult> {
  const id = payload.identifier?.trim();
  if (!id) return { ok: false, error: "মোবাইল নম্বর, ইউজারনেম বা ইমেইল দিন।" };
  if (!payload.password || payload.password.length < MIN_PASSWORD) {
    return { ok: false, error: `পাসওয়ার্ড কমপক্ষে ${MIN_PASSWORD} অক্ষরের।` };
  }

  const candidates = await candidateEmails(id);
  if (candidates.length === 0) {
    return { ok: false, error: "এই তথ্য দিয়ে কোনো অ্যাকাউন্ট পাওয়া যায়নি। সাইন আপ করুন।" };
  }

  const supabase = await createClient();
  let lastError: string | undefined;
  for (const email of candidates) {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: payload.password,
    });
    if (!error) return { ok: true, message: "সফলভাবে লগইন হয়েছে।", dest: await loginDest(supabase) };
    lastError = error.message;
  }

  // Legacy fallback — accounts ported from the old admin.promisepd.com carry
  // their original bcrypt password hash in user_metadata.legacy_pw.  On the
  // first successful match we verify against it, then migrate the password
  // into Supabase Auth (and clear the legacy hash) so every later login uses
  // the normal flow above.  Runs ONLY after the normal sign-in failed, so it
  // never affects accounts that were created natively.
  const legacyOk = await tryLegacyLogin(candidates, payload.password, supabase);
  if (legacyOk) return { ok: true, message: "সফলভাবে লগইন হয়েছে।", dest: await loginDest(supabase) };

  console.error("[auth/login]", lastError);
  return { ok: false, error: "ভুল মোবাইল/ইউজারনেম/ইমেইল বা পাসওয়ার্ড।" };
}

export async function signup(payload: SignupPayload): Promise<AuthResult> {
  // Validation + account creation live in registerMember, shared with the
  // mobile app's signup endpoint, so both open the very same kind of account.
  const reg = await registerMember(payload);
  if (!reg.ok) return { ok: false, error: reg.error };

  // Sign the new member straight in so they land logged-in.
  const supabase = await createClient();
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: syntheticEmail(reg.mobile),
    password: payload.password,
  });
  if (signInErr) {
    // Account exists but auto-login hiccuped — let them log in manually.
    return { ok: true, message: "অ্যাকাউন্ট তৈরি হয়েছে। এখন লগইন করুন।" };
  }

  return { ok: true, message: "স্বাগতম! আপনার অ্যাকাউন্ট তৈরি হয়েছে।" };
}

export async function logout(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
