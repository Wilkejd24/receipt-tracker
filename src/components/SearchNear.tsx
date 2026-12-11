"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Source = "device" | "home" | "custom" | "none";
type Why = "" | "denied" | "unavailable" | "timeout" | "unsupported";

/** Asks the phone where it is. Resolves with coordinates, or the reason it couldn't. */
function locate(): Promise<{ coords: string } | { why: Exclude<Why, ""> }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ why: "unsupported" });
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ coords: `${p.coords.latitude.toFixed(4)},${p.coords.longitude.toFixed(4)}` }),
      (e) => resolve({ why: e.code === 1 ? "denied" : e.code === 3 ? "timeout" : "unavailable" }),
      { timeout: 12_000, maximumAge: 300_000, enableHighAccuracy: false },
    );
  });
}

/**
 * Shows where address searches are centered, so a wrong spot is visible and fixable. Order:
 * the phone's location, then the Home area from Settings. "Change" lets someone pick a city for this trip.
 * (A VPN or work network can make some location sources wrong, so this is never silent.)
 */
export default function SearchNear({ onChange, noteSlot }: { onChange: (near: string) => void; /** Where to show the location-off help (e.g. below the address fields). Defaults to inline. */ noteSlot?: HTMLElement | null }) {
  const [label, setLabel] = useState("");
  const [source, setSource] = useState<Source | "">("");
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<Why>("");
  const [home, setHome] = useState<{ coords: string; label: string } | null>(null);

  function apply(coords: string, src: Source, lbl: string) {
    onChange(coords); setSource(src); setLabel(lbl);
  }

  async function useDevice() {
    setWhy("");
    const r = await locate();
    if ("coords" in r) {
      apply(r.coords, "device", "");
      const w = await fetch(`/api/geo/where?near=${r.coords}`).then((x) => x.json()).catch(() => ({ label: "" }));
      setLabel(w.label ?? "");
    } else {
      setWhy(r.why);
      if (home) apply(home.coords, "home", home.label); else apply("", "none", "");
    }
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      const st = await fetch("/api/settings").then((r) => r.json()).then((d) => d.settings).catch(() => null);
      const h = st?.homeLat != null && st?.homeLon != null ? { coords: `${st.homeLat},${st.homeLon}`, label: st.homeLabel ?? "" } : null;
      if (!alive) return;
      setHome(h);
      const r = await locate();
      if (!alive) return;
      if ("coords" in r) {
        apply(r.coords, "device", "");
        const w = await fetch(`/api/geo/where?near=${r.coords}`).then((x) => x.json()).catch(() => ({ label: "" }));
        if (alive) setLabel(w.label ?? "");
      } else {
        setWhy(r.why);
        if (h) apply(h.coords, "home", h.label); else apply("", "none", "");
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function setCity() {
    if (!text.trim()) return;
    setBusy(true); setErr("");
    const d = await fetch(`/api/geo/search?q=${encodeURIComponent(text)}&areas=1`).then((r) => r.json()).catch(() => ({ places: [] }));
    setBusy(false);
    const hit = d.places?.[0];
    if (!hit) return setErr("Couldn't find that. Try a city and state, or a ZIP code.");
    apply(`${hit.lat},${hit.lon}`, "custom", text.trim()); setEditing(false); setText("");
  }

  const help = (
    <>
      <p>
        {why === "denied" ? <><b>Location is turned off for this app.</b> On iPhone: Settings → Privacy &amp; Security → Location Services → Safari Websites (or the app’s name) → While Using the App. Then tap Try again.</>
          : why === "timeout" ? <><b>Your phone took too long to answer.</b> Check that Location Services is on, then tap Try again.</>
          : why === "unsupported" ? <><b>This browser can’t share location.</b></>
          : <><b>Couldn’t get your location.</b> Check that Location Services is on.</>}
      </p>
      {why !== "unsupported" && <button type="button" className="btn btn-secondary btn-sm" onClick={useDevice}>Try again</button>}
    </>
  );
  const showNote = why !== "" && source !== "device" && source !== "custom";
  const note: ReactNode = showNote && (
    noteSlot && why === "denied" ? (
      <details className="alert alert-warn text-sm">
        <summary className="cursor-pointer font-medium">Location off — how to turn it on</summary>
        <div className="mt-2 space-y-2">{help}</div>
      </details>
    ) : (
      <div className="alert alert-warn my-2 space-y-1 text-sm">{help}</div>
    )
  );
  const where = source === "device" ? `your phone’s location${label ? ` (${label})` : ""}` : source === "home" ? `your home area (${label})` : source === "custom" ? label : "";
  return (
    <div className="text-sm">
      {source === "" ? <p className="text-slate-500" role="status">Finding your location…</p>
        : source === "none" ? <p className="text-slate-600" role="status">Searching around the church area first. Set a city below so places near you come first.</p>
        : <p className="text-slate-600" role="status">Searching near <b>{where}</b>.</p>}
      {noteSlot ? (note ? createPortal(note, noteSlot) : null) : note}
      {!editing ? (
        <button type="button" className="font-medium text-brand underline" onClick={() => setEditing(true)}>{source === "none" ? "Set a city" : "Wrong place? Change"}</button>
      ) : (
        <div className="mt-2 flex gap-2">
          <input aria-label="City or ZIP" className="field !min-h-[44px]" placeholder="City and state, or ZIP" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setCity(); } }} />
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={setCity}>{busy ? "…" : "Use"}</button>
        </div>
      )}
      {err && <p className="mt-1 text-red-700" role="alert">{err}</p>}
    </div>
  );
}
