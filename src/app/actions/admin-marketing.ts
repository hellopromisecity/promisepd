"use server";

/** Server Actions for the Marketing section (overview + client follow-up).
 *
 *  All mutations: assert role → validate → write via service-role client →
 *  audit → revalidate → return through runAction so client forms get a
 *  consistent ActionResult shape. */

import { revalidatePath } from "next/cache";
import { loadOfficerHistory, type OfficerHistoryEntry as HistoryEntry } from "@/lib/marketing-history";
import {
  requireStaff,
  requireManager,
  getAdmin,
  logAudit,
  runAction,
  AuthzError,
  type ActionResult,
} from "@/lib/admin-guard";
import { diffDetail, withChanges } from "@/lib/admin-guard";
import { isManager } from "@/lib/auth";
import { FOLLOWUP_STATUSES, type FollowupStatus } from "@/app/dashboard/marketing/status";
import { OFFICER_TYPES, type OfficerType } from "@/lib/marketing";
import { incomePerUnit, saleDay } from "@/lib/commission-rates";

function isStatus(v: unknown): v is FollowupStatus {
  return typeof v === "string" && (FOLLOWUP_STATUSES as readonly string[]).includes(v);
}

/** Empty string → null; trims everything else. */
function clean(v: string | null | undefined): string | null {
  if (v == null) return null;
  const t = v.trim();
  return t === "" ? null : t;
}

/** Validate a YYYY-MM-DD date string (from <input type="date">). */
function cleanDate(v: string | null | undefined): string | null {
  const t = clean(v);
  if (!t) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new AuthzError("Invalid date");
  return t;
}

function bothPaths() {
  revalidatePath("/dashboard/marketing");
  revalidatePath("/dashboard/marketing/followup");
}

type MktAdmin = NonNullable<ReturnType<typeof getAdmin>>;

export type OfficerHistoryEntry = HistoryEntry;

/** One officer's full referral / sale history (loadOfficerHistory, shared
 *  with the mobile app's endpoint).
 *  Read — [] if the caller isn't a manager or data is unavailable. */
export async function getOfficerHistory(officerId: string): Promise<OfficerHistoryEntry[]> {
  try {
    await requireManager();
    const admin = getAdmin();
    if (!admin || !officerId) return [];
    return await loadOfficerHistory(admin, officerId);
  } catch {
    return [];
  }
}

/** Recompute an officer's running totals from ALL their entries (paged past the
 *  1000-row cap) — called after editing/deleting an entry so totals never drift. */
async function recomputeOfficerTotals(admin: MktAdmin, officerId: string) {
  let points = 0, afr = 0, income = 0;
  for (let fromN = 0; ; fromN += 1000) {
    const { data } = await admin.from("marketing_point_entries").select("points, afr, income").eq("officer_id", officerId).range(fromN, fromN + 999);
    const rows = data ?? [];
    for (const r of rows) { points += Number(r.points) || 0; afr += Number(r.afr) || 0; income += Number(r.income) || 0; }
    if (rows.length < 1000) break;
  }
  await admin.from("marketing_officers").update({ points: round2(points), afr_total: round2(afr), income_total: round2(income) }).eq("id", officerId);
}

/** Delete one point entry, then recompute the officer's totals. */
export async function deletePointEntry(entryId: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireManager();
    const admin = getAdmin();
    if (!admin || !entryId) throw new Error("Database is not configured.");
    const { data: entry } = await admin.from("marketing_point_entries").select("officer_id, item_label").eq("id", entryId).maybeSingle();
    if (!entry) throw new AuthzError("Entry not found.");
    const { error } = await admin.from("marketing_point_entries").delete().eq("id", entryId);
    if (error) throw new Error(error.message);
    await recomputeOfficerTotals(admin, entry.officer_id as string);
    await logAudit({ action: "delete", entity: "marketing_points", entityId: entry.officer_id as string, detail: `Removed entry “${entry.item_label ?? ""}”` });
    revalidateLeaderboard();
    return { message: "Entry removed." };
  });
}

/** Edit one point entry (re-pick item × quantity + client + date), then
 *  recompute the officer's totals. */
export async function updatePointEntry(
  entryId: string,
  input: {
    itemId: string; quantity: number; clientName?: string; clientId?: string; saleDate?: string; note?: string;
    /** Manual points for THIS entry — overrides item × quantity. Zero or
     *  negative is allowed: when a referred customer later withdraws, the
     *  referral point is taken back (13 → 12) without deleting the record. */
    points?: number | null;
  },
): Promise<ActionResult> {
  return runAction(async () => {
    await requireManager();
    const admin = getAdmin();
    if (!admin || !entryId) throw new Error("Database is not configured.");
    const { data: entry } = await admin.from("marketing_point_entries").select("officer_id, created_at").eq("id", entryId).maybeSingle();
    if (!entry) throw new AuthzError("Entry not found.");
    const qty = round2(Number(input.quantity) || 0); // fractional allowed (e.g. 0.5 শতাংশ)
    if (qty <= 0) throw new Error("Quantity must be greater than 0.");
    const { data: item } = await admin.from("marketing_point_items").select("label, points, afr, income").eq("id", input.itemId).maybeSingle();
    if (!item) throw new AuthzError("Pick a point item.");
    const autoPts = round2(Number(item.points || 0) * qty);
    const manual = input.points != null && Number.isFinite(Number(input.points)) ? round2(Number(input.points)) : null;
    const pts = manual ?? autoPts;
    const { error } = await admin.from("marketing_point_entries").update({
      item_label: item.label,
      quantity: qty,
      points: pts,
      afr: round2(Number(item.afr || 0) * qty),
      income: round2(incomePerUnit(item, saleDay(cleanDate(input.saleDate), entry.created_at)) * qty),
      sale_date: cleanDate(input.saleDate),
      client_name: clean(input.clientName),
      client_id: clean(input.clientId),
      note: clean(input.note),
    }).eq("id", entryId);
    if (error) throw new Error(error.message);
    await recomputeOfficerTotals(admin, entry.officer_id as string);
    if (manual != null && manual !== autoPts) {
      await logAudit({ action: "update", entity: "marketing_points", entityId: entry.officer_id as string, detail: `Entry “${item.label}” points set manually to ${manual} (item value ${autoPts})${input.note ? ` — ${input.note}` : ""}` });
    }
    revalidateLeaderboard();
    return { message: manual != null && manual !== autoPts ? `Entry updated — points set to ${manual} (item value would be ${autoPts}); totals recomputed.` : "Entry updated." };
  });
}

/** Create a follow-up.  Any staff may add; created_by = caller. */
export async function addFollowup(input: {
  client_name: string;
  mobile?: string | null;
  email?: string | null;
  interest?: string | null;
  source?: string | null;
  status?: string | null;
  assigned_to?: string | null;
  next_followup?: string | null;
  note?: string | null;
}): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireStaff();
    const admin = getAdmin();
    if (!admin) throw new Error("no db");

    const client_name = clean(input.client_name);
    if (!client_name) throw new AuthzError("Client name is required");

    const status = isStatus(input.status) ? input.status : "new";

    const { data, error } = await admin
      .from("client_followups")
      .insert({
        client_name,
        mobile: clean(input.mobile),
        email: clean(input.email),
        interest: clean(input.interest),
        source: clean(input.source),
        status,
        assigned_to: clean(input.assigned_to),
        next_followup: cleanDate(input.next_followup),
        note: clean(input.note),
        created_by: me.id,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    await logAudit({
      action: "create",
      entity: "client_followup",
      entityId: data.id,
      detail: `Added follow-up for ${client_name}`,
    });
    bothPaths();
    return { message: "Follow-up added" };
  });
}

/** Update status / next_followup / assignment / note.
 *  Plain staff may edit only rows they created or are assigned to;
 *  managers and admins may edit any row. */
export async function updateFollowup(
  id: string,
  patch: {
    status?: string | null;
    next_followup?: string | null;
    assigned_to?: string | null;
    note?: string | null;
  },
): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireStaff();
    const admin = getAdmin();
    if (!admin) throw new Error("no db");

    const rowId = clean(id);
    if (!rowId) throw new AuthzError("Missing follow-up id");

    // Authorise against the existing row.
    const { data: existing, error: readErr } = await admin
      .from("client_followups")
      .select("id, client_name, created_by, assigned_to, status, next_followup, note")
      .eq("id", rowId)
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);
    if (!existing) throw new AuthzError("Follow-up not found");

    const owns =
      existing.created_by === me.id || existing.assigned_to === me.id;
    if (!isManager(me.role) && !owns) {
      throw new AuthzError("You can only edit your own follow-ups");
    }

    // Build the update from only the provided fields.
    const update: {
      status?: string;
      next_followup?: string | null;
      assigned_to?: string | null;
      note?: string | null;
    } = {};

    if (patch.status !== undefined) {
      if (!isStatus(patch.status)) throw new AuthzError("Invalid status");
      update.status = patch.status;
    }
    if (patch.next_followup !== undefined) {
      update.next_followup = cleanDate(patch.next_followup);
    }
    if (patch.assigned_to !== undefined) {
      update.assigned_to = clean(patch.assigned_to);
    }
    if (patch.note !== undefined) {
      update.note = clean(patch.note);
    }

    if (Object.keys(update).length === 0) {
      return { message: "Nothing to update" };
    }

    const { error } = await admin
      .from("client_followups")
      .update(update)
      .eq("id", rowId);
    if (error) throw new Error(error.message);

    // assigned_to is a profile id — show the person's name on both sides
    const who = [existing.assigned_to, update.assigned_to].filter((v): v is string => !!v);
    const { data: profs } = who.length ? await admin.from("profiles").select("id, name").in("id", who) : { data: [] as { id: string; name: string | null }[] };
    const nameOf = new Map((profs ?? []).map((p) => [p.id as string, (p.name as string) || p.id]));
    const withName = (r: Record<string, unknown>) => ("assigned_to" in r ? { ...r, assigned_to: r.assigned_to ? nameOf.get(String(r.assigned_to)) ?? r.assigned_to : null } : r);
    await logAudit({
      action: "update",
      entity: "client_followup",
      entityId: rowId,
      detail: withChanges(`Edited follow-up for ${existing.client_name}`, diffDetail(withName(existing as unknown as Record<string, unknown>), withName(update as Record<string, unknown>), { next_followup: "next follow-up", assigned_to: "assigned to" })),
    });
    bothPaths();
    return { message: "Follow-up updated" };
  });
}

/** Convert an inbound contact submission into a tracked follow-up. */
export async function convertLead(
  contactSubmissionId: string,
): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireStaff();
    const admin = getAdmin();
    if (!admin) throw new Error("no db");

    const subId = clean(contactSubmissionId);
    if (!subId) throw new AuthzError("Missing submission id");

    const { data: sub, error: readErr } = await admin
      .from("contact_submissions")
      .select("id, name, email, phone, interest, source")
      .eq("id", subId)
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);
    if (!sub) throw new AuthzError("Submission not found");

    const { data, error } = await admin
      .from("client_followups")
      .insert({
        client_name: clean(sub.name) ?? "Unknown",
        mobile: clean(sub.phone),
        email: clean(sub.email),
        interest: clean(sub.interest),
        source: clean(sub.source) ?? "contact form",
        status: "new",
        created_by: me.id,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    await logAudit({
      action: "convert",
      entity: "client_followup",
      entityId: data.id,
      detail: `Converted lead "${sub.name}" to a follow-up`,
    });
    bothPaths();
    return { message: "Lead converted to follow-up" };
  });
}

/** Delete a follow-up.  Managers/admins delete any; staff only their own. */
export async function deleteFollowup(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireStaff();
    if (!id) throw new Error("Missing follow-up id.");
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");

    if (!isManager(me.role)) {
      const { data: row } = await admin
        .from("client_followups")
        .select("created_by, assigned_to")
        .eq("id", id)
        .maybeSingle();
      if (!row || (row.created_by !== me.id && row.assigned_to !== me.id)) {
        throw new AuthzError("You can only delete your own follow-ups.");
      }
    }

    const { data: fu } = await admin.from("client_followups").select("client_name, status").eq("id", id).maybeSingle();
    const { error } = await admin.from("client_followups").delete().eq("id", id);
    if (error) throw new Error(error.message);
    await logAudit({ action: "delete", entity: "client_followup", entityId: id, detail: `Deleted follow-up for ${fu?.client_name ?? id}${fu?.status ? ` (status ${fu.status})` : ""}` });
    bothPaths();
    return { message: "Follow-up deleted." };
  });
}

// ── Marketing officers + points (leaderboard) ─────────────────────

const VALID_TYPES = new Set(OFFICER_TYPES.map((t) => t.code));

/** Round to 2 decimals (points can be fractional, e.g. 0.20). */
const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function revalidateLeaderboard() {
  revalidatePath("/dashboard/marketing");
  revalidatePath("/leaderboard");
  revalidatePath("/en/leaderboard");
}

export type OfficerInput = {
  name: string;
  officer_type: OfficerType;
  position?: string;
  officer_code?: string;
  district?: string;
  mobile?: string;
  reference?: string;
};

/** Add a marketing officer (MO / AMO / MD / HM). */
export async function addOfficer(input: OfficerInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    await requireManager();
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");

    const name = (input.name ?? "").trim();
    if (!name) throw new Error("Officer name is required.");
    const type = VALID_TYPES.has(input.officer_type) ? input.officer_type : "MO";

    const { data, error } = await admin
      .from("marketing_officers")
      .insert({
        name,
        officer_type: type,
        position: clean(input.position),
        officer_code: clean(input.officer_code),
        district: clean(input.district),
        mobile: clean(input.mobile),
        reference: clean(input.reference),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    await logAudit({ action: "create", entity: "marketing_officer", entityId: data.id, detail: `Added ${type} “${name}”` });
    revalidateLeaderboard();
    return { data: { id: data.id }, message: "Officer added." };
  });
}

export async function updateOfficer(id: string, input: OfficerInput): Promise<ActionResult> {
  return runAction(async () => {
    await requireManager();
    if (!id) throw new Error("Missing officer id.");
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");

    const name = (input.name ?? "").trim();
    if (!name) throw new Error("Officer name is required.");
    const type = VALID_TYPES.has(input.officer_type) ? input.officer_type : "MO";

    const { data: beforeO } = await admin.from("marketing_officers").select("*").eq("id", id).maybeSingle();
    const patch = {
      name,
      officer_type: type,
      position: clean(input.position),
      officer_code: clean(input.officer_code),
      district: clean(input.district),
      mobile: clean(input.mobile),
      reference: clean(input.reference),
    };
    const { error } = await admin.from("marketing_officers").update(patch).eq("id", id);
    if (error) throw new Error(error.message);

    const before = (beforeO ?? null) as Record<string, unknown> | null;
    await logAudit({ action: "update", entity: "marketing_officer", entityId: id, detail: withChanges(`Edited officer “${String(before?.name ?? name)}”`, diffDetail(before, patch, { officer_type: "type", officer_code: "code" })) });
    revalidateLeaderboard();
    return { message: "Officer updated." };
  });
}

export async function deleteOfficer(id: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireManager();
    if (!id) throw new Error("Missing officer id.");
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");

    const { data: o } = await admin.from("marketing_officers").select("name").eq("id", id).maybeSingle();
    const { error } = await admin.from("marketing_officers").delete().eq("id", id);
    if (error) throw new Error(error.message);

    await logAudit({ action: "delete", entity: "marketing_officer", entityId: id, detail: o ? `Deleted officer “${o.name}”` : `Deleted officer ${id}` });
    revalidateLeaderboard();
    return { message: "Officer deleted." };
  });
}

/** Award points: officer + point item (admin-set value) × quantity →
 *  added to the officer's running total and recorded as a point entry. */
export async function awardPoints(input: {
  officerId: string;
  itemId: string;
  quantity: number;
  saleDate?: string;
  clientName?: string;
  clientId?: string;
  note?: string;
}): Promise<ActionResult<{ points: number }>> {
  return runAction(async () => {
    const me = await requireManager();
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");

    if (!input.officerId) throw new Error("Pick an officer.");
    if (!input.itemId) throw new Error("Pick a point item.");
    const qty = round2(Number(input.quantity) || 0); // fractional allowed (e.g. 0.5 শতাংশ)
    if (qty <= 0) throw new Error("Quantity must be greater than 0.");

    const { data: item, error: itemErr } = await admin
      .from("marketing_point_items")
      .select("label, points, afr, income")
      .eq("id", input.itemId)
      .maybeSingle();
    if (itemErr) throw new Error(itemErr.message);
    if (!item) throw new AuthzError("Point item not found");
    const added = round2(Number(item.points || 0) * qty);
    const afrAdded = round2(Number(item.afr || 0) * qty);
    const incomeAdded = round2(incomePerUnit(item, saleDay(cleanDate(input.saleDate))) * qty);

    const { data: officer, error: readErr } = await admin
      .from("marketing_officers")
      .select("points, afr_total, income_total, name")
      .eq("id", input.officerId)
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);
    if (!officer) throw new AuthzError("Officer not found");

    const clientName = clean(input.clientName);
    const clientId = clean(input.clientId);
    const { error: entryErr } = await admin.from("marketing_point_entries").insert({
      officer_id: input.officerId,
      item_label: item.label,
      quantity: qty,
      points: added,
      afr: afrAdded,
      income: incomeAdded,
      sale_date: cleanDate(input.saleDate),
      client_name: clientName,
      client_id: clientId,
      note: clean(input.note),
      created_by: me.id,
    });
    if (entryErr) throw new Error(entryErr.message);

    const { error: updErr } = await admin
      .from("marketing_officers")
      .update({
        points: round2(Number(officer.points || 0) + added),
        afr_total: round2(Number(officer.afr_total || 0) + afrAdded),
        income_total: round2(Number(officer.income_total || 0) + incomeAdded),
      })
      .eq("id", input.officerId);
    if (updErr) throw new Error(updErr.message);

    await logAudit({
      action: "award",
      entity: "marketing_points",
      entityId: input.officerId,
      detail: `+${added} pts to “${officer.name}” (${item.label} ×${qty})${clientName ? ` · client ${clientName}${clientId ? ` #${clientId}` : ""}` : ""}`,
    });
    revalidateLeaderboard();
    return { data: { points: added }, message: `+${added} points added.` };
  });
}

// ── Point catalogue (admin-editable points per item / sale) ───────

export async function addPointItem(label: string, points: number, afr = 0, income = 0): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    await requireManager();
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");
    const l = (label ?? "").trim();
    if (!l) throw new Error("Item name is required.");
    const p = Math.max(0, round2(points));

    const { data, error } = await admin
      .from("marketing_point_items")
      .insert({ label: l, points: p, afr: Math.max(0, round2(afr)), income: Math.max(0, round2(income)), sort: 99 })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    await logAudit({ action: "create", entity: "point_item", entityId: data.id, detail: `Added point item “${l}” (${p} pts)` });
    revalidatePath("/dashboard/marketing");
    return { data: { id: data.id }, message: "Point item added." };
  });
}

export async function updatePointItem(
  id: string,
  input: { label?: string; points?: number; afr?: number; income?: number },
): Promise<ActionResult> {
  return runAction(async () => {
    await requireManager();
    if (!id) throw new Error("Missing item id.");
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");

    const patch: { label?: string; points?: number; afr?: number; income?: number } = {};
    if (typeof input.label === "string" && input.label.trim()) patch.label = input.label.trim();
    if (input.points != null) patch.points = Math.max(0, round2(input.points));
    if (input.afr != null) patch.afr = Math.max(0, round2(input.afr));
    if (input.income != null) patch.income = Math.max(0, round2(input.income));
    if (!Object.keys(patch).length) throw new Error("Nothing to update.");

    const { data: beforeI } = await admin.from("marketing_point_items").select("*").eq("id", id).maybeSingle();
    const { error } = await admin.from("marketing_point_items").update(patch).eq("id", id);
    if (error) throw new Error(error.message);

    const before = (beforeI ?? null) as Record<string, unknown> | null;
    await logAudit({ action: "update", entity: "point_item", entityId: id, detail: withChanges(`Edited point item “${String(before?.label ?? patch.label ?? id)}”`, diffDetail(before, patch as Record<string, unknown>, { afr: "AFR", income: "income ৳" })) });
    revalidatePath("/dashboard/marketing");
    return { message: "Point item updated." };
  });
}

/** Save every point item's values at once (one Save button for all). */
export async function savePointItems(
  items: { id: string; label?: string; points: number; afr: number; income: number }[],
): Promise<ActionResult> {
  return runAction(async () => {
    await requireManager();
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");

    for (const it of items) {
      if (!it.id) continue;
      const patch: { label?: string; points: number; afr: number; income: number } = {
        points: Math.max(0, round2(it.points)),
        afr: Math.max(0, round2(it.afr)),
        income: Math.max(0, round2(it.income)),
      };
      // Only overwrite the name when a non-empty one is sent (never blank it).
      if (typeof it.label === "string" && it.label.trim()) patch.label = it.label.trim();
      const { error } = await admin
        .from("marketing_point_items")
        .update(patch)
        .eq("id", it.id);
      if (error) throw new Error(error.message);
    }

    await logAudit({ action: "update", entity: "point_item", detail: `Saved ${items.length} point items` });
    revalidatePath("/dashboard/marketing");
    return { message: "All point values saved." };
  });
}

export async function deletePointItem(id: string): Promise<ActionResult> {
  return runAction(async () => {
    await requireManager();
    if (!id) throw new Error("Missing item id.");
    const admin = getAdmin();
    if (!admin) throw new Error("Database is not configured.");

    const { error } = await admin.from("marketing_point_items").delete().eq("id", id);
    if (error) throw new Error(error.message);

    await logAudit({ action: "delete", entity: "point_item", entityId: id, detail: `Deleted point item ${id}` });
    revalidatePath("/dashboard/marketing");
    return { message: "Point item deleted." };
  });
}
