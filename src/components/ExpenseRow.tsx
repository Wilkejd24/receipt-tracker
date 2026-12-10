"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronIcon } from "./Icons";
import { shortDate } from "@/lib/dates";
import SwipeRow from "./SwipeRow";

export interface ExpenseRowData { id: string; title: string; date: string | null; label: string | null; total: string; status: "unsubmitted" | "submitted" | "reimbursed"; reimbursable: boolean }

/** One expense in the list. Swipe right to change its status, swipe left to flip reimbursable or delete. */
export default function ExpenseRow({ e }: { e: ExpenseRowData }) {
  const router = useRouter();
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
      ? { label: "Mark submitted", onAct: () => patch({ status: "submitted" }), className: "bg-brand-700 text-white" }
      : { label: "Mark not submitted", onAct: () => patch({ status: "unsubmitted" }), className: "bg-slate-500 text-white" },
    ...(e.status === "reimbursed" ? [] : [{ label: "Mark paid back", onAct: () => patch({ status: "reimbursed" }), className: "bg-ink text-white" }]),
  ];
  const right = [
    { label: e.reimbursable ? "Not reimbursable" : "Mark reimbursable", onAct: () => patch({ reimbursable: !e.reimbursable }), className: "bg-peach-300 text-ink" },
    { label: "Delete", onAct: remove, className: "bg-red-600 text-white" },
  ];
  return (
    <SwipeRow leftActions={left} rightActions={right}>
      <Link href={`/expenses/${e.id}`} draggable={false} className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
        <div className="min-w-0">
          <p className="truncate font-medium">{e.title}</p>
          <p className="text-sm text-slate-500">{shortDate(e.date)}</p>
          {e.label && <p className="truncate text-xs text-slate-500">{e.label}</p>}
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right">
            <p className="font-medium tabular-nums">{e.total}</p>
            <span className={`pill pill-${e.status}`}>{e.status}</span>
          </div>
          <span className="text-slate-400"><ChevronIcon /></span>
        </div>
      </Link>
    </SwipeRow>
  );
}
