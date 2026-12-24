import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser, isAdmin, isManager } from "@/lib/auth";
import { getAdmin } from "@/lib/admin-guard";
import { PageHeader, EmptyState } from "@/components/admin/ui";
import { buildStaffDirectory, type StaffAccount } from "@/lib/staff-directory";
import { readRemovedRoster, removedIdSet } from "@/lib/staff-roster-removed";
import { readMachineConfig, readMachineState, refOfPin } from "@/lib/attendance-machine";
import { getSiteUrl } from "@/lib/site-url";
import MachinePanel from "./MachinePanel";

export const metadata: Metadata = { title: "Attendance machine", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** "3 min ago" for a stored moment (worked out on the server, so the page
 *  and the browser can never disagree). */
function ago(iso: string | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "never";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 50) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
}

/** A machine timestamp ("2026-12-24 09:02:11", Bangladesh time) → "24 Dec · 9:02 AM". */
function punchWhen(at: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(at);
  if (!m) return at;
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] ?? m[2];
  const h = +m[4];
  return `${+m[3]} ${mon} · ${h % 12 || 12}:${m[5]} ${h < 12 ? "AM" : "PM"}`;
}

type Admin = NonNullable<ReturnType<typeof getAdmin>>;

/** Everything the panel shows, read in one go. A plain function, so "now"
 *  is taken once per request, outside any rendering. */
async function machineView(admin: Admin) {
  const selProfiles = (cols: string) => admin.from("profiles").select(cols).neq("role", "member").order("name", { ascending: true });
  const [first, cfg, state, removed] = await Promise.all([
    selProfiles("id, name, mobile, role, employee_code"),
    readMachineConfig(admin),
    readMachineState(admin),
    readRemovedRoster(admin),
  ]);
  // `employee_code` only exists after migration 0016 — fall back so this never errors out
  const pres = first.error?.code === "42703" ? await selProfiles("id, name, mobile, role") : first;
  const accounts = (pres.error ? [] : pres.data ?? []) as unknown as StaffAccount[];
  const directory = buildStaffDirectory(accounts, removedIdSet(removed));

  const now = Date.now();
  const pinOf = new Map(Object.entries(cfg.pins).map(([pin, ref]) => [ref, pin]));
  const nameOfRef = new Map(directory.map((d) => [d.ref, d.name]));
  return {
    host: getSiteUrl().replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
    machines: cfg.devices.map((d) => {
      const s = state.devices[d.sn];
      const seen = s?.last_seen ? Date.parse(s.last_seen) : NaN;
      return {
        sn: d.sn,
        addedBy: d.added_by,
        lastSeenText: ago(s?.last_seen, now),
        online: Number.isFinite(seen) && now - seen < 3 * 60_000,
        info: s?.info ?? null,
        punches: s?.punches ?? 0,
      };
    }),
    pending: state.pending.map((p) => ({ sn: p.sn, seenText: ago(p.last_seen, now) })),
    staff: directory.map((d) => ({
      ref: d.ref,
      name: d.name || "Unnamed",
      meta: [d.designation, d.code].filter(Boolean).join(" · "),
      pin: pinOf.get(d.ref) ?? "",
    })),
    unmatched: Object.entries(state.unmatched)
      .filter(([pin]) => !refOfPin(pin, cfg))
      .sort((a, b) => (a[1].last < b[1].last ? 1 : -1))
      .slice(0, 40)
      .map(([pin, u]) => ({ pin, name: state.names[pin] ?? null, count: u.count, lastText: punchWhen(u.last) })),
    heldCount: state.held.length,
    lateAfter: cfg.lateAfter ?? "",
    recent: state.recent.slice(0, 15).map((r) => ({ whenText: punchWhen(r.at), pin: r.pin, who: r.ref ? nameOfRef.get(r.ref) ?? r.ref : null })),
  };
}

export default async function AttendanceMachinePage() {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) redirect("/dashboard");
  const back = (
    <Link href="/dashboard/attendance" className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2 text-sm font-semibold text-fg hover:bg-bg-soft">
      <ArrowLeft className="h-4 w-4" /> Back
    </Link>
  );
  const admin = getAdmin();
  if (!admin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Attendance machine" subtitle="The office machine → daily hajira, by itself." action={back} />
        <EmptyState icon={ArrowLeft} title="Data unavailable" message="Supabase isn't configured." />
      </div>
    );
  }
  const view = await machineView(admin);
  return (
    <div className="space-y-6">
      <PageHeader title="Attendance machine" subtitle="The office machine → daily hajira, by itself. No file to import." action={back} />
      <MachinePanel canAdmin={isAdmin(me.role)} {...view} />
    </div>
  );
}
