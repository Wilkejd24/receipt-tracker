"use client";
import { useCallback, useEffect, useState } from "react";
import { datePreset } from "@/lib/date-presets";
import { formatCents } from "@/lib/money";

interface Trip { id: string; date: string; milesX100: number; roundTrip: boolean; totalMilesX100: number; description: string; startLocation: string | null; endLocation: string | null; rateX10000: number | null }
interface Rate { id: string; effectiveFrom: string; effectiveTo: string | null; rateX10000: number }
interface Freq { id: string; label: string; milesX100: number; roundTrip: boolean; description: string; startLocation: string | null; endLocation: string | null }
interface Summary { trips: number; totalMilesX100: number; unrated: number; cents: number }

const input = "field";
const label = "label";
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const miles = (x: number) => (x / 100).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const rateText = (x: number) => { let s = (x / 10000).toFixed(4); while (s.endsWith("0") && /\.\d{3,}$/.test(s)) s = s.slice(0, -1); return s; };
const prettyDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const blank = () => ({ date: today(), miles: "", roundTrip: false, description: "", startLocation: "", endLocation: "" });

export default function MileageManager() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [rates, setRates] = useState<Rate[]>([]);
  const [frequent, setFrequent] = useState<Freq[]>([]);
  const [summary, setSummary] = useState<Summary>({ trips: 0, totalMilesX100: 0, unrated: 0, cents: 0 });
  const [range, setRange] = useState(() => datePreset("this_month"));
  const [form, setForm] = useState(blank());
  const [editId, setEditId] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [ratesOpen, setRatesOpen] = useState(false);
  const [rateForm, setRateForm] = useState({ id: "", from: "", to: "", rate: "" });

  const load = useCallback(async () => {
    const p = new URLSearchParams();
    if (range.from) p.set("from", range.from);
    if (range.to) p.set("to", range.to);
    const d = await (await fetch(`/api/mileage?${p}`)).json();
    setTrips(d.trips ?? []); setRates(d.rates ?? []); setFrequent(d.frequent ?? []); setSummary(d.summary);
  }, [range]);
  useEffect(() => { load(); }, [load]);

  const set = (k: keyof ReturnType<typeof blank>, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const fail = (text: string) => setMsg({ ok: false, text });

  async function save() {
    setBusy(true); setMsg(null);
    const res = await fetch(editId ? `/api/mileage/${editId}` : "/api/mileage", { method: editId ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) return fail(d.error ?? "Could not save.");
    setMsg({ ok: true, text: editId ? "Trip updated." : "Trip added." });
    setEditId(null);
    setForm((f) => ({ ...blank(), date: f.date })); // keep the date: you often enter several trips for one day
    setMore(false);
    if ((range.from && form.date < range.from) || (range.to && form.date > range.to)) setRange({ from: "", to: "" }); // make sure the new trip is visible
    else load();
  }
  async function saveFrequent() {
    const name = window.prompt("Name this frequent trip (e.g. “Home to church”)");
    if (!name?.trim()) return;
    const res = await fetch("/api/mileage/frequent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...form, label: name }) });
    const d = await res.json();
    if (!res.ok) return fail(d.error ?? "Could not save.");
    setMsg({ ok: true, text: "Frequent trip saved." }); load();
  }
  const fillFromFrequent = (f: Freq) => {
    setEditId(null);
    setForm((c) => ({ ...c, miles: String(f.milesX100 / 100), roundTrip: f.roundTrip, description: f.description, startLocation: f.startLocation ?? "", endLocation: f.endLocation ?? "" }));
    setMore(!!(f.startLocation || f.endLocation));
  };
  async function dropFrequent(f: Freq) {
    if (!window.confirm(`Remove the frequent trip “${f.label}”?`)) return;
    await fetch(`/api/mileage/frequent/${f.id}`, { method: "DELETE" }); load();
  }
  const edit = (t: Trip) => {
    setEditId(t.id);
    setForm({ date: t.date, miles: String(t.milesX100 / 100), roundTrip: t.roundTrip, description: t.description, startLocation: t.startLocation ?? "", endLocation: t.endLocation ?? "" });
    setMore(!!(t.startLocation || t.endLocation));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  async function dropTrip(t: Trip) {
    if (!window.confirm(`Remove the ${prettyDate(t.date)} trip (${miles(t.totalMilesX100)} mi)?`)) return;
    await fetch(`/api/mileage/${t.id}`, { method: "DELETE" });
    if (editId === t.id) { setEditId(null); setForm(blank()); }
    load();
  }

  // ----- rates -----
  async function saveRate() {
    setMsg(null);
    const body = JSON.stringify({ from: rateForm.from, to: rateForm.to || null, rate: rateForm.rate });
    const res = await fetch(rateForm.id ? `/api/mileage/rates/${rateForm.id}` : "/api/mileage/rates", { method: rateForm.id ? "PUT" : "POST", headers: { "content-type": "application/json" }, body });
    const d = await res.json();
    if (!res.ok) return fail(d.error ?? "Could not save the rate.");
    setRateForm({ id: "", from: "", to: "", rate: "" }); setMsg({ ok: true, text: "Rate saved." }); load();
  }
  async function dropRate(r: Rate) {
    if (!window.confirm(`Remove the $${rateText(r.rateX10000)} rate? Trips in that period will show “no rate”.`)) return;
    await fetch(`/api/mileage/rates/${r.id}`, { method: "DELETE" }); load();
  }

  const exportUrl = (kind: string) => { const p = new URLSearchParams(); if (range.from) p.set("from", range.from); if (range.to) p.set("to", range.to); return `/api/mileage/export/${kind}?${p}`; };
  const preset = (k: "this_month" | "last_month" | "this_year") => setRange(datePreset(k));

  return (
    <div className="space-y-4">
      {/* quick add */}
      <section className="space-y-3 card">
        <h2 className="font-semibold">{editId ? "Edit trip" : "Add a trip"}</h2>
        {frequent.length > 0 && !editId && (
          <div className="flex flex-wrap gap-2">
            {frequent.map((f) => (
              <span key={f.id} className="inline-flex items-center rounded-full bg-slate-100 text-sm">
                <button className="py-1.5 pl-3 pr-2" onClick={() => fillFromFrequent(f)}>{f.label} · {miles(f.milesX100)}{f.roundTrip ? " RT" : ""}</button>
                <button aria-label={`Remove ${f.label}`} className="py-1.5 pl-1 pr-3 text-slate-400" onClick={() => dropFrequent(f)}>✕</button>
              </span>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div><label className={label}>Date</label><input type="date" className={input} value={form.date} onChange={(e) => set("date", e.target.value)} /></div>
          <div><label className={label}>Miles (one way)</label><input inputMode="decimal" className={input} placeholder="12.4" value={form.miles} onChange={(e) => set("miles", e.target.value)} /></div>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={form.roundTrip} onChange={(e) => set("roundTrip", e.target.checked)} />Round trip (counts the miles twice)</label>
        <div><label className={label}>Purpose / description</label><input className={input} placeholder="Hospital visit, youth lunch…" value={form.description} onChange={(e) => set("description", e.target.value)} /></div>
        {more ? (
          <div className="grid grid-cols-2 gap-3">
            <div><label className={label}>From</label><input className={input} value={form.startLocation} onChange={(e) => set("startLocation", e.target.value)} /></div>
            <div><label className={label}>To</label><input className={input} value={form.endLocation} onChange={(e) => set("endLocation", e.target.value)} /></div>
          </div>
        ) : (
          <button className="text-sm text-blue-600 underline" onClick={() => setMore(true)}>Add from / to</button>
        )}
        {msg && <p role={msg.ok ? "status" : "alert"} className={`alert ${msg.ok ? "alert-info" : "alert-error"}`}>{msg.text}</p>}
        <div className="flex gap-2">
          <button disabled={busy} onClick={save} className="btn btn-primary flex-1">{editId ? "Save changes" : "Add trip"}</button>
          {editId ? (
            <button onClick={() => { setEditId(null); setForm(blank()); setMsg(null); }} className="btn btn-secondary">Cancel</button>
          ) : (
            <button onClick={saveFrequent} className="btn btn-secondary text-sm">Save as frequent</button>
          )}
        </div>
        {rates.length === 0 && <p className="alert alert-warn">No mileage rate is set yet, so no dollar amounts can be figured. Set one under “Mileage rates” below.</p>}
      </section>

      {/* period + summary */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {([["this_month", "This month"], ["last_month", "Last month"], ["this_year", "This year"]] as const).map(([k, t]) => (
            <button key={k} onClick={() => preset(k)} className="rounded-full bg-white px-3 py-1.5 ring-1 ring-slate-300">{t}</button>
          ))}
          <button onClick={() => setRange({ from: "", to: "" })} className="rounded-full bg-white px-3 py-1.5 ring-1 ring-slate-300">All</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={label}>From</label><input type="date" className={input} value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></div>
          <div><label className={label}>To</label><input type="date" className={input} value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></div>
        </div>
        <div className="card">
          <div className="flex items-end justify-between">
            <div><div className="text-sm text-slate-500">{summary.trips} trip{summary.trips === 1 ? "" : "s"} · {miles(summary.totalMilesX100)} miles</div>
              <div className="text-2xl font-semibold">{formatCents(summary.cents)}</div></div>
            <div className="text-xs text-slate-500">rounded once, on the total</div>
          </div>
          {summary.unrated > 0 && <p className="mt-2 text-sm text-red-700">{summary.unrated} trip{summary.unrated === 1 ? " has" : "s have"} no rate for its date and {summary.unrated === 1 ? "isn't" : "aren't"} in this amount.</p>}
          {summary.trips > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <a href={exportUrl("report")} target="_blank" rel="noreferrer" className="btn btn-primary">PDF report</a>
              <a href={exportUrl("csv")} className="btn btn-secondary">CSV</a>
              <a href={exportUrl("xlsx")} className="btn btn-secondary">XLSX</a>
            </div>
          )}
        </div>
      </section>

      {/* list */}
      <section className="space-y-2">
        {trips.length === 0 && <p className="card text-slate-500">No trips in this period.</p>}
        {trips.map((t) => (
          <div key={t.id} className="card !p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium">{t.description || "Trip"}</div>
                <div className="text-sm text-slate-500">{prettyDate(t.date)}{t.roundTrip ? " · round trip" : ""}{t.startLocation || t.endLocation ? ` · ${[t.startLocation, t.endLocation].filter(Boolean).join(" → ")}` : ""}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-semibold">{miles(t.totalMilesX100)} mi</div>
                <div className={`text-xs ${t.rateX10000 === null ? "text-red-700" : "text-slate-500"}`}>{t.rateX10000 === null ? "no rate" : `$${rateText(t.rateX10000)}/mi`}</div>
              </div>
            </div>
            <div className="mt-2 flex gap-4 text-sm">
              <button className="text-blue-600" onClick={() => edit(t)}>Edit</button>
              <button className="text-red-600" onClick={() => dropTrip(t)}>Remove</button>
            </div>
          </div>
        ))}
      </section>

      {/* rates */}
      <section className="card">
        <button className="flex w-full items-center justify-between font-semibold" onClick={() => setRatesOpen((o) => !o)}>
          <span>Mileage rates</span><span className="text-slate-400">{ratesOpen ? "−" : "+"}</span>
        </button>
        {ratesOpen && (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-slate-600">Dollars per mile, by date range. Each trip uses the rate in effect on its date. Leave “Ends” empty for a rate with no end date.</p>
            {rates.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                <div><b>${rateText(r.rateX10000)}</b> per mile<div className="text-slate-500">{r.effectiveFrom} to {r.effectiveTo ?? "no end date"}</div></div>
                <div className="flex gap-3">
                  <button className="text-blue-600" onClick={() => setRateForm({ id: r.id, from: r.effectiveFrom, to: r.effectiveTo ?? "", rate: rateText(r.rateX10000) })}>Edit</button>
                  <button className="text-red-600" onClick={() => dropRate(r)}>Remove</button>
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3">
              <div><label className={label}>Starts</label><input type="date" className={input} value={rateForm.from} onChange={(e) => setRateForm((f) => ({ ...f, from: e.target.value }))} /></div>
              <div><label className={label}>Ends (optional)</label><input type="date" className={input} value={rateForm.to} onChange={(e) => setRateForm((f) => ({ ...f, to: e.target.value }))} /></div>
            </div>
            <div><label className={label}>Dollars per mile</label><input inputMode="decimal" className={input} placeholder="0.70" value={rateForm.rate} onChange={(e) => setRateForm((f) => ({ ...f, rate: e.target.value }))} /></div>
            <div className="flex gap-2">
              <button onClick={saveRate} className="btn btn-primary flex-1">{rateForm.id ? "Save rate" : "Add rate"}</button>
              {rateForm.id && <button onClick={() => setRateForm({ id: "", from: "", to: "", rate: "" })} className="btn btn-secondary">Cancel</button>}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
