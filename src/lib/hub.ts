import "server-only";
import { cache } from "react";
import { getAdmin } from "@/lib/admin-guard";

/** Project Hub — the imported per-project customer ledger (hub_customers +
 *  hub_customer_payments). Read via the service role, server-side only, like
 *  the rest of the dashboard. Separate from the ported investor platform. */

export type HubCustomer = {
  id: string;
  project_key: string;
  project_name: string;
  project_type: string;
  file_no: string | null;
  name: string;
  mobile: string | null;
  district: string | null;
  nid: string | null;
  reference: string | null;
  joining_date: string | null;
  total_price: number;
  total_paid: number;
  total_remaining: number;
  dividend: number;
  withdrawn: number;
  balance: number;
  payments_count: number;
  reference_officer_id: string | null;
  investor_uid: string | null;
  /** Soft delete (migration 0030): archived rows stay restorable for 30 days. */
  deleted_at: string | null;
  bio: Record<string, unknown>;
};

export type HubProjectSummary = {
  key: string;
  name: string;
  type: string;
  sort: number;
  customers: number;
  payers: number;
  raised: number;
  payments: number;
  avg: number;
};

export type HubPayment = {
  id: string;
  seq: number;
  date: string | null;
  description: string | null;
  amount: number;
  receipt_no: string | null;
  kind: string;
  /** Cash / Bank / Bkash / Nagad / Rocket (migration 0034; null before). */
  payment_method: string | null;
  /** Who in the office recorded it (migration 0034). */
  created_by_name: string | null;
};

const n = (v: unknown) => Number(v) || 0;

/** Every row of hub_customers, highest paid first, read ONCE per page render
 *  (v3.0.3). The table is over 1 MB, and the dashboard home, Projectify and
 *  All Customers each need both the list and the per-project rollup: before,
 *  each of the two read the whole table for itself. */
const allHubRows = cache(async (): Promise<Record<string, unknown>[]> => {
  const admin = getAdmin();
  if (!admin) return [];
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    // select * (not named columns) so this still works before migration 0030
    // adds deleted_at — absent column simply reads as undefined.
    const { data } = await admin.from("hub_customers").select("*").order("total_paid", { ascending: false }).range(from, from + 999);
    const r = (data ?? []) as Record<string, unknown>[];
    rows.push(...r);
    if (r.length < 1000) break;
  }
  return rows;
});

/** Per-project rollup for the hub grid + top KPIs. */
export async function hubProjectSummaries(): Promise<HubProjectSummary[]> {
  const rows = (await allHubRows()).filter((c) => !c.deleted_at);
  const m = new Map<string, HubProjectSummary>();
  for (const c of rows) {
    const k = c.project_key as string;
    if (!m.has(k)) m.set(k, { key: k, name: c.project_name as string, type: c.project_type as string, sort: n(c.sort_order), customers: 0, payers: 0, raised: 0, payments: 0, avg: 0 });
    const s = m.get(k)!;
    s.customers++;
    s.payments += n(c.payments_count);
    const paid = n(c.total_paid);
    s.raised += paid;
    if (paid > 0) s.payers++;
  }
  return [...m.values()].map((s) => ({ ...s, avg: s.payers ? s.raised / s.payers : 0 })).sort((a, b) => a.sort - b.sort);
}

/** Every customer across all projects (the All-Customer view). */
export async function hubAllCustomers(): Promise<HubCustomer[]> {
  return (await allHubRows()).map(mapCustomer);
}

/** All customers of one project, richest payers first. */
export async function hubProjectCustomers(key: string): Promise<HubCustomer[]> {
  const admin = getAdmin();
  if (!admin || !key) return [];
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await admin
      .from("hub_customers")
      .select("*")
      .eq("project_key", key)
      .order("total_paid", { ascending: false })
      .range(from, from + 999);
    const r = data ?? [];
    rows.push(...r);
    if (r.length < 1000) break;
  }
  // archived (soft-deleted) customers stay out of the project pages
  return rows.map(mapCustomer).filter((c) => !c.deleted_at);
}

/** Every dated book payment of one project's customers as flow rows for the
 *  project page's money-flow chart (same shape as the Dashboard's): deposits
 *  + profit credits are "+", withdrawals "−". All time, so the card's date
 *  filter (presets / custom) works client-side; a project holds at most a
 *  few thousand rows. Chunked .in() + paged past the 1000-row cap. */
export async function hubProjectFlowTxns(customerIds: string[]): Promise<{ date: string; op: string; amount: number }[]> {
  const admin = getAdmin();
  const out: { date: string; op: string; amount: number }[] = [];
  if (!admin || !customerIds.length) return out;
  for (let c = 0; c < customerIds.length; c += 200) {
    const ids = customerIds.slice(c, c + 200);
    for (let from = 0; ; from += 1000) {
      const { data } = await admin
        .from("hub_customer_payments")
        .select("date, amount, kind")
        .in("customer_id", ids)
        .not("date", "is", null)
        .range(from, from + 999);
      const rows = (data ?? []) as { date: string | null; amount: unknown; kind: string | null }[];
      for (const r of rows) {
        const amt = Math.abs(n(r.amount));
        if (!r.date || !amt) continue;
        out.push({ date: r.date, op: r.kind === "withdrawal" ? "-" : "+", amount: amt });
      }
      if (rows.length < 1000) break;
    }
  }
  return out;
}

/** One customer + their full payment ledger. */
export async function hubCustomer(id: string): Promise<{ customer: HubCustomer; payments: HubPayment[] } | null> {
  const admin = getAdmin();
  if (!admin || !id) return null;
  const { data: c } = await admin.from("hub_customers").select("*").eq("id", id).maybeSingle();
  if (!c) return null;
  const { data: p } = await admin.from("hub_customer_payments").select("*").eq("customer_id", id).order("seq", { ascending: true });
  return {
    customer: mapCustomer(c as Record<string, unknown>),
    payments: ((p ?? []) as Record<string, unknown>[]).map((x) => ({
      id: x.id as string, seq: n(x.seq), date: (x.date as string) ?? null, description: (x.description as string) ?? null, amount: n(x.amount), receipt_no: (x.receipt_no as string) ?? null, kind: (x.kind as string) ?? "deposit",
      payment_method: (x.payment_method as string) ?? null, created_by_name: (x.created_by_name as string) ?? null,
    })),
  };
}

/** One project's meta (name/type/sort) — used by the detail header + add-form. */
export async function hubProjectMeta(key: string): Promise<{ name: string; type: string; sort: number } | null> {
  const admin = getAdmin();
  if (!admin || !key) return null;
  const { data } = await admin.from("hub_customers").select("project_name, project_type, sort_order").eq("project_key", key).limit(1).maybeSingle();
  const d = data as Record<string, unknown> | null;
  return d ? { name: d.project_name as string, type: d.project_type as string, sort: n(d.sort_order) } : null;
}

/** What is still to pay on a file that has a selling price: price − paid +
 *  refunds (a ledger-backed refund re-opens dues). The ONE formula behind
 *  every "T. Due": the project pages, All Customers, the Dashboard, and the
 *  customer's own page and app (buildPortal). */
export function liveRemaining(price: number, paid: number, withdrawn: number): number {
  return Math.round((price - paid + withdrawn) * 100) / 100;
}

function mapCustomer(c: Record<string, unknown>): HubCustomer {
  return {
    id: c.id as string,
    project_key: c.project_key as string,
    project_name: c.project_name as string,
    project_type: c.project_type as string,
    file_no: (c.file_no as string) ?? null,
    name: (c.name as string) ?? "",
    mobile: (c.mobile as string) ?? null,
    district: (c.district as string) ?? null,
    nid: (c.nid as string) ?? null,
    reference: (c.reference as string) ?? null,
    joining_date: (c.joining_date as string) ?? null,
    total_price: n(c.total_price),
    total_paid: n(c.total_paid),
    // Remaining is LIVE: contract price − net paid (a ledger-backed refund
    // re-opens dues). The stored column went stale whenever a payment arrived
    // through the app-side mirror (Feroz Kabir: 4L price, 4L paid, still
    // "3L remaining"), so never trust it while a price is set.
    total_remaining: n(c.total_price) > 0 ? liveRemaining(n(c.total_price), n(c.total_paid), n(c.withdrawn)) : n(c.total_remaining),
    dividend: n(c.dividend),
    withdrawn: n(c.withdrawn),
    balance: n(c.balance),
    payments_count: n(c.payments_count),
    reference_officer_id: (c.reference_officer_id as string) ?? null,
    investor_uid: (c.investor_uid as string) ?? null,
    deleted_at: (c.deleted_at as string) ?? null,
    bio: (c.bio as Record<string, unknown>) ?? {},
  };
}
