"use client";
import { useCallback, useEffect, useState } from "react";

interface Rate { id: string; effectiveFrom: string; effectiveTo: string | null; rateX10000: number }
/** 7000 -> "0.70", 6550 -> "0.655" (same rule as `formatRate` in lib/mileage). */
const rateText = (x: number) => { let s = (x / 10000).toFixed(4); while (s.endsWith("0") && /\.\d{3,}$/.test(s)) s = s.slice(0, -1); return s; };
const rateOn = (rates: Rate[], date: string) => rates.find((r) => r.effectiveFrom <= date && (r.effectiveTo === null || date <= r.effectiveTo)) ?? null;

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...o });
/** "Jan 1, 2026". */
const longDate = (iso: string) => fmt(iso, { month: "short", day: "numeric", year: "numeric" });
/** "2023" for a whole calendar year, "Jan 1 – Dec 31, 2024", "Jul 1, 2025 – Jun 30, 2026", "From Jan 1, 2027". */
function rangeText(r: Rate): string {
  if (!r.effectiveTo) return `From ${longDate(r.effectiveFrom)}`;
  const y1 = r.effectiveFrom.slice(0, 4), y2 = r.effectiveTo.slice(0, 4);
  if (y1 === y2 && r.effectiveFrom.endsWith("-01-01") && r.effectiveTo.endsWith("-12-31")) return y1;
  if (y1 === y2) return `${fmt(r.effectiveFrom, { month: "short", day: "numeric" })} – ${longDate(r.effectiveTo)}`;
  return `${longDate(r.effectiveFrom)} – ${longDate(r.effectiveTo)}`;
}

const SAVE_ERROR = "Couldn’t save. Check your connection and try again.";

type Sheet = { id: string; rate: string; from: string; to: string } | null;

/**
 * The Mileage rate page (mockup 03, Flow 4): the rate in use now, the IRS check with one-tap "Still correct"
 * and the reminder interval, the other rates, and "+ Add a new rate" in a bottom sheet. Tapping a rate opens
 * the same sheet to edit or remove it. Staff (`readOnly`) see the rate card and history only.
 */
export default function MileageRates({ readOnly = false, today }: { readOnly?: boolean; /** The server's date (`todayIso()`), as the hub and `GET /api/mileage` use. */ today: string }) {
  const [rates, setRates] = useState<Rate[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [irsUrl, setIrsUrl] = useState("");
  const [months, setMonths] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const d = await fetch("/api/mileage/rates").then((r) => r.json()).catch(() => ({}));
    setRates(d.rates ?? []); setCheckedAt(d.checkedAt ?? null); setIrsUrl(d.irsUrl ?? ""); setMonths(d.checkMonths ?? 1); setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  const current = rateOn(rates, today) ?? rates[0] ?? null;
  const later = rates.filter((r) => r !== current && r.effectiveFrom > today);
  const earlier = rates.filter((r) => r !== current && r.effectiveFrom <= today);

  async function stillCorrect() {
    setConfirming(true); setError("");
    const res = await fetch("/api/mileage/rates/confirm", { method: "POST" }).catch(() => null);
    if (res?.ok) await load();
    else setError(SAVE_ERROR);
    setConfirming(false);
  }
  async function interval(v: number) {
    const prev = months;
    setMonths(v); setError("");
    const res = await fetch("/api/mileage/rates/interval", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ months: v }) }).catch(() => null);
    if (!res?.ok) { setMonths(prev); setError(SAVE_ERROR); }
  }
  const open = (r: Rate) => setSheet({ id: r.id, rate: rateText(r.rateX10000), from: r.effectiveFrom, to: r.effectiveTo ?? "" });

  const list = (title: string, items: Rate[]) => items.length > 0 && (
    <section className="space-y-2" aria-label={title}>
      <h2 className="px-1 text-sm font-semibold text-slate-600">{title}</h2>
      <ul className="list">
        {items.map((r) => {
          const inner = <><span className="text-base text-ink">${rateText(r.rateX10000)} a mile</span><span className="text-[15px] text-slate-500">{rangeText(r)}</span></>;
          return (
            <li key={r.id}>
              {readOnly
                ? <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2">{inner}</div>
                : <button type="button" onClick={() => open(r)} aria-label={`Edit the $${rateText(r.rateX10000)} rate, ${rangeText(r)}`} className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-alabaster-50">{inner}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="space-y-5">
      {current ? (
        <section className="rounded-xl bg-espresso p-5 text-porcelain shadow-sm" aria-label="Rate now">
          <p className="text-sm font-semibold text-terracotta-50">Rate now</p>
          <p className="mt-1 flex items-baseline gap-2"><span className="font-display text-5xl font-extrabold tracking-tight">${rateText(current.rateX10000)}</span><span className="text-xl font-semibold">a mile</span></p>
          <p className="mt-1 text-[15px] text-terracotta-50">
            {current.effectiveFrom > today ? "Starts" : "Since"} {longDate(current.effectiveFrom)} · each trip uses the rate on its date
          </p>
          {!readOnly && (
            <button type="button" onClick={() => open(current)} className="mt-3 min-h-[44px] shrink-0 rounded-xl bg-white px-4 text-base font-medium text-ink ring-1 ring-inset ring-alabaster hover:bg-alabaster-50">Edit this rate</button>
          )}
        </section>
      ) : loaded && (
        <section className="card space-y-1">
          <p className="text-base font-semibold">No mileage rate yet</p>
          <p className="text-sm text-slate-600">{readOnly ? "Trips still save. Dollars show once your admin sets the rate." : "Trips still save. Add the IRS rate so they show dollars."}</p>
        </section>
      )}

      {!readOnly && (
        <section className="card space-y-3" aria-label="IRS check">
          <div>
            <p className="font-display text-lg font-bold">{checkedAt ? `Checked with the IRS ${fmt(checkedAt, { month: "short", day: "numeric", ...(checkedAt.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) })}` : "Not checked with the IRS yet"}</p>
            <p className="text-sm text-slate-600">The IRS sets next year’s rate in December.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {irsUrl && <a href={irsUrl} target="_blank" rel="noreferrer" className="btn btn-secondary">See IRS rate ↗</a>}
            {rates.length > 0 && <button type="button" onClick={stillCorrect} disabled={confirming} className="btn btn-dark">{confirming ? "Saving…" : "Still correct"}</button>}
          </div>
          {error && <p role="alert" className="alert alert-error">{error}</p>}
          <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-espresso/10 pt-3">
            <label htmlFor="r-every" className="text-base">Remind me every</label>
            <select id="r-every" className="min-h-[44px] rounded-lg bg-transparent px-2 text-right text-base text-slate-600" value={months} onChange={(e) => interval(Number(e.target.value))}>
              <option value={1}>1 month</option><option value={3}>3 months</option><option value={6}>6 months</option>
            </select>
          </div>
        </section>
      )}

      {list("Starting later", later)}
      {list("Earlier rates", earlier)}

      {!readOnly && (
        <button type="button" onClick={() => setSheet({ id: "", rate: "", from: "", to: "" })} className="btn btn-lg bg-terracotta-10 text-brand">+ Add a new rate</button>
      )}

      {sheet && <RateSheet initial={sheet} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />}
    </div>
  );
}

/** Bottom sheet: rate, start and optional end. With an existing rate, also Remove (confirmed inline). */
function RateSheet({ initial, onClose, onSaved }: { initial: NonNullable<Sheet>; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const editing = !!initial.id;

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await fetch(editing ? `/api/mileage/rates/${form.id}` : "/api/mileage/rates", {
      method: editing ? "PUT" : "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ from: form.from, to: form.to || null, rate: form.rate }),
    }).catch(() => null);
    if (res?.ok) return onSaved();
    setBusy(false);
    setError((res && ((await res.json().catch(() => ({}))) as { error?: string }).error) || "Couldn’t save the rate. Check your connection and try again.");
  }
  async function remove() {
    setBusy(true);
    const res = await fetch(`/api/mileage/rates/${form.id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) return onSaved();
    setBusy(false); setError("Couldn’t remove the rate. Try again.");
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end bg-ink/40" onClick={onClose}>
      <form role="dialog" aria-modal="true" aria-label={editing ? "Edit rate" : "Add a new rate"} onSubmit={save} onClick={(e) => e.stopPropagation()}
        className="mx-auto w-full max-w-xl space-y-4 rounded-t-2xl bg-porcelain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">{editing ? "Edit rate" : "Add a new rate"}</h2>
          <button type="button" onClick={onClose} className="min-h-[44px] px-2 text-base font-medium text-brand">Cancel</button>
        </div>
        <div>
          <label className="label" htmlFor="r-rate">Dollars per mile</label>
          <input id="r-rate" autoFocus inputMode="decimal" className="field" placeholder="0.70" value={form.rate} onChange={(e) => setForm((f) => ({ ...f, rate: e.target.value }))} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="r-from">Starts</label><input id="r-from" type="date" className="field" value={form.from} onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))} /></div>
          <div><label className="label" htmlFor="r-to">Ends (optional)</label><input id="r-to" type="date" className="field" value={form.to} onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))} /></div>
        </div>
        <p className="text-sm text-slate-600">Each trip uses the rate on its date. When the IRS changes the rate, add the new one starting that day.</p>
        {error && <p role="alert" className="alert alert-error">{error}</p>}
        <button disabled={busy} className="btn btn-primary btn-lg">{busy && !removing ? "Saving…" : editing ? "Save rate" : "Add rate"}</button>
        {editing && (removing ? (
          <div className="space-y-2 rounded-xl bg-red-50 p-3">
            <p className="text-sm text-red-800">Remove the ${form.rate} rate? Trips in that period will show “no rate”.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={remove} className="btn btn-danger">Remove</button>
              <button type="button" onClick={() => setRemoving(false)} className="btn btn-secondary">Keep it</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setRemoving(true)} className="btn btn-ghost w-full text-red-700">Remove this rate</button>
        ))}
      </form>
    </div>
  );
}
