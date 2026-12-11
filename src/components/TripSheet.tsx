"use client";
import { useEffect, useRef, useState } from "react";
import PlaceField, { type Place } from "./PlaceField";
import SearchNear from "./SearchNear";
import { formatCents } from "@/lib/money";
import { usualTrips, type UsualTrip } from "@/lib/usual-trips";

export interface Trip { id: string; date: string; milesX100: number; roundTrip: boolean; totalMilesX100: number; description: string; startLocation: string | null; endLocation: string | null; rateX10000: number | null }
export interface Freq { id: string; label: string; milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const num = (x: number) => String(x / 100);
export interface RateRange { effectiveFrom: string; effectiveTo: string | null; rateX10000: number }
const milesLabel = (x100: number) => (x100 / 100).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
/** What the trip pays, in cents, when a rate covers its date: miles x rate in integers, rounded once. */
function tripCents(miles: string, roundTrip: boolean, date: string, rates: RateRange[]): number | null {
  const m = Number(miles.replace(/[,\s]/g, ""));
  if (!Number.isFinite(m) || m <= 0) return null;
  const rate = rates.find((r) => r.effectiveFrom <= date && (r.effectiveTo === null || date <= r.effectiveTo));
  if (!rate) return null;
  return Math.round((Math.round(m * 100) * (roundTrip ? 2 : 1) * rate.rateX10000) / 10000);
}

/** Full-screen form for adding or editing one trip. Only the four things you always need are shown first. */
export default function TripSheet({ trip, frequent, history = [], rates = [], recentPlaces = [], onClose, onSaved }: {
  trip: Trip | null; frequent: Freq[];
  /** Recent trips, any order: the last one and the most-driven routes become one-tap chips. */
  history?: Trip[];
  rates?: RateRange[];
  recentPlaces?: string[]; onClose: () => void; onSaved: () => void;
}) {
  const [f, setF] = useState({
    date: trip?.date || today(),
    miles: trip ? num(trip.milesX100) : "",
    roundTrip: trip?.roundTrip ?? false,
    description: trip?.description ?? "",
    startLocation: trip?.startLocation ?? "",
    endLocation: trip?.endLocation ?? "",
  });
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const [near, setNear] = useState("");
  const [noteSlot, setNoteSlot] = useState<HTMLElement | null>(null);
  const [calc, setCalc] = useState<{ state: "idle" | "busy" | "ok" | "error"; text: string }>({ state: "idle", text: "" });
  const calcSeq = useRef(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((c) => ({ ...c, [k]: v }));

  async function save() {
    setBusy(true); setErr("");
    const res = await fetch(trip ? `/api/mileage/${trip.id}` : "/api/mileage", { method: trip ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) return setErr(d.error ?? "Could not save.");
    onSaved();
  }
  async function saveFrequent() {
    const name = window.prompt("Name this frequent trip (e.g. “Home to church”)");
    if (!name?.trim()) return;
    const res = await fetch("/api/mileage/frequent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, label: name }) });
    const d = await res.json();
    setErr(res.ok ? "" : d.error ?? "Could not save.");
    if (res.ok) window.alert("Saved. It will show up as a shortcut next time.");
  }
  const usual = trip ? [] : usualTrips(history, frequent);
  const [chosen, setChosen] = useState("");
  const fill = (q: UsualTrip) => {
    setChosen(q.key);
    setF((c) => ({ ...c, miles: num(q.milesX100), roundTrip: q.roundTrip, description: q.description, startLocation: q.startLocation ?? "", endLocation: q.endLocation ?? "" }));
    setFrom(null); setTo(null); setCalc({ state: "idle", text: "" });
  };
  const cents = tripCents(f.miles, f.roundTrip, f.date, rates);
  const oneWay = Number(f.miles.replace(/[,\s]/g, ""));
  const pill = (on: boolean) =>
    `inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 text-left text-[15px] transition ${on ? "bg-ink font-medium text-porcelain" : "bg-alabaster-50 text-ink ring-1 ring-inset ring-alabaster hover:bg-alabaster"}`;

  // As soon as both places are chosen, work out the driving distance and fill in the miles.
  useEffect(() => {
    if (!from || !to) return;
    const mine = ++calcSeq.current;
    setCalc({ state: "busy", text: "Calculating…" });
    fetch("/api/geo/route", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: { lat: from.lat, lon: from.lon }, to: { lat: to.lat, lon: to.lon } }) })
      .then(async (r) => ({ ok: r.ok, d: await r.json() }))
      .then(({ ok, d }) => {
        if (mine !== calcSeq.current) return;
        if (!ok) return setCalc({ state: "error", text: d.error ?? "Couldn't calculate. Enter the miles by hand." });
        setF((c) => ({ ...c, miles: String(d.miles) }));
        setCalc({ state: "ok", text: `${d.miles} miles one way by road. You can change it.` });
      })
      .catch(() => { if (mine === calcSeq.current) setCalc({ state: "error", text: "Couldn't calculate. Enter the miles by hand." }); });
  }, [from, to]);

  return (
    <div role="dialog" aria-modal="true" aria-label={trip ? "Edit trip" : "Log a trip"} className="fixed inset-0 z-50 flex flex-col bg-slate-50">
      <div className="flex items-center justify-between border-b bg-white px-4 py-3">
        <button onClick={onClose} className="btn btn-ghost btn-sm">Cancel</button>
        <h2 className="font-display font-bold">{trip ? "Edit trip" : "Log a trip"}</h2>
        <span className="w-16" />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {usual.length > 0 && (
          <div>
            <p id="usual" className="label">Your usual trips</p>
            <div role="group" aria-labelledby="usual" className="flex flex-wrap gap-2">
              {usual.map((q) => (
                <button key={q.key} type="button" onClick={() => fill(q)} aria-pressed={chosen === q.key} className={pill(chosen === q.key)}>
                  {q.last && <span aria-label="Last trip:">↻</span>}
                  <span>{q.label} · {milesLabel(q.milesX100)} mi{q.roundTrip ? " each way" : ""}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
          <p className="text-sm font-semibold">Find the miles for me</p>
          <SearchNear onChange={setNear} noteSlot={noteSlot} />
          <PlaceField id="m-from" label="From" value={f.startLocation} place={from} recents={recentPlaces} near={near} allowMyLocation
            onText={(v) => { set("startLocation", v); setFrom(null); setCalc({ state: "idle", text: "" }); }}
            onPick={(p) => { set("startLocation", p.label); setFrom(p); }} />
          <PlaceField id="m-to" label="To" value={f.endLocation} place={to} recents={recentPlaces} near={near}
            onText={(v) => { set("endLocation", v); setTo(null); setCalc({ state: "idle", text: "" }); }}
            onPick={(p) => { set("endLocation", p.label); setTo(p); }} />
          <div ref={setNoteSlot} />
          {calc.state !== "idle" && <p role="status" className={`text-sm ${calc.state === "error" ? "text-red-700" : calc.state === "ok" ? "font-medium text-brand" : "text-slate-500"}`}>{calc.text}</p>}
          <p className="hint">Prefer to type the miles yourself? Skip this. Searching sends the addresses to OpenStreetMap services to find the route.</p>
        </div>
        <div>
          <label className="label" htmlFor="m-miles">Miles, one way</label>
          <input id="m-miles" inputMode="decimal" className="field text-2xl" placeholder="12.4" value={f.miles} onChange={(e) => set("miles", e.target.value)} />
        </div>
        <div role="group" aria-label="One way or round trip" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!f.roundTrip} onClick={() => set("roundTrip", false)} className={pill(!f.roundTrip)}>One way</button>
          <button type="button" aria-pressed={f.roundTrip} onClick={() => set("roundTrip", true)} className={pill(f.roundTrip)}>
            Round trip{f.roundTrip && oneWay > 0 ? ` · ${milesLabel(Math.round(oneWay * 100) * 2)} mi` : ""}
          </button>
        </div>
        <div>
          <label className="label" htmlFor="m-date">Date</label>
          <input id="m-date" type="date" className="field" value={f.date} onChange={(e) => set("date", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="m-desc">What was it for?</label>
          <input id="m-desc" className="field" placeholder="Hospital visit, youth lunch…" value={f.description} onChange={(e) => set("description", e.target.value)} />
        </div>
        {err && <p role="alert" className="alert alert-error">{err}</p>}
      </div>
      <div className="space-y-2 border-t bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button disabled={busy} onClick={save} className="btn btn-dark btn-lg">{trip ? "Save changes" : "Save trip"}{cents !== null ? ` · ${formatCents(cents)}` : ""}</button>
        {!trip && <button onClick={saveFrequent} className="w-full text-center text-sm text-slate-600 underline">Save this as a quick-fill trip</button>}
      </div>
    </div>
  );
}
