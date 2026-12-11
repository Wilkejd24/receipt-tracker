"use client";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import AccountSelect from "./AccountSelect";
import { datePreset } from "@/lib/date-presets";

interface Acct { id: string; number: string; name: string; groupName: string | null; archivedAt: string | null }
interface Saved { id: string; name: string; query: string }

const FIELDS = ["q", "from", "to", "account", "vendor", "status", "reimbursable", "min", "max", "pm", "noaccount"] as const;
type Field = (typeof FIELDS)[number];

const input = "field";

/**
 * Search, filters, saved filters, and "update all" for the Expenses list. Handing in (the PDF packet,
 * email, CSV and XLSX of what you hand in) lives on the Hand in screen.
 * `listQuery` is the filter the list really shows (the tab's status filled in), so "update all" matches what you see.
 */
export default function ExpensesToolbar({ count, totalLabel, listQuery }: { count: number; totalLabel: string; listQuery: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [accts, setAccts] = useState<Acct[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [msg, setMsg] = useState("");

  // No status in the URL is the "To hand in" tab.
  const read = () => Object.fromEntries(FIELDS.map((f) => [f, sp.get(f) ?? (f === "status" ? "unsubmitted" : "")])) as Record<Field, string>;
  const current = read();
  const [draft, setDraft] = useState(current);
  const queryString = sp.toString();
  useEffect(() => { setDraft(read()); }, [queryString]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // The status tabs already show the status, so it doesn't count as a filter here.
  const activeCount = FIELDS.filter((f) => f !== "status" && current[f]).length;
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

  // ----- update or download everything in the list -----
  async function bulk(status: "submitted" | "reimbursed") {
    if (!window.confirm(`Mark all ${count} expenses in this list as ${status === "submitted" ? "handed in" : "paid back"}?`)) return false;
    const res = await fetch("/api/expenses/bulk", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: listQuery, status, expectedCount: count }) });
    const d = await res.json();
    setMsg(res.ok ? `Marked ${d.updated} as ${status === "submitted" ? "handed in" : "paid back"}.` : d.error ?? "Failed");
    if (res.ok) router.refresh();
    return res.ok;
  }
  function download(kind: "csv" | "xlsx") {
    // A hidden link in this tab: works in Safari on Mac and iPhone, where a new blank tab does not.
    const a = document.createElement("a");
    a.href = `/api/export/${kind}?${listQuery}${listQuery ? "&" : ""}sort=date_asc`; a.download = "";
    document.body.appendChild(a); a.click(); a.remove();
  }

  const label = "label";
  return (
    <div className="space-y-3">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); go(draft); }}>
        <input aria-label="Search expenses" className={input} type="search" placeholder="Search name, vendor, notes…" value={draft.q} onChange={(e) => set("q", e.target.value)} />
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className={`btn btn-sm !min-h-[48px] shrink-0 ring-1 ring-inset ${activeCount ? "bg-peach-100 text-brand ring-peach-300" : "bg-white text-slate-800 ring-slate-300 hover:bg-slate-50"}`}>
          Filters{activeCount ? ` (${activeCount})` : ""}
        </button>
      </form>

      {saved.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {saved.map((s) => (
            <span key={s.id} className="inline-flex min-h-[44px] items-center rounded-lg bg-alabaster-50 text-sm ring-1 ring-inset ring-alabaster">
              <button className="py-2 pl-4 pr-2" onClick={() => router.push(`${path}${s.query ? `?${s.query}` : ""}`)}>{s.name}</button>
              <button aria-label={`Delete ${s.name}`} className="py-2 pl-1 pr-4 text-slate-500 hover:text-slate-800" onClick={() => dropSaved(s)}>✕</button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="card space-y-3">
          <div className="flex flex-wrap gap-2 text-sm">
            {([["this_month", "This month"], ["last_month", "Last month"], ["this_year", "This year"]] as const).map(([k, t]) => (
              <button key={k} type="button" onClick={() => preset(k)} className="chip">{t}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <div><label className={label}>From</label><input type="date" className={input} value={draft.from} onChange={(e) => set("from", e.target.value)} /></div>
            <div><label className={label}>To</label><input type="date" className={input} value={draft.to} onChange={(e) => set("to", e.target.value)} /></div>
          </div>
          <div><label className={label}>Account</label>
            <AccountSelect accounts={accts} value={draft.account} onChange={(id) => set("account", id)} placeholder="Any account" clearLabel="Any account" /></div>
          <div><label className={label}>Vendor</label><input className={input} value={draft.vendor} onChange={(e) => set("vendor", e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <div><label className={label}>Status</label>
              <select className={input} value={draft.status} onChange={(e) => set("status", e.target.value)}>
                <option value="all">Any</option><option value="unsubmitted">Not handed in</option><option value="submitted">Handed in</option><option value="reimbursed">Paid back</option>
              </select></div>
            <div><label className={label}>Paid with</label>
              <select className={input} value={draft.reimbursable} onChange={(e) => set("reimbursable", e.target.value)}>
                <option value="">Either</option><option value="yes">My own money</option><option value="no">Church card</option>
              </select></div>
          </div>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <div><label className={label}>Min amount ($)</label><input inputMode="decimal" className={input} value={draft.min} onChange={(e) => set("min", e.target.value)} /></div>
            <div><label className={label}>Max amount ($)</label><input inputMode="decimal" className={input} value={draft.max} onChange={(e) => set("max", e.target.value)} /></div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => go(draft)} className="btn btn-primary flex-1">Apply</button>
            <button onClick={clear} className="btn btn-secondary">Clear</button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span><b>{count}</b> expense{count === 1 ? "" : "s"} · <b>{totalLabel}</b></span>
        <span className="flex gap-1">
          {activeCount > 0 && <button onClick={saveCurrent} className="btn btn-ghost btn-sm !text-brand">Save filter</button>}
          <button disabled={count === 0} onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen} className="btn btn-ghost btn-sm">{moreOpen ? "Close" : "Update all…"}</button>
        </span>
      </div>

      {moreOpen && count > 0 && (
        <div className="card space-y-4">
          <section className="space-y-2">
            <h3 className="font-display font-bold">Update all {count} in the list below</h3>
            <div className="flex gap-2">
              <button onClick={() => bulk("submitted")} className="btn btn-secondary flex-1">Mark handed in</button>
              <button onClick={() => bulk("reimbursed")} className="btn btn-secondary flex-1">Mark paid back</button>
            </div>
          </section>
          <section className="space-y-2 border-t pt-3">
            <h3 className="font-display font-bold">Download this list</h3>
            <p className="text-sm text-slate-600">A spreadsheet of these {count}, for your records. To hand in, use the Hand in button.</p>
            <div className="flex gap-2">
              <button onClick={() => download("csv")} className="btn btn-secondary flex-1">CSV</button>
              <button onClick={() => download("xlsx")} className="btn btn-secondary flex-1">XLSX</button>
            </div>
          </section>
        </div>
      )}
      {msg && <p role="status" className="alert alert-info">{msg}</p>}
    </div>
  );
}
