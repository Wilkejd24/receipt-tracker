import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { DEFAULT_ORG_ID, organizations, users } from "@/db/schema";
import { round5 } from "./places";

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

export interface ChurchPlace { label: string; lat: number; lon: number }
/** The organization's saved place "Church", shared with every member, or null until an admin sets it. */
export function getChurch(orgId: string): ChurchPlace | null {
  const r = getDb().select({ label: organizations.churchLabel, lat: organizations.churchLat, lon: organizations.churchLon })
    .from(organizations).where(eq(organizations.id, orgId)).get();
  return r && r.label && r.lat !== null && r.lon !== null ? { label: r.label, lat: r.lat, lon: r.lon } : null;
}

/** Sets the organization's saved place "Church" (admins only, checked by the route). Coordinates are rounded to 5 decimals. */
export function setChurch(orgId: string, place: { label: string; lat: number; lon: number }): ChurchPlace {
  const church = { label: place.label.trim().slice(0, 200), lat: round5(place.lat), lon: round5(place.lon) };
  getDb().update(organizations).set({ churchLabel: church.label, churchLat: church.lat, churchLon: church.lon }).where(eq(organizations.id, orgId)).run();
  return church;
}
