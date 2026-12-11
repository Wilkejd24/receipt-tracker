"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CameraIcon, CarIcon, FileIcon, PlusIcon } from "./Icons";
import { useReceiptUpload } from "./useReceiptUpload";

/** MileageManager listens for this so "Log a trip" opens the trip sheet when you're already on Mileage. */
export const OPEN_TRIP_EVENT = "open-trip-sheet";

/**
 * The + button in the middle of the bottom bar, on every tab. It opens one short sheet:
 * take a photo, log a trip, or choose a file. Each is one tap from there. The photo and file
 * options are labels wrapping the file inputs, the most reliable way to open the iPhone camera from a tap.
 */
export default function QuickCapture() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const { busy, error, queued, dismissQueued, upload } = useReceiptUpload(() => setOpen(false));
  const onHome = path === "/";
  // After an offline capture: a short note (Home already shows the queued photo in Waiting for you).
  useEffect(() => {
    if (!queued) return;
    const t = setTimeout(dismissQueued, 6000);
    return () => clearTimeout(t);
  }, [queued, dismissQueued]);
  const sheet = useRef<HTMLDivElement>(null);
  const plus = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheet.current?.querySelector<HTMLElement>("label, a, button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    if (busy) return;
    setOpen(false);
    plus.current?.focus();
  }
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { upload(e.target.files); e.target.value = ""; };

  const option = "flex min-h-[64px] w-full cursor-pointer items-center gap-4 rounded-xl bg-porcelain-50 p-3.5 text-left text-[17px] font-semibold text-ink ring-1 ring-espresso/10 transition hover:bg-white focus-within:ring-2 focus-within:ring-terracotta-deep";
  const icon = "grid h-11 w-11 shrink-0 place-items-center rounded-xl";

  return (
    <>
      <button
        ref={plus}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Add a receipt or trip"
       
        className="-mt-7 grid h-[60px] w-[60px] place-items-center rounded-full border-4 border-porcelain bg-terracotta-deep text-porcelain shadow-[0_6px_16px_rgba(148,87,51,.45)] transition active:scale-95 [&_svg]:h-7 [&_svg]:w-7 [&_svg]:stroke-[2.4]"
      >
        <PlusIcon />
      </button>

      {queued && createPortal(
        <p role="status" className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl rounded-2xl bg-ink px-4 py-3 text-[15px] text-porcelain shadow-lg">
          No connection, so the photo is saved on this phone. It will upload by itself when you’re back online{onHome ? "." : " (see Waiting for you on Home)."}
        </p>,
        document.body,
      )}
      {/* Portalled: the nav's backdrop blur would otherwise trap this fixed sheet inside the bar. */}
      {open && createPortal(
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-ink-800/45" onClick={close} aria-hidden />
          <div
            ref={sheet}
            role="dialog"
            aria-modal="true"
            aria-labelledby="capture-title"
            aria-busy={busy}
            className="absolute inset-x-0 bottom-0 mx-auto max-w-xl rounded-t-[22px] bg-porcelain px-[18px] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5"
          >
            <div aria-hidden className="mx-auto mb-3.5 h-[5px] w-10 rounded-full bg-slate-400" />
            <h2 id="capture-title" className="font-display text-xl font-extrabold">Add</h2>
            <div className="mt-2 space-y-2.5">
              <label className={`${option} ${busy ? "pointer-events-none opacity-60" : ""}`}>
                <span className={`${icon} bg-terracotta-deep text-white`}><CameraIcon /></span>
                <span>{busy ? "Uploading…" : "Take a photo of a receipt"}<small className="block text-sm font-normal text-slate-500">Opens the camera</small></span>
                <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={pick} />
              </label>
              <Link
                href="/mileage?add=1"
                className={option}
                onClick={(e) => {
                  setOpen(false);
                  if (path === "/mileage") { e.preventDefault(); window.dispatchEvent(new Event(OPEN_TRIP_EVENT)); }
                }}
              >
                <span className={`${icon} bg-ink text-white`}><CarIcon /></span>
                <span>Log a trip<small className="block text-sm font-normal text-slate-500">Miles you drove for ministry</small></span>
              </Link>
              <label className={`${option} ${busy ? "pointer-events-none opacity-60" : ""}`}>
                <span className={`${icon} bg-alabaster-50 text-ink ring-1 ring-inset ring-alabaster`}><FileIcon /></span>
                <span>Choose a file or photo<small className="block text-sm font-normal text-slate-500">PDF, emailed receipt, or your library</small></span>
                <input type="file" accept="image/*,.heic,.heif,application/pdf" multiple className="sr-only" disabled={busy} onChange={pick} />
              </label>
            </div>
            <p role="status" className="sr-only">{busy ? "Uploading receipt" : ""}</p>
            {error && <p role="alert" className="alert alert-error mt-3">{error}</p>}
            <button type="button" onClick={close} disabled={busy} className="btn btn-secondary mt-4 w-full">Cancel</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
