"use server";

/** Server Actions of Attendance → Machine: accept / remove the office
 *  attendance machine, say which machine User ID is which employee, and set
 *  the late time. What the machine itself sends is handled in
 *  lib/attendance-machine.ts (the /iclock route). */

import { revalidatePath } from "next/cache";
import { requireAdmin, requireManager, getAdmin, logAudit, runAction, ValidationError, type ActionResult } from "@/lib/admin-guard";
import {
  readMachineConfig, writeMachineConfig, readMachineState, writeMachineState,
  supabaseStore, releaseHeld, normPin, sameSn,
} from "@/lib/attendance-machine";

const PAGE = "/dashboard/attendance/machine";

/** Start listening to a machine, by its serial number (typed in, or taken
 *  from the "wants to connect" list). Admin only. */
export async function acceptMachine(snRaw: string): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireAdmin();
    const admin = getAdmin();
    if (!admin) throw new Error("Data unavailable");
    const sn = String(snRaw ?? "").trim();
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(sn)) throw new ValidationError("Type the serial number exactly as the machine shows it (letters and digits only).");
    const cfg = await readMachineConfig(admin);
    if (cfg.devices.some((d) => sameSn(d.sn, sn))) return { message: "This machine is already accepted." };
    cfg.devices.push({ sn, added_by: me.name || "Admin", added_at: new Date().toISOString() });
    await writeMachineConfig(admin, cfg);
    const state = await readMachineState(admin);
    if (state.pending.some((p) => sameSn(p.sn, sn))) {
      state.pending = state.pending.filter((p) => !sameSn(p.sn, sn));
      await writeMachineState(admin, state);
    }
    await logAudit({ action: "create", entity: "attendance_machine", entityId: sn, detail: `Accepted attendance machine ${sn} — its punches are now written to Attendance` });
    revalidatePath(PAGE);
    return { message: "Machine accepted. It connects by itself within a minute." };
  });
}

/** Stop listening to a machine. Attendance already written stays. Admin only. */
export async function removeMachine(snRaw: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireAdmin();
    const admin = getAdmin();
    if (!admin) throw new Error("Data unavailable");
    const sn = String(snRaw ?? "").trim();
    const cfg = await readMachineConfig(admin);
    if (!cfg.devices.some((d) => sameSn(d.sn, sn))) throw new ValidationError("That machine is not on the list.");
    cfg.devices = cfg.devices.filter((d) => !sameSn(d.sn, sn));
    await writeMachineConfig(admin, cfg);
    await logAudit({ action: "delete", entity: "attendance_machine", entityId: sn, detail: `Removed attendance machine ${sn} — its punches are no longer accepted (attendance already written stays)` });
    revalidatePath(PAGE);
    return { message: "Machine removed." };
  });
}

/** Which machine User ID is which employee, and the late time. Punches that
 *  were waiting for a newly matched ID are written at once. Manager+. */
export async function saveMachineSetup(input: { ids: { ref: string; name: string; pin: string }[]; lateAfter: string }): Promise<ActionResult<{ released: number }>> {
  return runAction(async () => {
    await requireManager();
    const admin = getAdmin();
    if (!admin) throw new Error("Data unavailable");

    const lateRaw = String(input?.lateAfter ?? "").trim();
    if (lateRaw && !/^\d{2}:\d{2}$/.test(lateRaw)) throw new ValidationError("The late time must look like 09:15.");
    const lateAfter = lateRaw || null;

    const pins: Record<string, string> = {};
    const owner = new Map<string, string>();
    const nameOf = new Map<string, string>();
    for (const row of Array.isArray(input?.ids) ? input.ids : []) {
      const ref = String(row?.ref ?? "").trim();
      const name = String(row?.name ?? "").trim() || ref;
      const raw = String(row?.pin ?? "").trim();
      if (!ref || ref.length > 80) continue;
      nameOf.set(ref, name);
      if (!raw) continue;
      const pin = normPin(raw);
      if (!pin || pin.length > 20) throw new ValidationError(`“${raw}” is not a machine ID (${name}). Use the number typed as User ID on the machine.`);
      const taken = owner.get(pin);
      if (taken) throw new ValidationError(`Machine ID ${pin} is given to both ${taken} and ${name}. Each person needs their own.`);
      owner.set(pin, name);
      pins[pin] = ref;
    }

    const before = await readMachineConfig(admin);
    const wasPin = new Map(Object.entries(before.pins).map(([p, r]) => [r, p]));
    const nowPin = new Map(Object.entries(pins).map(([p, r]) => [r, p]));
    const changes: string[] = [];
    for (const ref of new Set([...wasPin.keys(), ...nowPin.keys()])) {
      const a = wasPin.get(ref) ?? "—", b = nowPin.get(ref) ?? "—";
      if (a !== b) changes.push(`${nameOf.get(ref) ?? ref}: machine ID ${a} → ${b}`);
    }
    if ((before.lateAfter ?? "") !== (lateAfter ?? "")) changes.push(`late after: ${before.lateAfter ?? "—"} → ${lateAfter ?? "—"}`);

    const cfg = { ...before, pins, lateAfter };
    await writeMachineConfig(admin, cfg);

    // punches that waited for an ID matched just now
    const state = await readMachineState(admin);
    const released = await releaseHeld(supabaseStore(admin), cfg, state, new Date());
    if (released) await writeMachineState(admin, state);

    if (changes.length) {
      await logAudit({ action: "update", entity: "attendance_machine", detail: `Attendance machine setup changed\n${changes.join("\n")}${released ? `\n${released} waiting punch(es) written to Attendance` : ""}` });
    }
    revalidatePath(PAGE);
    revalidatePath("/dashboard/attendance");
    return { data: { released }, message: released ? `Saved. ${released} waiting punch${released === 1 ? "" : "es"} written to Attendance.` : "Saved." };
  });
}
