"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { RecentPlace } from "@/lib/usual-trips";
import { savedHerePick } from "@/lib/places";

/** A place the person picked. `lat`/`lon` are null for a place used as typed. */
export interface PickedPlace {
  /** Stored with the trip: "Church", "Home", or the full "Panera Bread, 4125 N Sterling Ave, Peoria, IL". */
  label: string;
  /** Shown on the route card: "Panera Bread". */
  name: string;
  lat: number | null; lon: number | null;
  /** A saved place ("church", "home") or Here. */
  kind: "church" | "home" | "here" | "result" | "recent" | "typed";
  /** For a saved Home: "address" (house, named place, street) or "area" (city, ZIP). Set on search results and saved-mode Here. */
  precision?: "address" | "area";
}
export interface SavedPlaceView { label: string; lat: number; lon: number }
/** Where the phone is, as the trip sheet found it. */
export type HereState =
  | { status: "locating" }
  | { status: "off"; why: "denied" | "unavailable" }
  | { status: "ok"; lat: number; lon: number; label: string; name: string; saved: "church" | "home" | null; area: string };
export interface Centre { lat: number; lon: number; /** "Peoria, IL", "your home area, Peoria, IL", "Church" */ label: string }

interface Result { label: string; name: string; address: string; lat: number; lon: number; away?: number; far?: boolean; precision?: "address" | "area" }
interface Row { id: string; icon: Icon; title: ReactNode; sub?: ReactNode; miles?: number | null; pick: () => void; disabled?: boolean }
type Icon = "here" | "church" | "home" | "recent" | "pin" | "typed";

const DOWN = "Search isn’t working right now. Your saved and recent places still work, or type the place and the miles.";
const PRIVACY = "Places you search are sent to our map service to find them and the driving distance.";

function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}
const short = (label: string) => label.split(",")[0].trim();
const rest = (label: string) => label.split(",").slice(1, 3).map((s) => s.trim()).filter(Boolean).join(", ");

/** The name with every typed word's letters in bold. */
function Bold({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/\s+/).filter((w) => w.length > 0).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return <>{text}</>;
  const parts = text.split(new RegExp(`(${words.join("|")})`, "gi"));
  return <>{parts.map((p, i) => (i % 2 === 1 ? <b key={i} className="font-bold">{p}</b> : <span key={i}>{p}</span>))}</>;
}

export function PlaceIcon({ kind, className = "h-5 w-5" }: { kind: Icon; className?: string }) {
  const common = { className, fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", "aria-hidden": true };
  switch (kind) {
    case "here": return <svg {...common}><path d="M3 11l18-8-8 18-2-8-8-2z" /></svg>;
    case "church": return <svg {...common}><path d="M12 2v4M10 4h4M6 21V11l6-5 6 5v10M6 21h12M10 21v-4a2 2 0 014 0v4" /></svg>;
    case "home": return <svg {...common}><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1v-9z" /></svg>;
    case "recent": return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case "typed": return <svg {...common}><path d="M4 20h4L19 9l-4-4L4 16v4z" /></svg>;
    default: return <svg {...common}><path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  }
}

/**
 * Full-screen place search (EXPERIENCE.md › Place search). Before typing: Here, saved places, then recent
 * places, none of which needs the network. While typing: matching saved and recent places, then results
 * from our server within about 45 miles nearest first, then "Farther away", then "Use … as typed".
 * The field is a combobox over one listbox; arrow keys move, Enter picks, Escape closes.
 * `mode: "saved"` (setting the Home or Church address) shows Here and search results only, with no
 * "as typed" row, because a saved place needs coordinates.
 */
export default function PlaceSearch({ title, mode, requireStreet = false, here, saved, recents, centre, onCentreChange, onPick, onClose }: {
  title: string;
  mode: "trip" | "saved";
  /** Saved mode: Here needs a street or place label, a city alone can't be picked (the Church address). */
  requireStreet?: boolean;
  here: HereState;
  saved: { church: SavedPlaceView | null; home: SavedPlaceView | null };
  recents: RecentPlace[];
  /** Where searches are biased, or null to let the server choose (home, then church). */
  centre: Centre | null;
  /** Change the search centre to a city or ZIP (for this trip only). */
  onCentreChange?: (c: Centre) => void;
  onPick: (p: PickedPlace) => void;
  onClose: () => void;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [resultsFor, setResultsFor] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "down">("idle");
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [active, setActive] = useState(-1);
  const [howTo, setHowTo] = useState(false);
  const [changing, setChanging] = useState(false);
  const [city, setCity] = useState("");
  const [cityErr, setCityErr] = useState("");
  const [cityBusy, setCityBusy] = useState(false);
  const [resolving, setResolving] = useState(false);
  const seq = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !changing && !howTo) onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose, changing, howTo]);

  const typed = q.trim().replace(/\s+/g, " ");
  const near = centre ? `&near=${centre.lat.toFixed(4)},${centre.lon.toFixed(4)}` : "";

  // Type-ahead: 2+ characters and a 250 ms pause. Older responses are discarded; results stay on screen meanwhile.
  useEffect(() => {
    if (typed.length < 2) { seq.current++; setLoading(false); setSlow(false); setResults([]); setResultsFor(""); return; }
    const mine = ++seq.current;
    let slowTimer: ReturnType<typeof setTimeout> | undefined;
    const t = setTimeout(async () => {
      setLoading(true);
      slowTimer = setTimeout(() => { if (mine === seq.current) setSlow(true); }, 300);
      try {
        const r = await fetch(`/api/geo/search?q=${encodeURIComponent(typed)}${near}`);
        const d = await r.json().catch(() => ({}));
        if (mine !== seq.current) return;
        if (!r.ok) { setStatus("down"); setResults([]); }
        else { setStatus("ok"); setResults(Array.isArray(d.places) ? d.places : []); }
        setResultsFor(typed);
      } catch {
        if (mine === seq.current) { setStatus("down"); setResults([]); setResultsFor(typed); }
      } finally {
        clearTimeout(slowTimer);
        if (mine === seq.current) { setLoading(false); setSlow(false); }
      }
    }, 250);
    return () => { clearTimeout(t); clearTimeout(slowTimer); };
  }, [typed, near]);

  const from = here.status === "ok" ? here : centre;
  const dist = (p: { lat: number | null; lon: number | null }) => (from && p.lat !== null && p.lon !== null ? haversine(from, { lat: p.lat, lon: p.lon }) : null);

  async function pickRecent(r: RecentPlace) {
    if (r.lat !== null && r.lon !== null) return onPick({ label: r.label, name: short(r.label), lat: r.lat, lon: r.lon, kind: "recent" });
    // An older trip with no coordinates: look it up, as before. If that fails it is still usable as typed.
    setResolving(true);
    const d = await fetch(`/api/geo/search?q=${encodeURIComponent(r.label)}${near}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    setResolving(false);
    const hit: Result | undefined = d?.places?.[0];
    onPick({ label: r.label, name: short(r.label), lat: hit?.lat ?? null, lon: hit?.lon ?? null, kind: "recent" });
  }

  const savedRows = (filter: (label: string) => boolean): Row[] => {
    if (mode !== "trip") return [];
    const rows: Row[] = [];
    if (saved.church && filter("Church")) {
      const c = saved.church;
      rows.push({ id: "church", icon: "church", title: "Church", sub: c.label, miles: dist(c), pick: () => onPick({ label: "Church", name: "Church", lat: c.lat, lon: c.lon, kind: "church" }) });
    }
    if (saved.home && filter("Home")) {
      const h = saved.home;
      rows.push({ id: "home", icon: "home", title: "Home", sub: "Saved · private", miles: dist(h), pick: () => onPick({ label: "Home", name: "Home", lat: h.lat, lon: h.lon, kind: "home" }) });
    }
    return rows;
  };
  const hereRow: Row | null = here.status === "ok"
    ? { id: "here", icon: "here", title: "Here", sub: here.label ? (here.saved ? here.name : here.label) : mode === "saved" ? ((!requireStreet && here.area) || "Couldn’t name this spot. Search for the address.") : "Your current location",
        pick: () => {
          // Setting an address (saved mode): never the bare word "Church"/"Home" nor "My location" (SM-4j).
          if (mode === "saved") {
            const p = savedHerePick(here, saved, { requireStreet });
            return p ? onPick({ ...p, kind: "here" }) : undefined;
          }
          onPick({ label: here.label || "My location", name: here.name || "Here", lat: here.lat, lon: here.lon, kind: here.saved ?? "here" });
        },
        // In saved mode Here needs a street, a place or at least a city to save.
        disabled: mode === "saved" && !savedHerePick(here, saved, { requireStreet }) }
    : null;

  const ql = typed.toLowerCase();
  const matches = (label: string) => label.toLowerCase().includes(ql);
  const recentRows = (list: RecentPlace[]): Row[] => list.map((r, i) => ({
    id: `recent-${i}`, icon: "recent", title: typed ? <Bold text={short(r.label)} query={typed} /> : short(r.label), sub: rest(r.label) || undefined, miles: dist(r), pick: () => pickRecent(r),
  }));

  // Sections for the listbox, in order. Headings are not options.
  const sections: { heading?: string; rows: Row[] }[] = [];
  if (typed.length === 0) {
    const top: Row[] = [];
    if (hereRow) top.push(hereRow);
    top.push(...savedRows(() => true));
    if (top.length) sections.push({ rows: top });
    if (mode === "trip" && recents.length) sections.push({ heading: "Recent", rows: recentRows(recents.slice(0, 5)) });
  } else {
    const local = [...savedRows(matches), ...(mode === "trip" ? recentRows(recents.filter((r) => matches(r.label)).slice(0, 5)) : [])];
    if (local.length) sections.push({ rows: local });
    const toRow = (p: Result, i: number): Row => ({
      id: `result-${i}`, icon: "pin", title: <Bold text={p.name} query={typed} />, sub: p.address || undefined, miles: p.away ?? null,
      pick: () => onPick({ label: p.label, name: p.name, lat: p.lat, lon: p.lon, kind: "result", precision: p.precision }),
    });
    const nearRows = results.filter((p) => !p.far).map(toRow);
    const farRows = results.map((p, i) => ({ p, i })).filter(({ p }) => p.far).map(({ p, i }) => toRow(p, i));
    if (nearRows.length) sections.push({ rows: nearRows });
    if (farRows.length) sections.push({ heading: "Farther away", rows: farRows });
    if (mode === "trip") sections.push({ rows: [{ id: "typed", icon: "typed", title: `Use “${typed}” as typed`, sub: "Then enter the miles yourself", pick: () => onPick({ label: typed, name: typed, lat: null, lon: null, kind: "typed" }) }] });
  }
  const options = sections.flatMap((s) => s.rows);
  // Places found for the current query (saved, recent and search results; not the "as typed" row).
  const found = typed.length > 0 ? options.filter((o) => o.id !== "typed").length : 0;
  const settled = typed.length >= 2 && resultsFor === typed && !loading;
  const count = settled && status === "ok" ? found : null;
  const noMatch = settled && status === "ok" && found === 0;

  useEffect(() => { setActive(-1); }, [typed]);

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const o = options[active >= 0 ? active : 0];
      if (o && !o.disabled) o.pick();
    }
  }

  async function applyCity() {
    if (!city.trim() || !onCentreChange) return;
    setCityBusy(true); setCityErr("");
    const d = await fetch(`/api/geo/search?q=${encodeURIComponent(city)}&areas=1`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    setCityBusy(false);
    const hit: Result | undefined = d?.places?.[0];
    if (!hit) return setCityErr(d ? "Couldn’t find that. Try a city and state, or a ZIP code." : DOWN);
    onCentreChange({ lat: hit.lat, lon: hit.lon, label: city.trim() });
    setChanging(false); setCity("");
    input.current?.focus();
  }

  let idx = -1;
  const optionId = (i: number) => `${uid}-opt-${i}`;
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[70] flex flex-col bg-porcelain">
      <div className="px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            </span>
            <input ref={input} role="combobox" aria-expanded={options.length > 0} aria-controls={listId} aria-autocomplete="list"
              aria-activedescendant={active >= 0 ? optionId(active) : undefined} aria-label={title}
              className="field !min-h-[52px] !rounded-xl !pl-10 ring-2 ring-terracotta" placeholder={title} value={q} autoComplete="off" autoCorrect="off" spellCheck={false}
              enterKeyHint="search" onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} />
          </div>
          <button type="button" onClick={onClose} className="min-h-[44px] px-1 text-base font-medium text-brand">Cancel</button>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full" aria-hidden>
          {slow && <div className="h-full w-1/3 animate-pulse rounded-full bg-terracotta" />}
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p aria-live="polite" className="sr-only">{count === null ? "" : `${count} ${count === 1 ? "place" : "places"}`}</p>

        {noMatch && (
          <div className="card text-center">
            <p className="font-semibold">No places match “{typed}”</p>
            <p className="mt-1 text-sm text-slate-600">Check the spelling, or try the street address.</p>
          </div>
        )}

        {typed.length === 0 && here.status === "off" && (
          <div className="flex min-h-[56px] items-center gap-3 rounded-xl bg-porcelain-50 px-4 py-3 ring-1 ring-espresso/10">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-alabaster-50 text-slate-600"><PlaceIcon kind="here" /></span>
            <div className="min-w-0">
              <p className="text-base">Here isn’t available</p>
              <p className="text-sm text-slate-600">{here.why === "denied" ? "Location is off for this app" : "Couldn’t get your location"} · <button type="button" className="min-h-[44px] underline" onClick={() => setHowTo(true)}>How to turn it on</button></p>
            </div>
          </div>
        )}
        {typed.length === 0 && here.status === "locating" && (
          <div className="flex min-h-[56px] items-center gap-3 rounded-xl bg-porcelain-50 px-4 py-3 ring-1 ring-espresso/10">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-terracotta-10 text-brand"><PlaceIcon kind="here" /></span>
            <div><p className="text-base">Here</p><p className="text-sm text-slate-600">Finding where you are…</p></div>
          </div>
        )}

        {status === "down" && typed.length >= 2 && <p className="alert alert-info text-base">{DOWN}</p>}

        <ul id={listId} role="listbox" aria-label="Places" className="space-y-3">
          {sections.map((s, si) => (
            <li key={si} role="presentation">
              {s.heading && <p className="mb-2 px-1 text-sm font-semibold text-slate-600">{s.heading}</p>}
              <ul role="presentation" className="overflow-hidden rounded-xl bg-porcelain-50 ring-1 ring-espresso/10">
                {s.rows.map((r) => {
                  const i = ++idx;
                  return (
                    <li key={r.id} id={optionId(i)} role="option" aria-selected={active === i} aria-disabled={r.disabled || undefined} onClick={r.disabled ? undefined : r.pick}
                      className={`flex min-h-[64px] items-center ${r.disabled ? "cursor-default opacity-60" : "cursor-pointer"} gap-3 border-b border-espresso/10 px-4 py-2.5 last:border-b-0 hover:bg-alabaster-50 ${active === i ? "bg-alabaster-50" : ""}`}>
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${r.icon === "here" || r.icon === "church" || r.icon === "home" ? "bg-terracotta-10 text-brand" : "bg-alabaster-50 text-ink"}`}><PlaceIcon kind={r.icon} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base text-ink">{r.title}</span>
                        {r.sub && <span className="block truncate text-sm text-slate-600">{r.sub}</span>}
                      </span>
                      {typeof r.miles === "number" && <span className="shrink-0 text-sm text-slate-600">{r.miles < 0.1 ? "<0.1" : r.miles.toFixed(1)} mi</span>}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>

        {typed.length >= 2 && results.length > 0 && <p className="px-1 text-xs text-slate-500">© OpenStreetMap contributors</p>}

        {resolving && <p role="status" className="text-sm text-slate-600">Finding that place…</p>}

        {mode === "trip" && typed.length === 0 && !saved.church && !saved.home && (
          <Link href="/settings" className="flex min-h-[48px] items-center rounded-xl bg-porcelain-50 px-4 text-sm font-medium text-brand ring-1 ring-espresso/10">Save Home and Church in Settings</Link>
        )}

        <div className="text-center text-sm text-slate-600">
          {!changing ? (
            <p>Searching near {centre ? centre.label : "the church area"}{onCentreChange && <> · <button type="button" className="min-h-[44px] font-medium text-brand underline" onClick={() => setChanging(true)}>Change</button></>}</p>
          ) : (
            <div className="space-y-2 text-left">
              <label htmlFor={`${uid}-city`} className="label">Search near a city or ZIP, for this trip</label>
              <div className="flex gap-2">
                <input id={`${uid}-city`} autoFocus className="field !min-h-[44px]" placeholder="City and state, or ZIP" value={city} onChange={(e) => setCity(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCity(); } if (e.key === "Escape") { e.preventDefault(); setChanging(false); } }} />
                <button type="button" className="btn btn-secondary btn-sm" disabled={cityBusy} onClick={applyCity}>{cityBusy ? "Finding…" : "Use"}</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setChanging(false); setCityErr(""); }}>Cancel</button>
              </div>
              {cityErr && <p role="alert" className="text-sm text-red-700">{cityErr}</p>}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">{PRIVACY}</p>
        </div>
      </div>

      {howTo && (
        <div className="fixed inset-0 z-[80] flex items-end bg-ink/40" onClick={() => setHowTo(false)}>
          <div role="dialog" aria-modal="true" aria-label="Turn on location" className="w-full space-y-3 rounded-t-2xl bg-porcelain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <p className="font-semibold">Turn on location</p>
            <p className="text-sm text-slate-700">On iPhone: Settings › Privacy &amp; Security › Location Services › Safari Websites (or this app) › While Using the App. Then open Log a trip again.</p>
            <button type="button" autoFocus className="btn btn-dark btn-lg" onClick={() => setHowTo(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
