import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser, isManager } from "@/lib/auth";
import { PageHeader } from "@/components/admin/ui";
import { loadAllCustomers } from "@/lib/all-customers";
import AllCustomersExplorer from "../AllCustomersExplorer";

export const metadata: Metadata = { title: "All Customers", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AllCustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) redirect("/account");
  // ?q=…&project=… → arrive pre-filtered (a marketing officer's referral list links here)
  // ?new=1&range=3m (or &from=…&to=…) → arrive on the New sales list of that range (the Dashboard's card);
  // ?new=re / ?new=dep → only the real-estate / only the deposit sales
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

  const nw = one(sp.new);

  const data = await loadAllCustomers();
  const projectCount = data.projects.filter((p) => p.type !== "investment").length;

  return (
    <div className="space-y-6">
      <Link href="/dashboard/projects" className="inline-flex items-center gap-1.5 text-sm font-semibold text-fg-muted transition-colors hover:text-brand-blue">
        <ArrowLeft className="h-4 w-4" /> All projects
      </Link>
      <PageHeader
        title="All Customers"
        subtitle={`${data.totals.uniqueCount.toLocaleString("en-IN")} unique people · ${data.totals.memberships.toLocaleString("en-IN")} customers across ${projectCount} projects (one person can be in several) — one row per app account; open anyone to see their breakdown.`}
      />
      <AllCustomersExplorer
        people={data.people}
        projects={data.projects}
        health={data.health}
        totals={data.totals}
        investorTypes={data.investorTypes}
        investorProjects={data.investorProjects}
        initialQ={one(sp.q)}
        initialProject={one(sp.project)}
        initialNew={nw === "1" ? "all" : nw === "re" || nw === "dep" ? nw : undefined}
        initialRange={{ range: one(sp.range), from: one(sp.from), to: one(sp.to) }}
      />
    </div>
  );
}
