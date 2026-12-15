/** What a real-estate file owes TODAY, measured against the payment plan the
 *  office wrote on the file: booking money, monthly installment and (on some
 *  Promise City files) a yearly installment. Pure functions — safe in client
 *  and server components alike. Nothing here is stored; it is worked out from
 *  the file each time.
 *
 *  The plan: booking money is due at once, then ONE monthly installment for
 *  every month after the joining month, up to and including this month, and a
 *  yearly installment every 12 months. The plan never asks for more than the
 *  selling price. What the customer has paid (minus anything refunded) is set
 *  against that, booking money first. */

import { bdDay } from "@/components/admin/flow";

type PlanFile = { joining_date: string | null; total_price: number; total_paid: number; withdrawn: number; bio: Record<string, unknown> };

export type FileDue = {
  /** A monthly installment AND a joining date are set — the schedule can be checked. */
  hasPlan: boolean;
  /** Booking money set on the file (0 = none). */
  bookingMoney: number;
  /** Booking money not yet covered by what the customer has paid. */
  bookingDue: number;
  /** Everything the plan asks for up to this month, minus what is paid. */
  dueNow: number;
  /** Monthly installments, of those fallen due, that the payments do not cover. */
  monthsDue: number;
};

export const NO_DUE: FileDue = { hasPlan: false, bookingMoney: 0, bookingDue: 0, dueNow: 0, monthsDue: 0 };

/** Today as the Bangladesh calendar day — the same on the server and in any browser. */
export const todayBD = () => bdDay(new Date().toISOString());

const amount = (v: unknown) => { const x = Number(String(v ?? "").replace(/[,\s৳]/g, "")); return Number.isFinite(x) && x > 0 ? x : 0; };

export function fileDue(c: PlanFile, today: string): FileDue {
  const price = c.total_price > 0 ? c.total_price : 0;
  const paid = Math.max(0, c.total_paid - c.withdrawn);
  const cap = (x: number) => (price > 0 ? Math.min(price, x) : x);
  const bookingMoney = cap(amount(c.bio?.booking_money));
  const monthly = amount(c.bio?.monthly_installment);
  const yearly = amount(c.bio?.yearly_installment);
  const bookingDue = Math.round(Math.max(0, bookingMoney - paid));
  const joined = c.joining_date ? String(c.joining_date).slice(0, 7) : "";
  // no monthly installment, no joining date, or a joining date that cannot be
  // right (a typed year like 0025 would make every installment look overdue —
  // and that figure could be texted to the customer): only the booking money
  // can be checked
  const joinedOk = /^\d{4}-\d{2}$/.test(joined) && Number(joined.slice(0, 4)) >= 2000;
  if (!monthly || !joinedOk) return { hasPlan: false, bookingMoney, bookingDue, dueNow: bookingDue, monthsDue: 0 };

  const [jy, jm] = joined.split("-").map(Number);
  const [ty, tm] = today.split("-").map(Number);
  // installments fallen due: the first one the month after joining, this month's included
  const elapsed = Math.min(1200, Math.max(0, (ty - jy) * 12 + (tm - jm)));
  const scheduled = (k: number) => bookingMoney + monthly * k + yearly * Math.floor(k / 12);
  // the plan stops once it has asked for the whole selling price
  let dueMonths = elapsed;
  if (price > 0) for (let k = 0; k <= elapsed; k++) if (scheduled(k) >= price) { dueMonths = k; break; }
  const dueNow = Math.round(Math.max(0, cap(scheduled(dueMonths)) - paid));
  // how many of those installments the money paid so far covers in full
  let covered = 0;
  while (covered < dueMonths && cap(scheduled(covered + 1)) <= paid + 0.5) covered++;
  return { hasPlan: true, bookingMoney, bookingDue, dueNow, monthsDue: dueMonths - covered };
}
