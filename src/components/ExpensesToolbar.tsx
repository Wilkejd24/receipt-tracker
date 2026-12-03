"use client";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import AccountSelect from "./AccountSelect";
import { datePreset } from "@/lib/date-presets";

interface Acct { id: string; number: string; name: string; groupName: string | null; archivedAt: string | null }
interface Saved { id: string; name: string; query: string }

const FIELDS = ["q", "from", "to", "account", "vendor", "status", "reimbursable", "min", "max", "pm"] as const;
type Field = (typeof FIELDS)[number];

const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base";

export default function ExpensesToolbar({ count, totalLabel }: { count: number; totalLabel: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [accts, setAccts] = useState<Acct[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [msg, setMsg] = useState("");

  const current = Object.fromEntries(FIELDS.map((f) => [f, sp.get(f) ?? ""])) as Record<Field, string>;
  const [draft, setDraft] = useState(current);
  const queryString = sp.toString();
  useEffect(() => { setDraft(Object.fromEntries(FIELDS.map((f) => [f, sp.get(f) ?? ""])) as Record<Field, string>); }, [queryString]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSaved = useCallback(async () => setSaved((await (await fetch("/api/saved-filters")).json()).filters ?? []), []);
  useEffect(() => {
    fetch("/api/accounts").then((r) => r.json()).then((d) => {
      // One entry per account number (the newest year's name). Filtering by number finds every year.
      const byNumber = new Map<string, Acct>();
      for (const a of (d.accounts ?? []) as (Acct & { chartYear: number })[]) {
        const cur = byNumber.get(a.number) as (Acct & { chartYear: number }) | undefined;
        if (!cur || a.chartYear > cur.chartYear) byNumber.set(a.number, a);
      }
      setAccts([...byNumber.values()].sort((x, y) => parseFloat(x.number) - parseFloat(y.number)));
    });
    loadSaved();
  }, [loadSaved]);

  const activeCount = FIELDS.filter((f) => current[f]).length;
  const qs = (d: Record<Field, string>) => {
    const p = new URLSearchParams();
    for (const f of FIELDS) if (d[f]) p.set(f, d[f]);
    return p.toString();
  };
  const go = (d: Record<Field, string>) => { router.push(`${path}${qs(d) ? `?${qs(d)}` : ""}`); setOpen(false); };
  const set = (f: Field, v: string) => setDraft((d) => ({ ...d, [f]: v }));
  const preset = (k: "this_month" | "last_month" | "this_year") => { const r = datePreset(k); setDraft((d) => ({ ...d, from: r.from, to: r.to })); };
  const clear = () => { setDraft(Object.fromEntries(FIELDS.map((f) => [f, ""])) as Record<Field, string>); router.push(path); setOpen(false); };

  async function saveCurrent() {
    const name = window.prompt("Name this filter (e.g. “November unsubmitted”)");
    if (!name?.trim()) return;
    const res = await fetch("/api/saved-filters", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, query: queryString }) });
    setMsg(res.ok ? "Filter saved." : "Could not save the filter.");
    loadSaved();
  }
  async function dropSaved(s: Saved) {
    if (!window.confirm(`Delete the saved filter “${s.name}”?`)) return;
    await fetch(`/api/saved-filters/${s.id}`, { method: "DELETE" });
    loadSaved();
  }

  // ----- export + bulk -----
  const [summary, setSummary] = useState(true);
  const [groupBy, setGroupBy] = useState<"date_asc" | "account">("date_asc");
  const [markSubmitted, setMarkSubmitted] = useState(false);
  const exportUrl = (kind: "packet" | "csv" | "xlsx") => {
    const p = new URLSearchParams(queryString);
    p.set("sort", groupBy);
    if (kind === "packet" && !summary) p.set("summary", "0");
    return `/api/export/${kind}?${p}`;
  };
  async function bulk(status: "submitted" | "reimbursed") {
    if (!window.confirm(`Mark all ${count} expenses in this list as ${status}?`)) return false;
    const res = await fetch("/api/expenses/bulk", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: queryString, status, expectedCount: count }) });
    const d = await res.json();
    setMsg(res.ok ? `Marked ${d.updated} as ${status}.` : d.error ?? "Failed");
    if (res.ok) router.refresh();
    return res.ok;
  }
  function download(kind: "packet" | "csv" | "xlsx") {
    // Open synchronously (iOS blocks popups opened after an await), then optionally mark as submitted.
    window.open(exportUrl(kind), "_blank");
    if (kind === "packet" && markSubmitted) setTimeout(() => { bulk("submitted").then(() => setMarkSubmitted(false)); }, 1500);
  }

  const label = "mb-1 block text-sm font-medium text-slate-600";
  return (
    <div className="space-y-3">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); go(draft); }}>
        <input className={input} type="search" placeholder="Search name, vendor, notes…" value={draft.q} onChange={(e) => set("q", e.target.value)} />
        <button type="button" onClick={() => setOpen((o) => !o)} className={`shrink-0 rounded-lg px-3 text-sm font-medium ring-1 ${activeCount ? "bg-blue-50 text-blue-700 ring-blue-200" : "bg-white ring-slate-300"}`}>
          Filters{activeCount ? ` (${activeCount})` : ""}
        </button>
      </form>

      {saved.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {saved.map((s) => (
            <span key={s.id} className="inline-flex items-center rounded-full bg-white text-sm ring-1 ring-slate-300">
              <button className="py-1.5 pl-3 pr-2" onClick={() => router.push(`${path}${s.query ? `?${s.query}` : ""}`)}>{s.name}</button>
              <button aria-label={`Delete ${s.name}`} className="py-1.5 pl-1 pr-3 text-slate-400" onClick={() => dropSaved(s)}>✕</button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
          <div className="flex flex-wrap gap-2 text-sm">
            {([["this_month", "This month"], ["last_month", "Last month"], ["this_year", "This year"]] as const).map(([k, t]) => (
              <button key={k} type="button" onClick={() => preset(k)} className="rounded-full bg-slate-100 px-3 py-1.5">{t}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={label}>From</label><input type="date" className={input} value={draft.from} onChange={(e) => set("from", e.target.value)} /></div>
            <div><label className={label}>To</label><input type="date" className={input} value={draft.to} onChange={(e) => set("to", e.target.value)} /></div>
          </div>
          <div><label className={label}>Account</label>
            <AccountSelect accounts={accts} value={draft.account} onChange={(id) => set("account", id)} placeholder="Any account" clearLabel="Any account" /></div>
          <div><label className={label}>Vendor</label><input className={input} value={draft.vendor} onChange={(e) => set("vendor", e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={label}>Status</label>
              <select className={input} value={draft.status} onChange={(e) => set("status", e.target.value)}>
                <option value="">Any</option><option value="unsubmitted">Unsubmitted</option><option value="submitted">Submitted</option><option value="reimbursed">Reimbursed</option>
              </select></div>
            <div><label className={label}>Reimbursable</label>
              <select className={input} value={draft.reimbursable} onChange={(e) => set("reimbursable", e.target.value)}>
                <option value="">Any</option><option value="yes">Yes</option><option value="no">No</option>
              </select></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={label}>Min amount ($)</label><input inputMode="decimal" className={input} value={draft.min} onChange={(e) => set("min", e.target.value)} /></div>
            <div><label className={label}>Max amount ($)</label><input inputMode="decimal" className={input} value={draft.max} onChange={(e) => set("max", e.target.value)} /></div>
          </div>
          <div><label className={label}>Payment method</label><input className={input} placeholder="e.g. Visa or 4242" value={draft.pm} onChange={(e) => set("pm", e.target.value)} /></div>
          <div className="flex gap-2">
            <button onClick={() => go(draft)} className="flex-1 rounded-lg bg-blue-600 py-3 font-semibold text-white">Apply</button>
            <button onClick={clear} className="rounded-lg px-4 py-3 text-slate-600 ring-1 ring-slate-300">Clear</button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span><b>{count}</b> expense{count === 1 ? "" : "s"} · <b>{totalLabel}</b></span>
        <span className="flex gap-3">
          {activeCount > 0 && <button onClick={saveCurrent} className="text-blue-600 underline">Save filter</button>}
          <button disabled={count === 0} onClick={() => setExportOpen((o) => !o)} className="font-medium text-blue-600 underline disabled:opacity-40">Export / actions</button>
        </span>
      </div>

      {exportOpen && count > 0 && (
        <div className="space-y-4 rounded-xl bg-white p-4 ring-1 ring-slate-200">
          <section className="space-y-2">
            <h3 className="font-semibold">Print packet (PDF)</h3>
            <p className="text-sm text-slate-600">One Letter page per receipt for the {count} expenses shown, account and name at the top.</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={summary} onChange={(e) => setSummary(e.target.checked)} />Include summary page</label>
            <select className={input} value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}>
              <option value="date_asc">Order by date</option><option value="account">Group by account</option>
            </select>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={markSubmitted} onChange={(e) => setMarkSubmitted(e.target.checked)} />Also mark these as submitted</label>
            <button onClick={() => download("packet")} className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white">Create PDF</button>
          </section>
          <section className="space-y-2 border-t pt-3">
            <h3 className="font-semibold">Spreadsheet (data only)</h3>
            <div className="flex gap-2">
              <button onClick={() => download("csv")} className="flex-1 rounded-lg py-2.5 ring-1 ring-slate-300">CSV</button>
              <button onClick={() => download("xlsx")} className="flex-1 rounded-lg py-2.5 ring-1 ring-slate-300">XLSX</button>
            </div>
          </section>
          <section className="space-y-2 border-t pt-3">
            <h3 className="font-semibold">Update all {count}</h3>
            <div className="flex gap-2">
              <button onClick={() => bulk("submitted")} className="flex-1 rounded-lg py-2.5 ring-1 ring-slate-300">Mark submitted</button>
              <button onClick={() => bulk("reimbursed")} className="flex-1 rounded-lg py-2.5 ring-1 ring-slate-300">Mark reimbursed</button>
            </div>
          </section>
        </div>
      )}
      {msg && <p className="rounded-lg bg-slate-100 p-3 text-sm">{msg}</p>}
    </div>
  );
}
