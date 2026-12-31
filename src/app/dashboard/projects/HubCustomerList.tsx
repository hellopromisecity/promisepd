"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, Download, X, Loader2, ArrowUpDown, Phone, MapPin, UserCheck, Receipt, Eye, Pencil, Trash2, Plus, UserPlus, Check, Send, Link2, MessageSquare } from "lucide-react";
import { Card, TableShell, thCls, tdCls } from "@/components/admin/ui";
import { confirmDialog } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toast";
import PaymentMethodPicker from "@/components/admin/PaymentMethodPicker";
import FilterDropdown from "@/components/admin/FilterDropdown";
import { fileDue, todayBD, NO_DUE, type FileDue } from "@/lib/dues";
import { typesAtoZ } from "@/lib/type-order";
import { DUE_TEMPLATES, DUE_PLACEHOLDERS, dueKindAmount, fillDueTemplate, smsSegments, hasBdMobile, waNumber, waLink, type DueKind } from "@/lib/due-message";
import WhatsAppIcon from "@/components/admin/WhatsAppIcon";
import {
  getHubCustomerDetail, listReferenceOfficers, listTxnTypes, createHubCustomer, updateHubCustomer,
  archiveHubHolding, addHubPayment, updateHubPayment, deleteHubPayment, pushDepositProfit, pushDueSms,
  linkHubToInvestor, searchInvestors, type RefOfficer, type CustomerInput, type TxnType, type InvestorHit,
} from "@/app/actions/hub";
import type { HubCustomer, HubPayment } from "@/lib/hub";

export type HubProject = { key: string; name: string; type: string; sort: number };

const fmt = (n: number) => "৳" + (Math.round(Number(n) || 0) || 0).toLocaleString("en-IN");
const fmtDate = (iso: string | null) => { if (!iso) return "—"; try { return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); } catch { return iso; } };
/** Deposit "remaining balance" — money still in the company after every
 *  withdrawal: total paid + dividend − withdrawn. */
const depRemain = (c: HubCustomer) => c.total_paid + c.dividend - c.withdrawn;
const inputCls = "w-full rounded-xl border border-border bg-bg-soft px-3 py-2.5 text-sm text-fg outline-none focus:border-brand-blue/50";
const labelCls = "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-fg-muted";

type SortKey = "paid" | "name" | "remaining" | "joining" | "profit" | "withdrawn" | "price" | "decimal" | "duenow" | "months" | "bookingdue";

/** A real-estate file's "T. Paid": what the customer holds in it NOW — paid in
 *  minus anything refunded. Selling price − this = the due, always. */
const netPaid = (c: HubCustomer) => c.total_paid - c.withdrawn;

/** Where a real-estate file stands, for the page's filter (the owner's ask,
 *  2026-12-14). The three add up to every file:
 *   paying    — the customer holds money in it now
 *   withdrawn — they paid, took it all back, and the balance is 0
 *   unpaid    — no payment has ever been recorded */
type FileStatus = "paying" | "withdrawn" | "unpaid";
const fileStatus = (c: HubCustomer): FileStatus => (netPaid(c) > 0 ? "paying" : c.withdrawn > 0 || c.total_paid > 0 ? "withdrawn" : "unpaid");

/** The real-estate pages' Due filter (the owner's ask, 2026-12-15). The rules
 *  live in src/lib/dues.ts; this is which files each choice lists and which
 *  amount it adds up. */
type DueFilter = "none" | "total" | "till" | "m3" | "m6" | "booking";
const DUE_LABEL: Record<DueFilter, string> = {
  none: "No due filter", total: "Total due", till: "Due till this month",
  m3: "More than 3 months due", m6: "More than 6 months due", booking: "Booking money due",
};
const DUE_HELP: Record<DueFilter, string> = {
  none: "",
  total: "Selling price minus what has been paid.",
  till: "Against the plan on each file: booking money, then one monthly installment for every month since joining up to this month (and a yearly installment every 12 months).",
  m3: "Months due = monthly installments the payments so far do not cover. The amount is everything due till this month.",
  m6: "Months due = monthly installments the payments so far do not cover. The amount is everything due till this month.",
  booking: "Booking money set on the file, minus what the customer has paid so far.",
};
const dueMatch = (c: HubCustomer, f: DueFilter, d: FileDue) =>
  f === "none" ? true : f === "total" ? c.total_remaining > 0 : f === "till" ? d.dueNow > 0 : f === "m3" ? d.monthsDue > 3 : f === "m6" ? d.monthsDue > 6 : d.bookingDue > 0;
const dueAmount = (c: HubCustomer, f: DueFilter, d: FileDue) => (f === "none" ? 0 : f === "total" ? Math.max(0, c.total_remaining) : f === "booking" ? d.bookingDue : d.dueNow);
const compactTk = (n: number) => { const a = Math.abs(n); return a >= 1e7 ? `৳${(n / 1e7).toFixed(2)} Cr` : a >= 1e5 ? `৳${(n / 1e5).toFixed(2)} L` : fmt(n); };
/** Promise City land size in decimals (শতাংশ): bio.decimal (the form) or
 *  bio.flat_size (the book import kept the decimals there). null = unknown. */
const decOf = (c: HubCustomer): number | null => {
  const v = c.bio?.decimal ?? c.bio?.flat_size;
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : null;
};
/** Promise City's Decimal filter (the owner's ask, 2026-12-27): the three plot
 *  sizes sold as standard, and Mixed for every other size. A file with no
 *  decimal written is in none of them, so it is listed on its own. */
const PLOT_SIZES = ["6", "9", "15"];
const decGroup = (c: HubCustomer): string => {
  const d = decOf(c);
  return d == null ? "none" : PLOT_SIZES.includes(String(d)) ? String(d) : "mixed";
};
const fmtDec = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

export default function HubCustomerList({ customers, project, projects, profits, profitOpen, filterNote, initialQ }: {
  customers: HubCustomer[]; project: HubProject; projects?: HubProject[]; profits?: Record<string, number>;
  /** Per member, the part of `profits` not yet written in the khata. "Remaining"
   *  adds this, not the whole profit: a written profit row is already in c.dividend. */
  profitOpen?: Record<string, number>;
  /** Start with the search box filled (the project page's ?q=…). */
  initialQ?: string;
  /** External filter already applied to `customers` (e.g. a clicked "New customers" month) — shown as a chip with a clear button. */
  filterNote?: { label: string; onClear: () => void };
}) {
  const isAll = !!projects;
  const [q, setQ] = useState(initialQ ?? "");
  const [projFilter, setProjFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("remaining");
  const [asc, setAsc] = useState(false);
  const [view, setView] = useState<HubCustomer | null>(null);
  // SMS about a due: one customer (the row's SMS button) or everyone listed (Due Push SMS)
  const [duePush, setDuePush] = useState<{ targets: HubCustomer[]; single: boolean } | null>(null);
  const [pushing, setPushing] = useState(false);
  const isDeposit = project.type === "deposit";
  // what "remaining" adds on top of the khata's own figures (see profitOpen)
  const openOf = useCallback((id: string) => (profitOpen ? profitOpen[id] ?? 0 : profits?.[id] ?? 0), [profitOpen, profits]);
  // Real-estate pages open on the paying files. A page reached with a search
  // already filled in (a link to one file) starts on everyone, so the file it
  // names is never hidden. While a "New customers" month is on, the list starts
  // on everyone too — the tower promised that month's customers, all of them.
  const [status, setStatus] = useState<"all" | FileStatus>(initialQ ? "all" : "paying");
  const [monthStatus, setMonthStatus] = useState<"all" | FileStatus>("all");
  const st = isDeposit ? "all" : filterNote ? monthStatus : status;
  const statusOptions = useMemo(() => {
    const n = { paying: 0, withdrawn: 0, unpaid: 0 };
    for (const c of customers) n[fileStatus(c)]++;
    return [
      { value: "all", label: "All customers", count: customers.length },
      { value: "paying", label: "Paying", count: n.paying },
      { value: "withdrawn", label: "Withdrawn", count: n.withdrawn },
      // listed only when there are any, so the three always add up to All
      ...(n.unpaid ? [{ value: "unpaid", label: "No payment yet", count: n.unpaid }] : []),
    ];
  }, [customers]);
  // ── Decimal filter (Promise City only) — combines with the status filter above ──
  const isLand = project.key === "promise-city"; // plots: a Decimal column after T. Due
  const [plot, setPlot] = useState("all");
  const plotF = isLand ? plot : "all";
  // ── Due filter (real estate only) — combines with both of them ──
  const [due, setDue] = useState<DueFilter>("none");
  const dueF: DueFilter = isDeposit ? "none" : due;
  const showSchedule = dueF === "till" || dueF === "m3" || dueF === "m6";
  const today = todayBD();
  const dues = useMemo(() => new Map(customers.map((c) => [c.id, fileDue(c, today)])), [customers, today]);
  const dueOf = (c: HubCustomer) => dues.get(c.id) ?? NO_DUE;
  // which due a WhatsApp / SMS talks about: the chosen Due filter, or the total due when none is chosen
  const msgKind: DueKind = dueF === "none" ? "total" : dueF;
  const msgAmount = (c: HubCustomer) => dueKindAmount(msgKind, c, dueOf(c));
  const ofStatus = useMemo(() => (st === "all" ? customers : customers.filter((c) => fileStatus(c) === st)), [customers, st]);
  const plotOptions = useMemo(() => {
    const n: Record<string, number> = {};
    for (const c of ofStatus) { const g = decGroup(c); n[g] = (n[g] ?? 0) + 1; }
    return [
      { value: "all", label: "All decimals", count: ofStatus.length },
      ...PLOT_SIZES.map((s) => ({ value: s, label: `${s} decimal`, count: n[s] ?? 0 })),
      { value: "mixed", label: "Mixed", count: n.mixed ?? 0, sub: "Every other size" },
      // listed only when there are any (or it is the one chosen), so the groups always add up
      ...(n.none || plotF === "none" ? [{ value: "none", label: "No decimal written", count: n.none ?? 0 }] : []),
    ];
  }, [ofStatus, plotF]);
  // the files of the chosen status and decimal — what the Due choices count, and are checked against
  const inStatus = useMemo(() => (plotF === "all" ? ofStatus : ofStatus.filter((c) => decGroup(c) === plotF)), [ofStatus, plotF]);
  const dueOptions = useMemo(() => {
    const opt = (value: DueFilter) => {
      let count = 0, sum = 0;
      for (const c of inStatus) { const d = dues.get(c.id) ?? NO_DUE; if (dueMatch(c, value, d)) { count++; sum += dueAmount(c, value, d); } }
      return { value, label: DUE_LABEL[value], count, sub: count ? compactTk(sum) : undefined };
    };
    return [{ value: "none", label: DUE_LABEL.none, count: inStatus.length }, opt("total"), opt("till"), opt("m3"), opt("m6"), opt("booking")];
  }, [inStatus, dues]);
  // files the chosen Due filter cannot judge: nothing written on them to check against
  const unchecked = dueF === "booking" ? inStatus.filter((c) => (dues.get(c.id) ?? NO_DUE).bookingMoney <= 0).length
    : showSchedule ? inStatus.filter((c) => !(dues.get(c.id) ?? NO_DUE).hasPlan).length : 0;
  /** A Due choice lists the biggest amount first; leaving it returns to the usual order. */
  const pickDue = (v: string) => {
    const f = v as DueFilter;
    setDue(f);
    setAsc(false);
    setSortKey(f === "booking" ? "bookingdue" : f === "till" || f === "m3" || f === "m6" ? "duenow" : "remaining");
  };

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    let r = customers.filter((c) => !term || `${c.name} ${c.file_no ?? ""} ${c.mobile ?? ""} ${c.district ?? ""} ${c.reference ?? ""} ${c.project_name}`.toLowerCase().includes(term));
    if (isAll && projFilter !== "all") r = r.filter((c) => c.project_key === projFilter);
    if (st !== "all") r = r.filter((c) => fileStatus(c) === st);
    if (plotF !== "all") r = r.filter((c) => decGroup(c) === plotF);
    if (dueF !== "none") r = r.filter((c) => dueMatch(c, dueF, dues.get(c.id) ?? NO_DUE));
    return [...r].sort((a, b) => {
      let d = 0;
      if (sortKey === "paid") d = isDeposit ? a.total_paid - b.total_paid : netPaid(a) - netPaid(b);
      else if (sortKey === "remaining") d = isDeposit ? (depRemain(a) + openOf(a.id)) - (depRemain(b) + openOf(b.id)) : a.total_remaining - b.total_remaining;
      else if (sortKey === "withdrawn") d = a.withdrawn - b.withdrawn;
      else if (sortKey === "price") d = a.total_price - b.total_price;
      else if (sortKey === "decimal") d = (decOf(a) ?? -1) - (decOf(b) ?? -1);
      else if (sortKey === "name") d = a.name.localeCompare(b.name);
      else if (sortKey === "joining") d = (a.joining_date ?? "").localeCompare(b.joining_date ?? "");
      else if (sortKey === "profit") d = (profits?.[a.id] ?? 0) - (profits?.[b.id] ?? 0);
      else if (sortKey === "duenow") d = (dues.get(a.id)?.dueNow ?? 0) - (dues.get(b.id)?.dueNow ?? 0);
      else if (sortKey === "months") d = (dues.get(a.id)?.monthsDue ?? 0) - (dues.get(b.id)?.monthsDue ?? 0);
      else if (sortKey === "bookingdue") d = (dues.get(a.id)?.bookingDue ?? 0) - (dues.get(b.id)?.bookingDue ?? 0);
      return asc ? d : -d;
    });
  }, [customers, q, sortKey, asc, isAll, projFilter, profits, openOf, st, plotF, dueF, dues, isDeposit]);

  const setSort = (k: SortKey) => { if (sortKey === k) setAsc((v) => !v); else { setSortKey(k); setAsc(false); } };
  // a plain render helper, not a component: it holds no state, and a component
  // declared inside the render would be re-created (and remounted) every time
  const sortH = (k: SortKey, label: string, right?: boolean) => (
    <button onClick={() => setSort(k)} className={`inline-flex items-center gap-1 ${right ? "flex-row-reverse" : ""} ${sortKey === k ? "text-brand-blue" : "hover:text-fg"}`}>{label}<ArrowUpDown className="h-3 w-3" /></button>
  );

  function exportCsv() {
    const base = ["#", "Name", "File", "Mobile", "District", "Reference"];
    const head = isDeposit
      ? [...base, "Total paid", "Profit", "Total withdrawn", "Remaining balance"]
      : [...base, "Joining", ...(isLand ? [] : ["No. of Share"]), "T. Selling Price", "T. Paid", "T. Due", ...(isLand ? ["Decimal"] : []), ...(dueF !== "none" ? ["Due till this month", "Months due", "Booking money due"] : [])];
    const lines = [head.join(",")];
    rows.forEach((c, i) => {
      const baseVals = [i + 1, c.name, c.file_no ?? "", c.mobile ?? "", c.district ?? "", c.reference ?? ""];
      const money = isDeposit
        ? [c.total_paid, Math.round(profits?.[c.id] || 0), c.withdrawn, depRemain(c) + Math.round(openOf(c.id))]
        : [c.joining_date ?? "", ...(isLand ? [] : [String(c.bio?.shares ?? "").trim()]), c.total_price, netPaid(c), c.total_remaining, ...(isLand ? [decOf(c) ?? ""] : []), ...(dueF !== "none" ? [dueOf(c).dueNow, dueOf(c).hasPlan ? dueOf(c).monthsDue : "", dueOf(c).bookingDue] : [])];
      lines.push([...baseVals, ...money].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(","));
    });
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const u = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = u; a.download = `${project.key}-customers.csv`; a.click(); URL.revokeObjectURL(u);
  }

  const iconBtn = "grid h-8 w-8 place-items-center rounded-lg border border-border text-fg-faint transition-colors";

  return (
    <Card pad={false}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-border bg-bg-soft px-3 py-2">
          <Search className="h-4 w-4 text-fg-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, file, mobile, district, officer…" className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-fg-faint" />
        </div>
        {isAll && projects && (
          <select value={projFilter} onChange={(e) => setProjFilter(e.target.value)} className="rounded-xl border border-border bg-bg px-3 py-2 text-sm font-medium text-fg">
            <option value="all">All projects</option>
            {projects.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        )}
        {isLand && (
          <FilterDropdown value={plotF} label={plotF === "all" ? "Decimal" : undefined} onChange={setPlot} options={plotOptions} title="Filter by plot size" />
        )}
        {!isDeposit && (
          <FilterDropdown value={st} onChange={(v) => (filterNote ? setMonthStatus : setStatus)(v as "all" | FileStatus)} options={statusOptions} title="Filter customers" />
        )}
        {!isDeposit && (
          <FilterDropdown wide value={dueF} label={dueF === "none" ? "Due" : undefined} onChange={pickDue} options={dueOptions} title="Filter by what is due" />
        )}
        <div className="flex items-center gap-2 text-sm text-fg-muted">
          {filterNote && (
            <button type="button" onClick={filterNote.onClear} title="Clear this filter" className="inline-flex items-center gap-1.5 rounded-full border border-brand-blue/30 bg-brand-blue-tint px-2.5 py-1 text-xs font-semibold text-brand-blue transition-colors hover:border-brand-blue/60">
              {filterNote.label} <X className="h-3.5 w-3.5" />
            </button>
          )}
          <span className="tabular-nums">{rows.length} of {customers.length}</span>
          <button onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2 text-sm font-semibold text-fg hover:border-brand-blue/40"><Download className="h-4 w-4" /> Export</button>
          {isDeposit && (
            <button onClick={() => setPushing(true)} title="Text every member their profit" className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700 hover:bg-amber-100"><Send className="h-4 w-4" /> Profit Push</button>
          )}
          {/* no "Add customer" here any more — customers are added from All Customers
              (the owner's ask, 2026-12-15). Real estate gets Due Push SMS in its place. */}
          {!isDeposit && (
            <button onClick={() => setDuePush({ targets: rows.filter((c) => msgAmount(c) > 0), single: false })} disabled={!rows.some((c) => msgAmount(c) > 0)} title="Text everyone in this list what they owe" className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue px-3 py-2 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark disabled:cursor-not-allowed disabled:opacity-50"><Send className="h-4 w-4" /> Due Push SMS</button>
          )}
        </div>
      </div>

      {dueF !== "none" && (
        <div className="mx-5 mb-4 flex flex-wrap items-start justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-sm text-fg">
          <span className="min-w-0 flex-1">
            <b>{rows.length}</b> customer{rows.length === 1 ? "" : "s"} · <b>{DUE_LABEL[dueF]}</b> — <b>{fmt(rows.reduce((sum, c) => sum + dueAmount(c, dueF, dueOf(c)), 0))}</b>. <span className="text-fg-muted">{DUE_HELP[dueF]}</span>
            {unchecked > 0 && (
              <span className="mt-1 block text-xs text-amber-700">
                {unchecked} of the {inStatus.length} files in this list have no {dueF === "booking" ? "booking money" : "monthly installment (or joining date)"} written on them, so they cannot be checked. Fill it in on the file from All Customers.
              </span>
            )}
          </span>
          <button type="button" onClick={() => pickDue("none")} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/50 bg-bg px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-500/10"><X className="h-3.5 w-3.5" /> Clear</button>
        </div>
      )}

      <TableShell>
        <table className="w-full min-w-[680px] text-sm">
          <thead>
            <tr>
              <th className={`${thCls} w-10`}>#</th>
              <th className={thCls}>{sortH("name", "Customer")}</th>
              {isAll && <th className={thCls}>Project</th>}
              {isDeposit ? (
                /* Deposit schemes read as the MD's ledger: Paid → Profit →
                   Withdrawn → Remain (what is still in the company, last). */
                <>
                  <th className={`${thCls} text-right`}>{sortH("paid", "T. Paid", true)}</th>
                  <th className={`${thCls} text-right`}>{sortH("profit", "Profit", true)}</th>
                  <th className={`${thCls} text-right`}>{sortH("withdrawn", "T. Withdrawn", true)}</th>
                  <th className={`${thCls} text-right`}>{sortH("remaining", "T. Remain", true)}</th>
                </>
              ) : (
                /* Real estate, the owner's reading order (2026-12-14): Joined →
                   T. Selling Price → T. Paid → T. Due (5 lakh price, 3 lakh paid →
                   2 lakh due). T. Paid is what the customer holds NOW (paid minus
                   anything refunded), so the three always add up. */
                <>
                  <th className={`${thCls} text-right`}>{sortH("joining", "Joined", true)}</th>
                  <th className={`${thCls} text-right`} title="Total selling price — the contract price of this file">{sortH("price", "T. Selling Price", true)}</th>
                  <th className={`${thCls} text-right`} title="Total paid — what the customer has in this file now (paid minus anything refunded)">{sortH("paid", "T. Paid", true)}</th>
                  <th className={`${thCls} text-right`} title="Total due — selling price minus paid">{sortH("remaining", "T. Due", true)}</th>
                  {showSchedule && (
                    <>
                      <th className={`${thCls} text-right`} title="Everything the file's plan asks for up to this month, minus what is paid">{sortH("duenow", "Due till now", true)}</th>
                      <th className={`${thCls} text-right`} title="Monthly installments the payments so far do not cover">{sortH("months", "Months due", true)}</th>
                    </>
                  )}
                  {dueF === "booking" && <th className={`${thCls} text-right`} title="Booking money set on the file, minus what is paid">{sortH("bookingdue", "Booking due", true)}</th>}
                  {isLand && <th className={`${thCls} text-right`}>{sortH("decimal", "Decimal", true)}</th>}
                </>
              )}
              <th className={`${thCls} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={(isAll ? 1 : 0) + 7 + (isLand ? 1 : 0) + (showSchedule ? 2 : 0) + (dueF === "booking" ? 1 : 0)} className="px-4 py-10 text-center text-fg-muted">{dueF !== "none" ? "No customer in this list matches the due filter." : plotF !== "all" ? "No customer in this list has this plot size." : st !== "all" && customers.length ? "No customers match — try All customers in the filter." : "No customers match."}</td></tr>
            ) : rows.map((c, i) => (
              <tr key={c.id} className="align-top transition-colors hover:bg-bg-soft">
                <td className={`${tdCls} pt-4 text-fg-faint`}>{i + 1}</td>
                <td className={tdCls}>
                  <div className="font-semibold text-fg">{c.name || "—"} <span className="ml-1 text-[11px] font-normal text-fg-faint">File {c.file_no ?? "—"}</span></div>
                  <div className="mt-0.5 space-y-0.5 text-[11px] text-fg-muted">
                    <div className="flex items-center gap-1"><Phone className="h-3 w-3 text-fg-faint" /> {c.mobile ?? "—"}</div>
                    <div className="flex items-center gap-1"><MapPin className="h-3 w-3 text-fg-faint" /> {c.district ?? "—"}</div>
                    <div className="flex items-center gap-1"><UserCheck className="h-3 w-3 text-fg-faint" /> {c.reference ?? "—"}</div>
                  </div>
                </td>
                {isAll && <td className={`${tdCls} pt-4 text-fg-muted`}>{c.project_name}</td>}
                {isDeposit ? (
                  /* Paid → Profit → Withdrawn → Remain. Profit = THIS cycle's
                     accrued dividend (the announced figure); past credited
                     dividends live inside Remain = paid + dividend − withdrawn + accrued. */
                  <>
                    <td className={`${tdCls} pt-4 text-right tabular-nums text-brand-blue`}>{fmt(c.total_paid)}</td>
                    <td className={`${tdCls} pt-4 text-right font-bold tabular-nums text-emerald-600`}>{profits?.[c.id] ? fmt(profits[c.id]) : "—"}</td>
                    <td className={`${tdCls} pt-4 text-right tabular-nums ${c.withdrawn ? "text-brand-red" : "text-fg-faint"}`}>{c.withdrawn ? fmt(c.withdrawn) : "—"}</td>
                    <td className={`${tdCls} pt-4 text-right font-bold tabular-nums text-fg`}>{fmt(depRemain(c) + openOf(c.id))}</td>
                  </>
                ) : (
                  /* Real estate: Joined → T. Selling Price (price) → T. Paid (paid − refunded) → T. Due (price − paid) */
                  <>
                    <td className={`${tdCls} pt-4 text-right text-fg-muted`}>
                      {fmtDate(c.joining_date)}
                      {!isLand && <div className="mt-0.5 whitespace-nowrap text-[11px] text-fg-faint">No. of Share = <b className="font-semibold text-fg-muted">{String(c.bio?.shares ?? "").trim()}</b></div>}
                    </td>
                    <td className={`${tdCls} pt-4 text-right tabular-nums text-fg-muted`}>{c.total_price ? fmt(c.total_price) : "—"}</td>
                    <td className={`${tdCls} pt-4 text-right tabular-nums text-brand-blue`} title={c.withdrawn ? `Paid in ${fmt(c.total_paid)} · refunded ${fmt(c.withdrawn)}` : undefined}>{fmt(netPaid(c))}</td>
                    <td className={`${tdCls} pt-4 text-right font-bold tabular-nums text-fg`}>{c.total_remaining ? fmt(c.total_remaining) : "—"}</td>
                    {showSchedule && (
                      <>
                        <td className={`${tdCls} pt-4 text-right font-bold tabular-nums text-brand-red-dark`}>{dueOf(c).dueNow ? fmt(dueOf(c).dueNow) : "—"}</td>
                        <td className={`${tdCls} pt-4 text-right tabular-nums text-fg`}>{dueOf(c).hasPlan ? dueOf(c).monthsDue : "—"}</td>
                      </>
                    )}
                    {dueF === "booking" && (
                      <td className={`${tdCls} pt-4 text-right font-bold tabular-nums text-brand-red-dark`}>
                        {fmt(dueOf(c).bookingDue)}
                        <div className="text-[10px] font-normal text-fg-faint">of {fmt(dueOf(c).bookingMoney)}</div>
                      </td>
                    )}
                    {isLand && <td className={`${tdCls} pt-4 text-right tabular-nums text-fg`}>{decOf(c) != null ? fmtDec(decOf(c)!) : "—"}</td>}
                  </>
                )}
                {/* view + message only — editing, transactions, linking and deleting a
                    file are all done from All Customers (the owner's ask, 2026-12-14) */}
                <td className={`${tdCls} pt-3.5`}>
                  <div className="flex items-center justify-end gap-1.5">
                    <button onClick={() => setView(c)} title="View history" className={`${iconBtn} hover:border-brand-blue/40 hover:text-brand-blue`}><Eye className="h-4 w-4" /></button>
                    {/* real estate: message the customer what they owe — WhatsApp opens with the
                        text typed in (the office presses send there), SMS goes through the gateway */}
                    {!isDeposit && (msgAmount(c) > 0 && waNumber(c.mobile) ? (
                      <a href={waLink(c.mobile, fillDueTemplate(DUE_TEMPLATES[msgKind], msgKind, c, dueOf(c)))} target="_blank" rel="noopener noreferrer" title={`WhatsApp ${c.name} — ${DUE_LABEL[msgKind]} ${fmt(msgAmount(c))}`} className={`${iconBtn} hover:border-emerald-400`}><WhatsAppIcon className="h-4 w-4" /></a>
                    ) : (
                      <span title={msgAmount(c) > 0 ? "No usable WhatsApp number on this file" : "Nothing due to message about"} className={`${iconBtn} cursor-not-allowed opacity-35`}><WhatsAppIcon className="h-4 w-4" /></span>
                    ))}
                    {!isDeposit && (
                      <button onClick={() => setDuePush({ targets: [c], single: true })} disabled={msgAmount(c) <= 0} title={msgAmount(c) > 0 ? `SMS ${c.name} — ${DUE_LABEL[msgKind]} ${fmt(msgAmount(c))}` : "Nothing due to message about"} className={`${iconBtn} hover:border-brand-blue/40 hover:text-brand-blue disabled:cursor-not-allowed disabled:opacity-35`}><MessageSquare className="h-4 w-4" /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableShell>

      {view && <HistoryModal customer={view} isDeposit={view.project_type === "deposit"} onClose={() => setView(null)} />}
      {duePush && <DuePushModal project={project} targets={duePush.targets} single={duePush.single} kind={msgKind} filterChosen={dueF !== "none"} dueOf={dueOf} onClose={() => setDuePush(null)} />}
      {pushing && <ProfitPushModal project={project} customers={customers} profits={profits ?? {}} openOf={openOf} onClose={() => setPushing(false)} />}
    </Card>
  );
}

export function DeleteBtn({ customer, project, className }: { customer: HubCustomer; project: HubProject; className: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      title="Delete"
      className={`${className} hover:border-brand-red/40 hover:text-brand-red disabled:opacity-40`}
      onClick={async () => {
        const ok = await confirmDialog({ title: "Delete customer", message: `Remove “${customer.name}” from ${project.name}? The holding moves to Archive → Projects for 30 days — restorable in one click, gone for good after that.`, confirmText: "Delete", danger: true });
        if (!ok) return;
        start(async () => { const r = await archiveHubHolding(customer.id, project.key); if (r.ok) { toast(r.message || "Moved to the Archive.", "success"); router.refresh(); } else toast(r.error, "error"); });
      }}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
    </button>
  );
}

/** Modal shell. */
function Modal({ title, subtitle, onClose, children, wide }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-14" onClick={onClose}>
      <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"} rounded-2xl bg-bg shadow-2xl`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div><h3 className="text-lg font-bold text-fg">{title}</h3>{subtitle && <p className="text-xs text-fg-muted">{subtitle}</p>}</div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-fg-muted hover:bg-bg-soft"><X className="h-5 w-5" /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

/** Marketing-officer autocomplete for the Reference field. */
export function ReferencePicker({ value, valueName, onPick }: { value: string | null; valueName: string | null; onPick: (id: string | null, name: string) => void }) {
  const [officers, setOfficers] = useState<RefOfficer[] | null>(null);
  const [q, setQ] = useState(valueName ?? "");
  const [open, setOpen] = useState(false);
  useEffect(() => { let a = true; listReferenceOfficers().then((o) => { if (a) setOfficers(o); }); return () => { a = false; }; }, []);
  const matches = useMemo(() => {
    if (!officers) return [];
    const t = q.trim().toLowerCase();
    if (!t) return officers.slice(0, 30);
    return officers.filter((o) => `${o.name} ${o.code ?? ""} ${o.mobile ?? ""}`.toLowerCase().includes(t)).slice(0, 30);
  }, [officers, q]);
  return (
    <div className="relative">
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); if (e.target.value.trim() === "") onPick(null, ""); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={officers === null ? "Loading officers…" : "Type name / mobile / ID…"}
        className={inputCls}
      />
      {value && <span className="pointer-events-none absolute right-2 top-2.5 text-brand-blue"><Check className="h-4 w-4" /></span>}
      {open && matches.length > 0 && (
        <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-border bg-bg shadow-lg">
          {matches.map((o) => (
            <button key={o.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(o.id, o.name); setQ(o.name); setOpen(false); }}
              className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-bg-soft ${o.id === value ? "bg-brand-blue-tint" : ""}`}>
              <span className="truncate font-medium text-fg">{o.name}</span>
              <span className="shrink-0 text-[11px] text-fg-faint">{o.code ?? ""}{o.mobile ? ` · ${o.mobile}` : ""}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomerFormModal({ project, customer, projects, onClose }: { project: HubProject; customer: HubCustomer | null; projects?: HubProject[]; onClose: () => void }) {
  const router = useRouter();
  const editing = !!customer;
  const [projKey, setProjKey] = useState(project.key);
  const activeProj = projects?.find((p) => p.key === projKey) ?? project;
  const [name, setName] = useState(customer?.name ?? "");
  const [file, setFile] = useState(customer?.file_no ?? "");
  const [mobile, setMobile] = useState(customer?.mobile ?? "");
  const [district, setDistrict] = useState(customer?.district ?? "");
  const [shares, setShares] = useState(String((customer?.bio?.shares as string) ?? ""));
  // Promise City (land): decimal (শতাংশ) + road / plot / block. Older imported
  // rows kept the decimals under bio.flat_size — read that as the fallback.
  const [decimal, setDecimal] = useState(String((customer?.bio?.decimal as string) ?? (customer?.bio?.flat_size as string) ?? ""));
  const [road, setRoad] = useState(String((customer?.bio?.road as string) ?? ""));
  const [plot, setPlot] = useState(String((customer?.bio?.plot as string) ?? ""));
  const [block, setBlock] = useState(String((customer?.bio?.block as string) ?? ""));
  const [price, setPrice] = useState(customer ? String(customer.total_price || "") : "");
  const [joining, setJoining] = useState(customer?.joining_date ?? "");
  const [expiry, setExpiry] = useState(String((customer?.bio?.expiry_date as string) ?? ""));
  // each customer's own monthly installment — optional (the owner's ask, 2026-11-18)
  const [monthly, setMonthly] = useState(customer?.bio?.monthly_installment ? String(customer.bio.monthly_installment) : "");
  // the agreed booking money and yearly installment — optional, not every project has them (2026-11-19)
  const [booking, setBooking] = useState(customer?.bio?.booking_money ? String(customer.bio.booking_money) : "");
  const [yearly, setYearly] = useState(customer?.bio?.yearly_installment ? String(customer.bio.yearly_installment) : "");
  const [refId, setRefId] = useState<string | null>((customer as unknown as { reference_officer_id?: string })?.reference_officer_id ?? null);
  const [refName, setRefName] = useState(customer?.reference ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const earnsCommission = ["fuzala-tower", "fuzala-complex", "promise-city", "ahbab-palace-01", "ahbab-palace-02"].includes(activeProj.key);
  const isLand = activeProj.key === "promise-city";
  // the five real-estate projects all carry Road / Plot / Block (the owner's
  // ask, 2026-12-04) — only Promise City did before; deposit schemes have none
  const isEstate = earnsCommission;
  // the commission quantity: decimals for land (জমি — প্রতি শতাংশ), shares elsewhere
  const units = isLand ? decimal : shares;

  function submit() {
    setErr(null);
    if (!name.trim()) { setErr("Name is required."); return; }
    const input: CustomerInput = {
      name, file_no: file, mobile, district, total_price: parseFloat(price) || 0, joining_date: joining, expiry_date: expiry, monthly_installment: monthly, booking_money: booking, yearly_installment: yearly, reference: refName, reference_officer_id: refId, email, password,
      ...(isLand ? { shares: decimal, decimal, road, plot, block } : isEstate ? { shares, road, plot, block } : { shares }),
    };
    start(async () => {
      const r = editing ? await updateHubCustomer(customer!.id, project.key, input) : await createHubCustomer(activeProj, input);
      if (r.ok) { toast(r.message || "Saved.", "success"); router.refresh(); onClose(); } else setErr(r.error);
    });
  }

  return (
    <Modal title={editing ? "Edit customer" : "Add customer"} subtitle={activeProj.name} onClose={onClose}>
      {err && <div className="mb-3 rounded-xl border border-brand-red/30 bg-brand-red-tint px-3 py-2 text-sm text-brand-red-dark">{err}</div>}
      <div className="space-y-3">
        {projects && !editing && (
          <div><label className={labelCls}>Project *</label>
            <select className={inputCls} value={projKey} onChange={(e) => setProjKey(e.target.value)}>
              {projects.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            </select>
          </div>
        )}
        <div><label className={labelCls}>Full name *</label><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer name" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>File no.</label><input className={inputCls} value={file} onChange={(e) => setFile(e.target.value)} /></div>
          <div><label className={labelCls}>Mobile</label><input className={inputCls} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="01…" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelCls}>District</label><input className={inputCls} value={district} onChange={(e) => setDistrict(e.target.value)} /></div>
          <div><label className={labelCls}>Joining date</label><input type="date" className={inputCls} value={joining} onChange={(e) => setJoining(e.target.value)} /></div>
        </div>
        {/* items-end: a label that wraps to two lines must not push its box out of line */}
        <div className="grid grid-cols-2 items-end gap-3">
          <div><label className={labelCls}>Last date to pay <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="date" className={inputCls} value={expiry} onChange={(e) => setExpiry(e.target.value)} /></div>
          <div><label className={labelCls}>Monthly installment ৳ <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="e.g. 10000" /></div>
        </div>
        {/* the plan agreed with this customer — figures only, entering them records no payment */}
        <div className="grid grid-cols-2 items-end gap-3">
          <div><label className={labelCls}>Booking money ৳ <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={booking} onChange={(e) => setBooking(e.target.value)} placeholder="e.g. 100000" /></div>
          <div><label className={labelCls}>Yearly installment ৳ <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={yearly} onChange={(e) => setYearly(e.target.value)} placeholder="e.g. 120000" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {isLand ? (
            <div><label className={labelCls}>Decimal <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} step="any" className={inputCls} value={decimal} onChange={(e) => setDecimal(e.target.value)} placeholder="e.g. 2.5" /></div>
          ) : (
            <div><label className={labelCls}>Shares / units <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} className={inputCls} value={shares} onChange={(e) => setShares(e.target.value)} placeholder="Real estate only" /></div>
          )}
          <div><label className={labelCls}>Total price ৳</label><input type="number" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        </div>
        {isEstate && (
          <div className="grid grid-cols-3 gap-3">
            <div><label className={labelCls}>Road no.</label><input className={inputCls} value={road} onChange={(e) => setRoad(e.target.value)} /></div>
            <div><label className={labelCls}>Plot no.</label><input className={inputCls} value={plot} onChange={(e) => setPlot(e.target.value)} /></div>
            <div><label className={labelCls}>Block no.</label><input className={inputCls} value={block} onChange={(e) => setBlock(e.target.value)} /></div>
          </div>
        )}
        {!editing && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Email <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <div><label className={labelCls}>App password</label><input className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="default: 258025" /></div>
            </div>
            <p className="-mt-1 text-[11px] text-fg-faint">An app account is created automatically — they log in with the mobile number + this password and see everything in their PWA.</p>
          </>
        )}
        <div>
          <label className={labelCls}>Reference (marketing officer)</label>
          <ReferencePicker value={refId} valueName={refName} onPick={(id, n) => { setRefId(id); setRefName(n); }} />
          {earnsCommission && refId && (
            <p className="mt-1 text-[11px] text-emerald-600">✓ This officer will be auto-credited points + commission for this {activeProj.name} sale ({units || 1} {isLand ? "decimal" : "share"}{Number(units) > 1 ? "s" : ""}).</p>
          )}
          {!earnsCommission && <p className="mt-1 text-[11px] text-fg-faint">Deposit schemes don’t earn marketing commission.</p>}
        </div>
        <button onClick={submit} disabled={pending} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark disabled:opacity-60">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? <Check className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />} {editing ? "Save changes" : "Create customer"}
        </button>
      </div>
    </Modal>
  );
}

/** A file's payments, newest first — the latest on top, the oldest at the
 *  bottom (the owner's ask, 2026-12-14). Same-day entries go last-entered
 *  first; an undated one sinks to the bottom. The server keeps entry order. */
const newestFirst = (rows: HubPayment[]) => [...rows].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.seq - a.seq);

export function TransactionModal({ customer, project, onClose }: { customer: HubCustomer; project: HubProject; onClose: () => void }) {
  const router = useRouter();
  const [payments, setPayments] = useState<HubPayment[] | null>(null);
  const [types, setTypes] = useState<TxnType[]>([]);
  const [type, setType] = useState("deposit");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receipt, setReceipt] = useState("");
  const [desc, setDesc] = useState("");
  // how the money moved (0034): Cash / Bkash / Nagad / Rocket or a bank name
  const [method, setMethod] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Transaction types from the catalogue, but always offer a Dividend (লভ্যাংশ)
  // option so admins can record a member's dividend even if the DB list lacks it.
  const txnOptions = useMemo(() => {
    const base = types.length ? types : [{ name: "deposit", operator: "+", classification: "" }];
    return base.some((t) => /^(dividend|লভ্যাংশ)$/i.test(t.name)) ? base : [...base, { name: "dividend", operator: "+", classification: "" }];
  }, [types]);
  // the dropdown lists A to Z; startEdit keeps reading txnOptions in its stored order
  const txnOptionsAz = useMemo(() => typesAtoZ(txnOptions), [txnOptions]);

  const reload = () => getHubCustomerDetail(customer.id).then((d) => setPayments(d?.payments ?? []));
  useEffect(() => { let a = true; getHubCustomerDetail(customer.id).then((d) => { if (a) setPayments(d?.payments ?? []); }); listTxnTypes().then((t) => { if (a && t.length) setTypes(t); }); return () => { a = false; }; }, [customer.id]);

  // manager's choice: text the customer about this entry or stay silent
  const [sms, setSms] = useState(true);

  function resetForm() { setAmount(""); setReceipt(""); setDesc(""); setMethod(""); setEditingId(null); setErr(null); }

  function submit() {
    setErr(null);
    if (!(parseFloat(amount) > 0)) { setErr("Amount must be greater than 0."); return; }
    start(async () => {
      const payload = { date, amount: parseFloat(amount), type, description: desc, receipt_no: receipt, payment_method: method || null };
      const r = editingId
        ? await updateHubPayment(editingId, project.key, payload)
        : await addHubPayment(customer.id, project.key, { ...payload, sendSms: sms });
      // the message carries the SMS outcome — a failed text must not look like a success
      if (r.ok) { toast(r.message || "Saved.", /FAILED/.test(r.message ?? "") ? "error" : "success"); resetForm(); await reload(); router.refresh(); } else setErr(r.error);
    });
  }

  // Load a transaction back into the form for editing. Recover the original
  // type + note from the stored "type — note" description; fall back to a
  // dropdown option that preserves the row's kind (deposit/withdrawal/dividend).
  function startEdit(p: HubPayment) {
    const d = p.description ?? "";
    const sep = d.indexOf(" — ");
    const rawType = (sep >= 0 ? d.slice(0, sep) : d).trim();
    let note = sep >= 0 ? d.slice(sep + 3) : "";
    // Older edits stacked the type prefix ("booking_money — booking_money — …")
    // — peel every leading "<type> — " so the note comes back clean.
    for (let i = 0; i < 6; i++) {
      const at = note.indexOf(" — ");
      if (at < 0) break;
      const head = note.slice(0, at).trim().toLowerCase();
      if (head !== rawType.toLowerCase() && !txnOptions.some((o) => o.name.toLowerCase() === head)) break;
      note = note.slice(at + 3);
    }
    const known = txnOptions.find((o) => o.name.toLowerCase() === rawType.toLowerCase());
    const pick = known ? known.name
      : p.kind === "withdrawal" ? (txnOptions.find((o) => o.operator === "-")?.name ?? (rawType || "withdrawal"))
      : p.kind === "dividend" ? (txnOptions.find((o) => /dividend|লভ্যাংশ|profit/i.test(o.name))?.name ?? "dividend")
      : (txnOptions.find((o) => o.operator === "+" && !/dividend|লভ্যাংশ|profit/i.test(o.name))?.name ?? txnOptions[0]?.name ?? "deposit");
    setType(pick);
    setAmount(String(p.amount));
    setDate(p.date ?? new Date().toISOString().slice(0, 10));
    setReceipt(p.receipt_no ?? "");
    setMethod(p.payment_method ?? "");
    setDesc(note);
    setEditingId(p.id);
    setErr(null);
  }

  async function del(p: HubPayment) {
    const ok = await confirmDialog({ title: "Remove transaction", message: `Delete ${fmt(p.amount)} on ${fmtDate(p.date)}?`, confirmText: "Delete", danger: true });
    if (!ok) return;
    const r = await deleteHubPayment(p.id, project.key);
    if (r.ok) { toast("Removed.", "success"); if (editingId === p.id) resetForm(); await reload(); router.refresh(); } else toast(r.error, "error");
  }

  return (
    <Modal title={`Transactions — ${customer.name}`} subtitle={`${project.name} · paid ${fmt(customer.total_paid)}`} onClose={onClose} wide>
      <div className="grid gap-5 sm:grid-cols-[1fr_1.2fr]">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-bold text-fg">{editingId ? "Edit transaction" : "Add transaction"}</h4>
            {editingId && <button onClick={resetForm} className="text-[11px] font-semibold text-fg-muted hover:text-brand-blue">Cancel edit</button>}
          </div>
          {err && <div className="mb-2 rounded-lg border border-brand-red/30 bg-brand-red-tint px-3 py-2 text-xs text-brand-red-dark">{err}</div>}
          <div className="space-y-2.5">
            <div><label className={labelCls}>Type</label>
              <select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
                {txnOptionsAz.map((t) => <option key={t.name} value={t.name}>{t.name} ({t.operator})</option>)}
              </select>
            </div>
            <div><label className={labelCls}>Amount ৳</label><input type="number" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className={labelCls}>Date</label><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></div>
              <div><label className={labelCls}>Receipt #</label><input className={inputCls} value={receipt} onChange={(e) => setReceipt(e.target.value)} /></div>
            </div>
            <div><label className={labelCls}>Payment method</label>
              {/* Cash or Bank, then the channel (v2.6.9) */}
              <PaymentMethodPicker value={method} onChange={setMethod} />
            </div>
            <div><label className={labelCls}>Note</label><textarea rows={3} className={`${inputCls} resize-y`} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Optional — long messages wrap here" /></div>
            {!editingId && (
              <button type="button" onClick={() => setSms((v) => !v)} className="flex w-full items-center justify-between rounded-xl border border-border bg-bg-soft px-3 py-2.5 transition-colors hover:border-brand-blue/40">
                <span className="text-xs font-semibold text-fg-muted">কাস্টমারকে SMS <b className={sms ? "text-emerald-600" : "text-brand-red-dark"}>{sms ? "যাবে" : "যাবে না"}</b></span>
                <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${sms ? "bg-emerald-500" : "bg-fg-faint"}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${sms ? "left-[18px]" : "left-0.5"}`} />
                </span>
              </button>
            )}
            <button onClick={submit} disabled={pending} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark disabled:opacity-60">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {editingId ? "Save changes" : "Add transaction"}
            </button>
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-fg"><Receipt className="h-4 w-4" /> History <span className="text-fg-faint">{payments ? `(${payments.length})` : ""}</span></div>
          {payments === null ? (
            <div className="py-8 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-brand-blue" /></div>
          ) : payments.length === 0 ? (
            <p className="py-6 text-center text-sm text-fg-muted">No transactions yet.</p>
          ) : (
            <div className="max-h-[46vh] space-y-1.5 overflow-y-auto pr-1">
              {newestFirst(payments).map((p) => (
                <div key={p.id} className={`group flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${editingId === p.id ? "border-brand-blue/50 bg-brand-blue-tint" : "border-border bg-bg-soft"}`}>
                  <div className="min-w-0">
                    <span className="font-medium text-fg">{fmtDate(p.date)}</span>
                    {p.description && <span className="ml-2 text-xs text-fg-muted">{p.description}</span>}
                    {p.receipt_no && <span className="ml-2 text-[11px] text-fg-faint">#{p.receipt_no}</span>}
                    {p.created_by_name && <span className="ml-2 text-[11px] text-fg-faint">by {p.created_by_name}</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {p.payment_method && <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-semibold text-fg-muted">{p.payment_method}</span>}
                    <span className={`font-bold tabular-nums ${p.kind === "withdrawal" ? "text-brand-red" : p.kind === "dividend" ? "text-emerald-600" : "text-brand-blue"}`}>{p.kind === "withdrawal" ? "−" : "+"}{fmt(p.amount)}</span>
                    <button onClick={() => startEdit(p)} title="Edit" className="rounded p-1 text-fg-faint opacity-0 transition-opacity hover:text-brand-blue group-hover:opacity-100"><Pencil className="h-3.5 w-3.5" /></button>
                    <button onClick={() => del(p)} title="Delete" className="rounded p-1 text-fg-faint opacity-0 transition-opacity hover:text-brand-red group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Re-use the account picker for something other than linking a book row —
 *  e.g. moving an APP-ONLY holding (no book row) to another account. */
export type PickerOverride = {
  title: string;
  subtitle?: string;
  blurb: string;
  confirm: (uid: string, name: string) => { title: string; message: string; confirmText: string };
  run: (uid: string) => Promise<{ ok: true; message?: string } | { ok: false; error: string }>;
};

export function LinkModal({ customer, onClose, onLinked, override }: { customer: HubCustomer; onClose: () => void; onLinked?: () => void; override?: PickerOverride }) {
  const router = useRouter();
  const [q, setQ] = useState(customer.name || "");
  const [hits, setHits] = useState<InvestorHit[] | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => { let a = true; setHits(null); searchInvestors(q).then((h) => { if (a) setHits(h); }); return () => { a = false; }; }, [q]);

  function pick(uid: string, name: string) {
    (async () => {
      const moving = !!customer.investor_uid;
      const ok = await confirmDialog(override
        ? override.confirm(uid, name)
        : moving
          ? { title: "Move to another app account", message: `Move “${customer.name}”'s ${customer.project_name} holding from app ${customer.investor_uid} to ${name} (${uid})? Its mirrored transactions move across too — the old account stops showing this money, and ${name}'s PWA starts showing it.`, confirmText: "Move" }
          : { title: "Link to app account", message: `Link “${customer.name}” to app account ${name}? Their book payments in ${customer.project_name} will sync into that account, so their PWA shows them.`, confirmText: "Link" });
      if (!ok) return;
      start(async () => {
        const r = override ? await override.run(uid) : await linkHubToInvestor(customer.id, uid);
        if (r.ok) { toast(r.message || "Linked.", "success"); router.refresh(); onClose(); onLinked?.(); } else toast(r.error, "error");
      });
    })();
  }

  return (
    <Modal title={override?.title ?? (customer.investor_uid ? "Move to another app account" : "Link to app account")} subtitle={override?.subtitle ?? `${customer.name} · ${customer.project_name}${customer.investor_uid ? ` · now linked to ${customer.investor_uid}` : ""}`} onClose={onClose}>
      <p className="mb-2 text-xs text-fg-muted">{override?.blurb ?? (customer.investor_uid
        ? "Pick the account this holding really belongs to. Its transactions move across with it, so the old account stops showing money that was never theirs."
        : "Connect this book customer to their app / investor account. Their payments then mirror into that account and show in their PWA — for people whose book & app numbers differ.")}</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search app users by name / UID / FID / mobile…" className={inputCls} />
      <div className="mt-3 max-h-[46vh] space-y-1.5 overflow-y-auto pr-1">
        {hits === null ? (
          <div className="py-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-brand-blue" /></div>
        ) : hits.length === 0 ? (
          <p className="py-6 text-center text-sm text-fg-muted">No app accounts match.</p>
        ) : hits.map((h) => (
          <button key={h.uid} disabled={pending} onClick={() => pick(h.uid, h.full_name)} className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-bg-soft px-3 py-2 text-left text-sm hover:border-brand-blue/40 disabled:opacity-60">
            <div className="min-w-0">
              <div className="truncate font-medium text-fg">{h.full_name || "—"}</div>
              <div className="truncate text-[11px] text-fg-faint">{h.uid}{h.fid ? ` · FID ${h.fid}` : ""}{h.mobile ? ` · ${h.mobile}` : ""}</div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-blue"><Link2 className="h-3.5 w-3.5" /> Link</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

/** Text customers what they owe — one person (the row's SMS button) or
 *  everyone in the list (Due Push SMS). The default text follows the kind of
 *  due and can be rewritten before sending. The server works every figure out
 *  again from the file, so what is texted is never a stale number. */
function DuePushModal({ project, targets, single, kind, filterChosen, dueOf, onClose }: {
  project: HubProject; targets: HubCustomer[]; single: boolean; kind: DueKind; filterChosen: boolean; dueOf: (c: HubCustomer) => FileDue; onClose: () => void;
}) {
  const [tpl, setTpl] = useState(DUE_TEMPLATES[kind]);
  const [pending, start] = useTransition();
  const reach = targets.filter((c) => hasBdMobile(c.mobile));
  const sample = reach[0] ?? targets[0];
  const preview = sample ? fillDueTemplate(tpl, kind, sample, dueOf(sample)) : tpl;
  const unicode = [...preview].some((ch) => ch.charCodeAt(0) > 127);
  // every customer's own text is measured: a long name can tip one into a second SMS
  const segs = targets.map((c) => smsSegments(fillDueTemplate(tpl, kind, c, dueOf(c))));
  const totalSms = segs.reduce((a, b) => a + b, 0), mostSms = Math.max(1, ...segs);
  const sum = targets.reduce((n, c) => n + dueKindAmount(kind, c, dueOf(c)), 0);

  function send() {
    if (!tpl.trim()) { toast("Write a message first.", "error"); return; }
    (async () => {
      const ok = await confirmDialog({
        title: single ? "Send due SMS" : "Send due SMS to everyone listed",
        message: single
          ? `Text this to ${sample?.name ?? "the customer"}? It uses your SMS balance and can't be undone.`
          : `Text ${targets.length} customer${targets.length !== 1 ? "s" : ""} of ${project.name} their ${DUE_LABEL[kind].toLowerCase()}? About ${totalSms} SMS in all — this uses your SMS balance and can't be undone.`,
        confirmText: single ? "Send SMS" : `Send to ${targets.length}`,
      });
      if (!ok) return;
      start(async () => {
        const r = await pushDueSms(project.key, targets.map((c) => c.id), kind, tpl);
        if (r.ok) { toast(r.message || "Sent.", "success"); onClose(); } else toast(r.error, "error");
      });
    })();
  }

  return (
    <Modal title={single ? `Due SMS — ${sample?.name ?? ""}` : "Due Push SMS"} subtitle={`${DUE_LABEL[kind]} · ${single ? fmt(sum) : `${targets.length} customer${targets.length !== 1 ? "s" : ""} of ${project.name} · ${fmt(sum)}`}`} onClose={onClose} wide>
      <div className="space-y-3">
        <div className="rounded-xl border border-amber-300/50 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-700">
          Sends a real SMS and uses your SMS balance. {single ? "The figures are this customer's own." : "Each customer gets their own name, file and amount."}
          {!filterChosen && <> No Due filter is chosen, so the message tells the <b>total due</b>. Choose a Due filter first to send another kind.</>}
        </div>
        <div>
          <label className={labelCls}>Message</label>
          <textarea value={tpl} onChange={(e) => setTpl(e.target.value)} rows={4} maxLength={700} className={`${inputCls} resize-y`} placeholder="Write the due message…" />
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-fg-faint">Insert:</span>
            {DUE_PLACEHOLDERS.map((t) => (
              <button key={t} type="button" onClick={() => setTpl((v) => v + t)} className="rounded-md border border-border bg-bg-soft px-2 py-0.5 text-[11px] font-medium text-fg-muted hover:border-brand-blue/40 hover:text-brand-blue">{t}</button>
            ))}
            {tpl !== DUE_TEMPLATES[kind] && <button type="button" onClick={() => setTpl(DUE_TEMPLATES[kind])} className="ml-auto text-[11px] font-semibold text-brand-blue hover:underline">Back to the default text</button>}
          </div>
        </div>
        <div>
          <label className={labelCls}>Preview <span className="font-normal normal-case text-fg-faint">({sample?.name || "sample"})</span></label>
          <div className="whitespace-pre-wrap rounded-xl border border-border bg-bg-soft px-3 py-2 text-sm text-fg">{preview || <span className="text-fg-faint">Empty</span>}</div>
          <p className="mt-1 text-[11px] text-fg-faint">{preview.length} letters · {unicode ? "Bangla/Unicode (70 per SMS)" : "English (160 per SMS)"}{single ? ` · ${mostSms} SMS` : ` · up to ${mostSms} SMS each · about ${totalSms} SMS in all`}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bg-soft px-3 py-2.5">
          <span className="min-w-0 flex-1 text-sm text-fg-muted">
            {single
              ? (reach.length ? <>To the customer&apos;s app number, or <b className="text-fg">{sample?.mobile}</b> from the file.</> : <>This file has no Bangladeshi mobile — SMS cannot reach it. Use WhatsApp.</>)
              : <><b className="text-fg">{reach.length}</b> of {targets.length} have a Bangladeshi mobile. The rest are skipped — use WhatsApp for foreign numbers.</>}
          </span>
          <button onClick={send} disabled={pending || !reach.length} className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark disabled:opacity-60">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {single ? "Send SMS" : `Send to ${reach.length}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ProfitPushModal({ project, customers, profits, openOf, onClose }: { project: HubProject; customers: HubCustomer[]; profits: Record<string, number>; openOf: (id: string) => number; onClose: () => void }) {
  const [tpl, setTpl] = useState(`Assalamu Alaikum {name}, ${project.name} e apnar munafa (profit) {profit} taka. Dhonnobad - Promise City.`);
  const [pending, start] = useTransition();
  const withMobile = useMemo(() => customers.filter((c) => (c.mobile ?? "").replace(/\D/g, "").length >= 10), [customers]);
  const sample = withMobile[0] ?? customers[0];
  const n = (v: number) => Math.round(Number(v) || 0).toLocaleString("en-IN");
  const preview = sample
    ? tpl.replace(/\{name\}/gi, sample.name || "").replace(/\{profit\}/gi, n(profits[sample.id] || 0)).replace(/\{paid\}/gi, n(sample.total_paid)).replace(/\{remain\}/gi, n(depRemain(sample) + openOf(sample.id)))
    : tpl;
  const unicode = [...preview].some((ch) => ch.charCodeAt(0) > 127);
  const segs = Math.max(1, Math.ceil(preview.length / (unicode ? 70 : 160)));

  function send() {
    if (!tpl.trim()) { toast("Write a message first.", "error"); return; }
    (async () => {
      const ok = await confirmDialog({ title: "Send profit SMS", message: `Text this to ${withMobile.length} customer${withMobile.length !== 1 ? "s" : ""} of ${project.name}? ~${segs} SMS each — this uses your SMS balance and can't be undone.`, confirmText: `Send to ${withMobile.length}` });
      if (!ok) return;
      start(async () => {
        const r = await pushDepositProfit(project.key, tpl);
        if (r.ok) { toast(r.message || "Sent.", "success"); onClose(); } else toast(r.error, "error");
      });
    })();
  }

  return (
    <Modal title="Profit Push" subtitle={`Text every member of ${project.name} their profit`} onClose={onClose} wide>
      <div className="space-y-3">
        <div className="rounded-xl border border-amber-300/50 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-700">
          Sends a real SMS to each member and uses your SMS balance. Each person&apos;s <b>{"{profit}"}</b> is filled with their own live accrued profit.
        </div>
        <div>
          <label className={labelCls}>Message</label>
          <textarea value={tpl} onChange={(e) => setTpl(e.target.value)} rows={4} className={`${inputCls} resize-y`} placeholder="Write the profit message…" />
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-fg-faint">Insert:</span>
            {["{name}", "{profit}", "{paid}", "{remain}"].map((t) => (
              <button key={t} type="button" onClick={() => setTpl((s) => s + t)} className="rounded-md border border-border bg-bg-soft px-2 py-0.5 text-[11px] font-medium text-fg-muted hover:border-brand-blue/40 hover:text-brand-blue">{t}</button>
            ))}
          </div>
        </div>
        <div>
          <label className={labelCls}>Preview <span className="font-normal normal-case text-fg-faint">({sample?.name || "sample"})</span></label>
          <div className="whitespace-pre-wrap rounded-xl border border-border bg-bg-soft px-3 py-2 text-sm text-fg">{preview || <span className="text-fg-faint">Empty</span>}</div>
          <p className="mt-1 text-[11px] text-fg-faint">{preview.length} chars · {unicode ? "Bangla/Unicode (70/SMS)" : "English (160/SMS)"} · ~{segs} SMS each · ~{segs * withMobile.length} total</p>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl bg-bg-soft px-3 py-2.5">
          <span className="text-sm text-fg-muted"><b className="text-fg">{withMobile.length}</b> of {customers.length} have a mobile</span>
          <button onClick={send} disabled={pending || !withMobile.length} className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark disabled:opacity-60">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send to {withMobile.length}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function HistoryModal({ customer, isDeposit, onClose }: { customer: HubCustomer; isDeposit: boolean; onClose: () => void }) {
  const [payments, setPayments] = useState<HubPayment[] | null>(null);
  useEffect(() => { let a = true; getHubCustomerDetail(customer.id).then((d) => { if (a) setPayments(d?.payments ?? []); }); return () => { a = false; }; }, [customer.id]);
  const bio = customer.bio || {};
  const b = (k: string) => (bio[k] as string) || null;
  // Promise City sells land: the row shows Decimal (শতাংশ) like the table column,
  // not Shares. The book import kept the decimals in flat_size, so for land that
  // value belongs on the Decimal row rather than inside Unit.
  const isLand = customer.project_key === "promise-city";
  const dec = decOf(customer);
  const bioRows: [string, string | null][] = [
    ["Father / Husband", b("father_husband")], ["Mother", b("mother")],
    ["Address", [b("village"), b("post_office"), b("police_station"), customer.district].filter(Boolean).join(", ") || null],
    ["NID", customer.nid], ["Nominee", b("nominee_name") ? `${b("nominee_name")}${b("nominee_relationship") ? ` (${b("nominee_relationship")})` : ""}` : null],
    ["Nominee mobile", b("nominee_mobile")],
    ["Unit", [b("road") && `Road ${b("road")}`, b("block") && `Block ${b("block")}`, b("plot") && `Plot ${b("plot")}`, b("flat") && `Flat ${b("flat")}`, !isLand && b("flat_size")].filter(Boolean).join(" · ") || null],
    isLand ? ["Decimal", dec != null ? fmtDec(dec) : null] : ["Shares", b("shares")],
    ["Last date to pay", b("expiry_date") ? fmtDate(b("expiry_date")) : null],
    ["Booking money", Number(bio.booking_money) > 0 ? fmt(Number(bio.booking_money)) : null],
    ["Monthly installment", Number(bio.monthly_installment) > 0 ? fmt(Number(bio.monthly_installment)) : null],
    ["Yearly installment", Number(bio.yearly_installment) > 0 ? fmt(Number(bio.yearly_installment)) : null],
  ];
  return (
    <Modal title={customer.name || "—"} subtitle={`${customer.project_name} · File ${customer.file_no ?? "—"}${customer.mobile ? ` · ${customer.mobile}` : ""}${customer.reference ? ` · ref ${customer.reference}` : ""}`} onClose={onClose} wide>
      <div className={`grid grid-cols-2 gap-2 ${isDeposit ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
        <Stat label="Total paid" value={fmt(customer.total_paid)} tone="blue" />
        {isDeposit ? (
          <>
            <Stat label="Total withdrawn" value={fmt(customer.withdrawn)} />
            <Stat label="Total dividend" value={fmt(customer.dividend)} />
            {/* Remaining balance = everything still held for the customer:
                deposits + dividends − withdrawals (what's actually left in the
                company after every withdrawal). */}
            <Stat label="Remaining balance" value={fmt(customer.total_paid + customer.dividend - customer.withdrawn)} tone="green" />
            <Stat label="Transactions" value={String(customer.payments_count)} />
          </>
        ) : (
          <>
            <Stat label="Price" value={fmt(customer.total_price)} />
            <Stat label="Remaining" value={fmt(customer.total_remaining)} />
            <Stat label="Payments" value={String(customer.payments_count)} />
          </>
        )}
      </div>
      <div className="mt-4 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
        {bioRows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 border-b border-border/50 py-1 text-[13px]"><span className="shrink-0 text-fg-faint">{k}</span><span className="text-right font-medium text-fg">{v}</span></div>
        ))}
      </div>
      <div className="mt-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-fg-muted"><Receipt className="h-3.5 w-3.5" /> Payment ledger</div>
        {payments === null ? <div className="py-6 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-brand-blue" /></div> : payments.length === 0 ? <p className="py-4 text-center text-sm text-fg-muted">No payments recorded.</p> : (
          <div className="max-h-[38vh] space-y-1.5 overflow-y-auto pr-1">
            {newestFirst(payments).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-soft px-3 py-2 text-sm">
                <div className="min-w-0"><span className="font-medium text-fg">{fmtDate(p.date)}</span>{p.description && <span className="ml-2 text-xs text-fg-muted">{p.description}</span>}{p.receipt_no && <span className="ml-2 text-[11px] text-fg-faint">#{p.receipt_no}</span>}</div>
                <span className={`shrink-0 font-bold tabular-nums ${p.kind === "withdrawal" ? "text-brand-red" : p.kind === "dividend" ? "text-emerald-600" : "text-brand-blue"}`}>{p.kind === "withdrawal" ? "−" : "+"}{fmt(p.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "blue" | "green" }) {
  const box = tone === "blue" ? "bg-brand-blue-tint" : tone === "green" ? "bg-emerald-50" : "bg-bg-soft";
  const txt = tone === "blue" ? "text-brand-blue-dark" : tone === "green" ? "text-emerald-700" : "text-fg";
  return <div className={`rounded-xl px-3 py-2 ${box}`}><div className="text-[10px] font-semibold uppercase tracking-wide text-fg-faint">{label}</div><div className={`text-sm font-extrabold tabular-nums ${txt}`}>{value}</div></div>;
}
