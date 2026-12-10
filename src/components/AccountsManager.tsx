"use client";
import { useCallback, useEffect, useRef, useState } from "react";

interface Acct { id: string; number: string; name: string; groupName: string | null; archivedAt: string | null; chartYear: number }
interface YearInfo { year: number; total: number; active: number }
interface Preview {
  year: number; mode: "add" | "replace"; found: number; new: number; alreadyPresent: number; restored: number;
  renamed: { number: string; current: string; incoming: string }[];
  toArchive: { number: string; name: string }[];
  duplicates: { number: string; kept: string; skipped: string }[];
  headings: string[];
}

export default function AccountsManager() {
  const [all, setAll] = useState<Acct[]>([]);
  const [years, setYears] = useState<YearInfo[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [emptyYears, setEmptyYears] = useState<number[]>([]); // years started but with no accounts yet
  const [addingYear, setAddingYear] = useState(false);
  const [newYear, setNewYear] = useState("");
  const [copyFrom, setCopyFrom] = useState(true);

  const [filter, setFilter] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"add" | "replace">("add");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [msg, setMsg] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [newNum, setNewNum] = useState("");
  const [newName, setNewName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");

  const load = useCallback(async () => {
    const d = await (await fetch("/api/accounts")).json();
    setAll(d.accounts ?? []);
    setYears(d.years ?? []);
    setYear((y) => y ?? d.years?.[0]?.year ?? new Date().getFullYear());
    setEmptyYears((e) => e.filter((y) => !(d.years ?? []).some((x: YearInfo) => x.year === y)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const yearList = [...new Set([...years.map((y) => y.year), ...emptyYears])].sort((a, b) => b - a);
  const info = years.find((y) => y.year === year);
  const hasAccounts = (info?.total ?? 0) > 0;
  const latest = years[0]?.year;

  async function createYear() {
    const y = parseInt(newYear, 10);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) { setMsg("Enter a year like 2027."); return; }
    if (yearList.includes(y)) { setYear(y); setAddingYear(false); return; }
    if (copyFrom && latest) {
      const res = await fetch("/api/accounts/years", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: latest, to: y }) });
      const d = await res.json();
      if (!res.ok) { setMsg(d.error ?? "Could not create the year"); return; }
      setMsg(`Created the ${y} chart with ${d.copied} accounts copied from ${latest}. Import your new list to update it.`);
    } else {
      setEmptyYears((e) => [...e, y]);
      setMsg(`${y} started. Import your ${y} chart below.`);
    }
    setYear(y);
    setAddingYear(false);
    setNewYear("");
    await load();
  }

  async function runImport(apply: boolean) {
    if (year === null) return;
    setMsg("");
    const res = await fetch("/api/accounts/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, year, mode: hasAccounts ? mode : "add", apply }) });
    const d = await res.json();
    if (!res.ok) { setMsg(d.error ?? "Import failed"); setPreview(null); return; }
    setPreview(d.preview);
    if (apply) {
      const r = d.result;
      setMsg(`${year} chart updated: ${r.added} added${r.updated ? `, ${r.updated} renamed` : ""}${r.restored ? `, ${r.restored} restored` : ""}${r.archived ? `, ${r.archived} archived` : ""}.`);
      setText("");
      setFileName("");
      if (fileRef.current) fileRef.current.value = "";
      setPreview(null);
      load();
    }
  }

  async function patch(id: string, body: object) {
    const res = await fetch(`/api/accounts/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) setMsg((await res.json()).error ?? "Failed");
    else { setMsg(""); setEditing(null); load(); }
  }

  async function add() {
    if (year === null) return;
    const res = await fetch("/api/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ number: newNum, name: newName, year }) });
    if (!res.ok) { setMsg((await res.json()).error ?? "Failed"); return; }
    setNewNum(""); setNewName(""); setMsg(""); load();
  }

  const q = filter.trim().toLowerCase();
  const shown = all.filter((a) => a.chartYear === year && (showArchived || !a.archivedAt) && (!q || `${a.number} ${a.name}`.toLowerCase().includes(q)));
  const input = "field";

  return (
    <div className="space-y-5">
      <section className="card space-y-3">
        <h2 className="font-display font-bold">Chart year</h2>
        <p className="text-sm text-slate-600">Each year has its own chart. Receipts use the chart for the year of their date, and last year’s receipts keep last year’s accounts.</p>
        <div className="flex flex-wrap items-center gap-2">
          {yearList.map((y) => (
            <button key={y} onClick={() => { setYear(y); setPreview(null); setFilter(""); }}
              aria-pressed={y === year}
              className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium transition ${y === year ? "bg-ink text-porcelain" : "bg-white ring-1 ring-alabaster hover:bg-alabaster-50"}`}>{y}</button>
          ))}
          <button onClick={() => { setAddingYear((v) => !v); setNewYear(String((latest ?? new Date().getFullYear()) + 1)); }} className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium text-brand ring-1 ring-peach-300 hover:bg-peach-50">+ Add year</button>
        </div>
        {addingYear && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-3">
            <input aria-label="Year" className={`${input} !w-32`} inputMode="numeric" value={newYear} onChange={(e) => setNewYear(e.target.value)} />
            {latest && (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-ink" checked={copyFrom} onChange={(e) => setCopyFrom(e.target.checked)} />Start from a copy of the {latest} chart</label>
            )}
            <button onClick={createYear} className="btn btn-primary btn-sm">Create year</button>
          </div>
        )}
      </section>

      {year !== null && (
        <section className="card space-y-3">
          <h2 className="font-display font-bold">Import the {year} chart</h2>
          <p className="text-sm text-slate-600">Upload a CSV or paste a list (one account per line, like “5603 Hospitality”). Lines without a number become group headings.</p>
          {hasAccounts && (
            <div className="space-y-2 text-sm">
              <label className="flex items-start gap-2"><input type="radio" className="mt-1 h-4 w-4" checked={mode === "add"} onChange={() => { setMode("add"); setPreview(null); }} />
                <span><b>Add new accounts only.</b> Keeps everything already in the {year} chart.</span></label>
              <label className="flex items-start gap-2"><input type="radio" className="mt-1 h-4 w-4" checked={mode === "replace"} onChange={() => { setMode("replace"); setPreview(null); }} />
                <span><b>Replace the {year} chart with this file.</b> Updates names, adds new accounts, and archives accounts that aren’t in the file. Nothing is deleted, so filed receipts keep their account.</span></label>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn btn-secondary btn-sm cursor-pointer">
              Choose a file
              <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" className="sr-only"
                onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setFileName(f.name); setPreview(null); } }} />
            </label>
            <span className="min-w-0 truncate text-sm text-slate-600" role="status">{fileName || "No file chosen"}</span>
          </div>
          <textarea rows={4} className={input} placeholder="…or paste here" value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} />
          <button disabled={!text.trim()} onClick={() => runImport(false)} className="btn btn-secondary btn-sm">Preview</button>
          {preview && (
            <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
              <p><b>{preview.found}</b> accounts in the file: <b>{preview.new}</b> new, {preview.alreadyPresent} already in the {preview.year} chart.</p>
              {preview.mode === "replace" && preview.renamed.length > 0 && (
                <details className="text-slate-700"><summary className="cursor-pointer">{preview.renamed.length} will be renamed</summary>
                  <ul className="mt-1 list-disc pl-5">{preview.renamed.slice(0, 40).map((r) => <li key={r.number}>{r.number}: “{r.current}” → “{r.incoming}”</li>)}</ul></details>
              )}
              {preview.mode === "replace" && preview.toArchive.length > 0 && (
                <details className="rounded bg-amber-50 p-2 text-amber-900"><summary className="cursor-pointer font-medium">{preview.toArchive.length} accounts aren’t in the file and will be archived</summary>
                  <ul className="mt-1 list-disc pl-5">{preview.toArchive.slice(0, 60).map((a) => <li key={a.number}>{a.number} {a.name}</li>)}</ul></details>
              )}
              {preview.mode === "add" && preview.renamed.length > 0 && <p className="text-slate-600">{preview.renamed.length} existing accounts have a different name in the file; yours are kept.</p>}
              {preview.duplicates.length > 0 && (
                <div className="rounded bg-amber-50 p-2 text-amber-900">
                  <p className="font-medium">Repeated account numbers in the file (first one kept):</p>
                  <ul className="list-disc pl-5">{preview.duplicates.map((d) => <li key={d.number}>{d.number}: kept “{d.kept}”, skipped “{d.skipped}”</li>)}</ul>
                </div>
              )}
              <button
                disabled={preview.new === 0 && preview.mode === "add"}
                onClick={() => { if (preview.mode === "replace" && !window.confirm(`Replace the ${preview.year} chart with this file?`)) return; runImport(true); }}
                className="btn btn-primary btn-sm">
                {preview.mode === "replace" ? `Replace the ${preview.year} chart` : `Add ${preview.new} accounts`}
              </button>
            </div>
          )}
        </section>
      )}

      {year !== null && hasAccounts && (
        <section className="card space-y-3">
          <h2 className="font-display font-bold">Add an account to {year}</h2>
          <div className="flex gap-2">
            <input aria-label="Account number" className={`${input} !w-28`} placeholder="Number" value={newNum} onChange={(e) => setNewNum(e.target.value)} />
            <input aria-label="Account name" className={input} placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button onClick={add} className="btn btn-primary shrink-0">Add</button>
          </div>
        </section>
      )}

      {msg && <p role="status" className="alert alert-info">{msg}</p>}

      {hasAccounts && (
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <input aria-label="Search accounts" className={input} placeholder={`Search ${info?.active ?? 0} accounts in ${year}`} value={filter} onChange={(e) => setFilter(e.target.value)} />
            <label className="flex min-h-[44px] shrink-0 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-ink" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Archived</label>
          </div>
          <ul className="list">
            {shown.map((a) => (
              <li key={a.id} className={`px-4 py-3 ${a.archivedAt ? "opacity-50" : ""}`}>
                {editing === a.id ? (
                  <div className="flex gap-2">
                    <input aria-label="Account name" className={input} value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                    <button className="btn btn-primary btn-sm shrink-0" onClick={() => patch(a.id, { name: editName })}>Save</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate"><span className="font-mono text-sm text-slate-500">{a.number}</span> {a.name}</p>
                      {a.groupName && <p className="truncate text-xs text-slate-500">{a.groupName}</p>}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button className="btn btn-ghost btn-sm !text-brand" onClick={() => { setEditing(a.id); setEditName(a.name); }}>Rename</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => patch(a.id, { archived: !a.archivedAt })}>{a.archivedAt ? "Restore" : "Archive"}</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
            {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">No accounts to show.</li>}
          </ul>
        </section>
      )}
    </div>
  );
}
