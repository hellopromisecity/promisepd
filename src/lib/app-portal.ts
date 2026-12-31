import "server-only";
import { isOwnerProfile, isStaff, type Role } from "@/lib/auth";
import { investorPortalFor, type InvestorPortal, type PortalProject } from "@/lib/investments";
import { checkNameEmail, writeOwnProfile } from "@/lib/member-profile";
import { createAdminClient } from "@/lib/supabase/admin";

/** What the mobile app's signed-in endpoints answer with
 *  (src/app/api/app/portal, /profile, /deposit-rates).
 *
 *  One rule: the app works out NO money figure of its own. Every balance,
 *  profit, project list and date it shows is built here by the same code that
 *  builds the website's account page, so the app, the website and the
 *  dashboard cannot show different numbers. A read that fails throws: the
 *  route answers "failed" and the app says "try again", it is never handed
 *  figures made from half the data. */

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

/** The caller, from their own profile row (the row getCurrentUser reads). */
export type AppMember = {
  name: string;
  email: string | null;
  mobile: string | null;
  role: Role;
  isOwner: boolean;
  investorRef: string | null;
};

export async function appMember(admin: Admin, userId: string): Promise<AppMember | null> {
  // investor_ref is a newer column, read around the generated types (as getInvestorRef does)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (admin.from("profiles") as any)
    .select("name, email, mobile, role, investor_ref")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as { name: string | null; email: string | null; mobile: string | null; role: string | null; investor_ref: string | null };
  const isOwner = isOwnerProfile(row);
  return {
    name: row.name ?? "",
    email: row.email ?? null,
    mobile: row.mobile ?? null,
    role: isOwner ? "admin" : ((row.role ?? "member") as Role),
    isOwner,
    investorRef: row.investor_ref ?? null,
  };
}

/** A project in the catalogue as the app receives it: what the account page
 *  draws, and no company-wide money total. */
export type AppCatalogueProject = Omit<PortalProject, "total_required" | "funded">;
export type AppPortal = Omit<InvestorPortal, "allProjects"> & { allProjects: AppCatalogueProject[] };

/** The caller's own portal, or null when the login has no customer account.
 *  A customer login gets the account linked to it, as on /account. A staff
 *  login gets the account their Investor ID or mobile points to, as on the
 *  dashboard's My Projects page. */
export async function appPortal(admin: Admin, userId: string): Promise<AppPortal | null> {
  const me = await appMember(admin, userId);
  const staff = me && isStaff(me.role) ? { ref: me.investorRef, mobile: me.mobile } : null;
  const portal = await investorPortalFor(admin, userId, staff);
  if (!portal) return null;
  return {
    uid: portal.uid,
    fid: portal.fid,
    full_name: portal.full_name,
    is_active: portal.is_active,
    is_verified: portal.is_verified,
    balance: portal.balance,
    totals: portal.totals,
    myProjects: portal.myProjects,
    allProjects: portal.allProjects.map((p) => ({
      project_id: p.project_id,
      project_name: p.project_name,
      status: p.status,
      address: p.address,
      details: p.details,
      share_price: p.share_price,
      progress: p.progress,
      start_date: p.start_date,
      end_date: p.end_date,
    })),
    transactions: portal.transactions,
  };
}

export type AppProfileResult =
  | { ok: true; name: string; email: string | null }
  | { ok: false; code: "name" | "email" | "failed" };

/** Save the caller's own name and email: the same check and the same write as
 *  the website's account page. Nothing else on the profile can be reached from
 *  here (not the role, not the login number). */
export async function appSaveProfile(
  admin: Admin,
  userId: string,
  input: { name: string; email: string },
): Promise<AppProfileResult> {
  const me = await appMember(admin, userId);
  if (!me) return { ok: false, code: "failed" };
  const checked = checkNameEmail(input, me.isOwner);
  if (!checked.ok) return { ok: false, code: checked.code };
  const failed = await writeOwnProfile(admin, userId, { name: checked.name, email: checked.email });
  if (failed) {
    console.error("[app/profile]", failed);
    return { ok: false, code: "failed" };
  }
  return { ok: true, name: checked.name, email: checked.email };
}

/** A deposit scheme's rate for the app's calculator: profit per 1,00,000 over
 *  `cycle_days` days. Only schemes whose rate is switched on. */
export type AppDepositRate = { key: string; per_lakh: number; cycle_days: number };

export async function appDepositRates(admin: Admin): Promise<AppDepositRate[]> {
  const { data, error } = await admin
    .from("deposit_profit_config")
    .select("project_key, enabled, per_lakh, cycle_days")
    .order("project_key", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as { project_key: string; enabled: boolean | null; per_lakh: number | null; cycle_days: number | null }[])
    .filter((r) => !!r.enabled && Number(r.per_lakh) > 0)
    .map((r) => ({ key: r.project_key, per_lakh: Number(r.per_lakh), cycle_days: Number(r.cycle_days) || 365 }));
}
