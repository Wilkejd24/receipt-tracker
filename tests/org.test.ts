import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeAll, describe, expect, it, vi } from "vitest";

type Auth = typeof import("@/lib/auth");
let A: Auth;
let admin: import("@/lib/auth").AuthUser;
const PW = "correct horse battery";

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-org-"));
  A = await import("@/lib/auth");
  (await import("@/db")).getDb();
});

describe("first-time setup", () => {
  it("needs setup until the original user claims an email + password", async () => {
    expect(A.needsSetup()).toBe(true);
    expect((await A.setupFirstAdmin({ email: "nope", password: PW })) as { error: string }).toHaveProperty("error");
    expect((await A.setupFirstAdmin({ email: "pastor@example.com", password: "short" })) as { error: string }).toHaveProperty("error");
    const r = await A.setupFirstAdmin({ email: "Pastor@Example.com", password: PW, name: "Pastor J" });
    if ("error" in r) throw new Error(r.error);
    expect(r.user).toMatchObject({ id: "me", role: "admin", email: "pastor@example.com" });
    admin = r.user;
    expect(A.needsSetup()).toBe(false);
    expect(await A.setupFirstAdmin({ email: "x@example.com", password: PW })).toHaveProperty("error"); // can't run twice
  });
});

describe("login", () => {
  it("accepts the right password (any email case) and rejects others", async () => {
    expect(await A.authenticate("PASTOR@example.com", PW)).toMatchObject({ id: "me", role: "admin" });
    expect(await A.authenticate("pastor@example.com", "wrong password!")).toBeNull();
    expect(await A.authenticate("who@example.com", PW)).toBeNull();
  });
  it("sessions die when the password version changes", async () => {
    const u = (await A.authenticate("pastor@example.com", PW))!;
    expect(A.getAuthUser(u.id, u.sv)).not.toBeNull();
    expect(A.getAuthUser(u.id, u.sv + 1)).toBeNull();
    const c = await A.changePassword(u.id, PW, "another long password");
    expect(c).toHaveProperty("sv");
    expect(A.getAuthUser(u.id, u.sv)).toBeNull();
    expect(await A.changePassword(u.id, "bad current pw", "x".repeat(12))).toHaveProperty("error");
    await A.changePassword(u.id, "another long password", PW);
  });
});

describe("invites", () => {
  it("creates a login from a one-time link, once", async () => {
    const inv = A.createInvite(admin, "Helper@Example.com", "user");
    if ("error" in inv) throw new Error(inv.error);
    expect(A.lookupToken(inv.token, "invite")).toMatchObject({ email: "helper@example.com", role: "user" });
    expect(A.lookupToken(inv.token, "reset")).toBeNull(); // wrong kind
    expect(await A.acceptInvite(inv.token, { name: "", password: PW })).toHaveProperty("error");
    const r = await A.acceptInvite(inv.token, { name: "Helper", password: PW });
    if ("error" in r) throw new Error(r.error);
    expect(r.user).toMatchObject({ role: "user", orgId: admin.orgId, email: "helper@example.com" });
    expect(await A.acceptInvite(inv.token, { name: "Again", password: PW })).toHaveProperty("error");
    expect(A.createInvite(admin, "helper@example.com", "user")).toHaveProperty("error"); // already has a login
  });
  it("a newer invite replaces the older one; revoke kills it", () => {
    const a = A.createInvite(admin, "new@example.com", "user");
    const b = A.createInvite(admin, "new@example.com", "admin");
    if ("error" in a || "error" in b) throw new Error("invite failed");
    expect(A.lookupToken(a.token, "invite")).toBeNull();
    expect(A.lookupToken(b.token, "invite")).not.toBeNull();
    A.revokeInvite(admin, b.id);
    expect(A.lookupToken(b.token, "invite")).toBeNull();
  });
  it("rejects expired links", async () => {
    const inv = A.createInvite(admin, "late@example.com", "user");
    if ("error" in inv) throw new Error(inv.error);
    const { getDb } = await import("@/db");
    const { userTokens } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    getDb().update(userTokens).set({ expiresAt: "2000-01-01T00:00:00.000Z" }).where(eq(userTokens.id, inv.id)).run();
    expect(A.lookupToken(inv.token, "invite")).toBeNull();
  });
});

describe("password resets", () => {
  it("lets an admin issue a link that sets a new password and signs the person out", async () => {
    const helper = A.listMembers(admin.orgId).members.find((m) => m.email === "helper@example.com")!;
    const before = (await A.authenticate("helper@example.com", PW))!;
    const rs = A.createReset(admin, helper.id);
    if ("error" in rs) throw new Error(rs.error);
    expect(await A.applyReset(rs.token, "short")).toHaveProperty("error");
    const done = await A.applyReset(rs.token, "brand new password");
    if ("error" in done) throw new Error(done.error);
    expect(A.getAuthUser(helper.id, before.sv)).toBeNull();
    expect(await A.authenticate("helper@example.com", "brand new password")).not.toBeNull();
    expect(await A.authenticate("helper@example.com", PW)).toBeNull();
    expect(await A.applyReset(rs.token, "yet another password")).toHaveProperty("error"); // one use
  });
  it("won't reset someone in another organization", async () => {
    const { getDb } = await import("@/db");
    const { organizations, users } = await import("@/db/schema");
    getDb().insert(organizations).values({ id: "other", name: "Other" }).run();
    getDb().insert(users).values({ id: "x1", orgId: "other", email: "x1@other.org", passwordHash: "h", role: "user" }).run();
    expect(A.createReset(admin, "x1")).toHaveProperty("error");
  });
});

describe("owner recovery", () => {
  it("sets a new password for an admin, signs out old sessions, and refuses non-admins and strangers", async () => {
    const before = (await A.authenticate("pastor@example.com", PW))!;
    expect(await A.recoverAdmin("pastor@example.com", "short")).toHaveProperty("error");
    expect(await A.recoverAdmin("helper@example.com", "new recovery pw 1")).toHaveProperty("error"); // a regular user
    const nobody = (await A.recoverAdmin("nobody@example.com", "new recovery pw 1")) as { error: string };
    expect(nobody.error).toMatch(/p•••@example\.com/); // reminds the owner which admin email exists
    const r = await A.recoverAdmin("PASTOR@example.com", "new recovery pw 1");
    if ("error" in r) throw new Error(r.error);
    expect(A.getAuthUser(before.id, before.sv)).toBeNull();
    expect(await A.authenticate("pastor@example.com", PW)).toBeNull();
    expect(await A.authenticate("pastor@example.com", "new recovery pw 1")).not.toBeNull();
    await A.recoverAdmin("pastor@example.com", PW); // put it back for later tests
  });
});

describe("members and the last-admin guard", () => {
  it("keeps at least one active admin and blocks self-disable", () => {
    expect(A.updateMember(admin, admin.id, { role: "user" })).toEqual({ error: "There must be at least one admin." });
    expect(A.updateMember(admin, admin.id, { disabled: true })).toHaveProperty("error");
    const helper = A.listMembers(admin.orgId).members.find((m) => m.email === "helper@example.com")!;
    expect(A.updateMember(admin, helper.id, { role: "admin" })).toEqual({ ok: true });
    expect(A.updateMember(admin, helper.id, { role: "user" })).toEqual({ ok: true });
  });
  it("logs one security line per real role change and none otherwise (CAP-4g)", () => {
    const helper = A.listMembers(admin.orgId).members.find((m) => m.email === "helper@example.com")!;
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    A.updateMember(admin, helper.id, { role: "user" }); // already a user: no change
    A.updateMember(admin, admin.id, { role: "user" }); // refused: last admin
    expect(spy).not.toHaveBeenCalled();
    A.updateMember(admin, helper.id, { role: "admin" });
    expect(spy.mock.calls.map((c) => c.join(" "))).toEqual([`[security] role_changed actor=${admin.id} target=${helper.id} from=user to=admin`]);
    spy.mockRestore();
    A.updateMember(admin, helper.id, { role: "user" });
  });
  it("disabling someone signs them out and blocks login; enabling restores it", async () => {
    const helper = A.listMembers(admin.orgId).members.find((m) => m.email === "helper@example.com")!;
    const u = (await A.authenticate("helper@example.com", "brand new password"))!;
    expect(A.updateMember(admin, helper.id, { disabled: true })).toEqual({ ok: true });
    expect(A.getAuthUser(u.id, u.sv)).toBeNull();
    expect(await A.authenticate("helper@example.com", "brand new password")).toBeNull();
    A.updateMember(admin, helper.id, { disabled: false });
    expect(await A.authenticate("helper@example.com", "brand new password")).not.toBeNull();
  });
});

describe("organization scoping", () => {
  it("keeps charts of accounts and mileage rates separate per organization", async () => {
    const acc = await import("@/lib/accounts");
    const mil = await import("@/lib/mileage");
    expect(acc.createAccount("me", "5100", "Mine", null, 2026)).toHaveProperty("id");
    expect(acc.listAccounts("x1", true).map((a) => a.number)).not.toContain("5100");
    expect(acc.createAccount("x1", "5100", "Theirs", null, 2026)).toHaveProperty("id"); // same number, other org: allowed
    expect(mil.saveRate("me", { from: "2026-01-01", to: null, rate: "0.70" })).toHaveProperty("id");
    expect(mil.listRates("x1")).toEqual([]);
    expect(mil.saveRate("x1", { from: "2026-01-01", to: null, rate: "0.65" })).toHaveProperty("id"); // no overlap clash across orgs
  });
});

describe("upgrading an existing single-user database", () => {
  it("keeps all data and makes the original user the admin of the default organization", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-old-"));
    // Build a migrations folder that stops before 0006, like the database a deployed app has today.
    const old = path.join(dir, "old-migrations");
    fs.cpSync("./drizzle", old, { recursive: true });
    const j = JSON.parse(fs.readFileSync(path.join(old, "meta/_journal.json"), "utf8"));
    const cut = j.entries.findIndex((e: { tag: string }) => e.tag === "0006_organizations_and_logins");
    expect(cut).toBeGreaterThan(0);
    const removed = j.entries.splice(cut); // 0006 and everything after it
    fs.writeFileSync(path.join(old, "meta/_journal.json"), JSON.stringify(j));
    for (const e of removed) fs.rmSync(path.join(old, `${e.tag}.sql`));

    const file = path.join(dir, "app.db");
    const raw = new Database(file);
    raw.pragma("foreign_keys = ON");
    migrate(drizzle(raw), { migrationsFolder: old });
    raw.exec(`
      INSERT INTO users (id, name) VALUES ('me', 'Old Me');
      INSERT INTO settings (user_id, mileage_rate_checked_at, mileage_check_months) VALUES ('me', '2026-11-01', 3);
      INSERT INTO accounts (id, user_id, number, name, chart_year) VALUES ('a1','me','5603','Hospitality',2026);
      INSERT INTO mileage_rates (id, user_id, effective_from, rate_x10000) VALUES ('r1','me','2026-01-01',7250);
      INSERT INTO expenses (id, user_id, name) VALUES ('e1','me','Lunch');
    `);
    raw.close();

    const { openDb } = await import("@/db");
    const { db, sqlite } = openDb(file);
    const one = (sql: string) => sqlite.prepare(sql).get() as Record<string, unknown>;
    expect(one("SELECT role, org_id, email FROM users WHERE id='me'")).toMatchObject({ role: "admin", org_id: "default-org", email: null });
    expect(one("SELECT org_id FROM accounts WHERE id='a1'")).toMatchObject({ org_id: "default-org" });
    expect(one("SELECT org_id FROM mileage_rates WHERE id='r1'")).toMatchObject({ org_id: "default-org" });
    expect(one("SELECT mileage_rate_checked_at AS d, mileage_check_months AS m FROM organizations WHERE id='default-org'")).toEqual({ d: "2026-11-01", m: 3 });
    expect(one("SELECT count(*) AS n FROM expenses WHERE user_id='me'")).toEqual({ n: 1 });
    expect(one("PRAGMA foreign_key_check")).toBeUndefined();
    void db;
    sqlite.close();
  });
});
