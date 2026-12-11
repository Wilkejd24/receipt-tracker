"use client";
import { useCallback, useEffect, useState } from "react";
import { QUEUE_EVENT, flush, list, remove, type QueuedUpload } from "@/lib/upload-queue";
import { useQueueOwner } from "./UploadQueueSync";

/** Thumbnail for a queued photo, made from the stored blob (PDFs get a plain tile). */
function Thumb({ blob }: { blob: Blob | undefined }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob || !blob.type.startsWith("image/") || /heic|heif/i.test(blob.type)) return;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover opacity-70" /> : <span aria-hidden className="h-12 w-12 shrink-0 rounded-lg bg-slate-100" />;
}

/**
 * Receipts captured without a connection, waiting in this browser to upload. Shown in "Waiting for you".
 * `heading` renders the section title when no drafts list is giving one.
 */
export default function QueuedUploads({ heading = false }: { heading?: boolean }) {
  const [items, setItems] = useState<QueuedUpload[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const owner = useQueueOwner();
  const load = useCallback(() => { list(owner).then(setItems).catch(() => setItems([])); }, [owner]);
  useEffect(() => {
    load();
    window.addEventListener(QUEUE_EVENT, load);
    return () => window.removeEventListener(QUEUE_EVENT, load);
  }, [load]);

  if (items.length === 0) return null;

  async function retry(id: string) {
    setBusy(id);
    await flush(owner, id).catch(() => {});
    setBusy(null);
  }
  async function drop(it: QueuedUpload) {
    if (!window.confirm("Remove this photo? It hasn’t been uploaded, so it will be gone.")) return;
    await remove(it.id);
  }

  const rows = (
    <ul className="list" aria-label="Waiting to upload">
      {items.map((it) => (
        <li key={it.id} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
          <Thumb blob={it.files[0]} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{it.files.length > 1 ? `${it.files.length} photos taken offline` : "Photo taken offline"}</p>
            {it.error ? (
              <p className="text-sm text-red-700">Couldn’t upload — tap to retry or remove. <span className="text-slate-600">({it.error})</span></p>
            ) : (
              <p className="text-sm text-slate-500">Uploads when you’re back online</p>
            )}
            {it.error && (
              <div className="mt-1 flex gap-2">
                <button onClick={() => retry(it.id)} disabled={busy === it.id} className="btn btn-secondary btn-sm">{busy === it.id ? "Trying…" : "Retry"}</button>
                <button onClick={() => drop(it)} className="btn btn-danger btn-sm">Remove</button>
              </div>
            )}
          </div>
          {!it.error && (
            <button onClick={() => retry(it.id)} disabled={busy === it.id} className="inline-flex min-h-[44px] shrink-0 items-center" aria-label="Queued. Try uploading now">
              <span className="whitespace-nowrap rounded-full bg-alabaster-50 px-2.5 py-1 text-sm font-semibold ring-1 ring-inset ring-alabaster">{busy === it.id ? "Sending…" : "⏳ Queued"}</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
  if (!heading) return rows;
  return (
    <section aria-label="Waiting for you" className="space-y-2">
      <h2 className="font-display text-lg font-bold">Waiting for you</h2>
      {rows}
    </section>
  );
}
