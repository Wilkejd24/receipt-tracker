"use client";
import { useEffect, useRef, useState } from "react";

export interface Place { label: string; lat: number; lon: number; away?: number }

/**
 * Address box with suggestions as you type. Picking a suggestion gives the parent coordinates.
 * With nothing typed it offers places from recent trips (and "My location" if allowed); while typing,
 * recent places that match come first, above the search results. Search runs on our server (Photon,
 * OpenStreetMap data), so the results carry the OpenStreetMap credit.
 */
export default function PlaceField({ id, label, value, place, recents, near, allowMyLocation, onText, onPick }: {
  id: string; label: string; value: string; place: Place | null; recents: string[]; /** "lat,lon" that searches favor, or "" */ near: string; allowMyLocation?: boolean;
  onText: (v: string) => void; onPick: (p: Place) => void;
}) {
  const [results, setResults] = useState<Place[]>([]);
  const [focus, setFocus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const seq = useRef(0);

  // Search 300 ms after typing stops, from 3 letters (our server caches and retries).
  useEffect(() => {
    if (place || value.trim().length < 3) { setResults([]); return; }
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true); setNote("");
      try {
        const r = await fetch(`/api/geo/search?q=${encodeURIComponent(value)}${near ? `&near=${near}` : ""}`);
        const d = await r.json();
        if (mine !== seq.current) return;
        setResults(d.places ?? []);
        if (!r.ok) setNote(d.error ?? "Search isn't responding. Type the address and enter the miles.");
        else if ((d.places ?? []).length === 0) setNote("No matches. Try adding the city.");
      } catch {
        if (mine === seq.current) setNote("Search isn't responding. Type the address and enter the miles.");
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [value, place, near]);

  async function pickRecent(text: string) {
    setBusy(true); setNote("");
    try {
      const d = await (await fetch(`/api/geo/search?q=${encodeURIComponent(text)}${near ? `&near=${near}` : ""}`)).json();
      const first: Place | undefined = d.places?.[0];
      if (first) { onPick({ ...first, label: text }); }
      else { onText(text); setNote("Couldn't find that one. Try the full address."); }
    } finally { setBusy(false); }
  }
  function myLocation() {
    setNote("");
    if (!navigator.geolocation) return setNote("Location isn't available on this device.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(false); onPick({ label: "My location", lat: p.coords.latitude, lon: p.coords.longitude }); },
      () => { setBusy(false); setNote("Couldn't get your location. Allow location access, or type the address."); },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  const typed = value.trim().toLowerCase();
  const showRecents = focus && !place && typed === "" && (recents.length > 0 || allowMyLocation);
  const matches = focus && !place && typed !== "" ? recents.filter((r) => r.toLowerCase().includes(typed)).slice(0, 3) : [];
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
      {(showRecents || matches.length > 0 || showResults) && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200">
        <ul className="max-h-64 overflow-y-auto" role="listbox">
          {showRecents && allowMyLocation && (
            <li><button type="button" className="min-h-[48px] w-full px-4 py-2 text-left font-medium text-brand hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={myLocation}>Use my current location</button></li>
          )}
          {showRecents && recents.map((r) => (
            <li key={r}><button type="button" className="min-h-[48px] w-full truncate px-4 py-2 text-left hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={() => pickRecent(r)}>{r}</button></li>
          ))}
          {matches.map((r) => (
            <li key={`recent-${r}`}><button type="button" role="option" aria-selected={false} className="min-h-[48px] w-full truncate px-4 py-2 text-left hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={() => pickRecent(r)}><span className="mr-2 text-xs text-slate-500">Recent</span>{r}</button></li>
          ))}
          {showResults && results.map((r, i) => (
            <li key={`${r.lat},${r.lon},${i}`}><button type="button" role="option" aria-selected={false} className="min-h-[48px] w-full px-4 py-2 text-left text-sm hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={() => { setResults([]); onPick(r); }}>{r.label}{r.away !== undefined && <span className="ml-2 whitespace-nowrap text-xs text-slate-500">{r.away < 1 ? "<1" : r.away} mi away</span>}</button></li>
          ))}
        </ul>
        {showResults && <p className="border-t border-slate-100 px-4 py-1 text-[11px] text-slate-500">© OpenStreetMap contributors</p>}
        </div>
      )}
      {note && <p className="hint" role="status">{note}</p>}
    </div>
  );
}
