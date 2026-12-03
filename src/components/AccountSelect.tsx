"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchAccounts, type SearchableAccount } from "@/lib/account-search";

/**
 * Searchable replacement for a long <select>: tap to open a full-screen sheet, type a number
 * or any words from the name (e.g. "5603" or "hospitality"), tap an account.
 */
export default function AccountSelect({
  accounts, value, onChange, placeholder = "Choose an account…", clearLabel, className = "",
}: {
  accounts: SearchableAccount[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  /** If set, shows a row at the top that clears the selection (e.g. "Any account"). */
  clearLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = accounts.find((a) => a.id === value);

  const results = useMemo(() => searchAccounts(accounts, q, value ? [value] : []), [accounts, q, value]);
  // No cap: with no search typed, the whole chart scrolls, grouped like the old dropdown.
  const shown = results;
  const grouped = !q.trim();

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // keep the page behind from scrolling
    inputRef.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  function pick(id: string) {
    onChange(id);
    setOpen(false);
    setQ("");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-3 text-left text-base ${className}`}
      >
        <span className={`truncate ${selected ? "" : "text-slate-400"}`}>
          {selected ? `${selected.number} ${selected.name}` : placeholder}
        </span>
        <span className="shrink-0 text-slate-400" aria-hidden>▾</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white" role="dialog" aria-modal="true" aria-label="Choose an account">
          <div className="flex items-center gap-2 border-b border-slate-200 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by number or name"
              inputMode="search"
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="search"
              className="w-full rounded-lg border border-slate-300 px-3 py-3 text-base"
            />
            <button type="button" onClick={() => { setOpen(false); setQ(""); }} className="shrink-0 px-2 py-2 text-blue-600">Cancel</button>
          </div>
          <ul className="flex-1 divide-y overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
            {clearLabel && !q && (
              <li>
                <button type="button" onClick={() => pick("")} className="w-full px-4 py-3 text-left text-slate-500">{clearLabel}</button>
              </li>
            )}
            {shown.map((a, i) => (
              <li key={a.id}>
                {grouped && a.groupName && a.groupName !== shown[i - 1]?.groupName && (
                  <p className="sticky top-0 bg-slate-100 px-4 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{a.groupName}</p>
                )}
                <button
                  type="button"
                  onClick={() => pick(a.id)}
                  className={`w-full px-4 py-3 text-left ${a.id === value ? "bg-blue-50" : ""}`}
                >
                  <span className="block"><span className="font-mono text-sm text-slate-500">{a.number}</span> {a.name}{a.archivedAt ? " (archived)" : ""}</span>
                  {!grouped && a.groupName && <span className="block truncate text-xs text-slate-400">{a.groupName}</span>}
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-4 py-8 text-center text-slate-500">No accounts match “{q}”.</li>}
          </ul>
        </div>
      )}
    </>
  );
}
