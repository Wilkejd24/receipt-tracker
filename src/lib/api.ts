import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthUser, type AuthUser } from "./auth";
import { COOKIE_NAME, verifySessionToken } from "./session";

export class AuthError extends Error {
  constructor() { super("Not signed in"); }
}

/** The signed-in user (re-checked against the database: removed, disabled or signed-out users get null). */
export async function currentUser(): Promise<AuthUser | null> {
  const claims = await verifySessionToken((await cookies()).get(COOKIE_NAME)?.value);
  return claims ? getAuthUser(claims.userId, claims.sv) : null;
}

export async function currentUserId(): Promise<string> {
  const u = await currentUser();
  if (!u) throw new AuthError();
  return u.id;
}

/** For admin-only API routes: returns a ready-made 403 response to send back, or null if the caller is an admin. */
export async function denyUnlessAdmin(): Promise<NextResponse | null> {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (u.role !== "admin") return NextResponse.json({ error: "Only an admin can do that." }, { status: 403 });
  return null;
}
