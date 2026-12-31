import { NextResponse, type NextRequest } from "next/server";
import { appCaller, appOptions, appReply } from "@/lib/app-api";
import { boardSource, officerForProfile, ownHistory } from "@/lib/marketing-board";

/** Mobile app: a marketing officer's OWN history — what each award was for,
 *  with its income and points, and their totals.  Whose history is decided
 *  from the caller's token alone; the request cannot name another officer.
 *
 *  GET (Authorization: Bearer <member's access token>)
 *    → 200 { ok: true, summary: { referrals, totalSelling, income, points }, entries: [...] }
 *    → 403 { ok: false, code: "not_officer" } */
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
    if (!officer) return appReply({ ok: false, code: "not_officer" }, 403);

    const history = await ownHistory(caller.admin, officer.id);
    return appReply({ ok: true, ...history });
  } catch (e) {
    console.error("[app/marketing/history]", e instanceof Error ? e.message : e);
    return appReply({ ok: false, code: "failed" }, 500);
  }
}
