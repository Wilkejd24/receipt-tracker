import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { diskSpace, diskWarning, resolveDataDir, storageStatus } from "@/lib/storage";

describe("resolveDataDir", () => {
  it("uses DATA_DIR, else ./data", () => {
    expect(resolveDataDir({ DATA_DIR: "/data" })).toBe("/data");
    expect(resolveDataDir({})).toBe(path.resolve("./data"));
  });
  it("on Railway the volume mount path wins, even if DATA_DIR is wrong or missing", () => {
    expect(resolveDataDir({ RAILWAY_VOLUME_MOUNT_PATH: "/data", DATA_DIR: "./data" })).toBe("/data");
    expect(resolveDataDir({ RAILWAY_VOLUME_MOUNT_PATH: "/data" })).toBe("/data");
  });
});

describe("storageStatus", () => {
  it("does not warn off Railway", () => expect(storageStatus({ DATA_DIR: "/data" }).risk).toBe(false));
  it("warns on Railway with no volume", () => expect(storageStatus({ RAILWAY_ENVIRONMENT: "production" }).risk).toBe(true));
  it("is quiet on Railway with a volume", () =>
    expect(storageStatus({ RAILWAY_ENVIRONMENT: "production", RAILWAY_VOLUME_MOUNT_PATH: "/data", DATA_DIR: "./data" }).risk).toBe(false));
});

describe("disk space", () => {
  it("reads free and total space for a real folder", () => {
    const d = diskSpace(os.tmpdir());
    expect(d?.totalBytes).toBeGreaterThan(0);
    expect(d!.freeBytes).toBeGreaterThanOrEqual(0);
    expect(d!.freeBytes).toBeLessThanOrEqual(d!.totalBytes);
  });
  it("is null for a folder that doesn't exist", () => expect(diskSpace("/no/such/folder/here")).toBeNull());
  it("warns below 20% free and is quiet at 20% or with no reading", () => {
    expect(diskWarning({ freeBytes: 19, totalBytes: 100 })).toMatch(/Only 19% of the data disk is free/);
    expect(diskWarning({ freeBytes: 20, totalBytes: 100 })).toBeNull();
    expect(diskWarning(null)).toBeNull();
  });
});
