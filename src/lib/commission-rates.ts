/** Officer commission per unit that changes on a date.
 *
 *  Dashboard → Marketing → Point values holds ONE income figure per item, and
 *  a sale is priced again every time its file or entry is edited.  When a new
 *  policy raises a commission, changing that one figure would also raise the
 *  old sales the next time anyone touches them.  So a dated change is written
 *  here instead: a sale dated on or after `from` takes the new figure, every
 *  earlier sale keeps the Point values one — however late it is edited.
 *
 *  Pure data + arithmetic (no server/client deps): the server actions price
 *  with it and the Marketing dialogs preview with it. */

import { bdDay } from "@/components/admin/flow";

// The website writes ফুযালা; this one must stay as the label saved in
// marketing_point_items and marketing_point_entries.
export const FUZALA_COMPLEX_ITEM = "ফুজালা কমপ্লেক্স শেয়ার (প্রতি শেয়ার)";

export type RateChange = {
  /** First sale day (Dhaka) the figure applies to — YYYY-MM-DD. */
  from: string;
  /** Commission in BDT per unit. */
  income: number;
};

/** Keyed by the point item's label (the same key the book sync uses), oldest
 *  change first. */
const RATE_CHANGES: Record<string, RateChange[]> = {
  // 2027 marketing policy: 15,000 → 20,000 per share.
  [FUZALA_COMPLEX_ITEM]: [{ from: "2027-01-01", income: 20000 }],
};

export const rateChanges = (label: string): RateChange[] => RATE_CHANGES[label.trim()] ?? [];

const DAY = /^\d{4}-\d{2}-\d{2}/;

/** The day a sale counts from: its own date; when that was left empty, the
 *  day the file / entry was entered (today for one being entered now). */
export function saleDay(date: string | null | undefined, enteredAt?: string | null): string {
  if (date && DAY.test(date)) return date.slice(0, 10);
  return bdDay(enteredAt || new Date().toISOString());
}

/** Commission per unit of this item for a sale on that day. */
export function incomePerUnit(item: { label: string; income: number | string | null }, day: string): number {
  let income = Number(item.income) || 0;
  for (const c of rateChanges(item.label)) if (day >= c.from) income = c.income;
  return income;
}
