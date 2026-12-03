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
