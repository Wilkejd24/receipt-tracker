import { jwtVerify, SignJWT } from "jose";

export const COOKIE_NAME = "rt_session";
export const SESSION_DAYS = 365;

function key() {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode(secret);
}

/** `sv` is the user's session version: bumping it in the database signs that person out everywhere. */
export async function createSessionToken(userId: string, sv = 0): Promise<string> {
  return new SignJWT({ sv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
}

export interface SessionClaims { userId: string; sv: number }

export async function verifySessionToken(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload.sub ? { userId: payload.sub, sv: typeof payload.sv === "number" ? payload.sv : 0 } : null;
  } catch {
    return null;
  }
}

/** Secure cookie unless opted out: COOKIE_SECURE "true"/"false" wins, else on in production. */
export function cookieSecure(env: { COOKIE_SECURE?: string; NODE_ENV?: string } = process.env): boolean {
  if (env.COOKIE_SECURE === "true") return true;
  if (env.COOKIE_SECURE === "false") return false;
  return env.NODE_ENV === "production";
}

export function sessionCookie(token: string) {
  return {
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: cookieSecure(),
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}
