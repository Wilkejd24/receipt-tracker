"use client";
import AccountSelect from "./AccountSelect";

interface Acct { id: string; number: string; name: string; groupName: string | null; archivedAt: string | null }
interface Sugg { accountId: string; number: string; name: string; reason: string; source: "history" | "claude" | "habit" | "role" }
interface Alloc { accountId: string; amount: string }

const toCents = (s: string) => {
  const n = parseFloat(s.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

export default function AccountPicker(props: {
  accts: Acct[]; sugg: Sugg[]; frequent?: string[]; loading: boolean; allocs: Alloc[]; total: string;
  onChange: (a: Alloc[]) => void; input: string; label: string;
}) {
  const { accts, sugg, frequent, loading, allocs, total, onChange, input, label } = props;
  const split = allocs.length > 1;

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
      {/* The reason for the chosen suggestion (e.g. "Used last time at Costco") sits beside the label. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <label className={label}>Account / category</label>
        {!split && reason && <span className="mb-1.5 text-sm font-medium text-sage-deep">{reason}</span>}
      </div>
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
                className={`min-h-[44px] rounded-lg px-4 py-2 text-left text-sm transition ${on ? "bg-ink font-medium text-porcelain" : "bg-white ring-1 ring-alabaster hover:bg-alabaster-50"}`}
              >
                {i === 0 && <span className="mr-1 text-xs font-semibold opacity-80">Best:</span>}
                {s.number} {s.name}
              </button>
            );
          })}
        </div>
      )}

      {allocs.map((a, i) => (
        <div key={i} className="flex gap-2">
          <AccountSelect accounts={accts} frequentIds={frequent} value={a.accountId} onChange={(id) => set(i, { accountId: id })} />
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
        <p role="status" className={`text-sm ${diff === 0 && totalC > 0 ? "text-brand" : "text-amber-700"}`}>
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
          className="btn btn-ghost btn-sm !text-brand"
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
