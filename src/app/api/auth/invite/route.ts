import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { acceptInvite } from "@/lib/auth";
import { clearFailures, clientIp, takeAttempts } from "@/lib/ratelimit";
import { createSessionToken, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const db = getDb();
  if (!takeAttempts(db, [`link:${ip}`])) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as { token?: string; name?: string; password?: string };
  const r = await acceptInvite(body.token ?? "", { name: body.name ?? "", password: body.password ?? "" });
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  clearFailures(db, `link:${ip}`);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(await createSessionToken(r.user.id, r.user.sv)));
  return res;
}
