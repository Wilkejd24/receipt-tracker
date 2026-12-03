import { describe, expect, it } from "vitest";
import { storageStatus } from "@/lib/storage";

describe("storageStatus", () => {
  it("does not warn off Railway", () => expect(storageStatus({ DATA_DIR: "/data" }).risk).toBe(false));
  it("warns on Railway with no volume", () => expect(storageStatus({ RAILWAY_ENVIRONMENT: "production", DATA_DIR: "/data" }).risk).toBe(true));
  it("warns when the volume is mounted somewhere else", () =>
    expect(storageStatus({ RAILWAY_ENVIRONMENT: "production", RAILWAY_VOLUME_MOUNT_PATH: "/mnt/x", DATA_DIR: "/data" }).risk).toBe(true));
  it("is quiet when the volume matches DATA_DIR", () =>
    expect(storageStatus({ RAILWAY_ENVIRONMENT: "production", RAILWAY_VOLUME_MOUNT_PATH: "/data", DATA_DIR: "/data" }).risk).toBe(false));
});
