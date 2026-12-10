import Link from "next/link";
import type { SetupItem } from "@/lib/setup-checklist";

/** "Finish setting up" card for admins. Renders nothing once every item is done. */
export default function SetupChecklist({ items }: { items: SetupItem[] }) {
  const done = items.filter((i) => i.done).length;
  if (done === items.length) return null;
  return (
    <section aria-labelledby="setup" className="card space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 id="setup" className="font-display text-lg font-bold">Finish setting up</h2>
        <span className="text-sm text-slate-500">{done} of {items.length}</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {items.map((i) => (
          <li key={i.key}>
            <Link href={i.href} className="flex min-h-[48px] items-center gap-3 py-2 hover:bg-slate-50">
              <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm ring-1 ring-inset ${i.done ? "bg-brand text-white ring-brand" : "ring-slate-300"}`}>{i.done ? "✓" : ""}</span>
              <span className={i.done ? "text-slate-500 line-through" : "font-medium"}>{i.label}</span>
              <span className="sr-only">{i.done ? "(done)" : "(not done yet)"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
