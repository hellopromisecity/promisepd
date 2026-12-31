import { NextResponse, type NextRequest } from "next/server";
import { appCaller, appOptions, appReply } from "@/lib/app-api";
import {
  BOARD_RANGES,
  boardSource,
  dayBounds,
  officerForProfile,
  rankBoard,
  searchOfficerIds,
  type BoardRange,
} from "@/lib/marketing-board";

/** Mobile app: the marketing board, for marketing officers only.
 *
 *  About every officer other than the caller it returns a name, a position
 *  and points — never income, sales, mobile or officer code.  Search by name,
 *  code or mobile is done here for that reason; positions are worked out
 *  before the search narrows the list, so a row keeps its real position.
 *
 *  GET ?range=d30|thisYear|lastYear|lifetime|custom [&from=YYYY-MM-DD&to=YYYY-MM-DD] [&q=text]
 *    (Authorization: Bearer <member's access token>)
 *    → 200 { ok: true, me: { rank, name, points }, rows: [{ rank, name, points, isMe }], total }
 *    → 403 { ok: false, code: "not_officer" }   → 400 { ok: false, code: "range" } */
export const dynamic = "force-dynamic";

export function OPTIONS() {
  return appOptions();
}

export async function GET(request: NextRequest) {
  const caller = await appCaller(request);
  if (caller instanceof NextResponse) return caller;

  const params = request.nextUrl.searchParams;
  const rangeParam = params.get("range") ?? "lifetime";
  if (!(BOARD_RANGES as readonly string[]).includes(rangeParam)) {
    return appReply({ ok: false, code: "range" }, 400);
  }
  const bounds = dayBounds(rangeParam as BoardRange, params.get("from") ?? "", params.get("to") ?? "");
  if (bounds === "invalid") return appReply({ ok: false, code: "range" }, 400);
  const query = (params.get("q") ?? "").slice(0, 80);

  try {
    const source = await boardSource(caller.admin);
    const officer = await officerForProfile(caller.admin, caller.userId, source);
    if (!officer) return appReply({ ok: false, code: "not_officer" }, 403);

    const ranked = rankBoard(source, bounds);
    const mine = ranked.find((r) => r.id === officer.id) ?? null;
    const matching = query.trim() ? searchOfficerIds(source, query) : null;

    return appReply({
      ok: true,
      me: mine ? { rank: mine.rank, name: mine.name, points: mine.points } : null,
      rows: ranked
        .filter((r) => !matching || matching.has(r.id))
        .map((r) => ({ rank: r.rank, name: r.name, points: r.points, isMe: r.id === officer.id })),
      total: ranked.length,
    });
  } catch (e) {
    console.error("[app/marketing/board]", e instanceof Error ? e.message : e);
    return appReply({ ok: false, code: "failed" }, 500);
  }
}
