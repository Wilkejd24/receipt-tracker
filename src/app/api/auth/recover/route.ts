import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { recoverAdmin } from "@/lib/auth";
import { checkPassword } from "@/lib/password";
import { clearFailures, isLimited, recordFailure } from "@/lib/ratelimit";
import { createSessionToken, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * For the owner who is locked out with no other admin to issue a reset link: the server's APP_PASSWORD
 * (the same code used for first-time setup) lets them choose a new password for an admin login.
 * Has its own attempt limit, separate from sign-in.
 */
export async function POST(req: NextRequest) {
  const configured = process.env.APP_PASSWORD ?? "";
  if (!configured) return NextResponse.json({ error: "Recovery needs an APP_PASSWORD variable set on the server." }, { status: 503 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = `recover:${ip}`;
  const db = getDb();
  if (isLimited(db, key)) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as { code?: string; email?: string; password?: string };
  if (!(await checkPassword(body.code ?? "", configured))) {
    recordFailure(db, key);
    return NextResponse.json({ error: "That code isn't right. It's the APP_PASSWORD variable on the server." }, { status: 401 });
  }
  const r = await recoverAdmin(body.email, body.password ?? "");
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  clearFailures(db, key);
  // Also lift any sign-in lockout for this person so they can use the new password straight away.
  clearFailures(db, `email:${r.user.email}`);
  clearFailures(db, `ip:${ip}`);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(await createSessionToken(r.user.id, r.user.sv)));
  return res;
}
