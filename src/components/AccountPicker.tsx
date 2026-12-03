"use client";
import { useMemo } from "react";

interface Acct { id: string; number: string; name: string; groupName: string | null; archivedAt: string | null }
interface Sugg { accountId: string; number: string; name: string; reason: string; source: "history" | "claude" }
interface Alloc { accountId: string; amount: string }

const toCents = (s: string) => {
  const n = parseFloat(s.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

export default function AccountPicker(props: {
  accts: Acct[]; sugg: Sugg[]; loading: boolean; allocs: Alloc[]; total: string;
  onChange: (a: Alloc[]) => void; input: string; label: string;
}) {
  const { accts, sugg, loading, allocs, total, onChange, input, label } = props;
  const split = allocs.length > 1;
  const selectedKey = allocs.map((a) => a.accountId).join(",");

  const groups = useMemo(() => {
    const selected = new Set(selectedKey.split(","));
    const m = new Map<string, Acct[]>();
    for (const a of accts) {
      if (a.archivedAt && !selected.has(a.id)) continue;
      const g = a.groupName ?? "Other";
      m.set(g, [...(m.get(g) ?? []), a]);
    }
    return [...m.entries()];
  }, [accts, selectedKey]);

  const options = (
    <>
      <option value="">Choose an account…</option>
      {groups.map(([g, list]) => (
        <optgroup key={g} label={g}>
          {list.map((a) => (
            <option key={a.id} value={a.id}>{a.number} {a.name}{a.archivedAt ? " (archived)" : ""}</option>
          ))}
        </optgroup>
      ))}
    </>
  );

  const set = (i: number, patch: Partial<Alloc>) => onChange(allocs.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const sum = allocs.reduce((s, a) => s + toCents(a.amount), 0);
  const totalC = toCents(total);
  const diff = totalC - sum;
  const reason = sugg.find((s) => s.accountId === allocs[0]?.accountId)?.reason;

  // Drop one part of a split; going down to one part returns to a plain single account.
  function dropPart(i: number) {
    const rest = allocs.filter((_, j) => j !== i);
    onChange(rest.length === 1 ? [{ accountId: rest[0].accountId, amount: "" }] : rest);
  }

  if (accts.length === 0) {
    return (
      <div>
        <label className={label}>Account / category</label>
        <p className="alert alert-neutral">
          No accounts yet. <a className="font-semibold underline" href="/settings/accounts">Import your chart of accounts</a> in Settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <label className={label}>Account / category</label>
      {loading && sugg.length === 0 && <p role="status" className="hint">Finding likely accounts…</p>}
      {!split && sugg.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {sugg.map((s, i) => {
            const on = allocs[0]?.accountId === s.accountId;
            return (
              <button
                key={s.accountId}
                type="button"
                onClick={() => onChange([{ accountId: s.accountId, amount: "" }])}
                aria-pressed={on}
                className={`min-h-[44px] rounded-full px-4 py-2 text-left text-sm transition ${on ? "bg-blue-600 font-medium text-white" : "bg-white ring-1 ring-slate-300 hover:bg-slate-50"}`}
              >
                {i === 0 && <span className="mr-1 text-xs opacity-80">Best:</span>}
                {s.number} {s.name}
              </button>
            );
          })}
        </div>
      )}
      {!split && reason && <p className="hint">{reason}</p>}

      {allocs.map((a, i) => (
        <div key={i} className="flex gap-2">
          <select aria-label="Account" className={input} value={a.accountId} onChange={(e) => set(i, { accountId: e.target.value })}>
            {options}
          </select>
          {split && (
            <>
              <input
                inputMode="decimal"
                placeholder="$"
                aria-label="Amount"
                className={`${input} !w-28`}
                value={a.amount}
                onChange={(e) => set(i, { amount: e.target.value })}
              />
              <button type="button" aria-label="Drop this part" className="btn btn-ghost !min-w-[44px] !px-2" onClick={() => dropPart(i)}>✕</button>
            </>
          )}
        </div>
      ))}

      {split && (
        <p role="status" className={`text-sm ${diff === 0 && totalC > 0 ? "text-green-700" : "text-amber-700"}`}>
          {totalC === 0
            ? "Enter the total above to split it."
            : diff === 0
              ? "Split adds up to the total."
              : diff > 0
                ? `$${(diff / 100).toFixed(2)} left to assign`
                : `$${(-diff / 100).toFixed(2)} over the total`}
        </p>
      )}
      <div className="flex gap-2 text-sm">
        <button
          type="button"
          className="btn btn-ghost btn-sm !text-blue-600"
          onClick={() => onChange([...(allocs.length === 1 ? [{ accountId: allocs[0].accountId, amount: "" }] : allocs), { accountId: "", amount: "" }])}
        >
          {split ? "+ Add another part" : "Split across accounts"}
        </button>
        {split && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([{ accountId: allocs[0].accountId, amount: "" }])}>
            Use one account
          </button>
        )}
      </div>
    </div>
  );
}
