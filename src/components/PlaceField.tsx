"use client";
import { useEffect, useRef, useState } from "react";

export interface Place { label: string; lat: number; lon: number; away?: number }

const NEAR_KEY = "rt-near";
let nearCache: { at: number; v: string } | null = null;

/** Where the person is, so searches favor nearby places. Uses the phone's location if allowed,
 *  else the last place they picked. Asked once, never blocks typing for more than a few seconds. */
async function getNear(): Promise<string> {
  if (nearCache && Date.now() - nearCache.at < 600_000) return nearCache.v;
  let v = "";
  try {
    if (navigator.geolocation) {
      v = await new Promise<string>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (p) => resolve(`${p.coords.latitude.toFixed(4)},${p.coords.longitude.toFixed(4)}`),
          () => resolve(""),
          { timeout: 4000, maximumAge: 600_000 },
        );
      });
    }
  } catch { /* fall through */ }
  if (!v) { try { v = localStorage.getItem(NEAR_KEY) ?? ""; } catch { /* ignore */ } }
  if (v) nearCache = { at: Date.now(), v }; // never remember "no location", so a later Allow takes effect
  return v;
}
const rememberNear = (p: Place) => { try { localStorage.setItem(NEAR_KEY, `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`); } catch { /* ignore */ } };

/**
 * Address box with suggestions as you type. Picking a suggestion gives the parent coordinates.
 * With nothing typed it offers places from recent trips (and "My location" if allowed).
 */
export default function PlaceField({ id, label, value, place, recents, allowMyLocation, onText, onPick }: {
  id: string; label: string; value: string; place: Place | null; recents: string[]; allowMyLocation?: boolean;
  onText: (v: string) => void; onPick: (p: Place) => void;
}) {
  const [results, setResults] = useState<Place[]>([]);
  const [focus, setFocus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [source, setSource] = useState<"device" | "home" | "none" | "">("");
  const seq = useRef(0);

  // Search 700 ms after typing stops (the free map service asks for gentle use).
  useEffect(() => {
    if (place || value.trim().length < 4) { setResults([]); return; }
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true); setNote("");
      try {
        const near = await getNear();
        const r = await fetch(`/api/geo/search?q=${encodeURIComponent(value)}${near ? `&near=${near}` : ""}`);
        const d = await r.json();
        if (mine !== seq.current) return;
        setResults(d.places ?? []);
        setSource(d.source ?? "");
        if (!r.ok) setNote(d.error ?? "Address search isn't available right now.");
        else if ((d.places ?? []).length === 0) setNote("No matches. Try adding the city.");
      } catch {
        if (mine === seq.current) setNote("Address search isn't available right now.");
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 700);
    return () => clearTimeout(t);
  }, [value, place]);

  async function pickRecent(text: string) {
    setBusy(true); setNote("");
    try {
      const near = await getNear();
      const d = await (await fetch(`/api/geo/search?q=${encodeURIComponent(text)}${near ? `&near=${near}` : ""}`)).json();
      const first: Place | undefined = d.places?.[0];
      if (first) { rememberNear(first); onPick({ ...first, label: text }); }
      else { onText(text); setNote("Couldn't find that one. Try the full address."); }
    } finally { setBusy(false); }
  }
  function myLocation() {
    setNote("");
    if (!navigator.geolocation) return setNote("Location isn't available on this device.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(false); nearCache = null; onPick({ label: "My location", lat: p.coords.latitude, lon: p.coords.longitude }); },
      () => { setBusy(false); setNote("Couldn't get your location. Allow location access, or type the address."); },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  const showRecents = focus && !place && value.trim() === "" && (recents.length > 0 || allowMyLocation);
  const showResults = !place && results.length > 0;
  return (
    <div className="relative">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} className="field pr-10" value={value} autoComplete="off" autoCorrect="off" placeholder="Address or place name"
          onChange={(e) => onText(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} />
        {place && <span aria-label="Found" className="absolute right-3 top-1/2 -translate-y-1/2 text-brand">✓</span>}
        {busy && !place && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500" role="status">…</span>}
      </div>
      {(showRecents || showResults) && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl bg-white shadow-lg ring-1 ring-slate-200" role="listbox">
          {showRecents && allowMyLocation && (
            <li><button type="button" className="min-h-[48px] w-full px-4 py-2 text-left font-medium text-brand hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={myLocation}>Use my current location</button></li>
          )}
          {showRecents && recents.map((r) => (
            <li key={r}><button type="button" className="min-h-[48px] w-full truncate px-4 py-2 text-left hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={() => pickRecent(r)}>{r}</button></li>
          ))}
          {showResults && results.map((r, i) => (
            <li key={`${r.lat},${r.lon},${i}`}><button type="button" role="option" aria-selected={false} className="min-h-[48px] w-full px-4 py-2 text-left text-sm hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={() => { setResults([]); rememberNear(r); onPick(r); }}>{r.label}{r.away !== undefined && <span className="ml-2 whitespace-nowrap text-xs text-slate-500">{r.away < 1 ? "<1" : r.away} mi away</span>}</button></li>
          ))}
        </ul>
      )}
      {note && <p className="hint" role="status">{note}</p>}
      {source === "none" && results.length > 0 && !place && (
        <p className="hint" role="status">These may be far from you. Allow location for this app, or set your home area in Settings so nearby places come first.</p>
      )}
    </div>
  );
}
