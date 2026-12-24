/** The address the office attendance machine calls (ZKTeco "Cloud Server /
 *  ADMS" push): /iclock/cdata, /iclock/getrequest, /iclock/devicecmd … The
 *  machine cannot be told another path, which is why this lives at the site
 *  root and not under /api. Everything it does is in lib/attendance-machine.ts;
 *  only a machine an admin accepted is listened to. Plain-text answers, as the
 *  machine expects. */

import type { NextRequest } from "next/server";
import { getAdmin } from "@/lib/admin-guard";
import { handleIclock, supabaseStore } from "@/lib/attendance-machine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ path: string[] }> };

const text = (status: number, body: string) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

async function serve(req: NextRequest, ctx: Ctx, method: "GET" | "POST"): Promise<Response> {
  const { path } = await ctx.params;
  const admin = getAdmin();
  if (!admin) return text(503, "ERROR: not configured\n");
  let body = "";
  if (method === "POST") {
    body = await req.text();
    if (body.length > 2_000_000) return text(413, "ERROR: too large\n");
  }
  try {
    const res = await handleIclock(supabaseStore(admin), {
      method,
      path: path[path.length - 1] ?? "",
      query: req.nextUrl.searchParams,
      body,
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    });
    return text(res.status, res.body);
  } catch (e) {
    // an error answer makes the machine keep the data and try again
    console.error("[iclock]", e);
    return text(500, "ERROR\n");
  }
}

export const GET = (req: NextRequest, ctx: Ctx) => serve(req, ctx, "GET");
export const POST = (req: NextRequest, ctx: Ctx) => serve(req, ctx, "POST");
