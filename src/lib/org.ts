import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { DEFAULT_ORG_ID, organizations, users } from "@/db/schema";

/** The organization a user belongs to. Charts of accounts and mileage rates are scoped to it. */
export function orgIdOf(userId: string): string {
  return getDb().select({ o: users.orgId }).from(users).where(eq(users.id, userId)).get()?.o ?? DEFAULT_ORG_ID;
}

export function getOrgName(orgId: string): string {
  return getDb().select({ n: organizations.name }).from(organizations).where(eq(organizations.id, orgId)).get()?.n ?? "My organization";
}
export function renameOrg(orgId: string, name: string): { ok: true } | { error: string } {
  const n = name.trim();
  if (!n) return { error: "Give the organization a name." };
  getDb().update(organizations).set({ name: n.slice(0, 120) }).where(eq(organizations.id, orgId)).run();
  return { ok: true };
}
