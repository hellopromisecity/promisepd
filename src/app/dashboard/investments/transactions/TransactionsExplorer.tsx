"use client";

/** All Transactions — a rich, interactive explorer:
 *  animated Lakh/Crore summary cards + a monthly in/out chart, search,
 *  a date-range filter (presets + custom, applied on a button), sortable
 *  columns, a fixed-height scroll box with a sticky header, page-size
 *  control and pagination. Rows reuse the add/edit form + delete control. */

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Hash,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ReceiptText,
  Download,
  FileText,
} from "lucide-react";
import { thCls, tdCls, Badge, EmptyState } from "@/components/admin/ui";
import FlowChart from "@/components/admin/FlowChart";
import { downloadFlowCsv, monthsOfDays } from "@/components/admin/flow";
import TxnForm, { type InvestorOption, type TypeOption, type ProjectOption } from "./TxnForm";
import TxnDelete from "./TxnDelete";

export type Row = {
  transaction_id: string;
  uid: string;
  userName: string;
  fid: string | null; // the office File ID — what the team actually knows people by
  phone: string | null;
  type: string;
  operator: string; // + | -
  amount: number;
  date: string; // ISO
  projectId: string | null;
  projectName: string | null;
  rashid: string | null;
  description: string | null;
  /** Cash / Bank / Bkash / Nagad / Rocket (0034; null on older rows). */
  paymentMethod: string | null;
  /** Who in the office recorded it — as the Audit log shows (0034). */
  createdBy: string | null;
  /** The moment it was entered (created_at) — shown under the date as Dhaka
   *  12-hour time, the same clock the Audit log uses. */
  createdAt: string | null;
};

const inputCls = "h-9 rounded-xl border border-border bg-bg-soft px-3 text-sm outline-none focus:border-brand-blue/50";

/** ৳ in market form: 2.24 Cr / 1.10 Lakh / 68,000. */
function compact(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1e7) return `${sign}৳${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${sign}৳${(a / 1e5).toFixed(2)} Lakh`;
  return `${sign}৳${Math.round(a).toLocaleString("en-US")}`;
}
const taka = (n: number) => `৳${Math.round(Number(n) || 0).toLocaleString("en-US")}`;
const fmtDate = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }) : "—");
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
/** "2026-10-28 11:48 AM" (Dhaka) for the CSV — blank when the row has no stamp. */
const fmtStamp = (iso: string | null) => (iso && !Number.isNaN(Date.parse(iso)) ? `${dayKey(iso)} ${fmtTime(iso)}` : "");
// BD calendar day of a timestamp — identical on the server (UTC) and the
// browser (BD), so dates never mismatch during hydration. A raw slice(0,10)
// read midnight-stored rows (T18:00Z) as the previous day on the server.
const dayKey = (iso: string) => (iso ? new Date(new Date(iso).getTime() + 6 * 3600 * 1000).toISOString().slice(0, 10) : "");

type SortKey = "date" | "amount" | "type" | "user";

const DATE_PRESETS = [
  { id: "all", label: "All time" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "this_year", label: "This year" },
  { id: "last_year", label: "Last year" },
  { id: "custom", label: "Custom range" },
] as const;

function presetRange(id: string): { from: string; to: string } {
  const now = new Date();
  const iso = (d: Date) => d.toLocaleDateString("en-CA");
  const y = now.getFullYear();
  if (id === "7d") { const f = new Date(now); f.setDate(f.getDate() - 6); return { from: iso(f), to: iso(now) }; }
  if (id === "30d") { const f = new Date(now); f.setDate(f.getDate() - 29); return { from: iso(f), to: iso(now) }; }
  if (id === "90d") { const f = new Date(now); f.setDate(f.getDate() - 89); return { from: iso(f), to: iso(now) }; }
  if (id === "this_year") return { from: `${y}-01-01`, to: iso(now) };
  if (id === "last_year") return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
  return { from: "", to: "" };
}

/** When the entry was made, Dhaka 12-hour like the Audit log (the owner's ask,
 *  2026-10-28: "date-r niche exact time-o"). Entered on the transaction's own
 *  day → just the clock ("11:48 AM"); on another day (a back-dated entry, or a
 *  row that came in with the July book import) → "added 28 Oct 2026, 11:48 AM"
 *  so the two dates are never confused. Nothing when the row has no stamp. */
function EnteredAt({ r }: { r: Row }) {
  if (!r.createdAt || Number.isNaN(Date.parse(r.createdAt))) return null;
  const clock = fmtTime(r.createdAt);
  const sameDay = dayKey(r.createdAt) === dayKey(r.date);
  const label = sameDay ? clock : `added ${new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" })}, ${clock}`;
  return <p className="text-[11px] text-fg-faint" title={sameDay ? "Time it was entered (Dhaka)" : "Entered on a different day than the transaction date (Dhaka)"}>{label}</p>;
}

export default function TransactionsExplorer({
  rows,
  investors,
  types,
  projects,
}: {
  rows: Row[];
  investors: InvestorOption[];
  types: TypeOption[];
  projects: ProjectOption[];
}) {
  const formProps = { investors, types, projects };

  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  // money-flow filter: everything / savings (+) / withdrawals (−)
  const [flow, setFlow] = useState<"all" | "in" | "out">("all");

  // Date filter: a draft (preset + custom) applied via the Apply button.
  const [draftPreset, setDraftPreset] = useState("all");
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [applied, setApplied] = useState<{ from: string; to: string }>({ from: "", to: "" });

  // rise the flow graph in on first paint
  const [chartIn, setChartIn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setChartIn(true), 60); return () => clearTimeout(t); }, []);

  function applyDateFilter() {
    const r = draftPreset === "custom" ? { from: draftFrom, to: draftTo } : presetRange(draftPreset);
    setApplied(r);
    setPage(1);
  }
  function clearDateFilter() {
    setDraftPreset("all"); setDraftFrom(""); setDraftTo(""); setApplied({ from: "", to: "" }); setPage(1);
  }

  // ── filter (search + applied date + flow) ──
  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const today = dayKey(new Date().toISOString());
    return rows.filter((r) => {
      // Future-dated entries (e.g. a scheduled maturity withdrawal) would
      // otherwise pin themselves to the top of every list — hide them unless
      // the user explicitly filters a range that reaches into the future.
      if (dayKey(r.date) > today && !(applied.to && applied.to > today)) return false;
      if (applied.from && dayKey(r.date) < applied.from) return false;
      if (applied.to && dayKey(r.date) > applied.to) return false;
      if (flow === "in" && r.operator === "-") return false;
      if (flow === "out" && r.operator !== "-") return false;
      if (ql) {
        const hay = `${r.transaction_id} ${r.uid} ${r.fid ?? ""} ${r.phone ?? ""} ${r.userName} ${r.rashid ?? ""} ${r.type} ${r.projectName ?? ""} ${r.paymentMethod ?? ""} ${r.createdBy ?? ""}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
  }, [rows, q, applied, flow]);

  // ── summary over the filtered set ──
  const stats = useMemo(() => {
    let inflow = 0, outflow = 0;
    for (const r of filtered) (r.operator === "-" ? (outflow += r.amount) : (inflow += r.amount));
    return { inflow, outflow, net: inflow - outflow, count: filtered.length };
  }, [filtered]);

  // ── in/out flow chart — granularity follows the selected range ──
  // Short range → daily bars, medium → weekly, long → monthly; every bucket
  // in the range is emitted (even empty ones) so the bars are evenly spaced.
  const chart = useMemo(() => {
    const empty = { gran: "month" as "day" | "week" | "month", bars: [] as { label: string; in: number; out: number }[], months: 0 };
    if (!filtered.length) return empty;
    let fromS = applied.from;
    let toS = applied.to;
    if (!fromS || !toS) {
      // No date filter → the last 12 calendar months ending TODAY (BD day,
      // computed the same way on server and client so hydration matches).
      // Anchoring to the latest transaction let a single future-dated entry
      // (a scheduled maturity withdrawal, a typo) drag the window forward
      // into months that haven't happened yet.
      const today = dayKey(new Date().toISOString());
      const [ty, tm] = today.split("-").map(Number);
      toS = toS || today;
      fromS = fromS || new Date(Date.UTC(ty, tm - 12, 1)).toISOString().slice(0, 10);
    }
    const fromD = new Date(`${fromS}T00:00:00`);
    const toD = new Date(`${toS}T00:00:00`);
    if (Number.isNaN(fromD.getTime()) || Number.isNaN(toD.getTime()) || fromD > toD) return empty;
    const span = (toD.getTime() - fromD.getTime()) / 86400000;
    const gran: "day" | "week" | "month" = span <= 45 ? "day" : span <= 180 ? "week" : "month";

    const keyOf = (iso: string) => {
      const ds = dayKey(iso); // BD day, hydration-safe
      if (gran === "day") return ds;
      if (gran === "month") return ds.slice(0, 7);
      const d = new Date(`${ds}T00:00:00`); d.setDate(d.getDate() - d.getDay()); // week start (Sun)
      return d.toLocaleDateString("en-CA");
    };
    const acc = new Map<string, { in: number; out: number }>();
    for (const r of filtered) {
      const dk = dayKey(r.date);
      if (!dk || dk < fromS || dk > toS) continue;
      const k = keyOf(r.date);
      const e = acc.get(k) ?? { in: 0, out: 0 };
      if (r.operator === "-") e.out += r.amount; else e.in += r.amount;
      acc.set(k, e);
    }

    const bars: { label: string; in: number; out: number }[] = [];
    const push = (key: string, label: string) => { const e = acc.get(key) ?? { in: 0, out: 0 }; bars.push({ label, ...e }); };
    if (gran === "day") {
      for (const d = new Date(fromD); d <= toD; d.setDate(d.getDate() + 1)) push(d.toLocaleDateString("en-CA"), String(d.getDate()));
    } else if (gran === "week") {
      const d = new Date(fromD); d.setDate(d.getDate() - d.getDay());
      for (; d <= toD; d.setDate(d.getDate() + 7)) push(d.toLocaleDateString("en-CA"), d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
    } else {
      const d = new Date(fromD.getFullYear(), fromD.getMonth(), 1);
      const end = new Date(toD.getFullYear(), toD.getMonth(), 1);
      for (; d <= end; d.setMonth(d.getMonth() + 1)) {
        push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, d.toLocaleDateString("en-GB", { month: "short" }));
      }
    }
    // months covered by the range → the chart's "Avg / month" chip
    const months = gran === "month" ? Math.max(1, bars.length) : monthsOfDays(span);
    return { gran, bars, months };
  }, [filtered, applied]);

  // ── sort + paginate ──
  const sorted = useMemo(() => {
    const arr = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      if (sortKey === "amount") return (a.amount - b.amount) * dir;
      if (sortKey === "type") return a.type.localeCompare(b.type) * dir;
      if (sortKey === "user") return a.userName.localeCompare(b.userName) * dir;
      return (new Date(a.date).getTime() - new Date(b.date).getTime()) * dir;
    });
    return arr;
  }, [filtered, sortKey, sortDir]);

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / perPage));
  const curPage = Math.min(page, pageCount);
  const start = (curPage - 1) * perPage;
  const pageRows = sorted.slice(start, start + perPage);

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(k); setSortDir(k === "date" || k === "amount" ? "desc" : "asc"); }
  }
  const SortIcon = ({ k }: { k: SortKey }) =>
    sortKey !== k ? <ArrowUpDown className="h-3 w-3 opacity-40" /> : sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;

  // ── exports (operate on the current filtered + sorted set) ──
  const rangeLabel = applied.from || applied.to ? `${applied.from || "start"}_${applied.to || "now"}` : "all-time";
  function exportCSV() {
    const head = ["Date", "Added at", "ID", "Receipt", "User", "File ID", "Mobile", "UID", "Type", "Direction", "Amount", "Method", "Project", "Added by"];
    const body = sorted.map((r) => [
      dayKey(r.date), fmtStamp(r.createdAt), r.transaction_id, r.rashid ?? "", r.userName, r.fid ?? "", r.phone ?? "", r.uid, r.type,
      r.operator === "-" ? "out" : "in", r.amount, r.paymentMethod ?? "", r.projectName ?? "", r.createdBy ?? "",
    ]);
    const csv = [head, ...body].map((row) => row.map((c) => { const v = String(c ?? ""); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(",")).join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `${flow === "in" ? "savings" : flow === "out" ? "withdrawals" : "transactions"}-${rangeLabel}.csv`; a.click(); URL.revokeObjectURL(url);
  }
  async function exportPDF() {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    const money = (n: number) => "Tk " + Math.round(n).toLocaleString("en-US");
    const cols = [
      { k: "date", t: "Date", x: 40, w: 70 }, { k: "id", t: "ID", x: 112, w: 72 },
      { k: "user", t: "User", x: 184, w: 170 }, { k: "type", t: "Type", x: 354, w: 110 },
      { k: "amount", t: "Amount", x: 474, w: 92, r: true }, { k: "project", t: "Project", x: 572, w: 230 },
    ];
    const drawHeader = () => {
      doc.setFillColor(24, 71, 161); doc.rect(0, 0, W, 50, "F");
      doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(15);
      doc.text("PromisePD — Transactions", 40, 32);
      doc.setFontSize(9); doc.setFont("helvetica", "normal");
      doc.text(`${stats.count} txns  •  In ${money(stats.inflow)}  •  Out ${money(stats.outflow)}  •  Net ${money(stats.net)}`, W - 40, 32, { align: "right" });
      doc.setFillColor(238, 241, 246); doc.rect(0, 56, W, 20, "F");
      doc.setTextColor(60, 60, 60); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
      for (const c of cols) doc.text(c.t, c.r ? c.x + c.w - 4 : c.x, 70, { align: c.r ? "right" : "left" });
    };
    drawHeader();
    let y = 92; doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
    sorted.forEach((r, i) => {
      if (y > H - 28) { doc.addPage(); drawHeader(); y = 92; }
      if (i % 2 === 0) { doc.setFillColor(249, 250, 252); doc.rect(0, y - 10, W, 16, "F"); }
      doc.setTextColor(30, 30, 30);
      const out = r.operator === "-";
      const cell: Record<string, string> = {
        date: dayKey(r.date), id: r.transaction_id, user: (r.userName || "").slice(0, 38),
        type: r.type, amount: (out ? "-" : "+") + money(r.amount), project: (r.projectName || "").slice(0, 46),
      };
      for (const c of cols) doc.text(cell[c.k], c.r ? c.x + c.w - 4 : c.x, y, { align: c.r ? "right" : "left" });
      y += 16;
    });
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) { doc.setPage(p); doc.setTextColor(150, 150, 150); doc.setFontSize(8); doc.text(`Generated ${new Date().toLocaleString("en-GB")}  •  Page ${p}/${pages}`, W / 2, H - 14, { align: "center" }); }
    doc.save(`${flow === "in" ? "savings" : flow === "out" ? "withdrawals" : "transactions"}-${rangeLabel}.pdf`);
  }

  const STAT = [
    { label: "Inflow", value: stats.inflow, sub: "deposits, profit…", icon: ArrowDownLeft, cls: "text-emerald-600", ring: "from-emerald-50" },
    { label: "Outflow", value: stats.outflow, sub: "withdrawals, fees…", icon: ArrowUpRight, cls: "text-brand-red-dark", ring: "from-brand-red-tint" },
    { label: "Net", value: stats.net, sub: "in − out", icon: Scale, cls: "text-brand-blue", ring: "from-brand-blue-tint" },
    { label: "Transactions", value: stats.count, sub: "in view", icon: Hash, cls: "text-fg", ring: "from-bg-soft", isCount: true },
  ];

  return (
    <div className="space-y-5">
      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STAT.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ y: -4 }}
            transition={{ duration: 0.3, delay: i * 0.05 }}
            className={`group overflow-hidden rounded-2xl border border-border bg-gradient-to-br ${s.ring} to-bg p-4 transition-shadow hover:shadow-lg`}
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-muted">{s.label}</p>
              <span className={`grid h-8 w-8 place-items-center rounded-lg bg-bg/70 ${s.cls} transition-transform duration-300 group-hover:scale-110`}>
                <s.icon className="h-4 w-4" />
              </span>
            </div>
            <p className={`mt-1.5 text-xl font-extrabold tabular-nums sm:text-2xl ${s.cls}`}>
              {s.isCount ? s.value.toLocaleString("en-US") : compact(s.value)}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-fg-faint">{s.sub}</p>
          </motion.div>
        ))}
      </div>

      {/* Flow chart — the Dashboard's chart (In / Out / Net on hover, CSV);
          daily / weekly / monthly depending on the selected range */}
      <FlowChart
        flow={chart.bars}
        on={chartIn}
        title={chart.gran === "day" ? "Daily flow" : chart.gran === "week" ? "Weekly flow" : "Monthly flow"}
        subtitle={applied.from && applied.to ? `${applied.from} → ${applied.to}` : "last 12 months"}
        count={stats.count}
        months={chart.months}
        onExport={() => downloadFlowCsv(chart.bars, `transactions-flow-${applied.from && applied.to ? `${applied.from}-${applied.to}` : "last-12-months"}.csv`, chart.months)}
        gradientId="txnFlowIn"
      />

      {/* Toolbar: search + date filter + per-page + add */}
      <div className="space-y-3 rounded-2xl border border-border bg-bg p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-border bg-bg-soft px-3">
            <Search className="h-4 w-4 shrink-0 text-fg-faint" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search by ID, user, receipt, project…" className="h-9 w-full bg-transparent text-sm outline-none" />
          </div>
          {/* money-flow filter — feeds the table, cards, chart AND exports */}
          <select
            value={flow}
            onChange={(e) => { setFlow(e.target.value as "all" | "in" | "out"); setPage(1); }}
            className={`${inputCls} font-semibold ${flow === "in" ? "text-emerald-600" : flow === "out" ? "text-brand-red" : ""}`}
          >
            <option value="all">All Transactions</option>
            <option value="in">All Savings</option>
            <option value="out">All Withdrawal</option>
          </select>
          {/* no "Add transaction" here (the owner's ask, 2026-12-18): every kind of
              transaction is entered from Projectify → All Customers. Editing and
              deleting a row stay. */}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={draftPreset} onChange={(e) => setDraftPreset(e.target.value)} className={inputCls}>
            {DATE_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          {draftPreset === "custom" && (
            <>
              <input type="date" value={draftFrom} onChange={(e) => setDraftFrom(e.target.value)} className={inputCls} />
              <span className="text-fg-faint">–</span>
              <input type="date" value={draftTo} onChange={(e) => setDraftTo(e.target.value)} className={inputCls} />
            </>
          )}
          <button type="button" onClick={applyDateFilter} className="h-9 rounded-xl bg-brand-blue px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-dark">Apply</button>
          {(applied.from || applied.to) && (
            <button type="button" onClick={clearDateFilter} className="h-9 rounded-xl border border-border px-3 text-sm font-semibold text-fg-muted hover:bg-bg-soft">Clear</button>
          )}
          <button type="button" onClick={exportCSV} title="Export CSV (current filter)" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-fg transition-colors hover:-translate-y-0.5 hover:border-emerald-500/40 hover:text-emerald-600">
            <Download className="h-4 w-4" /> CSV
          </button>
          <button type="button" onClick={exportPDF} title="Export PDF (current filter)" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-fg transition-colors hover:-translate-y-0.5 hover:border-brand-red/40 hover:text-brand-red">
            <FileText className="h-4 w-4" /> PDF
          </button>
          <div className="ml-auto flex items-center gap-2 text-sm text-fg-muted">
            <span className="hidden sm:inline">Per page</span>
            <select value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }} className={inputCls}>
              {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Table (fixed-height scroll box, sticky header) */}
      {total === 0 ? (
        <EmptyState icon={ReceiptText} title="No transactions" message="Try a different search or date range." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-bg">
          <div className="max-h-[58vh] overflow-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-bg-soft">
                <tr>
                  <th className={thCls}>ID / Receipt</th>
                  <th className={`${thCls} cursor-pointer select-none`} onClick={() => toggleSort("user")}><span className="inline-flex items-center gap-1">User <SortIcon k="user" /></span></th>
                  <th className={`${thCls} cursor-pointer select-none`} onClick={() => toggleSort("date")}><span className="inline-flex items-center gap-1">Date <SortIcon k="date" /></span></th>
                  <th className={`${thCls} cursor-pointer select-none`} onClick={() => toggleSort("type")}><span className="inline-flex items-center gap-1">Type <SortIcon k="type" /></span></th>
                  <th className={`${thCls} cursor-pointer select-none text-right`} onClick={() => toggleSort("amount")}><span className="inline-flex items-center gap-1">Amount <SortIcon k="amount" /></span></th>
                  <th className={thCls}>Project</th>
                  <th className={`${thCls} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => {
                  const minus = r.operator === "-";
                  return (
                    <tr key={r.transaction_id} className="hover:bg-bg-soft/60">
                      <td className={`${tdCls} whitespace-nowrap font-mono text-xs`}>
                        <p className="font-semibold text-fg">{r.transaction_id}</p>
                        {r.rashid && <p className="text-fg-faint">{r.rashid}</p>}
                      </td>
                      <td className={tdCls}>
                        {/* the office knows people by FILE, not UID — File ID
                            first (UID only when there's no file), mobile below */}
                        <p className="font-mono text-[11px] text-fg-faint">{r.fid ? `File ${r.fid}` : r.uid}</p>
                        <p className="font-semibold text-fg">{r.userName || "—"}</p>
                        {r.phone && <p className="text-[11px] text-fg-muted">{r.phone}</p>}
                      </td>
                      <td className={`${tdCls} whitespace-nowrap text-fg-muted`}>
                        <p>{fmtDate(r.date)}</p>
                        {/* the exact moment it was entered — Dhaka, 12-hour, like the Audit log */}
                        <EnteredAt r={r} />
                        {/* who recorded it — the Audit log's actor, under the date */}
                        {r.createdBy && <p className="text-[11px] text-fg-faint">by {r.createdBy}</p>}
                      </td>
                      <td className={tdCls}><Badge tone={minus ? "danger" : "success"}>{r.type}</Badge></td>
                      <td className={`${tdCls} whitespace-nowrap text-right font-bold ${minus ? "text-brand-red-dark" : "text-emerald-600"}`}>
                        <p>{minus ? "−" : "+"}{taka(r.amount)}</p>
                        {/* how the money moved — Cash / Bank / Bkash / Nagad / Rocket */}
                        {r.paymentMethod && <p className="text-[11px] font-semibold text-fg-muted">{r.paymentMethod}</p>}
                      </td>
                      <td className={`${tdCls} text-fg-muted`}>{r.projectName ?? "—"}</td>
                      <td className={tdCls}>
                        <div className="flex items-center justify-end gap-1">
                          <TxnForm {...formProps} txn={{ transaction_id: r.transaction_id, uid: r.uid, type: r.type, amount: r.amount, date: (r.date || "").slice(0, 10), project_id: r.projectId, rashid_number: r.rashid, description: r.description, payment_method: r.paymentMethod }} />
                          <TxnDelete id={r.transaction_id} label={r.transaction_id} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-sm">
            <span className="text-fg-muted">
              Showing <b className="text-fg">{start + 1}</b>–<b className="text-fg">{Math.min(start + perPage, total)}</b> of <b className="text-fg">{total.toLocaleString("en-US")}</b>
            </span>
            <div className="flex items-center gap-1">
              <PageBtn disabled={curPage <= 1} onClick={() => setPage(curPage - 1)}>«</PageBtn>
              {pageNumbers(curPage, pageCount).map((p, i) =>
                p === "…" ? (
                  <span key={`e${i}`} className="px-2 text-fg-faint">…</span>
                ) : (
                  <PageBtn key={p} active={p === curPage} onClick={() => setPage(p as number)}>{p}</PageBtn>
                ),
              )}
              <PageBtn disabled={curPage >= pageCount} onClick={() => setPage(curPage + 1)}>»</PageBtn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PageBtn({ children, active, disabled, onClick }: { children: React.ReactNode; active?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm font-semibold transition-colors disabled:opacity-40 ${
        active ? "bg-brand-blue text-white" : "border border-border text-fg-muted hover:bg-bg-soft hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

/** 1 … 4 5 [6] 7 8 … 41 — compact page list. */
function pageNumbers(cur: number, count: number): (number | "…")[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  const lo = Math.max(2, cur - 1);
  const hi = Math.min(count - 1, cur + 1);
  if (lo > 2) out.push("…");
  for (let i = lo; i <= hi; i++) out.push(i);
  if (hi < count - 1) out.push("…");
  out.push(count);
  return out;
}
