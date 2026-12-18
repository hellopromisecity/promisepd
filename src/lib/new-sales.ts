/** "New sales" — customers who got a NEW file inside a date window, split into
 *  the real-estate projects and the deposit schemes. One definition, used by
 *  All Customers and the Dashboard so the two always show the same number.
 *  A file is dated by its joining date, else by its first payment (the loader
 *  fills that in); a file with neither is in no window. Pure functions — safe
 *  in client and server components alike. */

import { bdDay } from "@/components/admin/flow";

/** One dated file: the day it was opened, and whether it is a deposit scheme. */
export type NewSaleFile = { d: string; dep: boolean };

/** A person's dated files, as the compact records the counting works on. */
export const saleFiles = (p: { holdings: { joined?: string | null; project_type: string }[] }): NewSaleFile[] =>
  p.holdings.flatMap((h) => (h.joined ? [{ d: String(h.joined).slice(0, 10), dep: h.project_type === "deposit" }] : []));

/** The date filter's choice as [from, to] days. No explicit range = the last
 *  12 calendar months ending today (the Bangladesh day, so the server and any
 *  browser agree) — the same default the capital-flow chart uses. */
export function resolveWindow(applied: { from: string; to: string }): [string, string] {
  if (applied.from && applied.to) return [applied.from, applied.to];
  const today = bdDay(new Date().toISOString());
  const [y, m] = today.split("-").map(Number);
  return [new Date(Date.UTC(y, m - 12, 1)).toISOString().slice(0, 10), today];
}

/** How many people opened a file in [from, to]. A person counts once however
 *  many files they opened; `re` / `dep` = of them, how many opened a
 *  real-estate file / a deposit file (someone who did both is in both). */
export function countNewSales(people: NewSaleFile[][], from: string, to: string): { total: number; re: number; dep: number } {
  let total = 0, re = 0, dep = 0;
  for (const files of people) {
    const fresh = files.filter((f) => f.d >= from && f.d <= to);
    if (!fresh.length) continue;
    total++;
    if (fresh.some((f) => !f.dep)) re++;
    if (fresh.some((f) => f.dep)) dep++;
  }
  return { total, re, dep };
}

/** Which new sales: every kind, the real-estate projects, or the deposit schemes. */
export type SaleKind = "all" | "re" | "dep";

/** A holding as the sales figures read it (a PersonHolding fits). */
export type SaleHolding = { joined?: string | null; project_type: string; project_key: string; paid: number; total_price?: number; remaining?: number };

/** A person's files opened in [from, to] — of one project when `projectKey`
 *  is given, and of one kind. Real estate = everything that is not a deposit
 *  scheme, the same split countNewSales makes. */
export function freshFiles<H extends SaleHolding>(holdings: H[], from: string, to: string, projectKey?: string | null, kind: SaleKind = "all"): H[] {
  return holdings.filter((h) => {
    const d = h.joined ? String(h.joined).slice(0, 10) : "";
    if (!d || d < from || d > to) return false;
    if (projectKey && h.project_key !== projectKey) return false;
    return kind === "all" || (kind === "dep") === (h.project_type === "deposit");
  });
}

/** One side (real estate, or deposit) of a window's new sales. */
export type SaleSide = { customers: number; files: number; sale: number; collected: number; due: number; unpriced: number };

/** The new sales of [from, to] with their money, per side. The rules are the
 *  Dashboard sales ledger's: sale = the contract prices of the priced files;
 *  collected = every taka paid in on the new files (unpriced ones included);
 *  due = what is still to pay on the priced files. A deposit scheme has no
 *  price, so only `collected` means anything on that side. With no project
 *  given, total / re.customers / dep.customers are countNewSales' numbers. */
export function newSaleFigures(people: { holdings: SaleHolding[] }[], from: string, to: string, projectKey?: string | null): { total: number; re: SaleSide; dep: SaleSide } {
  const side = (): SaleSide => ({ customers: 0, files: 0, sale: 0, collected: 0, due: 0, unpriced: 0 });
  const re = side(), dep = side();
  let total = 0;
  for (const p of people) {
    const fresh = freshFiles(p.holdings, from, to, projectKey);
    if (!fresh.length) continue;
    total++;
    let hasRe = false, hasDep = false;
    for (const h of fresh) {
      const isDep = h.project_type === "deposit";
      const s = isDep ? dep : re;
      if (isDep) hasDep = true; else hasRe = true;
      s.files++;
      s.collected += Number(h.paid) || 0;
      if (isDep) continue;
      const price = Number(h.total_price) || 0;
      if (price > 0) { s.sale += price; s.due += Math.max(0, Number(h.remaining) || 0); } else s.unpriced++;
    }
    if (hasRe) re.customers++;
    if (hasDep) dep.customers++;
  }
  return { total, re, dep };
}
