import fs from "node:fs";
import path from "node:path";

let cached: string | null = null;

/** Identifies this build of the app. Next writes a fresh id to .next/BUILD_ID on every build, so a new deploy has a new id. */
export function readBuildId(): string {
  if (cached) return cached;
  try {
    cached = fs.readFileSync(path.join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim() || "unknown";
  } catch {
    cached = "dev"; // `next dev` has no BUILD_ID file
  }
  return cached;
}
