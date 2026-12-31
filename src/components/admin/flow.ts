/** Money-flow helpers shared by the Dashboard, Transactionify and every
 *  project page: date presets, range → In/Out buckets, and the CSV export.
 *  Pure functions — safe in client and server components alike. */

export type FlowTxn = { date: string; op: string; amount: number };
export type FlowBar = { label: string; in: number; out: number };
/** `months` = how many calendar months the shown range covers (fractional for
 *  daily / weekly views), so "Avg / month" follows whatever filter is active. */
export type FlowResult = { gran: "day" | "week" | "month" | "year"; bars: FlowBar[]; count: number; inTotal: number; outTotal: number; months: number };

/** Months spanned by a day-count (30.44 days each), never below one. */
export const monthsOfDays = (days: number) => Math.max(1, (days + 1) / 30.4375);

/** This month and last month first (the owner's ask, 2026-12-15 — they replaced
 *  "Last 7 days"), then the longer windows. "Last N months" are CALENDAR months ending today
 *  (the 1st of the month N−1 months back → today), the same way the default
 *  "Last 12 months" is counted — so 3 months on 14 Dec = 1 Oct → 14 Dec. */
export const FLOW_PRESETS = [
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
  { id: "30d", label: "Last 30 days" },
  { id: "3m", label: "Last 3 months" },
  { id: "6m", label: "Last 6 months" },
  { id: "12m", label: "Last 12 months" },
  { id: "this_year", label: "This year" },
  { id: "last_year", label: "Last year" },
  { id: "lifetime", label: "Lifetime" },
  { id: "custom", label: "Custom range" },
] as const;

/** Lifetime (the owner's ask, 2026-12-31): everything on record up to today.
 *  It travels as a real range that starts on LIFETIME_FROM, so every reader of
 *  from / to (new sales, lists, links) needs no special case. The flow chart
 *  alone looks for it, to start at the first dated entry instead of 1900. */
export const LIFETIME_FROM = "1900-01-01";
export const isLifetime = (from: string) => !!from && from <= LIFETIME_FROM;

export function presetRange(id: string): { from: string; to: string } {
  // "today" is the Bangladesh calendar day, so the server and any browser
  // resolve a preset to the same dates (a link can carry a preset to a page
  // that renders on the server first).
  const today = bdDay(new Date().toISOString());
  const [y, m, d] = today.split("-").map(Number);
  const day = (yy: number, month0: number, dd: number) => new Date(Date.UTC(yy, month0, dd)).toISOString().slice(0, 10);
  if (id === "this_month") return { from: day(y, m - 1, 1), to: today };
  if (id === "last_month") return { from: day(y, m - 2, 1), to: day(y, m - 1, 0) }; // day 0 of this month = the last day of the one before
  if (id === "30d") return { from: day(y, m - 1, d - 29), to: today };
  if (id === "3m") return { from: day(y, m - 3, 1), to: today };
  if (id === "6m") return { from: day(y, m - 6, 1), to: today };
  if (id === "this_year") return { from: `${y}-01-01`, to: today };
  if (id === "last_year") return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
  if (id === "lifetime") return { from: LIFETIME_FROM, to: today };
  return { from: "", to: "" }; // 12m / custom-empty → flow falls back to last 12 months
}

/** A date-filter choice as link parameters, and back — so a card on one page
 *  can open another page on the same range. A preset travels as its id (the
 *  dates are worked out again on arrival), a custom range as its two days. */
export function rangeToQuery(r: { from: string; to: string; label: string }): string {
  const preset = FLOW_PRESETS.find((p) => p.id !== "custom" && p.label === r.label);
  if (preset) return `range=${preset.id}`;
  return r.from && r.to ? `from=${r.from}&to=${r.to}` : "";
}
export function rangeFromQuery(q: { range?: string; from?: string; to?: string }): { from: string; to: string; label: string } | null {
  const preset = FLOW_PRESETS.find((p) => p.id !== "custom" && p.id === q.range);
  if (preset) return { ...presetRange(preset.id), label: preset.label };
  const isDay = /^\d{4}-\d{2}-\d{2}$/;
  if (q.from && q.to && isDay.test(q.from) && isDay.test(q.to) && q.from <= q.to) return { from: q.from, to: q.to, label: `${q.from} → ${q.to}` };
  return null;
}

/** BD calendar day — identical on server (UTC) and browser (BD) so hydration
 *  never mismatches; raw slice(0,10) read midnight-stored rows (T18:00Z) as
 *  the previous day on the server. */
export const bdDay = (iso: string) => (iso ? new Date(new Date(iso).getTime() + 6 * 3600 * 1000).toISOString().slice(0, 10) : "");

/** Capital flow for a date range: In(+)/Out(−) per bucket, granularity follows
 *  the span (≤45d daily, ≤180d weekly, else monthly); empty range → last 12
 *  calendar months ending today, with empty edge months trimmed. Lifetime runs
 *  from the first dated entry to its end day; past 36 months it shows one point
 *  per year, because the chart labels every point. */
export function computeFlow(txns: FlowTxn[], from: string, to: string): FlowResult {
  const empty: FlowResult = { gran: "month", bars: [], count: 0, inTotal: 0, outTotal: 0, months: 0 };
  if (!txns.length) return empty;
  const defaulted = !from || !to; // no explicit range → we may trim empty edges
  let fromS = from, toS = to;
  if (!fromS || !toS) {
    // Last 12 calendar months ending TODAY (BD day) — never anchored to the
    // latest transaction, so a future-dated entry can't drag the window forward.
    const today = bdDay(new Date().toISOString());
    const [ty, tm] = today.split("-").map(Number);
    toS = toS || today;
    fromS = fromS || new Date(Date.UTC(ty, tm - 12, 1)).toISOString().slice(0, 10);
  }
  const lifetime = isLifetime(fromS);
  if (lifetime) {
    // start at the first dated entry, not in 1900 (a mistyped year before
    // 1900 is left out: it cannot be placed on a chart)
    let first = "";
    for (const t of txns) { const d = bdDay(t.date); if (d && d >= LIFETIME_FROM && d <= toS && (!first || d < first)) first = d; }
    if (!first) return empty;
    fromS = first;
  }
  const fromD = new Date(`${fromS}T00:00:00`), toD = new Date(`${toS}T00:00:00`);
  if (Number.isNaN(fromD.getTime()) || Number.isNaN(toD.getTime()) || fromD > toD) return empty;
  const span = (toD.getTime() - fromD.getTime()) / 86400000;
  const gran: FlowResult["gran"] = span <= 45 ? "day" : span <= 180 ? "week" : lifetime && span > 1096 ? "year" : "month";
  const keyOf = (iso: string) => {
    const ds = bdDay(iso);
    if (gran === "day") return ds;
    if (gran === "month") return ds.slice(0, 7);
    if (gran === "year") return ds.slice(0, 4);
    const d = new Date(`${ds}T00:00:00`); d.setDate(d.getDate() - d.getDay()); return d.toLocaleDateString("en-CA");
  };
  const acc = new Map<string, { in: number; out: number }>();
  let count = 0, inTotal = 0, outTotal = 0;
  for (const t of txns) {
    const d = bdDay(t.date); if (!d || d < fromS || d > toS) continue;
    count++; const amt = Number(t.amount) || 0;
    if (t.op === "-") outTotal += amt; else inTotal += amt;
    const k = keyOf(t.date); const e = acc.get(k) ?? { in: 0, out: 0 };
    if (t.op === "-") e.out += amt; else e.in += amt; acc.set(k, e);
  }
  const bars: FlowBar[] = [];
  const push = (key: string, label: string) => { const e = acc.get(key) ?? { in: 0, out: 0 }; bars.push({ label, ...e }); };
  if (gran === "day") {
    for (const d = new Date(fromD); d <= toD; d.setDate(d.getDate() + 1)) push(d.toLocaleDateString("en-CA"), String(d.getDate()));
  } else if (gran === "week") {
    const d = new Date(fromD); d.setDate(d.getDate() - d.getDay());
    for (; d <= toD; d.setDate(d.getDate() + 7)) push(d.toLocaleDateString("en-CA"), d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
  } else if (gran === "year") {
    for (let yy = fromD.getFullYear(); yy <= toD.getFullYear(); yy++) push(String(yy), String(yy));
  } else {
    const d = new Date(fromD.getFullYear(), fromD.getMonth(), 1), end = new Date(toD.getFullYear(), toD.getMonth(), 1);
    for (; d <= end; d.setMonth(d.getMonth() + 1)) push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, d.toLocaleDateString("en-GB", { month: "short" }));
  }
  // months covered: one per bar on the monthly view (after trimming, so the
  // average is over months that actually had activity at the edges), else the
  // day span in 30.44-day months
  const monthsFor = (b: FlowBar[]) => (gran === "month" ? Math.max(1, b.length) : monthsOfDays(span));
  if (defaulted) {
    // Trim empty edge buckets so the default view starts and ends on real
    // activity — no hollow months on either side of the graph.
    let s = 0, e = bars.length;
    while (s < e && bars[s].in === 0 && bars[s].out === 0) s++;
    while (e > s && bars[e - 1].in === 0 && bars[e - 1].out === 0) e--;
    const trimmed = bars.slice(s, e);
    return { gran, bars: trimmed, count, inTotal, outTotal, months: trimmed.length ? monthsFor(trimmed) : 0 };
  }
  return { gran, bars, count, inTotal, outTotal, months: monthsFor(bars) };
}

/** Download the buckets (+ TOTAL and, when `months` is known, AVG / MONTH rows) as a UTF-8 CSV. */
export function downloadFlowCsv(bars: FlowBar[], filename: string, months?: number) {
  const head = ["Period", "In (BDT)", "Out (BDT)", "Net (BDT)"];
  const inTotal = bars.reduce((s, b) => s + b.in, 0), outTotal = bars.reduce((s, b) => s + b.out, 0);
  const rows = bars.map((b) => [b.label, b.in, b.out, b.in - b.out]);
  const tail: (string | number)[][] = [["TOTAL", inTotal, outTotal, inTotal - outTotal]];
  if (months && months > 0) tail.push([`AVG / MONTH (${months % 1 ? months.toFixed(1) : months} months)`, Math.round(inTotal / months), Math.round(outTotal / months), Math.round((inTotal - outTotal) / months)]);
  const csv = [head, ...rows, ...tail].map((r) => r.join(",")).join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
