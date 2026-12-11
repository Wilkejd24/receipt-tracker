import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { singleFlight } from "@/lib/single-flight";

vi.mock("@/lib/api", () => ({ currentUserId: async () => "owner" }));

describe("singleFlight (swipe Repeat today)", () => {
  it("runs once for two quick calls, then allows another once the first finishes", async () => {
    let release!: () => void;
    const save = vi.fn(() => new Promise<string | null>((res) => { release = () => res(null); }));
    const repeat = singleFlight(save);
    const first = repeat();
    const second = await repeat();
    expect(second).toBeNull();
    expect(save).toHaveBeenCalledTimes(1);
    release();
    await first;
    const third = repeat();
    release();
    await third;
    expect(save).toHaveBeenCalledTimes(2);
  });
  it("frees the guard when the action throws", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce("ok");
    const repeat = singleFlight(save);
    await expect(repeat()).rejects.toThrow();
    await expect(repeat()).resolves.toBe("ok");
  });
});

describe("GET /api/files/[id] with the file gone from disk", () => {
  let dataDir: string;
  beforeAll(async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-files-"));
    process.env.DATA_DIR = dataDir;
    const { getDb } = await import("@/db");
    const S = await import("@/db/schema");
    const db = getDb();
    db.insert(S.users).values({ id: "owner", email: "owner@example.com", passwordHash: "h", role: "user" }).run();
    db.insert(S.expenses).values({ id: "ex1", userId: "owner", isDraft: true }).run();
    db.insert(S.expenseFiles).values({ id: "f1", expenseId: "ex1", kind: "image", originalPath: "missing/o.jpg", thumbPath: "missing/t.jpg", processedPath: "missing/p.jpg", mime: "image/jpeg" }).run();
  });
  it("answers 404, not 500, for a missing thumbnail", async () => {
    const { GET } = await import("@/app/api/files/[id]/route");
    const { NextRequest } = await import("next/server");
    const res = await GET(new NextRequest("http://localhost/api/files/f1?v=thumb"), { params: Promise.resolve({ id: "f1" }) });
    expect(res.status).toBe(404);
  });
});
