import { NextResponse, type NextRequest } from "next/server";
import { appCaller, appOptions, appPrivateReply } from "@/lib/app-api";
import { appPortal } from "@/lib/app-portal";

/** Mobile app: the signed-in member's own account, exactly as the website's
 *  account page builds it. The app draws these figures as they are and works
 *  out none of its own.
 *
 *  GET (Authorization: Bearer <member's access token>)
 *    → 200 { ok: true, portal: null }      the login has no customer account
 *    → 200 { ok: true, portal: { uid, fid, full_name, is_active, is_verified,
 *            balance: { total_balance, total_investment, total_profit, total_withdrawn },
 *            totals: { price, paid, due },     real-estate holdings only; price and due
 *                                              null when no holding has a selling price
 *            myProjects: [{ project_id, project_name, status, invested, profit, withdrawn,
 *                           balance, is_deposit, goal, progress, start_date, end_date, own_dates,
 *                           price, paid, due }],     the project page's T. Selling Price,
 *                                                    T. Paid (net of returned money) and
 *                                                    T. Due; all three null on a deposit
 *                                                    scheme, which shows its balance
 *            allProjects: [{ project_id, project_name, status, address, details,
 *                            share_price, progress, start_date, end_date }],
 *            transactions: [{ transaction_id, type, operator, amount, date, project_id,
 *                             project_name, rashid_number, description }] } }
 *    → 401 { ok: false, code: "unauthorized" }
 *    → 500 { ok: false, code: "failed" }    a read failed: show "try again",
 *                                           keep the last figures, never ৳0 */
export const dynamic = "force-dynamic";

export function OPTIONS() {
  return appOptions();
}

export async function GET(request: NextRequest) {
  const caller = await appCaller(request);
  if (caller instanceof NextResponse) return caller;

  try {
    const portal = await appPortal(caller.admin, caller.userId);
    return appPrivateReply({ ok: true, portal });
  } catch (e) {
    console.error("[app/portal]", e instanceof Error ? e.message : e);
    return appPrivateReply({ ok: false, code: "failed" }, 500);
  }
}
