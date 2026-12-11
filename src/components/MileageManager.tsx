"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { datePreset } from "@/lib/date-presets";
import { formatCents } from "@/lib/money";
import { formatRate, rangeLabel, rowCents, rowMeta } from "@/lib/mileage-view";
import { singleFlight } from "@/lib/single-flight";
import { routeLabel } from "@/lib/usual-trips";
import SwipeRow from "./SwipeRow";
import TripSheet, { type RateRange, type Trip } from "./TripSheet";
import { OPEN_TRIP_EVENT } from "./QuickCapture";

interface RateCheck { due: boolean; newYear: boolean; daysSince: number | null; irsUrl: string; current: number | null }
interface Summary { trips: number; totalMilesX100: number; unrated: number; cents: number }

const miles = (x: number) => (x / 100).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Calendar-style date parts: month (with a 2-digit year when it isn't this year) over the day number. */
function dateParts(d: string) {
  const dt = new Date(d + "T12:00:00");
  const month = dt.toLocaleDateString("en-US", { month: "short" }).toUpperCase();
  const yr = dt.getFullYear() === new Date().getFullYear() ? "" : ` ’${String(dt.getFullYear()).slice(2)}`;
  return { month: month + yr, day: dt.getDate() };
}
type Period = "this_month" | "last_month" | "this_year" | "last_year" | "all" | "custom";
const PERIODS: [Period, string][] = [["this_month", "This month"], ["last_month", "Last month"], ["this_year", "This year"], ["last_year", "Last year"], ["all", "All"], ["custom", "Custom dates"]];

/**
 * A bottom sheet for a short choice (EXPERIENCE.md › Interaction Primitives), as StatusSheet does it: backdrop,
 * dialog, body scroll lock, Escape closes, focus into the panel and back to the opener on close.
 */
function BottomSheet({ title, sub, onClose, children }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (k: KeyboardEvent) => { if (k.key === "Escape") close.current(); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      setTimeout(() => opener?.focus?.(), 0);
    };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 bg-ink-800/45" onClick={() => close.current()} aria-hidden />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className="absolute inset-x-0 bottom-0 mx-auto max-w-xl rounded-t-[22px] bg-porcelain px-[18px] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 focus:outline-none">
        <div aria-hidden className="mx-auto mb-3.5 h-[5px] w-10 rounded-full bg-slate-400" />
        <h2 className="font-display text-xl font-extrabold">{title}</h2>
        {sub && <p className="text-[15px] text-slate-600">{sub}</p>}
        <div className="mt-4">{children}</div>
        <button type="button" onClick={() => close.current()} className="btn btn-ghost mt-2 w-full text-base">Close</button>
      </div>
    </div>,
    document.body,
  );
}

export default function MileageManager({ startWithNewTrip = false }: { startWithNewTrip?: boolean }) {
  const [period, setPeriod] = useState<Period>("this_month");
  const [custom, setCustom] = useState(() => datePreset("this_month"));
  const [trips, setTrips] = useState<Trip[]>([]);
  const [rates, setRates] = useState<RateRange[]>([]);
  const hasRates = rates.length > 0;
  // The last year of trips, whatever period is shown: the trip sheet's recent places and last stop today.
  const [history, setHistory] = useState<Trip[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [anyTrips, setAnyTrips] = useState(true);
  const [summary, setSummary] = useState<Summary>({ trips: 0, totalMilesX100: 0, unrated: 0, cents: 0 });
  const [sheet, setSheet] = useState<{ trip: Trip | null; confirmDelete?: boolean } | null>(startWithNewTrip ? { trip: null } : null);
  const [reportOpen, setReportOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [listErr, setListErr] = useState("");
  const [rateCheck, setRateCheck] = useState<RateCheck | null>(null);

  const rangeFor = useCallback((): { from: string; to: string } => (period === "all" ? { from: "", to: "" } : period === "custom" ? custom : datePreset(period)), [period, custom]);
  // The range the shown data is for: the label and the report follow the data, not a period still loading.
  const [range, setRange] = useState<{ from: string; to: string }>({ from: "", to: "" });
  // The period whose data is on screen (null before the first answer): a failed load puts the dropdown back to it.
  const [shownPeriod, setShownPeriod] = useState<Period | null>(null);
  // The same, for the load callback without making it re-run (and refetch) on every answer.
  const shown = useRef<{ period: Period; range: { from: string; to: string } } | null>(null);
  // Only the newest request may update the tab: a slow answer for an earlier period is dropped.
  const loadSeq = useRef(0);
  // Set when a failed load puts the dropdown back: that data is already on screen, so the change doesn't refetch.
  const skipLoad = useRef(false);
  const load = useCallback(async () => {
    const r = rangeFor();
    if (period === "custom" && (!r.from || !r.to || r.to < r.from)) return;
    const mine = ++loadSeq.current;
    const p = new URLSearchParams();
    if (r.from) p.set("from", r.from);
    if (r.to) p.set("to", r.to);
    try {
      const res = await fetch(`/api/mileage?${p}`);
      if (!res.ok) throw new Error(String(res.status));
      const d = await res.json();
      if (mine !== loadSeq.current) return;
      shown.current = { period, range: r };
      setRange(r); setShownPeriod(period); setListErr(""); setTrips(d.trips ?? []); setSummary(d.summary); setRates(d.rates ?? []); setRateCheck(d.rateCheck ?? null); setIsAdmin(!!d.isAdmin);
      setAnyTrips(d.anyTrips !== false); setLoadErr(""); setLoaded(true);
    } catch {
      if (mine !== loadSeq.current) return;
      setLoadErr("Couldn’t load your trips. Check your connection and try again.");
      // Put the dropdown back on the period still shown (and its custom dates), so it matches the card and rows.
      const was = shown.current;
      if (was) {
        if (was.period !== period || r.from !== was.range.from || r.to !== was.range.to) skipLoad.current = true;
        setPeriod(was.period);
        if (was.period === "custom") setCustom((c) => (c.from === was.range.from && c.to === was.range.to ? c : was.range));
      }
    }
  }, [period, rangeFor]);
  useEffect(() => {
    if (skipLoad.current) { skipLoad.current = false; return; }
    load();
  }, [load]);
  const loadHistory = useCallback(async () => {
    const from = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
    const d = await fetch(`/api/mileage?from=${from}`).then((r) => r.json()).catch(() => ({}));
    setHistory(d.trips ?? []);
  }, []);
  useEffect(() => { loadHistory(); }, [loadHistory]);
  // The + button's "Log a trip" while already on this page.
  useEffect(() => {
    const open = () => { setListErr(""); setSheet({ trip: null }); };
    window.addEventListener(OPEN_TRIP_EVENT, open);
    return () => window.removeEventListener(OPEN_TRIP_EVENT, open);
  }, []);
  const reload = () => { load(); loadHistory(); };

  const exportUrl = (kind: string) => { const p = new URLSearchParams(); if (range.from) p.set("from", range.from); if (range.to) p.set("to", range.to); return `/api/mileage/export/${kind}?${p}`; };

  const [mail, setMail] = useState<{ available: boolean; to: string }>({ available: false, to: "" });
  const [mailBusy, setMailBusy] = useState(false);
  const [mailMsg, setMailMsg] = useState("");
  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then((d) => setMail({ available: !!d.emailAvailable, to: d.settings?.reportEmails ?? "" })).catch(() => {});
  }, []);
  async function emailReport() {
    setMailBusy(true); setMailMsg("");
    const res = await fetch("/api/mileage/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: range.from || undefined, to: range.to || undefined }) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setMailBusy(false);
    setMailMsg(res?.ok ? `Emailed the report to ${d.sentTo.join(", ")}. You were copied.` : d.error ?? "Couldn’t send the email.");
  }

  /** Saves a copy of the stored trip dated today. Returns an error message, or null when it worked. */
  async function repeatNow(t: Trip): Promise<string | null> {
    const res = await fetch("/api/mileage", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date: isoDay(new Date()), miles: String(t.milesX100 / 100), roundTrip: t.roundTrip, description: t.description, startLocation: t.startLocation, endLocation: t.endLocation, startLat: t.startLat, startLon: t.startLon, endLat: t.endLat, endLon: t.endLon }) }).catch(() => null);
    if (!res?.ok) return (res && (await res.json().catch(() => ({}))).error) || "Couldn’t repeat the trip. Check your connection and try again.";
    reload();
    return null;
  }
  // One at a time, shared by the swipe action and the trip sheet: a second call while one is saving is ignored.
  // The ref keeps the guard across renders and always runs the latest repeatNow.
  const repeatNowRef = useRef(repeatNow);
  repeatNowRef.current = repeatNow;
  const repeat = useRef(singleFlight((t: Trip) => repeatNowRef.current(t))).current;
  /** Deletes the trip. Returns an error message, or null when it worked. */
  async function remove(t: Trip): Promise<string | null> {
    const res = await fetch(`/api/mileage/${t.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return (res && (await res.json().catch(() => ({}))).error) || "Couldn’t delete the trip. Check your connection and try again.";
    reload();
    return null;
  }
  /** After a sheet action: close the sheet when it worked; an error stays in the sheet. */
  const openSheet = (s: { trip: Trip | null; confirmDelete?: boolean }) => { setListErr(""); setSheet(s); };
  const done = (e: string | null) => { if (!e) setSheet(null); return e; };

  // Custom dates: a draft in the sheet; "Show trips" applies it. Cancelling leaves the period as it was.
  const [draft, setDraft] = useState(custom);
  const openCustom = () => { setDraft(custom); setCustomOpen(true); };
  const draftBad = !draft.from || !draft.to || draft.to < draft.from;
  function pickPeriod(v: Period) {
    if (v === "custom") openCustom();
    else setPeriod(v);
  }

  const label = rangeLabel(range.from, range.to, isoDay(new Date()), trips);
  const rateShown = rateCheck?.current ?? rates[0]?.rateX10000 ?? null;
  const logTrip = <button type="button" onClick={() => openSheet({ trip: null })} className="btn btn-primary mt-3 w-full text-base">Log a trip</button>;

  return (
    <div className="space-y-4">
      {loaded && !hasRates && (
        <div className="alert alert-warn flex items-center justify-between gap-3 text-[15px]">
          <p>No mileage rate yet. Trips save; dollars show once it’s set.</p>
          {isAdmin
            ? <Link href="/settings/mileage" className="inline-flex min-h-[44px] shrink-0 items-center font-semibold underline">Set rate</Link>
            : <span className="shrink-0 font-semibold">Ask your admin</span>}
        </div>
      )}

      {loaded && hasRates && rateCheck?.due && rateShown !== null && (
        <div className="alert alert-warn flex items-center justify-between gap-3 text-[15px]">
          <p>Is ${formatRate(rateShown)} still the IRS rate?</p>
          <Link href="/settings/mileage" className="inline-flex min-h-[44px] shrink-0 items-center font-semibold underline">Check</Link>
        </div>
      )}

      <div className="card" aria-busy={!loaded}>
        <div className="flex items-center justify-between gap-3">
          <div className="relative">
            <select aria-label="Period" value={customOpen ? "custom" : period} onChange={(e) => pickPeriod(e.target.value as Period)}
              className="min-h-[44px] appearance-none rounded-xl bg-alabaster-50 py-2 pl-4 pr-9 text-base text-ink ring-1 ring-inset ring-alabaster focus:outline-none focus-visible:ring-2 focus-visible:ring-terracotta/60">
              {PERIODS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
            <span aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-ink">▾</span>
          </div>
          {loaded && summary.trips > 0 && (
            <button type="button" onClick={() => { setMailMsg(""); setReportOpen(true); }} className="inline-flex min-h-[44px] items-center text-base font-semibold text-brand underline">Make report</button>
          )}
        </div>
        {loaded ? (
          <>
            <div className="mt-3 text-4xl font-extrabold tabular-nums">{formatCents(summary.cents)}</div>
            <p className="text-[15px] text-slate-600">
              {miles(summary.totalMilesX100)} miles · {summary.trips} trip{summary.trips === 1 ? "" : "s"}
              {label && (shownPeriod === "custom"
                ? <> · <button type="button" onClick={openCustom} aria-label={`${label}, change dates`} className="inline-flex min-h-[44px] items-center underline">{label}</button></>
                : ` · ${label}`)}
            </p>
            {summary.unrated > 0 && <p className="mt-2 text-sm text-red-700">{summary.unrated} trip{summary.unrated === 1 ? "" : "s"} with no rate set {summary.unrated === 1 ? "isn’t" : "aren’t"} counted.</p>}
          </>
        ) : (
          <div aria-hidden className="mt-3 space-y-2">
            <div className="h-10 w-40 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-4 w-56 animate-pulse rounded bg-slate-200" />
          </div>
        )}
      </div>

      {loadErr && <p role="alert" className="alert alert-error">{loadErr}</p>}

      {!loaded ? (
        <ul className="list" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex items-center gap-3 p-4">
              <span className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-slate-200" />
              <span className="flex-1 space-y-2"><span className="block h-4 w-3/4 animate-pulse rounded bg-slate-200" /><span className="block h-3 w-1/2 animate-pulse rounded bg-slate-200" /></span>
              <span className="h-4 w-12 animate-pulse rounded bg-slate-200" />
            </li>
          ))}
        </ul>
      ) : !anyTrips ? (
        <div className="card text-center"><p className="text-base text-slate-600">Log your first trip. It&apos;ll show up here.</p>{logTrip}</div>
      ) : trips.length === 0 ? (
        <div className="card text-center"><p className="text-base text-slate-600">No trips in this period.</p>{logTrip}</div>
      ) : (
        <section aria-labelledby="trips-h" className="space-y-2">
          <h2 id="trips-h" className="font-display text-lg font-bold">Trips</h2>
          {listErr && <p role="alert" className="alert alert-error">{listErr}</p>}
          <ul className="list">
            {trips.map((t) => {
              const meta = rowMeta(t);
              const cents = rowCents(t);
              return (
                <li key={t.id}>
                  <SwipeRow
                    leftActions={[{ label: "Repeat today", onAct: () => { setListErr(""); repeat(t).then((e) => setListErr(e ?? "")); }, className: "bg-brand-700 text-white" }]}
                    rightActions={[{ label: "Edit", onAct: () => openSheet({ trip: t }), className: "bg-peach-300 text-ink" }, { label: "Delete", onAct: () => openSheet({ trip: t, confirmDelete: true }), className: "bg-red-600 text-white" }]}>
                    <button type="button" onClick={() => openSheet({ trip: t })} className="flex min-h-[44px] w-full items-center gap-3 p-4 text-left">
                      <span className="w-14 shrink-0 rounded-xl bg-peach-100 py-1.5 text-center leading-tight" aria-label={t.date}>
                        <span className="block text-xs font-semibold tracking-wide text-slate-600">{dateParts(t.date).month}</span>
                        <span className="block text-2xl font-extrabold tabular-nums text-ink">{dateParts(t.date).day}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{routeLabel(t, "Trip")}</span>
                        {meta && <span className="block truncate text-sm text-slate-500">{meta}</span>}
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold tabular-nums">{miles(t.totalMilesX100)} mi</span>
                        <span className="block text-sm tabular-nums text-slate-600">{cents === null ? "No rate" : formatCents(cents)}</span>
                      </span>
                    </button>
                  </SwipeRow>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {reportOpen && (
        <BottomSheet title="Make report" sub={`${label ? `${label} · ` : ""}${summary.trips} trip${summary.trips === 1 ? "" : "s"} · ${formatCents(summary.cents)}`} onClose={() => setReportOpen(false)}>
          <p className="text-sm text-slate-600">Lists every trip in this period, with total miles and total reimbursement.</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <a href={exportUrl("report")} target="_blank" rel="noreferrer" className="btn btn-primary text-base">PDF</a>
            <a href={exportUrl("xlsx")} className="btn btn-secondary text-base">Excel</a>
            <a href={exportUrl("csv")} className="btn btn-secondary text-base">CSV</a>
          </div>
          {mail.available && (mail.to ? (
            <div className="mt-3">
              <button type="button" onClick={emailReport} disabled={mailBusy} className="btn btn-secondary w-full text-base">{mailBusy ? "Sending…" : "Email"}</button>
              <p className="mt-1 text-sm text-slate-600">Sends to {mail.to}, with a copy to you.</p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-600">Add where reports go in <Link href="/settings/reports" className="inline-flex min-h-[44px] items-center font-medium text-brand underline">Send reports to</Link></p>
          ))}
          {mailMsg && <p role="status" className="mt-2 text-sm text-slate-700">{mailMsg}</p>}
        </BottomSheet>
      )}

      {customOpen && (
        <BottomSheet title="Custom dates" onClose={() => setCustomOpen(false)}>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="mr-from">From</label><input id="mr-from" type="date" className="field" value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft((c) => ({ ...c, from: e.target.value }))} /></div>
            <div><label className="label" htmlFor="mr-to">To</label><input id="mr-to" type="date" className="field" value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft((c) => ({ ...c, to: e.target.value }))} /></div>
          </div>
          {draft.from && draft.to && draft.to < draft.from && <p role="alert" className="alert alert-error mt-3">The end date is before the start date.</p>}
          <button type="button" disabled={draftBad} onClick={() => { setCustom(draft); setPeriod("custom"); setCustomOpen(false); }} className="btn btn-dark btn-lg mt-4">Show trips</button>
        </BottomSheet>
      )}

      {sheet && (
        <TripSheet key={`${sheet.trip?.id ?? "new"}-${sheet.confirmDelete ? "del" : "edit"}`} trip={sheet.trip} history={history} rates={rates}
          confirmDelete={sheet.confirmDelete}
          onRepeat={sheet.trip ? async () => done(await repeat(sheet.trip!)) : undefined}
          onDelete={sheet.trip ? async () => done(await remove(sheet.trip!)) : undefined}
          onClose={() => setSheet(null)} onSaved={() => { setSheet(null); reload(); }} />
      )}
    </div>
  );
}
