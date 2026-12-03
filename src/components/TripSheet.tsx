"use client";
import { useState } from "react";

export interface Trip { id: string; date: string; milesX100: number; roundTrip: boolean; totalMilesX100: number; description: string; startLocation: string | null; endLocation: string | null; rateX10000: number | null }
export interface Freq { id: string; label: string; milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const num = (x: number) => String(x / 100);

/** Full-screen form for adding or editing one trip. Only the four things you always need are shown first. */
export default function TripSheet({ trip, frequent, lastDate, onClose, onSaved }: {
  trip: Trip | null; frequent: Freq[]; lastDate: string; onClose: () => void; onSaved: () => void;
}) {
  const [f, setF] = useState({
    date: trip?.date || lastDate || today(),
    miles: trip ? num(trip.milesX100) : "",
    roundTrip: trip?.roundTrip ?? false,
    description: trip?.description ?? "",
    startLocation: trip?.startLocation ?? "",
    endLocation: trip?.endLocation ?? "",
  });
  const [more, setMore] = useState(!!(trip?.startLocation || trip?.endLocation));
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
  const fill = (q: Freq) => {
    setF((c) => ({ ...c, miles: num(q.milesX100), roundTrip: q.roundTrip, description: q.description || q.label, startLocation: q.startLocation ?? "", endLocation: q.endLocation ?? "" }));
    setMore(!!(q.startLocation || q.endLocation));
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={trip ? "Edit trip" : "Add a trip"} className="fixed inset-0 z-50 flex flex-col bg-slate-50">
      <div className="flex items-center justify-between border-b bg-white px-4 py-3">
        <button onClick={onClose} className="btn btn-ghost btn-sm">Cancel</button>
        <h2 className="font-semibold">{trip ? "Edit trip" : "Add a trip"}</h2>
        <span className="w-16" />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {!trip && frequent.length > 0 && (
          <div>
            <div className="label">Quick fill</div>
            <div className="flex flex-wrap gap-2">
              {frequent.map((q) => (
                <button key={q.id} onClick={() => fill(q)} className="btn btn-secondary btn-sm">{q.label}</button>
              ))}
            </div>
          </div>
        )}
        <div>
          <label className="label" htmlFor="m-miles">Miles, one way</label>
          <input id="m-miles" autoFocus={!trip} inputMode="decimal" className="field text-2xl" placeholder="12.4" value={f.miles} onChange={(e) => set("miles", e.target.value)} />
        </div>
        <label className="card flex items-center gap-3 !p-3">
          <input type="checkbox" className="h-6 w-6" checked={f.roundTrip} onChange={(e) => set("roundTrip", e.target.checked)} />
          <span><b>Round trip</b><span className="block text-sm text-slate-500">Counts the miles twice</span></span>
        </label>
        <div>
          <label className="label" htmlFor="m-date">Date</label>
          <input id="m-date" type="date" className="field" value={f.date} onChange={(e) => set("date", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="m-desc">What was it for?</label>
          <input id="m-desc" className="field" placeholder="Hospital visit, youth lunch…" value={f.description} onChange={(e) => set("description", e.target.value)} />
        </div>
        {more ? (
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="m-from">From</label><input id="m-from" className="field" value={f.startLocation} onChange={(e) => set("startLocation", e.target.value)} /></div>
            <div><label className="label" htmlFor="m-to">To</label><input id="m-to" className="field" value={f.endLocation} onChange={(e) => set("endLocation", e.target.value)} /></div>
          </div>
        ) : (
          <button className="text-sm text-blue-700 underline" onClick={() => setMore(true)}>Add from / to places</button>
        )}
        {err && <p role="alert" className="alert alert-error">{err}</p>}
      </div>
      <div className="space-y-2 border-t bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button disabled={busy} onClick={save} className="btn btn-primary btn-lg">{trip ? "Save changes" : "Add trip"}</button>
        {!trip && <button onClick={saveFrequent} className="w-full text-center text-sm text-slate-600 underline">Save this as a quick-fill trip</button>}
      </div>
    </div>
  );
}
