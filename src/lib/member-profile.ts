import "server-only";
import { isOwnerEmail } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { AUTH_EMAIL_DOMAIN, EMAIL_RE } from "@/lib/member-signup";

/** A member's own name and email: the ONE place they are checked and written.
 *
 *  Two callers, same result either way:
 *    • the website's account page   (src/app/actions/account.ts)
 *    • the mobile app's endpoint    (src/app/api/app/profile/route.ts)
 *
 *  Members cannot write their profile row themselves (migration 0037), so
 *  both go through the service client after the caller has been identified. */

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export type NameEmailCheck =
  | { ok: true; name: string; email: string | null }
  | { ok: false; code: "name" | "email"; error: string };

/** Check what a member typed for their own name and email.
 *  `isOwner`: an owner address (SUPER_ADMIN_EMAILS) is accepted from the owner
 *  only.  Anyone else typing it gets the same answer as for a mistyped email. */
export function checkNameEmail(input: { name: string; email: string }, isOwner: boolean): NameEmailCheck {
  const name = (input.name || "").trim();
  if (name.length < 2) return { ok: false, code: "name", error: "নাম দিন।" };
  let email = (input.email || "").trim();
  // never store the internal sign-in address as the member's email
  if (email.toLowerCase().endsWith(`@${AUTH_EMAIL_DOMAIN}`)) email = "";
  if (email && (!EMAIL_RE.test(email) || (!isOwner && isOwnerEmail(email)))) {
    return { ok: false, code: "email", error: "ইমেইল ঠিক নয়।" };
  }
  return { ok: true, name, email: email || null };
}

/** Write a member's own name and email to their profile and to their customer
 *  account.  `mobile` (canonical digits) is passed only when the login number
 *  changed too.  Returns the error message, or null when the profile is saved. */
export async function writeOwnProfile(
  admin: Admin,
  profileId: string,
  v: { name: string; email: string | null; mobile?: string },
): Promise<string | null> {
  const { error } = await admin
    .from("profiles")
    .update({ name: v.name, email: v.email, ...(v.mobile ? { mobile: v.mobile } : {}) })
    .eq("id", profileId);
  if (error) return error.message;

  await admin
    .from("investor_accounts")
    .update({ full_name: v.name, email: v.email, ...(v.mobile ? { phone_number: `+${v.mobile}` } : {}) })
    .eq("profile_id", profileId);
  return null;
}
