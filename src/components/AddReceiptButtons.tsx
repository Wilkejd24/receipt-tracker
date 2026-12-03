"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CameraIcon, FileIcon, ImageIcon } from "./Icons";

export default function AddReceiptButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cam = useRef<HTMLInputElement>(null);
  const lib = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);

  async function upload(list: FileList | null) {
    if (!list || list.length === 0) return;
    setBusy(true);
    setError("");
    const fd = new FormData();
    Array.from(list).forEach((f) => fd.append("files", f));
    try {
      const res = await fetch("/api/expenses", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      router.push(`/expenses/${data.id}/review`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" aria-busy={busy}>
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => upload(e.target.files)} />
      <input ref={lib} type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      <input ref={file} type="file" accept="image/*,.heic,.heif,application/pdf" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      <button disabled={busy} onClick={() => cam.current?.click()} className="btn btn-primary btn-lg">
        <CameraIcon /> {busy ? "Uploading…" : "Take photo"}
      </button>
      <button disabled={busy} onClick={() => lib.current?.click()} className="btn btn-secondary btn-lg">
        <ImageIcon /> Choose from photo library
      </button>
      <button disabled={busy} onClick={() => file.current?.click()} className="btn btn-secondary btn-lg">
        <FileIcon /> Upload a file (PDF, image)
      </button>
      <p role="status" className="sr-only">{busy ? "Uploading receipt" : ""}</p>
      {error && <p role="alert" className="alert alert-error">{error}</p>}
    </div>
  );
}
