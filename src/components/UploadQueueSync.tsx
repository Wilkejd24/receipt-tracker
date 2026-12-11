"use client";
import { createContext, useContext, useEffect } from "react";
import { useRouter } from "next/navigation";
import { SENT_EVENT, startQueueSync } from "@/lib/upload-queue";

const OwnerContext = createContext("");
/** The signed-in person's id: queued uploads are stored, listed and sent only for them. */
export const useQueueOwner = () => useContext(OwnerContext);

/**
 * Wraps every app page: sends this person's receipts queued offline as soon as possible, then refreshes
 * so they show as drafts, and gives the capture button and queue list the owner id.
 */
export default function UploadQueueSync({ userId, children }: { userId: string; children: React.ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener(SENT_EVENT, refresh);
    const stop = startQueueSync(userId);
    return () => { stop(); window.removeEventListener(SENT_EVENT, refresh); };
  }, [router, userId]);
  return <OwnerContext.Provider value={userId}>{children}</OwnerContext.Provider>;
}
