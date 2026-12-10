import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

let signedIn: string | null = "me";
vi.mock("@/lib/api", () => {
  class AuthError extends Error {}
  return {
    AuthError,
    currentUserId: async () => {
      if (!signedIn) throw new AuthError("Not signed in");
      return signedIn;
    },
  };
});

describe("cookieSecure", () => {
  it("defaults to on in production, off elsewhere, and COOKIE_SECURE wins", async () => {
    const { cookieSecure } = await import("@/lib/session");
    expect(cookieSecure({ NODE_ENV: "production" })).toBe(true);
    expect(cookieSecure({ NODE_ENV: "production", COOKIE_SECURE: "false" })).toBe(false);
    expect(cookieSecure({ NODE_ENV: "development" })).toBe(false);
    expect(cookieSecure({})).toBe(false);
    expect(cookieSecure({ NODE_ENV: "development", COOKIE_SECURE: "true" })).toBe(true);
  });
});

describe("security headers", () => {
  it("are sent for every path, with a report-only CSP", async () => {
    const cfg = (await import(/* @vite-ignore */ "../next.config.mjs" as string)).default as { headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> };
    const all = (await cfg.headers()).find((h) => h.source === "/:path*")!;
    const get = (k: string) => all.headers.find((h) => h.key === k)?.value ?? "";
    expect(get("X-Frame-Options")).toBe("DENY");
    expect(get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(get("Strict-Transport-Security")).toMatch(/^max-age=\d+$/);
    expect(get("Content-Security-Policy-Report-Only")).toContain("frame-ancestors 'none'");
    expect(all.headers.some((h) => h.key === "Content-Security-Policy")).toBe(false);
  });
});

describe("POST /api/export/mark-submitted", () => {
  let db: ReturnType<typeof import("@/db").getDb>;
  const status = (id: string) => db.select().from(S.expenses).all().find((e) => e.id === id)!.status;
  let S: typeof import("@/db/schema");
  let POST: typeof import("@/app/api/export/mark-submitted/route").POST;
  const call = (b: unknown) =>
    POST(new Request("http://x/api/export/mark-submitted", { method: "POST", body: JSON.stringify(b) }) as never);

  beforeAll(async () => {
    process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "rt-sec-"));
    db = (await import("@/db")).getDb();
    S = await import("@/db/schema");
    POST = (await import("@/app/api/export/mark-submitted/route")).POST;
    db.insert(S.users).values({ id: "other", email: "o@example.com", passwordHash: "h", role: "user" }).run();
    const row = (id: string, userId: string, st: "unsubmitted" | "submitted" | "reimbursed") =>
      db.insert(S.expenses).values({ id, userId, status: st, totalCents: 100, isDraft: false, date: "2026-01-02" }).run();
    row("u1", "me", "unsubmitted");
    row("s1", "me", "submitted");
    row("r1", "me", "reimbursed");
    row("o1", "other", "unsubmitted");
  });

  it("GET packet with submit=1 returns the PDF and marks nothing submitted", async () => {
    signedIn = "me";
    const { GET } = await import("@/app/api/export/[kind]/route");
    const { NextRequest } = await import("next/server");
    const res = await GET(new NextRequest("http://x/api/export/packet?submit=1"), { params: Promise.resolve({ kind: "packet" }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(status("u1")).toBe("unsubmitted");
  });

  it("refuses when signed out and rejects a bad body", async () => {
    signedIn = null;
    expect((await call({ query: "" })).status).toBe(401);
    signedIn = "me";
    expect((await call({ nope: 1 })).status).toBe(400);
  });

  it("marks only the caller's unsubmitted expenses", async () => {
    signedIn = "me";
    const res = await call({ query: "" });
    expect(await res.json()).toEqual({ updated: 1 });
    expect(status("u1")).toBe("submitted");
    expect(status("s1")).toBe("submitted");
    expect(status("r1")).toBe("reimbursed");
    expect(status("o1")).toBe("unsubmitted");
  });

  it("updates nothing when the filter matches only another user's rows", async () => {
    signedIn = "me";
    db.insert(S.expenses).values({ id: "o2", userId: "other", status: "unsubmitted", totalCents: 5, isDraft: false, date: "2026-01-03" }).run();
    expect(await (await call({ query: "" })).json()).toEqual({ updated: 0 });
    expect(status("o2")).toBe("unsubmitted");
  });
});
