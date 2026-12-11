"use client";
import { useRef } from "react";
import { CameraIcon, ImageIcon } from "./Icons";
import { useReceiptUpload } from "./useReceiptUpload";

/** The /add page (kept for deep links and the iPhone Shortcut). Uploads go through the same queue as the + button. */
export default function AddReceiptButtons() {
  const { busy, error, queued, upload } = useReceiptUpload();
  const cam = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-3" aria-busy={busy}>
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      <input ref={file} type="file" accept="image/*,.heic,.heif,application/pdf" multiple className="hidden" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      <button disabled={busy} onClick={() => cam.current?.click()} className="btn btn-primary btn-lg">
        <CameraIcon /> {busy ? "Uploading…" : "Take photo"}
      </button>
      <button disabled={busy} onClick={() => file.current?.click()} className="btn btn-secondary btn-lg">
        <ImageIcon /> Choose from library or files
      </button>
      <p role="status" className="sr-only">{busy ? "Uploading receipt" : ""}</p>
      {queued && <p role="status" className="alert alert-info">No connection, so the photo is saved on this phone. It will upload by itself when you’re back online, and then waits for you on Home.</p>}
      {error && <p role="alert" className="alert alert-error">{error}</p>}
    </div>
  );
}
