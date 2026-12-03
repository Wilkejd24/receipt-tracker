"use client";
import { useEffect, useState } from "react";

type Source = "device" | "home" | "custom" | "none";

/**
 * Shows where address searches are centered, so a wrong spot is visible and fixable. Order:
 * the phone's location, then the Home area from Settings. "Change" lets someone pick a city for this trip.
 * (A VPN or work network can make some location sources wrong, so this is never silent.)
 */
export default function SearchNear({ onChange }: { onChange: (near: string) => void }) {
  const [label, setLabel] = useState("");
  const [source, setSource] = useState<Source | "">("");
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  function apply(coords: string, src: Source, lbl: string) {
    onChange(coords); setSource(src); setLabel(lbl);
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      const home = await fetch("/api/settings").then((r) => r.json()).then((d) => d.settings).catch(() => null);
      const homeCoords = home?.homeLat != null && home?.homeLon != null ? `${home.homeLat},${home.homeLon}` : "";
      const device = await new Promise<string>((resolve) => {
        if (!navigator.geolocation) return resolve("");
        navigator.geolocation.getCurrentPosition(
          (p) => resolve(`${p.coords.latitude.toFixed(4)},${p.coords.longitude.toFixed(4)}`),
          () => resolve(""), { timeout: 5000, maximumAge: 600_000 },
        );
      });
      if (!alive) return;
      if (device) {
        apply(device, "device", "");
        const w = await fetch(`/api/geo/where?near=${device}`).then((r) => r.json()).catch(() => ({ label: "" }));
        if (alive) setLabel(w.label ?? "");
      } else if (homeCoords) apply(homeCoords, "home", home.homeLabel ?? "");
      else apply("", "none", "");
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function setCity() {
    if (!text.trim()) return;
    setBusy(true); setErr("");
    const d = await fetch(`/api/geo/search?q=${encodeURIComponent(text)}`).then((r) => r.json()).catch(() => ({ places: [] }));
    setBusy(false);
    const hit = d.places?.[0];
    if (!hit) return setErr("Couldn't find that. Try a city and state, or a ZIP code.");
    apply(`${hit.lat},${hit.lon}`, "custom", text.trim()); setEditing(false); setText("");
  }

  const where = source === "device" ? `your phone’s location${label ? ` (${label})` : ""}` : source === "home" ? `your home area (${label})` : source === "custom" ? label : "";
  return (
    <div className="text-sm">
      {source === "" ? <p className="text-slate-500" role="status">Finding your location…</p>
        : source === "none" ? <p className="text-slate-600" role="status">Searching the whole country. Set a city below so nearby places come first.</p>
        : <p className="text-slate-600" role="status">Searching near <b>{where}</b>.</p>}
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
