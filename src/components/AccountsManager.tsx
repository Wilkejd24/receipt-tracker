"use client";
import { useCallback, useEffect, useRef, useState } from "react";

interface Acct { id: string; number: string; name: string; groupName: string | null; archivedAt: string | null }
interface Preview {
  found: number; new: number; alreadyPresent: number;
  renamed: { number: string; current: string; incoming: string }[];
  duplicates: { number: string; kept: string; skipped: string }[];
  headings: string[];
}

export default function AccountsManager() {
  const [accts, setAccts] = useState<Acct[]>([]);
  const [filter, setFilter] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [msg, setMsg] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [newNum, setNewNum] = useState("");
  const [newName, setNewName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const d = await (await fetch("/api/accounts")).json();
    setAccts(d.accounts ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function runImport(apply: boolean) {
    setMsg("");
    const res = await fetch("/api/accounts/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, apply }) });
    const d = await res.json();
    if (!res.ok) { setMsg(d.error ?? "Import failed"); setPreview(null); return; }
    setPreview(d.preview);
    if (apply) {
      setMsg(`Added ${d.result.added} accounts (${d.result.alreadyPresent} were already there).`);
      setText("");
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
    const res = await fetch("/api/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ number: newNum, name: newName }) });
    if (!res.ok) { setMsg((await res.json()).error ?? "Failed"); return; }
    setNewNum(""); setNewName(""); setMsg(""); load();
  }

  const q = filter.trim().toLowerCase();
  const shown = accts.filter((a) => (showArchived || !a.archivedAt) && (!q || `${a.number} ${a.name}`.toLowerCase().includes(q)));
  const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base";

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
        <h2 className="font-semibold">Import chart of accounts</h2>
        <p className="text-sm text-slate-600">Upload a CSV or paste a list (one account per line, like “5603 Hospitality”). Lines without a number become group headings. Accounts you already have are never overwritten.</p>
        <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" className="text-sm"
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setPreview(null); } }} />
        <textarea rows={4} className={input} placeholder="…or paste here" value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} />
        <button disabled={!text.trim()} onClick={() => runImport(false)} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Preview</button>
        {preview && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
            <p><b>{preview.found}</b> accounts found: <b>{preview.new}</b> new, {preview.alreadyPresent} already in your list.</p>
            {preview.headings.length > 0 && <p className="text-slate-600">Group headings: {preview.headings.join(", ")}</p>}
            {preview.duplicates.length > 0 && (
              <div className="rounded bg-amber-50 p-2 text-amber-900">
                <p className="font-medium">Repeated account numbers (first one kept):</p>
                <ul className="list-disc pl-5">{preview.duplicates.map((d) => <li key={d.number}>{d.number}: kept “{d.kept}”, skipped “{d.skipped}”</li>)}</ul>
                <p className="mt-1 text-xs">You can rename the kept one afterwards.</p>
              </div>
            )}
            {preview.renamed.length > 0 && <p className="text-slate-600">{preview.renamed.length} existing accounts have a different name in the file; yours are kept.</p>}
            <button disabled={preview.new === 0} onClick={() => runImport(true)} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-40">Add {preview.new} accounts</button>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
        <h2 className="font-semibold">Add an account</h2>
        <div className="flex gap-2">
          <input className={`${input} w-28`} placeholder="Number" value={newNum} onChange={(e) => setNewNum(e.target.value)} />
          <input className={input} placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button onClick={add} className="rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white">Add</button>
        </div>
      </section>

      {msg && <p className="rounded-lg bg-slate-100 p-3 text-sm">{msg}</p>}

      <section className="space-y-3">
        <div className="flex items-center gap-3">
          <input className={input} placeholder={`Search ${accts.length} accounts`} value={filter} onChange={(e) => setFilter(e.target.value)} />
          <label className="flex shrink-0 items-center gap-1 text-sm"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Archived</label>
        </div>
        <ul className="divide-y rounded-xl bg-white ring-1 ring-slate-200">
          {shown.map((a) => (
            <li key={a.id} className={`px-4 py-3 ${a.archivedAt ? "opacity-50" : ""}`}>
              {editing === a.id ? (
                <div className="flex gap-2">
                  <input className={input} value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                  <button className="rounded-lg bg-blue-600 px-3 text-sm text-white" onClick={() => patch(a.id, { name: editName })}>Save</button>
                  <button className="px-2 text-sm text-slate-500" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate"><span className="font-mono text-sm text-slate-500">{a.number}</span> {a.name}</p>
                    {a.groupName && <p className="truncate text-xs text-slate-400">{a.groupName}</p>}
                  </div>
                  <div className="flex shrink-0 gap-3 text-sm">
                    <button className="text-blue-600" onClick={() => { setEditing(a.id); setEditName(a.name); }}>Rename</button>
                    <button className="text-slate-600" onClick={() => patch(a.id, { archived: !a.archivedAt })}>{a.archivedAt ? "Restore" : "Archive"}</button>
                  </div>
                </div>
              )}
            </li>
          ))}
          {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">No accounts to show.</li>}
        </ul>
      </section>
    </div>
  );
}
