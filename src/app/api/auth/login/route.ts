import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { authenticate, normalizeEmail } from "@/lib/auth";
import { clearFailures, isLimited, recordFailure } from "@/lib/ratelimit";
import { createSessionToken, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = normalizeEmail(body.email);
  // Limit by network address and by the email being guessed, so neither many guesses at one account
  // nor many accounts from one place gets through.
  const keys = [`ip:${ip}`, ...(email ? [`email:${email}`] : [])];
  const db = getDb();
  if (keys.some((k) => isLimited(db, k))) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });

  const user = await authenticate(body.email, body.password ?? "");
  if (!user) {
    keys.forEach((k) => recordFailure(db, k));
    return NextResponse.json({ error: "That email and password don't match." }, { status: 401 });
  }
  keys.forEach((k) => clearFailures(db, k));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(await createSessionToken(user.id, user.sv)));
  return res;
}
