import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({
  currentUserId: async () => "me",
  denyUnlessAdmin: async () => null,
}));

const post = (url: string, body: unknown, ip: string, headers: Record<string, string> = {}) =>
  new Request(`http://x${url}`, { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": ip, ...headers } }) as never;

function capture() {
  const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
  let out: string[] = [];
  return {
    lines: () => out,
    done: () => {
      out = spy.mock.calls.map((c) => c.join(" "));
      spy.mockRestore();
    },
  };
}

beforeAll(async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-abuse-"));
  process.env.APP_PASSWORD = "setup-code";
  process.env.SESSION_SECRET = "x".repeat(40);
  (await import("@/db")).getDb();
});

describe("POST /api/auth/login", () => {
  it("logs each failed sign-in once and lets at most the limit through a parallel burst (CAP-4a, 4e)", async () => {
    const { POST } = await import("@/app/api/auth/login/route");
    const { MAX_ATTEMPTS } = await import("@/lib/ratelimit");
    const log = capture();
    const res = await Promise.all(Array.from({ length: 20 }, () => POST(post("/api/auth/login", { email: "Who@Example.com", password: "nope" }, "203.0.113.5"))));
    log.done();
    expect(res.filter((r) => r.status === 401)).toHaveLength(MAX_ATTEMPTS);
    expect(res.filter((r) => r.status === 429)).toHaveLength(20 - MAX_ATTEMPTS);
    expect(log.lines()).toEqual(Array(MAX_ATTEMPTS).fill("[security] login_failed ip=203.0.113.5 email=Who@Example.com"));
  });
});

describe("POST /api/auth/setup", () => {
  it("doesn't count form mistakes once the setup code was right, then recover logs its outcomes (CAP-4f)", async () => {
    const { POST } = await import("@/app/api/auth/setup/route");
    const { MAX_ATTEMPTS } = await import("@/lib/ratelimit");
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) {
      const r = await POST(post("/api/auth/setup", { code: "setup-code", email: "pastor@example.com", password: "short" }, "192.0.2.50"));
      expect(r.status).toBe(400);
    }
    const ok = await POST(post("/api/auth/setup", { code: "setup-code", email: "pastor@example.com", password: "correct horse battery" }, "192.0.2.50"));
    expect(ok.status).toBe(200);

    const { POST: recover } = await import("@/app/api/auth/recover/route");
    const log = capture();
    const r = await recover(post("/api/auth/recover", { code: "setup-code", email: "pastor@example.com", password: "another good password" }, "198.51.100.8"));
    log.done();
    expect(r.status).toBe(200);
    expect(log.lines()).toEqual(["[security] recover_ok ip=198.51.100.8"]);
  });
});

describe("POST /api/auth/recover", () => {
  it("logs a failed attempt without the code (CAP-4f)", async () => {
    const { POST } = await import("@/app/api/auth/recover/route");
    const log = capture();
    const r = await POST(post("/api/auth/recover", { code: "guess-123", email: "a@b.c", password: "x" }, "198.51.100.7"));
    log.done();
    expect(r.status).toBe(401);
    expect(log.lines()).toEqual(["[security] recover_failed ip=198.51.100.7"]);
  });
});

describe("POST /api/share", () => {
  it("counts bad keys per address, so one caller can't lock out another (CAP-4c)", async () => {
    const { POST } = await import("@/app/api/share/route");
    const { SHARE_IP_MAX } = await import("@/lib/ratelimit");
    const bad = (ip: string) => POST(post("/api/share", {}, ip, { authorization: "Bearer rt_junk" }));
    for (let i = 0; i < SHARE_IP_MAX; i++) expect((await bad("192.0.2.1")).status).toBe(401);
    expect((await bad("192.0.2.1")).status).toBe(429);
    expect((await bad("192.0.2.2")).status).toBe(401);
  });
});

describe("GET /api/backup", () => {
  it("logs one line for each download (CAP-4h)", async () => {
    const { GET } = await import("@/app/api/backup/route");
    const log = capture();
    const r = await GET();
    log.done();
    expect(r.status).toBe(200);
    expect(log.lines()).toEqual(["[security] backup_download user=me"]);
    await r.arrayBuffer();
  });
});
