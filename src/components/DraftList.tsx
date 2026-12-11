import Link from "next/link";
import { formatCents } from "@/lib/money";
import { shortDate } from "@/lib/dates";
import { ChevronIcon } from "./Icons";
import QueuedUploads from "./QueuedUploads";

export interface DraftRowData {
  id: string;
  vendor: string | null;
  date: string | null;
  totalCents: number | null;
  thumbFileId: string | null;
  hiddenInDays: number | null;
}

/** "Waiting for you": photos queued offline, then uploaded receipts that have not been saved yet. Shown on Home and Expenses. */
export default function DraftList({ drafts }: { drafts: DraftRowData[] }) {
  // With no drafts the queue (known only in the browser) gives the heading itself, or shows nothing.
  if (drafts.length === 0) return <QueuedUploads heading />;
  return (
    <section aria-label="Waiting for you" className="space-y-2">
      <h2 className="font-display text-lg font-bold">Waiting for you</h2>
      <QueuedUploads />
      <ul className="list">
        {drafts.map((d) => (
          <li key={d.id}>
            <Link href={`/expenses/${d.id}/review`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 hover:bg-slate-50">
              {d.thumbFileId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/files/${d.thumbFileId}?v=thumb`} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              ) : (
                <span aria-hidden className="h-12 w-12 shrink-0 rounded-lg bg-slate-100" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{d.vendor || "New receipt"}</p>
                <p className="text-sm text-slate-500">
                  {d.date ? shortDate(d.date) : "No date"} · {d.totalCents == null ? "No total" : formatCents(d.totalCents)} · needs review
                </p>
                {d.hiddenInDays != null && (
                  <p className="text-sm font-medium text-amber-700">Will be hidden in {d.hiddenInDays} {d.hiddenInDays === 1 ? "day" : "days"}</p>
                )}
              </div>
              <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-sm font-medium text-brand">Review <ChevronIcon /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
