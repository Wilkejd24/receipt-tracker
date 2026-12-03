import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveDataDir, storageStatus } from "@/lib/storage";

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
