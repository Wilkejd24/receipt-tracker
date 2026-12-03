import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/api";
import { changePassword } from "@/lib/auth";
import { createSessionToken, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Changes your own password and signs out your other devices. This device stays signed in. */
export async function POST(req: NextRequest) {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const r = await changePassword(me.id, String(b.current ?? ""), String(b.next ?? ""));
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie(await createSessionToken(me.id, r.sv)));
  return res;
}
