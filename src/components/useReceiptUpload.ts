"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadOrQueue } from "@/lib/upload-queue";
import { useQueueOwner } from "./UploadQueueSync";

/**
 * Shared by the + capture sheet and the /add page: uploads the chosen files and opens the review screen.
 * With no connection the files wait in the upload queue instead ("Queued" under Waiting for you on Home).
 * It does not navigate then: a page change would fail offline and show the offline page.
 * `onDone` runs once the upload finished either way (sent or queued), e.g. to close the + sheet.
 */
export function useReceiptUpload(onDone?: () => void) {
  const router = useRouter();
  const owner = useQueueOwner();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [queued, setQueued] = useState(false);
  const dismissQueued = useCallback(() => setQueued(false), []);

  async function upload(list: FileList | null) {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    setBusy(true); setError(""); setQueued(false);
    try {
      const r = await uploadOrQueue(files, owner);
      setBusy(false);
      if ("id" in r) {
        onDone?.();
        router.push(`/expenses/${r.id}/review`);
        return;
      }
      setQueued(true);
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
      setBusy(false);
    }
  }
  return { busy, error, queued, dismissQueued, upload };
}
