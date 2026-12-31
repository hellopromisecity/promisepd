import { NextResponse, type NextRequest } from "next/server";
import { appCaller, appOptions, appPrivateReply } from "@/lib/app-api";
import { appDepositRates } from "@/lib/app-portal";

/** Mobile app: the deposit schemes' profit rates for its calculator, read from
 *  the same settings the dashboard's profit pages use. No rate is fixed inside
 *  the app, so a change of rate here needs no app update.
 *
 *  GET (Authorization: Bearer <member's access token>)
 *    → 200 { ok: true, schemes: [{ key, per_lakh, cycle_days }] }
 *          profit on an amount kept `days` days = amount / 100000 × per_lakh × days / cycle_days
 *    → 401 { ok: false, code: "unauthorized" }
 *    → 500 { ok: false, code: "failed" } */
export const dynamic = "force-dynamic";

export function OPTIONS() {
  return appOptions();
}

export async function GET(request: NextRequest) {
  const caller = await appCaller(request);
  if (caller instanceof NextResponse) return caller;

  try {
    return appPrivateReply({ ok: true, schemes: await appDepositRates(caller.admin) });
  } catch (e) {
    console.error("[app/deposit-rates]", e instanceof Error ? e.message : e);
    return appPrivateReply({ ok: false, code: "failed" }, 500);
  }
}
