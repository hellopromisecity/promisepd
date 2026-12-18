import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Megaphone, ListChecks } from "lucide-react";
import { getCurrentUser, isManager } from "@/lib/auth";
import { getAdmin } from "@/lib/admin-guard";
import { PageHeader, EmptyState } from "@/components/admin/ui";
import MarketingOfficers, { type Officer, type PointItem, type Entry } from "./MarketingOfficers";
import { auditEntries, adjustTotals, adjustEntry } from "@/lib/marketing-balance";
import { loadOfficerSales } from "@/lib/marketing-selling";

export const metadata: Metadata = {
  title: "Marketing",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function MarketingOverviewPage() {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) redirect("/account");

  const followupsLink = (
    <Link
      href="/dashboard/marketing/followup"
      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-4 py-2.5 text-sm font-semibold text-fg transition-colors hover:border-brand-blue/40"
    >
      <ListChecks className="h-4 w-4" /> Client follow-up
    </Link>
  );

  const admin = getAdmin();
  if (!admin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Marketing" subtitle="Officer leaderboard." action={followupsLink} />
        <EmptyState icon={Megaphone} title="Data unavailable" message="Supabase isn't configured." />
      </div>
    );
  }

  // Point entries from the last ~2 years feed the date-range filter
  // (last 30 days / this year / last year); lifetime uses officer totals.
  const since = new Date();
  since.setFullYear(since.getFullYear() - 2);

  // Company-wide investor figures: total paying users (TUPAC denominator) and
  // total fund raised (TFRAF denominator).  Paged — a plain select caps at 1000.
  const companyFigures = async () => {
    let payingUsers = 0;
    let companyFund = 0;
    for (let from = 0; ; from += 1000) {
      const { data } = await admin.from("investor_accounts").select("balance").range(from, from + 999);
      const rows = data ?? [];
      for (const r of rows) {
        const b = (r.balance ?? {}) as { total_investment?: number; total_balance?: number };
        const inv = Number(b.total_investment) || 0;
        const bal = Number(b.total_balance) || 0;
        if (inv > 0 || bal > 0) payingUsers++;
        companyFund += inv;
      }
      if (rows.length < 1000) break;
    }
    return { payingUsers, companyFund };
  };

  // Speed (v2.7.4): the ledger audit and the company figures used to wait for
  // the four queries below; none of them depends on another, so all run together.
  const [officersRes, itemsRes, entriesRes, clientsRes, audit, { payingUsers, companyFund }, sales] = await Promise.all([
    admin
      .from("marketing_officers")
      .select("id, name, officer_type, position, district, officer_code, mobile, points, afr_total, income_total")
      .order("points", { ascending: false }),
    admin
      .from("marketing_point_items")
      .select("id, label, points, afr, income")
      .eq("active", true)
      .order("sort", { ascending: true })
      .order("created_at", { ascending: true }),
    admin
      .from("marketing_point_entries")
      .select("id, officer_id, points, afr, income, sale_date, created_at")
      .gte("created_at", since.toISOString()),
    // Lifetime client list per officer (for TUPAC) — distinct buyers an
    // officer logged across all their point-award entries.
    admin.from("marketing_point_entries").select("id, officer_id, client_id, client_name"),
    // What each entry is really worth today (lib/marketing-balance.ts): a
    // referral whose customer has a zero balance earns no points, and an old
    // ledger entry that repeats a Projectify one (same officer, same file) — or
    // a Projectify entry whose book row is gone — counts for nothing at all.
    // Stored totals stay as awarded; the page takes those off.
    auditEntries(admin),
    companyFigures(),
    // Total selling per officer, from the book: the selling price of the
    // real-estate files they referred + what their deposit customers paid in
    loadOfficerSales(admin),
  ]);

  // TUPAC numerator: distinct clients per officer (key on client_id, else name).
  const clientsByOfficer: Record<string, number> = {};
  {
    const seen: Record<string, Set<string>> = {};
    for (const e of clientsRes.data ?? []) {
      if (audit.hiddenIds.has(e.id)) continue; // a duplicate / stale entry is not a client of its own
      const key = ((e.client_id ?? "").trim() || (e.client_name ?? "").trim()).toLowerCase();
      if (!key) continue;
      (seen[e.officer_id] ??= new Set<string>()).add(key);
    }
    for (const id in seen) clientsByOfficer[id] = seen[id].size;
  }


  // numeric columns arrive as strings from PostgREST — coerce to numbers.
  const officers: Officer[] = (officersRes.data ?? []).map((o) => ({
    id: o.id, name: o.name, officer_type: o.officer_type, position: o.position,
    district: o.district, officer_code: o.officer_code, mobile: o.mobile,
    ...adjustTotals(audit, o.id, { points: Number(o.points) || 0, afr: Number(o.afr_total) || 0, income: Number(o.income_total) || 0 }),
  }));
  const items: PointItem[] = (itemsRes.data ?? []).map((i) => ({
    id: i.id, label: i.label, points: Number(i.points) || 0, afr: Number(i.afr) || 0, income: Number(i.income) || 0,
  }));
  const entries: Entry[] = (entriesRes.data ?? []).map((e) => ({
    officer_id: e.officer_id,
    ...adjustEntry(audit, e.id, { points: Number(e.points) || 0, afr: Number(e.afr) || 0, income: Number(e.income) || 0 }),
    created_at: e.sale_date ? new Date(e.sale_date).toISOString() : e.created_at,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marketing"
        subtitle="Officer leaderboard — ranked by points. Add officers and award points per sale. A referral whose customer has withdrawn (zero balance in that project) earns no points until they pay in again."
        action={followupsLink}
      />
      <MarketingOfficers
        officers={officers}
        items={items}
        entries={entries}
        clientsByOfficer={clientsByOfficer}
        payingUsers={payingUsers}
        companyFund={companyFund}
        sales={sales}
      />
    </div>
  );
}
