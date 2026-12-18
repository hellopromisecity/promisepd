"use client";

/** All Customers — ONE ROW PER APP ACCOUNT (exactly like Investments → App
 *  Users; same count, two same-named people stay two rows). Each row carries
 *  that account's book holdings + app-only money; per-project detail lives on
 *  the individual project pages. Click a row to see the project breakdown. */

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Search, Users, UserRound, BadgeCheck, Wallet, Download, FileText, Smartphone, Building2,
  ArrowUp, ArrowDown, ArrowUpDown, ChevronLeft, ChevronRight, Trophy, Phone, X, UserPlus, CreditCard, Link2, Home, PiggyBank,
  Pencil, Loader2, KeyRound, FolderPlus, MoreVertical, Trash2, UserX, UserCheck, AlertTriangle, Ban, Tags,
  CheckSquare, Square, MinusSquare,
} from "lucide-react";
import TypeManager from "@/components/admin/TypeManager";
import { StatCard } from "@/components/admin/ui";
import { taka, compact, fmtDate, localPhone, initial, avatarTint } from "@/app/dashboard/investments/users/shared";
import type { TypeOpt, ProjectOpt } from "@/app/dashboard/investments/users/shared";
import type { PersonRow, PersonHolding, AppHealth } from "@/lib/all-customers";
import type { HubCustomer } from "@/lib/hub";
import { CustomerFormModal, TransactionModal, LinkModal, ReferencePicker, type HubProject } from "./HubCustomerList";
import UserView from "@/app/dashboard/investments/users/UserView";
import UserTxns from "@/app/dashboard/investments/users/UserTxns";
import DateRangeFilter, { DEFAULT_RANGE, type AppliedRange } from "@/components/admin/DateRangeFilter";
import FilterDropdown from "@/components/admin/FilterDropdown";
import { rangeFromQuery } from "@/components/admin/flow";
import { freshFiles, newSaleFigures, resolveWindow, type SaleKind } from "@/lib/new-sales";
import { isPaying } from "@/lib/paying";
import { updateInvestor, resetMemberPassword, changeMemberMobile, setInvestorActive, setInvestorWithdrawn, type InvestorInput } from "@/app/actions/admin-investments";
import { assignCustomerToProject, archivePerson, archivePeopleBulk, archiveHubHolding, getHubCustomerDetail, bookAppHolding, giveOwnAccount, moveAppHolding, archiveAppHolding, type CustomerInput } from "@/app/actions/hub";
import { confirmDialog } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toast";

// `|| 0` after the round kills a negative zero ("৳-0" on a fully-withdrawn deposit)
const fmt = (n: number) => "৳" + (Math.round(Number(n) || 0) || 0).toLocaleString("en-IN");
const pdfMoney = (n: number) => "Tk " + Math.round(Number(n) || 0).toLocaleString("en-US");
const firstName = (n: string) => (n || "—").trim().split(/\s+/)[0];

type SortKey = "name" | "price" | "profit" | "balance" | "due" | "joined";

/** A person's total selling price: the contract prices of their real-estate
 *  files added up (0 = none priced / deposit-only). */
const priceOf = (p: PersonRow) => p.holdings.reduce((s, h) => s + (h.total_price ?? 0), 0);
type StatusFilter = "all" | "verified" | "unverified" | "paying" | "nonpaying" | "withdrawn" | "apponly" | "deletable" | "mismatch";

/** "Deletable" (the owner's ask, 2026-12): an account that has never had a
 *  single transaction since it was opened AND holds no project file — the
 *  idle sign-ups. Someone who paid in and later withdrew is not listed (they
 *  have a history), and neither is a never-paid customer the office gave a
 *  book file to: deleting a booked file is a decision, not a clean-up. */
const isDeletable = (p: PersonRow) => !!p.never_transacted && p.holdings.length === 0;

/** CSV / PDF behind one button — frees toolbar room for Types (owner, 2026-11-07). */
function DownloadMenu({ onCsv, onPdf }: { onCsv: () => void; onPdf: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} title="Download the current list" className="inline-flex items-center justify-center rounded-xl border border-border bg-bg px-3 py-2.5 text-fg hover:border-brand-blue/40">
        <Download className="h-4 w-4 text-brand-blue" />
      </button>
      {open && (
        <>
          <button aria-hidden tabIndex={-1} onClick={() => setOpen(false)} className="fixed inset-0 z-10 cursor-default" />
          <div className="absolute right-0 z-20 mt-1 w-40 overflow-hidden rounded-xl border border-border bg-bg shadow-lg">
            <button onClick={() => { setOpen(false); onCsv(); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-fg hover:bg-bg-soft"><Download className="h-4 w-4 text-emerald-600" /> CSV / Excel</button>
            <button onClick={() => { setOpen(false); onPdf(); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-fg hover:bg-bg-soft"><FileText className="h-4 w-4 text-brand-red" /> PDF</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Transaction types for every customer, managed from the toolbar: a small
 *  dialog around the shared TypeManager (admins only on the server). */
function TypesModal({ types, onAdded, onRemoved, onClose }: { types: TypeOpt[]; onAdded: (t: TypeOpt) => void; onRemoved: (name: string) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md animate-[pop_.18s_ease-out] rounded-2xl border border-border bg-bg p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-fg">Transaction types</h2>
            <p className="text-xs text-fg-muted">Shared by every customer and every transaction form.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-fg-muted hover:bg-bg-soft hover:text-fg" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <TypeManager types={types} onAdded={onAdded} onRemoved={onRemoved} onClose={onClose} />
      </div>
    </div>
  );
}

export default function AllCustomersExplorer({
  people, projects, health, totals, investorTypes, investorProjects, initialQ, initialProject, initialNew, initialRange,
}: {
  people: PersonRow[];
  projects: HubProject[];
  health: AppHealth;
  totals: { collected: number; finalBalance: number; memberships: number; uniqueCount: number; appAccounts: number; payers: number; withdrawn: number };
  investorTypes: TypeOpt[];
  investorProjects: ProjectOpt[];
  /** Arrive pre-filtered (?q=…&project=…) — e.g. from a marketing officer's referral list. */
  initialQ?: string;
  initialProject?: string;
  /** Arrive on the New sales list (?new=1 = every kind, ?new=re / ?new=dep =
   *  one kind), on a given date range (?range=3m, or ?from=…&to=…) — the
   *  Dashboard's New sales card links here. */
  initialNew?: SaleKind;
  initialRange?: { range?: string; from?: string; to?: string };
}) {
  const [q, setQ] = useState(initialQ ?? "");
  const [projFilter, setProjFilter] = useState(initialProject && projects.some((p) => p.key === initialProject) ? initialProject : "all");
  // transaction types are global (investment_types) — the boss adds / removes
  // them from this toolbar (the owner's ask, 2026-11-07); kept locally so the
  // popups see a new type before the refresh lands
  const [typeList, setTypeList] = useState<TypeOpt[]>(investorTypes);
  const [typesOpen, setTypesOpen] = useState(false);
  // Row selection (the owner's ask, 2026-12-05): a box on every row, one click
  // in the header for everything the current filter shows, and a bar that says
  // how many are selected. Only rows the filter shows ever count as selected,
  // so nothing hidden can be acted on.
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [bulkErr, setBulkErr] = useState<string | null>(null);
  const [bulkPending, startBulk] = useTransition();
  // Opens on everyone (the owner's ask, 2026-12-18): under "Paying" a customer
  // added a minute ago, who has not paid yet, could not be found by searching.
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("balance");
  const [asc, setAsc] = useState(false);
  const [perPage, setPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [mounted, setMounted] = useState(false);
  const [detail, setDetail] = useState<PersonRow | null>(null);
  const [adding, setAdding] = useState(false);
  // a book-only row (no live app account) → Link picker on its first holding
  const [linkBook, setLinkBook] = useState<PersonRow | null>(null);
  const bookStub = (p: PersonRow): HubCustomer | null => {
    const h = p.holdings.find((x) => x.source === "hub");
    if (!h) return null;
    return {
      id: h.id, project_key: h.project_key, project_name: h.project_name, project_type: h.project_type,
      file_no: h.file_no ?? null, name: h.holder_name || p.name, mobile: p.mobile, district: null, nid: null, reference: null,
      joining_date: p.joined, total_price: 0, total_paid: h.paid, total_remaining: 0, dividend: 0,
      withdrawn: 0, balance: h.balance, payments_count: 0, reference_officer_id: null, investor_uid: h.linked_uid ?? null, deleted_at: null, bio: {},
    };
  };

  useEffect(() => { const t = setTimeout(() => setMounted(true), 40); return () => clearTimeout(t); }, []);
  useEffect(() => { setPage(1); }, [q, status, projFilter, perPage]);

  const hubProjects = useMemo(() => projects.filter((p) => p.type !== "investment"), [projects]);
  // the ten biggest balances — each tower is a button that singles its account out below
  const top = useMemo(() => [...people].sort((a, b) => b.totalBalance - a.totalBalance).slice(0, 10), [people]);
  const maxBal = Math.max(1, ...top.map((t) => t.totalBalance));
  // accounts holding app money with no book file behind it (the "app" badge)
  const appOnlyCount = useMemo(() => people.filter((p) => p.holdings.some((h) => h.source === "app")).length, [people]);
  const deletableCount = useMemo(() => people.filter(isDeletable).length, [people]);
  // accounts whose PWA (app ledger) and book disagree — the customer sees a different figure than the office
  const mismatchCount = useMemo(() => people.filter((p) => p.pwa_gap_note).length, [people]);
  // paying people, and how many customer files (across projects) those payers hold
  const payingMemberships = useMemo(() => people.filter(isPaying).reduce((s, p) => s + p.projectKeys.length, 0), [people]);
  // Dashboard-style date filter (owner, 2026-12-14): drives the two sales
  // cards — customers who got a NEW file inside the range (by the file's
  // joining date), the real-estate projects on one card and the deposit
  // schemes on the other (2026-12-18). A customer counts once however many
  // files they opened; balances and holdings stay live snapshots.
  const [applied, setApplied] = useState<AppliedRange>(() => (initialRange ? rangeFromQuery(initialRange) : null) ?? DEFAULT_RANGE);
  // each sales card is a button: on = the table lists exactly those customers,
  // and the money card shows what those new files are worth ("all" = both
  // kinds, which is how the Dashboard's single New sales card arrives)
  const [newKind, setNewKind] = useState<SaleKind | null>(initialNew ?? null);
  const showNew = newKind !== null;
  // a "Top holders" tower is a button too: on = the table shows just that account
  const [focusId, setFocusId] = useState<string | null>(null);
  // the id only counts while that account is still listed (a refresh may have removed it)
  const focusKey = useMemo(() => (focusId && people.some((p) => p.id === focusId) ? focusId : null), [people, focusId]);
  const focused = focusKey ? people.find((p) => p.id === focusKey) ?? null : null;
  const listRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const pickHolder = (id: string) => {
    const on = focusKey !== id;
    setFocusId(on ? id : null);
    setNewKind(null);
    setPage(1);
    if (on) requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const pickNew = (kind: "re" | "dep") => {
    const on = newKind !== kind;
    setNewKind(on ? kind : null);
    setFocusId(null);
    setPage(1);
    // bring the cards to the top: the money card and the start of the list are then both in view
    if (on) requestAnimationFrame(() => cardsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  // the project picked in the toolbar narrows the sales cards too
  const saleProject = projFilter === "all" ? null : projFilter;
  // counted by the shared rule (src/lib/new-sales.ts) — with no project picked, the Dashboard's card shows the same numbers
  const sales = useMemo(() => {
    const [from, to] = resolveWindow(applied);
    return newSaleFigures(people, from, to, saleProject);
  }, [people, applied, saleProject]);
  // "Last 12 months", or "Last 12 months · Fuzala Tower" when a project is picked
  const saleWhere = `${applied.label}${saleProject ? ` · ${projects.find((p) => p.key === saleProject)?.name ?? saleProject}` : ""}`;
  const filesText = (n: number) => `${n.toLocaleString("en-IN")} file${n === 1 ? "" : "s"}`;
  const peopleText = (n: number) => `${n.toLocaleString("en-IN")} customer${n === 1 ? "" : "s"}`;
  /** One sales card — a button that lists its customers below. */
  const saleCard = (kind: "re" | "dep", label: string, side: { customers: number; files: number }, Icon: typeof Home) => {
    const on = newKind === kind || newKind === "all";
    return (
      <button type="button" onClick={() => pickNew(kind)} aria-pressed={on} title={newKind === kind ? "These customers are listed below — click again to go back" : "Click to list these customers below"}
        className={`grid w-full rounded-2xl text-left outline-none transition-shadow ${on ? "ring-2 ring-brand-blue ring-offset-2 ring-offset-bg" : "focus-visible:ring-2 focus-visible:ring-brand-blue/50"}`}>
        <StatCard label={label} value={side.customers.toLocaleString("en-IN")} sub={`${saleWhere} · ${filesText(side.files)}`} icon={Icon} tone="success" />
      </button>
    );
  };
  // arriving from the Dashboard's New sales card: land on the list itself
  useEffect(() => { if (initialNew) listRef.current?.scrollIntoView({ block: "start" }); }, [initialNew]);
  const statusOptions = useMemo(() => [
    { value: "all", label: "All customers", count: totals.uniqueCount },
    { value: "paying", label: "Paying", count: totals.payers },
    { value: "nonpaying", label: "Non-paying", count: totals.uniqueCount - totals.payers },
    { value: "verified", label: "Verified", count: health.verified },
    { value: "unverified", label: "Unverified", count: health.unverified },
    { value: "withdrawn", label: "Withdrawn", count: totals.withdrawn },
    { value: "apponly", label: "App-only holding", count: appOnlyCount },
    { value: "deletable", label: "Deletable · never transacted", count: deletableCount },
    { value: "mismatch", label: "PWA ≠ book", count: mismatchCount },
  ], [totals, health, appOnlyCount, deletableCount, mismatchCount]);
  // the project filter: each project with how many customers (rows of this list) hold a file in it
  const projectOptions = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of people) for (const k of p.projectKeys) n.set(k, (n.get(k) ?? 0) + 1);
    return [{ value: "all", label: "All projects", count: people.length }, ...projects.map((p) => ({ value: p.key, label: p.name, count: n.get(p.key) ?? 0 }))];
  }, [people, projects]);
  // never transacted either, but the office gave them a project file — shown as a note, not listed
  const idleWithFile = useMemo(() => people.filter((p) => p.never_transacted && p.holdings.length > 0).length, [people]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const [winFrom, winTo] = resolveWindow(applied);
    // the "New sales" card is on → that list replaces the status filter
    const st: StatusFilter = newKind ? "all" : status;
    return people.filter((p) => {
      if (focusKey) return p.id === focusKey; // a top-holder tower is on: just that account
      if (projFilter !== "all" && !p.projectKeys.includes(projFilter)) return false;
      // a sales card is on: only who opened a file of that kind in the range (in the picked project, when there is one)
      if (newKind && freshFiles(p.holdings, winFrom, winTo, projFilter === "all" ? null : projFilter, newKind).length === 0) return false;
      const app = !!p.app;
      if (st === "verified" && !(app && p.is_verified)) return false;
      if (st === "unverified" && !(app && !p.is_verified)) return false;
      if (st === "withdrawn" && !p.is_withdrawn) return false;
      if (st === "apponly" && !p.holdings.some((h) => h.source === "app")) return false;
      if (st === "deletable" && !isDeletable(p)) return false;
      if (st === "mismatch" && !p.pwa_gap_note) return false;
      if (st === "paying" && !isPaying(p)) return false;
      if (st === "nonpaying" && isPaying(p)) return false;
      if (!term) return true;
      // every holding's book file number is searchable too — an account's own
      // File ID can differ from (or lack) the file the office knows
      return `${p.name} ${p.mobile ?? ""} ${p.uid ?? ""} ${p.fid ?? ""} ${p.email ?? ""} ${p.holdings.map((h) => h.file_no ?? "").join(" ")} ${p.projectNames.join(" ")}`.toLowerCase().includes(term);
    });
  }, [people, q, projFilter, status, newKind, applied, focusKey]);

  const sorted = useMemo(() => {
    const dir = asc ? 1 : -1;
    const term = q.trim().toLowerCase();
    // Searching "Promise City" matches every customer OF that project too (via
    // the project name) — so rows whose OWN name/number/File/UID match rank
    // first, instead of the person you meant drowning on the last page.
    const direct = (p: PersonRow) => `${p.name} ${p.mobile ?? ""} ${p.uid ?? ""} ${p.fid ?? ""} ${p.email ?? ""} ${p.holdings.map((h) => h.file_no ?? "").join(" ")}`.toLowerCase().includes(term);
    return [...filtered].sort((a, b) => {
      if (term) {
        const da = direct(a) ? 0 : 1, db = direct(b) ? 0 : 1;
        if (da !== db) return da - db;
      }
      let d = 0;
      if (sortKey === "name") d = a.name.localeCompare(b.name);
      else if (sortKey === "joined") d = (a.joined ?? "").localeCompare(b.joined ?? "");
      else if (sortKey === "price") d = priceOf(a) - priceOf(b);
      else if (sortKey === "due") d = (a.totalRemaining ?? -1) - (b.totalRemaining ?? -1);
      else if (sortKey === "profit") d = a.totalProfit - b.totalProfit;
      else d = a.totalBalance - b.totalBalance;
      return d * dir;
    });
  }, [filtered, sortKey, asc, q]);

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / perPage));
  const curPage = Math.min(page, pageCount);
  const start = (curPage - 1) * perPage;
  const pageRows = sorted.slice(start, start + perPage);

  const selectedRows = useMemo(() => sorted.filter((p) => selected.has(p.id)), [sorted, selected]);
  const selCount = selectedRows.length;
  const allSelected = total > 0 && selCount === total;
  // bulk delete only ever takes never-used accounts — the rest of a selection is left alone
  const selDeletable = useMemo(() => selectedRows.filter(isDeletable), [selectedRows]);
  const toggleOne = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selectAllInFilter = () => setSelected(new Set(sorted.map((p) => p.id)));
  const clearSelection = () => setSelected(new Set());
  function askBulkDelete() {
    if (selDeletable.length === 0) {
      toast("None of the selected rows can be deleted in bulk — bulk delete only takes accounts that never had a transaction and hold no project file. Delete the others one at a time from the ⋮ menu.", "error");
      return;
    }
    setBulkErr(null);
    setBulkConfirm(true);
  }
  function runBulkDelete() {
    setBulkErr(null);
    const uids = selDeletable.map((p) => p.uid).filter((u): u is string => !!u);
    startBulk(async () => {
      const r = await archivePeopleBulk(uids);
      if (!r.ok) { setBulkErr(r.error); return; }
      toast(r.message || "Moved to the archive.", "success");
      setBulkConfirm(false);
      clearSelection();
      router.refresh();
    });
  }
  const setSort = (k: SortKey) => { if (sortKey === k) setAsc((v) => !v); else { setSortKey(k); setAsc(false); } };

  function exportCsv() {
    const head = ["#", "Name", "Mobile", "File ID", "App UID", "Status", "Joined", "Projects", "T. Selling Price", "T. Paid", "T. Due", "Profit"];
    const lines = [head.join(",")];
    sorted.forEach((p, i) => {
      const status = (p.is_withdrawn ? "Withdrawn · " : "") + (p.app ? `${p.is_active ? "Active" : "Inactive"} / ${p.is_verified ? "Verified" : "Unverified"}` : "Book");
      const cells = [i + 1, p.name, localPhone(p.mobile), p.fid ?? "", p.uid ?? "", status, p.joined ?? "", p.projectNames.join(" | "), Math.round(priceOf(p)) || "", Math.round(p.totalBalance), p.totalRemaining == null ? "" : Math.round(p.totalRemaining), Math.round(p.totalProfit)];
      lines.push(cells.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(","));
    });
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = u; a.download = `all-customers-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(u);
  }

  async function exportPdf() {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    const cols = [
      { k: "name", t: "Name", x: 40, w: 165 },
      { k: "phone", t: "Mobile", x: 205, w: 95 },
      { k: "proj", t: "Projects", x: 300, w: 120 },
      { k: "price", t: "T. Selling Price", x: 420, w: 95, r: true },
      { k: "bal", t: "T. Paid", x: 515, w: 90, r: true },
      { k: "due", t: "T. Due", x: 605, w: 90, r: true },
      { k: "profit", t: "Profit", x: 695, w: 85, r: true },
    ];
    const drawHeader = () => {
      doc.setFillColor(24, 71, 161); doc.rect(0, 0, W, 50, "F");
      doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(15);
      doc.text("Promise City — All Customers", 40, 32);
      doc.setFontSize(9); doc.setFont("helvetica", "normal");
      doc.text(`${total} customers  •  balance ${pdfMoney(totals.finalBalance)}  •  collected ${pdfMoney(totals.collected)}`, W - 40, 32, { align: "right" });
      doc.setFillColor(238, 241, 246); doc.rect(0, 56, W, 20, "F");
      doc.setTextColor(60, 60, 60); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
      for (const c of cols) doc.text(c.t, c.r ? c.x + c.w - 4 : c.x, 70, { align: c.r ? "right" : "left" });
    };
    drawHeader();
    let y = 92;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
    sorted.forEach((p, i) => {
      if (y > H - 30) { doc.addPage(); drawHeader(); y = 92; }
      if (i % 2 === 0) { doc.setFillColor(249, 250, 252); doc.rect(0, y - 10, W, 16, "F"); }
      doc.setTextColor(30, 30, 30);
      const cell: Record<string, string> = {
        name: (p.name || "").slice(0, 34), phone: localPhone(p.mobile), proj: p.projectNames.join(", ").slice(0, 24),
        price: priceOf(p) ? pdfMoney(priceOf(p)) : "-", bal: pdfMoney(p.totalBalance), due: p.totalRemaining == null ? "-" : pdfMoney(p.totalRemaining), profit: pdfMoney(p.totalProfit),
      };
      for (const col of cols) doc.text(cell[col.k], col.r ? col.x + col.w - 4 : col.x, y, { align: col.r ? "right" : "left" });
      y += 16;
    });
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) { doc.setPage(p); doc.setTextColor(150, 150, 150); doc.setFontSize(8); doc.text(`Generated ${new Date().toLocaleString("en-GB")}  •  Page ${p}/${pages}`, W / 2, H - 14, { align: "center" }); }
    doc.save(`all-customers-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  // a plain render helper, not a component: it holds no state, and a component
  // declared inside the render would be re-created (and remounted) every time
  const sortH = (k: SortKey, label: string, right?: boolean) => (
    <button onClick={() => setSort(k)} className={`inline-flex items-center gap-1 ${right ? "flex-row-reverse" : ""} ${sortKey === k ? "text-brand-blue" : "hover:text-fg"}`}>
      {label}{sortKey !== k ? <ArrowUpDown className="h-3 w-3 opacity-40" /> : asc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
    </button>
  );

  return (
    <div className="space-y-5">
      {/* date range — drives the "New sales" card (balances are live snapshots) */}
      <div className="flex items-center justify-end">
        <DateRangeFilter applied={applied} onApply={(r) => { setApplied(r); setPage(1); }} />
      </div>
      {/* primary stats */}
      <div ref={cardsRef} className="grid scroll-mt-24 grid-cols-2 gap-3 lg:grid-cols-5">
        {/* The money card follows the sales card that is on (the owner's ask,
            2026-12-18): real estate → what those new files sold for, brought in
            and still owe; deposit → what those new files brought in (a deposit
            has no selling price and no due). Otherwise the live final balance. */}
        {newKind === "re" ? (
          <StatCard label="New real estate sales" icon={Wallet} tone="success"
            value={
              <span className="block space-y-0.5 text-[15px] leading-5">
                {([["Total sale", sales.re.sale], ["Total collected", sales.re.collected], ["Total due", sales.re.due]] as const).map(([k, v]) => (
                  <span key={k} title={fmt(v)} className="flex items-baseline justify-between gap-2"><span className="text-xs font-semibold text-fg-muted">{k}</span><span>{compact(v)}</span></span>
                ))}
              </span>
            }
            sub={`${saleWhere} · ${filesText(sales.re.files)}${sales.re.unpriced ? ` · ${sales.re.unpriced} without a price` : ""}`} />
        ) : newKind === "dep" ? (
          <StatCard label="Total collected · new deposits" value={<span title={fmt(sales.dep.collected)}>{compact(sales.dep.collected)}</span>} sub={`${saleWhere} · ${filesText(sales.dep.files)}`} icon={Wallet} tone="success" />
        ) : (
          <StatCard label="Final balance" value={compact(totals.finalBalance)} sub={`${compact(totals.collected)} collected · ${totals.payers.toLocaleString("en-IN")} paying`} icon={Wallet} tone="success" />
        )}
        {/* paying people + the files those payers hold; under it everyone — the
            old "Unique people" card folded in here (the owner's ask, 2026-12-18) */}
        <StatCard label="Paying customers" value={totals.payers.toLocaleString("en-IN")} icon={Users} tone="info"
          sub={<>
            <span className="block">{payingMemberships.toLocaleString("en-IN")} customer files across projects</span>
            <span className="block">Total: {totals.uniqueCount.toLocaleString("en-IN")} unique people · {totals.memberships.toLocaleString("en-IN")} customers</span>
          </>} />
        {/* new sales in the selected window: customers who got a NEW file — the
            five real-estate projects on one card, the deposit schemes on the
            other. Click = list them below. */}
        {saleCard("re", "Real estate sales", sales.re, Home)}
        {saleCard("dep", "Deposit sales", sales.dep, PiggyBank)}
        <StatCard label="Projects" value={hubProjects.length.toLocaleString("en-IN")} sub="real estate + deposit" icon={Building2} tone="neutral" />
      </div>

      {/* app-account health + top holders */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-bg p-4">
          <p className="mb-3 text-sm font-bold text-fg">App account health</p>
          <div className="flex items-center justify-around">
            <Donut mounted={mounted} pct={health.verifiedPct} color="#1847A1" label="Verified" a={`${health.verified} yes`} b={`${health.unverified} no`} />
            <Donut mounted={mounted} pct={health.activePct} color="#10b981" label="Active" a={`${health.active} on`} b={`${health.inactive} off`} />
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-bg p-4 lg:col-span-2">
          <p className="mb-3 flex items-center gap-1.5 text-sm font-bold text-fg"><Trophy className="h-4 w-4 text-amber-500" /> Top holders by current balance <span className="text-[11px] font-normal text-fg-faint">(all projects combined · click a tower to show that account)</span></p>
          {top.length === 0 ? <p className="py-8 text-center text-sm text-fg-muted">No data.</p> : (
            <>
              <div className="flex h-32 items-end gap-1">
                {top.map((u, i) => (
                  <button key={u.id} type="button" onClick={() => pickHolder(u.id)} aria-pressed={focusKey === u.id}
                    title={focusKey === u.id ? `${u.name} is shown below — click again to show everyone` : `${u.name}: ${taka(u.totalBalance)} — click to show this account below`}
                    className={`group relative flex h-full flex-1 cursor-pointer items-end justify-center rounded outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-brand-blue/50 ${focusKey && focusKey !== u.id ? "opacity-40 hover:opacity-80" : ""}`}>
                    <div className={`w-full max-w-[52px] rounded-t bg-gradient-to-t from-brand-blue to-brand-blue/55 transition-[height] duration-700 group-hover:from-brand-blue-dark ${focusKey === u.id ? "ring-2 ring-brand-blue ring-offset-2 ring-offset-bg" : ""}`}
                      style={{ height: mounted ? `${Math.max(3, (u.totalBalance / maxBal) * 100)}%` : "0%", transitionDelay: `${i * 60}ms` }} />
                    <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-fg px-1.5 py-0.5 text-[9px] font-semibold text-bg opacity-0 transition-opacity group-hover:opacity-100">{compact(u.totalBalance)}</span>
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex gap-1">
                {top.map((u) => <span key={u.id} className={`flex-1 truncate text-center text-[9px] ${focusKey === u.id ? "font-bold text-brand-blue" : "text-fg-faint"}`}>{firstName(u.name)}</span>)}
              </div>
            </>
          )}
        </div>
      </div>

      {/* toolbar */}
      <div ref={listRef} className="flex scroll-mt-24 flex-wrap items-center gap-2.5">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-blue/30 bg-brand-blue-tint px-3 py-2.5 text-sm font-bold text-brand-blue">
          <Users className="h-4 w-4" /> {total.toLocaleString("en-IN")} <span className="font-medium text-brand-blue/70">of {people.length}</span>
        </span>
        {/* deleted things live in the sidebar's Archive section now */}
        <div className="relative min-w-[160px] max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setFocusId(null); }} placeholder="Search name, mobile, UID, project…"
            className="w-full rounded-xl border border-border bg-bg py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-blue/50" />
        </div>
        <FilterDropdown value={projFilter} onChange={(v) => { setProjFilter(v); setFocusId(null); }} options={projectOptions} title="Filter by project — the number is how many customers hold a file in it" />
        <FilterDropdown value={focusKey || showNew ? "" : status} label={focusKey ? "Top holder" : newKind === "re" ? "Real estate sales" : newKind === "dep" ? "Deposit sales" : showNew ? "New sales" : undefined} onChange={(v) => { setStatus(v as StatusFilter); setNewKind(null); setFocusId(null); setPage(1); }} options={statusOptions} title="Filter customers" />
        <select value={perPage} onChange={(e) => setPerPage(Number(e.target.value))} className="rounded-xl border border-border bg-bg px-3 py-2.5 text-sm font-medium text-fg outline-none focus:border-brand-blue/50">
          {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
        </select>
        <DownloadMenu onCsv={exportCsv} onPdf={exportPdf} />
        <button onClick={() => setTypesOpen(true)} title="Add or remove transaction types" className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2.5 text-sm font-semibold text-fg hover:border-brand-blue/40 hover:text-brand-blue"><Tags className="h-4 w-4" /> Types</button>
        <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue px-3 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark"><UserPlus className="h-4 w-4" /> Add customer</button>
      </div>

      {focused && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-blue/30 bg-brand-blue-tint px-4 py-2.5 text-sm text-brand-blue-dark">
          <span>Showing <b>{focused.name}</b> — no. {top.findIndex((t) => t.id === focused.id) + 1} of the top holders, balance <b>{fmt(focused.totalBalance)}</b>.</span>
          <button type="button" onClick={() => { setFocusId(null); setPage(1); }} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-brand-blue/30 bg-bg px-2.5 py-1 text-xs font-semibold text-brand-blue hover:bg-brand-blue/10"><X className="h-3.5 w-3.5" /> Clear</button>
        </div>
      )}
      {showNew && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-blue/30 bg-brand-blue-tint px-4 py-2.5 text-sm text-brand-blue-dark">
          <span>
            {newKind === "re" ? (
              <><b>{peopleText(sales.re.customers)}</b> with a new real-estate sale · <b>{saleWhere}</b> — {filesText(sales.re.files)}: total sale <b>{fmt(sales.re.sale)}</b> · collected <b>{fmt(sales.re.collected)}</b> · due <b>{fmt(sales.re.due)}</b>{sales.re.unpriced ? ` (${filesText(sales.re.unpriced)} without a price)` : ""}.</>
            ) : newKind === "dep" ? (
              <><b>{peopleText(sales.dep.customers)}</b> with a new deposit · <b>{saleWhere}</b> — {filesText(sales.dep.files)}: total collected <b>{fmt(sales.dep.collected)}</b>.</>
            ) : (
              <><b>{peopleText(sales.total)}</b> with a new sale · <b>{saleWhere}</b> — real estate {sales.re.customers.toLocaleString("en-IN")} · deposit {sales.dep.customers.toLocaleString("en-IN")}.</>
            )}
            {" "}Counted by the day each file was opened; a customer who opened two files is listed once.
          </span>
          <button type="button" onClick={() => { setNewKind(null); setPage(1); }} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-brand-blue/30 bg-bg px-2.5 py-1 text-xs font-semibold text-brand-blue hover:bg-brand-blue/10"><X className="h-3.5 w-3.5" /> Clear</button>
        </div>
      )}
      {!showNew && !focused && status === "mismatch" && (
        <div className="rounded-xl border border-brand-red/30 bg-brand-red-tint px-4 py-3 text-xs leading-relaxed text-brand-red-dark">
          <b>{mismatchCount} account{mismatchCount === 1 ? "" : "s"}</b> where the customer&apos;s PWA shows a different amount than this dashboard.
          The dashboard reads the book; the PWA adds up the app entries. Each row says by how much (hover for the project).
          Usually the app holds an entry twice — an old lump or an archived duplicate&apos;s entries. Open the customer, compare the app entries with the book payments of that project, and remove the extra one or add the missing one; the row leaves this list as soon as the two agree.
        </div>
      )}

      {!showNew && !focused && status === "deletable" && (
        <div className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          <b>{deletableCount} account{deletableCount === 1 ? "" : "s"}</b> opened and never used: not one transaction since the day they were created, and no project file.
          Anyone who paid in and later withdrew is <b>not</b> here — they have a history and stay in the system.
          Delete from the ⋮ menu on a row; a deleted account waits in Archivify for 30 days and can be restored.
          {idleWithFile > 0 && <> {idleWithFile} more have never transacted either but hold a project file in the book — they are left out on purpose; look under Non-paying.</>}
        </div>
      )}

      {selCount > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-brand-blue/30 bg-brand-blue-tint px-4 py-2.5 text-sm">
          <span className="inline-flex items-center gap-1.5 font-bold text-brand-blue-dark"><CheckSquare className="h-4 w-4" /> {selCount.toLocaleString("en-IN")} selected</span>
          {!allSelected && <button type="button" onClick={selectAllInFilter} className="font-semibold text-brand-blue hover:underline">Select all {total.toLocaleString("en-IN")} in this filter</button>}
          <button type="button" onClick={clearSelection} className="font-semibold text-fg-muted hover:underline">Clear</button>
          <button type="button" onClick={askBulkDelete} className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-brand-red px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-red-dark"><Trash2 className="h-3.5 w-3.5" /> Delete selected</button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-border bg-bg">
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-bg-soft/95 backdrop-blur">
              <tr className="border-b border-border">
                {/* one click = everything in the current filter, all pages */}
                <th className="w-9 py-2.5 pl-3 pr-0 text-left">
                  <button type="button" onClick={() => (allSelected ? clearSelection() : selectAllInFilter())} disabled={total === 0} title={allSelected ? "Clear the selection" : `Select all ${total} in this filter`} aria-label="Select all in this filter" className="grid h-6 w-6 place-items-center rounded text-fg-muted hover:text-brand-blue disabled:opacity-40">
                    {allSelected ? <CheckSquare className="h-[18px] w-[18px] text-brand-blue" /> : selCount > 0 ? <MinusSquare className="h-[18px] w-[18px] text-brand-blue" /> : <Square className="h-[18px] w-[18px]" />}
                  </button>
                </th>
                <th className="w-10 px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-fg-muted">#</th>
                {/* Owner's reading order: Status → Joined → Projects → Paid → Profit → Balance */}
                <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-fg-muted">{sortH("name", "Customer")}</th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-fg-muted">Status</th>
                <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide text-fg-muted">{sortH("joined", "Joined", true)}</th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-fg-muted">Projects</th>
                {/* the owner's reading order (2026-12-14): selling price → paid →
                    due, profit last. "T. Paid" is the customer's CURRENT BALANCE
                    (what the company holds for them now), not the gross ever paid in. */}
                <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide text-fg-muted" title="Total selling price — the contract prices of this customer's real-estate files">{sortH("price", "T. Selling Price", true)}</th>
                <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide text-fg-muted" title="Total paid — the customer's current balance with the company">{sortH("balance", "T. Paid", true)}</th>
                <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide text-fg-muted" title="Total due — what is still to pay on the priced files">{sortH("due", "T. Due", true)}</th>
                <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide text-fg-muted">{sortH("profit", "Profit", true)}</th>
                <th className="px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wide text-fg-muted">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr><td colSpan={11} className="px-3 py-12 text-center text-sm text-fg-muted">No people match.</td></tr>
              ) : pageRows.map((p, i) => {
                const tint = avatarTint(p.id);
                const isApp = !!p.app;
                return (
                  <tr key={p.id} className={`border-b border-border/60 align-top transition-colors hover:bg-bg-soft/50 ${selected.has(p.id) || focusKey === p.id ? "bg-brand-blue-tint/40" : ""} ${focusKey === p.id ? "outline outline-2 -outline-offset-2 outline-brand-blue/50" : ""}`} style={p.is_withdrawn ? { backgroundColor: "rgba(239, 68, 68, 0.2)" } : undefined} title={p.is_withdrawn ? "Marked as withdrawn" : undefined}>
                    <td className="py-3 pl-3 pr-0">
                      <button type="button" onClick={() => toggleOne(p.id)} aria-label={selected.has(p.id) ? "Deselect" : "Select"} className="grid h-6 w-6 place-items-center rounded text-fg-muted hover:text-brand-blue">
                        {selected.has(p.id) ? <CheckSquare className="h-[18px] w-[18px] text-brand-blue" /> : <Square className="h-[18px] w-[18px]" />}
                      </button>
                    </td>
                    <td className="px-3 py-3 text-fg-faint">{start + i + 1}</td>
                    <td className="px-3 py-3">
                      <button onClick={() => setDetail(p)} className="flex items-center gap-2.5 text-left">
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${tint.bg} ${tint.fg}`}>{initial(p.name)}</span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 truncate font-semibold text-fg hover:text-brand-blue">
                            {p.name || "—"}
                            {isApp && p.is_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-brand-blue" />}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-fg-muted"><Phone className="h-3 w-3 text-fg-faint" /> {localPhone(p.mobile)}{p.fid ? <span className="ml-1 text-fg-faint">· File {p.fid}</span> : isApp && p.uid ? <span className="ml-1 text-fg-faint">· {p.uid}</span> : null}</div>
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      {isApp ? (
                        <div className="flex flex-col gap-1">
                          <span className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-bold ${p.is_active ? "bg-emerald-500/15 text-emerald-600" : "bg-fg-faint/15 text-fg-muted"}`}>{p.is_active ? "Active" : "Inactive"}</span>
                          <span className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-bold ${p.is_verified ? "bg-brand-blue-tint text-brand-blue" : "bg-amber-500/15 text-amber-600"}`}>{p.is_verified ? "Verified" : "Unverified"}</span>
                          {p.is_withdrawn && <span className="w-fit rounded-full bg-brand-red px-2 py-0.5 text-[10px] font-bold text-white">Withdrawn</span>}
                        </div>
                      ) : (
                        <span className="w-fit rounded-full bg-bg-soft px-2 py-0.5 text-[10px] font-bold text-fg-muted">Book</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-xs text-fg-muted">{fmtDate(p.joined)}</td>
                    <td className="px-3 py-3">
                      <button onClick={() => setDetail(p)} className="text-left text-fg-muted hover:text-brand-blue" title={p.projectNames.join(", ")}>
                        {p.projectNames.length <= 1 ? (p.projectNames[0] ?? "—") : <>{p.projectNames[0]} <span className="rounded-full bg-bg-soft px-1.5 py-0.5 text-[10px] font-semibold text-fg-muted">+{p.projectNames.length - 1}</span></>}
                      </button>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-fg-muted">{priceOf(p) ? fmt(priceOf(p)) : "—"}</td>
                    <td className={`px-3 py-3 text-right font-bold tabular-nums ${p.totalBalance < 0 ? "text-brand-red-dark" : "text-brand-blue"}`}>
                      {fmt(p.totalBalance)}
                      {/* the customer's PWA adds up differently — by how much, and where */}
                      {p.pwa_gap_note && (
                        <p title={p.pwa_gap_note} className="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-brand-red-dark">
                          PWA {(p.pwa_gap ?? 0) >= 0 ? "+" : "−"}{fmt(Math.abs(p.pwa_gap ?? 0))}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-fg">{p.totalRemaining == null ? "—" : fmt(p.totalRemaining)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-emerald-600">{p.totalProfit ? fmt(p.totalProfit) : "—"}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {isApp && p.app ? (
                          <RowActions person={p} onView={() => setDetail(p)} types={typeList} investorProjects={investorProjects} hubProjects={hubProjects} />
                        ) : (
                          <>
                            <button onClick={() => setDetail(p)} title="View holdings" className="grid h-8 w-8 place-items-center rounded-lg border border-border text-fg-faint transition-colors hover:border-brand-blue/40 hover:text-brand-blue"><UserRound className="h-4 w-4" /></button>
                            {/* book-only person (no live app account): edit the
                                holdings from the popup, or link them to an account */}
                            <button onClick={() => setDetail(p)} title="Edit holdings (open the popup — each file has its own edit / transactions)" className="grid h-8 w-8 place-items-center rounded-lg border border-border text-fg-faint transition-colors hover:border-brand-blue/40 hover:text-brand-blue"><Pencil className="h-4 w-4" /></button>
                            {p.holdings.some((h) => h.source === "hub") && (
                              <button onClick={() => setLinkBook(p)} title="Link to an app account" className="grid h-8 w-8 place-items-center rounded-lg border border-border text-fg-faint transition-colors hover:border-violet-300 hover:text-violet-600"><Link2 className="h-4 w-4" /></button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2.5 text-sm">
          <p className="text-fg-muted">Showing <b className="text-fg">{total === 0 ? 0 : start + 1}–{Math.min(start + perPage, total)}</b> of <b className="text-fg">{total}</b>{total !== people.length && <span className="text-fg-faint"> (filtered from {people.length})</span>}</p>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={curPage <= 1} className="grid h-8 w-8 place-items-center rounded-lg border border-border text-fg-muted hover:border-brand-blue/40 hover:text-brand-blue disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
            {Array.from({ length: pageCount }, (_, i) => i + 1).filter((p) => p === 1 || p === pageCount || Math.abs(p - curPage) <= 1).map((p, idx, arr) => (
              <span key={p} className="flex items-center">
                {idx > 0 && arr[idx - 1] !== p - 1 && <span className="px-1 text-fg-faint">…</span>}
                <button onClick={() => setPage(p)} className={`grid h-8 min-w-8 place-items-center rounded-lg border px-2 text-sm font-semibold ${p === curPage ? "border-brand-blue bg-brand-blue text-white" : "border-border text-fg-muted hover:border-brand-blue/40 hover:text-brand-blue"}`}>{p}</button>
              </span>
            ))}
            <button onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={curPage >= pageCount} className="grid h-8 w-8 place-items-center rounded-lg border border-border text-fg-muted hover:border-brand-blue/40 hover:text-brand-blue disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </div>

      {detail && <PersonModal person={detail} onClose={() => setDetail(null)} investorTypes={typeList} investorProjects={investorProjects} />}
      {bulkConfirm && (
        <TypeConfirm
          kind="delete" name="" pending={bulkPending} err={bulkErr}
          title={`Delete ${selDeletable.length} unused account${selDeletable.length === 1 ? "" : "s"}?`}
          message={`${selDeletable.length} account${selDeletable.length === 1 ? "" : "s"} that never had a transaction and hold no project file will leave every list and wait in Archivify for 30 days, restorable in one click.${selCount > selDeletable.length ? ` The other ${selCount - selDeletable.length} selected row${selCount - selDeletable.length === 1 ? " has" : "s have"} transactions or a project file — bulk delete leaves them untouched; delete those one at a time from the ⋮ menu.` : ""}`}
          onCancel={() => setBulkConfirm(false)} onConfirm={runBulkDelete}
        />
      )}
      {typesOpen && (
        <TypesModal
          types={typeList}
          onAdded={(t) => setTypeList((l) => [...l, t])}
          onRemoved={(n) => setTypeList((l) => l.filter((x) => x.name !== n))}
          onClose={() => setTypesOpen(false)}
        />
      )}
      {linkBook && bookStub(linkBook) && <LinkModal customer={bookStub(linkBook)!} onClose={() => setLinkBook(null)} />}
      {adding && <CustomerFormModal project={hubProjects[0] ?? { key: "", name: "", type: "real_estate", sort: 0 }} customer={null} projects={hubProjects} onClose={() => setAdding(false)} />}
    </div>
  );
}

/** All six row actions behind one three-dot menu (the owner's ask, 2026-12-14):
 *  View holdings / Transactions / Edit / Deactivate / Mark withdrawn / Delete.
 *  The table scrolls inside a max-height box, so the menu is placed FIXED from
 *  the button (flipping upward near the bottom) or the lower rows would clip
 *  it. The risky three keep their type-to-confirm dialog; Delete still goes
 *  to the 30-day Archive. */
function RowActions({ person, onView, types, investorProjects, hubProjects }: { person: PersonRow; onView: () => void; types: TypeOpt[]; investorProjects: ProjectOpt[]; hubProjects: HubProject[] }) {
  const router = useRouter();
  const btnRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean }>({ top: 0, left: 0, up: false });
  const [txnsOpen, setTxnsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | "deactivate" | "activate" | "delete" | "withdraw" | "unwithdraw">(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle() {
    if (open) return setOpen(false);
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const up = r.bottom > window.innerHeight - 270;
      setPos({ top: up ? r.top - 6 : r.bottom + 6, left: Math.max(8, r.right - 208), up });
    }
    setOpen(true);
  }

  function run(kind: "deactivate" | "activate" | "delete" | "withdraw" | "unwithdraw") {
    setErr(null);
    start(async () => {
      const r = kind === "delete"
        ? await archivePerson(person.uid!)
        : kind === "withdraw" || kind === "unwithdraw"
          ? await setInvestorWithdrawn(person.uid!, kind === "withdraw")
          : await setInvestorActive(person.uid!, kind === "activate");
      if (!r.ok) return setErr(r.error);
      setConfirm(null);
      router.refresh();
    });
  }

  const item = "flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm font-medium";
  return (
    <>
      <button ref={btnRef} type="button" onClick={toggle} title="Actions" aria-haspopup="menu" aria-expanded={open} className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-bg text-fg-muted transition-all hover:-translate-y-0.5 hover:border-brand-blue/40 hover:text-brand-blue hover:shadow-sm">
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div role="menu" className="fixed z-40 w-52 overflow-hidden rounded-xl border border-border bg-bg shadow-xl" style={{ top: pos.top, left: pos.left, transform: pos.up ? "translateY(-100%)" : undefined }}>
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onView(); }} className={`${item} text-fg hover:bg-bg-soft`}>
              <UserRound className="h-4 w-4 text-brand-blue" /> View holdings
            </button>
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setTxnsOpen(true); }} className={`${item} border-t border-border/60 text-fg hover:bg-bg-soft`}>
              <CreditCard className="h-4 w-4 text-emerald-600" /> Transactions
            </button>
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setEditOpen(true); }} className={`${item} border-t border-border/60 text-fg hover:bg-bg-soft`}>
              <Pencil className="h-4 w-4 text-fg-muted" /> Edit user
            </button>
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setErr(null); setConfirm(person.is_active ? "deactivate" : "activate"); }} className={`${item} border-t border-border/60 text-fg hover:bg-bg-soft`}>
              {person.is_active ? <UserX className="h-4 w-4 text-amber-600" /> : <UserCheck className="h-4 w-4 text-emerald-600" />} {person.is_active ? "Deactivate user" : "Activate user"}
            </button>
            {/* Manual "withdrawn" mark — red row + counted in the Withdrawn filter.
                Nothing else changes (login, balances, book rows all stay). */}
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setErr(null); setConfirm(person.is_withdrawn ? "unwithdraw" : "withdraw"); }} className={`${item} border-t border-border/60 text-fg hover:bg-bg-soft`}>
              <Ban className={`h-4 w-4 ${person.is_withdrawn ? "text-emerald-600" : "text-brand-red"}`} /> {person.is_withdrawn ? "Unmark withdrawn" : "Withdrawn user"}
            </button>
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setErr(null); setConfirm("delete"); }} className={`${item} border-t border-border/60 text-brand-red-dark hover:bg-brand-red-tint`}>
              <Trash2 className="h-4 w-4" /> Delete user
            </button>
          </div>
        </>
      )}
      {/* the two popups mount only while open — a fresh form each time */}
      {txnsOpen && person.app && <UserTxns user={person.app} types={types} projects={investorProjects} initialOpen hideTrigger onClose={() => setTxnsOpen(false)} />}
      {editOpen && <CustomerEdit person={person} projects={hubProjects} open onOpenChange={setEditOpen} hideTrigger />}
      {confirm && <TypeConfirm kind={confirm} name={person.name} pending={pending} err={err} onCancel={() => setConfirm(null)} onConfirm={() => run(confirm)} />}
    </>
  );
}

/** Confirmation that makes you TYPE the action word before Confirm unlocks.
 *  Exported — the Archive page reuses it for its purge buttons. `title` /
 *  `message` override the kind's stock copy (e.g. holding-specific warnings). */
export function TypeConfirm({ kind, name, pending, err, onCancel, onConfirm, title: titleOverride, message: messageOverride }: {
  kind: "deactivate" | "activate" | "delete" | "purge" | "withdraw" | "unwithdraw"; name: string; pending: boolean; err: string | null;
  onCancel: () => void; onConfirm: () => void; title?: string; message?: string;
}) {
  const [typed, setTyped] = useState("");
  const word = kind === "delete" || kind === "purge" ? "delete" : kind === "deactivate" ? "deactivate" : null;
  const ready = !word || typed.trim().toLowerCase() === word;
  const danger = kind === "delete" || kind === "purge";
  const title = titleOverride ?? (kind === "purge" ? "Delete forever" : kind === "delete" ? "Delete user" : kind === "deactivate" ? "Deactivate user" : kind === "withdraw" ? "Mark as withdrawn" : kind === "unwithdraw" ? "Unmark withdrawn" : "Activate user");
  const message = messageOverride ?? (
    kind === "purge"
      ? `“${name}” will be erased PERMANENTLY — the account, their book rows, every payment and transaction, and their app login. This is an instant delete: there is NO archive and NO restore after this. Be sure.`
      : kind === "delete"
        ? `“${name}” disappears from every list — All Customers, the project pages and reports. They stay in the Archive for 30 days, restorable in one click.`
        : kind === "deactivate"
          ? `“${name}” stays everywhere but their app account is switched off.`
          : kind === "withdraw"
            ? `Mark “${name}” as a withdrawn customer? Their row turns red and they count in the “Withdrawn” filter. Nothing else changes — login, balances and book files stay as they are. You can unmark any time.`
            : kind === "unwithdraw"
              ? `Remove the withdrawn mark from “${name}”? The row goes back to normal.`
              : `Switch “${name}”’s app account back on.`);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => !pending && onCancel()}>
      <div className="w-full max-w-sm animate-[pop_.18s_ease-out] rounded-2xl border border-border bg-bg p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className={`text-base font-bold ${danger ? "text-brand-red-dark" : "text-fg"}`}>{title}</h2>
        <p className="mt-2 text-sm text-fg-muted">{message}</p>
        {word && (
          <div className="mt-3">
            <label className="mb-1 block text-xs font-semibold text-fg-muted">Type <span className={`font-mono font-bold ${danger ? "text-brand-red-dark" : "text-amber-600"}`}>{word}</span> to confirm</label>
            <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={word} className="w-full rounded-xl border border-border bg-bg-soft px-3 py-2.5 text-sm outline-none focus:border-brand-blue/50" />
          </div>
        )}
        {err && <p className="mt-3 rounded-lg bg-brand-red-tint px-3 py-2 text-xs font-medium text-brand-red-dark">{err}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={pending} className="rounded-xl border border-border bg-bg px-4 py-2.5 text-sm font-semibold text-fg hover:border-brand-blue/40 disabled:opacity-50">Cancel</button>
          <button type="button" onClick={onConfirm} disabled={!ready || pending} className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40 ${danger ? "bg-brand-red hover:bg-brand-red-dark" : "bg-brand-blue hover:bg-brand-blue-dark"}`}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />} Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

/** Unified Edit — the same fields as Add customer: the app-user profile
 *  (name / File ID / email / verified / active / password) PLUS "Add to a
 *  project" so an existing customer can be assigned to any project with the
 *  usual book fields. One save updates the account everywhere. */
function CustomerEdit({ person, projects, open: openProp, onOpenChange, hideTrigger }: {
  person: PersonRow; projects: HubProject[];
  /** Controlled mode (the row's three-dot menu): the parent owns open/close. */
  open?: boolean; onOpenChange?: (v: boolean) => void; hideTrigger?: boolean;
}) {
  const router = useRouter();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const setOpen = (v: boolean) => { if (openProp !== undefined) onOpenChange?.(v); else setOwnOpen(v); };
  const [tab, setTab] = useState<"profile" | "assign">("profile");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // profile
  const [name, setName] = useState(person.name);
  const [fid, setFid] = useState(person.fid ?? "");
  const [mobileVal, setMobileVal] = useState(localPhone(person.mobile) || "");
  const [email, setEmail] = useState(person.email ?? "");
  const [verified, setVerified] = useState(!!person.is_verified);
  const [active, setActive] = useState(!!person.is_active);
  const [newPass, setNewPass] = useState("");
  // assign
  const openProjects = projects.filter((pr) => !person.projectKeys.includes(pr.key));
  const [projKey, setProjKey] = useState(openProjects[0]?.key ?? "");
  const [file, setFile] = useState("");
  const [district, setDistrict] = useState("");
  const [joining, setJoining] = useState("");
  const [expiry, setExpiry] = useState("");
  const [monthly, setMonthly] = useState(""); // this file's monthly installment — optional
  const [booking, setBooking] = useState(""); // agreed booking money — optional
  const [yearly, setYearly] = useState(""); // agreed yearly installment — optional
  const [shares, setShares] = useState("");
  // Promise City (land): decimal (শতাংশ) + road / plot / block instead of shares
  const [decimal, setDecimal] = useState("");
  const [road, setRoad] = useState("");
  const [plot, setPlot] = useState("");
  const [block, setBlock] = useState("");
  const isLand = projKey === "promise-city";
  // Road / Plot / Block belong to every real-estate project, not only Promise City (2026-12-04)
  const isEstate = ["fuzala-tower", "fuzala-complex", "promise-city", "ahbab-palace-01", "ahbab-palace-02"].includes(projKey);
  const [price, setPrice] = useState("");
  const [refId, setRefId] = useState<string | null>(null);
  const [refName, setRefName] = useState("");

  const inputCls = "w-full rounded-xl border border-border bg-bg-soft px-3 py-2.5 text-sm outline-none transition-colors focus:border-brand-blue/50";
  const labelCls = "mb-1 block text-xs font-semibold text-fg-muted";

  function saveProfile() {
    setErr(null); setMsg(null);
    const input: InvestorInput = { full_name: name, fid, email, is_active: active, is_verified: verified };
    const digitsOf = (s: string) => (s || "").replace(/\D/g, "");
    // The row can DISPLAY the book number while the account itself still holds
    // a migration placeholder (book:U…) with no login — treat that as a change
    // so the number is actually claimed and the login gets created.
    const accountPhonePlaceholder = /^(book|del):/i.test(person.app?.phone_number ?? "");
    const mobileChanged = mobileVal.trim() !== "" && (accountPhonePlaceholder || digitsOf(mobileVal) !== digitsOf(localPhone(person.mobile) || ""));
    start(async () => {
      // number first — it's the login key, and everything (auth, profile,
      // account, linked book rows → SMS) moves with it
      if (mobileChanged) {
        const mv = await changeMemberMobile(person.uid!, mobileVal.trim());
        if (!mv.ok) return setErr(mv.error);
      }
      const r = await updateInvestor(person.uid!, input);
      if (!r.ok) return setErr(r.error);
      if (newPass.trim()) {
        const pw = await resetMemberPassword(person.uid!, newPass);
        if (!pw.ok) return setErr(`Saved, but the password wasn’t changed: ${pw.error}`);
      }
      setMsg([mobileChanged ? "Number changed — they log in with the new number now." : null, newPass.trim() ? "New password is live." : null].filter(Boolean).join(" ") || "Saved.");
      setNewPass("");
      router.refresh();
    });
  }

  function assign() {
    setErr(null); setMsg(null);
    if (!projKey) { setErr("Pick a project."); return; }
    const input: Omit<CustomerInput, "name" | "email" | "password"> = {
      file_no: file, district, joining_date: joining, expiry_date: expiry, monthly_installment: monthly, booking_money: booking, yearly_installment: yearly, total_price: parseFloat(price) || 0,
      reference: refName, reference_officer_id: refId,
      // land: decimals drive the commission quantity (জমি — প্রতি শতাংশ) the way shares do elsewhere
      ...(isLand ? { shares: decimal, decimal, road, plot, block } : isEstate ? { shares, road, plot, block } : { shares }),
    };
    start(async () => {
      const r = await assignCustomerToProject(person.uid!, projKey, input);
      if (!r.ok) return setErr(r.error);
      setMsg(r.message ?? "Added to the project.");
      router.refresh();
    });
  }

  return (
    <>
      {!hideTrigger && (
        <button type="button" onClick={() => setOpen(true)} title="Edit user" className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-bg text-fg-muted transition-all hover:-translate-y-0.5 hover:border-brand-blue/40 hover:text-brand-blue hover:shadow-sm">
          <Pencil className="h-4 w-4" />
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => !pending && setOpen(false)}>
          <div className="max-h-[92vh] w-full max-w-md animate-[pop_.18s_ease-out] overflow-y-auto rounded-2xl border border-border bg-bg p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-fg">Edit customer</h2>
              <button type="button" onClick={() => !pending && setOpen(false)} className="rounded-lg p-1 text-fg-muted transition-colors hover:bg-bg-soft hover:text-fg" aria-label="Close"><X className="h-5 w-5" /></button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-bg-soft p-1">
              {([["profile", "Profile & login"], ["assign", "Add to project"]] as const).map(([k, label]) => (
                <button key={k} type="button" onClick={() => { setTab(k); setErr(null); setMsg(null); }} className={`rounded-lg py-2 text-xs font-bold transition-colors ${tab === k ? "bg-fg text-bg shadow" : "text-fg-muted hover:text-fg"}`}>{label}</button>
              ))}
            </div>

            {err && <div className="mb-3 rounded-xl border border-brand-red/30 bg-brand-red-tint px-3 py-2 text-sm text-brand-red-dark">{err}</div>}
            {msg && <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{msg}</div>}

            {tab === "profile" ? (
              <div className="space-y-3">
                <div><label className={labelCls}>Full name</label><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className={labelCls}>File ID</label><input className={inputCls} value={fid} onChange={(e) => setFid(e.target.value)} placeholder="—" /></div>
                  <div>
                    <label className={labelCls}>Mobile <span className="font-normal normal-case text-fg-faint">(login key — changing it moves their login too)</span></label>
                    <input className={inputCls} value={mobileVal} onChange={(e) => setMobileVal(e.target.value)} placeholder="01XXXXXXXXX" />
                  </div>
                </div>
                <div><label className={labelCls}>Email <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                <div><label className={labelCls}><KeyRound className="mr-1 inline h-3.5 w-3.5" /> New app password <span className="font-normal normal-case text-fg-faint">(leave blank to keep)</span></label><input className={inputCls} value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="min 6 characters" /></div>
                <div className="flex items-center gap-5 pt-1">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-fg"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="h-4 w-4 accent-brand-blue" /> Verified</label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-fg"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-brand-blue" /> Active</label>
                </div>
                <button onClick={saveProfile} disabled={pending} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark disabled:opacity-60">
                  {pending && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-fg-muted">Already in: <span className="font-semibold text-fg">{person.projectNames.join(", ") || "no project yet"}</span></p>
                <div><label className={labelCls}>Project *</label>
                  <select className={inputCls} value={projKey} onChange={(e) => setProjKey(e.target.value)}>
                    {openProjects.length === 0 && <option value="">— already in every project —</option>}
                    {openProjects.map((pr) => <option key={pr.key} value={pr.key}>{pr.name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className={labelCls}>File no.</label><input className={inputCls} value={file} onChange={(e) => setFile(e.target.value)} placeholder={person.fid ?? ""} /></div>
                  <div><label className={labelCls}>Joining date</label><input type="date" className={inputCls} value={joining} onChange={(e) => setJoining(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className={labelCls}>District</label><input className={inputCls} value={district} onChange={(e) => setDistrict(e.target.value)} /></div>
                  <div><label className={labelCls}>Total price ৳</label><input type="number" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
                </div>
                <div className="grid grid-cols-2 items-end gap-3">
                  <div><label className={labelCls}>Last date to pay <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="date" className={inputCls} value={expiry} onChange={(e) => setExpiry(e.target.value)} /></div>
                  <div><label className={labelCls}>Monthly installment ৳ <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="e.g. 10000" /></div>
                </div>
                <div className="grid grid-cols-2 items-end gap-3">
                  <div><label className={labelCls}>Booking money ৳ <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={booking} onChange={(e) => setBooking(e.target.value)} placeholder="e.g. 100000" /></div>
                  <div><label className={labelCls}>Yearly installment ৳ <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={yearly} onChange={(e) => setYearly(e.target.value)} placeholder="e.g. 120000" /></div>
                </div>
                {isLand ? (
                  <div><label className={labelCls}>Decimal <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} step="any" className={inputCls} value={decimal} onChange={(e) => setDecimal(e.target.value)} placeholder="e.g. 2.5" /></div>
                ) : (
                  <div><label className={labelCls}>Shares / units <span className="font-normal normal-case text-fg-faint">(optional)</span></label><input type="number" min={0} className={inputCls} value={shares} onChange={(e) => setShares(e.target.value)} placeholder="Real estate only" /></div>
                )}
                {/* Road / Plot / Block for every real-estate project (v2.7.7) */}
                {isEstate && (
                  <div className="grid grid-cols-3 gap-3">
                    <div><label className={labelCls}>Road no.</label><input className={inputCls} value={road} onChange={(e) => setRoad(e.target.value)} /></div>
                    <div><label className={labelCls}>Plot no.</label><input className={inputCls} value={plot} onChange={(e) => setPlot(e.target.value)} /></div>
                    <div><label className={labelCls}>Block no.</label><input className={inputCls} value={block} onChange={(e) => setBlock(e.target.value)} /></div>
                  </div>
                )}
                <div><label className={labelCls}>Reference (marketing officer)</label><ReferencePicker value={refId} valueName={refName} onPick={(id, n) => { setRefId(id); setRefName(n); }} /></div>
                <button onClick={assign} disabled={pending || !projKey} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark disabled:opacity-60">
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />} Add to project
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function PersonModal({ person, onClose, investorTypes, investorProjects }: { person: PersonRow; onClose: () => void; investorTypes: TypeOpt[]; investorProjects: ProjectOpt[] }) {
  const router = useRouter();
  const [txnH, setTxnH] = useState<PersonHolding | null>(null);
  const [linkH, setLinkH] = useState<PersonHolding | null>(null);
  // app-only holdings (app money, no book file) get the same four controls,
  // app-side: transactions editor, edit (via its new book file), move, delete
  const [appTxnH, setAppTxnH] = useState<PersonHolding | null>(null);
  const appTxnChanged = useRef(false);
  const [moveH, setMoveH] = useState<PersonHolding | null>(null);
  const [delAppTarget, setDelAppTarget] = useState<PersonHolding | null>(null);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [editFromApp, setEditFromApp] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [delTarget, setDelTarget] = useState<PersonHolding | null>(null);
  const [delErr, setDelErr] = useState<string | null>(null);
  // full per-holding edit (fetches the REAL book row first — the popup's own
  // stub lacks price/file/bio, saving it blind would wipe those fields)
  const [editH, setEditH] = useState<HubCustomer | null>(null);
  const [editLoading, setEditLoading] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [splittingId, setSplittingId] = useState<string | null>(null);

  // A folded relative (own number, no account yet) → their own app account
  async function splitOut(h: PersonHolding) {
    const ok = await confirmDialog({
      title: "Give this file its own account",
      message: `“${h.holder_name || person.name}” (${h.project_name}, file ${h.file_no ?? "—"}) sits under ${person.name}'s account but has its own number ${h.own_number}. Create a separate app account for that number (login = mobile + default password) and move this file's transactions there? ${person.name}'s account keeps everything else.`,
      confirmText: "Create own account",
    });
    if (!ok) return;
    setSplittingId(h.id);
    const r = await giveOwnAccount(h.id);
    setSplittingId(null);
    if (r.ok) { toast(r.message || "Split done.", "success"); onClose(); router.refresh(); }
    else toast(r.error, "error");
  }

  // App-only money → a real book file (then edit / transactions / delete work)
  async function bookApp(h: PersonHolding) {
    if (!person.uid || !h.app_project_id) return;
    const ok = await confirmDialog({
      title: "Create book file",
      message: `${person.name}'s ${h.project_name} money (paid ${fmt(h.paid)}) was entered in the app only, so it has no book file. Create one now? Every app transaction of this project becomes a book payment (paired 1:1, nothing double-counted), and the holding gets edit / transactions / delete like the others.`,
      confirmText: "Create file",
    });
    if (!ok) return;
    setBookingId(h.id);
    const r = await bookAppHolding(person.uid, h.app_project_id);
    setBookingId(null);
    if (r.ok) { toast(r.message || "Book file created.", "success"); onClose(); router.refresh(); }
    else toast(r.error, "error");
  }

  // Edit an app-only holding: price / file number / dates live on the book
  // file, so create it first (paired 1:1 with the app entries), then open it
  async function editApp(h: PersonHolding) {
    if (!person.uid || !h.app_project_id) return;
    const ok = await confirmDialog({
      title: "Edit this holding",
      message: `${h.project_name} has no book file yet — price, file number and dates live on the book file. Create it now from the ${fmt(h.paid)} already in the app (every entry paired 1:1, nothing double-counted) and open it for editing?`,
      confirmText: "Create file & edit",
    });
    if (!ok) return;
    setEditLoading(h.id);
    const r = await bookAppHolding(person.uid, h.app_project_id);
    if (!r.ok) { setEditLoading(null); toast(r.error, "error"); return; }
    const d = r.id ? await getHubCustomerDetail(r.id) : null;
    setEditLoading(null);
    router.refresh();
    if (d?.customer) { setEditFromApp(true); setEditH(d.customer); }
    else { toast(r.message || "Book file created.", "success"); onClose(); }
  }

  // Delete an app-only holding: every app entry of that project goes to
  // Archive → Transactions for 30 days (restorable one by one)
  async function delAppHolding(h: PersonHolding) {
    if (!person.uid || !h.app_project_id) return;
    setArchivingId(h.id);
    setDelErr(null);
    const r = await archiveAppHolding(person.uid, h.app_project_id);
    setArchivingId(null);
    if (r.ok) { toast(r.message || "Moved to the Archive.", "success"); setDelAppTarget(null); onClose(); router.refresh(); }
    else setDelErr(r.error);
  }

  async function openEdit(h: PersonHolding) {
    setEditLoading(h.id);
    const d = await getHubCustomerDetail(h.id);
    setEditLoading(null);
    if (d?.customer) setEditH(d.customer);
    else toast("Couldn't load this holding.", "error");
  }

  // Remove ONE holding (this person's book row in that project) — it moves to
  // Archive → Projects for 30 days, restorable in one click. The person's
  // account and their other holdings stay untouched.
  async function delHolding(h: PersonHolding) {
    setDeletingId(h.id);
    setDelErr(null);
    const r = await archiveHubHolding(h.id, h.project_key);
    setDeletingId(null);
    if (r.ok) { toast(r.message || "Moved to the Archive.", "success"); setDelTarget(null); onClose(); router.refresh(); }
    else setDelErr(r.error);
  }
  // Rebuild a minimal book customer so the shared Transaction / Link modals work
  // (they only need id + project + name; the id drives the payment ledger + link).
  const asHub = (h: PersonHolding): HubCustomer => ({
    id: h.id, project_key: h.project_key, project_name: h.project_name, project_type: h.project_type,
    // the BOOK name (a folded relative's row carries their own name, which is
    // what the Move picker should search for), else the account holder's
    file_no: h.file_no ?? null, name: h.holder_name || person.name, mobile: person.mobile, district: null, nid: null, reference: null,
    joining_date: person.joined, total_price: 0, total_paid: h.paid, total_remaining: 0, dividend: 0,
    withdrawn: 0, balance: h.balance, payments_count: 0, reference_officer_id: null, investor_uid: h.linked_uid ?? null, deleted_at: null, bio: {},
  });
  const sameName = (a: string | null | undefined, b: string | null | undefined) => (a || "").toLowerCase().replace(/\s+/g, " ").trim() === (b || "").toLowerCase().replace(/\s+/g, " ").trim();
  const hp = (h: PersonHolding): HubProject => ({ key: h.project_key, name: h.project_name, type: h.project_type, sort: 0 });

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-14" onClick={onClose}>
        <div className="w-full max-w-xl rounded-2xl bg-bg shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h3 className="flex items-center gap-1.5 text-lg font-bold text-fg">{person.name}{person.app && person.is_verified && <BadgeCheck className="h-4 w-4 text-brand-blue" />}</h3>
              <p className="text-xs text-fg-muted">{localPhone(person.mobile)}{person.uid ? ` · UID ${person.uid}` : ""}{person.fid ? ` · FID ${person.fid}` : ""}</p>
            </div>
            <button onClick={onClose} className="rounded-lg p-1.5 text-fg-muted hover:bg-bg-soft"><X className="h-5 w-5" /></button>
          </div>
          <div className="px-5 py-4">
            <div className="grid grid-cols-3 gap-2">
              {/* Balance leads — what the company actually holds is the point */}
              <Stat label="Balance" value={fmt(person.totalBalance)} tone="blue" />
              <Stat label="Profit" value={fmt(person.totalProfit)} tone="green" />
              {/* what is still to come in on the real-estate files — paid is already each row's figure */}
              <Stat label="Total remain" value={person.totalRemaining == null ? "—" : fmt(person.totalRemaining)} />
            </div>
            <div className="mt-4 mb-2 text-xs font-bold uppercase tracking-wide text-fg-muted">Holdings · {person.holdings.length} project{person.holdings.length > 1 ? "s" : ""}</div>
            <div className="space-y-1.5">
              {person.holdings.map((h, i) => (
                <div key={h.id + i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg-soft px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 font-medium text-fg">
                      {h.project_name}
                      {h.file_no && <span className="text-[11px] font-normal text-fg-faint">· File {h.file_no}</span>}
                      {h.source === "app" && <span className="inline-flex items-center gap-0.5 rounded-full bg-violet-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-violet-600"><Smartphone className="h-2.5 w-2.5" /> app</span>}
                    </div>
                    {h.source === "hub" && h.project_type !== "deposit" ? (
                      // real-estate file: selling price, units and monthly installment as the
                      // office filled them in — left blank after the "=" when not filled in yet.
                      // Nothing else on this line: the balance already stands on the right
                      // (the owner's ask, 2026-12-14 — no "Paid" beside the three).
                      <div className="flex flex-wrap gap-x-3 text-[11px] text-fg-faint">
                        <span title="Total selling price">T.S.P = <b className="font-semibold text-fg-muted">{h.total_price ? fmt(h.total_price) : ""}</b></span>
                        <span title={h.project_key === "promise-city" ? "Total decimal" : "Total share"}>{h.project_key === "promise-city" ? "T.Decimal" : "T.Share"} = <b className="font-semibold text-fg-muted">{h.units ?? ""}</b></span>
                        <span title="Monthly installment">M.I = <b className="font-semibold text-fg-muted">{h.monthly_installment ? fmt(h.monthly_installment) : ""}</b></span>
                      </div>
                    ) : (
                      // deposit scheme: the profit only — the balance already stands on the right
                      h.profit ? <div className="text-[11px] text-fg-faint">Profit = <b className="font-semibold text-emerald-600">{fmt(h.profit)}</b></div> : null
                    )}
                    {/* A book row written in ANOTHER name, or whose number belongs to
                        another account, was most likely folded under this person by
                        the migration's family-share rule — say so, and offer the fix */}
                    {h.source === "hub" && h.holder_name && !sameName(h.holder_name, person.name) && (
                      <div className="mt-0.5 text-[11px] font-semibold text-amber-700">Book name: {h.holder_name}</div>
                    )}
                    {h.source === "hub" && h.number_owner && (
                      <button onClick={() => setLinkH(h)} className="mt-0.5 flex items-center gap-1 text-left text-[11px] font-semibold text-amber-700 hover:underline">
                        <AlertTriangle className="h-3 w-3 shrink-0" /> This file&apos;s number belongs to {h.number_owner.name} ({h.number_owner.uid}) — move it there?
                      </button>
                    )}
                    {h.source === "hub" && h.own_number && (
                      <button onClick={() => splitOut(h)} disabled={splittingId === h.id} className="mt-0.5 flex items-center gap-1 text-left text-[11px] font-semibold text-amber-700 hover:underline disabled:opacity-50">
                        {splittingId === h.id ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : <AlertTriangle className="h-3 w-3 shrink-0" />} This file&apos;s number {h.own_number} has no app account — give it its own account?
                      </button>
                    )}
                    {/* WHY an app-only holding exists: usually the leftover mirror of
                        a book file that was archived (its migration-era link was
                        soft, so the app copy stayed); otherwise app-entered money */}
                    {h.source === "app" && (h.orphan_of ? (
                      <div className="mt-0.5 flex items-start gap-1 text-[11px] font-semibold text-amber-700">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>Leftover of archived file {h.orphan_of.file_no ?? "—"} ({h.orphan_of.name}) — the file went to the Archive, this app copy stayed. Restore the file there, or move / delete this.</span>
                      </div>
                    ) : (
                      <div className="mt-0.5 text-[11px] text-fg-faint">In the app only — no book file yet. Create book file pairs every entry 1:1.</div>
                    ))}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-bold tabular-nums text-fg">{fmt(h.balance)}</span>
                    {h.source === "app" && h.app_project_id && person.uid && person.app && (
                      <>
                        <button onClick={() => bookApp(h)} disabled={bookingId === h.id} title="Create the book file for this app-only money (pairs every app entry 1:1)" className="inline-flex h-7 items-center gap-1 rounded-lg border border-violet-300 px-2 text-[11px] font-semibold text-violet-700 hover:bg-violet-500/10 disabled:opacity-40">
                          {bookingId === h.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderPlus className="h-3.5 w-3.5" />} <span className="hidden sm:inline">Create book file</span>
                        </button>
                        <button onClick={() => { appTxnChanged.current = false; setAppTxnH(h); }} title="Transactions — add / edit / delete this project's app entries" className="grid h-7 w-7 place-items-center rounded-lg border border-border text-fg-faint hover:border-emerald-300 hover:text-emerald-600"><CreditCard className="h-3.5 w-3.5" /></button>
                        <button onClick={() => editApp(h)} disabled={editLoading === h.id} title="Edit this holding (creates its book file first, then opens it)" className="grid h-7 w-7 place-items-center rounded-lg border border-border text-fg-faint hover:border-brand-blue/40 hover:text-brand-blue disabled:opacity-40">
                          {editLoading === h.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pencil className="h-3.5 w-3.5" />}
                        </button>
                        <button onClick={() => setMoveH(h)} title="Move this app money to another app account" className="grid h-7 w-7 place-items-center rounded-lg border border-border text-fg-faint hover:border-violet-300 hover:text-violet-600"><Link2 className="h-3.5 w-3.5" /></button>
                        <button onClick={() => { setDelErr(null); setDelAppTarget(h); }} disabled={archivingId === h.id} title="Delete this app-only holding (to the 30-day Archive)" className="grid h-7 w-7 place-items-center rounded-lg border border-border text-fg-faint hover:border-brand-red/40 hover:text-brand-red disabled:opacity-40">
                          {archivingId === h.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        </button>
                      </>
                    )}
                    {h.source === "hub" && (
                      <>
                        <button onClick={() => setTxnH(h)} title="Transactions" className="grid h-7 w-7 place-items-center rounded-lg border border-border text-fg-faint hover:border-emerald-300 hover:text-emerald-600"><CreditCard className="h-3.5 w-3.5" /></button>
                        <button onClick={() => openEdit(h)} disabled={editLoading === h.id} title="Edit this holding (price, dates, last date to pay…)" className="grid h-7 w-7 place-items-center rounded-lg border border-border text-fg-faint hover:border-brand-blue/40 hover:text-brand-blue disabled:opacity-40">
                          {editLoading === h.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pencil className="h-3.5 w-3.5" />}
                        </button>
                        {/* Link an account-less row — or MOVE a linked one to the right
                            person (a relative's row folded under this account) */}
                        <button onClick={() => setLinkH(h)} title={person.app ? "Move this holding to another app account" : "Link to app account"} className="grid h-7 w-7 place-items-center rounded-lg border border-border text-fg-faint hover:border-violet-300 hover:text-violet-600"><Link2 className="h-3.5 w-3.5" /></button>
                        <button onClick={() => { setDelErr(null); setDelTarget(h); }} disabled={deletingId === h.id} title="Delete this holding" className="grid h-7 w-7 place-items-center rounded-lg border border-border text-fg-faint hover:border-brand-red/40 hover:text-brand-red disabled:opacity-40">
                          {deletingId === h.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {person.app && (
              <div className="mt-4 flex justify-end">
                <UserView user={person.app} />
              </div>
            )}
          </div>
        </div>
      </div>
      {txnH && <TransactionModal customer={asHub(txnH)} project={hp(txnH)} onClose={() => setTxnH(null)} />}
      {/* a move changes this person's holdings — close the (now stale) popup */}
      {linkH && <LinkModal customer={asHub(linkH)} onClose={() => setLinkH(null)} onLinked={onClose} />}
      {/* a file created from app money: this popup is stale once the form closes */}
      {editH && <CustomerFormModal project={{ key: editH.project_key, name: editH.project_name, type: editH.project_type, sort: 0 }} customer={editH} onClose={() => { setEditH(null); if (editFromApp) { setEditFromApp(false); onClose(); } }} />}
      {/* app-only holding → the App Users transactions editor, scoped to that
          project; any change makes this popup stale, so it closes with the editor */}
      {appTxnH && person.app && (
        <UserTxns
          user={person.app} types={investorTypes} projects={investorProjects} projectId={appTxnH.app_project_id} initialOpen hideTrigger
          onChanged={() => { appTxnChanged.current = true; }}
          onClose={() => { setAppTxnH(null); if (appTxnChanged.current) { onClose(); router.refresh(); } }}
        />
      )}
      {moveH && person.uid && moveH.app_project_id && (
        <LinkModal
          customer={asHub(moveH)} onClose={() => setMoveH(null)} onLinked={onClose}
          override={{
            title: "Move app money to another account",
            subtitle: `${person.name} · ${moveH.project_name} · ${fmt(moveH.paid)} in the app, no book file`,
            blurb: "Pick the account this money really belongs to. Every app entry of this project moves across — this account stops showing it, the other person's PWA starts showing it. Both balances are re-totalled.",
            confirm: (uid, name) => ({ title: "Move app money", message: `Move ${person.name}'s ${moveH.project_name} app entries (${fmt(moveH.paid)}) to ${name} (${uid})?`, confirmText: "Move" }),
            run: (uid) => moveAppHolding(person.uid!, moveH.app_project_id!, uid),
          }}
        />
      )}
      {delAppTarget && (
        <TypeConfirm
          kind="delete"
          name={person.name}
          title="Delete app-only holding"
          message={`${person.name}'s “${delAppTarget.project_name}” app money (${fmt(delAppTarget.paid)}) leaves their account, All Customers and their app. Every entry waits in Archive → Transactions for 30 days — restorable one by one, gone for good after that. Nothing else on the account changes.`}
          pending={archivingId === delAppTarget.id}
          err={delErr}
          onCancel={() => { if (archivingId !== delAppTarget.id) { setDelAppTarget(null); setDelErr(null); } }}
          onConfirm={() => delAppHolding(delAppTarget)}
        />
      )}
      {delTarget && (
        <TypeConfirm
          kind="delete"
          name={person.name}
          title="Delete holding"
          message={`${person.name}'s “${delTarget.project_name}” holding (paid ${fmt(delTarget.paid)}) leaves the project page, All Customers and their app. It waits in Archive → Projects for 30 days — restorable in one click, gone for good after that. Their account and other projects stay.`}
          pending={deletingId === delTarget.id}
          err={delErr}
          onCancel={() => { if (deletingId !== delTarget.id) { setDelTarget(null); setDelErr(null); } }}
          onConfirm={() => delHolding(delTarget)}
        />
      )}
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "blue" | "green" }) {
  const box = tone === "blue" ? "bg-brand-blue-tint" : tone === "green" ? "bg-emerald-50" : "bg-bg-soft";
  const txt = tone === "blue" ? "text-brand-blue-dark" : tone === "green" ? "text-emerald-700" : "text-fg";
  return <div className={`rounded-xl px-3 py-2 ${box}`}><div className="text-[10px] font-semibold uppercase tracking-wide text-fg-faint">{label}</div><div className={`text-sm font-extrabold tabular-nums ${txt}`}>{value}</div></div>;
}

function Donut({ mounted, pct, color, label, a, b }: { mounted: boolean; pct: number; color: string; label: string; a: string; b: string }) {
  const r = 30, c = 2 * Math.PI * r;
  const off = c * (1 - pct / 100);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: 88, height: 88 }}>
        <svg viewBox="0 0 80 80" width={88} height={88} className="-rotate-90">
          <circle cx="40" cy="40" r={r} fill="none" stroke="var(--color-border)" strokeWidth="9" />
          <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={mounted ? off : c} style={{ transition: "stroke-dashoffset 1.1s cubic-bezier(.22,1,.36,1)" }} />
        </svg>
        <div className="absolute inset-0 grid place-items-center"><span className="text-base font-extrabold tabular-nums text-fg">{pct}%</span></div>
      </div>
      <p className="text-xs font-semibold text-fg">{label}</p>
      <p className="text-[11px] text-fg-muted">{a} · {b}</p>
    </div>
  );
}
