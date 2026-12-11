"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATUS_LABEL, type ExpenseStatus } from "@/lib/status-labels";

export interface StatusSheetExpense {
  id: string; title: string; total: string; sub: string; status: ExpenseStatus; reimbursable: boolean;
}

/**
 * Every row action in one bottom sheet, so nothing is swipe-only: status, paid with, open, delete.
 * Changes save straight away through PATCH /api/expenses/[id].
 */
export default function StatusSheet({ e, onClose }: { e: StatusSheetExpense; onClose: () => void }) {
  const router = useRouter();
  const [status, setStatus] = useState(e.status);
  const [reimbursable, setReimbursable] = useState(e.reimbursable);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (k: KeyboardEvent) => { if (k.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  async function patch(body: { status?: ExpenseStatus; reimbursable?: boolean }, undo: () => void) {
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/expenses/${e.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn’t save the change.");
      router.refresh();
    } catch (err) {
      undo();
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Couldn’t save the change. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  function pickStatus(s: ExpenseStatus) {
    if (s === status) return;
    const before = status;
    setStatus(s);
    void patch({ status: s }, () => setStatus(before));
  }
  function pickPaidWith(r: boolean) {
    if (r === reimbursable) return;
    setReimbursable(r);
    void patch({ reimbursable: r }, () => setReimbursable(!r));
  }
  async function remove() {
    if (!window.confirm(`Delete “${e.title}”? The receipt photo stays in your backup files.`)) return;
    setBusy(true);
    const res = await fetch(`/api/expenses/${e.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) { setError("Couldn’t delete it. Try again."); return; }
    onClose();
    router.refresh();
  }

  const pill = (on: boolean) =>
    `inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-[15px] transition ${on ? "bg-ink font-medium text-porcelain" : "bg-alabaster-50 text-ink ring-1 ring-inset ring-alabaster hover:bg-alabaster"}`;

  return createPortal(
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 bg-ink-800/45" onClick={onClose} aria-hidden />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="status-title" aria-busy={busy}
        className="absolute inset-x-0 bottom-0 mx-auto max-w-xl rounded-t-[22px] bg-porcelain px-[18px] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 focus:outline-none">
        <div aria-hidden className="mx-auto mb-3.5 h-[5px] w-10 rounded-full bg-slate-400" />
        <h2 id="status-title" className="font-display text-xl font-extrabold">{e.title} · {e.total}</h2>
        <p className="text-[15px] text-slate-500">{e.sub}</p>

        <p id="st-status" className="mb-1.5 mt-4 text-sm font-semibold">Status</p>
        <div role="group" aria-labelledby="st-status" className="flex flex-wrap gap-2">
          {(Object.keys(STATUS_LABEL) as ExpenseStatus[]).map((s) => (
            <button key={s} type="button" aria-pressed={status === s} disabled={busy} onClick={() => pickStatus(s)} className={pill(status === s)}>{STATUS_LABEL[s]}</button>
          ))}
        </div>
        <p id="st-paid" className="mb-1.5 mt-4 text-sm font-semibold">Paid with</p>
        <div role="group" aria-labelledby="st-paid" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!reimbursable} disabled={busy} onClick={() => pickPaidWith(false)} className={pill(!reimbursable)}>Church card</button>
          <button type="button" aria-pressed={reimbursable} disabled={busy} onClick={() => pickPaidWith(true)} className={pill(reimbursable)}>My own money</button>
        </div>

        {error && <p role="alert" className="alert alert-error mt-3">{error}</p>}

        <Link href={`/expenses/${e.id}`} className="btn btn-secondary mt-5 w-full">Open receipt</Link>
        <button type="button" onClick={remove} disabled={busy} className="btn btn-danger mt-2.5 w-full">Delete</button>
        <button type="button" onClick={onClose} className="btn btn-ghost mt-1 w-full">Close</button>
      </div>
    </div>,
    document.body,
  );
}
