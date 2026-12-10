import crypto from "node:crypto";
import { and, asc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { settings, userTokens, users } from "@/db/schema";
import { securityLog } from "./security-log";
import { hashPassword, passwordProblem, verifyUserPassword } from "./password";

export type Role = "admin" | "user";
export interface AuthUser { id: string; orgId: string; role: Role; email: string; name: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const INVITE_DAYS = 7;
export const RESET_HOURS = 24;

export function normalizeEmail(e: unknown): string | null {
  const s = String(e ?? "").trim().toLowerCase();
  return s.length <= 200 && EMAIL.test(s) ? s : null;
}

const uid = () => crypto.randomUUID();
const hashToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");
const nowIso = () => new Date().toISOString();

// ---------- setup (first admin) ----------

/** True until someone has an email + password. The original single user is then claimed as the first admin. */
export function needsSetup(): boolean {
  return !getDb().select({ id: users.id }).from(users).where(sql`${users.email} is not null`).get();
}

export async function setupFirstAdmin(input: { email: unknown; password: string; name?: string }): Promise<{ user: AuthUser & { sv: number } } | { error: string }> {
  if (!needsSetup()) return { error: "Setup is already done." };
  const email = normalizeEmail(input.email);
  if (!email) return { error: "Enter a valid email address." };
  const problem = passwordProblem(input.password, email);
  if (problem) return { error: problem };
  const db = getDb();
  const hash = await hashPassword(input.password);
  // Claim the original user so every existing receipt, trip and account stays theirs.
  const legacy = db.select().from(users).where(isNull(users.email)).orderBy(asc(users.createdAt)).get();
  if (!legacy) return { error: "No account to set up." };
  db.update(users).set({ email, passwordHash: hash, role: "admin", name: input.name?.trim() ?? legacy.name, sessionVersion: legacy.sessionVersion + 1 }).where(eq(users.id, legacy.id)).run();
  const sv = legacy.sessionVersion + 1;
  if (input.name?.trim()) {
    db.insert(settings).values({ userId: legacy.id, displayName: input.name.trim() }).onConflictDoUpdate({ target: settings.userId, set: { displayName: input.name.trim() } }).run();
  }
  return { user: { id: legacy.id, orgId: legacy.orgId, role: "admin", email, name: input.name?.trim() ?? legacy.name, sv } };
}

// ---------- login / sessions ----------

export async function authenticate(emailIn: unknown, password: string): Promise<(AuthUser & { sv: number }) | null> {
  const email = normalizeEmail(emailIn);
  const row = email ? getDb().select().from(users).where(eq(users.email, email)).get() : undefined;
  const ok = await verifyUserPassword(password, row?.passwordHash ?? null);
  if (!row || !ok || row.disabledAt || !row.email) return null;
  return { id: row.id, orgId: row.orgId, role: row.role as Role, email: row.email, name: row.name, sv: row.sessionVersion };
}

/** The signed-in user for a valid session, or null if they were removed, disabled, or their password changed. */
export function getAuthUser(userId: string, sv: number): AuthUser | null {
  const row = getDb().select().from(users).where(eq(users.id, userId)).get();
  if (!row || row.disabledAt || !row.email || row.sessionVersion !== sv) return null;
  return { id: row.id, orgId: row.orgId, role: row.role as Role, email: row.email, name: row.name };
}

export async function changePassword(userId: string, current: string, next: string): Promise<{ sv: number } | { error: string }> {
  const row = getDb().select().from(users).where(eq(users.id, userId)).get();
  if (!row?.email) return { error: "Account not found." };
  if (!(await verifyUserPassword(current, row.passwordHash))) return { error: "Your current password isn't right." };
  const problem = passwordProblem(next, row.email);
  if (problem) return { error: problem };
  const sv = row.sessionVersion + 1;
  getDb().update(users).set({ passwordHash: await hashPassword(next), sessionVersion: sv }).where(eq(users.id, userId)).run();
  return { sv };
}

// ---------- owner recovery ----------

const mask = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, "$1•••$2");

/** Active admins' emails with the middle hidden ("p•••@gmail.com"), to jog the owner's memory. */
export function maskedAdminEmails(): string[] {
  return getDb().select({ email: users.email }).from(users).where(and(eq(users.role, "admin"), isNull(users.disabledAt), sql`${users.email} is not null`)).all()
    .map((r) => mask(r.email!));
}

/**
 * Lets whoever controls the server (and so knows APP_PASSWORD, checked by the caller) set a new
 * password for an admin login. Signs that admin out everywhere else. Only admins can be recovered this way.
 */
export async function recoverAdmin(emailIn: unknown, password: string): Promise<{ user: AuthUser & { sv: number } } | { error: string }> {
  const email = normalizeEmail(emailIn);
  const db = getDb();
  const u = email ? db.select().from(users).where(eq(users.email, email)).get() : undefined;
  if (!u || u.role !== "admin" || u.disabledAt || !u.email) return { error: `No admin login with that email. Admin logins here: ${maskedAdminEmails().join(", ") || "none"}.` };
  const problem = passwordProblem(password, u.email);
  if (problem) return { error: problem };
  const sv = u.sessionVersion + 1;
  db.update(users).set({ passwordHash: await hashPassword(password), sessionVersion: sv }).where(eq(users.id, u.id)).run();
  return { user: { id: u.id, orgId: u.orgId, role: "admin", email: u.email, name: u.name, sv } };
}

// ---------- one-time links (invites and resets) ----------

function issue(row: { orgId: string; kind: "invite" | "reset"; email?: string | null; role?: Role; userId?: string | null; createdBy: string; expiresAt: Date }) {
  const raw = crypto.randomBytes(32).toString("base64url");
  const id = uid();
  getDb().insert(userTokens).values({
    id, orgId: row.orgId, kind: row.kind, email: row.email ?? null, role: row.role ?? "user", userId: row.userId ?? null,
    tokenHash: hashToken(raw), createdBy: row.createdBy, expiresAt: row.expiresAt.toISOString(),
  }).run();
  return { id, token: raw, expiresAt: row.expiresAt.toISOString() };
}

export function createInvite(admin: AuthUser, emailIn: unknown, role: Role) {
  const email = normalizeEmail(emailIn);
  if (!email) return { error: "Enter a valid email address." } as const;
  if (role !== "admin" && role !== "user") return { error: "Choose a role." } as const;
  const db = getDb();
  if (db.select({ id: users.id }).from(users).where(eq(users.email, email)).get()) return { error: "Someone with that email already has a login." } as const;
  // a newer invite for the same person replaces the older one
  db.update(userTokens).set({ usedAt: nowIso() }).where(and(eq(userTokens.orgId, admin.orgId), eq(userTokens.kind, "invite"), eq(userTokens.email, email), isNull(userTokens.usedAt))).run();
  return { ok: true, ...issue({ orgId: admin.orgId, kind: "invite", email, role, createdBy: admin.id, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) }) } as const;
}

export function createReset(admin: AuthUser, targetUserId: string) {
  const target = getDb().select().from(users).where(and(eq(users.id, targetUserId), eq(users.orgId, admin.orgId))).get();
  if (!target?.email) return { error: "That person has no login to reset." } as const;
  getDb().update(userTokens).set({ usedAt: nowIso() }).where(and(eq(userTokens.userId, target.id), eq(userTokens.kind, "reset"), isNull(userTokens.usedAt))).run();
  return { ok: true, email: target.email, ...issue({ orgId: admin.orgId, kind: "reset", userId: target.id, createdBy: admin.id, expiresAt: new Date(Date.now() + RESET_HOURS * 3_600_000) }) } as const;
}

export function lookupToken(raw: string, kind: "invite" | "reset") {
  const row = getDb().select().from(userTokens)
    .where(and(eq(userTokens.tokenHash, hashToken(raw)), eq(userTokens.kind, kind), isNull(userTokens.usedAt), gt(userTokens.expiresAt, nowIso()))).get();
  if (!row) return null;
  if (kind === "reset") {
    const u = row.userId ? getDb().select({ email: users.email }).from(users).where(eq(users.id, row.userId)).get() : undefined;
    return { ...row, email: u?.email ?? null };
  }
  return row;
}

export async function acceptInvite(raw: string, input: { name: string; password: string }): Promise<{ user: AuthUser & { sv: number } } | { error: string }> {
  const t = lookupToken(raw, "invite");
  if (!t || !t.email) return { error: "This invite link has expired or was already used. Ask your admin for a new one." };
  const name = input.name.trim();
  if (!name) return { error: "Enter your name." };
  const problem = passwordProblem(input.password, t.email);
  if (problem) return { error: problem };
  const db = getDb();
  if (db.select({ id: users.id }).from(users).where(eq(users.email, t.email)).get()) return { error: "That email already has a login." };
  const hash = await hashPassword(input.password);
  const id = uid();
  db.transaction((tx) => {
    tx.insert(users).values({ id, orgId: t.orgId, name, email: t.email, passwordHash: hash, role: t.role }).run();
    tx.insert(settings).values({ userId: id, displayName: name }).run();
    tx.update(userTokens).set({ usedAt: nowIso() }).where(eq(userTokens.id, t.id)).run();
  });
  return { user: { id, orgId: t.orgId, role: t.role as Role, email: t.email, name, sv: 0 } };
}

export async function applyReset(raw: string, password: string): Promise<{ user: AuthUser & { sv: number } } | { error: string }> {
  const t = lookupToken(raw, "reset");
  if (!t?.userId) return { error: "This reset link has expired or was already used. Ask your admin for a new one." };
  const db = getDb();
  const u = db.select().from(users).where(eq(users.id, t.userId)).get();
  if (!u?.email || u.disabledAt) return { error: "This account can't be reset." };
  const problem = passwordProblem(password, u.email);
  if (problem) return { error: problem };
  const sv = u.sessionVersion + 1;
  const hash = await hashPassword(password);
  db.transaction((tx) => {
    tx.update(users).set({ passwordHash: hash, sessionVersion: sv }).where(eq(users.id, u.id)).run();
    tx.update(userTokens).set({ usedAt: nowIso() }).where(and(eq(userTokens.userId, u.id), eq(userTokens.kind, "reset"), isNull(userTokens.usedAt))).run();
  });
  return { user: { id: u.id, orgId: u.orgId, role: u.role as Role, email: u.email, name: u.name, sv } };
}

// ---------- members ----------

export function listMembers(orgId: string) {
  const db = getDb();
  const members = db.select({ id: users.id, name: users.name, email: users.email, role: users.role, disabledAt: users.disabledAt, createdAt: users.createdAt })
    .from(users).where(and(eq(users.orgId, orgId), sql`${users.email} is not null`)).orderBy(asc(users.createdAt)).all();
  const invites = db.select({ id: userTokens.id, email: userTokens.email, role: userTokens.role, expiresAt: userTokens.expiresAt })
    .from(userTokens).where(and(eq(userTokens.orgId, orgId), eq(userTokens.kind, "invite"), isNull(userTokens.usedAt), gt(userTokens.expiresAt, nowIso()))).orderBy(asc(userTokens.createdAt)).all();
  return { members, invites };
}

export function revokeInvite(admin: AuthUser, id: string) {
  getDb().update(userTokens).set({ usedAt: nowIso() }).where(and(eq(userTokens.id, id), eq(userTokens.orgId, admin.orgId), eq(userTokens.kind, "invite"))).run();
}

function activeAdminCount(orgId: string, excluding?: string): number {
  const conds = [eq(users.orgId, orgId), eq(users.role, "admin"), isNull(users.disabledAt), sql`${users.email} is not null`];
  if (excluding) conds.push(ne(users.id, excluding));
  return getDb().select({ n: sql<number>`count(*)` }).from(users).where(and(...conds)).get()?.n ?? 0;
}

/** Change someone's role or turn their login on/off. There must always be at least one active admin. */
export function updateMember(admin: AuthUser, targetId: string, patch: { role?: Role; disabled?: boolean }): { ok: true } | { error: string } {
  const db = getDb();
  const t = db.select().from(users).where(and(eq(users.id, targetId), eq(users.orgId, admin.orgId))).get();
  if (!t?.email) return { error: "Member not found." };
  const set: Partial<typeof users.$inferInsert> = {};
  if (patch.role !== undefined) {
    if (patch.role !== "admin" && patch.role !== "user") return { error: "Choose a role." };
    if (t.role === "admin" && patch.role === "user" && !t.disabledAt && activeAdminCount(admin.orgId, t.id) === 0) return { error: "There must be at least one admin." };
    set.role = patch.role;
  }
  if (patch.disabled !== undefined) {
    if (patch.disabled) {
      if (t.id === admin.id) return { error: "You can't turn off your own login." };
      if (t.role === "admin" && activeAdminCount(admin.orgId, t.id) === 0) return { error: "There must be at least one admin." };
      set.disabledAt = nowIso();
      set.sessionVersion = t.sessionVersion + 1; // signs them out everywhere
    } else {
      set.disabledAt = null;
    }
  }
  if (Object.keys(set).length) db.update(users).set(set).where(eq(users.id, t.id)).run();
  if (set.role && set.role !== t.role) securityLog("role_changed", { actor: admin.id, target: t.id, from: t.role, to: set.role });
  return { ok: true };
}
