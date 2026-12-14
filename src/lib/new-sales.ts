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
