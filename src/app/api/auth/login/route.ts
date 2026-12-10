import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { authenticate, normalizeEmail } from "@/lib/auth";
import { clearFailures, clientIp, takeAttempts } from "@/lib/ratelimit";
import { securityLog } from "@/lib/security-log";
import { createSessionToken, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = normalizeEmail(body.email);
  // Limit by network address and by the email being guessed, so neither many guesses at one account
  // nor many accounts from one place gets through.
  const keys = [`ip:${ip}`, ...(email ? [`email:${email}`] : [])];
  const db = getDb();
  if (!takeAttempts(db, keys)) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });

  const user = await authenticate(body.email, body.password ?? "");
  if (!user) {
    securityLog("login_failed", { ip, email: String(body.email ?? "").trim() });
    return NextResponse.json({ error: "That email and password don't match." }, { status: 401 });
  }
  keys.forEach((k) => clearFailures(db, k));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(await createSessionToken(user.id, user.sv)));
  return res;
}
