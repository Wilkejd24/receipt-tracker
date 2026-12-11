"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import PlaceSearch, { PlaceIcon, type Centre, type HereState, type PickedPlace, type SavedPlaceView } from "./PlaceSearch";
import { formatCents } from "@/lib/money";
import { lastStopToday, recentPlaces } from "@/lib/usual-trips";

interface Coords { startLat?: number | null; startLon?: number | null; endLat?: number | null; endLon?: number | null }
export interface Trip extends Coords { id: string; date: string; milesX100: number; roundTrip: boolean; totalMilesX100: number; description: string; startLocation: string | null; endLocation: string | null; rateX10000: number | null }

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => isoDay(new Date());
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return isoDay(d); };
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

/** One end of the trip as the route card shows it. */
type End = PickedPlace;
const LOCATE_MS = 5000;
const saved = (e: End | null) => (e?.kind === "church" || e?.kind === "home" ? e.kind : null);
/** An end from a stored trip: "Home"/"Church" become saved tokens. */
function endFrom(label: string | null | undefined, lat: number | null | undefined, lon: number | null | undefined): End | null {
  const l = label?.trim();
  if (!l) return null;
  const has = typeof lat === "number" && typeof lon === "number";
  const kind = l === "Home" ? "home" : l === "Church" ? "church" : has ? "recent" : "typed";
  return { label: l, name: kind === "home" || kind === "church" ? l : l.split(",")[0].trim(), lat: has ? lat : null, lon: has ? lon : null, kind };
}
const same = (a: { label: string } | null, b: { label: string } | null) => !!a && !!b && a.label.trim().toLowerCase() === b.label.trim().toLowerCase();

/**
 * Full-screen form for adding or editing one trip (EXPERIENCE.md › Trip sheet defaults). Nothing is guessed:
 * a new trip starts with both ends empty, One way and Today. Under an empty end are up to 4 one-tap
 * suggestions (Here, Church, Home, last stop today). Tapping From or To opens place search full screen.
 */
export default function TripSheet({ trip, history = [], rates = [], onClose, onSaved, onRepeat, onDelete, confirmDelete = false }: {
  trip: Trip | null;
  /** The last year of trips, as the Mileage API orders them: recent places and the last stop today. */
  history?: Trip[];
  rates?: RateRange[];
  onClose: () => void; onSaved: () => void;
  /** Edit mode: save a copy of the stored trip dated today. Resolves to an error message, or null when done. */
  onRepeat?: () => Promise<string | null>;
  /** Edit mode: delete the trip. Resolves to an error message, or null when done. */
  onDelete?: () => Promise<string | null>;
  /** Open at the "Delete this trip?" step (the row's swipe Delete). */
  confirmDelete?: boolean;
}) {
  const [date, setDate] = useState(trip?.date || today());
  const [miles, setMiles] = useState(trip ? num(trip.milesX100) : "");
  const [roundTrip, setRoundTrip] = useState(trip?.roundTrip ?? false);
  const [description, setDescription] = useState(trip?.description ?? "");
  const [from, setFrom] = useState<End | null>(() => (trip ? endFrom(trip.startLocation, trip.startLat, trip.startLon) : null));
  const [to, setTo] = useState<End | null>(() => (trip ? endFrom(trip.endLocation, trip.endLat, trip.endLon) : null));
  const [pickDate, setPickDate] = useState(() => !!trip && trip.date !== today() && trip.date !== yesterday());
  const [route, setRoute] = useState<{ state: "idle" | "busy" | "ok" | "error"; miles?: number }>({ state: "idle" });
  const routeSeq = useRef(0);
  /** Miles typed since From or To last changed: the road distance doesn't overwrite them. */
  const milesTyped = useRef(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(confirmDelete && !!trip && !!onDelete);
  const [searching, setSearching] = useState<"from" | "to" | null>(null);
  const fromLine = useRef<HTMLButtonElement>(null);
  const toLine = useRef<HTMLButtonElement>(null);
  const milesInput = useRef<HTMLInputElement>(null);

  // Lock the page behind the sheet, as the capture and status sheets do, so it can't scroll into view on iPhone.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Saved places and the search centre come from Settings: Church for everyone, Home for its owner only.
  const [places, setPlaces] = useState<{ church: SavedPlaceView | null; home: SavedPlaceView | null; homeArea: SavedPlaceView | null }>({ church: null, home: null, homeArea: null });
  useEffect(() => {
    let alive = true;
    fetch("/api/settings").then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!alive || !d) return;
      const s = d.settings ?? {};
      const h = s.homeLat != null && s.homeLon != null && s.homeLabel ? { label: String(s.homeLabel), lat: Number(s.homeLat), lon: Number(s.homeLon) } : null;
      const c = d.church && d.church.lat != null ? { label: String(d.church.label), lat: Number(d.church.lat), lon: Number(d.church.lon) } : null;
      setPlaces({ church: c, home: h && s.homePrecision === "address" ? h : null, homeArea: h });
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // Here: the phone's location, named by the server. Left out of the suggestions if it takes more than 5 s.
  const [here, setHere] = useState<HereState>({ status: "locating" });
  const [hereLate, setHereLate] = useState(false);
  useEffect(() => {
    let alive = true;
    const late = setTimeout(() => { if (alive) setHereLate(true); }, LOCATE_MS);
    if (typeof navigator === "undefined" || !navigator.geolocation) { setHere({ status: "off", why: "unavailable" }); return () => { alive = false; clearTimeout(late); }; }
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const lat = p.coords.latitude, lon = p.coords.longitude;
        const w = await fetch(`/api/geo/where?near=${lat.toFixed(5)},${lon.toFixed(5)}&mode=here`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (!alive) return;
        setHere({ status: "ok", lat, lon, label: w?.label ?? "", name: w?.name ?? "", saved: w?.saved ?? null, area: w?.area ?? "" });
        if (w?.label) clearTimeout(late);
      },
      (e) => { if (alive) setHere({ status: "off", why: e.code === 1 ? "denied" : "unavailable" }); },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
    return () => { alive = false; clearTimeout(late); };
  }, []);

  // Search centre: the phone, else Home, else Church; "Change" sets a city for this trip only.
  const [customCentre, setCustomCentre] = useState<Centre | null>(null);
  const centre: Centre | null = customCentre
    ?? (here.status === "ok" ? { lat: here.lat, lon: here.lon, label: here.area || "where you are" } : null)
    ?? (places.homeArea ? { ...places.homeArea, label: places.home ? "Home" : `your home area, ${places.homeArea.label}` } : null)
    ?? (places.church ? { ...places.church, label: "Church" } : null);

  const recents = recentPlaces(history);
  const lastStop = lastStopToday(history, today());

  /** `keepMiles` (a swap: the same two ends) keeps the miles when no new road distance arrives; any other end change clears them. */
  const requestRoute = useCallback((a: End | null, b: End | null, keepMiles = false) => {
    const mine = ++routeSeq.current;
    milesTyped.current = false;
    const noDistance = () => { if (!keepMiles) setMiles(""); };
    if (!a || !b || a.lat === null || a.lon === null || b.lat === null || b.lon === null) { setRoute({ state: "idle" }); noDistance(); return; }
    setRoute({ state: "busy" });
    fetch("/api/geo/route", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: { lat: a.lat, lon: a.lon }, to: { lat: b.lat, lon: b.lon } }) })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => {
        if (mine !== routeSeq.current) return;
        if (!ok || typeof d.miles !== "number") { setRoute({ state: "error" }); if (!milesTyped.current) noDistance(); setTimeout(() => milesInput.current?.focus(), 0); return; }
        if (!milesTyped.current) setMiles(String(d.miles));
        setRoute({ state: "ok", miles: d.miles });
      })
      .catch(() => { if (mine === routeSeq.current) { setRoute({ state: "error" }); if (!milesTyped.current) noDistance(); setTimeout(() => milesInput.current?.focus(), 0); } });
  }, []);

  function setEnd(which: "from" | "to", p: End | null) {
    const a = which === "from" ? p : from, b = which === "to" ? p : to;
    if (which === "from") setFrom(p); else setTo(p);
    requestRoute(a, b);
  }
  function swap() {
    setFrom(to); setTo(from);
    requestRoute(to, from, true);
  }
  function closeSearch(picked: End | null) {
    const which = searching;
    setSearching(null);
    if (picked && which) setEnd(which, picked);
    // Back to the route line that opened search, picked or cancelled.
    const next = which === "from" ? fromLine : toLine;
    setTimeout(() => next.current?.focus(), 0);
  }

  function suggestions(other: End | null): End[] {
    const out: End[] = [];
    if (here.status === "ok" && here.label && !hereLate) out.push({ label: here.label, name: here.name, lat: here.lat, lon: here.lon, kind: here.saved ?? "here" });
    if (places.church) out.push({ label: "Church", name: "Church", lat: places.church.lat, lon: places.church.lon, kind: "church" });
    if (places.home) out.push({ label: "Home", name: "Home", lat: places.home.lat, lon: places.home.lon, kind: "home" });
    if (lastStop) out.push({ label: lastStop.label, name: lastStop.label.split(",")[0].trim(), lat: lastStop.lat, lon: lastStop.lon, kind: "recent" });
    const uniq: End[] = [];
    for (const s of out) if (!same(s, other) && !uniq.some((u) => same(u, s))) uniq.push(s);
    return uniq.slice(0, 4);
  }

  const body = () => ({
    date, miles, roundTrip, description,
    startLocation: from?.label ?? "", endLocation: to?.label ?? "",
    startLat: from?.lat ?? null, startLon: from?.lon ?? null, endLat: to?.lat ?? null, endLon: to?.lon ?? null,
    startSaved: saved(from), endSaved: saved(to),
  });
  async function save() {
    setBusy(true); setErr("");
    const res = await fetch(trip ? `/api/mileage/${trip.id}` : "/api/mileage", { method: trip ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body()) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res || !res.ok) return setErr(d.error ?? "Could not save. Check your connection and try again.");
    onSaved();
  }
  /** Repeat today or Delete: the parent does the request and closes the sheet; a failure shows here and the sheet stays. */
  async function act(run: (() => Promise<string | null>) | undefined) {
    if (!run) return;
    setBusy(true); setErr("");
    const e = await run().catch(() => "Something went wrong. Check your connection and try again.");
    setBusy(false);
    if (e) setErr(e);
  }

  const cents = tripCents(miles, roundTrip, date, rates);
  const oneWay = Number(miles.replace(/[,\s]/g, ""));
  const hasMiles = Number.isFinite(oneWay) && oneWay > 0;
  const pill = (on: boolean) =>
    `inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-left text-base transition ${on ? "bg-ink font-medium text-porcelain" : "bg-alabaster-50 text-ink ring-1 ring-inset ring-alabaster hover:bg-alabaster"}`;
  const chip = "inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl bg-alabaster-50 px-3.5 text-left text-[15px] text-ink ring-1 ring-inset ring-alabaster hover:bg-alabaster";
  const chipIcon = (e: End) => (e.kind === "here" ? "here" : e.kind === "church" ? "church" : e.kind === "home" ? "home" : "recent");
  const isHere = (e: End) => here.status === "ok" && e.lat === here.lat && e.lon === here.lon;

  const line = (which: "from" | "to") => {
    const e = which === "from" ? from : to;
    const other = which === "from" ? to : from;
    const ref = which === "from" ? fromLine : toLine;
    const label = which === "from" ? "From" : "To";
    const sugg = e ? [] : suggestions(other);
    return (
      <div className="relative pl-9">
        <span aria-hidden className={`absolute left-2 top-[26px] h-3.5 w-3.5 rounded-full ${which === "from" ? "bg-slate-500" : "bg-terracotta"}`} />
        <button ref={ref} type="button" onClick={() => setSearching(which)} aria-label={`${label}: ${e ? e.name : "search a place or address"}`}
          className="flex min-h-[64px] -ml-2.5 w-[calc(100%-2.875rem)] flex-col items-start justify-center rounded-lg py-2 pl-2.5 pr-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-terracotta/60">
          <span className="text-sm text-slate-600">{label}</span>
          {e ? (
            saved(e) || e.kind === "here" ? (
              <span className="mt-0.5 inline-flex items-center gap-1.5 rounded-lg bg-terracotta-10 px-2.5 py-1 text-lg font-semibold text-brand"><PlaceIcon kind={chipIcon(e)} className="h-4 w-4" />{e.kind === "here" ? `Here · ${e.name}` : e.name}</span>
            ) : (
              <span className="block w-full truncate text-lg text-ink">{e.name}</span>
            )
          ) : (
            <span className="text-lg text-slate-400">Search a place or address</span>
          )}
        </button>
        {sugg.length > 0 && (
          <div role="group" aria-label={`Suggestions for ${label}`} className="flex flex-wrap gap-2 pb-3">
            {sugg.map((s) => (
              <button key={`${s.kind}-${s.label}`} type="button" className={chip} onClick={() => setEnd(which, s)}>
                <PlaceIcon kind={isHere(s) ? "here" : chipIcon(s)} className="h-4 w-4 shrink-0" />
                <span className="truncate">{isHere(s) ? `Here · ${s.name}` : s.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={trip ? "Edit trip" : "Log a trip"} className="fixed inset-0 z-50 flex flex-col bg-porcelain">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={onClose} className="min-h-[44px] justify-self-start text-base font-medium text-brand">Cancel</button>
        <h2 className="font-display text-xl font-bold">{trip ? "Edit trip" : "Log a trip"}</h2>
        <span />
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-4">
        <div>
          <p className="label">Route</p>
          <div className="relative rounded-xl bg-white px-3 ring-1 ring-alabaster">
            <span aria-hidden className="absolute bottom-[calc(50%-4px)] left-[19px] top-[44px] border-l-2 border-dotted border-slate-300" />
            {line("from")}
            <div className="ml-9 border-t border-slate-200" />
            {line("to")}
            <button type="button" onClick={swap} aria-label="Swap From and To" disabled={!from && !to}
              className="absolute right-3 top-[40px] flex h-11 w-11 items-center justify-center rounded-full bg-alabaster-50 text-ink ring-1 ring-alabaster disabled:opacity-50">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M8 4v16M8 4L4 8M8 4l4 4M16 20V4M16 20l-4-4M16 20l4-4" /></svg>
            </button>
          </div>
          <div role="status" className="mt-2">
            {route.state === "busy" && <p className="text-sm text-slate-600">Finding the distance…</p>}
            {route.state === "ok" && (
              <p className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl bg-sage-soft py-1.5 pl-4 pr-1.5 text-base text-sage-deep">
                <span>{route.miles} mi by road, one way</span>
                <button type="button" className="min-h-[44px] shrink-0 rounded-xl bg-white px-4 text-base font-medium text-ink ring-1 ring-inset ring-alabaster hover:bg-alabaster-50" onClick={() => milesInput.current?.focus()}>Change miles</button>
              </p>
            )}
            {route.state === "error" && <p className="rounded-xl bg-amber-50 px-4 py-3 text-base text-amber-900">Couldn’t get the distance. Type the miles.</p>}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="m-miles">Miles, one way</label>
          <input ref={milesInput} id="m-miles" inputMode="decimal" className="field text-2xl" placeholder="12.4" value={miles}
            onChange={(e) => { milesTyped.current = true; setMiles(e.target.value); }} />
        </div>

        <div role="group" aria-label="One way or round trip" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!roundTrip} onClick={() => setRoundTrip(false)} className={pill(!roundTrip)}>One way</button>
          <button type="button" aria-pressed={roundTrip} onClick={() => setRoundTrip(true)} className={pill(roundTrip)}>
            Round trip{roundTrip && hasMiles ? ` · ${milesLabel(Math.round(oneWay * 100) * 2)} mi` : ""}
          </button>
        </div>

        <div>
          <p id="m-date-label" className="label">Date</p>
          <div role="group" aria-labelledby="m-date-label" className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={!pickDate && date === today()} onClick={() => { setPickDate(false); setDate(today()); }} className={pill(!pickDate && date === today())}>Today</button>
            <button type="button" aria-pressed={!pickDate && date === yesterday()} onClick={() => { setPickDate(false); setDate(yesterday()); }} className={pill(!pickDate && date === yesterday())}>Yesterday</button>
            <button type="button" aria-pressed={pickDate} onClick={() => setPickDate(true)} className={pill(pickDate)}>Pick a date</button>
          </div>
          {pickDate && <input aria-label="Date of the trip" type="date" className="field mt-2" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />}
        </div>

        <div>
          <label className="label" htmlFor="m-desc">What was it for?</label>
          <input id="m-desc" className="field" placeholder="Hospital visit, youth lunch…" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>

      <div className="space-y-2 border-t border-alabaster bg-porcelain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {err && <p role="alert" className="alert alert-error">{err}</p>}
        <button disabled={busy || !hasMiles} onClick={save} className="btn btn-dark btn-lg disabled:bg-slate-500 disabled:text-porcelain">
          {trip ? "Save changes" : "Save trip"}{cents !== null ? ` · ${formatCents(cents)}` : ""}
        </button>
        {trip && (onRepeat || onDelete) && (confirming ? (
          <div role="group" aria-labelledby="m-del-q" className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-inset ring-red-200">
            <p id="m-del-q" className="text-base font-semibold text-ink">Delete this trip?</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => act(onDelete)} className="btn min-h-[44px] bg-red-700 text-base text-white hover:bg-red-800">Delete</button>
              <button type="button" disabled={busy} onClick={() => { setConfirming(false); setErr(""); }} className="btn btn-secondary min-h-[44px] text-base">Keep</button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {onRepeat && (
              <button type="button" disabled={busy} onClick={() => act(onRepeat)} className="btn min-h-[44px] gap-1.5 text-base text-brand hover:bg-terracotta-10">
                <span aria-hidden>↻</span>Repeat today
              </button>
            )}
            {onDelete && (
              <button type="button" disabled={busy} onClick={() => { setConfirming(true); setErr(""); }} className="btn btn-danger col-start-2 min-h-[44px] text-base">Delete trip</button>
            )}
          </div>
        ))}
      </div>

      {searching && (
        <PlaceSearch title={searching === "from" ? "From: search a place or address" : "To: search a place or address"} mode="trip"
          here={here} saved={{ church: places.church, home: places.home }} recents={recents} centre={centre} onCentreChange={setCustomCentre}
          onPick={(p) => closeSearch(p)} onClose={() => closeSearch(null)} />
      )}
    </div>
  );
}
