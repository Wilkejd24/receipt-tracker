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

export default function ExpensesToolbar({ count, totalLabel, unsubmitted, noAccount }: { count: number; totalLabel: string; unsubmitted: { count: number; totalLabel: string }; noAccount: { list: number; unsubmitted: number } }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [accts, setAccts] = useState<Acct[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [msg, setMsg] = useState("");
  const [mail, setMail] = useState<{ available: boolean; to: string }>({ available: false, to: "" });
  const [sending, setSending] = useState(false);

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
    fetch("/api/settings").then((r) => r.json()).then((d) => setMail({ available: !!d.emailAvailable, to: d.settings?.reportEmails ?? "" })).catch(() => {});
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
  // Which expenses go in a report: by default the ones not yet submitted (within any filters you set).
  const [scope, setScopeState] = useState<"unsubmitted" | "list">(unsubmitted.count > 0 ? "unsubmitted" : "list");
  const [markSubmitted, setMarkSubmitted] = useState(unsubmitted.count > 0);
  const setScope = (v: "unsubmitted" | "list") => { setScopeState(v); setMarkSubmitted(v === "unsubmitted"); };
  const sameSet = unsubmitted.count === count; // the list already shows only unsubmitted expenses
  const chosen = scope === "unsubmitted" ? unsubmitted : { count, totalLabel };
  const chosenLabel = `${chosen.count} expense${chosen.count === 1 ? "" : "s"} · ${chosen.totalLabel}`;
  const leftOut = scope === "unsubmitted" ? count - unsubmitted.count : 0;
  const missing = scope === "unsubmitted" ? noAccount.unsubmitted : noAccount.list;
  const missingHref = () => {
    const p = new URLSearchParams(queryString);
    p.set("noaccount", "1");
    if (scope === "unsubmitted") p.set("status", "unsubmitted");
    return `${path}?${p}`;
  };
  const exportUrl = (kind: "packet" | "csv" | "xlsx", forEmail = false) => {
    const p = new URLSearchParams(queryString);
    if (scope === "unsubmitted") p.set("status", "unsubmitted");
    p.set("sort", groupBy);
    if (kind === "packet" && !summary) p.set("summary", "0");
    if (kind === "packet" && markSubmitted && forEmail) p.set("submit", "1");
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
    // Start synchronously (Safari blocks popups opened after an await), then optionally mark as submitted.
    const url = exportUrl(kind);
    if (kind === "packet") {
      // The PDF opens in a new tab to view or print; if the browser blocks the tab, open it here instead.
      if (!window.open(url, "_blank")) window.location.assign(url);
    } else {
      // Spreadsheets are real downloads: a hidden link in this tab works in Safari on Mac and iPhone, where a new blank tab does not.
      const a = document.createElement("a");
      a.href = url; a.download = "";
      document.body.appendChild(a); a.click(); a.remove();
    }
    // The PDF is already open; now mark the unsubmitted expenses through a POST. (No pop-up here:
    // Safari holds back the new tab while a dialog is open in this one, which made the photos appear late.)
    // Wait before marking: the PDF request filters on "unsubmitted", so it has to read the list first.
    if (kind === "packet" && markSubmitted) setTimeout(() => void markSubmittedAfterPdf(), 2500);
  }

  async function markSubmittedAfterPdf() {
    const p = new URLSearchParams(exportUrl("packet").split("?")[1] ?? "");
    p.delete("submit");
    try {
      const res = await fetch("/api/export/mark-submitted", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: p.toString() }) });
      const d = await res.json().catch(() => ({}));
      setMsg(res.ok ? "Marked the unsubmitted expenses as submitted." : `The PDF opened, but marking them submitted failed: ${d.error ?? "try again"}`);
      if (res.ok) { setMarkSubmitted(false); router.refresh(); }
    } catch {
      setMsg("The PDF opened, but marking them submitted failed. Check your connection and try again.");
    }
  }

  async function emailPacket() {
    setSending(true); setMsg("");
    const res = await fetch("/api/export/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: exportUrl("packet", true).split("?")[1] ?? "" }) });
    const d = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) { setMsg(d.error ?? "Couldn’t send the email."); return; }
    setMsg(`Emailed ${d.count} expense${d.count === 1 ? "" : "s"} to ${d.sentTo.join(", ")}. You were copied.${markSubmitted ? " They’re now marked submitted." : ""}`);
    if (markSubmitted) { setMarkSubmitted(false); router.refresh(); }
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
                <option value="">Any</option><option value="unsubmitted">Unsubmitted</option><option value="submitted">Submitted</option><option value="reimbursed">Reimbursed</option>
              </select></div>
            <div><label className={label}>Reimbursable</label>
              <select className={input} value={draft.reimbursable} onChange={(e) => set("reimbursable", e.target.value)}>
                <option value="">Any</option><option value="yes">Yes</option><option value="no">No</option>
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
          <button disabled={count === 0} onClick={() => setExportOpen((o) => !o)} aria-expanded={exportOpen} className="btn btn-secondary btn-sm">{exportOpen ? "Close" : "Make a report"}</button>
        </span>
      </div>

      {exportOpen && count > 0 && (
        <div className="card space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-2 font-semibold">Which expenses?</legend>
            {sameSet ? (
              <p className="text-sm text-slate-600">The {chosenLabel} in the list below.</p>
            ) : (
              <>
                <label className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ${scope === "unsubmitted" ? "bg-peach-100 ring-peach-300" : "ring-slate-200"}`}>
                  <input type="radio" name="scope" className="mt-1 h-5 w-5 accent-ink" checked={scope === "unsubmitted"} disabled={unsubmitted.count === 0} onChange={() => setScope("unsubmitted")} />
                  <span><span className="block font-medium">Not yet submitted</span>
                    <span className="block text-sm text-slate-600">{unsubmitted.count === 0 ? "Nothing waiting to be submitted" : `${unsubmitted.count} expense${unsubmitted.count === 1 ? "" : "s"} · ${unsubmitted.totalLabel}`}</span></span>
                </label>
                <label className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ${scope === "list" ? "bg-peach-100 ring-peach-300" : "ring-slate-200"}`}>
                  <input type="radio" name="scope" className="mt-1 h-5 w-5 accent-ink" checked={scope === "list"} onChange={() => setScope("list")} />
                  <span><span className="block font-medium">Everything in the list below</span>
                    <span className="block text-sm text-slate-600">{count} expense{count === 1 ? "" : "s"} · {totalLabel}, including ones already submitted</span></span>
                </label>
                {leftOut > 0 && <p className="text-xs text-slate-500">{leftOut} already-submitted or reimbursed expense{leftOut === 1 ? " isn’t" : "s aren’t"} included.</p>}
              </>
            )}
            {activeCount > 0 && <p className="text-xs text-slate-500">Your filters above also apply.</p>}
          </fieldset>
          <section className="space-y-2 border-t pt-3">
            <h3 className="font-display font-bold">Print packet (PDF)</h3>
            <p className="text-sm text-slate-600">One Letter page per receipt, account and name at the top.</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-ink" checked={summary} onChange={(e) => setSummary(e.target.checked)} />Include summary page</label>
            <select aria-label="Order" className={input} value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}>
              <option value="date_asc">Order by date</option><option value="account">Group by account</option>
            </select>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-ink" checked={markSubmitted} onChange={(e) => setMarkSubmitted(e.target.checked)} />Mark these as submitted</label>
            {missing > 0 && (
              <p role="status" className="alert alert-warn">
                {missing} expense{missing === 1 ? " has" : "s have"} no account; {missing === 1 ? "its page" : "their pages"} will say “No account”.{" "}
                {!current.noaccount && <a href={missingHref()} onClick={(e) => { e.preventDefault(); setExportOpen(false); router.push(missingHref()); }} className="font-semibold underline">Show {missing === 1 ? "it" : "them"}</a>}
              </p>
            )}
            <button onClick={() => download("packet")} disabled={chosen.count === 0} className="btn btn-primary w-full">Create PDF ({chosenLabel})</button>
            {mail.available && (mail.to ? (
              <>
                <button onClick={emailPacket} disabled={chosen.count === 0 || sending} className="btn btn-secondary w-full">{sending ? "Sending…" : "Email PDF"}</button>
                <p className="text-xs text-slate-500">Sends to {mail.to}, with a copy to you.</p>
              </>
            ) : (
              <p className="text-xs text-slate-500">To email reports, add where they go in <a href="/settings" className="font-medium text-brand underline">Settings</a>.</p>
            ))}
          </section>
          <section className="space-y-2 border-t pt-3">
            <h3 className="font-display font-bold">Spreadsheet (data only)</h3>
            <div className="flex gap-2">
              <button onClick={() => download("csv")} disabled={chosen.count === 0} className="btn btn-secondary flex-1">CSV</button>
              <button onClick={() => download("xlsx")} disabled={chosen.count === 0} className="btn btn-secondary flex-1">XLSX</button>
            </div>
          </section>
          <section className="space-y-2 border-t pt-3">
            <h3 className="font-display font-bold">Update all {count} in the list below</h3>
            <div className="flex gap-2">
              <button onClick={() => bulk("submitted")} className="btn btn-secondary flex-1">Mark submitted</button>
              <button onClick={() => bulk("reimbursed")} className="btn btn-secondary flex-1">Mark reimbursed</button>
            </div>
          </section>
        </div>
      )}
      {msg && <p role="status" className="alert alert-info">{msg}</p>}
    </div>
  );
}
