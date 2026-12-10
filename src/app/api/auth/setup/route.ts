import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { needsSetup, setupFirstAdmin } from "@/lib/auth";
import { checkPassword } from "@/lib/password";
import { clearFailures, clientIp, takeAttempts } from "@/lib/ratelimit";
import { createSessionToken, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Creates the first admin and claims the existing data. To stop a stranger who finds the address first,
 * it needs the server's APP_PASSWORD as a setup code. Without one it only works on a private (non-hosted) install.
 */
export async function POST(req: NextRequest) {
  if (!needsSetup()) return NextResponse.json({ error: "Setup is already done. Sign in instead." }, { status: 409 });
  const ip = clientIp(req.headers);
  const db = getDb();
  if (!takeAttempts(db, [`setup:${ip}`])) return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { code?: string; email?: string; password?: string; name?: string };
  const configured = process.env.APP_PASSWORD ?? "";
  if (configured) {
    if (!(await checkPassword(body.code ?? "", configured))) {
      return NextResponse.json({ error: "That setup code isn't right. It's the APP_PASSWORD you set on the server." }, { status: 401 });
    }
  } else if (process.env.RAILWAY_ENVIRONMENT || process.env.FLY_APP_NAME || process.env.RENDER) {
    return NextResponse.json({ error: "Set an APP_PASSWORD variable on the server first. It's used as the setup code." }, { status: 503 });
  }

  // The code was right (or none is needed), so there is nothing left to guess: form mistakes below don't count.
  clearFailures(db, `setup:${ip}`);
  const r = await setupFirstAdmin({ email: body.email, password: body.password ?? "", name: body.name });
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(await createSessionToken(r.user.id, r.user.sv)));
  return res;
}
