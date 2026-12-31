import "server-only";
import { auditEntries, effectivePoints } from "@/lib/marketing-balance";
import type { createAdminClient } from "@/lib/supabase/admin";

/** One officer's referral / sale history, as the dashboard's History dialog
 *  and the mobile app's "my details" both read it.  No access check here:
 *  every caller decides first whose history may be loaded (a manager for any
 *  officer, an officer for their own). */

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export type OfficerHistoryEntry = {
  id: string;
  client_name: string | null;
  client_id: string | null;
  item_label: string | null;
  note: string | null; // free-text reason/description for this award
  quantity: number;
  points: number;
  afr: number;
  income: number;
  date: string; // ISO — sale_date when set, else created_at
  clientInvested: number | null; // client's deposit into THIS sale's project (txn-summed)
  clientGoal: number | null;     // that project's per-investor target (share price)
  /** Progress toward the officer's commission payout: the commission becomes
   *  withdrawable once the client has deposited 10× the commission (so the
   *  commission is 10% of the deposit). 100 = payable; below = not yet. */
  clientPct: number | null;
  /** The book's current net (paid − withdrawn) for the referred customer in
   *  that project; null when the entry has no linked book row. */
  clientNet: number | null;
  /** The selling price of the referred customer's file (0 = not set yet);
   *  null when the entry has no linked book row. Shown as "this sale". */
  clientPrice: number | null;
  /** The customer has withdrawn (zero balance) or the file is archived — this
   *  referral earns no points right now (the owner's rule, 2026-11-07). */
  zeroBalance: boolean;
  /** Points as they count today: 0 while zeroBalance or duplicate, else `points`. */
  effectivePoints: number;
  /** An old ledger entry that repeats a Projectify one (same officer, same
   *  file), or a Projectify entry whose book row is gone — not a referral of
   *  its own: hidden by default and left out of every total. */
  duplicate: boolean;
  /** Where to open this customer on All Customers (search + project filter). */
  link: { q: string; project: string } | null;
};

const PROFIT_TYPES = new Set(["profit", "profit_share"]);

/** Marketing point-item → a lowercased fragment of the matching investment
 *  project's name. We match against the CLIENT's actual investments (so we
 *  never guess which Ahbab/Fuzala they bought). null = no linked project
 *  (জমি / FB / attendance / recruitment) → no deposit figure shown. */
function itemProjectKeyword(label: string | null): string | null {
  if (!label) return null;
  if (/ফু[জয]ালা কমপ্লেক্স|fuzala complex/i.test(label)) return "fuzala complex";
  if (/ফু[জয]ালা টাওয়ার|fuzala tower/i.test(label)) return "fuzala tower";
  if (/আহবাব|ahbab|প্যালেস|palace/i.test(label)) return "ahbab";
  if (/প্রমিস সিটি|promise city/i.test(label)) return "promise city";
  return null;
}

/** One officer's full referral / sale history — what each award was for, when,
 *  the fund + income + points, and (per sale) how much the client has deposited
 *  into THAT specific project + what % of their share that is. The deposit is
 *  summed from the client's own "+" transactions for the project — the exact
 *  figure the investor sees in their portal — never the company-wide total.
 */
export async function loadOfficerHistory(admin: Admin, officerId: string): Promise<OfficerHistoryEntry[]> {
  const { data } = await admin
    .from("marketing_point_entries")
    .select("id, client_name, client_id, item_label, note, quantity, points, afr, income, sale_date, created_at")
    .eq("officer_id", officerId)
    .order("sale_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  const entries = data ?? [];

  // Resolve each entry's free-text client (id / name) → an investor uid.
  const keyToUid = new Map<string, string>();
  for (let fromN = 0; ; fromN += 1000) {
    const { data: accs } = await admin.from("investor_accounts").select("uid, fid, phone_number, full_name").range(fromN, fromN + 999);
    const rows = accs ?? [];
    for (const a of rows) {
      const uid = a.uid as string;
      for (const k of [a.uid as string, a.fid as string, ((a.phone_number as string) ?? "").replace(/\D/g, ""), ((a.full_name as string) ?? "").trim().toLowerCase()]) {
        if (k && !keyToUid.has(k)) keyToUid.set(k, uid);
      }
    }
    if (rows.length < 1000) break;
  }
  const resolveUid = (cid: string | null, cname: string | null): string | null => {
    for (const k of [cid?.trim(), cid?.replace(/\D/g, ""), cname?.trim().toLowerCase()]) if (k && keyToUid.has(k)) return keyToUid.get(k)!;
    return null;
  };

  // Only the clients we can resolve + that map to a project need portal figures.
  const needUids = new Set<string>();
  for (const e of entries) {
    if (!itemProjectKeyword((e.item_label as string) ?? null)) continue;
    const uid = resolveUid((e.client_id as string) ?? null, (e.client_name as string) ?? null);
    if (uid) needUids.add(uid);
  }

  // Per (uid, project): invested (txn-summed) + goal — same rules as the portal.
  const investedByUidProj = new Map<string, number>();
  const goalByUidProj = new Map<string, number>();
  const projById = new Map<string, { name: string; share: number }>();
  if (needUids.size) {
    const uids = [...needUids];
    const [projRes, typeRes] = await Promise.all([
      admin.from("investment_projects").select("project_id, project_name, per_user_share_amount"),
      admin.from("investment_types").select("name, operator"),
    ]);
    for (const p of projRes.data ?? []) projById.set(p.project_id as string, { name: ((p.project_name as string) ?? "").toLowerCase(), share: Number(p.per_user_share_amount) || 0 });
    const op = new Map((typeRes.data ?? []).map((t) => [t.name as string, t.operator as string]));
    for (let fromN = 0; ; fromN += 1000) {
      const { data: inv } = await admin.from("investments").select("uid, project_id, custom_share_price").in("uid", uids).range(fromN, fromN + 999);
      const rows = inv ?? [];
      for (const r of rows) goalByUidProj.set(`${r.uid}|${r.project_id}`, Number(r.custom_share_price) || (projById.get(r.project_id as string)?.share ?? 0));
      if (rows.length < 1000) break;
    }
    for (let fromN = 0; ; fromN += 1000) {
      const { data: tx } = await admin.from("investor_transactions").select("uid, project_id, type, amount").in("uid", uids).range(fromN, fromN + 999);
      const rows = tx ?? [];
      for (const t of rows) {
        if (!t.project_id) continue;
        const ty = String(t.type);
        if (PROFIT_TYPES.has(ty) || (op.get(ty) ?? "+") !== "+") continue;
        const key = `${t.uid}|${t.project_id}`;
        investedByUidProj.set(key, (investedByUidProj.get(key) ?? 0) + (Number(t.amount) || 0));
      }
      if (rows.length < 1000) break;
    }
  }

  const perProject = (cid: string | null, cname: string | null, label: string | null) => {
    const kw = itemProjectKeyword(label);
    if (!kw) return { invested: null, goal: null, pct: null };
    const uid = resolveUid(cid, cname);
    if (!uid) return { invested: null, goal: null, pct: null };
    // pick the client's investment whose project name matches the item type
    let pid: string | null = null;
    for (const key of goalByUidProj.keys()) {
      if (!key.startsWith(uid + "|")) continue;
      const p = key.slice(uid.length + 1);
      if ((projById.get(p)?.name ?? "").includes(kw)) { pid = p; break; }
    }
    if (!pid) return { invested: null, goal: null, pct: null };
    const key = `${uid}|${pid}`;
    const invested = investedByUidProj.get(key) ?? 0;
    const goal = goalByUidProj.get(key) ?? 0;
    return { invested, goal };
  };

  // the audit: linked book rows (current balance → zero means no points,
  // and where the customer lives) + which entries are duplicates
  const audit = await auditEntries(admin);
  const balances = audit.balances;

  return entries.map((e) => {
    const pp = perProject((e.client_id as string) ?? null, (e.client_name as string) ?? null, (e.item_label as string) ?? null);
    const bal = balances.get(e.id as string) ?? null;
    const zeroBalance = !!bal?.zero;
    const rawPts = Number(e.points) || 0;
    const q = (bal?.fileNo || bal?.name || (e.client_id as string) || (e.client_name as string) || "").trim();
    // Commission maturity: payable once the client's deposit reaches
    // 10 × this sale's commission (income). % = progress to that line.
    const income = Number(e.income) || 0;
    const threshold = income * 10;
    const pct = pp.invested != null && threshold > 0 ? Math.round((pp.invested / threshold) * 100) : null;
    return {
      id: e.id as string,
      client_name: (e.client_name as string) ?? null,
      client_id: (e.client_id as string) ?? null,
      item_label: (e.item_label as string) ?? null,
      note: (e.note as string) ?? null,
      quantity: Number(e.quantity) || 1,
      points: Number(e.points) || 0,
      afr: Number(e.afr) || 0,
      income: Number(e.income) || 0,
      date: e.sale_date ? new Date(e.sale_date as string).toISOString() : (e.created_at as string),
      clientInvested: pp.invested,
      clientGoal: pp.goal,
      clientPct: pct,
      clientNet: bal ? bal.net : null,
      clientPrice: bal ? bal.price : null,
      zeroBalance,
      effectivePoints: audit.hiddenIds.has(e.id as string) ? 0 : effectivePoints(rawPts, zeroBalance),
      duplicate: audit.hiddenIds.has(e.id as string),
      link: q ? { q, project: bal?.projectKey ?? "" } : null,
    };
  });
}
