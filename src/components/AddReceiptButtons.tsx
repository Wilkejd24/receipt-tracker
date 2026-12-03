"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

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

  const btn = "w-full rounded-xl py-4 text-lg font-semibold disabled:opacity-50";
  return (
    <div className="space-y-3">
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => upload(e.target.files)} />
      <input ref={lib} type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      <input ref={file} type="file" accept="image/*,.heic,.heif,application/pdf" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      <button disabled={busy} onClick={() => cam.current?.click()} className={`${btn} bg-blue-600 text-white`}>
        {busy ? "Uploading…" : "Take photo"}
      </button>
      <button disabled={busy} onClick={() => lib.current?.click()} className={`${btn} bg-white text-blue-600 ring-1 ring-blue-200`}>
        Choose from photo library
      </button>
      <button disabled={busy} onClick={() => file.current?.click()} className={`${btn} bg-white text-slate-700 ring-1 ring-slate-200`}>
        Upload a file (PDF, image)
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
