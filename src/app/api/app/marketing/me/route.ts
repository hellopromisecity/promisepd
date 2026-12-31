import { NextResponse, type NextRequest } from "next/server";
import { appCaller, appOptions, appReply } from "@/lib/app-api";
import { boardSource, officerForProfile, rankBoard } from "@/lib/marketing-board";

/** Mobile app: is the signed-in member a marketing officer, and if so where
 *  do they stand (lifetime)?  The app's home screen shows its marketing card
 *  only when `officer` is not null.
 *
 *  GET (Authorization: Bearer <member's access token>)
 *    → 200 { ok: true, officer: null | { name, role, rank, points, officers } } */
export const dynamic = "force-dynamic";

export function OPTIONS() {
  return appOptions();
}

export async function GET(request: NextRequest) {
  const caller = await appCaller(request);
  if (caller instanceof NextResponse) return caller;

  try {
    const source = await boardSource(caller.admin);
    const officer = await officerForProfile(caller.admin, caller.userId, source);
    if (!officer) return appReply({ ok: true, officer: null });

    const ranked = rankBoard(source, null);
    const mine = ranked.find((r) => r.id === officer.id);
    if (!mine) return appReply({ ok: true, officer: null });
    return appReply({
      ok: true,
      officer: { name: mine.name, role: mine.role, rank: mine.rank, points: mine.points, officers: ranked.length },
    });
  } catch (e) {
    console.error("[app/marketing/me]", e instanceof Error ? e.message : e);
    return appReply({ ok: false, code: "failed" }, 500);
  }
}
