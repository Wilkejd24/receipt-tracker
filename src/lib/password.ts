import bcrypt from "bcryptjs";
import crypto from "node:crypto";

/** Accepts either a plain password or a bcrypt hash ($2a/$2b/$2y) in APP_PASSWORD. */
export async function checkPassword(input: string, configured: string): Promise<boolean> {
  if (!configured) return false;
  if (/^\$2[aby]\$/.test(configured)) return bcrypt.compare(input, configured);
  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export const MIN_PASSWORD = 8;

export function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 11);
}

/** Returns a message if the password isn't acceptable, else null. */
export function passwordProblem(pw: string, email?: string | null): string | null {
  if (pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (pw.length > 200) return "That password is too long.";
  if (email && pw.toLowerCase() === email.toLowerCase()) return "The password can't be your email address.";
  return null;
}

// A real hash to compare against when the email is unknown, so timing doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 11);
export async function verifyUserPassword(pw: string, hash: string | null): Promise<boolean> {
  const ok = await bcrypt.compare(pw, hash ?? DUMMY_HASH);
  return hash ? ok : false;
}
