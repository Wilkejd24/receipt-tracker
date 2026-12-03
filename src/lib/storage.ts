import path from "node:path";

type Env = Record<string, string | undefined>;
export interface StorageStatus { risk: boolean; message: string }

/**
 * Where the database and receipt files live. On Railway, the attached volume's mount path
 * (RAILWAY_VOLUME_MOUNT_PATH) always wins, so a wrong or missing DATA_DIR can't send data to a
 * folder that is erased on every deploy. Everywhere else it is DATA_DIR, else ./data.
 */
export function resolveDataDir(env: Env = process.env): string {
  const volume = env.RAILWAY_VOLUME_MOUNT_PATH;
  return path.resolve(volume ? volume : env.DATA_DIR ?? "./data");
}

/** On Railway with no volume at all, data is erased on every deploy. (Elsewhere we can't tell, so no warning.) */
export function storageStatus(env: Env = process.env): StorageStatus {
  const onRailway = !!(env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID || env.RAILWAY_SERVICE_ID);
  if (onRailway && !env.RAILWAY_VOLUME_MOUNT_PATH)
    return { risk: true, message: "No storage volume is attached, so your receipts and mileage are erased every time the app is redeployed." };
  return { risk: false, message: "" };
}
