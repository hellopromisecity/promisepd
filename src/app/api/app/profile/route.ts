import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { appCaller, appOptions, appPrivateReply } from "@/lib/app-api";
import { appSaveProfile } from "@/lib/app-portal";

/** Mobile app: the signed-in member changes their own name and email.
 *
 *  A member cannot write their profile row directly (migration 0037), so the
 *  app posts here and this runs the same check and the same write as the
 *  website's account page. Only the name and the email of the caller's own
 *  account can change: the role, the login number and every other column are
 *  out of reach, whatever the body holds.
 *
 *  POST (Authorization: Bearer <member's access token>) { name, email }
 *    → 200 { ok: true, profile: { name, email } }     email "" clears it
 *    → 400 { ok: false, code: "invalid" | "name" | "email" }
 *    → 401 { ok: false, code: "unauthorized" }
 *    → 500 { ok: false, code: "failed" } */
export const dynamic = "force-dynamic";

/** Longest value accepted per field: anything longer is not a real form. */
const MAX_LENGTH = { name: 120, email: 254 };

/** A string field within its length limit, "" when absent, or null when the
 *  value is the wrong type or too long. */
function field(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.length > max) return null;
  return value;
}

export function OPTIONS() {
  return appOptions();
}

export async function POST(request: NextRequest) {
  const caller = await appCaller(request);
  if (caller instanceof NextResponse) return caller;

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return appPrivateReply({ ok: false, code: "invalid" }, 400);
  }
  const name = field(body.name, MAX_LENGTH.name);
  const email = field(body.email, MAX_LENGTH.email);
  if (name === null || email === null) return appPrivateReply({ ok: false, code: "invalid" }, 400);

  try {
    const result = await appSaveProfile(caller.admin, caller.userId, { name, email });
    if (!result.ok) return appPrivateReply({ ok: false, code: result.code }, result.code === "failed" ? 500 : 400);
    revalidatePath("/account");
    revalidatePath("/en/account");
    return appPrivateReply({ ok: true, profile: { name: result.name, email: result.email } });
  } catch (e) {
    console.error("[app/profile]", e instanceof Error ? e.message : e);
    return appPrivateReply({ ok: false, code: "failed" }, 500);
  }
}
