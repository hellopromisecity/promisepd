import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Landmark, Users, Wallet, TrendingUp, Coins, ArrowRight, Sparkles } from "lucide-react";
import { getCurrentUser, isManager } from "@/lib/auth";
import { PageHeader, StatCard, EmptyState } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin-guard";
import { hubProjectSummaries, type HubProjectSummary } from "@/lib/hub";
import { listProjects, hubNameKey, appProjectHubKey, type InvestmentProject } from "@/lib/investments";
import { loadAllCustomers } from "@/lib/all-customers";
import { isPaying } from "@/lib/paying";
import ProjectForm from "../investments/projects/ProjectForm";

export const metadata: Metadata = { title: "Projectify", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** ৳ compact — Cr / L / grouped. */
const fmt = (n: number) => {
  n = Number(n) || 0;
  if (n >= 1e7) return "৳" + (n / 1e7).toFixed(2).replace(/\.?0+$/, "") + " Cr";
  if (n >= 1e5) return "৳" + (n / 1e5).toFixed(2).replace(/\.?0+$/, "") + " L";
  return "৳" + Math.round(n).toLocaleString("en-IN");
};

export default async function ProjectsHubPage() {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) redirect("/account");

  const projects = await hubProjectSummaries();
  const t = projects.reduce(
    (a, p) => ({ raised: a.raised + p.raised, customers: a.customers + p.customers, payers: a.payers + p.payers, payments: a.payments + p.payments }),
    { raised: 0, customers: 0, payers: 0, payments: 0 },
  );
  const realEstate = projects.filter((p) => p.type === "realestate");
  const deposits = projects.filter((p) => p.type === "deposit");

  // App (investment) projects that don't yet map to a book project — e.g. a
  // brand-new one added here, before it has any book customers. Surface them so
  // "Add Project" is immediately visible; they link to the app project page.
  // The unified directory totals keep the All-Customers card in lockstep with
  // the numbers inside (unique people / per-project customers / collected).
  const admin = getAdmin();
  const [appProjects, allCust] = await Promise.all([
    admin ? listProjects(admin) : Promise.resolve([]),
    loadAllCustomers(),
  ]);
  // What each project still holds: the same per-file balances that add up to
  // the company's Final balance (collected minus what was taken back out).
  const balanceByKey = new Map<string, number>();
  for (const person of allCust.people) for (const h of person.holdings) balanceByKey.set(h.project_key, (balanceByKey.get(h.project_key) ?? 0) + h.balance);
  const hubKeys = new Set(projects.map((p) => hubNameKey(p.name)));
  const appOnly = appProjects.filter((p) => !hubKeys.has(appProjectHubKey(p)));

  return (
    <div className="space-y-7">
      <PageHeader title="Projectify" subtitle="Every project's customers and collections — the whole company at a glance." action={<ProjectForm />} />

      {projects.length === 0 ? (
        <EmptyState icon={Building2} title="No project data yet" message="Import the customer books to populate the hub." />
      ) : (
        <>
          {/* Company-wide stats come from the unified directory (book + app),
              so they always match the All-Customers page inside. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Final balance" value={fmt(allCust.totals.finalBalance)} sub={`${fmt(allCust.totals.collected)} collected · ${projects.length} projects`} icon={Wallet} tone="success" />
            <StatCard label="Customers" value={allCust.totals.memberships.toLocaleString("en-IN")} sub={`${allCust.totals.uniqueCount.toLocaleString("en-IN")} unique people`} icon={Users} tone="info" />
            <StatCard label="Payments" value={t.payments.toLocaleString("en-IN")} sub="receipts logged" icon={TrendingUp} tone="warning" />
            <StatCard label="Avg / payer" value={fmt(allCust.totals.payers ? allCust.totals.collected / allCust.totals.payers : 0)} sub={`${allCust.totals.payers.toLocaleString("en-IN")} paying people`} icon={Coins} tone="neutral" />
          </div>

          <ProjectGroup title="Real Estate" icon={Building2} projects={realEstate} balances={balanceByKey} lead={<AllCustomersCard paying={allCust.totals.payers} payingFiles={allCust.people.filter(isPaying).reduce((s, p) => s + p.projectKeys.length, 0)} raised={allCust.totals.finalBalance} />} />
          <ProjectGroup title="Deposit Schemes" icon={Landmark} projects={deposits} balances={balanceByKey} />
          {appOnly.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-brand-blue" />
                <h2 className="text-sm font-bold uppercase tracking-wide text-fg-muted">App projects (no book customers yet)</h2>
                <span className="text-xs text-fg-faint">({appOnly.length})</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {appOnly.map((p) => <AppOnlyCard key={p.project_id} p={p} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ProjectGroup({ title, icon: Icon, projects, balances, lead }: { title: string; icon: typeof Building2; projects: HubProjectSummary[]; balances: Map<string, number>; lead?: React.ReactNode }) {
  if (!projects.length && !lead) return null;
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <Icon className="h-4 w-4 text-brand-blue" />
        <h2 className="text-sm font-bold uppercase tracking-wide text-fg-muted">{title}</h2>
        <span className="text-xs text-fg-faint">({projects.length})</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {lead}
        {projects.map((p) => <ProjectCard key={p.key} p={p} balance={balances.get(p.key) ?? 0} />)}
      </div>
    </section>
  );
}

/** Leads with the PAYING customers and how many project files those payers
 *  hold between them (the owner's ask, 2026-12-14) — the unique-people and
 *  per-project counts stay on the "Customers" tile above. */
function AllCustomersCard({ paying, payingFiles, raised }: { paying: number; payingFiles: number; raised: number }) {
  return (
    <Link href="/dashboard/projects/all" className="group relative overflow-hidden rounded-2xl border-2 border-brand-blue/40 bg-brand-blue-tint/40 p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold text-brand-blue-dark">All Customers</h3>
          <p className="mt-0.5 text-xs text-fg-muted">every project combined</p>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-blue text-white transition-transform duration-300 group-hover:scale-110"><Users className="h-5 w-5" /></span>
      </div>
      <p className="mt-4 text-2xl font-extrabold tabular-nums text-brand-blue">{paying.toLocaleString("en-IN")}</p>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-faint">paying customers · {payingFiles.toLocaleString("en-IN")} files across projects · {fmt(raised)} balance</p>
      <div className="mt-3 flex items-center justify-end text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-brand-blue">Open <ArrowRight className="h-3.5 w-3.5" /></span>
      </div>
    </Link>
  );
}

function AppOnlyCard({ p }: { p: InvestmentProject }) {
  const isDeposit = /deposit|monthly|মাসিক/i.test(p.project_name);
  const Icon = isDeposit ? Landmark : Building2;
  const progress = Math.min(100, Number(p.project_progress) || 0);
  return (
    <Link
      href={`/dashboard/investments/projects/${p.project_id}`}
      className="group relative overflow-hidden rounded-2xl border border-dashed border-brand-blue/40 bg-brand-blue-tint/20 p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-brand-blue/60 hover:shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold text-fg">{p.project_name}</h3>
          <p className="mt-0.5 text-xs text-fg-muted">{p.project_id} · {p.status}</p>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-blue-tint text-brand-blue transition-transform duration-300 group-hover:scale-110">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-4 text-2xl font-extrabold tabular-nums text-brand-blue">{fmt(Number(p.current_funded_amount) || 0)}</p>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-faint">funded</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg-soft">
        <div className="h-1.5 rounded-full bg-brand-blue" style={{ width: `${progress}%` }} />
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-fg-muted">
        <span>app project</span>
        <span className="inline-flex items-center gap-1 font-semibold text-brand-blue opacity-0 transition-opacity group-hover:opacity-100">
          Manage <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}

/** Leads with the project's FINAL BALANCE (the owner's ask, 2026-12-31): money
 *  paid in and later taken back out is not money the project holds, so the
 *  all-time "collected" figure sits small underneath, as on the dashboard. */
function ProjectCard({ p, balance }: { p: HubProjectSummary; balance: number }) {
  const pct = p.customers ? Math.round((p.payers / p.customers) * 100) : 0;
  const Icon = p.type === "deposit" ? Landmark : Building2;
  return (
    <Link
      href={`/dashboard/projects/${p.key}`}
      className="group relative overflow-hidden rounded-2xl border border-border bg-bg p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-brand-blue/40 hover:shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold text-fg">{p.name}</h3>
          <p className="mt-0.5 text-xs text-fg-muted">{p.customers} customers · {p.payers} paid</p>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-blue-tint text-brand-blue transition-transform duration-300 group-hover:scale-110">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-4 text-2xl font-extrabold tabular-nums text-brand-blue">{fmt(balance)}</p>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-faint">final balance</p>
      <p className="mt-0.5 text-xs text-fg-muted">{fmt(p.raised)} collected</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg-soft">
        <div className="h-1.5 rounded-full bg-brand-blue" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-fg-muted">
        <span>avg {fmt(p.avg)}</span>
        <span className="inline-flex items-center gap-1 font-semibold text-brand-blue opacity-0 transition-opacity group-hover:opacity-100">
          View all <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}
