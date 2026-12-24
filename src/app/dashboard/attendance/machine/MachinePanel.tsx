"use client";

/** Attendance → Machine: connect the office attendance machine, say which
 *  machine User ID is which employee, and watch the punches come in. The
 *  page refreshes itself every 15 seconds, so a test punch shows up here
 *  without touching anything. */

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleDashed, Fingerprint, Loader2, Plug, Save, Trash2, UserCheck } from "lucide-react";
import { Card } from "@/components/admin/ui";
import { acceptMachine, removeMachine, saveMachineSetup } from "@/app/actions/attendance-machine";
import { confirmDialog } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toast";

type Machine = { sn: string; addedBy: string; lastSeenText: string; online: boolean; info: string | null; punches: number };
type Pending = { sn: string; seenText: string };
type StaffRow = { ref: string; name: string; meta: string; pin: string };
type Unmatched = { pin: string; name: string | null; count: number; lastText: string };
type Recent = { whenText: string; pin: string; who: string | null };

const inputCls = "w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-brand-blue/50";
const btnCls = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-brand-blue-dark disabled:opacity-60";

export default function MachinePanel({
  host, canAdmin, machines, pending, staff, unmatched, heldCount, lateAfter, recent,
}: {
  host: string; canAdmin: boolean; machines: Machine[]; pending: Pending[]; staff: StaffRow[];
  unmatched: Unmatched[]; heldCount: number; lateAfter: string; recent: Recent[];
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [sn, setSn] = useState("");
  const [pins, setPins] = useState<Record<string, string>>(() => Object.fromEntries(staff.map((s) => [s.ref, s.pin])));
  const [late, setLate] = useState(lateAfter);

  // keep the status and the latest punches fresh while the page is open
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(t);
  }, [router]);

  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (r.ok) { toast(r.message || "Done.", "success"); after?.(); router.refresh(); }
      else toast(r.error || "That didn't work.", "error");
    });

  const accept = (serial: string) => run(() => acceptMachine(serial), () => setSn(""));
  const remove = async (serial: string) => {
    const ok = await confirmDialog({
      title: "Remove this machine?",
      message: `Punches from ${serial} will no longer be accepted. Attendance already written stays as it is.`,
      confirmText: "Remove",
      danger: true,
    });
    if (ok) run(() => removeMachine(serial));
  };
  const save = () => run(() => saveMachineSetup({ ids: staff.map((s) => ({ ref: s.ref, name: s.name, pin: pins[s.ref] ?? "" })), lateAfter: late }));

  const anyOnline = machines.some((m) => m.online);
  const dirty = late !== lateAfter || staff.some((s) => (pins[s.ref] ?? "") !== s.pin);

  return (
    <div className="space-y-5">
      {/* ── the machine(s) ── */}
      <Card>
        <p className="mb-3 flex items-center gap-2 text-sm font-bold text-fg"><Fingerprint className="h-4 w-4 text-brand-blue" /> Machine</p>
        {machines.length === 0 ? (
          <p className="text-sm text-fg-muted">No machine is connected yet. Follow the steps below.</p>
        ) : (
          <div className="space-y-2">
            {machines.map((m) => (
              <div key={m.sn} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg-soft px-4 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-fg">
                    <span className={`h-2.5 w-2.5 rounded-full ${m.online ? "bg-emerald-500" : "bg-fg-faint"}`} />
                    {m.online ? "Connected" : "Not heard from"} · serial {m.sn}
                  </p>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    Last heard {m.lastSeenText} · {m.punches.toLocaleString("en-IN")} punch{m.punches === 1 ? "" : "es"} received · accepted by {m.addedBy}
                  </p>
                  {m.info && <p className="mt-0.5 truncate text-[11px] text-fg-faint" title={m.info}>{m.info}</p>}
                </div>
                {canAdmin && (
                  <button type="button" onClick={() => remove(m.sn)} disabled={busy} title="Stop accepting this machine" className="grid h-8 w-8 place-items-center rounded-lg border border-border text-fg-faint hover:border-brand-red/40 hover:text-brand-red disabled:opacity-50">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ── how to connect ── */}
      <Card>
        <details open={!anyOnline}>
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-fg"><Plug className="h-4 w-4 text-brand-blue" /> Connect a machine</summary>
          <div className="mt-4 space-y-4 text-sm text-fg">
            <div>
              <p className="font-semibold">1. On the machine: Menu → COMM. → Cloud Server Setting</p>
              <div className="mt-2 grid max-w-md grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-bg-soft px-4 py-3 text-[13px]">
                <span className="text-fg-muted">Server mode</span><b>ADMS</b>
                <span className="text-fg-muted">Enable domain name</span><b>ON</b>
                <span className="text-fg-muted">Server address</span><b className="select-all">{host}</b>
                <span className="text-fg-muted">Server port</span><b>443</b>
                <span className="text-fg-muted">HTTPS</span><b>ON</b>
              </div>
              <p className="mt-2 text-xs text-fg-muted">The machine needs internet (LAN cable or Wi-Fi). Its serial number is under Menu → System Info → Device Info, and on the label at the back.</p>
            </div>
            <div>
              <p className="font-semibold">2. Accept the machine here</p>
              {pending.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {pending.map((p) => (
                    <div key={p.sn} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900">
                      <span>A machine with serial <b>{p.sn}</b> is trying to connect (last tried {p.seenText}). Is it yours?</span>
                      {canAdmin && (
                        <button type="button" onClick={() => accept(p.sn)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {canAdmin ? (
                <div className="mt-2 flex max-w-md gap-2">
                  <input value={sn} onChange={(e) => setSn(e.target.value)} placeholder="or type the serial number" className={inputCls} />
                  <button type="button" onClick={() => accept(sn)} disabled={busy || !sn.trim()} className={btnCls}>Accept</button>
                </div>
              ) : (
                <p className="mt-2 text-xs text-fg-muted">An admin accepts the machine.</p>
              )}
              <p className="mt-2 text-xs text-fg-muted">Only an accepted machine can write attendance. After you accept it, it connects by itself within a minute.</p>
            </div>
          </div>
        </details>
      </Card>

      {/* ── who is who ── */}
      <Card>
        <p className="mb-1 flex items-center gap-2 text-sm font-bold text-fg"><UserCheck className="h-4 w-4 text-brand-blue" /> Who is who on the machine</p>
        <p className="mb-3 text-xs text-fg-muted">
          On the machine every person has a <b>User ID</b> (a number: 1, 2, 3 …). Type that number beside the same person here. A punch is written to Attendance only for a matched ID; punches of other IDs wait and are written the moment you match them.
        </p>
        {unmatched.length > 0 && (
          <div className="mb-3 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
            <p className="font-semibold">{unmatched.length} machine ID{unmatched.length === 1 ? "" : "s"} punched but {unmatched.length === 1 ? "is" : "are"} matched to nobody yet ({heldCount.toLocaleString("en-IN")} punch{heldCount === 1 ? "" : "es"} waiting):</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {unmatched.map((u) => (
                <span key={u.pin} className="rounded-lg bg-white/70 px-2 py-1 text-xs">
                  ID <b>{u.pin}</b>{u.name ? <> · “{u.name}” on the machine</> : null} · {u.count} punch{u.count === 1 ? "" : "es"} · last {u.lastText}
                </span>
              ))}
            </div>
          </div>
        )}
        {staff.length === 0 ? (
          <p className="text-sm text-fg-muted">No staff yet — add people on the Staff page first.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-[11px] uppercase tracking-wide text-fg-faint">
                  <th className="py-2 pr-4 font-semibold">Employee</th>
                  <th className="w-40 py-2 font-semibold">User ID on the machine</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.ref} className="border-b border-border/60 last:border-0">
                    <td className="py-2 pr-4">
                      <p className="font-semibold text-fg">{s.name}</p>
                      {s.meta && <p className="text-xs text-fg-muted">{s.meta}</p>}
                    </td>
                    <td className="py-2">
                      <input value={pins[s.ref] ?? ""} onChange={(e) => setPins((p) => ({ ...p, [s.ref]: e.target.value }))} inputMode="numeric" placeholder="—" aria-label={`Machine User ID of ${s.name}`} className={inputCls} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-fg-muted">Late after <span className="font-normal text-fg-faint">(empty = never mark late)</span></span>
            <input type="time" value={late} onChange={(e) => setLate(e.target.value)} className={`${inputCls} w-36`} />
          </label>
          <button type="button" onClick={save} disabled={busy || !dirty} className={btnCls}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
          </button>
        </div>
        <p className="mt-2 text-xs text-fg-muted">A day&apos;s first punch is the check-in and its last one the check-out. Leave and holiday marks are never changed by the machine.</p>
      </Card>

      {/* ── did it arrive? ── */}
      <Card>
        <p className="mb-3 flex items-center gap-2 text-sm font-bold text-fg"><CircleDashed className="h-4 w-4 text-brand-blue" /> Latest punches <span className="text-[11px] font-normal text-fg-faint">(refreshes by itself every 15 seconds)</span></p>
        {recent.length === 0 ? (
          <p className="text-sm text-fg-muted">Nothing yet. Once the machine is connected, punch on it and the punch shows up here.</p>
        ) : (
          <div className="space-y-1">
            {recent.map((r, i) => (
              <div key={r.whenText + r.pin + i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg-soft px-3 py-1.5 text-[13px]">
                <span className="font-medium text-fg">{r.who ?? <span className="text-amber-700">ID {r.pin} — not matched yet</span>}</span>
                <span className="text-xs text-fg-muted">{r.who ? `ID ${r.pin} · ` : ""}{r.whenText}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
