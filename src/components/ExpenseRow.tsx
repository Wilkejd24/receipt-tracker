"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { shortDate } from "@/lib/dates";
import { STATUS_LABEL, type ExpenseStatus } from "@/lib/status-labels";
import SwipeRow from "./SwipeRow";
import StatusSheet from "./StatusSheet";

export interface ExpenseRowData { id: string; title: string; date: string | null; label: string | null; total: string; status: ExpenseStatus; reimbursable: boolean; hasAccount: boolean }

/**
 * One expense in the list. Tap the status chip for every action (status, paid with, open, delete).
 * Swiping still works as a shortcut: right to change the status, left to flip paid-with or delete.
 */
export default function ExpenseRow({ e }: { e: ExpenseRowData }) {
  const router = useRouter();
  const [sheet, setSheet] = useState(false);
  const closeSheet = useCallback(() => setSheet(false), []);
  async function patch(body: object) {
    await fetch(`/api/expenses/${e.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    router.refresh();
  }
  async function remove() {
    if (!window.confirm(`Delete “${e.title}”? The receipt photo stays in your backup files.`)) return;
    await fetch(`/api/expenses/${e.id}`, { method: "DELETE" });
    router.refresh();
  }
  const left = [
    e.status === "unsubmitted"
      ? { label: "Mark handed in", onAct: () => patch({ status: "submitted" }), className: "bg-brand-700 text-white" }
      : { label: "Mark not handed in", onAct: () => patch({ status: "unsubmitted" }), className: "bg-slate-500 text-white" },
    ...(e.status === "reimbursed" ? [] : [{ label: "Mark paid back", onAct: () => patch({ status: "reimbursed" }), className: "bg-ink text-white" }]),
  ];
  const right = [
    { label: e.reimbursable ? "Church card" : "My own money", onAct: () => patch({ reimbursable: !e.reimbursable }), className: "bg-peach-300 text-ink" },
    { label: "Delete", onAct: remove, className: "bg-red-600 text-white" },
  ];
  const sub = [shortDate(e.date), e.label].filter(Boolean).join(" · ");
  return (
    <>
      <SwipeRow leftActions={left} rightActions={right}>
        <div className="flex min-h-[66px] items-center gap-2 pr-2 hover:bg-slate-50">
          <Link href={`/expenses/${e.id}`} draggable={false} className="flex min-w-0 flex-1 flex-col justify-center self-stretch py-3 pl-4">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-semibold">{e.title}</span>
              {e.reimbursable && <span className="shrink-0 rounded-md bg-terracotta-10 px-1.5 py-0.5 text-xs font-bold text-terracotta-dark">Pay me back</span>}
            </span>
            <span className="truncate text-sm text-slate-500">{sub}</span>
            {!e.hasAccount && <span className="mt-1 inline-flex w-fit items-center rounded-full bg-amber-50 px-2 py-0.5 text-[13px] font-semibold text-amber-900">⚠ Needs account</span>}
          </Link>
          <div className="flex shrink-0 flex-col items-end">
            <Link href={`/expenses/${e.id}`} draggable={false} tabIndex={-1} className="pt-2 font-semibold tabular-nums">{e.total}</Link>
            <button type="button" onClick={() => setSheet(true)} aria-haspopup="dialog" aria-label={`Status: ${STATUS_LABEL[e.status]}. Change status or other actions for ${e.title}`}
              className="inline-flex min-h-[44px] items-center">
              <span className={`pill pill-${e.status} whitespace-nowrap`}>{STATUS_LABEL[e.status]} ▾</span>
            </button>
          </div>
        </div>
      </SwipeRow>
      {sheet && <StatusSheet e={{ id: e.id, title: e.title, total: e.total, sub, status: e.status, reimbursable: e.reimbursable }} onClose={closeSheet} />}
    </>
  );
}
