import { DEFAULT_USER_ID } from "@/db";

/** Single-user for now. When multi-user arrives, derive this from the session instead. */
export function currentUserId() {
  return DEFAULT_USER_ID;
}
