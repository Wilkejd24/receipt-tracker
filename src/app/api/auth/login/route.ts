import { NextResponse, type NextRequest } from "next/server";
import { getDb, DEFAULT_USER_ID } from "@/db";
import { checkPassword } from "@/lib/password";
import { clearFailures, isLimited, recordFailure } from "@/lib/ratelimit";
import { COOKIE_NAME, SESSION_DAYS, createSessionToken } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const configured = process.env.APP_PASSWORD ?? "";
  if (!configured) return NextResponse.json({ ok: true });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const db = getDb();
  if (isLimited(db, ip)) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as { password?: string };
  if (!(await checkPassword(body.password ?? "", configured))) {
    recordFailure(db, ip);
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }
  clearFailures(db, ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, await createSessionToken(DEFAULT_USER_ID), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return res;
}
