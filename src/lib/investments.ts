/** Investment-platform data layer (ported from the legacy admin).
 *
 *  All reads go through the service-role client (getAdmin) — these tables
 *  are RLS service-role-only, exactly like the rest of the dashboard.
 *  Types mirror the tables created in migration 0019. */

import { cache } from "react";
import { getAdmin } from "@/lib/admin-guard";
import { getProfitConfig, profitByCustomer } from "@/lib/deposit-profit";
import { liveRemaining } from "@/lib/hub";

export type InvestorBalance = {
  total_investment: number;
  total_profit: number;
  total_withdrawn: number;
  total_balance: number;
};

export type InvestorAccount = {
  uid: string;
  profile_id: string | null;
  fid: string | null;
  full_name: string;
  phone_number: string;
  email: string | null;
  language: string;
  is_verified: boolean;
  is_active: boolean;
  /** Manually marked "withdrawn" (migration 0032) — the customer took their
   *  money out / left. A red row in All Customers; never computed. */
  withdrawn_at?: string | null;
  balance: InvestorBalance | null;
  last_login: string | null;
  created_at: string;
  updated_at: string;
};

export type InvestmentProject = {
  project_id: string;
  project_name: string;
  status: string;
  project_address: string | null;
  project_details: string | null;
  total_amount_required: number | null;
  per_user_share_amount: number | null;
  hide_total_amount: boolean;
  hide_share_price: boolean;
  current_funded_amount: number;
  project_progress: number;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
};

export type InvestmentType = {
  name: string;
  operator: "+" | "-";
  classification: string;
  is_editable: boolean;
  is_active: boolean;
  sort_order: number;
};

export type InvestorTransaction = {
  transaction_id: string;
  rashid_number: string | null;
  uid: string;
  project_id: string | null;
  date: string;
  amount: number;
  type: string;
  description: string | null;
  created_at: string;
  /** Cash / Bank / Bkash / Nagad / Rocket (migration 0034; absent before it). */
  payment_method?: string | null;
  /** Who recorded the entry (migration 0034; backfilled from the audit log). */
  created_by_name?: string | null;
};

export type UnsubscribeRequest = {
  id: string;
  uid: string;
  project_id: string;
  status: string;
  requested_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  admin_notes: string | null;
};

export const emptyBalance: InvestorBalance = {
  total_investment: 0,
  total_profit: 0,
  total_withdrawn: 0,
  total_balance: 0,
};

export function bal(b: InvestorBalance | null | undefined): InvestorBalance {
  return { ...emptyBalance, ...(b ?? {}) };
}

/** ৳ with thousands grouping (matches the rest of the dashboard). */
export function taka(n: number | null | undefined): string {
  return `৳${Math.round(Number(n) || 0).toLocaleString("en-US")}`;
}

/** Local-friendly short date (e.g. 10 Sep 2025). */
export function fmtDate(d: string | null | undefined): string {
  if (!d) return "—";
  const s = d.includes("T") ? d : `${d}T00:00:00`;
  const t = new Date(s);
  return Number.isNaN(t.getTime())
    ? "—"
    : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// ── Readers ────────────────────────────────────────────────────────
type Admin = NonNullable<ReturnType<typeof getAdmin>>;

// The four list readers below are read ONCE per page render (v3.0.3): the
// dashboard home asks for each list itself and again through the All-Customers
// directory, so every list used to be fetched twice. Each caller still gets
// its own array, so sorting or filtering one list never touches another's.
const investorsOnce = cache(async (admin: Admin): Promise<InvestorAccount[]> => {
  const { data } = await admin
    .from("investor_accounts")
    .select("*")
    .order("created_at", { ascending: true });
  return (data ?? []) as InvestorAccount[];
});
export async function listInvestors(admin: Admin): Promise<InvestorAccount[]> {
  return [...(await investorsOnce(admin))];
}

const projectsOnce = cache(async (admin: Admin): Promise<InvestmentProject[]> => {
  const { data } = await admin
    .from("investment_projects")
    .select("*")
    .order("created_at", { ascending: true });
  return (data ?? []) as InvestmentProject[];
});
export async function listProjects(admin: Admin): Promise<InvestmentProject[]> {
  return [...(await projectsOnce(admin))];
}

/** Normalise a project name for cross-system matching (drops "(1200sft)" etc.
 *  and punctuation) — mirrors the All-Customers merge so the same projects line
 *  up. `appProjToHubName` folds the app's verbose names ("Investment (Special
 *  Deposit)", "…Group-A") onto the book's short names. */
const normProjectName = (s: string | null | undefined) => (s || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");
function appProjToHubName(appName: string): string {
  const g = appName.match(/investment\s*\(([^)]*)\)\s*group[\s-]*([ab])/i);
  if (g) return `${g[1].trim()} ${g[2].toUpperCase()}`;
  const i = appName.match(/investment\s*\(([^)]*)\)/i);
  if (i) return i[1].trim();
  return appName;
}
/** The normalised key a Projectify (book) project name maps to. */
export function hubNameKey(name: string): string { return normProjectName(name); }
/** The normalised hub key an app project folds onto. */
export function appProjectHubKey(p: InvestmentProject): string { return normProjectName(appProjToHubName(p.project_name)); }
/** Find the app InvestmentProject that a book (hub) project maps to, by name —
 *  so Projectify can show & edit the SAME rich metadata the PWA reads. */
export function matchHubProject(projects: InvestmentProject[], hubName: string): InvestmentProject | null {
  const want = normProjectName(hubName);
  return projects.find((p) => appProjectHubKey(p) === want || normProjectName(p.project_name) === want) ?? null;
}

const typesOnce = cache(async (admin: Admin): Promise<InvestmentType[]> => {
  const { data } = await admin
    .from("investment_types")
    .select("*")
    .order("sort_order", { ascending: true });
  return (data ?? []) as InvestmentType[];
});
export async function listTypes(admin: Admin): Promise<InvestmentType[]> {
  return [...(await typesOnce(admin))];
}

/** Every matching row of investor_transactions, not only the first 1,000.
 *  The server gives at most 1,000 rows per read, so a plain select silently
 *  drops the rest: the table had 3,028 rows on 2026-12-31 and Fuzala Tower
 *  alone 1,120. Pages in transaction_id order, which is unique, so no row is
 *  skipped or read twice. Like the full read below, it stops at a failed page. */
async function everyTxnRow<T>(admin: Admin, columns: string, projectId?: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    let q = admin.from("investor_transactions").select(columns);
    if (projectId) q = q.eq("project_id", projectId);
    const { data, error } = await q.order("transaction_id", { ascending: true }).range(from, from + 999);
    if (error || !data?.length) break;
    out.push(...(data as unknown as T[]));
    if (data.length < 1000) break;
  }
  return out;
}

/** How many transactions use each type: the "Used" column on the Types page. */
export async function typeUsage(admin: Admin): Promise<Map<string, number>> {
  const usage = new Map<string, number>();
  for (const r of await everyTxnRow<{ type: string }>(admin, "type")) usage.set(r.type, (usage.get(r.type) ?? 0) + 1);
  return usage;
}

export async function listTransactions(admin: Admin, limit?: number): Promise<InvestorTransaction[]> {
  return [...(await transactionsOnce(admin, limit ?? 0))];
}
const transactionsOnce = cache(async (admin: Admin, limit: number): Promise<InvestorTransaction[]> => {
  if (limit) {
    const { data } = await admin
      .from("investor_transactions")
      .select("*")
      .order("date", { ascending: false })
      .limit(limit);
    return (data ?? []) as InvestorTransaction[];
  }
  // No limit → fetch ALL rows. PostgREST returns at most ~1000 per request,
  // so page through with range() until a short page comes back.
  const out: InvestorTransaction[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("investor_transactions")
      .select("*")
      .order("date", { ascending: false })
      .range(from, from + 999);
    if (error || !data?.length) break;
    out.push(...(data as InvestorTransaction[]));
    if (data.length < 1000) break;
  }
  return out;
});

export async function listUnsubscribe(admin: Admin): Promise<UnsubscribeRequest[]> {
  const { data } = await admin
    .from("investor_unsubscribe_requests")
    .select("*")
    .order("requested_at", { ascending: false });
  return (data ?? []) as UnsubscribeRequest[];
}

const PROFIT_TYPE_NAMES = new Set(["profit", "profit_share"]);

/** Per-project { investors, raised } for the projects list cards.
 *  investors = membership rows; raised = the real money paid in (sum of every
 *  member's "+" non-profit transactions tagged to the project — same rule the
 *  investor portal uses, so it never relies on the stale total_paid cache). */
export async function projectStats(admin: Admin): Promise<Map<string, { investors: number; raised: number }>> {
  const [memRes, txs, types] = await Promise.all([
    admin.from("investments").select("project_id, uid"),
    listTransactions(admin),
    listTypes(admin),
  ]);
  const op = new Map(types.map((t) => [t.name, t.operator]));
  const out = new Map<string, { investors: number; raised: number }>();
  const ensure = (id: string) => {
    let v = out.get(id);
    if (!v) { v = { investors: 0, raised: 0 }; out.set(id, v); }
    return v;
  };
  for (const m of (memRes.data ?? []) as { project_id: string; uid: string }[]) ensure(m.project_id).investors++;
  for (const t of txs) {
    if (!t.project_id) continue;
    const ty = String(t.type);
    if (PROFIT_TYPE_NAMES.has(ty) || (op.get(ty) ?? "+") !== "+") continue;
    ensure(t.project_id).raised += Number(t.amount) || 0;
  }
  return out;
}

export type ProjectMember = {
  uid: string;
  name: string;
  phone: string;
  custom_share_price: number | null;
  discount: number;
  start_date: string | null;
  end_date: string | null;
  paid: number; // this member's "+" non-profit transactions for THIS project
};

/** One project + its investor memberships (with names/phones and real paid). */
export async function projectWithInvestors(
  admin: Admin,
  projectId: string,
): Promise<{ project: InvestmentProject; members: ProjectMember[] } | null> {
  const { data: project } = await admin.from("investment_projects").select("*").eq("project_id", projectId).maybeSingle();
  if (!project) return null;

  const [memRes, txRows, types] = await Promise.all([
    admin.from("investments").select("uid, custom_share_price, discount, user_specific_start_date, user_specific_end_date").eq("project_id", projectId),
    everyTxnRow<{ uid: string; type: string; amount: number }>(admin, "uid, type, amount", projectId),
    listTypes(admin),
  ]);
  const op = new Map(types.map((t) => [t.name, t.operator]));

  const memberships = (memRes.data ?? []) as {
    uid: string; custom_share_price: number | null; discount: number;
    user_specific_start_date: string | null; user_specific_end_date: string | null;
  }[];
  const uids = [...new Set(memberships.map((m) => m.uid))];
  const nameMap = new Map<string, { name: string; phone: string }>();
  if (uids.length) {
    const { data: accs } = await admin.from("investor_accounts").select("uid, full_name, phone_number").in("uid", uids);
    for (const a of (accs ?? []) as { uid: string; full_name: string; phone_number: string }[]) {
      nameMap.set(a.uid, { name: a.full_name, phone: a.phone_number });
    }
  }
  const paidByUid = new Map<string, number>();
  for (const t of txRows) {
    const ty = String(t.type);
    if (PROFIT_TYPE_NAMES.has(ty) || (op.get(ty) ?? "+") !== "+") continue;
    paidByUid.set(t.uid, (paidByUid.get(t.uid) ?? 0) + (Number(t.amount) || 0));
  }

  const members: ProjectMember[] = memberships
    .map((m) => ({
      uid: m.uid,
      name: nameMap.get(m.uid)?.name ?? m.uid,
      phone: nameMap.get(m.uid)?.phone ?? "",
      custom_share_price: m.custom_share_price,
      discount: Number(m.discount) || 0,
      start_date: m.user_specific_start_date,
      end_date: m.user_specific_end_date,
      paid: paidByUid.get(m.uid) ?? 0,
    }))
    .sort((a, b) => b.paid - a.paid);

  return { project: project as InvestmentProject, members };
}

// ── Investor self-service portal (/account) ───────────────────────
export type PortalMyProject = {
  project_id: string;
  project_name: string;
  status: string;
  invested: number; // sum of the member's non-profit "+" transactions for this project
  /** Deposit schemes only: THIS cycle's accrued dividend from the profit
   *  engine (the same figure the scheme page and All Customers show).
   *  Real-estate projects never carry profit — always 0 there. */
  profit: number;
  withdrawn: number; // the member's "−" transactions on this project
  /** What's actually left = invested + recorded dividend + accrued profit
   *  − withdrawn (past credited dividends count here, not in `profit`). */
  balance: number;
  is_deposit: boolean; // profit is only a concept on deposit schemes
  /** The target to pay: the file's selling price when the dashboard has one
   *  (the same figure as `price`), else the custom share price, else the
   *  project's share price. */
  goal: number;
  progress: number; // 0–100
  /** The dashboard's own three figures for the member's file in this project,
   *  as the project page lists them: T. Selling Price (the total price the
   *  office typed on the file, for all its shares), T. Paid (paid in minus
   *  anything returned) and T. Due (price − T. Paid, never below 0).
   *  A deposit scheme carries none of the three (all null): it is savings,
   *  it has no price and owes nothing, and its money shows as the balance.
   *  On a real-estate holding `price` and `due` are null when the file has
   *  no price yet or the member has no file in the project. */
  price: number | null;
  paid: number | null;
  due: number | null;
  /** With a file in the project's khata (`own_dates`): that file's joining
   *  date and last date to pay, the same two the dashboard shows. Without
   *  one: the membership's dates, else the project's period. */
  start_date: string | null;
  end_date: string | null;
  own_dates: boolean;
};
export type PortalProject = {
  project_id: string;
  project_name: string;
  status: string;
  address: string | null;
  details: string | null;
  share_price: number | null;
  total_required: number | null;
  funded: number;
  progress: number;
  start_date: string | null;
  end_date: string | null;
};
export type PortalTxn = {
  transaction_id: string;
  type: string;
  operator: string; // "+" | "-"
  amount: number;
  date: string; // ISO (with time)
  project_id: string | null; // matches PortalMyProject.project_id
  project_name: string | null;
  rashid_number: string | null;
  description: string | null;
};
export type InvestorPortal = {
  uid: string;
  fid: string | null;
  full_name: string;
  is_active: boolean;
  is_verified: boolean;
  balance: InvestorBalance;
  /** Price, paid and due over the member's running REAL-ESTATE holdings
   *  (deposit schemes are savings: no price, no due, and their money is not
   *  in `paid` here; the owner's rule, 2026-12-31). `paid` is net of returned
   *  money, as on the project pages. `price` and `due` are null when no
   *  running holding has a selling price. */
  totals: { price: number | null; paid: number; due: number | null };
  /** Only the holdings the member still has money in (see isRunningHolding). */
  myProjects: PortalMyProject[];
  allProjects: PortalProject[];
  transactions: PortalTxn[];
};

const PROFIT_TYPES = new Set(["profit", "profit_share"]);

/** One file of a member in a project's khata, reduced to its two dates. */
export type MemberFileDates = { project_name: string; joining: string | null; last: string | null };

/** A stored day ("2023-07-24"), or null for an empty or mistyped one, so a
 *  year like 0028 never reaches the customer. */
export function fileDay(v: unknown): string | null {
  const s = typeof v === "string" ? v.slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const y = Number(s.slice(0, 4));
  return y >= 2000 && y <= 2100 ? s : null;
}

/** A holding the member still has money in. A project they have left
 *  (everything withdrawn or moved out: balance 0) or never paid into is
 *  history: its entries stay in the transactions list, but it is not listed
 *  under My Projects. */
export function isRunningHolding(p: { balance: number }): boolean {
  return Math.round(p.balance) > 0;
}

/** The dates a member sees on a holding. Their own file in the project's
 *  khata decides: its joining date and last date to pay, as the dashboard
 *  shows them (several files: the earliest joining, the latest last date).
 *  The project's period (Investments → Projects) says when the PROJECT runs,
 *  not when this member joined, so it is only the fallback for a holding
 *  that has no file. */
export function holdingDates(
  appProjectName: string,
  files: MemberFileDates[],
  fallback: { start: string | null; end: string | null },
): { start_date: string | null; end_date: string | null; own_dates: boolean } {
  const keys = [normProjectName(appProjToHubName(appProjectName)), normProjectName(appProjectName)];
  const mine = files.filter((f) => keys.includes(normProjectName(f.project_name)));
  if (mine.length === 0) return { start_date: fallback.start, end_date: fallback.end, own_dates: false };
  const joined = mine.map((f) => f.joining).filter((d): d is string => !!d).sort();
  const last = mine.map((f) => f.last).filter((d): d is string => !!d).sort();
  return { start_date: joined[0] ?? null, end_date: last[last.length - 1] ?? null, own_dates: true };
}

/** An app user's account totals, summed from their OWN transactions the same
 *  way the PWA shows per-project figures — NOT the stored `balance` JSON, which
 *  is a stale denormalised cache that omits whole payment types and badly
 *  understates what was actually invested. Invested = the member's "+" non-profit
 *  credits, Profit = profit credits, Withdrawn = "−" debits — all project-tagged,
 *  matching buildPortal so the dashboard reconciles with the app. */
export function investorTotals(
  txns: { type: string; operator: string; amount: number; project_id: string | null }[],
): InvestorBalance {
  let invested = 0, profit = 0, withdrawn = 0;
  for (const t of txns) {
    if (!t.project_id) continue;
    const amt = Number(t.amount) || 0;
    if (PROFIT_TYPES.has(t.type)) profit += amt;
    else if (t.operator === "+") invested += amt;
    else if (t.operator === "-") withdrawn += amt;
  }
  return { total_investment: invested, total_profit: profit, total_withdrawn: withdrawn, total_balance: invested + profit - withdrawn };
}

/** Same as investorTotals, but broken down per project_id — so the unified
 *  All-Customers view can show an app member's investment as one row PER
 *  project (matching how the app itself presents it). */
export function investorProjectTotals(
  txns: { type: string; operator: string; amount: number; project_id: string | null }[],
): Map<string, { invested: number; profit: number; withdrawn: number; balance: number }> {
  const m = new Map<string, { invested: number; profit: number; withdrawn: number; balance: number }>();
  for (const t of txns) {
    if (!t.project_id) continue;
    const cur = m.get(t.project_id) ?? { invested: 0, profit: 0, withdrawn: 0, balance: 0 };
    const amt = Number(t.amount) || 0;
    if (PROFIT_TYPES.has(t.type)) cur.profit += amt;
    else if (t.operator === "+") cur.invested += amt;
    else if (t.operator === "-") cur.withdrawn += amt;
    cur.balance = cur.invested + cur.profit - cur.withdrawn;
    m.set(t.project_id, cur);
  }
  return m;
}

/** Everything a logged-in investor may see about THEMSELVES, fetched by
 *  their profile id (the auth user id).  Returns null if this member isn't
 *  a ported investor.  Service-role read, but scoped strictly to the one
 *  profile_id passed in — a member can only ever load their own data. */
const ACC_COLS = "uid, fid, full_name, is_active, is_verified, balance";
type InvestorAcc = { uid: string; fid: string | null; full_name: string | null; is_active: boolean; is_verified: boolean; balance: unknown };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Resolve an investor account by its File ID (fid) / UID, or — failing that
 *  — by mobile (investor_accounts.phone_number is stored as "+"+mobile). */
async function resolveInvestorAccount(admin: Admin, ref: string | null, mobile: string | null, strict = false): Promise<InvestorAcc | null> {
  const need = (res: { error: { code?: string; message: string } | null }) => {
    if (strict && readFailed(res.error)) throw new Error(res.error!.message);
  };
  const r = (ref ?? "").trim();
  if (r) {
    const byFid = await admin.from("investor_accounts").select(ACC_COLS).eq("fid", r).maybeSingle();
    need(byFid);
    if (byFid.data) return byFid.data as InvestorAcc;
    if (UUID_RE.test(r)) {
      const byUid = await admin.from("investor_accounts").select(ACC_COLS).eq("uid", r).maybeSingle();
      need(byUid);
      if (byUid.data) return byUid.data as InvestorAcc;
    }
  }
  const m = (mobile ?? "").replace(/\D/g, "");
  if (m) {
    const byPhone = await admin.from("investor_accounts").select(ACC_COLS).eq("phone_number", "+" + m).maybeSingle();
    need(byPhone);
    if (byPhone.data) return byPhone.data as InvestorAcc;
  }
  return null;
}

/** A lookup that really failed. "More than one row" (PGRST116) is not a
 *  failure here: the pages above read it as "no account", and so does the app. */
function readFailed(error: { code?: string } | null): boolean {
  return !!error && error.code !== "PGRST116";
}

/** One person's portal: the ONE loader behind the website's account page, the
 *  dashboard's My Projects page and the mobile app's endpoint, so the three
 *  cannot show different figures.
 *  `staff`: for a staff login pass their Investor ID link and mobile, the two
 *  things My Projects looks them up by; for a customer login pass null and the
 *  account linked to the login is used.
 *  Returns null when the person has no customer account. THROWS when a read
 *  fails: the page then shows "try again" and the app hears "failed", and
 *  nobody is shown figures built from half the data. */
export async function investorPortalFor(
  admin: Admin,
  profileId: string,
  staff: { ref: string | null; mobile: string | null } | null,
): Promise<InvestorPortal | null> {
  if (staff) {
    const acc = await resolveInvestorAccount(admin, staff.ref, staff.mobile, true);
    return acc ? buildPortal(admin, acc) : null;
  }
  const res = await admin.from("investor_accounts").select(ACC_COLS).eq("profile_id", profileId).maybeSingle();
  if (readFailed(res.error)) throw new Error(res.error!.message);
  return res.data ? buildPortal(admin, res.data as InvestorAcc) : null;
}

export async function investorPortalData(profileId: string): Promise<InvestorPortal | null> {
  const admin = getAdmin();
  if (!admin) return null;
  return investorPortalFor(admin, profileId, null);
}

/** Same portal, resolved for a STAFF member who is ALSO an investor — matched
 *  by their stored Investor ID (fid/uid) or by mobile. Powers "My Projects". */
export async function investorPortalForRef(ref: string | null, mobile: string | null): Promise<InvestorPortal | null> {
  const admin = getAdmin();
  if (!admin) return null;
  return investorPortalFor(admin, "", { ref, mobile });
}

/** Light existence check — does this person have a linked investor account?
 *  Used to decide whether to show the "My Projects" nav item. */
export async function hasLinkedInvestor(ref: string | null, mobile: string | null): Promise<boolean> {
  const admin = getAdmin();
  if (!admin) return false;
  return !!(await resolveInvestorAccount(admin, ref, mobile));
}

/** This member's stored Investor-ID link (profiles.investor_ref), cached per
 *  request so the layout + the My Projects page share one read. `investor_ref`
 *  is a new column, so we read it around the generated types. */
export const getInvestorRef = cache(async (profileId: string): Promise<string | null> => {
  const admin = getAdmin();
  if (!admin || !profileId) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (admin.from("profiles") as any).select("investor_ref").eq("id", profileId).maybeSingle();
  return (data?.investor_ref as string | null) ?? null;
});

async function buildPortal(admin: Admin, acc: InvestorAcc): Promise<InvestorPortal> {
  const uid = acc.uid;
  // A read that fails stops the build instead of counting as "no rows": a
  // balance is never made from half the data. (Before v3.1.1 a failed read of
  // the entries would have shown a customer with lakhs a balance near zero.)
  const need = (r: { error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
  };

  const [invRes, txRes, projRes, typeRes] = await Promise.all([
    admin
      .from("investments")
      .select("project_id, custom_share_price, user_specific_start_date, user_specific_end_date")
      .eq("uid", uid),
    admin
      .from("investor_transactions")
      .select("transaction_id, type, amount, date, project_id, rashid_number, description")
      .eq("uid", uid)
      .order("date", { ascending: false }),
    admin
      .from("investment_projects")
      .select("project_id, project_name, status, project_address, project_details, per_user_share_amount, total_amount_required, current_funded_amount, project_progress, start_date, end_date, hide_total_amount, hide_share_price"),
    admin.from("investment_types").select("name, operator"),
  ]);
  for (const r of [invRes, txRes, projRes, typeRes]) need(r);

  type ProjRow = {
    project_id: string;
    project_name: string;
    status: string;
    project_address: string | null;
    project_details: string | null;
    per_user_share_amount: number | null;
    total_amount_required: number | null;
    current_funded_amount: number | null;
    project_progress: number | null;
    start_date: string | null;
    end_date: string | null;
    hide_total_amount: boolean | null;
    hide_share_price: boolean | null;
  };
  const projects = (projRes.data ?? []) as ProjRow[];
  const byId = new Map(projects.map((p) => [p.project_id, p]));
  const op = new Map(((typeRes.data ?? []) as { name: string; operator: string }[]).map((t) => [t.name, t.operator]));

  const txRows = (txRes.data ?? []) as Record<string, unknown>[];

  // Per-project "Invested" is summed from the member's OWN transactions,
  // grouped by project — exactly like the legacy admin app. We deliberately
  // do NOT use the stored investments.total_paid column: in the ported data
  // it's a stale denormalised cache that omits whole payment types (e.g. a
  // member's "Land Share" payments), so it can badly understate what was
  // actually paid into a project.
  const investedByProject = new Map<string, number>();
  const profitTxnsByProject = new Map<string, number>();
  const withdrawnByProject = new Map<string, number>();
  for (const t of txRows) {
    if (!t.project_id) continue;
    const k = String(t.project_id);
    const amt = Number(t.amount) || 0;
    const ty = String(t.type);
    if (PROFIT_TYPES.has(ty)) {
      profitTxnsByProject.set(k, (profitTxnsByProject.get(k) ?? 0) + amt);
    } else if ((op.get(ty) ?? "+") === "+") {
      investedByProject.set(k, (investedByProject.get(k) ?? 0) + amt);
    } else {
      withdrawnByProject.set(k, (withdrawnByProject.get(k) ?? 0) + amt);
    }
  }

  // Profit is a DEPOSIT-SCHEME concept only (Mudaraba dividend) — real-estate
  // shares never earn a "মুনাফা" line. For each deposit scheme the member is
  // in, the profit shown is THIS cycle's accrued dividend from the profit
  // engine — the same figure the scheme page and All Customers show. Past
  // credited dividends (the book row's dividend column) are not re-labelled
  // as profit; they sit inside the balance only.
  const isDepositName = (name: string) => /deposit/i.test(name);
  const foldProj = (s: string) => s.toLowerCase().replace(/investment|group/g, "").replace(/[^a-z0-9]+/g, "");
  const bookAccByFold = new Map<string, number>(); // engine accrued (the "Profit" figure)
  // of that profit, the part the khata has not written down yet. Balances add
  // this part only: a written profit row is already in the recorded dividends
  const bookOpenByFold = new Map<string, number>();
  const bookDivByFold = new Map<string, number>(); // recorded dividend (balance component only)
  const memberFiles: MemberFileDates[] = []; // this member's live files, for the dates on each holding
  // ...and the money of their live real-estate files, as the dashboard counts it
  const memberMoney: { id: string; project_name: string; price: number; paid: number; due: number | null }[] = [];
  {
    const hubRes = await admin
      .from("hub_customers")
      .select("id, project_key, project_name, project_type, dividend, deleted_at, joining_date, bio, total_price, total_paid, withdrawn")
      .eq("investor_uid", uid);
    need(hubRes);
    const hubRows = hubRes.data;
    type HubDep = { id: string; project_key: string; project_name: string; project_type: string; dividend: number | null; deleted_at: string | null };
    for (const r of (hubRows ?? []) as (HubDep & { joining_date: string | null; bio: Record<string, unknown> | null; total_price: number | null; total_paid: number | null; withdrawn: number | null })[]) {
      if (r.deleted_at) continue;
      memberFiles.push({ project_name: r.project_name, joining: fileDay(r.joining_date), last: fileDay(r.bio?.expiry_date) });
      if (r.project_type === "deposit") continue;
      const price = Number(r.total_price) || 0, paid = Number(r.total_paid) || 0;
      const back = Number(r.withdrawn) || 0; // returned to the member on this file
      // paid: the project page's T. Paid, what the member has in the file now
      memberMoney.push({ id: r.id, project_name: r.project_name, price, paid: paid - back, due: price > 0 ? Math.max(0, liveRemaining(price, paid, back)) : null });
    }
    const deps = ((hubRows ?? []) as HubDep[]).filter((r) => r.project_type === "deposit" && !r.deleted_at);
    for (const r of deps) {
      let accrued = 0, open = 0;
      // a scheme without a rate set comes back switched off: no accrued figure.
      // `true`: a failed read of the rate or of the file's entries is an error
      const cfg = await getProfitConfig(r.project_key, true);
      if (cfg.enabled) {
        const p = (await profitByCustomer([r.id], cfg, true)).get(r.id);
        accrued = p?.accrued ?? 0;
        open = p?.open ?? 0;
      }
      const k = foldProj(r.project_name);
      bookAccByFold.set(k, (bookAccByFold.get(k) ?? 0) + accrued);
      bookOpenByFold.set(k, (bookOpenByFold.get(k) ?? 0) + open);
      bookDivByFold.set(k, (bookDivByFold.get(k) ?? 0) + (Number(r.dividend) || 0));
    }
  }

  let totBookDiv = 0; // recorded dividends folded into balances below
  let totProfitOpen = 0; // profit that balances add: the part not yet written in the khata
  // every membership, the ones the member has left included: the totals below
  // are taken over all of them, the app lists only the running ones
  const allMine: PortalMyProject[] = ((invRes.data ?? []) as Record<string, unknown>[]).map((v) => {
    const pid = String(v.project_id);
    const proj = byId.get(pid);
    const name = proj?.project_name ?? pid;
    const isDep = isDepositName(name);
    const invested = investedByProject.get(pid) ?? 0;
    const fold = foldProj(name);
    const profit = isDep ? bookAccByFold.get(fold) ?? profitTxnsByProject.get(pid) ?? 0 : 0;
    const linked = isDep && bookAccByFold.has(fold); // the member has a file in this scheme's khata
    const bookDiv = linked ? bookDivByFold.get(fold) ?? 0 : 0;
    totBookDiv += bookDiv;
    const profitOpen = linked ? bookOpenByFold.get(fold) ?? 0 : profit;
    totProfitOpen += profitOpen;
    const withdrawn = withdrawnByProject.get(pid) ?? 0;
    const goal = Number(v.custom_share_price) || Number(proj?.per_user_share_amount) || 0;
    const progress = goal > 0 ? Math.min(100, Math.round((invested / goal) * 100)) : 0;
    return {
      project_id: pid,
      project_name: name,
      status: proj?.status ?? "—",
      invested,
      profit,
      withdrawn,
      balance: invested + profitOpen + bookDiv - withdrawn,
      is_deposit: isDep,
      goal,
      progress,
      price: null,
      paid: isDep ? null : invested - withdrawn,
      due: null,
      ...holdingDates(name, memberFiles, {
        start: (v.user_specific_start_date as string | null) ?? proj?.start_date ?? null,
        end: (v.user_specific_end_date as string | null) ?? proj?.end_date ?? null,
      }),
    };
  });

  // Price, paid and due of each real-estate holding: the dashboard's own
  // figures from the member's file in that project. A file is counted on one
  // holding only (two app projects can share one dashboard project), and a
  // running holding takes it before one the member has left.
  const claimed = new Set<string>();
  for (const p of [...allMine].sort((a, b) => Number(isRunningHolding(b)) - Number(isRunningHolding(a)))) {
    if (p.is_deposit) continue;
    const keys = [normProjectName(appProjToHubName(p.project_name)), normProjectName(p.project_name)];
    const mine = memberMoney.filter((f) => !claimed.has(f.id) && keys.includes(normProjectName(f.project_name)));
    if (mine.length === 0) continue;
    for (const f of mine) claimed.add(f.id);
    p.paid = mine.reduce((s, f) => s + f.paid, 0);
    const priced = mine.filter((f) => f.price > 0);
    if (priced.length === 0) continue;
    p.price = priced.reduce((s, f) => s + f.price, 0);
    p.due = priced.reduce((s, f) => s + (f.due ?? 0), 0);
    // the target IS the selling price once the dashboard has one, and the
    // progress is counted on the money still in the file (returned money
    // does not fill the bar)
    p.goal = p.price;
    p.progress = Math.max(0, Math.min(100, Math.round((p.paid / p.goal) * 100)));
  }
  const running = allMine.filter(isRunningHolding);
  const estate = running.filter((p) => !p.is_deposit);
  const pricedEstate = estate.filter((p) => p.price != null);
  const totals = {
    price: pricedEstate.length ? pricedEstate.reduce((s, p) => s + (p.price ?? 0), 0) : null,
    paid: estate.reduce((s, p) => s + (p.paid ?? 0), 0),
    due: pricedEstate.length ? pricedEstate.reduce((s, p) => s + (p.due ?? 0), 0) : null,
  };

  // Header totals — summed from the ledger + the deposit profits above, NOT
  // the stored `balance` JSON (a stale import that carried phantom profit,
  // e.g. real-estate accounts showing lakhs of "মুনাফা" they never had).
  let totInvested = 0, totWithdrawn = 0;
  for (const v of investedByProject.values()) totInvested += v;
  for (const v of withdrawnByProject.values()) totWithdrawn += v;
  const totProfit = allMine.reduce((s, p) => s + p.profit, 0);
  const ledgerBalance: InvestorBalance = {
    total_investment: totInvested,
    total_profit: totProfit,
    total_withdrawn: totWithdrawn,
    // recorded dividends stay part of the money even though the profit
    // label only announces this cycle's accrued figure
    total_balance: totInvested + totProfitOpen + totBookDiv - totWithdrawn,
  };

  const allProjects: PortalProject[] = projects.map((p) => ({
    project_id: p.project_id,
    project_name: p.project_name,
    status: p.status,
    address: p.project_address,
    details: p.project_details,
    // the two "hide" ticks on the project (Investments → Projects) are obeyed
    // here, so no screen and no app can receive a figure the office has hidden
    share_price: p.hide_share_price ? null : p.per_user_share_amount,
    total_required: p.hide_total_amount ? null : p.total_amount_required,
    funded: p.hide_total_amount ? 0 : Number(p.current_funded_amount) || 0,
    progress: Math.min(100, Math.round(Number(p.project_progress) || 0)),
    start_date: p.start_date,
    end_date: p.end_date,
  }));

  const transactions: PortalTxn[] = txRows.map((t) => ({
    transaction_id: String(t.transaction_id),
    type: String(t.type),
    operator: op.get(String(t.type)) ?? "+",
    amount: Number(t.amount) || 0,
    date: String(t.date),
    project_id: t.project_id ? String(t.project_id) : null,
    project_name: t.project_id ? byId.get(String(t.project_id))?.project_name ?? null : null,
    rashid_number: (t.rashid_number as string | null) ?? null,
    description: (t.description as string | null) ?? null,
  }));

  return {
    uid,
    fid: (acc.fid as string | null) ?? null,
    full_name: acc.full_name ?? "",
    is_active: acc.is_active,
    is_verified: acc.is_verified,
    balance: ledgerBalance,
    totals,
    myProjects: running,
    allProjects,
    transactions,
  };
}

/** uid -> investor name, and project_id -> project name (for joins in lists). */
export async function nameMaps(admin: Admin): Promise<{
  investorName: Map<string, string>;
  investorPhone: Map<string, string>;
  projectName: Map<string, string>;
}> {
  const [inv, proj] = await Promise.all([
    admin.from("investor_accounts").select("uid, full_name, phone_number"),
    admin.from("investment_projects").select("project_id, project_name"),
  ]);
  const investorName = new Map<string, string>();
  const investorPhone = new Map<string, string>();
  for (const r of (inv.data ?? []) as { uid: string; full_name: string; phone_number: string }[]) {
    investorName.set(r.uid, r.full_name);
    investorPhone.set(r.uid, r.phone_number);
  }
  const projectName = new Map<string, string>();
  for (const r of (proj.data ?? []) as { project_id: string; project_name: string }[]) {
    projectName.set(r.project_id, r.project_name);
  }
  return { investorName, investorPhone, projectName };
}
