/* eslint-disable @typescript-eslint/no-explicit-any */
/** "Total selling" of the marketing officers — what the Marketing page shows
 *  in place of AFR (the MD's ask, 2026-12-18). It is read from the book, not
 *  from the point ledger: one record per LIVE customer file that names an
 *  officer (hub_customers.reference_officer_id) —
 *    real-estate file → its selling price (the contract price; 0 until the office sets one)
 *    deposit file     → what the customer has paid in (a deposit has no price)
 *  — the Dashboard's "Total sale" and deposit "collected" rules, per officer.
 *  Deposit customers count too: officers refer those as well. A file is dated
 *  by its joining date, else by its first payment (as New sales does); a file
 *  with neither counts under Lifetime only. Server-only. */

import "server-only";
import type { getAdmin } from "@/lib/admin-guard";
import { firstPaymentDates } from "@/lib/all-customers";

type Admin = NonNullable<ReturnType<typeof getAdmin>>;

/** One referred file: whose it is, what it counts for, and the day it was opened. */
export type OfficerSale = { officer_id: string; amount: number; dep: boolean; date: string | null };

export type SaleFileRow = { id: string; reference_officer_id: string | null; project_type: string | null; total_price: unknown; total_paid: unknown; joining_date: string | null };

/** A joining date that can be trusted (a year before 2000 is a typo — 0025 for 2025). */
const joinedDay = (r: SaleFileRow) => { const j = r.joining_date ? String(r.joining_date).slice(0, 10) : ""; return j >= "2000-01-01" ? j : ""; };

/** Pure: one book file → its sale record (null when it names no officer). */
export function saleOfFile(r: SaleFileRow, firstPaid?: string | null): OfficerSale | null {
  if (!r.reference_officer_id) return null;
  const dep = r.project_type === "deposit";
  const amount = Math.max(0, Number(dep ? r.total_paid : r.total_price) || 0);
  return { officer_id: r.reference_officer_id, amount, dep, date: joinedDay(r) || firstPaid || null };
}

/** Every live file that names an officer, as sale records. A failed read
 *  gives an empty list (the column then shows ৳0) rather than breaking the page. */
export async function loadOfficerSales(admin: Admin): Promise<OfficerSale[]> {
  const rows: SaleFileRow[] = [];
  for (let f = 0; ; f += 1000) {
    const { data, error } = await (admin.from as any)("hub_customers")
      .select("id, reference_officer_id, project_type, total_price, total_paid, joining_date")
      .is("deleted_at", null)
      .not("reference_officer_id", "is", null)
      .order("id", { ascending: true })
      .range(f, f + 999);
    if (error) return [];
    const page = (data ?? []) as SaleFileRow[];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  const undated = rows.filter((r) => !joinedDay(r)).map((r) => r.id);
  const firstPaid = undated.length ? await firstPaymentDates(admin, undated) : new Map<string, string>();
  return rows.flatMap((r) => { const s = saleOfFile(r, firstPaid.get(r.id)); return s ? [s] : []; });
}
