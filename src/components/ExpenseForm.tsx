"use client";
import PageTitle from "@/components/PageTitle";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { pickChartYear, yearOfDate } from "@/lib/chart-year";
import AccountPicker from "./AccountPicker";
import ZoomImage from "./ZoomImage";

type Conf = "high" | "medium" | "low";
interface Exp {
  id: string; name: string; vendor: string; date: string | null; totalCents: number | null;
  paymentMethod: string | null; cardLast4: string | null; purpose: string; reimbursable: boolean;
  status: "unsubmitted" | "submitted" | "reimbursed"; extractionStatus: "pending" | "ok" | "failed" | "skipped"; extractionError: string | null;
  fieldConfidence: Record<string, Conf> | null;
  flags: { totalsMismatch?: boolean; totalsDiffCents?: number | null; missing?: Record<string, boolean> } | null;
  files: { id: string; kind: "image" | "pdf"; pageCount: number | null }[];
  lineItems: { id: string; description: string; qty: number | null; amountCents: number | null }[];
  allocations: { accountId: string | null; amountCents: number | null }[];
  isDraft: boolean;
}
interface Dup { id: string; name: string; date: string | null }
interface Acct { id: string; number: string; name: string; groupName: string | null; archivedAt: string | null; chartYear: number }
interface Sugg { accountId: string; number: string; name: string; reason: string; source: "history" | "claude" | "habit" | "role" }
interface Alloc { accountId: string; amount: string }
const money = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2));
const fmt = (c: number | null) => (c === null ? "" : `$${(c / 100).toFixed(2)}`);

export default function ExpenseForm({ id, mode }: { id: string; mode: "review" | "edit" }) {
  const router = useRouter();
  const [exp, setExp] = useState<Exp | null>(null);
  const [dups, setDups] = useState<Dup[]>([]);
  const [form, setForm] = useState({ name: "", vendor: "", date: "", total: "", paymentMethod: "", purpose: "", reimbursable: false, status: "unsubmitted" as Exp["status"] });
  const touched = useRef(new Set<string>());
  const stage = useRef<"none" | "pending" | "done">("none");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [allAccts, setAllAccts] = useState<Acct[]>([]);
  const [yearNote, setYearNote] = useState("");
  const [sugg, setSugg] = useState<Sugg[]>([]);
  const [frequent, setFrequent] = useState<string[]>([]);
  const [suggLoading, setSuggLoading] = useState(false);
  const [allocs, setAllocs] = useState<Alloc[]>([{ accountId: "", amount: "" }]);
  const allocTouched = useRef(false);
  const topSuggestion = useRef<string | null>(null);
  const suggFetchedFor = useRef("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/expenses/${id}`);
    if (!res.ok) return;
    const { expense, duplicates } = (await res.json()) as { expense: Exp; duplicates: Dup[] };
    setExp(expense);
    setDups(duplicates);
    // Fill from server on first load and once extraction finishes; never clobber fields the user touched.
    if (stage.current === "none" || (stage.current === "pending" && expense.extractionStatus !== "pending")) {
      const next = {
        name: expense.name, vendor: expense.vendor, date: expense.date ?? "", total: money(expense.totalCents),
        paymentMethod: [expense.paymentMethod, expense.cardLast4 ? `…${expense.cardLast4}` : ""].filter(Boolean).join(" "),
        purpose: expense.purpose, reimbursable: expense.reimbursable, status: expense.status,
      };
      setForm((f) => Object.fromEntries(Object.entries(next).map(([k, v]) => [k, touched.current.has(k) ? f[k as keyof typeof f] : v])) as typeof f);
      stage.current = expense.extractionStatus === "pending" ? "pending" : "done";
      if (expense.allocations.length > 0) {
        allocTouched.current = true;
        setAllocs(expense.allocations.map((a) => ({ accountId: a.accountId ?? "", amount: a.amountCents === null ? "" : money(a.amountCents) })));
      }
    }
  }, [id]);

  useEffect(() => {
    fetch("/api/accounts").then((r) => r.json()).then((d) => setAllAccts(d.accounts ?? []));
  }, []);

  // The receipt's date decides which year's chart of accounts is offered.
  const chartYear = pickChartYear(allAccts.map((a) => a.chartYear), yearOfDate(form.date));
  const accts = useMemo(() => allAccts.filter((a) => a.chartYear === chartYear), [allAccts, chartYear]);

  const loadSuggestions = useCallback(async (o?: { vendor: string; name: string; total: string; date?: string }) => {
    setSuggLoading(true);
    try {
      const qs = o ? `?${new URLSearchParams({ vendor: o.vendor, name: o.name, total: o.total, ...(o.date ? { date: o.date } : {}) })}` : "";
      const res = await fetch(`/api/expenses/${id}/suggestions${qs}`);
      if (!res.ok) return;
      const { suggestions, frequent: freq } = (await res.json()) as { suggestions: Sugg[]; frequent?: string[] };
      setSugg(suggestions);
      setFrequent(freq ?? []);
      if (suggestions[0]) {
        topSuggestion.current = suggestions[0].accountId;
        // Preselect the top suggestion unless the user already chose something.
        if (!allocTouched.current) setAllocs([{ accountId: suggestions[0].accountId, amount: "" }]);
      }
    } finally {
      setSuggLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (exp?.extractionStatus !== "pending") return;
    const t = setInterval(load, 1000);
    return () => clearInterval(t);
  }, [exp?.extractionStatus, load]);

  useEffect(() => {
    if (!exp || exp.extractionStatus === "pending" || exp.allocations.length > 0) return;
    if (suggFetchedFor.current === exp.id + exp.extractionStatus) return;
    suggFetchedFor.current = exp.id + exp.extractionStatus;
    // The server reads the saved vendor, so give it the extracted values (not yet edited ones).
    loadSuggestions();
  }, [exp, loadSuggestions]);

  // If the date moves the receipt into a different year's chart, carry the chosen accounts over
  // by account number; anything with no match is cleared so it can't be saved against the wrong year.
  const prevYear = useRef<number | null>(null);
  useEffect(() => {
    if (chartYear === null || allAccts.length === 0) return;
    const before = prevYear.current;
    prevYear.current = chartYear;
    if (before === null || before === chartYear) return;
    const byId = new Map(allAccts.map((a) => [a.id, a]));
    const byNumber = new Map(allAccts.filter((a) => a.chartYear === chartYear).map((a) => [a.number, a.id]));
    let lost = "";
    setAllocs((cur) =>
      cur.map((a) => {
        const old = byId.get(a.accountId);
        if (!old || old.chartYear === chartYear) return a;
        const mapped = byNumber.get(old.number);
        if (!mapped) lost = `${old.number} ${old.name}`;
        return { ...a, accountId: mapped ?? "" };
      }),
    );
    setYearNote(lost ? `${lost} isn't in the ${chartYear} chart. Please choose another account.` : "");
    loadSuggestions({ vendor: form.vendor, name: form.name, total: form.total, date: form.date });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartYear, allAccts]);

  // When the user edits the vendor, ask again with what they typed.
  const lastVendor = useRef<string | null>(null);
  function vendorBlur() {
    const v = form.vendor.trim();
    if (!v || exp?.extractionStatus === "pending") return;
    if (lastVendor.current === null && !touched.current.has("vendor")) { lastVendor.current = v; return; }
    if (v === lastVendor.current) return;
    lastVendor.current = v;
    loadSuggestions({ vendor: v, name: form.name, total: form.total, date: form.date });
  }

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    touched.current.add(k);
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function save() {
    setSaving(true);
    setError("");
    const res = await fetch(`/api/expenses/${id}`, {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: form.name, vendor: form.vendor, date: form.date || null, total: form.total || null, paymentMethod: form.paymentMethod || null, purpose: form.purpose, reimbursable: form.reimbursable, status: form.status,
        allocations: allocs.filter((a) => a.accountId).map((a) => ({ accountId: a.accountId, amount: allocs.length > 1 ? a.amount : null })),
        suggestedAccountId: topSuggestion.current }),
    });
    if (res.ok) router.push("/expenses");
    else { setError((await res.json().catch(() => ({}))).error ?? "Could not save. Check the fields and try again."); setSaving(false); }
  }

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    setUploading(true);
    const fd = new FormData();
    Array.from(list).forEach((f) => fd.append("files", f));
    const res = await fetch(`/api/expenses/${id}/files`, { method: "POST", body: fd });
    if (!res.ok) setError((await res.json()).error ?? "Upload failed");
    setUploading(false);
    load();
  }

  async function reread() {
    const res = await fetch(`/api/expenses/${id}/extract`, { method: "POST" });
    if (!res.ok) { setError((await res.json()).error ?? "Could not re-read"); return; }
    touched.current.clear();
    stage.current = "none";
    load();
  }

  async function discard() {
    if (!confirm("Discard this receipt?")) return;
    await fetch(`/api/expenses/${id}`, { method: "DELETE" });
    router.push("/expenses");
  }

  if (!exp) return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-8 w-48" /><div className="skeleton h-56" /><div className="skeleton h-12" /><div className="skeleton h-12" />
    </div>
  );

  const low = (field: string, empty: boolean) => {
    if (exp.extractionStatus !== "ok") return false;
    return empty || exp.fieldConfidence?.[field] === "low" || exp.fieldConfidence?.[field] === "medium";
  };
  const ring = (field: string, empty: boolean) =>
    low(field, empty) && !touched.current.has(field === "payment_method" ? "paymentMethod" : field) ? "field-flag" : "";
  const input = "field";
  const label = "label";
  const pending = exp.extractionStatus === "pending";

  const paidWith = (own: boolean) =>
    `inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-[15px] transition ${form.reimbursable === own ? "bg-ink font-medium text-porcelain" : "bg-alabaster-50 text-ink ring-1 ring-inset ring-alabaster hover:bg-alabaster"}`;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <PageTitle>{mode === "review" ? "Check receipt" : "Edit expense"}</PageTitle>
        {mode === "review" && <Link href="/" className="btn btn-ghost shrink-0 !text-brand">Later</Link>}
      </div>

      <div className="space-y-3">
        {exp.files.map((f) =>
          f.kind === "pdf" ? (
            Array.from({ length: f.pageCount ?? 1 }, (_, i) => (
              <ZoomImage key={`${f.id}-${i}`} src={`/api/files/${f.id}?page=${i + 1}`} alt={`Receipt PDF page ${i + 1}`} />
            ))
          ) : (
            <ZoomImage key={f.id} src={`/api/files/${f.id}`} alt="Receipt" />
          ),
        )}
        <label className="flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-3 text-center text-sm font-medium text-slate-600 transition hover:border-peach-400 hover:bg-peach-50 focus-within:ring-2 focus-within:ring-ink/20">
          {uploading ? "Uploading…" : "+ Add another photo or page"}
          <input type="file" multiple accept="image/*,.heic,.heif,application/pdf" className="hidden" onChange={(e) => addFiles(e.target.files)} />
        </label>
      </div>

      {pending && <p role="status" className="alert alert-info">Reading receipt… you can start filling in fields.</p>}
      {exp.extractionStatus === "ok" && (
        <p role="status" className="alert alert-info">✓ We read this receipt. Check the four fields below; anything we weren’t sure of is highlighted.</p>
      )}
      {exp.extractionStatus === "failed" && (
        <p role="alert" className="alert alert-error">
          Couldn’t read this receipt automatically. Fill it in yourself, or <button className="font-semibold underline" onClick={reread}>try again</button>.
          {exp.extractionError && <span className="mt-1 block break-words text-sm text-red-700">Reason: {exp.extractionError}</span>}
        </p>
      )}
      {exp.extractionStatus === "skipped" && (
        <p className="alert alert-neutral">Automatic reading is off (no API key). Fill in the fields below.</p>
      )}
      {exp.flags?.totalsMismatch && (
        <p role="alert" className="alert alert-warn">
          Check the amounts: line items + tax + tip are off from the total by {fmt(Math.abs(exp.flags.totalsDiffCents ?? 0))}. Nothing was changed.
        </p>
      )}
      {dups.length > 0 && (
        <p role="alert" className="alert alert-warn">
          Possible duplicate: you already have “{dups[0].name}” with the same vendor, date and total.
        </p>
      )}

      <div><label htmlFor="f-vendor" className={label}>Where</label>
        <input id="f-vendor" className={`${input} ${ring("vendor", !form.vendor)}`} autoComplete="organization" value={form.vendor} onChange={(e) => set("vendor", e.target.value)} onBlur={vendorBlur} /></div>
      <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
        <div><label htmlFor="f-date" className={label}>Date</label>
          <input id="f-date" type="date" className={`${input} ${ring("date", !form.date)}`} value={form.date} onChange={(e) => set("date", e.target.value)} /></div>
        <div><label htmlFor="f-total" className={label}>Total ($)</label>
          <input id="f-total" inputMode="decimal" className={`${input} ${ring("total", !form.total)}`} value={form.total} onChange={(e) => set("total", e.target.value)} /></div>
      </div>
      <AccountPicker
        accts={accts} sugg={sugg} frequent={frequent} loading={suggLoading} allocs={allocs} total={form.total}
        onChange={(a) => { allocTouched.current = true; setAllocs(a); }}
        input={input} label={label}
      />
      {yearNote && <p role="status" className="alert alert-warn">{yearNote}</p>}
      {chartYear !== null && new Set(allAccts.map((a) => a.chartYear)).size > 1 && (
        <p className="hint -mt-3">Using the {chartYear} chart of accounts (based on the receipt date).</p>
      )}
      {!pending && !suggLoading && !allocs.some((x) => x.accountId) && (
        <p role="status" className="alert alert-warn">No account picked. You can still save, but this expense’s packet page will say “No account”.</p>
      )}

      <details className="card" open={mode === "edit" || undefined}>
        <summary className="min-h-[44px] cursor-pointer content-center font-semibold text-terracotta-dark">More details (name, note, paid with, status{exp.lineItems.length > 0 ? ", items" : ""})</summary>
        <div className="mt-3 space-y-4">
          <div><label htmlFor="f-name" className={label}>Expense name</label>
            <input id="f-name" className={input} value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div><label htmlFor="f-purpose" className={label}>Business purpose / notes</label>
            <textarea id="f-purpose" rows={3} className={input} value={form.purpose} onChange={(e) => set("purpose", e.target.value)} placeholder="Who was it for and why?" /></div>
          <div>
            <p id="f-paid" className={label}>Paid with</p>
            <div role="group" aria-labelledby="f-paid" className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!form.reimbursable} onClick={() => set("reimbursable", false)} className={paidWith(false)}>Church card</button>
              <button type="button" aria-pressed={form.reimbursable} onClick={() => set("reimbursable", true)} className={paidWith(true)}>My own money</button>
            </div>
            <p className="hint">“My own money” means the church pays you back.</p>
          </div>
          <div><label htmlFor="f-status" className={label}>Status</label>
            <select id="f-status" className={input} value={form.status} onChange={(e) => set("status", e.target.value as Exp["status"])}>
              <option value="unsubmitted">Not handed in</option><option value="submitted">Handed in</option><option value="reimbursed">Paid back</option>
            </select></div>

          {exp.lineItems.length > 0 && (
            <div>
              <p className={label}>Line items ({exp.lineItems.length})</p>
              <ul className="divide-y text-sm">
                {exp.lineItems.map((li) => (
                  <li key={li.id} className="flex justify-between gap-3 py-1.5"><span>{li.qty && li.qty !== 1 ? `${li.qty} × ` : ""}{li.description}</span><span className="tabular-nums">{fmt(li.amountCents)}</span></li>
                ))}
              </ul>
            </div>
          )}
          <div className="space-y-1 border-t pt-3">
            {(exp.extractionStatus === "ok" || exp.extractionStatus === "failed") && (
              <button onClick={reread} className="btn btn-ghost btn-sm w-full">Re-read receipt with all pages</button>
            )}
            <button onClick={discard} className="btn btn-sm w-full text-red-700 hover:bg-red-50">{mode === "review" ? "Discard" : "Delete expense"}</button>
          </div>
        </div>
      </details>

      {error && <p role="alert" className="alert alert-error">{error}</p>}
      <div className="pt-2">
        <button onClick={save} disabled={saving} className="btn btn-primary btn-lg">
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
