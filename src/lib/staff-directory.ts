/** Shared staff directory: merges the code-defined company roster
 *  (STAFF_ROSTER) with the login accounts (profiles) into one list,
 *  matched by canonical mobile, else by employee code (an account with no
 *  mobile that carries a roster ID is that roster person: the Staff page's
 *  rule), and computes each person's stable attendance key (`ref`).  Used by both the Staff page and the
 *  Attendance roster so they agree on who exists and how each person is
 *  keyed for hajira.
 *
 *  Pure (no server imports) so it can run in either place. */

import { STAFF_ROSTER, canonicalMobile } from "@/lib/staff-roster";

/** The minimal account shape the directory merge needs (matched by
 *  mobile).  Callers may pass richer profile rows — only these fields
 *  are read. */
export type StaffAccount = {
  id: string;
  name: string;
  mobile: string;
  employee_code: string | null;
  role?: string;
};

export type StaffDirEntry = {
  /** Stable attendance key: roster employee code, else "uid:<account id>". */
  ref: string;
  name: string;
  designation: string | null;
  district: string | null;
  /** Display code (account's employee_code wins, else the roster ID). */
  code: string;
  /** Display mobile (local 01… form preferred). */
  mobile: string;
  account: StaffAccount | null;
};

/** Employee codes are compared without case or outer spaces. */
const codeKey = (c: string | null | undefined) => (c ?? "").trim().toUpperCase();

/** The stable attendance ref for a person — the roster employee code if
 *  their mobile is on the roster, or (no mobile match) if their account
 *  carries a roster employee code; otherwise a per-account fallback.  Pass
 *  `employee_code` whenever it is known: without it an account that has no
 *  mobile gets a key of its own, apart from its roster row. */
export function refForMember(m: { id: string; mobile: string; employee_code?: string | null }): string {
  const canon = canonicalMobile(m.mobile);
  // An empty/unparseable mobile must NOT match a roster row with a blank
  // mobile — fall through to the employee code, then the per-account ref.
  const code = codeKey(m.employee_code);
  const hit =
    (canon ? STAFF_ROSTER.find((e) => canonicalMobile(e.mobile) === canon) : undefined) ??
    (code ? STAFF_ROSTER.find((e) => codeKey(e.idNo) === code) : undefined);
  return hit ? hit.idNo : `uid:${m.id}`;
}

/** Build the unified, de-duplicated directory.  Roster first (in sheet
 *  order), then any accounts that aren't on the roster.  `removedIds`
 *  (upper-cased employee codes an admin removed from the Staff page —
 *  see staff-roster-removed.ts) drops those roster rows. */
export function buildStaffDirectory(accounts: StaffAccount[], removedIds: Set<string> = new Set()): StaffDirEntry[] {
  const byMobile = new Map<string, StaffAccount>();
  for (const a of accounts) {
    const c = canonicalMobile(a.mobile);
    if (c) byMobile.set(c, a); // skip blank mobiles so they can't collide on ""
  }

  // Accounts that match a roster row by mobile are settled first; an account
  // is then matched by employee code only if no mobile claimed it, so one
  // account can never sit on two roster rows.
  const byMobileIds = new Set<string>();
  for (const e of STAFF_ROSTER) { const a = byMobile.get(canonicalMobile(e.mobile)); if (a) byMobileIds.add(a.id); }
  const byCode = new Map<string, StaffAccount>();
  for (const a of accounts) {
    const k = codeKey(a.employee_code);
    if (k && !byMobileIds.has(a.id) && !byCode.has(k)) byCode.set(k, a);
  }

  const seen = new Set<string>();
  const out: StaffDirEntry[] = [];

  // De-dupe the hand-maintained roster by canonical mobile (no DB-style
  // uniqueness guard on the code list), keeping the first occurrence.
  const matchedAccounts = new Set<string>();
  for (const e of STAFF_ROSTER) {
    if (removedIds.has(e.idNo.trim().toUpperCase())) continue; // removed from the Staff page
    const canon = canonicalMobile(e.mobile) || e.idNo;
    if (seen.has(canon)) continue;
    seen.add(canon);
    const account = byMobile.get(canonicalMobile(e.mobile)) ?? byCode.get(codeKey(e.idNo)) ?? null;
    if (account) matchedAccounts.add(account.id);
    out.push({
      ref: e.idNo,
      name: account?.name || e.name,
      designation: e.title,
      district: e.district,
      code: account?.employee_code || e.idNo,
      mobile: e.mobile || account?.mobile || "",
      account,
    });
  }

  for (const a of accounts) {
    if (matchedAccounts.has(a.id)) continue;
    out.push({
      ref: refForMember(a),
      name: a.name,
      designation: null,
      district: null,
      code: a.employee_code || "",
      mobile: a.mobile,
      account: a,
    });
  }

  return out;
}
