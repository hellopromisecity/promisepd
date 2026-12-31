"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser, isManager } from "@/lib/auth";
import { getAdmin, logAudit, diffDetail, withChanges } from "@/lib/admin-guard";
import { sendTransactionSms, sendBulkSms, smsRecipientFor, smsNote, smsLocal } from "@/lib/sms";
import { fileDue, todayBD } from "@/lib/dues";
import { fillDueTemplate, dueKindAmount, DUE_KIND_LABEL, type DueKind } from "@/lib/due-message";
import { hubCustomer, hubProjectCustomers, hubProjectMeta, type HubCustomer, type HubPayment } from "@/lib/hub";
import { getProfitConfig, profitByCustomer } from "@/lib/deposit-profit";
import { mirrorBookPayment, backfillHubToInvestor, ensureInvestorForHub, ensureMembership, projectIdForName, syncMirrorOnPaymentChange, recomputeInvestorBalance, canonMobile, syncBookFromAppTxn, appProjectMatchesBook } from "@/lib/investor-write";
import { normalizePaymentMethod, isMissingColumn } from "@/lib/payment-methods";
import { FUZALA_COMPLEX_ITEM, incomePerUnit, saleDay } from "@/lib/commission-rates";

/** `id` — the row an action created or touched, when the caller chains on it
 *  (e.g. "Create book file" → open that file's edit form). */
type Result = { ok: true; message?: string; id?: string } | { ok: false; error: string };
type Admin = NonNullable<ReturnType<typeof getAdmin>>;
const r2 = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rec = (d: unknown) => (d ?? null) as any;
// hub_* tables aren't in the generated Supabase types → loosen the builder.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const HC = (a: Admin) => (a.from as any)("hub_customers");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const HP = (a: Admin) => (a.from as any)("hub_customer_payments");
// deleted_at (0030) isn't in the generated types yet → loosen this one too.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const IA = (a: Admin) => (a.from as any)("investor_accounts");
// archived_transactions (0031) — the transactions recycle bin.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const AT = (a: Admin) => (a.from as any)("archived_transactions");

/** Snapshot a payment + its mirrored app transaction into the transaction
 *  archive BEFORE the live rows are deleted. Best-effort: pre-0031 (table
 *  missing) the delete simply behaves as before — no archive copy. */
async function snapshotDeletedTxn(admin: Admin, snap: {
  customer_name: string | null; project_key: string | null; project_name: string | null;
  kind: string | null; amount: number; txn_date: string | null;
  customer_id: string | null; investor_uid: string | null;
  payment: Record<string, unknown> | null; mirror: Record<string, unknown> | null;
}): Promise<void> {
  try { await AT(admin).insert(snap); } catch { /* pre-0031 — no recycle bin yet */ }
}

async function guard(): Promise<Admin | null> {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) throw new Error("Not allowed.");
  return getAdmin();
}

/** hub_customer_payments.mirror_tx (migration 0029) — the hard link to the
 *  payment's mirrored app transaction, so edits/deletes hit exactly the right
 *  one. Both helpers are best-effort: payments keep working even before the
 *  column exists. */
async function readMirrorTx(admin: Admin, paymentId: string): Promise<string | null> {
  try {
    const { data, error } = await HP(admin).select("mirror_tx").eq("id", paymentId).maybeSingle();
    if (error) return null;
    return (rec(data)?.mirror_tx as string) ?? null;
  } catch { return null; }
}
async function writeMirrorTx(admin: Admin, paymentId: string, tx: string | null): Promise<void> {
  try { await HP(admin).update({ mirror_tx: tx }).eq("id", paymentId); } catch { /* pre-0029 */ }
}

/** EVERY app transaction that mirrors one book row: the mirror_tx-linked ones
 *  by id, PLUS older payments (migration-era, mirror_tx null — 1,788 of the
 *  2,881 live payments) paired to the account's not-yet-claimed transactions
 *  in that project by amount + BD day. Each pairing is written back as
 *  mirror_tx so it never has to be guessed again. Archiving, moving or
 *  splitting a row by mirror_tx alone left those mirrors behind on the old
 *  account, where All Customers then showed them as "app" money with no
 *  controls (Abu Yusuf / Sharmin Akhter, 27 Sep). Never steals a transaction
 *  another payment already claims. */
async function mirrorIdsForRow(admin: Admin, hubId: string, uid: string, projectName: string): Promise<string[]> {
  const { data: paysD } = await HP(admin).select("id, mirror_tx, amount, date").eq("customer_id", hubId);
  const pays = (paysD ?? []) as { id: string; mirror_tx: string | null; amount: number; date: string | null }[];
  const ids = new Set(pays.map((p) => p.mirror_tx).filter(Boolean) as string[]);
  const unlinked = pays.filter((p) => !p.mirror_tx);
  if (!unlinked.length) return [...ids];
  const pid = await projectIdForName(admin, projectName, uid);
  let q = admin.from("investor_transactions").select("transaction_id, amount, date").eq("uid", uid);
  q = pid ? q.eq("project_id", pid) : (q.is("project_id", null) as typeof q);
  const { data: txD } = await q;
  const pool = ((txD ?? []) as { transaction_id: string; amount: number; date: string }[]).filter((t) => !ids.has(t.transaction_id));
  if (!pool.length) return [...ids];
  const { data: claimedD } = await HP(admin).select("mirror_tx").in("mirror_tx", pool.map((t) => t.transaction_id));
  const claimed = new Set(((claimedD ?? []) as { mirror_tx: string }[]).map((c) => c.mirror_tx));
  const free = pool.filter((t) => !claimed.has(t.transaction_id));
  for (const p of unlinked) {
    const i = free.findIndex((t) => Math.round(Number(t.amount)) === Math.round(Number(p.amount)) && bdDayOf(t.date) === String(p.date ?? "").slice(0, 10));
    if (i < 0) continue;
    const [t] = free.splice(i, 1);
    ids.add(t.transaction_id);
    await writeMirrorTx(admin, p.id, t.transaction_id);
  }
  return [...ids];
}

/** Real-estate project → the marketing point-item that referral earns.
 *  Deposit schemes earn no commission (no entry). */
const PROJECT_ITEM: Record<string, string> = {
  "fuzala-tower": "ফুজালা টাওয়ার শেয়ার (প্রতি শেয়ার)",
  "fuzala-complex": FUZALA_COMPLEX_ITEM,
  "promise-city": "জমি (প্রতি শতাংশ)",
  "ahbab-palace-01": "আহবাব রিয়েল এস্টেট ফ্ল্যাট 1 (প্রতি ফ্ল্যাট)",
  "ahbab-palace-02": "আহবাব রিয়েল এস্টেট ফ্ল্যাট 2 (প্রতি ফ্ল্যাট)",
};

// ── reads ────────────────────────────────────────────────────────
export async function getHubCustomerDetail(id: string): Promise<{ customer: HubCustomer; payments: HubPayment[] } | null> {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) return null;
  return hubCustomer(id);
}

export type RefOfficer = { id: string; name: string; code: string | null; mobile: string | null; position: string | null; district: string | null };
/** Marketing officers, for the Reference autocomplete. */
export async function listReferenceOfficers(): Promise<RefOfficer[]> {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) return [];
  const admin = getAdmin();
  if (!admin) return [];
  const out: RefOfficer[] = [];
  for (let f = 0; ; f += 1000) {
    const { data } = await admin.from("marketing_officers").select("id, name, officer_code, mobile, position, district").order("name").range(f, f + 999);
    const r = (data ?? []) as Record<string, unknown>[];
    for (const o of r) out.push({ id: o.id as string, name: (o.name as string) ?? "", code: (o.officer_code as string) ?? null, mobile: (o.mobile as string) ?? null, position: (o.position as string) ?? null, district: (o.district as string) ?? null });
    if (r.length < 1000) break;
  }
  return out;
}

export type TxnType = { name: string; operator: string; classification: string };
/** Transaction types — the SAME list App Users uses, for a consistent dropdown. */
export async function listTxnTypes(): Promise<TxnType[]> {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) return [];
  const admin = getAdmin();
  if (!admin) return [];
  const { data } = await admin.from("investment_types").select("name, operator, classification").eq("is_active", true).order("sort_order");
  return ((data ?? []) as Record<string, unknown>[]).map((t) => ({ name: t.name as string, operator: t.operator as string, classification: (t.classification as string) ?? "" }));
}

// ── helpers ──────────────────────────────────────────────────────
async function recomputeOfficer(admin: Admin, officerId: string) {
  let points = 0, afr = 0, income = 0;
  for (let f = 0; ; f += 1000) {
    const { data } = await admin.from("marketing_point_entries").select("points, afr, income").eq("officer_id", officerId).range(f, f + 999);
    const r = (data ?? []) as Record<string, unknown>[];
    for (const x of r) { points += Number(x.points) || 0; afr += Number(x.afr) || 0; income += Number(x.income) || 0; }
    if (r.length < 1000) break;
  }
  await admin.from("marketing_officers").update({ points: r2(points), afr_total: r2(afr), income_total: r2(income) }).eq("id", officerId);
}

async function recomputeCustomer(admin: Admin, customerId: string) {
  const [{ data }, { data: rowD }] = await Promise.all([
    HP(admin).select("amount, kind").eq("customer_id", customerId),
    HC(admin).select("total_price").eq("id", customerId).maybeSingle(),
  ]);
  const rows = (data ?? []) as Record<string, unknown>[];
  let paid = 0, dividend = 0, withdrawn = 0;
  for (const p of rows) { const a = Number(p.amount) || 0; const k = p.kind as string; if (k === "dividend") dividend += a; else if (k === "withdrawal") withdrawn += a; else paid += a; }
  // Remaining is LIVE, never a stale import value: contract price − what the
  // customer has NET paid in (a ledger-backed withdrawal/refund re-opens dues,
  // e.g. an overpayment handed back for the deed). 0 when no price is set.
  const price = Number(rec(rowD)?.total_price) || 0;
  await HC(admin).update({
    total_paid: r2(paid), dividend: r2(dividend), withdrawn: r2(withdrawn), payments_count: rows.length,
    total_remaining: price > 0 ? r2(price - paid + withdrawn) : 0,
  }).eq("id", customerId);
}

/** The units a referral is paid on, read from the book's "shares" text —
 *  fractional for land, where the form sends the decimals ("2.5", "0.5").
 *  Bengali digits and thousands commas are understood; empty or unreadable
 *  means one unit.
 *
 *  Until v2.7.7 this was `parseInt(text.replace(/\D/g, ""))`: stripping every
 *  non-digit also stripped the DOT, so 2.5 decimals were credited as 25, 0.5
 *  as 5 and 7.2 as 72 — 26 Promise City referrals across 6 officers, with the
 *  points, fund and income all ten times too high. Those rows were corrected
 *  on 2026-12-04. */
const unitsQty = (v: unknown): number => {
  const s = String(v ?? "").replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/,/g, "");
  const m = s.match(/\d+(?:\.\d+)?|\.\d+/);
  const n = m ? parseFloat(m[0]) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10000) / 10000 : 1;
};

/** Create / update / remove the referral commission entry so the marketing
 *  officer's points stay in sync with this customer. Returns the entry id. */
async function syncCommission(
  admin: Admin,
  cust: { project_key: string; name: string | null; file_no: string | null; joining_date: string | null; reference_officer_id: string | null; commission_entry_id: string | null; shares: string | null;
    /** When the file was entered (absent = now) — dates the sale if it has no joining date. */
    created_at?: string | null },
): Promise<string | null> {
  const removeOld = async () => {
    if (!cust.commission_entry_id) return;
    const { data } = await admin.from("marketing_point_entries").select("officer_id").eq("id", cust.commission_entry_id).maybeSingle();
    const e = rec(data);
    await admin.from("marketing_point_entries").delete().eq("id", cust.commission_entry_id);
    if (e?.officer_id) await recomputeOfficer(admin, e.officer_id as string);
  };
  const officerId = cust.reference_officer_id;
  const label = PROJECT_ITEM[cust.project_key];
  if (!officerId || !label) { await removeOld(); return null; }

  const { data: itemD } = await admin.from("marketing_point_items").select("points, afr, income").eq("label", label).maybeSingle();
  const item = rec(itemD);
  if (!item) { await removeOld(); return null; }
  const qty = unitsQty(cust.shares);
  // the commission in force on the sale's own day, so editing an old file
  // never lifts it to a newer rate (lib/commission-rates.ts)
  const income = incomePerUnit({ label, income: Number(item.income) }, saleDay(cust.joining_date, cust.created_at));
  const payload = {
    officer_id: officerId, item_label: label, quantity: qty,
    points: r2(Number(item.points) * qty), afr: r2(Number(item.afr) * qty), income: r2(income * qty),
    sale_date: cust.joining_date || null, client_name: cust.name || null, client_id: cust.file_no || null, note: "projectify",
  };

  let entryId = cust.commission_entry_id;
  if (entryId) {
    const { data } = await admin.from("marketing_point_entries").select("officer_id").eq("id", entryId).maybeSingle();
    const e = rec(data);
    if (!e || e.officer_id !== officerId) { await removeOld(); entryId = null; } // moved to a different officer → recreate
  }
  // The old office ledger (hand-awarded / imported in June 2026) may already
  // hold this very sale for this officer — same file number. Adopt that entry
  // instead of adding a second one: until v2.7.3 a fresh one was always
  // inserted, which counted 109 referrals twice. Only an entry no other book
  // row points at can be adopted.
  if (!entryId && cust.file_no?.trim()) {
    const { data: cands } = await admin.from("marketing_point_entries").select("id").eq("officer_id", officerId).eq("client_id", cust.file_no.trim()).eq("item_label", label);
    for (const c of (cands ?? []) as { id: string }[]) {
      const { data: used } = await HC(admin).select("id").eq("commission_entry_id", c.id).limit(1);
      if (!((used ?? []) as unknown[]).length) { entryId = c.id; break; }
    }
  }
  if (entryId) {
    await admin.from("marketing_point_entries").update(payload).eq("id", entryId);
  } else {
    const { data } = await admin.from("marketing_point_entries").insert(payload).select("id").single();
    entryId = (rec(data)?.id as string) ?? null;
  }
  await recomputeOfficer(admin, officerId);
  return entryId;
}

export type CustomerInput = {
  name: string; file_no?: string; mobile?: string; district?: string;
  reference?: string; reference_officer_id?: string | null; shares?: string;
  joining_date?: string; total_price?: number;
  /** Last date to pay (installment deadline) — stored in bio.expiry_date;
   *  future features (per-day/week/month dues) compute from it. */
  expiry_date?: string;
  /** The monthly installment (৳) agreed with THIS customer — every customer's
   *  differs, so it is entered per file. Optional; stored in
   *  bio.monthly_installment. Empty / 0 = none. */
  monthly_installment?: string | number | null;
  /** The booking money (৳) and the yearly installment (৳) agreed for this
   *  file — the PLAN, not a payment: money received is still recorded as a
   *  transaction. Not every project uses them, so both are optional; stored in
   *  bio.booking_money and bio.yearly_installment. Empty / 0 = none. */
  booking_money?: string | number | null;
  yearly_installment?: string | number | null;
  /** App-login extras (create only): the account is made alongside the customer. */
  email?: string; password?: string;
  /** Promise City (land) only — stored in bio: decimal (শতাংশ) + road / plot /
   *  block. Sent only by the land form, so other projects never touch them. */
  decimal?: string; road?: string; plot?: string; block?: string;
};

/** A typed installment → a positive amount, or null when left empty. */
const installmentOf = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? r2(n) : null;
};

/** The land fields, only for the keys the form actually sent — an update from
 *  a non-land form leaves the row's existing plot / road / block untouched. */
function landBio(input: Pick<CustomerInput, "decimal" | "road" | "plot" | "block">): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  if (input.decimal !== undefined) out.decimal = input.decimal?.trim() || null;
  if (input.road !== undefined) out.road = input.road?.trim() || null;
  if (input.plot !== undefined) out.plot = input.plot?.trim() || null;
  if (input.block !== undefined) out.block = input.block?.trim() || null;
  return out;
}

// ── customer CRUD ────────────────────────────────────────────────
export async function createHubCustomer(project: { key: string; name: string; type: string; sort: number }, input: CustomerInput): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!input.name?.trim()) return { ok: false, error: "Name is required." };
    const { data, error } = await HC(admin).insert({
      project_key: project.key, project_name: project.name, project_type: project.type, sort_order: project.sort,
      source_tab: `manual-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      file_no: input.file_no || null, name: input.name.trim(), mobile: input.mobile || null, district: input.district || null,
      reference: input.reference || null, reference_officer_id: input.reference_officer_id || null,
      joining_date: input.joining_date || null, total_price: r2(input.total_price), total_paid: 0, payments_count: 0,
      bio: { shares: input.shares || null, expiry_date: input.expiry_date || null, monthly_installment: installmentOf(input.monthly_installment), booking_money: installmentOf(input.booking_money), yearly_installment: installmentOf(input.yearly_installment), ...landBio(input) },
    }).select("id").single();
    if (error) return { ok: false, error: error.message };
    const cid = rec(data)?.id as string;
    const entryId = await syncCommission(admin, { project_key: project.key, name: input.name, file_no: input.file_no || null, joining_date: input.joining_date || null, reference_officer_id: input.reference_officer_id || null, commission_entry_id: null, shares: input.shares || null });
    if (entryId) await HC(admin).update({ commission_entry_id: entryId }).eq("id", cid);
    // Every customer IS an app user: create (or link) their account right away —
    // login = mobile + the given password (default 258025) — plus the project
    // membership so their PWA shows the project card from day one.
    const uid = await ensureInvestorForHub(
      admin,
      { id: cid, name: input.name, mobile: input.mobile },
      { fid: input.file_no || null, email: input.email || null, password: input.password || null },
    );
    if (uid) {
      const pid = await projectIdForName(admin, project.name, uid);
      if (pid) await ensureMembership(admin, uid, pid, input.total_price);
    }
    await logAudit({ action: "create", entity: "hub_customer", entityId: cid, detail: `Added customer ${input.name.trim()} · ${project.name} · file ${input.file_no || "—"} · mobile ${input.mobile || "—"}${Number(input.total_price) > 0 ? ` · price ৳${Math.round(Number(input.total_price)).toLocaleString("en-IN")}` : ""}${input.joining_date ? ` · joined ${input.joining_date}` : ""}${input.reference ? ` · ref ${input.reference}` : ""}${uid ? ` · app account ${uid}` : " · no app login (no usable mobile)"}` });
    revalidatePath(`/dashboard/projects/${project.key}`);
    revalidatePath("/dashboard/projects/all");
    return { ok: true, message: uid ? "Customer added — app account ready (mobile + password)." : "Customer added (no usable mobile — app login can be added later)." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ── delete → 30-day archive → restore (soft delete, migration 0030) ──
/** "Delete" a customer: hide the account + every linked book row everywhere,
 *  but keep them restorable for 30 days (a financial ledger never hard-deletes
 *  by accident). Login is switched off while archived. */
export async function archivePerson(uid: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!uid) return { ok: false, error: "Missing user." };
    const { data: accD } = await IA(admin).select("full_name, phone_number").eq("uid", uid).maybeSingle();
    const { error } = await IA(admin).update({ deleted_at: new Date().toISOString(), is_active: false }).eq("uid", uid);
    if (error) {
      return { ok: false, error: /deleted_at|column/i.test(String(error.message)) ? "Archive needs migration 0030 — run the SQL first." : String(error.message) };
    }
    const { data: rowsD } = await HC(admin).select("project_name, file_no").eq("investor_uid", uid).is("deleted_at", null);
    const files = ((rowsD ?? []) as { project_name: string; file_no: string | null }[]).map((r) => `${r.project_name}${r.file_no ? ` ${r.file_no}` : ""}`);
    await HC(admin).update({ deleted_at: new Date().toISOString() }).eq("investor_uid", uid);
    await logAudit({ action: "delete", entity: "investor_account", entityId: uid, detail: `Archived customer ${rec(accD)?.full_name ?? uid} (${uid}) — login off, ${files.length} book file(s) hidden${files.length ? `: ${files.join(", ")}` : ""} · restorable 30 days` });
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    return { ok: true, message: "Moved to the archive — restorable for 30 days." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** Bulk delete from the All Customers selection (the owner's ask, 2026-12-05):
 *  the same 30-day archive as archivePerson, many accounts at once — but ONLY
 *  for accounts that have never been used: no transaction of any kind, no book
 *  file (live or archived) and nothing in the recycle bin. The check is made
 *  again here, on the server, whatever the browser sent; anything else in the
 *  selection is skipped and counted. An account with money or a file is only
 *  ever deleted one at a time, on purpose. */
export async function archivePeopleBulk(uids: string[]): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const ids = [...new Set((uids ?? []).filter((u) => typeof u === "string" && u.trim()).map((u) => u.trim()))];
    if (!ids.length) return { ok: false, error: "Nothing selected that can be deleted in bulk." };
    if (ids.length > 1000) return { ok: false, error: "Select at most 1,000 accounts at a time." };

    // Everything that gives an account a history — read in pages, because a
    // 200-uid chunk of busy accounts returns more than one page of rows.
    const used = new Set<string>();
    const scan = async (table: string, col: string, chunk: string[]) => {
      for (let f = 0; ; f += 1000) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await (admin.from as any)(table).select(col).in(col, chunk).range(f, f + 999);
        if (error) { if (table === "archived_transactions") return; throw new Error(String(error.message)); } // no recycle bin before 0031
        const rows = (data ?? []) as Record<string, string | null>[];
        for (const r of rows) if (r[col]) used.add(r[col] as string);
        if (rows.length < 1000) break;
      }
    };
    const live = new Map<string, string>(); // uid → name, accounts not already archived
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const { data: accs, error } = await IA(admin).select("uid, full_name, deleted_at").in("uid", chunk);
      if (error) return { ok: false, error: String(error.message) };
      for (const a of (accs ?? []) as { uid: string; full_name: string | null; deleted_at: string | null }[]) if (!a.deleted_at) live.set(a.uid, a.full_name || a.uid);
      await scan("investor_transactions", "uid", chunk);
      await scan("hub_customers", "investor_uid", chunk); // any file at all, live or archived
      await scan("archived_transactions", "investor_uid", chunk);
    }
    const eligible = [...live.keys()].filter((u) => !used.has(u));
    const skipped = ids.length - eligible.length;
    if (!eligible.length) return { ok: false, error: "None of the selected accounts can be deleted in bulk — each has transactions or a project file. Delete those one at a time." };

    const now = new Date().toISOString();
    for (let i = 0; i < eligible.length; i += 200) {
      const { error } = await IA(admin).update({ deleted_at: now, is_active: false }).in("uid", eligible.slice(i, i + 200)).is("deleted_at", null);
      if (error) return { ok: false, error: /deleted_at|column/i.test(String(error.message)) ? "Archive needs migration 0030 — run the SQL first." : String(error.message) };
    }
    await logAudit({
      action: "delete", entity: "investor_account", entityId: `bulk:${eligible.length}`,
      detail: `Archived ${eligible.length} unused account(s) in bulk — never transacted, no project file; login off, restorable for 30 days${skipped ? `; ${skipped} selected account(s) skipped (they have transactions or a file)` : ""}\n${eligible.map((u) => `${live.get(u)} (${u})`).join(", ")}`,
    });
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/archive");
    return { ok: true, message: `${eligible.length} unused account${eligible.length === 1 ? "" : "s"} moved to the archive — restorable for 30 days.${skipped ? ` ${skipped} skipped: they have transactions or a project file.` : ""}` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** PERMANENTLY erase an ARCHIVED customer — account, book rows, payments,
 *  transactions, memberships and (member-role) login. No restore after this;
 *  only rows already in the archive (deleted_at set) can be purged. */
export async function purgePerson(uid: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!uid) return { ok: false, error: "Missing user." };
    const r = await purgePersonCore(admin, uid);
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/archive");
    return r;
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** The purge itself, guard-free — shared by the action above and the Archive
 *  page's lazy 30-day auto-purge. Only ever runs on ARCHIVED accounts.
 *  NOT exported: "use server" would turn it into a client-callable action. */
async function purgePersonCore(admin: Admin, uid: string): Promise<Result> {
  const { data: accD } = await admin.from("investor_accounts").select("uid, full_name, profile_id, deleted_at").eq("uid", uid).maybeSingle();
  const acc = rec(accD);
  if (!acc) return { ok: false, error: "Account not found." };
  if (!acc.deleted_at) return { ok: false, error: "Only archived customers can be deleted permanently — archive them first." };

  // book side: payments, then the customer rows — but ONLY rows that are
  // archived themselves. A LIVE row still pointing at this account (a customer
  // re-added after the archive, or a holding restored on its own) is real
  // ledger: it is unlinked and kept, never erased alongside the login.
  const { data: hubRows } = await HC(admin).select("id, deleted_at").eq("investor_uid", uid);
  const all = (hubRows ?? []) as { id: string; deleted_at: string | null }[];
  const hubIds = all.filter((h) => h.deleted_at).map((h) => h.id);
  const liveIds = all.filter((h) => !h.deleted_at).map((h) => h.id);
  if (liveIds.length) await HC(admin).update({ investor_uid: null }).in("id", liveIds);
  if (hubIds.length) {
    await HP(admin).delete().in("customer_id", hubIds);
    await HC(admin).delete().in("id", hubIds);
  }

  // app side: transactions, memberships, then the account itself
  await admin.from("investor_transactions").delete().eq("uid", uid);
  await admin.from("investments").delete().eq("uid", uid);
  const { error } = await IA(admin).delete().eq("uid", uid);
  if (error) return { ok: false, error: String(error.message) };

  // their login — only ordinary member profiles, never a staff/admin login
  if (acc.profile_id) {
    try {
      const { data: prof } = await admin.from("profiles").select("id, role").eq("id", acc.profile_id).maybeSingle();
      if (rec(prof)?.role === "member") {
        await admin.from("profiles").delete().eq("id", acc.profile_id);
        await admin.auth.admin.deleteUser(acc.profile_id);
      }
    } catch { /* best effort — an orphaned login is harmless */ }
  }

  await logAudit({ action: "delete", entity: "investor_account", entityId: uid, detail: `PERMANENTLY deleted ${acc.full_name ?? uid} from the archive (${hubIds.length} book row(s)${liveIds.length ? `; ${liveIds.length} live row(s) kept, unlinked` : ""})` });
  return { ok: true, message: "Deleted permanently." };
}

/** Bring an archived customer back exactly as they were. */
export async function restorePerson(uid: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!uid) return { ok: false, error: "Missing user." };
    const { data: accR } = await IA(admin).select("full_name").eq("uid", uid).maybeSingle();
    const { error } = await IA(admin).update({ deleted_at: null, is_active: true }).eq("uid", uid);
    if (error) return { ok: false, error: String(error.message) };
    const { data: rowsR } = await HC(admin).select("id").eq("investor_uid", uid).not("deleted_at", "is", null);
    await HC(admin).update({ deleted_at: null }).eq("investor_uid", uid);
    await logAudit({ action: "restore", entity: "investor_account", entityId: uid, detail: `Restored customer ${rec(accR)?.full_name ?? uid} (${uid}) from the Archive — login back on, ${(rowsR ?? []).length} book file(s) back` });
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/archive");
    return { ok: true, message: "Restored — back in every list." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ── single-HOLDING archive: one book row waits 30 days, restorable ──

/** Fresh TX id, paged past the 1000-row cap (collision-safe). */
async function nextTxId(admin: Admin): Promise<string> {
  let max = 100000;
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("investor_transactions").select("transaction_id").range(from, from + 999);
    for (const r of (data ?? []) as { transaction_id: string }[]) { const m = /^TX(\d+)$/.exec(r.transaction_id); if (m) max = Math.max(max, Number(m[1])); }
    if (((data ?? []) as unknown[]).length < 1000) break;
  }
  return `TX${max + 1}`;
}

/** "Delete" ONE holding (this customer's book row in one project): soft-delete
 *  it into the Archive → Projects tab, restorable for 30 days. Its mirrored
 *  app transactions are parked inside the row (bio.archived_mirrors) and
 *  removed from the live ledger — otherwise they'd resurface as app-only
 *  money in All Customers and the member's PWA. */
export async function archiveHubHolding(id: string, projectKey: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data } = await HC(admin).select("id, name, project_name, investor_uid, bio, deleted_at").eq("id", id).maybeSingle();
    const row = rec(data);
    if (!row) return { ok: false, error: "Holding not found." };
    if (row.deleted_at) return { ok: true, message: "Already archived." };

    // mirror_tx-linked AND migration-era (paired by amount + day) — otherwise
    // the unlinked ones stay live and resurface as "app" money on the account
    let mirrorIds: string[];
    if (row.investor_uid) mirrorIds = await mirrorIdsForRow(admin, id, row.investor_uid as string, String(row.project_name ?? ""));
    else {
      const { data: pays } = await HP(admin).select("mirror_tx").eq("customer_id", id);
      mirrorIds = ((pays ?? []) as { mirror_tx: string | null }[]).map((p) => p.mirror_tx).filter(Boolean) as string[];
    }
    let mirrors: Record<string, unknown>[] = [];
    if (mirrorIds.length) {
      const { data: txs } = await admin.from("investor_transactions").select("*").in("transaction_id", mirrorIds);
      mirrors = (txs ?? []) as Record<string, unknown>[];
    }
    const bio = { ...(rec(row.bio) ?? {}), archived_mirrors: mirrors };
    const { error } = await HC(admin).update({ deleted_at: new Date().toISOString(), bio }).eq("id", id);
    if (error) return { ok: false, error: /deleted_at|column/i.test(String(error.message)) ? "Archive needs migration 0030 — run the SQL first." : String(error.message) };
    if (mirrorIds.length) await admin.from("investor_transactions").delete().in("transaction_id", mirrorIds);
    if (row.investor_uid) await recomputeInvestorBalance(admin, row.investor_uid as string);

    await logAudit({ action: "delete", entity: "hub_customer", entityId: id, detail: `Archived ${row.name}'s ${row.project_name} holding (restorable 30 days)` });
    revalidatePath(`/dashboard/projects/${projectKey}`);
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/archive");
    return { ok: true, message: "Holding moved to the Archive — restorable for 30 days." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** Bring an archived holding back: the row returns to its project page and the
 *  parked app transactions wake up (same TX ids; a meanwhile-taken id gets a
 *  fresh one and the payment link is repointed). */
export async function restoreHubHolding(id: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data } = await HC(admin).select("id, name, project_key, project_name, investor_uid, bio, deleted_at").eq("id", id).maybeSingle();
    const row = rec(data);
    if (!row) return { ok: false, error: "Holding not found." };
    if (!row.deleted_at) return { ok: true, message: "Already live." };

    const bio = { ...(rec(row.bio) ?? {}) };
    const mirrors = (bio.archived_mirrors ?? []) as Record<string, unknown>[];
    delete bio.archived_mirrors;
    const { error } = await HC(admin).update({ deleted_at: null, bio }).eq("id", id);
    if (error) return { ok: false, error: String(error.message) };

    for (const m of mirrors) {
      const { error: e1 } = await admin.from("investor_transactions").insert(m as never);
      if (e1 && /duplicate|unique/i.test(e1.message)) {
        const oldId = String(m.transaction_id);
        for (let attempt = 0; attempt < 5; attempt++) {
          const cand = await nextTxId(admin);
          const { error: e2 } = await admin.from("investor_transactions").insert({ ...m, transaction_id: cand } as never);
          if (!e2) { await HP(admin).update({ mirror_tx: cand }).eq("mirror_tx", oldId).eq("customer_id", id); break; }
          if (!/duplicate|unique/i.test(e2.message)) break;
        }
      }
    }
    if (row.investor_uid) await recomputeInvestorBalance(admin, row.investor_uid as string);
    await recomputeCustomer(admin, id);
    await logAudit({ action: "restore", entity: "hub_customer", entityId: id, detail: `Restored ${row.name}'s ${row.project_name} holding from the Archive (${mirrors.length} app transaction(s) back)` });

    revalidatePath(`/dashboard/projects/${row.project_key}`);
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/archive");
    return { ok: true, message: "Holding restored — back on its project page." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** PERMANENTLY erase an ARCHIVED holding (its payments cascade too). */
export async function purgeHubHolding(id: string, projectKey: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data } = await HC(admin).select("id, name, project_name, file_no, total_paid, deleted_at").eq("id", id).maybeSingle();
    const row = rec(data);
    if (!row) return { ok: false, error: "Holding not found." };
    if (!row.deleted_at) return { ok: false, error: "Only archived holdings can be deleted permanently." };
    await purgeHoldingCore(admin, id);
    await logAudit({ action: "delete", entity: "hub_customer", entityId: id, detail: `PERMANENTLY deleted ${row.name}'s ${row.project_name} holding (file ${row.file_no ?? "—"}, paid ৳${Math.round(Number(row.total_paid) || 0).toLocaleString("en-IN")}) from the Archive — no restore` });
    revalidatePath(`/dashboard/projects/${projectKey}`);
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/archive");
    return { ok: true, message: "Deleted permanently." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ── transaction archive (0031): deleted txns wait 30 days too ──

/** Put an archived transaction back — book payment + app mirror re-inserted,
 *  both sides recomputed, then the archive copy is dropped. */
export async function restoreArchivedTxn(archiveId: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data } = await AT(admin).select("*").eq("id", archiveId).maybeSingle();
    const row = rec(data);
    if (!row) return { ok: false, error: "Not in the archive." };
    const payment = rec(row.payment);
    const mirror = rec(row.mirror);

    if (payment) {
      const { data: hcD } = await HC(admin).select("id, deleted_at").eq("id", payment.customer_id).maybeSingle();
      const holder = rec(hcD);
      if (!holder) return { ok: false, error: "That customer's holding no longer exists — the transaction can't return." };
      if (holder.deleted_at) return { ok: false, error: "That holding is archived too — restore it from the Projects tab first." };
      const { error } = await HP(admin).insert(payment);
      if (error && !/duplicate|unique/i.test(error.message)) return { ok: false, error: error.message };
    }
    if (mirror) {
      const { error: e1 } = await admin.from("investor_transactions").insert(mirror as never);
      if (e1 && /duplicate|unique/i.test(e1.message)) {
        for (let attempt = 0; attempt < 5; attempt++) {
          const cand = await nextTxId(admin);
          const { error: e2 } = await admin.from("investor_transactions").insert({ ...mirror, transaction_id: cand } as never);
          if (!e2) { if (payment) await HP(admin).update({ mirror_tx: cand }).eq("id", payment.id); break; }
          if (!/duplicate|unique/i.test(e2.message)) break;
        }
      }
    }
    if (payment?.customer_id) await recomputeCustomer(admin, String(payment.customer_id));
    if (row.investor_uid) await recomputeInvestorBalance(admin, String(row.investor_uid));
    await AT(admin).delete().eq("id", archiveId);
    await logAudit({ action: "restore", entity: "transaction_archive", entityId: archiveId, detail: `Restored ${row.kind ?? "transaction"} ৳${Math.round(Number(row.amount) || 0).toLocaleString("en-IN")} of ${row.customer_name ?? "—"}${row.project_name ? ` · ${row.project_name}` : ""}${row.txn_date ? ` · dated ${String(row.txn_date).slice(0, 10)}` : ""} from the Archive` });

    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/archive");
    revalidatePath("/dashboard/transactionify");
    return { ok: true, message: "Transaction restored." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** Drop an archived transaction for good (the live rows are already gone). */
export async function purgeArchivedTxn(archiveId: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data: gone } = await AT(admin).select("kind, amount, customer_name, project_name, txn_date").eq("id", archiveId).maybeSingle();
    const g = rec(gone);
    const { error } = await AT(admin).delete().eq("id", archiveId);
    if (error) return { ok: false, error: String(error.message) };
    await logAudit({ action: "delete", entity: "transaction_archive", entityId: archiveId, detail: `PERMANENTLY deleted archived ${g?.kind ?? "transaction"} ৳${Math.round(Number(g?.amount) || 0).toLocaleString("en-IN")} of ${g?.customer_name ?? "—"}${g?.project_name ? ` · ${g.project_name}` : ""}${g?.txn_date ? ` · dated ${String(g.txn_date).slice(0, 10)}` : ""} — no restore` });
    revalidatePath("/dashboard/archive");
    return { ok: true, message: "Deleted permanently." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ── the Archive page's data (with lazy 30-day auto-purge) ──
export type ArchiveUserRow = { uid: string; name: string; mobile: string | null; fid: string | null; balance: number; deletedAt: string; daysLeft: number };
export type ArchivedHoldingRow = { id: string; name: string; mobile: string | null; file_no: string | null; project_key: string; project_name: string; project_type: string; paid: number; value: number; deletedAt: string; daysLeft: number };
export type ArchivedTxnRow = { id: string; customer_name: string; project_name: string | null; kind: string; amount: number; txnDate: string | null; deletedAt: string; daysLeft: number };
export type ArchiveData = { users: ArchiveUserRow[]; holdings: ArchivedHoldingRow[]; txns: ArchivedTxnRow[]; txnsReady: boolean };

/** Everything sitting in the archive. Items older than 30 days are purged
 *  right here (lazy auto-delete — runs every time the Archive page loads). */
export async function loadArchiveData(): Promise<ArchiveData> {
  const empty: ArchiveData = { users: [], holdings: [], txns: [], txnsReady: true };
  try {
    const admin = await guard();
    if (!admin) return empty;
    const DAY = 86400000;
    const now = Date.now();
    const cutoff = new Date(now - 30 * DAY).toISOString();
    const left = (deletedAt: string) => 30 - Math.floor((now - Date.parse(deletedAt)) / DAY);

    // users
    const { data: accs } = await IA(admin).select("uid, full_name, phone_number, fid, balance, deleted_at").not("deleted_at", "is", null);
    const users: ArchiveUserRow[] = [];
    for (const a of (accs ?? []) as Record<string, unknown>[]) {
      const deletedAt = String(a.deleted_at);
      if (deletedAt < cutoff) { await purgePersonCore(admin, String(a.uid)); continue; }
      users.push({ uid: String(a.uid), name: String(a.full_name || "Unnamed"), mobile: (a.phone_number as string) ?? null, fid: (a.fid as string) ?? null, balance: Number((a.balance as { total_balance?: number } | null)?.total_balance) || 0, deletedAt, daysLeft: left(deletedAt) });
    }
    const archivedUids = new Set(users.map((u) => u.uid));

    // holdings (individually archived rows; person-archived rows restore with the person)
    const { data: rows } = await HC(admin).select("id, name, mobile, file_no, project_key, project_name, project_type, total_paid, dividend, withdrawn, investor_uid, deleted_at").not("deleted_at", "is", null);
    const holdings: ArchivedHoldingRow[] = [];
    for (const h of (rows ?? []) as Record<string, unknown>[]) {
      if (h.investor_uid && archivedUids.has(String(h.investor_uid))) continue;
      const deletedAt = String(h.deleted_at);
      if (deletedAt < cutoff) { await purgeHoldingCore(admin, String(h.id)); continue; }
      const paid = Number(h.total_paid) || 0, div = Number(h.dividend) || 0, wd = Number(h.withdrawn) || 0;
      holdings.push({
        id: String(h.id), name: String(h.name || "—"), mobile: (h.mobile as string) ?? null, file_no: (h.file_no as string) ?? null,
        project_key: String(h.project_key), project_name: String(h.project_name), project_type: String(h.project_type),
        paid, value: h.project_type === "deposit" ? paid + div - wd : paid - wd, deletedAt, daysLeft: left(deletedAt),
      });
    }

    // transactions (0031 — absent table just hides the tab's data)
    let txns: ArchivedTxnRow[] = [];
    let txnsReady = true;
    try {
      await AT(admin).delete().lt("deleted_at", cutoff);
      const { data: ts, error } = await AT(admin).select("id, customer_name, project_name, kind, amount, txn_date, deleted_at").order("deleted_at", { ascending: false });
      if (error) throw error;
      txns = ((ts ?? []) as Record<string, unknown>[]).map((t) => ({
        id: String(t.id), customer_name: String(t.customer_name || "—"), project_name: (t.project_name as string) ?? null,
        kind: String(t.kind || "deposit"), amount: Number(t.amount) || 0, txnDate: (t.txn_date as string) ?? null,
        deletedAt: String(t.deleted_at), daysLeft: left(String(t.deleted_at)),
      }));
    } catch { txnsReady = false; }

    return { users, holdings, txns, txnsReady };
  } catch { return empty; }
}

/** Turn an APP-ONLY holding into a real book file. Money entered straight in
 *  the app (Transactionify / App Users) before the app→book sync existed has
 *  no book row, so All Customers shows it with an “app” badge and no edit /
 *  transactions / delete. This replays every app transaction of that project
 *  through the same reverse-mirror the app editor uses today: one book row
 *  (linked to the account, file = the account's File ID) + one payment per
 *  transaction, paired by mirror_tx so nothing is ever double-counted. */
export async function bookAppHolding(uid: string, appProjectId: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!uid || !appProjectId) return { ok: false, error: "Missing account or project." };
    const [{ data: txnsD }, { data: typesD }] = await Promise.all([
      admin.from("investor_transactions").select("*").eq("uid", uid).eq("project_id", appProjectId).order("date", { ascending: true }),
      admin.from("investment_types").select("name, operator"),
    ]);
    const op = new Map(((typesD ?? []) as { name: string; operator: string }[]).map((t) => [t.name, t.operator]));
    const txns = (txnsD ?? []) as Record<string, unknown>[];
    if (!txns.length) return { ok: false, error: "No app transactions found in this project." };
    // This money may be the LEFTOVER of an ARCHIVED book file of this very
    // account (its migration-era mirror had no hard link, so archiving the
    // file left the mirror live). A fresh book row now would double the
    // project ledger the moment that file is restored — point at it instead.
    const { data: projD } = await admin.from("investment_projects").select("project_name").eq("project_id", appProjectId).maybeSingle();
    const appName = String(rec(projD)?.project_name ?? "");
    const { data: archD } = await HC(admin).select("name, file_no, project_name").eq("investor_uid", uid).not("deleted_at", "is", null);
    const orphanOf = ((archD ?? []) as { name: string; file_no: string | null; project_name: string }[]).find((r) => appProjectMatchesBook(appName, r.project_name));
    if (orphanOf) return { ok: false, error: `This is the leftover of an archived book file — ${orphanOf.name}${orphanOf.file_no ? ` (File ${orphanOf.file_no})` : ""}, ${orphanOf.project_name}. Restore that file from Archive → Projects, or move / delete this app money here; a second book file would double the ledger.` };
    // stored dates are UTC timestamps — "…T18:00:00+00:00" IS the next day in
    // Bangladesh, which is the day the office wrote in the ledger
    const bdDay = (d: unknown) => { const s = String(d ?? ""); if (!s.includes("T")) return s.slice(0, 10); const t = Date.parse(s); return Number.isFinite(t) ? new Date(t + 6 * 3600 * 1000).toISOString().slice(0, 10) : s.slice(0, 10); };
    for (const t of txns) {
      await syncBookFromAppTxn(admin, {
        transaction_id: String(t.transaction_id), uid, project_id: appProjectId, type: String(t.type ?? ""),
        operator: op.get(String(t.type ?? "")) ?? "+", amount: Number(t.amount) || 0, date: bdDay(t.date),
        rashid_number: (t.rashid_number as string) ?? null, description: (t.description as string) ?? null,
        payment_method: (t.payment_method as string) ?? null, created_by_name: (t.created_by_name as string) ?? null,
      }, "create");
    }
    const ids = txns.map((t) => String(t.transaction_id));
    const { data: paired } = await HP(admin).select("customer_id").in("mirror_tx", ids);
    const rows = (paired ?? []) as { customer_id: string }[];
    if (!rows.length) return { ok: false, error: "Couldn't match this app project to a book project — check that the project names line up." };
    const cid = rows[0].customer_id;
    const { data: cD } = await HC(admin).select("project_key, project_name, name, file_no").eq("id", cid).maybeSingle();
    const c = rec(cD);
    await logAudit({ action: "create", entity: "hub_customer", entityId: cid, detail: `Book file created from app money: ${c?.name ?? uid} · ${c?.project_name ?? appProjectId} · ${rows.length} of ${ids.length} transaction(s) paired` });
    if (c?.project_key) revalidatePath(`/dashboard/projects/${c.project_key}`);
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    return { ok: true, id: cid, message: `Book file ready${c?.file_no ? ` (File ${c.file_no})` : ""} — ${rows.length} transaction${rows.length !== 1 ? "s" : ""} now in the ${c?.project_name ?? "book"} ledger.` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** Put an EXISTING app user into a project — creates their book row (linked to
 *  their account) + the app membership, so the project page, All Customers and
 *  their PWA all agree. Used by the unified Edit modal in All Customers. */
export async function assignCustomerToProject(uid: string, projectKey: string, input: Omit<CustomerInput, "name" | "email" | "password">): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data: accD } = await admin.from("investor_accounts").select("uid, full_name, phone_number, fid").eq("uid", uid).maybeSingle();
    const acc = rec(accD);
    if (!acc) return { ok: false, error: "App user not found." };
    const meta = await hubProjectMeta(projectKey);
    if (!meta) return { ok: false, error: "Project not found." };
    const { data: dup } = await HC(admin).select("id").eq("project_key", projectKey).eq("investor_uid", uid).maybeSingle();
    if (dup) return { ok: false, error: "Already a customer of this project." };

    // account phone "+8801…" → book-style local "01…"; placeholders stay empty
    const raw = String(acc.phone_number ?? "");
    const digits = raw.replace(/\D/g, "");
    const mobile = input.mobile || (/^book:/i.test(raw) ? null : digits.startsWith("880") ? "0" + digits.slice(3) : digits || null);

    const { data, error } = await HC(admin).insert({
      project_key: projectKey, project_name: meta.name, project_type: meta.type, sort_order: meta.sort,
      source_tab: `manual-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      file_no: input.file_no || (acc.fid as string) || null, name: acc.full_name as string, mobile, district: input.district || null,
      reference: input.reference || null, reference_officer_id: input.reference_officer_id || null,
      joining_date: input.joining_date || null, total_price: r2(input.total_price), total_paid: 0, payments_count: 0,
      investor_uid: uid, bio: { shares: input.shares || null, expiry_date: input.expiry_date || null, monthly_installment: installmentOf(input.monthly_installment), booking_money: installmentOf(input.booking_money), yearly_installment: installmentOf(input.yearly_installment), ...landBio(input) },
    }).select("id").single();
    if (error) return { ok: false, error: error.message };
    const cid = rec(data)?.id as string;
    const entryId = await syncCommission(admin, { project_key: projectKey, name: acc.full_name as string, file_no: input.file_no || (acc.fid as string) || null, joining_date: input.joining_date || null, reference_officer_id: input.reference_officer_id || null, commission_entry_id: null, shares: input.shares || null });
    if (entryId) await HC(admin).update({ commission_entry_id: entryId }).eq("id", cid);
    const pid = await projectIdForName(admin, meta.name, uid);
    if (pid) await ensureMembership(admin, uid, pid, input.total_price);
    await logAudit({ action: "create", entity: "hub_customer", entityId: cid, detail: `Added ${acc.full_name as string} (${uid}) to ${meta.name} · file ${input.file_no || (acc.fid as string) || "—"}${Number(input.total_price) > 0 ? ` · price ৳${Math.round(Number(input.total_price)).toLocaleString("en-IN")}` : ""}${input.joining_date ? ` · joined ${input.joining_date}` : ""}${input.reference ? ` · ref ${input.reference}` : ""}` });
    revalidatePath(`/dashboard/projects/${projectKey}`);
    revalidatePath("/dashboard/projects/all");
    return { ok: true, message: `Added to ${meta.name}.` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

export async function updateHubCustomer(id: string, projectKey: string, input: CustomerInput): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data } = await HC(admin).select("*").eq("id", id).maybeSingle();
    const cur = rec(data);
    if (!cur) return { ok: false, error: "Customer not found." };
    const bio = {
      ...(cur.bio as Record<string, unknown>),
      shares: input.shares || (cur.bio as Record<string, unknown>)?.shares || null,
      // the form always sends expiry_date — an empty value CLEARS it
      expiry_date: "expiry_date" in input ? (input.expiry_date || null) : ((cur.bio as Record<string, unknown>)?.expiry_date ?? null),
      // same rule for the monthly installment: sent → set or cleared; not sent → kept as it is
      monthly_installment: "monthly_installment" in input ? installmentOf(input.monthly_installment) : ((cur.bio as Record<string, unknown>)?.monthly_installment ?? null),
      booking_money: "booking_money" in input ? installmentOf(input.booking_money) : ((cur.bio as Record<string, unknown>)?.booking_money ?? null),
      yearly_installment: "yearly_installment" in input ? installmentOf(input.yearly_installment) : ((cur.bio as Record<string, unknown>)?.yearly_installment ?? null),
      ...landBio(input),
    };
    await HC(admin).update({
      name: input.name.trim(), file_no: input.file_no || null, mobile: input.mobile || null, district: input.district || null,
      reference: input.reference || null, reference_officer_id: input.reference_officer_id || null,
      joining_date: input.joining_date || null, total_price: r2(input.total_price), bio,
    }).eq("id", id);
    const entryId = await syncCommission(admin, { project_key: projectKey, name: input.name, file_no: input.file_no || null, joining_date: input.joining_date || null, reference_officer_id: input.reference_officer_id || null, commission_entry_id: (cur.commission_entry_id as string) ?? null, created_at: (cur.created_at as string) ?? null, shares: input.shares || (bio.shares as string) || null });
    await HC(admin).update({ commission_entry_id: entryId }).eq("id", id);

    // ── a DIFFERENT number means a DIFFERENT person: auto-split shared accounts ──
    // Migration-era rows that shared one mobile share one app account. When a
    // manager gives such a row its OWN number, this row is its own person now:
    // create/find the account for the new number (default password), move the
    // row's app transactions across, and link — so adding or deleting money
    // for one person can never touch another person's app again.
    let splitNote = "";
    const newCanon = canonMobile(input.mobile);
    if (cur.investor_uid && newCanon && newCanon !== canonMobile(cur.mobile as string | null)) {
      const r = await splitToOwnAccount(admin, id);
      if (r.ok) splitNote = " · own app account set up for the new number";
    }

    // keep the member's app goal in step with their CONTRACT price
    const linkedUid = (await HC(admin).select("investor_uid").eq("id", id).maybeSingle()).data?.investor_uid as string | null;
    if (linkedUid && Number(input.total_price) > 0 && Number(input.total_price) !== Number(cur.total_price)) {
      const pid = await projectIdForName(admin, String(cur.project_name ?? ""), linkedUid);
      if (pid) await ensureMembership(admin, linkedUid, pid, input.total_price);
    }
    // a changed price changes the Remaining — recompute so the list is live
    await recomputeCustomer(admin, id);

    // the log spells out every field that changed (old → new), bio fields included
    const curBio = (cur.bio ?? {}) as Record<string, unknown>;
    const newBio = bio as Record<string, unknown>;
    const pick = (src: Record<string, unknown>, b: Record<string, unknown>) => ({
      name: src.name, file_no: src.file_no, mobile: src.mobile, district: src.district, reference: src.reference, joining_date: src.joining_date, total_price: src.total_price,
      expiry_date: b.expiry_date ?? null, monthly_installment: b.monthly_installment ?? null, booking_money: b.booking_money ?? null, yearly_installment: b.yearly_installment ?? null, shares: b.shares ?? null, decimal: b.decimal ?? null, road: b.road ?? null, plot: b.plot ?? null, block: b.block ?? null,
    });
    const after = pick({ name: input.name.trim(), file_no: input.file_no || null, mobile: input.mobile || null, district: input.district || null, reference: input.reference || null, joining_date: input.joining_date || null, total_price: r2(input.total_price) }, newBio);
    await logAudit({
      action: "update", entity: "hub_customer", entityId: id,
      detail: withChanges(`Edited customer ${String(cur.name ?? "")} · ${String(cur.project_name ?? projectKey)} · file ${String(cur.file_no ?? "—")}`, diffDetail(pick(cur, curBio), after, { file_no: "file no", joining_date: "joining date", total_price: "price", expiry_date: "last date to pay", monthly_installment: "monthly installment", booking_money: "booking money", yearly_installment: "yearly installment", reference: "reference officer" })) + (splitNote ? `\nown app account set up for the new number` : ""),
    });

    revalidatePath(`/dashboard/projects/${projectKey}`);
    revalidatePath("/dashboard/projects/all");
    return { ok: true, message: `Saved.${splitNote}` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** BD calendar day of a stored timestamp ("…T18:00:00+00:00" IS the next day
 *  in Bangladesh — the day the book says). */
const bdDayOf = (d: unknown) => { const s = String(d ?? ""); if (!s.includes("T")) return s.slice(0, 10); const t = Date.parse(s); return Number.isFinite(t) ? new Date(t + 6 * 3600 * 1000).toISOString().slice(0, 10) : s.slice(0, 10); };

/** Give ONE book row its own app account. The row's mobile must differ from
 *  the account it sits on, and that account must serve other rows too (the
 *  migration's family-share fold — two people, one login). Creates / finds
 *  the account for the row's number (default password), moves the row's app
 *  transactions across — the mirror-linked ones by id, older unlinked ones by
 *  project + amount + day (and links them) — sets up the membership and
 *  re-totals both balances. Not exported: "use server" would expose it. */
async function splitToOwnAccount(admin: Admin, id: string): Promise<{ ok: true; newUid: string; moved: number; name: string } | { ok: false; error: string }> {
  const { data } = await HC(admin).select("investor_uid, name, mobile, file_no, project_name, total_price").eq("id", id).maybeSingle();
  const cur = rec(data);
  if (!cur) return { ok: false, error: "Customer not found." };
  const oldUid = (cur.investor_uid as string | null) ?? null;
  if (!oldUid) return { ok: false, error: "This file isn't linked to any account yet — use Link instead." };
  const rowCanon = canonMobile(cur.mobile as string | null);
  if (!rowCanon) return { ok: false, error: "This file has no usable mobile number — add one first (Edit), then split." };
  const { data: accD } = await admin.from("investor_accounts").select("uid, full_name, phone_number").eq("uid", oldUid).maybeSingle();
  const acc = rec(accD);
  if (acc && canonMobile(acc.phone_number as string | null) === rowCanon) return { ok: false, error: "This file already uses the account's own number — nothing to split." };
  // A different number IS a different person — even when this is the account's
  // only file. The exception: an account with no login number of its own
  // (migration placeholder) — there the fix is to SET the number, not split.
  const { data: sib } = await HC(admin).select("id").eq("investor_uid", oldUid).neq("id", id).is("deleted_at", null).limit(1);
  const accPhone = String(acc?.phone_number ?? "");
  if (!(sib ?? []).length && (!acc || /^(book|del):/i.test(accPhone) || !canonMobile(accPhone))) {
    return { ok: false, error: `${acc?.full_name ?? oldUid} has no login number of their own and only this file — set the number on the account (pencil → profile) instead of splitting.` };
  }

  await HC(admin).update({ investor_uid: null }).eq("id", id);
  const newUid = await ensureInvestorForHub(admin, { id, name: cur.name as string, mobile: cur.mobile as string, investor_uid: null }, { fid: (cur.file_no as string) || null });
  if (!newUid || newUid === oldUid) {
    await HC(admin).update({ investor_uid: oldUid }).eq("id", id); // couldn't build a login — keep the old link
    return { ok: false, error: "Couldn't create a login for that number — is it already used by another account?" };
  }

  // this row's app transactions: mirror-linked by id, older unlinked ones paired by project + amount + day
  const ids = await mirrorIdsForRow(admin, id, oldUid, String(cur.project_name ?? ""));
  if (ids.length) await admin.from("investor_transactions").update({ uid: newUid } as never).in("transaction_id", ids);
  const newPid = await projectIdForName(admin, String(cur.project_name ?? ""), newUid);
  if (newPid) await ensureMembership(admin, newUid, newPid, Number(cur.total_price) || undefined);
  // anything still unmatched gets mirrored fresh (dedupes by amount + day)
  await backfillHubToInvestor(admin, id, newUid, String(cur.project_name ?? ""));
  await recomputeInvestorBalance(admin, oldUid);
  await recomputeInvestorBalance(admin, newUid);
  await logAudit({ action: "link", entity: "hub_customer", entityId: id, detail: `Own number → own account: ${cur.name} (${cur.file_no ?? "no file"}) split from ${oldUid} to ${newUid} (${ids.length} txn(s) moved)` });
  return { ok: true, newUid, moved: ids.length, name: String(cur.name ?? "") };
}

/** Explicit split from the customer popup: a file folded under a relative's
 *  account whose own number has no app account yet. */
export async function giveOwnAccount(hubCustomerId: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!hubCustomerId) return { ok: false, error: "Missing customer." };
    const r = await splitToOwnAccount(admin, hubCustomerId);
    if (!r.ok) return r;
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/investments/users");
    return { ok: true, message: `${r.name} now has their own app account (${r.newUid}, login = mobile + default password) · ${r.moved} transaction${r.moved !== 1 ? "s" : ""} moved across.` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

export async function deleteHubCustomer(id: string, projectKey: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data: delD } = await HC(admin).select("name, project_name, file_no, total_paid").eq("id", id).maybeSingle();
    const d = rec(delD);
    await purgeHoldingCore(admin, id);
    await logAudit({ action: "delete", entity: "hub_customer", entityId: id, detail: `PERMANENTLY deleted ${d?.name ?? "customer"}'s ${d?.project_name ?? projectKey} holding (file ${d?.file_no ?? "—"}, paid ৳${Math.round(Number(d?.total_paid) || 0).toLocaleString("en-IN")}) — no archive, no restore` });
    revalidatePath(`/dashboard/projects/${projectKey}`);
    // the All-Customers popup deletes holdings too — keep that view fresh
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    return { ok: true, message: "Customer deleted." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** Hard-delete one book row (+ cascaded payments) and reverse its referral
 *  commission. Shared by deleteHubCustomer, purgeHubHolding and the Archive
 *  page's lazy auto-purge — NOT exported ("use server" would expose it). */
async function purgeHoldingCore(admin: Admin, id: string): Promise<void> {
  const { data } = await HC(admin).select("commission_entry_id").eq("id", id).maybeSingle();
  const cur = rec(data);
  if (cur?.commission_entry_id) {
    const { data: e } = await admin.from("marketing_point_entries").select("officer_id").eq("id", cur.commission_entry_id).maybeSingle();
    await admin.from("marketing_point_entries").delete().eq("id", cur.commission_entry_id);
    const eo = rec(e)?.officer_id as string | undefined;
    if (eo) await recomputeOfficer(admin, eo);
  }
  await HC(admin).delete().eq("id", id); // cascades payments
}

// ── payments / transactions ──────────────────────────────────────
export async function addHubPayment(customerId: string, projectKey: string, input: { date?: string; amount: number; type: string; description?: string; receipt_no?: string; payment_method?: string | null; sendSms?: boolean }): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!(Number(input.amount) > 0)) return { ok: false, error: "Amount must be greater than 0." };
    // who is recording this, and how the money moved (Cash / Bank / Bkash / Nagad / Rocket)
    const me = await getCurrentUser();
    const method = normalizePaymentMethod(input.payment_method);
    if (input.payment_method?.trim() && !method) return { ok: false, error: "Pick a valid payment method (Cash / Bkash / Nagad / Rocket, or one of the office's banks)." };
    const type = input.type || "deposit";
    // resolve the investment type → operator (+/-), then the hub kind for totals.
    const { data: td } = await admin.from("investment_types").select("operator").eq("name", type).maybeSingle();
    const operator = (rec(td)?.operator as string) ?? "+";
    const kind = operator === "-" ? "withdrawal" : /profit|dividend|লভ্যাংশ/i.test(type) ? "dividend" : "deposit";
    const { data: cd } = await HC(admin).select("name, mobile, investor_uid, project_name").eq("id", customerId).maybeSingle();
    const cust = rec(cd);
    const mobile = cust?.mobile as string | null;
    const desc = input.description ? `${type} — ${input.description}` : type;
    const { data: mx } = await HP(admin).select("seq").eq("customer_id", customerId).order("seq", { ascending: false }).limit(1).maybeSingle();
    const seq = Number(rec(mx)?.seq ?? -1) + 1;
    const base = { customer_id: customerId, seq, date: input.date || null, amount: r2(input.amount), kind, description: desc, receipt_no: input.receipt_no || null };
    let { data: ins, error } = await HP(admin).insert({ ...base, payment_method: method, created_by_name: me?.name ?? null }).select("id").single();
    if (error && isMissingColumn(error.message)) ({ data: ins, error } = await HP(admin).insert(base).select("id").single()); // pre-0034
    if (error) return { ok: false, error: error.message };
    await recomputeCustomer(admin, customerId);
    // Text the customer (BD numbers only; never throws) — same gateway as App
    // Users. The manager can switch the SMS off for this entry (e.g. re-adding
    // a corrected amount — the customer shouldn't be texted twice).
    let sms = "";
    if (input.sendSms !== false) {
      // the app account's CURRENT number first (the owner keeps that one up to
      // date — change it and the texts follow), else the number on the book row
      const to = await smsRecipientFor({ investor_uid: cust?.investor_uid as string | null, mobile });
      const r = await sendTransactionSms({ phone: to, operator, amount: Number(input.amount), txId: input.receipt_no || (rec(ins)?.id as string)?.slice(0, 8) || "TXN" });
      sms = smsNote(r);
    }
    // Mirror into the buyer's app / investor account so their PWA updates too —
    // auto-creating the account (mobile + default password) if they have none,
    // plus the project membership for the PWA card. Never throws. The payment
    // row remembers its mirror (mirror_tx) so a later edit/delete syncs exactly.
    const mtx = await mirrorBookPayment(admin, { id: customerId, name: cust?.name as string | null, investor_uid: cust?.investor_uid as string | null, mobile, project_name: cust?.project_name as string }, { kind, type, amount: Number(input.amount), date: input.date, description: input.description, payment_method: method, created_by_name: me?.name ?? null });
    if (mtx) await writeMirrorTx(admin, rec(ins)?.id as string, mtx);
    // book payments were the one money action the Audit log never recorded
    await logAudit({ action: "create", entity: "hub_payment", entityId: (rec(ins)?.id as string) ?? null, detail: `Added ${type} ৳${Math.round(Number(input.amount)).toLocaleString("en-IN")} for ${cust?.name ?? "—"} · ${cust?.project_name ?? projectKey}${method ? ` · ${method}` : ""}${input.date ? ` · dated ${input.date}` : ""}` });
    revalidatePath(`/dashboard/projects/${projectKey}`);
    return { ok: true, message: `Transaction added.${sms}` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

export async function deleteHubPayment(paymentId: string, projectKey: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const { data } = await HP(admin).select("*").eq("id", paymentId).maybeSingle();
    const p = rec(data);
    if (!p) return { ok: false, error: "Not found." };
    const mirrorTx = await readMirrorTx(admin, paymentId);
    const { data: cd } = await HC(admin).select("name, mobile, investor_uid, project_key, project_name").eq("id", p.customer_id).maybeSingle();
    const cust = rec(cd);

    // 30-day recycle bin: snapshot the payment + its app mirror BEFORE deleting
    let mirrorRow: Record<string, unknown> | null = null;
    if (mirrorTx) {
      const { data: mr } = await admin.from("investor_transactions").select("*").eq("transaction_id", mirrorTx).maybeSingle();
      mirrorRow = rec(mr);
    }
    await snapshotDeletedTxn(admin, {
      customer_name: (cust?.name as string) ?? null, project_key: (cust?.project_key as string) ?? projectKey,
      project_name: (cust?.project_name as string) ?? null, kind: (p.kind as string) ?? null,
      amount: Number(p.amount) || 0, txn_date: (p.date as string) ?? null,
      customer_id: (p.customer_id as string) ?? null, investor_uid: (cust?.investor_uid as string) ?? null,
      payment: p, mirror: mirrorRow,
    });

    await HP(admin).delete().eq("id", paymentId);
    await recomputeCustomer(admin, p.customer_id as string);
    // keep the app/PWA in step: drop the mirrored transaction too. Never throws.
    if (cust) await syncMirrorOnPaymentChange(admin, { investor_uid: cust.investor_uid as string | null, mobile: cust.mobile as string | null, project_name: cust.project_name as string }, { amount: Number(p.amount), date: (p.date as string) ?? null }, null, mirrorTx);
    await logAudit({ action: "delete", entity: "hub_payment", entityId: paymentId, detail: `Removed ${p.kind ?? "payment"} ৳${Math.round(Number(p.amount) || 0).toLocaleString("en-IN")}${p.date ? ` dated ${p.date}` : ""} for ${cust?.name ?? "—"} · ${cust?.project_name ?? projectKey} — 30 days in the Archive` });
    revalidatePath(`/dashboard/projects/${projectKey}`);
    revalidatePath("/dashboard/archive");
    return { ok: true, message: "Transaction removed — 30 days in the Archive." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** Edit an existing transaction in place (amount / date / type / receipt / note),
 *  then re-roll the customer totals. No SMS is sent on an edit. */
export async function updateHubPayment(paymentId: string, projectKey: string, input: { date?: string; amount: number; type: string; description?: string; receipt_no?: string; payment_method?: string | null }): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const me = await getCurrentUser();
    if (!(Number(input.amount) > 0)) return { ok: false, error: "Amount must be greater than 0." };
    const method = normalizePaymentMethod(input.payment_method);
    if (input.payment_method?.trim() && !method) return { ok: false, error: "Pick a valid payment method (Cash / Bkash / Nagad / Rocket, or one of the office's banks)." };
    const { data: pd } = await HP(admin).select("customer_id, amount, date").eq("id", paymentId).maybeSingle();
    const p = rec(pd);
    if (!p) return { ok: false, error: "Transaction not found." };
    const type = input.type || "deposit";
    const { data: td } = await admin.from("investment_types").select("operator").eq("name", type).maybeSingle();
    const operator = (rec(td)?.operator as string) ?? "+";
    const kind = operator === "-" ? "withdrawal" : /profit|dividend|লভ্যাংশ/i.test(type) ? "dividend" : "deposit";
    const desc = input.description ? `${type} — ${input.description}` : type;
    const upd = { date: input.date || null, amount: r2(input.amount), kind, description: desc, receipt_no: input.receipt_no || null };
    // payment method only when the form sent one (undefined = untouched); pre-0034 retries without it
    let { error } = await HP(admin).update(input.payment_method === undefined ? upd : { ...upd, payment_method: method }).eq("id", paymentId);
    if (error && isMissingColumn(error.message)) ({ error } = await HP(admin).update(upd).eq("id", paymentId));
    if (error) return { ok: false, error: error.message };
    // a payment that never recorded who added it (migration-era / pre-0034)
    // takes the editor's name — the only actor we know; a name there stays
    if (me?.name) await HP(admin).update({ created_by_name: me.name }).eq("id", paymentId).is("created_by_name", null);
    await recomputeCustomer(admin, p.customer_id as string);
    // keep the app/PWA in step: rewrite the mirrored transaction too (found by
    // its stored mirror_tx; self-heals the link for older rows). A migration-era
    // payment with no app copy yet gets one here, stamped with the editor —
    // before v2.6.7 that copy went in nameless (no "by …" in Transactionify).
    // Never throws.
    const mirrorTx = await readMirrorTx(admin, paymentId);
    const { data: cd } = await HC(admin).select("name, mobile, investor_uid, project_name").eq("id", p.customer_id).maybeSingle();
    const cust = rec(cd);
    if (cust) {
      const newTx = await syncMirrorOnPaymentChange(
        admin,
        { investor_uid: cust.investor_uid as string | null, mobile: cust.mobile as string | null, project_name: cust.project_name as string },
        { amount: Number(p.amount), date: (p.date as string) ?? null },
        { kind, type, amount: Number(input.amount), date: input.date, description: input.description, payment_method: input.payment_method === undefined ? undefined : method, created_by_name: me?.name ?? null },
        mirrorTx,
      );
      if (newTx !== mirrorTx) await writeMirrorTx(admin, paymentId, newTx);
    }
    await logAudit({ action: "update", entity: "hub_payment", entityId: paymentId, detail: `Edited ${type} ৳${Math.round(Number(input.amount)).toLocaleString("en-IN")} for ${cust?.name ?? "—"} · ${cust?.project_name ?? projectKey}${method ? ` · ${method}` : ""}${input.date ? ` · dated ${input.date}` : ""}` });
    revalidatePath(`/dashboard/projects/${projectKey}`);
    return { ok: true, message: "Transaction updated." };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ── deposit profit push (bulk SMS to a scheme's members) ─────────
type PushResult = { ok: true; message?: string; sent?: number; skipped?: number; failed?: number; nothingDue?: number } | { ok: false; error: string };

/** Fill a template with one member's figures. Placeholders (case-insensitive):
 *  {name} {profit} {paid} {remain}. Amounts are grouped (BD lakh) integers.
 *  `open` is the part of the profit not yet written in the khata: {remain}
 *  adds that, because a written profit row is already inside c.dividend. */
function fillTemplate(tpl: string, c: HubCustomer, profit: number, open: number): string {
  const n = (v: number) => Math.round(Number(v) || 0).toLocaleString("en-IN");
  return tpl
    .replace(/\{name\}/gi, c.name || "")
    .replace(/\{profit\}/gi, n(profit))
    .replace(/\{paid\}/gi, n(c.total_paid))
    .replace(/\{remain\}/gi, n(c.total_paid + c.dividend - c.withdrawn + open));
}

/** Text every member of a deposit scheme their profit message. Each member's
 *  {profit} is their live accrued dividend. Sends real SMS (costs balance). */
export async function pushDepositProfit(projectKey: string, template: string): Promise<PushResult> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const tpl = (template || "").trim();
    if (!tpl) return { ok: false, error: "Write a message first." };

    const customers = await hubProjectCustomers(projectKey);
    if (!customers.length) return { ok: false, error: "No customers in this scheme." };
    const cfg = await getProfitConfig(projectKey);
    const profits = await profitByCustomer(customers.map((c) => c.id), cfg);

    let sent = 0, skipped = 0, failed = 0;
    const BATCH = 20; // send in parallel batches so a big scheme finishes in time
    for (let i = 0; i < customers.length; i += BATCH) {
      const slice = customers.slice(i, i + BATCH);
      // each customer's text goes to their app account's CURRENT number, else the book number
      const results = await Promise.all(slice.map(async (c) => sendBulkSms(await smsRecipientFor({ investor_uid: c.investor_uid, mobile: c.mobile }), fillTemplate(tpl, c, profits.get(c.id)?.accrued || 0, profits.get(c.id)?.open || 0), "profit")));
      for (const r of results) { if (r.ok) sent++; else if (r.skipped) skipped++; else failed++; }
    }

    await logAudit({ action: "sms", entity: "deposit_profit_push", entityId: projectKey, detail: `Profit push to ${projectKey}: sent ${sent}, failed ${failed}, skipped ${skipped} (no mobile)` });
    return { ok: true, sent, skipped, failed, message: `Sent to ${sent} customer${sent !== 1 ? "s" : ""}${failed ? ` · ${failed} FAILED at the gateway (see SMS page)` : ""}${skipped ? ` · ${skipped} skipped (no valid mobile)` : ""}.` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ── due push (SMS to real-estate customers about what they owe) ──
/** Text the chosen customers of a real-estate project what they owe — one
 *  person (the row's SMS button) or a whole filtered list (Due Push SMS).
 *  `kind` says which due the message is about. Every figure is worked out
 *  again here from the file as it is NOW, so nobody is texted a stale amount,
 *  and a customer who owes nothing of that kind any more is left out. Sends
 *  real SMS (costs balance); the audit log names who was texted. */
export async function pushDueSms(projectKey: string, customerIds: string[], kind: DueKind, template: string): Promise<PushResult> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    const tpl = (template || "").trim();
    if (!tpl) return { ok: false, error: "Write a message first." };
    if (tpl.length > 700) return { ok: false, error: "The message is too long (700 letters at most)." };
    if (!Object.prototype.hasOwnProperty.call(DUE_KIND_LABEL, kind)) return { ok: false, error: "Unknown kind of due." };
    const ids = new Set((Array.isArray(customerIds) ? customerIds : []).map(String));
    if (!ids.size) return { ok: false, error: "Nobody is selected." };

    const picked = (await hubProjectCustomers(projectKey)).filter((c) => ids.has(c.id) && c.project_type !== "deposit");
    if (!picked.length) return { ok: false, error: "Those customers are no longer on this project." };

    const today = todayBD();
    const queue: { c: HubCustomer; text: string }[] = [];
    let nothingDue = 0;
    for (const c of picked) {
      const d = fileDue(c, today);
      if (dueKindAmount(kind, c, d) <= 0) { nothingDue++; continue; }
      queue.push({ c, text: fillDueTemplate(tpl, kind, c, d) });
    }

    let sent = 0, skipped = 0, failed = 0, lastTo = "";
    const BATCH = 20; // parallel batches, like the profit push
    for (let i = 0; i < queue.length; i += BATCH) {
      // each text goes to the app account's CURRENT number when real, else the book number
      const results = await Promise.all(queue.slice(i, i + BATCH).map(async ({ c, text }) => sendBulkSms(await smsRecipientFor({ investor_uid: c.investor_uid, mobile: c.mobile }), text, "due")));
      for (const r of results) { if (r.ok) { sent++; lastTo = r.to; } else if (r.skipped) skipped++; else failed++; }
    }

    const label = DUE_KIND_LABEL[kind];
    const project = picked[0].project_name || projectKey;
    if (picked.length === 1) {
      const c = picked[0];
      const outcome = sent ? `sent to ${smsLocal(lastTo)}` : failed ? "FAILED at the gateway" : nothingDue ? "not sent — nothing due of that kind now" : "not sent — no valid Bangladeshi mobile";
      await logAudit({ action: "sms", entity: "due_sms", entityId: c.id, detail: `Due SMS (${label}) to ${c.name} · ${project} · file ${c.file_no ?? "—"}: ${outcome}` });
      if (sent) return { ok: true, sent, skipped, failed, nothingDue, message: `SMS sent to ${c.name} (${smsLocal(lastTo)}).` };
      return { ok: false, error: failed ? "The SMS FAILED at the gateway (see the SMS page)." : nothingDue ? `${c.name} has nothing due of that kind now.` : `${c.name} has no valid Bangladeshi mobile — SMS cannot reach it.` };
    }
    await logAudit({ action: "sms", entity: "due_push", entityId: projectKey, detail: `Due push (${label}) to ${project}: ${picked.length} customers — sent ${sent}, failed ${failed}, skipped ${skipped} (no valid mobile)${nothingDue ? `, ${nothingDue} had nothing due` : ""}` });
    return {
      ok: true, sent, skipped, failed, nothingDue,
      message: `Sent to ${sent} customer${sent !== 1 ? "s" : ""}${failed ? ` · ${failed} FAILED at the gateway (see SMS page)` : ""}${skipped ? ` · ${skipped} skipped (no valid Bangladeshi mobile)` : ""}${nothingDue ? ` · ${nothingDue} left out (nothing due now)` : ""}`,
    };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ── link a book customer to their app / investor account ─────────
export type InvestorHit = { uid: string; full_name: string; fid: string | null; mobile: string | null };

/** Search app / investor accounts for the "Link to app account" picker. */
export async function searchInvestors(query: string): Promise<InvestorHit[]> {
  const me = await getCurrentUser();
  if (!me || !isManager(me.role)) return [];
  const admin = getAdmin();
  if (!admin) return [];
  const safe = (query || "").replace(/[^a-zA-Z0-9ঀ-৿ ]/g, "").trim();
  const base = admin.from("investor_accounts").select("uid, full_name, fid, phone_number").limit(20);
  const req = safe
    ? base.or(`full_name.ilike.%${safe}%,uid.ilike.%${safe}%,fid.ilike.%${safe}%,phone_number.ilike.%${safe}%`)
    : base.order("created_at", { ascending: false });
  const { data } = await req;
  return ((data ?? []) as Record<string, unknown>[]).map((a) => ({ uid: a.uid as string, full_name: (a.full_name as string) ?? "", fid: (a.fid as string) ?? null, mobile: (a.phone_number as string) ?? null }));
}

/** Link a book customer to an app account — or MOVE an already-linked row to
 *  the right one. Migration-era family-share folding put some people's book
 *  rows under a relative's account (Nadia's General Deposit A sat under her
 *  husband's login, so All Customers showed it as HIS holding while her own
 *  row lacked it). Moving carries the row's mirrored app transactions across
 *  (via the mirror_tx hard link) and recomputes BOTH balances, so the old
 *  account stops showing money that was never theirs. A first-time link then
 *  backfills any past book payments the account doesn't have yet. */
export async function linkHubToInvestor(hubCustomerId: string, uid: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!hubCustomerId || !uid) return { ok: false, error: "Missing link." };
    const { data: c } = await HC(admin).select("project_key, project_name, name, investor_uid").eq("id", hubCustomerId).maybeSingle();
    const cust = rec(c);
    if (!cust) return { ok: false, error: "Customer not found." };
    const oldUid = (cust.investor_uid as string | null) ?? null;
    if (oldUid === uid) return { ok: true, message: "Already linked to that account." };
    const { data: inv } = await IA(admin).select("full_name, deleted_at").eq("uid", uid).maybeSingle();
    const acc = rec(inv);
    if (!acc || acc.deleted_at) return { ok: false, error: "That app account no longer exists." };
    const accName = (acc.full_name as string) || uid;
    // one book row per account per project — a second would double their ledger
    const { data: sibs } = await HC(admin).select("id, deleted_at").eq("project_key", cust.project_key).eq("investor_uid", uid);
    if (((sibs ?? []) as { id: string; deleted_at: string | null }[]).some((s) => s.id !== hubCustomerId && !s.deleted_at)) {
      return { ok: false, error: `${accName} already has a ${cust.project_name} holding — merge the two ledgers first.` };
    }

    await HC(admin).update({ investor_uid: uid }).eq("id", hubCustomerId);

    // moving (not a first link): this row's mirrored transactions belong to the
    // new account now — carry them across, then re-total the account they left
    let moved = 0;
    if (oldUid) {
      // mirror_tx-linked AND migration-era mirrors (paired by amount + day) —
      // otherwise the old account keeps them as orphan "app" money while the
      // backfill below mints a second copy on the new one
      const mids = await mirrorIdsForRow(admin, hubCustomerId, oldUid, cust.project_name as string);
      if (mids.length) {
        const { error } = await admin.from("investor_transactions").update({ uid } as never).in("transaction_id", mids);
        if (!error) moved = mids.length;
      }
      await recomputeInvestorBalance(admin, oldUid);
    }
    const added = await backfillHubToInvestor(admin, hubCustomerId, uid, cust.project_name as string);
    await recomputeInvestorBalance(admin, uid);

    await logAudit({
      action: "link", entity: "hub_customer", entityId: hubCustomerId,
      detail: oldUid
        ? `Moved ${cust.name}'s ${cust.project_name} holding from app ${oldUid} to ${uid}; ${moved} mirrored txn(s) moved, ${added} backfilled`
        : `Linked to app ${uid}; backfilled ${added} txn(s)`,
    });
    revalidatePath(`/dashboard/projects/${cust.project_key}`);
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/investments/users");
    const synced = added ? ` · ${added} past transaction${added !== 1 ? "s" : ""} synced to their app` : "";
    return oldUid
      ? { ok: true, message: `Moved to ${accName} · ${moved} transaction${moved !== 1 ? "s" : ""} moved across${synced}.` }
      : { ok: true, message: `Linked to ${accName}${synced}.` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ── app-only holdings (app transactions in a project with no book file) ──

/** Does this account still belong in the app project — any transaction left,
 *  or a live book row that folds onto it? Decides whether the PWA card
 *  (the `investments` membership) stays after money moves out. */
async function stillInAppProject(admin: Admin, uid: string, appProjectId: string, appName: string): Promise<boolean> {
  const { data: left } = await admin.from("investor_transactions").select("transaction_id").eq("uid", uid).eq("project_id", appProjectId).limit(1);
  if ((left ?? []).length) return true;
  const { data: rows } = await HC(admin).select("project_name").eq("investor_uid", uid).is("deleted_at", null);
  return ((rows ?? []) as { project_name: string }[]).some((r) => appProjectMatchesBook(appName, r.project_name));
}

/** MOVE an app-only holding — every app transaction of that project — from one
 *  account to another (the money was entered under the wrong person, or a
 *  book file's leftover mirror belongs to a relative who now has their own
 *  account). Membership follows; both balances are re-totalled. */
export async function moveAppHolding(fromUid: string, appProjectId: string, toUid: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!fromUid || !appProjectId || !toUid) return { ok: false, error: "Missing account or project." };
    if (fromUid === toUid) return { ok: true, message: "Already on that account." };
    const [{ data: fromD }, { data: toD }, { data: projD }] = await Promise.all([
      IA(admin).select("uid, full_name").eq("uid", fromUid).maybeSingle(),
      IA(admin).select("uid, full_name, deleted_at").eq("uid", toUid).maybeSingle(),
      admin.from("investment_projects").select("project_name").eq("project_id", appProjectId).maybeSingle(),
    ]);
    const from = rec(fromD), to = rec(toD);
    if (!to || to.deleted_at) return { ok: false, error: "That app account no longer exists." };
    const appName = String(rec(projD)?.project_name ?? appProjectId);
    const { data: txD } = await admin.from("investor_transactions").select("transaction_id, amount").eq("uid", fromUid).eq("project_id", appProjectId);
    const txns = (txD ?? []) as { transaction_id: string; amount: number }[];
    if (!txns.length) return { ok: false, error: "No app transactions found in this project." };
    const ids = txns.map((t) => t.transaction_id);
    const total = txns.reduce((s, t) => s + (Number(t.amount) || 0), 0);

    const { error } = await admin.from("investor_transactions").update({ uid: toUid } as never).in("transaction_id", ids);
    if (error) return { ok: false, error: error.message };
    await ensureMembership(admin, toUid, appProjectId);
    if (!(await stillInAppProject(admin, fromUid, appProjectId, appName))) {
      await admin.from("investments").delete().eq("uid", fromUid).eq("project_id", appProjectId);
    }
    await recomputeInvestorBalance(admin, fromUid);
    await recomputeInvestorBalance(admin, toUid);
    const toName = (to.full_name as string) || toUid;
    await logAudit({ action: "link", entity: "investor", entityId: fromUid, detail: `Moved ${ids.length} app transaction(s) (৳${Math.round(total).toLocaleString("en-IN")}) in ${appName} from ${from?.full_name ?? fromUid} (${fromUid}) to ${toName} (${toUid})` });
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/investments/users");
    revalidatePath("/dashboard/transactionify");
    return { ok: true, message: `Moved to ${toName} · ${ids.length} transaction${ids.length !== 1 ? "s" : ""} (৳${Math.round(total).toLocaleString("en-IN")}) now on their account.` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

/** DELETE an app-only holding — every app transaction of that project goes to
 *  Archive → Transactions (30 days, restorable one by one), never straight to
 *  the void: the recycle bin must exist (0031) or nothing is removed. The
 *  PWA card goes too when nothing of that project remains on the account. */
export async function archiveAppHolding(uid: string, appProjectId: string): Promise<Result> {
  try {
    const admin = await guard();
    if (!admin) return { ok: false, error: "Database not configured." };
    if (!uid || !appProjectId) return { ok: false, error: "Missing account or project." };
    const [{ data: accD }, { data: projD }, { data: txD }] = await Promise.all([
      IA(admin).select("full_name").eq("uid", uid).maybeSingle(),
      admin.from("investment_projects").select("project_name").eq("project_id", appProjectId).maybeSingle(),
      admin.from("investor_transactions").select("*").eq("uid", uid).eq("project_id", appProjectId),
    ]);
    const name = (rec(accD)?.full_name as string | null) ?? null;
    const appName = String(rec(projD)?.project_name ?? appProjectId);
    const txns = (txD ?? []) as Record<string, unknown>[];
    if (!txns.length) return { ok: false, error: "No app transactions found in this project." };

    // snapshot FIRST — a failed snapshot means nothing gets deleted
    const snaps = txns.map((t) => ({
      customer_name: name, project_key: null, project_name: appName, kind: "app",
      amount: Number(t.amount) || 0, txn_date: (t.date as string) ?? null,
      customer_id: null, investor_uid: uid, payment: null, mirror: t,
    }));
    const { error: aErr } = await AT(admin).insert(snaps);
    if (aErr) return { ok: false, error: /relation|does not exist|schema cache/i.test(String(aErr.message)) ? "The transaction archive isn't set up (migration 0031) — nothing was deleted." : String(aErr.message) };

    const ids = txns.map((t) => String(t.transaction_id));
    const { error } = await admin.from("investor_transactions").delete().in("transaction_id", ids);
    if (error) return { ok: false, error: error.message };
    // a book payment that still points at one of these (another account's row
    // mirrored here by mistake) loses its stale link — restore re-points it
    try { await HP(admin).update({ mirror_tx: null }).in("mirror_tx", ids); } catch { /* pre-0029 */ }
    if (!(await stillInAppProject(admin, uid, appProjectId, appName))) {
      await admin.from("investments").delete().eq("uid", uid).eq("project_id", appProjectId);
    }
    await recomputeInvestorBalance(admin, uid);
    const total = snaps.reduce((s, x) => s + x.amount, 0);
    await logAudit({ action: "delete", entity: "investor_transaction", entityId: uid, detail: `Archived ${ids.length} app-only transaction(s) (৳${Math.round(total).toLocaleString("en-IN")}) in ${appName} for ${name ?? uid} — restorable 30 days` });
    revalidatePath("/dashboard/projects/all");
    revalidatePath("/dashboard/projects");
    revalidatePath("/dashboard/investments/users");
    revalidatePath("/dashboard/transactionify");
    revalidatePath("/dashboard/archive");
    return { ok: true, message: `${ids.length} transaction${ids.length !== 1 ? "s" : ""} (৳${Math.round(total).toLocaleString("en-IN")}) moved to Archive → Transactions — restorable for 30 days.` };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}
