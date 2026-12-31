import "server-only";
import { adjustEntry, adjustTotals, auditEntries } from "@/lib/marketing-balance";
import { officerTypeLabel } from "@/lib/marketing";
import { loadOfficerHistory } from "@/lib/marketing-history";
import { loadOfficerSales } from "@/lib/marketing-selling";
import { normalizeBdMobile } from "@/lib/member-signup";
import type { createAdminClient } from "@/lib/supabase/admin";

/** The marketing board as the mobile app shows it to a marketing officer.
 *
 *  Same figures as the dashboard's Marketing page — stored totals for
 *  lifetime, summed entries for a period, both passed through the ledger
 *  audit (lib/marketing-balance.ts) — but ranked here on the server, because
 *  the app must receive only a name, a position and points about anyone other
 *  than the caller.  Nothing in this file checks who is asking: the routes do. */

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

export const BOARD_RANGES = ["d30", "thisYear", "lastYear", "lifetime", "custom"] as const;
export type BoardRange = (typeof BOARD_RANGES)[number];

type OfficerRow = {
  id: string;
  name: string;
  /** Their title as the dashboard shows it: the free-text position, else the officer type. */
  role: string;
  code: string;
  /** Digits of their mobile, canonical (8801…) when it is a Bangladeshi number. */
  mobile: string;
  lifetimePoints: number;
};
type EntryRow = { officerId: string; day: string; points: number };
export type BoardSource = { officers: OfficerRow[]; entries: EntryRow[] };

export type RankedOfficer = { id: string; name: string; role: string; points: number; rank: number };

const round2 = (n: number) => Math.round(n * 100) / 100;
/** The calendar day in Bangladesh (UTC+6) of an ISO timestamp. */
const bdDay = (iso: string | number | Date) =>
  new Date(new Date(iso).getTime() + 6 * 3600 * 1000).toISOString().slice(0, 10);

// ── Source (officers + every entry, audited) ──────────────────────
// Reading the whole ledger and auditing it is the costly part, and every
// officer opening the app asks for the same thing — keep it for a minute.
const SOURCE_TTL_MS = 60 * 1000;
let cached: { at: number; source: BoardSource } | null = null;
let loading: Promise<BoardSource> | null = null;

async function loadSource(admin: Admin): Promise<BoardSource> {
  const [officersRes, audit] = await Promise.all([
    admin
      .from("marketing_officers")
      .select("id, name, officer_type, position, officer_code, mobile, points, afr_total, income_total")
      // The dashboard's order; the extra keys make ties come out the same every time.
      .order("points", { ascending: false })
      .order("name", { ascending: true })
      .order("id", { ascending: true }),
    auditEntries(admin),
  ]);
  if (officersRes.error) throw new Error(officersRes.error.message);

  const officers: OfficerRow[] = (officersRes.data ?? []).map((o) => {
    const digits = String(o.mobile ?? "").replace(/\D/g, "");
    return {
      id: o.id as string,
      name: (o.name as string) ?? "",
      role: ((o.position as string | null) ?? "").trim() || officerTypeLabel(String(o.officer_type ?? "")),
      code: ((o.officer_code as string | null) ?? "").trim(),
      mobile: normalizeBdMobile(digits) ?? digits,
      lifetimePoints: adjustTotals(audit, o.id as string, {
        points: Number(o.points) || 0,
        afr: Number(o.afr_total) || 0,
        income: Number(o.income_total) || 0,
      }).points,
    };
  });

  // Every entry, paged: a plain select stops at 1,000 rows.
  const entries: EntryRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("marketing_point_entries")
      .select("id, officer_id, points, afr, income, sale_date, created_at")
      .order("id", { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    for (const e of rows) {
      const adjusted = adjustEntry(audit, e.id as string, {
        points: Number(e.points) || 0,
        afr: Number(e.afr) || 0,
        income: Number(e.income) || 0,
      });
      entries.push({
        officerId: e.officer_id as string,
        day: e.sale_date ? String(e.sale_date).slice(0, 10) : bdDay(e.created_at as string),
        points: adjusted.points,
      });
    }
    if (rows.length < 1000) break;
  }

  return { officers, entries };
}

export async function boardSource(admin: Admin): Promise<BoardSource> {
  if (cached && Date.now() - cached.at < SOURCE_TTL_MS) return cached.source;
  if (!loading) {
    loading = loadSource(admin)
      .then((source) => {
        cached = { at: Date.now(), source };
        return source;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

// ── Period ────────────────────────────────────────────────────────
export type DayBounds = { from: string; to: string };
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Inclusive Bangladesh-day bounds for a range.
 *  `null` = lifetime (no bounds); `"invalid"` = the custom dates don't make a range. */
export function dayBounds(
  range: BoardRange,
  customFrom = "",
  customTo = "",
  now: Date = new Date(),
): DayBounds | null | "invalid" {
  const today = bdDay(now);
  const year = Number(today.slice(0, 4));
  switch (range) {
    case "d30":
      return { from: bdDay(now.getTime() - 29 * 86400000), to: today };
    case "thisYear":
      return { from: `${year}-01-01`, to: today };
    case "lastYear":
      return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    case "custom": {
      if ((customFrom && !DAY_RE.test(customFrom)) || (customTo && !DAY_RE.test(customTo))) return "invalid";
      if (!customFrom && !customTo) return null;
      const from = customFrom || "0000-01-01";
      const to = customTo || "9999-12-31";
      return from <= to ? { from, to } : "invalid";
    }
    default:
      return null;
  }
}

/** Every officer with their points for the period, ranked: most points first.
 *  Equal points keep the source order, so positions are the same on every call. */
export function rankBoard(source: BoardSource, bounds: DayBounds | null): RankedOfficer[] {
  let pointsOf: (o: OfficerRow) => number;
  if (!bounds) {
    pointsOf = (o) => o.lifetimePoints;
  } else {
    const sums = new Map<string, number>();
    for (const e of source.entries) {
      if (e.day < bounds.from || e.day > bounds.to) continue;
      sums.set(e.officerId, (sums.get(e.officerId) ?? 0) + e.points);
    }
    pointsOf = (o) => sums.get(o.id) ?? 0;
  }
  return source.officers
    .map((o) => ({ id: o.id, name: o.name, role: o.role, points: round2(pointsOf(o)) }))
    .sort((a, b) => b.points - a.points) // stable: ties keep the source order
    .map((o, i) => ({ ...o, rank: i + 1 }));
}

/** Ids of the officers whose name, officer code or mobile contains the text.
 *  Matching happens here so that codes and mobiles never leave the server. */
export function searchOfficerIds(source: BoardSource, query: string): Set<string> {
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const ids = new Set<string>();
  for (const o of source.officers) {
    if (
      o.name.toLowerCase().includes(q) ||
      (o.code && o.code.toLowerCase().includes(q)) ||
      // A few digits would match half the list; ask for enough to mean a number.
      (digits.length >= 4 && o.mobile.includes(digits))
    ) {
      ids.add(o.id);
    }
  }
  return ids;
}

// ── Who is the caller ─────────────────────────────────────────────
/** The officer this login belongs to, matched by mobile number: the profile's
 *  mobile against the officers' list.  null unless exactly one officer has
 *  that number (no mobile, no match, or an ambiguous match all mean "not an
 *  officer").  There is no stored link between the two tables. */
export async function officerForProfile(
  admin: Admin,
  profileId: string,
  source: BoardSource,
): Promise<{ id: string; name: string; role: string } | null> {
  const { data, error } = await admin.from("profiles").select("mobile").eq("id", profileId).maybeSingle();
  if (error) throw new Error(error.message);
  const mobile = normalizeBdMobile(String((data as { mobile?: string | null } | null)?.mobile ?? ""));
  if (!mobile) return null;
  const matches = source.officers.filter((o) => o.mobile === mobile);
  if (matches.length !== 1) return null;
  const { id, name, role } = matches[0];
  return { id, name, role };
}

// ── The caller's own details ──────────────────────────────────────
export type OwnHistoryEntry = {
  id: string;
  title: string;
  item: string | null;
  quantity: number;
  note: string | null;
  date: string;
  saleAmount: number | null;
  income: number;
  points: number;
};
export type OwnHistory = {
  summary: { referrals: number; totalSelling: number; income: number; points: number };
  entries: OwnHistoryEntry[];
};

/** Notes the system writes itself; they mean nothing to the officer. */
const SYSTEM_NOTES = new Set(["projectify", "imported"]);

/** One officer's history for their own eyes: the same entries and totals as
 *  the dashboard's History dialog, minus duplicates and dashboard-only fields. */
export async function ownHistory(admin: Admin, officerId: string): Promise<OwnHistory> {
  const [all, sales] = await Promise.all([loadOfficerHistory(admin, officerId), loadOfficerSales(admin)]);
  const kept = all.filter((e) => !e.duplicate);

  const entries: OwnHistoryEntry[] = kept.map((e) => {
    const activity = /FB|Facebook/i.test(e.item_label ?? "");
    const note = e.note?.trim() || null;
    return {
      id: e.id,
      title: e.client_name?.trim() || (activity ? "Like / Comment / Share" : "—"),
      item: e.item_label,
      quantity: e.quantity,
      note: note && !SYSTEM_NOTES.has(note.toLowerCase()) ? note : null,
      date: e.date,
      saleAmount: e.clientPrice && e.clientPrice > 0 ? e.clientPrice : null,
      income: e.income,
      points: e.effectivePoints,
    };
  });

  return {
    summary: {
      referrals: kept.length,
      totalSelling: sales.filter((s) => s.officer_id === officerId).reduce((sum, s) => sum + s.amount, 0),
      income: round2(kept.reduce((sum, e) => sum + e.income, 0)),
      points: round2(kept.reduce((sum, e) => sum + e.effectivePoints, 0)),
    },
    entries,
  };
}
