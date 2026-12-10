"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CameraIcon } from "./Icons";

/**
 * One tap opens the camera (no menu). The label wraps the file input, which is the most reliable
 * way to launch the iPhone camera straight from a tap. The photo uploads and goes to the review screen.
 */
export default function QuickCapture() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(list: FileList | null) {
    if (!list || list.length === 0) return;
    setBusy(true); setError("");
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
    <div className="space-y-2" aria-busy={busy}>
      <label className={`btn btn-primary btn-lg !min-h-[72px] !rounded-2xl cursor-pointer text-xl ${busy ? "pointer-events-none opacity-60" : ""}`}>
        <CameraIcon /> {busy ? "Uploading…" : "Add receipt"}
        <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      </label>
      <p className="text-center text-sm text-slate-500">
        Not a photo?{" "}
        <label className={`cursor-pointer font-medium text-brand underline ${busy ? "pointer-events-none opacity-60" : ""}`}>
          Choose a file or from your library
          <input type="file" accept="image/*,.heic,.heif,application/pdf" multiple className="sr-only" disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        </label>
      </p>
      {error && <p role="alert" className="alert alert-error">{error}</p>}
    </div>
  );
}
