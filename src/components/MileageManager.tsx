"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { datePreset } from "@/lib/date-presets";
import { formatCents } from "@/lib/money";
import SwipeRow from "./SwipeRow";
import TripSheet, { type Freq, type RateRange, type Trip } from "./TripSheet";
import { OPEN_TRIP_EVENT } from "./QuickCapture";

interface RateCheck { due: boolean; newYear: boolean; daysSince: number | null; irsUrl: string; current: number | null }
interface Summary { trips: number; totalMilesX100: number; unrated: number; cents: number }

const miles = (x: number) => (x / 100).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
/** Calendar-style date parts: month (with a 2-digit year when it isn't this year) over the day number. */
function dateParts(d: string) {
  const dt = new Date(d + "T12:00:00");
  const month = dt.toLocaleDateString("en-US", { month: "short" }).toUpperCase();
  const yr = dt.getFullYear() === new Date().getFullYear() ? "" : ` ’${String(dt.getFullYear()).slice(2)}`;
  return { month: month + yr, day: dt.getDate() };
}
type Period = "this_month" | "last_month" | "this_year" | "last_year" | "all" | "custom";
const PERIODS: [Period, string][] = [["this_month", "This month"], ["last_month", "Last month"], ["this_year", "This year"], ["last_year", "Last year"], ["all", "All"], ["custom", "Custom"]];
const longDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function MileageManager({ startWithNewTrip = false }: { startWithNewTrip?: boolean }) {
  const [period, setPeriod] = useState<Period>("this_month");
  const [custom, setCustom] = useState(() => datePreset("this_month"));
  const [trips, setTrips] = useState<Trip[]>([]);
  const [frequent, setFrequent] = useState<Freq[]>([]);
  const [rates, setRates] = useState<RateRange[]>([]);
  const hasRates = rates.length > 0;
  // The last year of trips, whatever period is shown: the trip sheet builds "Your usual trips" from it.
  const [history, setHistory] = useState<Trip[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [summary, setSummary] = useState<Summary>({ trips: 0, totalMilesX100: 0, unrated: 0, cents: 0 });
  const [sheet, setSheet] = useState<{ trip: Trip | null } | null>(startWithNewTrip ? { trip: null } : null);
  const [reportOpen, setReportOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Places from recent trips, newest first, offered as one-tap choices in the trip form.
  const recentPlaces = Array.from(new Set(history.flatMap((t) => [t.startLocation, t.endLocation]).filter((x): x is string => !!x && x !== "My location"))).slice(0, 6);
  const [rateCheck, setRateCheck] = useState<RateCheck | null>(null);

  const rangeFor = useCallback((): { from: string; to: string } => (period === "all" ? { from: "", to: "" } : period === "custom" ? custom : datePreset(period)), [period, custom]);
  const range = rangeFor();
  const load = useCallback(async () => {
    const r = rangeFor();
    if (period === "custom" && (!r.from || !r.to || r.to < r.from)) return;
    const p = new URLSearchParams();
    if (r.from) p.set("from", r.from);
    if (r.to) p.set("to", r.to);
    const d = await (await fetch(`/api/mileage?${p}`)).json();
    setTrips(d.trips ?? []); setFrequent(d.frequent ?? []); setSummary(d.summary); setRates(d.rates ?? []); setRateCheck(d.rateCheck ?? null); setIsAdmin(!!d.isAdmin); setLoaded(true);
  }, [period, rangeFor]);
  useEffect(() => { load(); }, [load]);
  const loadHistory = useCallback(async () => {
    const from = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
    const d = await (await fetch(`/api/mileage?from=${from}`)).json().catch(() => ({}));
    setHistory(d.trips ?? []);
  }, []);
  useEffect(() => { loadHistory(); }, [loadHistory]);
  // The + button's "Log a trip" while already on this page.
  useEffect(() => {
    const open = () => setSheet({ trip: null });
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
    const res = await fetch("/api/mileage/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: range.from || undefined, to: range.to || undefined }) });
    const d = await res.json().catch(() => ({}));
    setMailBusy(false);
    setMailMsg(res.ok ? `Emailed the report to ${d.sentTo.join(", ")}. You were copied.` : d.error ?? "Couldn’t send the email.");
  }

  async function confirmRate() {
    await fetch("/api/mileage/rates/confirm", { method: "POST" });
    load();
  }
  async function repeat(t: Trip) {
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await fetch("/api/mileage", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, miles: String(t.milesX100 / 100), roundTrip: t.roundTrip, description: t.description, startLocation: t.startLocation, endLocation: t.endLocation }) });
    reload();
  }
  async function remove(t: Trip) {
    if (!window.confirm(`Remove the ${dateParts(t.date).month} ${dateParts(t.date).day} trip (${miles(t.totalMilesX100)} mi)?`)) return;
    await fetch(`/api/mileage/${t.id}`, { method: "DELETE" });
    setSheet(null); reload();
  }

  return (
    <div className="space-y-4">
      <button onClick={() => setSheet({ trip: null })} className="btn btn-primary btn-lg">+ Log a trip</button>

      {loaded && !hasRates && (
        <p className="alert alert-warn">No mileage rate is set yet, so dollar amounts can’t be figured. {isAdmin ? <Link href="/settings/mileage" className="font-medium underline">Set it in Settings → Mileage rate.</Link> : "Ask your admin to set it."}</p>
      )}

      {loaded && hasRates && rateCheck?.due && (
        <div role="alert" className="alert alert-warn space-y-2">
          <p><b>{rateCheck.newYear ? "Has the IRS set the new year’s mileage rate?" : "Is your mileage rate still current?"}</b> {rateCheck.newYear ? "It’s usually announced in December and starts January 1." : "The IRS can also change it mid-year, for example if fuel prices spike."}
            {rateCheck.daysSince === null ? " It hasn’t been checked yet." : ` It was last checked ${rateCheck.daysSince} days ago.`}
            {rateCheck.current !== null && <> Rate on file: <b>${(rateCheck.current / 10000).toFixed(rateCheck.current % 100 ? (rateCheck.current % 10 ? 4 : 3) : 2)}</b> per mile.</>}</p>
          <div className="flex flex-wrap gap-2">
            <a href={rateCheck.irsUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">See the IRS rate ↗</a>
            <button onClick={confirmRate} className="btn btn-primary btn-sm">It’s correct</button>
          </div>
          <p className="text-sm">If it changed, update it in Settings → Mileage rate.</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Period">
        {PERIODS.map(([k, t]) => (
          <button key={k} role="tab" aria-selected={period === k} onClick={() => setPeriod(k)}
            className={`chip ${period === k ? "chip-on" : ""}`}>{t}</button>
        ))}
      </div>

      {period === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="mr-from">From</label><input id="mr-from" type="date" className="field" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} /></div>
          <div><label className="label" htmlFor="mr-to">To</label><input id="mr-to" type="date" className="field" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} /></div>
          {custom.from && custom.to && custom.to < custom.from && <p role="alert" className="alert alert-error col-span-2">The end date is before the start date.</p>}
        </div>
      )}

      <div className="card">
        <div className="text-3xl font-extrabold">{formatCents(summary.cents)}</div>
        <div className="text-sm text-slate-500">{miles(summary.totalMilesX100)} miles · {summary.trips} trip{summary.trips === 1 ? "" : "s"}</div>
        {range.from && range.to && <div className="text-sm text-slate-500">{longDate(range.from)} to {longDate(range.to)}</div>}
        {summary.unrated > 0 && <p className="mt-2 text-sm text-red-700">{summary.unrated} trip{summary.unrated === 1 ? "" : "s"} with no rate set {summary.unrated === 1 ? "isn’t" : "aren’t"} counted.</p>}
        {summary.trips > 0 && (
          <div className="mt-3">
            <button onClick={() => setReportOpen((o) => !o)} className="btn btn-secondary btn-sm">{reportOpen ? "Hide report options" : "Make a report"}</button>
            {reportOpen && (
              <div className="mt-3 space-y-2">
                <p className="text-sm text-slate-600">Lists every trip in this period, with total miles and total reimbursement.</p>
                <div className="grid grid-cols-3 gap-2">
                <a href={exportUrl("report")} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">Print (PDF)</a>
                <a href={exportUrl("xlsx")} className="btn btn-secondary btn-sm">Excel</a>
                <a href={exportUrl("csv")} className="btn btn-secondary btn-sm">CSV</a>
                </div>
                {mail.available && (mail.to ? (
                  <>
                    <button onClick={emailReport} disabled={mailBusy} className="btn btn-secondary btn-sm w-full">{mailBusy ? "Sending…" : "Email PDF"}</button>
                    <p className="text-sm text-slate-500">Sends to {mail.to}, with a copy to you.</p>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">To email reports, add where they go in <a href="/settings" className="font-medium text-brand underline">Settings</a>.</p>
                ))}
                {mailMsg && <p role="status" className="text-sm text-slate-700">{mailMsg}</p>}
              </div>
            )}
          </div>
        )}
      </div>

      {loaded && trips.length === 0 ? (
        <p className="card text-center text-slate-500">No trips {period === "all" ? "yet" : "in this period"}. Tap “Log a trip” to add one.</p>
      ) : (
        <ul className="list">
          {trips.map((t) => (
            <li key={t.id}>
              <SwipeRow
                leftActions={[{ label: "Repeat today", onAct: () => repeat(t), className: "bg-brand-700 text-white" }]}
                rightActions={[{ label: "Edit", onAct: () => setSheet({ trip: t }), className: "bg-peach-300 text-ink" }, { label: "Delete", onAct: () => remove(t), className: "bg-red-600 text-white" }]}>
              <button onClick={() => setSheet({ trip: t })} className="flex w-full items-center gap-3 p-4 text-left">
                <span className="w-14 shrink-0 rounded-xl bg-peach-100 py-1.5 text-center leading-tight" aria-label={t.date}>
                  <span className="block text-xs font-semibold tracking-wide text-slate-600">{dateParts(t.date).month}</span>
                  <span className="block text-2xl font-extrabold tabular-nums text-ink">{dateParts(t.date).day}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{t.description || "Trip"}</span>
                  {(t.roundTrip || t.rateX10000 === null) && (
                    <span className="block text-sm text-slate-500">{t.roundTrip ? "Round trip" : ""}{t.roundTrip && t.rateX10000 === null ? " · " : ""}{t.rateX10000 === null ? "No rate" : ""}</span>
                  )}
                </span>
                <span className="shrink-0 font-semibold">{miles(t.totalMilesX100)} mi</span>
              </button>
              </SwipeRow>
            </li>
          ))}
        </ul>
      )}

      {sheet && (
        <>
          <TripSheet key={sheet.trip?.id ?? "new"} trip={sheet.trip} frequent={frequent} history={history} rates={rates} recentPlaces={recentPlaces}
            onClose={() => setSheet(null)} onSaved={() => { setSheet(null); reload(); }} />
          {sheet.trip && (
            <button onClick={() => remove(sheet.trip!)} className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 text-sm text-red-700 underline">Remove this trip</button>
          )}
        </>
      )}
    </div>
  );
}
