import "server-only";
import { getAdmin } from "@/lib/admin-guard";
import { hubAllCustomers, hubProjectSummaries, type HubCustomer } from "@/lib/hub";
import { listInvestors, listTypes, listProjects, listTransactions, investorTotals, investorProjectTotals } from "@/lib/investments";
import { getProfitConfig, profitByCustomer } from "@/lib/deposit-profit";
import { isPaying } from "@/lib/paying";
import type { AppUser, UserTxn, TypeOpt, ProjectOpt } from "@/app/dashboard/investments/users/shared";

/** One project a customer holds in (shown in their detail popup).
 *  source "hub" → a real book row (id = hub_customer id, drives the actions);
 *  source "app" → app-only money in a project with no book row. */
export type PersonHolding = {
  id: string;
  project_key: string;
  project_name: string;
  project_type: string;
  source: "hub" | "app";
  /** The book row's file number — searchable even when the app account
   *  carries a different (or no) File ID. */
  file_no?: string | null;
  /** The name written on the book row — surfaced when it differs from the
   *  account holder's, which is how a wrongly-folded relative's row shows up. */
  holder_name?: string | null;
  /** The app account this book row is linked to (null = not linked yet). */
  linked_uid?: string | null;
  /** The account that actually owns this row's mobile number, when that is a
   *  DIFFERENT account than the one it is linked to — a migration-era
   *  family-share fold that most likely put the row under the wrong person. */
  number_owner?: { uid: string; name: string } | null;
  /** The row's own mobile when it differs from the shared account's number
   *  and NO app account owns it yet — a folded relative who can be split out
   *  into their own account (the popup offers it). */
  own_number?: string | null;
  /** source "app" only: the investment_projects id the money sits under — what
   *  "Create book file" needs to turn this into a real book row. */
  app_project_id?: string | null;
  /** source "app" only: this account's ARCHIVED book file in the same project,
   *  when there is one — the app money is that file's leftover mirror (the
   *  migration-era link was soft, so archiving the file left the mirror live).
   *  Tells the manager WHY the holding exists and what to do about it. */
  orphan_of?: { name: string; file_no: string | null } | null;
  paid: number;
  profit: number;
  balance: number;
  /** The day this book file was opened — its joining date, or the date of
   *  its first payment when the office left that blank (null when it has
   *  neither). What the "New sales" card on All Customers counts. Absent on
   *  app-only money. */
  joined?: string | null;
  /** Book rows of a real-estate project only — what the popup lists under the
   *  project: the contract price ("TSP"; 0 = not set yet), what is still to
   *  pay (the same figure the project page's Remaining column shows), the
   *  units held (shares; land decimals for Promise City) and the agreed
   *  monthly installment (null = the office has not filled it in). */
  total_price?: number;
  remaining?: number;
  units?: string | null;
  monthly_installment?: number | null;
};

/** ONE ROW PER APP ACCOUNT (exactly like Investments → App Users — same count,
 *  same identities; two people with the same name stay two rows). Every book
 *  customer now has an account (the 2026-07 migration), so an account row
 *  carries its linked book holdings + any app-only project money. The only
 *  name-grouped rows left are the handful of unlinked book customers still
 *  awaiting a manual "Link to app account". */
export type PersonRow = {
  id: string;
  name: string;
  mobile: string | null;
  uid?: string;
  fid?: string | null;
  email?: string | null;
  is_verified?: boolean;
  is_active?: boolean;
  /** Admin's manual "withdrawn" mark (investor_accounts.withdrawn_at). */
  is_withdrawn?: boolean;
  /** This account has NEVER had a transaction of any kind since it was opened
   *  — no app entry, no payment on any book file (archived files included),
   *  nothing in the recycle bin. Someone who paid in and later withdrew it all
   *  is NOT this: they have a history. (The owner's "deletable" list, 2026-12.) */
  never_transacted?: boolean;
  /** PWA vs book, in taka, over the projects this account has a book file in:
   *  what the member's app adds up (credits − debits) minus what the book says
   *  (paid − withdrawn). Positive = the PWA shows MORE than the book. Absent
   *  when the two agree. The dashboard shows the book; the PWA shows the app
   *  ledger — this is the difference a customer would notice. */
  pwa_gap?: number;
  /** "Fuzala Tower: book ৳2,95,000 · app ৳5,65,000" per differing project. */
  pwa_gap_note?: string;
  app?: AppUser;
  joined: string | null;
  totalPaid: number;
  totalProfit: number;
  totalBalance: number;
  /** Still to pay across this person's real-estate files that have a selling
   *  price set; null when none of them has one (nothing to measure against). */
  totalRemaining?: number | null;
  projectKeys: string[];
  projectNames: string[];
  holdings: PersonHolding[];
};

export type AppHealth = {
  total: number; verified: number; unverified: number; active: number; inactive: number;
  verifiedPct: number; activePct: number;
};

/** A deleted customer sitting in the 30-day archive, restorable in one click. */
export type ArchivedRow = {
  uid: string;
  name: string;
  mobile: string | null;
  fid: string | null;
  balance: number;
  deletedAt: string;
  daysLeft: number;
};

export type AllCustomersData = {
  people: PersonRow[];
  archived: ArchivedRow[];
  projects: { key: string; name: string; type: string; sort: number }[];
  health: AppHealth;
  top: { name: string; balance: number }[];
  /** memberships = customer-per-project count (a person in 3 projects counts 3);
   *  uniqueCount = unique people (one row per account). */
  totals: { collected: number; finalBalance: number; memberships: number; uniqueCount: number; appAccounts: number; payers: number; withdrawn: number };
  investorTypes: TypeOpt[];
  investorProjects: ProjectOpt[];
};

const normName = (s: string | null | undefined) => (s || "").toLowerCase().trim().replace(/\s+/g, " ");
/** Last 10 digits of the FIRST number in a book mobile field ("01704… 01628…"
 *  holds several) — the same token the migration keyed accounts on. */
const firstMobileKey = (m: string | null | undefined) => { const t = (m || "").match(/\d{10,}/); return t ? t[0].slice(-10) : ""; };
const normProj = (s: string | null | undefined) => (s || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");

/** App project names → the book project they belong to, so the filter shows the
 *  real 9 projects (not "Investment (…)" or "(1800sft)" variants).
 *   "Investment (General Deposit) Group-A" → "General Deposit A"
 *   "Investment (Special Deposit)"          → "Special Deposit"
 *   "Ahbab Palace-02 (1200sft)"             → "Ahbab Palace-02" (via normProj) */
function appToHubName(appName: string): string {
  const g = appName.match(/investment\s*\(([^)]*)\)\s*group[\s-]*([ab])/i);
  if (g) return `${g[1].trim()} ${g[2].toUpperCase()}`;
  const i = appName.match(/investment\s*\(([^)]*)\)/i);
  if (i) return i[1].trim();
  return appName;
}

/** The earliest money-in date of each given book file (id → YYYY-MM-DD).
 *  Asked only for the files that have no joining date — a few dozen rows —
 *  so the "New sales" card can still date them. A failed read just leaves
 *  those files undated; it never breaks the page. */
export async function firstPaymentDates(admin: NonNullable<ReturnType<typeof getAdmin>>, ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      for (let f = 0; ; f += 1000) {
        const { data, error } = await admin.from("hub_customer_payments").select("customer_id, date, kind").in("customer_id", chunk).order("date", { ascending: true }).range(f, f + 999);
        if (error) return out;
        const rows = (data ?? []) as { customer_id: string; date: string | null; kind: string | null }[];
        for (const p of rows) {
          if (!p.date || p.kind === "withdrawal" || p.kind === "dividend") continue; // money IN only
          const day = String(p.date).slice(0, 10);
          const cur = out.get(p.customer_id);
          if (!cur || day < cur) out.set(p.customer_id, day);
        }
        if (rows.length < 1000) break;
      }
    }
  } catch { /* undated files simply stay undated */ }
  return out;
}

/** A book holding's worth: deposit → paid+dividend−withdrawn; real-estate →
 *  paid−withdrawn (withdrawals here are rare ledger-backed refunds — the
 *  2026-08-14 sweep zeroed the 417 imported 90%-of-paid artifacts). */
const hubBalance = (c: HubCustomer) => (c.project_type === "deposit" ? c.total_paid + c.dividend - c.withdrawn : c.total_paid - c.withdrawn);
/** A real-estate book row's selling price, remaining, units and monthly
 *  installment (see PersonHolding). Deposit schemes have none of these. */
const estateExtras = (c: HubCustomer): Pick<PersonHolding, "total_price" | "remaining" | "units" | "monthly_installment"> => {
  if (c.project_type === "deposit") return {};
  const bio = c.bio ?? {};
  // Promise City is sold by the decimal: bio.decimal (the form) or bio.flat_size (the book import)
  const raw = c.project_key === "promise-city" ? bio.decimal ?? bio.flat_size ?? bio.shares : bio.shares;
  const mi = Number(bio.monthly_installment);
  return {
    total_price: Number(c.total_price) || 0,
    remaining: Number(c.total_remaining) || 0,
    units: String(raw ?? "").trim() || null,
    monthly_installment: Number.isFinite(mi) && mi > 0 ? mi : null,
  };
};
const remainOf = (hs: PersonHolding[]): number | null => {
  const priced = hs.filter((h) => (h.total_price ?? 0) > 0);
  return priced.length ? priced.reduce((s, h) => s + (h.remaining ?? 0), 0) : null;
};

/** Who has deleted transactions in the recycle bin (0031) — an account whose
 *  only entries were deleted still has a money history. Empty before 0031. */
async function recycleBinOwners(admin: NonNullable<ReturnType<typeof getAdmin>>): Promise<{ uids: Set<string>; customers: Set<string> }> {
  const uids = new Set<string>(), customers = new Set<string>();
  try {
    for (let f = 0; ; f += 1000) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (admin.from as any)("archived_transactions").select("investor_uid, customer_id").range(f, f + 999);
      if (error) break;
      const rows = (data ?? []) as { investor_uid: string | null; customer_id: string | null }[];
      for (const r of rows) { if (r.investor_uid) uids.add(r.investor_uid); if (r.customer_id) customers.add(r.customer_id); }
      if (rows.length < 1000) break;
    }
  } catch { /* no recycle bin yet */ }
  return { uids, customers };
}

export async function loadAllCustomers(): Promise<AllCustomersData> {
  const admin = getAdmin();
  const empty: AllCustomersData = {
    people: [], archived: [], projects: [], investorTypes: [], investorProjects: [], top: [],
    health: { total: 0, verified: 0, unverified: 0, active: 0, inactive: 0, verifiedPct: 0, activePct: 0 },
    totals: { collected: 0, finalBalance: 0, memberships: 0, uniqueCount: 0, appAccounts: 0, payers: 0, withdrawn: 0 },
  };
  if (!admin) return empty;

  const [customersAll, summaries, investorsAll, types, projects, txns, bin] = await Promise.all([
    hubAllCustomers(), hubProjectSummaries(), listInvestors(admin), listTypes(admin), listProjects(admin), listTransactions(admin),
    recycleBinOwners(admin),
  ]);

  // ── soft-deleted (archived) customers: out of every list, restorable 30 days ──
  const DAY = 86400000;
  const now = Date.now();
  const customers = customersAll.filter((c) => !c.deleted_at);
  // The day each book file was opened — what the "New sales" card counts: its
  // joining date, or, where the office left that blank, the date of the
  // file's FIRST payment (the booking money). Never the day the row was
  // written: imported and re-made files hold old customers under a recent
  // created_at, and would pose as new sales.
  const firstPaid = await firstPaymentDates(admin, customers.filter((c) => !c.joining_date).map((c) => c.id));
  const fileOpened = (c: HubCustomer): string | null => (c.joining_date ? String(c.joining_date).slice(0, 10) : firstPaid.get(c.id) ?? null);
  const investors = investorsAll.filter((i) => !(i as unknown as { deleted_at?: string }).deleted_at);
  const archived: ArchivedRow[] = investorsAll
    .filter((i) => (i as unknown as { deleted_at?: string }).deleted_at)
    .map((i) => {
      const deletedAt = String((i as unknown as { deleted_at?: string }).deleted_at);
      const daysLeft = 30 - Math.floor((now - Date.parse(deletedAt)) / DAY);
      const bal = (i.balance as { total_balance?: number } | null)?.total_balance ?? 0;
      return { uid: i.uid, name: i.full_name || "Unnamed", mobile: i.phone_number, fid: i.fid, balance: Number(bal) || 0, deletedAt, daysLeft };
    })
    .filter((a) => a.daysLeft > 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  // group each investor's transactions
  const op = new Map(types.map((t) => [t.name, t.operator]));
  const pname = new Map(projects.map((p) => [p.project_id, p.project_name]));
  const byUid = new Map<string, UserTxn[]>();
  for (const t of txns) {
    const list = byUid.get(t.uid) ?? [];
    list.push({
      transaction_id: t.transaction_id, date: t.date, type: t.type,
      operator: op.get(t.type) ?? "+", amount: Number(t.amount) || 0,
      project_id: t.project_id, project_name: t.project_id ? pname.get(t.project_id) ?? null : null,
      rashid_number: t.rashid_number, description: t.description,
      payment_method: t.payment_method ?? null, created_by_name: t.created_by_name ?? null,
    });
    byUid.set(t.uid, list);
  }

  // ── live (accrued) deposit dividend per book row, same engine as the
  // project pages — so a fully-withdrawn deposit shows its TRUE remaining
  // (e.g. principal 8,00,000 + accrued 81,044 − withdrawn 8,81,044 = 0,
  // not −81,044 just because the dividend wasn't recorded as a row) ──
  // the schemes are independent (each has its own members), so they are
  // worked out together rather than one after another (v2.7.4)
  const accrued = new Map<string, number>();
  // of that profit, the part the khata has not written down yet: the only part
  // a balance may add, since a written profit row is already in c.dividend
  const openProfit = new Map<string, number>();
  await Promise.all(summaries.filter((x) => x.type === "deposit").map(async (s) => {
    try {
      const cfg = await getProfitConfig(s.key);
      if (!cfg.enabled) return;
      const ids = customers.filter((c) => c.project_key === s.key).map((c) => c.id);
      const m = await profitByCustomer(ids, cfg);
      for (const [id, v] of m) { accrued.set(id, v.accrued); openProfit.set(id, v.open); }
    } catch { /* a scheme without a rate simply shows recorded dividends */ }
  }));
  const hubAcc = (c: HubCustomer) => accrued.get(c.id) ?? 0;
  const hubOpen = (c: HubCustomer) => openProfit.get(c.id) ?? 0;

  // app project → book project (fixed naming so we land on the real 9)
  const hubByNorm = new Map<string, { key: string; name: string; type: string }>();
  for (const p of summaries) hubByNorm.set(normProj(p.name), { key: p.key, name: p.name, type: p.type });
  const appProjToHub = new Map<string, { key: string; name: string; type: string }>();
  for (const p of projects) {
    const hub = hubByNorm.get(normProj(appToHubName(p.project_name)));
    appProjToHub.set(p.project_id, hub ?? { key: "app-" + normProj(p.project_name), name: p.project_name, type: "investment" });
  }

  // book rows by their linked account; the rest stay book-only rows
  const accountUids = new Set(investors.map((i) => i.uid));
  // who really owns each mobile number — flags rows folded under a relative
  const ownerByPhone = new Map<string, { uid: string; name: string }>();
  for (const i of investors) { const k = firstMobileKey(i.phone_number); if (k && !ownerByPhone.has(k)) ownerByPhone.set(k, { uid: i.uid, name: i.full_name || i.uid }); }
  const numberOwner = (c: HubCustomer) => { const o = ownerByPhone.get(firstMobileKey(c.mobile)); return o && o.uid !== c.investor_uid ? o : null; };
  const accPhoneKey = new Map(investors.map((i) => [i.uid, firstMobileKey(i.phone_number)]));
  // accounts with no login number of their own (migration placeholders) — the
  // fix there is to SET the number, not to split a file off
  const accPlaceholder = new Map(investors.map((i) => [i.uid, /^(book|del):/i.test(i.phone_number ?? "")]));
  // A different number IS a different person: offer "give it its own account"
  // for every file whose own number has no account yet — also when it is the
  // account's only file (same-name people joined by the migration's name rule).
  const ownNumber = (c: HubCustomer) => {
    const k = firstMobileKey(c.mobile);
    if (!k || !c.investor_uid || ownerByPhone.has(k) || accPhoneKey.get(c.investor_uid) === k) return null;
    if (accPlaceholder.get(c.investor_uid)) return null;
    return c.mobile ?? null;
  };
  // archived book rows per account — an app-only holding in the same project
  // is that file's leftover mirror, not fresh money
  const archivedByUid = new Map<string, HubCustomer[]>();
  for (const c of customersAll) if (c.deleted_at && c.investor_uid) { const l = archivedByUid.get(c.investor_uid) ?? []; l.push(c); archivedByUid.set(c.investor_uid, l); }
  const rowsByUid = new Map<string, HubCustomer[]>();
  const unlinked: HubCustomer[] = [];
  for (const c of customers) {
    if (c.investor_uid && accountUids.has(c.investor_uid)) {
      const l = rowsByUid.get(c.investor_uid) ?? []; l.push(c); rowsByUid.set(c.investor_uid, l);
    } else unlinked.push(c);
  }

  // every book file of an account, archived ones included — "has this account
  // ever transacted" must see a file that was paid into and later archived
  const everRowsByUid = new Map<string, HubCustomer[]>();
  for (const c of customersAll) if (c.investor_uid) { const l = everRowsByUid.get(c.investor_uid) ?? []; l.push(c); everRowsByUid.set(c.investor_uid, l); }
  const moneyMoved = (r: HubCustomer) => r.payments_count > 0 || r.total_paid > 0 || r.withdrawn > 0 || r.dividend > 0 || bin.customers.has(r.id);

  // ── one row per app account ──
  const people: PersonRow[] = [];
  let verified = 0, active = 0;
  for (const i of investors) {
    if (i.is_verified) verified++;
    if (i.is_active) active++;
    const userTxns = byUid.get(i.uid) ?? [];
    const acct = investorTotals(userTxns);
    const appUser: AppUser = {
      uid: i.uid, fid: i.fid, full_name: i.full_name, phone_number: i.phone_number, email: i.email,
      language: i.language, is_verified: i.is_verified, is_active: i.is_active, created_at: i.created_at, last_login: i.last_login,
      invested: acct.total_investment, profit: acct.total_profit, withdrawn: acct.total_withdrawn, balance: acct.total_balance, txns: userTxns,
    };

    const bookRows = rowsByUid.get(i.uid) ?? [];
    const covered = new Set(bookRows.map((r) => r.project_key));
    const holdings: PersonHolding[] = bookRows.map((r) => ({
      id: r.id, project_key: r.project_key, project_name: r.project_name, project_type: r.project_type,
      source: "hub" as const, file_no: r.file_no ?? null, holder_name: r.name ?? null, linked_uid: r.investor_uid ?? null, number_owner: numberOwner(r), own_number: ownNumber(r),
      paid: r.total_paid, profit: hubAcc(r), balance: hubBalance(r) + hubOpen(r), joined: fileOpened(r), ...estateExtras(r),
    }));
    // app-only money (projects with no book row) — the book ledger wins where both exist
    for (const [appProjId, t] of investorProjectTotals(userTxns)) {
      if (t.invested <= 0 && t.profit <= 0 && t.withdrawn <= 0) continue;
      const hp = appProjToHub.get(appProjId);
      if (!hp || covered.has(hp.key)) continue;
      const orphan = (archivedByUid.get(i.uid) ?? []).find((r) => r.project_key === hp.key);
      holdings.push({
        id: `app:${i.uid}:${hp.key}`, project_key: hp.key, project_name: hp.name, project_type: hp.type, source: "app", app_project_id: appProjId,
        orphan_of: orphan ? { name: orphan.name, file_no: orphan.file_no ?? null } : null,
        paid: t.invested, profit: t.profit, balance: t.balance,
      });
    }

    // PWA vs book for the projects the book holds: the app ledger's own sum
    // per project against the book rows — they should be equal
    const appByKey = new Map<string, number>();
    for (const [appProjId, t] of investorProjectTotals(userTxns)) {
      const hp = appProjToHub.get(appProjId);
      if (hp) appByKey.set(hp.key, (appByKey.get(hp.key) ?? 0) + t.invested - t.withdrawn);
    }
    let pwaGap = 0;
    const gapNotes: string[] = [];
    for (const key of covered) {
      const rowsK = bookRows.filter((r) => r.project_key === key);
      const book = rowsK.reduce((s, r) => s + r.total_paid - r.withdrawn, 0);
      const app = appByKey.get(key) ?? 0;
      const d = Math.round(app - book);
      if (d !== 0) { pwaGap += d; gapNotes.push(`${rowsK[0].project_name}: book ৳${Math.round(book).toLocaleString("en-IN")} · app ৳${Math.round(app).toLocaleString("en-IN")}`); }
    }
    // app money in a project with no book file at all is the same kind of
    // disagreement. The separate "App-only holding" filter is gone (v3.0.4),
    // so every such account is listed under "PWA ≠ book" instead.
    for (const h of holdings) {
      if (h.source !== "app") continue;
      const app = Math.round(appByKey.get(h.project_key) ?? 0);
      pwaGap += app;
      gapNotes.push(`${h.project_name}: no book file · app ৳${app.toLocaleString("en-IN")}`);
    }

    // display mobile: the account's number, unless it's a book:<uid> placeholder
    const phone = i.phone_number && !/^book:/i.test(i.phone_number) ? i.phone_number : bookRows.find((r) => r.mobile)?.mobile ?? null;
    const joinedBook = bookRows.map((r) => r.joining_date).filter(Boolean).sort()[0] ?? null;
    const keys: string[] = [], names: string[] = [];
    for (const h of holdings) if (!keys.includes(h.project_key)) { keys.push(h.project_key); names.push(h.project_name); }

    people.push({
      id: i.uid,
      name: i.full_name || bookRows[0]?.name || "Unnamed",
      mobile: phone,
      // account File ID first, else the first book row's file number — so the
      // row always shows (and matches) the file the office actually uses
      uid: i.uid, fid: i.fid || bookRows.map((r) => r.file_no).find(Boolean) || null, email: i.email, is_verified: i.is_verified, is_active: i.is_active, app: appUser,
      is_withdrawn: !!(i as { withdrawn_at?: string | null }).withdrawn_at,
      never_transacted: userTxns.length === 0 && !bin.uids.has(i.uid) && !(everRowsByUid.get(i.uid) ?? []).some(moneyMoved),
      pwa_gap: gapNotes.length ? pwaGap : undefined, pwa_gap_note: gapNotes.length ? gapNotes.join(" · ") : undefined,
      joined: joinedBook ?? (i.created_at ? i.created_at.slice(0, 10) : null),
      totalPaid: holdings.reduce((s, h) => s + h.paid, 0),
      totalProfit: holdings.reduce((s, h) => s + h.profit, 0),
      totalBalance: holdings.reduce((s, h) => s + h.balance, 0),
      totalRemaining: remainOf(holdings),
      projectKeys: keys, projectNames: names, holdings,
    });
  }

  // ── leftover unlinked book customers (no account yet — awaiting a manual
  // Link) — grouped by name AND mobile: the same name on two different numbers
  // (or with no number at all) is two people, never one row ──
  const byName = new Map<string, PersonRow>();
  for (const r of unlinked) {
    const nn = normName(r.name);
    if (!nn) continue;
    const mk = firstMobileKey(r.mobile);
    const gk = mk ? `${nn}|${mk}` : `${nn}|${r.id}`;
    let p = byName.get(gk);
    if (!p) {
      p = { id: `book:${gk}`, name: r.name || "—", mobile: null, joined: null, totalPaid: 0, totalProfit: 0, totalBalance: 0, projectKeys: [], projectNames: [], holdings: [] };
      byName.set(gk, p);
    }
    if (!p.mobile && r.mobile) p.mobile = r.mobile;
    if (r.joining_date && (!p.joined || r.joining_date < p.joined)) p.joined = r.joining_date;
    p.totalPaid += r.total_paid;
    p.totalProfit += hubAcc(r);
    p.totalBalance += hubBalance(r) + hubOpen(r);
    if (!p.projectKeys.includes(r.project_key)) { p.projectKeys.push(r.project_key); p.projectNames.push(r.project_name); }
    p.holdings.push({ id: r.id, project_key: r.project_key, project_name: r.project_name, project_type: r.project_type, source: "hub", file_no: r.file_no ?? null, holder_name: r.name ?? null, linked_uid: r.investor_uid ?? null, number_owner: numberOwner(r), paid: r.total_paid, profit: hubAcc(r), balance: hubBalance(r) + hubOpen(r), joined: fileOpened(r), ...estateExtras(r) });
    if (!p.fid && r.file_no) p.fid = r.file_no;
  }
  for (const p of byName.values()) p.totalRemaining = remainOf(p.holdings);
  people.push(...byName.values());
  people.sort((a, b) => b.totalBalance - a.totalBalance);

  const top = people.slice(0, 8).map((p) => ({ name: p.name, balance: p.totalBalance }));

  const projOpts = summaries.map((p) => ({ key: p.key, name: p.name, type: p.type, sort: p.sort }));
  const seen = new Set(projOpts.map((p) => p.key));
  for (const p of people) for (const h of p.holdings) if (!seen.has(h.project_key)) { seen.add(h.project_key); projOpts.push({ key: h.project_key, name: h.project_name, type: h.project_type, sort: 9000 }); }

  const denom = investors.length || 1;
  return {
    people,
    archived,
    projects: projOpts,
    health: {
      total: investors.length, verified, unverified: investors.length - verified, active, inactive: investors.length - active,
      verifiedPct: Math.round((verified / denom) * 100), activePct: Math.round((active / denom) * 100),
    },
    top,
    totals: {
      collected: people.reduce((s, p) => s + p.totalPaid, 0),
      // what the company actually holds right now — deposits net of
      // withdrawals (incl. dividends + accrued), real-estate at paid
      finalBalance: people.reduce((s, p) => s + p.totalBalance, 0),
      memberships: people.reduce((s, p) => s + p.projectKeys.length, 0),
      uniqueCount: people.length,
      appAccounts: investors.length,
      payers: people.filter(isPaying).length,
      // ONLY the admin's manual marks — never inferred from balances
      withdrawn: people.filter((p) => p.is_withdrawn).length,
    },
    investorTypes: types.map((t) => ({ name: t.name, operator: t.operator })),
    investorProjects: projects.map((p) => ({ project_id: p.project_id, project_name: p.project_name })),
  };
}
