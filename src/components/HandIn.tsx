"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageTitle from "./PageTitle";
import AccountSelect from "./AccountSelect";
import { shortDate } from "@/lib/dates";
import { centsToInput, formatCents } from "@/lib/money";
import { pickChartYear, yearOfDate } from "@/lib/chart-year";
import { MAX_FILTER_IDS, handInQuery, handInTotals } from "@/lib/hand-in";

export interface HandInItem {
  id: string; title: string; label: string | null; hasAccount: boolean;
  name: string; vendor: string; date: string | null; totalCents: number | null; paymentMethod: string | null; purpose: string; reimbursable: boolean;
}
interface Acct { id: string; number: string; name: string; groupName: string | null; archivedAt: string | null; chartYear: number }
type Kind = "packet" | "csv" | "xlsx";

/**
 * Tick what to hand in now and create the PDF. Receipts with no account start unticked and can get one
 * right here. The PDF opens first; then the ticked expenses are marked handed in (with an undo).
 */
export default function HandIn({ items }: { items: HandInItem[] }) {
  const router = useRouter();
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(items.filter((e) => e.hasAccount).map((e) => e.id)));
  const [accts, setAccts] = useState<Acct[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);
  const [summary, setSummary] = useState(true);
  const [order, setOrder] = useState<"date_asc" | "account">("date_asc");
  const [markSubmitted, setMarkSubmitted] = useState(true);
  const [mail, setMail] = useState<{ available: boolean; to: string }>({ available: false, to: "" });
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string; undoIds?: string[] } | null>(null);
  const handedIn = useRef<string[]>([]);

  useEffect(() => {
    fetch("/api/accounts").then((r) => r.json()).then((d) => setAccts(d.accounts ?? [])).catch(() => {});
    fetch("/api/settings").then((r) => r.json()).then((d) => setMail({ available: !!d.emailAvailable, to: d.settings?.reportEmails ?? "" })).catch(() => {});
  }, []);

  // After a refresh the handed-in expenses leave the list; forget their ticks.
  useEffect(() => {
    const ids = new Set(items.map((e) => e.id));
    setTicked((cur) => new Set([...cur].filter((id) => ids.has(id))));
  }, [items]);

  const years = useMemo(() => accts.map((a) => a.chartYear), [accts]);
  const chosen = items.filter((e) => ticked.has(e.id));
  const totals = handInTotals(chosen);
  const noAccount = items.filter((e) => !e.hasAccount);
  const tickedNoAccount = chosen.filter((e) => !e.hasAccount).length;
  const q = handInQuery(chosen.map((e) => e.id), items.map((e) => e.id));
  const allTicked = items.length > 0 && chosen.length === items.length;

  const toggle = (id: string) => setTicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setTicked(allTicked ? new Set() : new Set(items.map((e) => e.id)));

  async function pickAccount(e: HandInItem, accountId: string) {
    if (!accountId) return;
    setSaving(e.id); setRowError(null);
    try {
      // Read it fresh, so an edit or status change made elsewhere since this page loaded isn't undone.
      const cur = await fetch(`/api/expenses/${e.id}`);
      if (!cur.ok) throw new Error((await cur.json().catch(() => ({}))).error ?? "Couldn’t load this expense.");
      const { expense: x } = (await cur.json()) as { expense: { name: string; vendor: string; date: string | null; totalCents: number | null; paymentMethod: string | null; purpose: string; reimbursable: boolean; status: string } };
      const res = await fetch(`/api/expenses/${e.id}`, {
        method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: x.name, vendor: x.vendor, date: x.date, total: x.totalCents === null ? null : centsToInput(x.totalCents),
          paymentMethod: x.paymentMethod, purpose: x.purpose, reimbursable: x.reimbursable, status: x.status,
          allocations: [{ accountId, amount: null }], suggestedAccountId: null,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn’t save the account.");
      setTicked((cur) => new Set(cur).add(e.id));
      router.refresh();
    } catch (err) {
      setRowError({ id: e.id, text: err instanceof Error && err.message !== "Failed to fetch" ? err.message : "Couldn’t save the account. Check your connection." });
    } finally {
      setSaving(null);
    }
  }

  const exportUrl = (kind: Kind, query: string, forEmail = false) => {
    const p = new URLSearchParams(query);
    p.set("sort", order);
    if (kind === "packet" && !summary) p.set("summary", "0");
    if (forEmail && markSubmitted) p.set("submit", "1");
    return `/api/export/${kind}?${p.toString().replace(/%2C/g, ",")}`;
  };

  function download(kind: Kind) {
    if (!("query" in q)) return;
    const query = q.query;
    const ids = chosen.map((e) => e.id);
    setMsg(null);
    // Start synchronously (Safari blocks pop-ups opened after an await).
    const url = exportUrl(kind, query);
    if (kind === "packet") {
      if (!window.open(url, "_blank")) window.location.assign(url);
      // The PDF request reads the list first, so wait before marking them handed in.
      if (markSubmitted) setTimeout(() => void markAfterPdf(query, ids), 2500);
    } else {
      const a = document.createElement("a");
      a.href = url; a.download = "";
      document.body.appendChild(a); a.click(); a.remove();
    }
  }

  async function markAfterPdf(query: string, ids: string[]) {
    try {
      const res = await fetch("/api/export/mark-submitted", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "try again");
      handedIn.current = ids;
      setMsg({ kind: "ok", text: `Handed in ${d.updated} expense${d.updated === 1 ? "" : "s"}.`, undoIds: ids.length <= MAX_FILTER_IDS ? ids : undefined });
      router.refresh();
    } catch (err) {
      setMsg({ kind: "error", text: `The PDF opened, but marking them handed in failed: ${err instanceof Error && err.message !== "Failed to fetch" ? err.message : "check your connection and try again"}.` });
    }
  }

  async function undo(ids: string[]) {
    const res = await fetch("/api/expenses/bulk", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: `ids=${ids.join(",")}`, status: "unsubmitted", expectedCount: ids.length }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg({ kind: "error", text: d.error ?? "Couldn’t undo." }); return; }
    setTicked(new Set(ids));
    setMsg({ kind: "ok", text: `Undone: ${d.updated} back to not handed in.` });
    router.refresh();
  }

  async function emailPacket() {
    if (!("query" in q)) return;
    const ids = chosen.map((e) => e.id);
    setSending(true); setMsg(null);
    const res = await fetch("/api/export/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: exportUrl("packet", q.query, true).split("?")[1] ?? "" }) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setSending(false);
    if (!res?.ok) { setMsg({ kind: "error", text: d?.error ?? "Couldn’t send the email." }); return; }
    setMsg({ kind: "ok", text: `Emailed ${d.count} expense${d.count === 1 ? "" : "s"} to ${d.sentTo.join(", ")}. You were copied.${markSubmitted ? " They’re now handed in." : ""}`, undoIds: markSubmitted && ids.length <= MAX_FILTER_IDS ? ids : undefined });
    if (markSubmitted) router.refresh();
  }

  return (
    <main className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <PageTitle>Hand in</PageTitle>
        <Link href="/expenses" className="btn btn-ghost !text-brand">Cancel</Link>
      </div>

      {msg && (
        <p role={msg.kind === "error" ? "alert" : "status"} className={`alert ${msg.kind === "error" ? "alert-error" : "alert-info"}`}>
          {msg.text}{" "}
          {msg.undoIds && <button onClick={() => undo(msg.undoIds!)} className="inline-flex min-h-[44px] items-center font-semibold underline">Undo</button>}
        </p>
      )}

      {items.length === 0 ? (
        <div className="card py-10 text-center">
          <p className="font-medium">Nothing to hand in</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Everything you’ve added has been handed in. Mileage has its own report on the Mileage tab.</p>
          <Link href="/expenses?status=submitted" className="btn btn-secondary mt-4">See what’s handed in</Link>
        </div>
      ) : (
        <>
          {noAccount.length > 0 && (
            <p className="alert alert-warn">
              <b>{noAccount.length} {noAccount.length === 1 ? "receipt needs" : "receipts need"} an account.</b> Pick one below, or leave {noAccount.length === 1 ? "it" : "them"} unticked to hand in later.
            </p>
          )}

          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Choose what to hand in</h2>
            <button onClick={toggleAll} className="btn btn-ghost btn-sm !text-sage-deep">{allTicked ? "Untick all" : "Select all"}</button>
          </div>
          <ul className="list">
            {items.map((e) => {
              const on = ticked.has(e.id);
              const year = pickChartYear(years, yearOfDate(e.date));
              return (
                <li key={e.id} className="px-4 py-3">
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                    <input type="checkbox" checked={on} onChange={() => toggle(e.id)} className="h-6 w-6 shrink-0 accent-terracotta-deep" />
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-semibold">{e.title}</span>
                        {e.reimbursable && <span className="shrink-0 rounded-md bg-terracotta-10 px-1.5 py-0.5 text-xs font-bold text-terracotta-dark">Pay me back</span>}
                      </span>
                      <span className="block truncate text-sm text-slate-500">{[shortDate(e.date), e.label].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatCents(e.totalCents)}</span>
                  </label>
                  {!e.hasAccount && (
                    <div className="ml-9 mt-1.5">
                      {accts.length === 0 ? (
                        <p className="text-sm text-amber-900">⚠ No account. <Link href={`/expenses/${e.id}`} className="font-semibold underline">Open it</Link></p>
                      ) : (
                        <AccountSelect accounts={accts.filter((a) => a.chartYear === year)} value="" onChange={(id) => pickAccount(e, id)}
                          placeholder={saving === e.id ? "Saving…" : "⚠ Choose account"} className="!min-h-[44px] !border-amber-400 !bg-amber-50 !py-2 text-[15px] font-semibold !text-amber-900" />
                      )}
                      {on && <p className="mt-1 text-sm text-amber-900">Ticked without an account: its page will say “No account”.</p>}
                      {rowError?.id === e.id && <p role="alert" className="mt-1 text-sm text-red-700">{rowError.text}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <details className="card">
            <summary className="min-h-[44px] cursor-pointer content-center font-semibold text-terracotta-dark">More options</summary>
            <div className="mt-3 space-y-3">
              <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" className="h-6 w-6 accent-ink" checked={summary} onChange={(e) => setSummary(e.target.checked)} />Include a summary page</label>
              <div>
                <label htmlFor="hi-order" className="label">Order</label>
                <select id="hi-order" className="field" value={order} onChange={(e) => setOrder(e.target.value as typeof order)}>
                  <option value="date_asc">By date</option><option value="account">Grouped by account</option>
                </select>
              </div>
              <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" className="h-6 w-6 accent-ink" checked={markSubmitted} onChange={(e) => setMarkSubmitted(e.target.checked)} />Mark them handed in</label>
              {mail.available && (mail.to ? (
                <>
                  <button onClick={emailPacket} disabled={!("query" in q) || sending} className="btn btn-secondary w-full">{sending ? "Sending…" : "Email the PDF"}</button>
                  <p className="text-sm text-slate-500">Sends to {mail.to}, with a copy to you.</p>
                </>
              ) : (
                <p className="text-sm text-slate-500">To email reports, add where they go in <Link href="/settings" className="font-medium text-brand underline">Settings</Link>.</p>
              ))}
              <div>
                <p className="label">Spreadsheet (data only)</p>
                <div className="flex gap-2">
                  <button onClick={() => download("csv")} disabled={!("query" in q)} className="btn btn-secondary flex-1">CSV</button>
                  <button onClick={() => download("xlsx")} disabled={!("query" in q)} className="btn btn-secondary flex-1">XLSX</button>
                </div>
              </div>
            </div>
          </details>

          <div aria-hidden className="h-32" />
          <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 border-t border-espresso/10 bg-porcelain/95 px-4 pb-3 pt-3 backdrop-blur">
            <div className="mx-auto max-w-xl">
              {"error" in q && chosen.length > 0 && <p role="alert" className="alert alert-warn mb-2">{q.error}</p>}
              {tickedNoAccount > 0 && <p className="mb-2 text-center text-sm text-amber-900">{tickedNoAccount} ticked without an account.</p>}
              <button onClick={() => download("packet")} disabled={!("query" in q)} className="btn btn-primary btn-lg">
                Create PDF · {chosen.length} {chosen.length === 1 ? "item" : "items"} · {formatCents(totals.totalCents)}
              </button>
              <p className="mt-2 text-center text-[13px] text-slate-500">
                Church card {formatCents(totals.cardCents)} · Pay me back {formatCents(totals.ownCents)}
                {markSubmitted && <><br />They’ll be marked handed in. You can undo this.</>}
              </p>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
