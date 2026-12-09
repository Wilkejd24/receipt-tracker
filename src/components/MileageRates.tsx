"use client";
import { useCallback, useEffect, useState } from "react";

interface Rate { id: string; effectiveFrom: string; effectiveTo: string | null; rateX10000: number }
const rateText = (x: number) => { let s = (x / 10000).toFixed(4); while (s.endsWith("0") && /\.\d{3,}$/.test(s)) s = s.slice(0, -1); return s; };
const empty = { id: "", from: "", to: "", rate: "" };

export default function MileageRates({ readOnly = false }: { readOnly?: boolean }) {
  const [rates, setRates] = useState<Rate[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [irsUrl, setIrsUrl] = useState("");
  const [months, setMonths] = useState(1);
  const [form, setForm] = useState(empty);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const d = await (await fetch("/api/mileage/rates")).json();
    setRates(d.rates ?? []); setCheckedAt(d.checkedAt ?? null); setIrsUrl(d.irsUrl ?? ""); setMonths(d.checkMonths ?? 1);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    setMsg(null);
    const res = await fetch(form.id ? `/api/mileage/rates/${form.id}` : "/api/mileage/rates", {
      method: form.id ? "PUT" : "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ from: form.from, to: form.to || null, rate: form.rate }),
    });
    const d = await res.json();
    if (!res.ok) return setMsg({ ok: false, text: d.error ?? "Could not save the rate." });
    setForm(empty); setMsg({ ok: true, text: "Rate saved." }); load();
  }
  async function drop(r: Rate) {
    if (!window.confirm(`Remove the $${rateText(r.rateX10000)} rate? Trips in that period will show “no rate”.`)) return;
    await fetch(`/api/mileage/rates/${r.id}`, { method: "DELETE" }); load();
  }

  return (
    <div className="space-y-4">
      <p className="text-slate-600">{readOnly
        ? "The reimbursement rate in dollars per mile, set by your admin. Each trip uses the rate in effect on its date."
        : "The reimbursement rate in dollars per mile. Each trip uses the rate in effect on its date, so when the IRS changes the rate, add the new one starting that day."}</p>
      {!readOnly && <div className="card space-y-2">
        <p className="text-sm">
          <b>Checked against the IRS:</b> {checkedAt ?? "not yet"}. The IRS usually sets the new rate in December and can change it mid-year, so the Mileage screen reminds you every December and January, and on the schedule below.
        </p>
        <div>
          <label className="label" htmlFor="r-every">Remind me to check the rate every</label>
          <select id="r-every" className="field" value={months} onChange={async (e) => {
            const v = Number(e.target.value); setMonths(v);
            await fetch("/api/mileage/rates/interval", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ months: v }) });
          }}>
            <option value={1}>1 month</option><option value={3}>3 months</option><option value={6}>6 months</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {irsUrl && <a href={irsUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">See the IRS rate ↗</a>}
          {rates.length > 0 && <button className="btn btn-secondary btn-sm" onClick={async () => { await fetch("/api/mileage/rates/confirm", { method: "POST" }); load(); }}>My rate is current</button>}
        </div>
      </div>}
      <ul className="list">
        {rates.length === 0 && <li className="p-4 text-slate-500">No rates yet.</li>}
        {rates.map((r) => (
          <li key={r.id} className="flex items-center justify-between p-4">
            <div><b>${rateText(r.rateX10000)}</b> per mile<div className="text-sm text-slate-500">from {r.effectiveFrom} {r.effectiveTo ? `to ${r.effectiveTo}` : "· no end date"}</div></div>
            {!readOnly && <div className="flex gap-1">
              <button className="btn btn-ghost btn-sm text-brand" onClick={() => setForm({ id: r.id, from: r.effectiveFrom, to: r.effectiveTo ?? "", rate: rateText(r.rateX10000) })}>Edit</button>
              <button className="btn btn-ghost btn-sm text-red-700" onClick={() => drop(r)}>Remove</button>
            </div>}
          </li>
        ))}
      </ul>
      {!readOnly && <div className="card space-y-3">
        <h2 className="font-display font-bold">{form.id ? "Edit rate" : "Add a rate"}</h2>
        <div><label className="label" htmlFor="r-rate">Dollars per mile</label><input id="r-rate" inputMode="decimal" className="field" placeholder="0.70" value={form.rate} onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="r-from">Starts</label><input id="r-from" type="date" className="field" value={form.from} onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))} /></div>
          <div><label className="label" htmlFor="r-to">Ends (optional)</label><input id="r-to" type="date" className="field" value={form.to} onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))} /></div>
        </div>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`alert ${msg.ok ? "alert-info" : "alert-error"}`}>{msg.text}</p>}
        <div className="flex gap-2">
          <button onClick={save} className="btn btn-primary flex-1">{form.id ? "Save rate" : "Add rate"}</button>
          {form.id && <button onClick={() => { setForm(empty); setMsg(null); }} className="btn btn-secondary">Cancel</button>}
        </div>
      </div>}
    </div>
  );
}
