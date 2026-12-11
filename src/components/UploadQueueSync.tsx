"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SENT_EVENT, startQueueSync } from "@/lib/upload-queue";

/** On every app page: sends receipts queued offline as soon as possible, then refreshes so they show as drafts. */
export default function UploadQueueSync() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener(SENT_EVENT, refresh);
    const stop = startQueueSync();
    return () => { stop(); window.removeEventListener(SENT_EVENT, refresh); };
  }, [router]);
  return null;
}
