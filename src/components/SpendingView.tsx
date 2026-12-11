"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { datePreset } from "@/lib/date-presets";
import { shortDate, stripTotalSuffix } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { colorFor, describeRange, pieSlices, type SpendItem, type Spending } from "@/lib/spending-core";
import { ChevronIcon } from "./Icons";

// Christ Community brand palette in a fixed order, alternating dark and light so neighbouring slices differ in
// lightness, not hue alone. Other = a neutral Charcoal tint.
const COLORS = ["#945733", "#93a9a6", "#5f483d", "#cdb587", "#607962", "#deb7a0", "#302f2e", "#cbcc96"];
const OTHER = "#c1c1c0";
const swatch = (c: number | "other") => (c === "other" ? OTHER : COLORS[c]);

type Preset = "this_month" | "last_month" | "this_year" | "last_year" | "all" | "custom";
const PRESETS: [Exclude<Preset, "custom">, string][] = [["this_month", "This month"], ["last_month", "Last month"], ["this_year", "This year"], ["last_year", "Last year"], ["all", "All time"]];

const R = 80;
const C = 2 * Math.PI * R;
const pct = (share: number) => `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`;

const ROW = "flex items-center justify-between gap-3 py-3 pl-11 pr-4";

function rowBody(it: SpendItem) {
  return (
    <>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{stripTotalSuffix(it.name || it.vendor || "Expense", it.splitOfCents ?? it.amountCents)}</span>
        <span className="block text-xs text-slate-500">{it.person ? `${it.person} · ` : ""}{shortDate(it.date)}{it.vendor && it.name && it.vendor !== it.name ? ` · ${it.vendor}` : ""}{it.splitOfCents !== null ? ` · part of ${formatCents(it.splitOfCents)}` : ""}</span>
      </span>
      <span className="shrink-0 text-sm font-medium tabular-nums">{formatCents(it.amountCents)}</span>
    </>
  );
}

export default function SpendingView({ data, preset, from, to, isAdmin = false, everyone = false, viewerId }: {
  data: Spending; preset: Preset; from?: string; to?: string; isAdmin?: boolean; everyone?: boolean; viewerId?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [custom, setCustom] = useState({ from: from ?? "", to: to ?? "" });
  const [showCustom, setShowCustom] = useState(preset === "custom");

  const slices = useMemo(() => pieSlices(data.lines), [data.lines]);
  const positiveTotal = slices.reduce((s, x) => s + x.cents, 0);
  const sliceOf = (key: string) => slices.find((s) => s.key === key) ?? slices.find((s) => s.key === "~other" && colorFor(data.lines, key) === "other");

  function go(p: Exclude<Preset, "custom">) {
    setShowCustom(false);
    const r = p === "all" ? { from: "", to: "" } : datePreset(p);
    const q = new URLSearchParams({ preset: p });
    if (everyone) q.set("who", "everyone");
    if (r.from) q.set("from", r.from);
    if (r.to) q.set("to", r.to);
    router.push(`/spending?${q}`);
  }
  function applyCustom() {
    const q = new URLSearchParams({ preset: "custom" });
    if (everyone) q.set("who", "everyone");
    if (custom.from) q.set("from", custom.from);
    if (custom.to) q.set("to", custom.to);
    router.push(`/spending?${q}`);
  }
  function pick(who: "mine" | "everyone") {
    const q = new URLSearchParams({ preset });
    if (who === "everyone") q.set("who", "everyone");
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    router.push(`/spending?${q}`);
  }
  function toggle(key: string) {
    setOpen((o) => (o === key ? null : key));
  }

  const selected = open ? data.lines.find((l) => l.key === open) : undefined;
  const selSlice = open ? sliceOf(open) : undefined;

  let offset = 0;
  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Whose spending">
          <button role="tab" aria-selected={!everyone} onClick={() => pick("mine")} className={`chip ${!everyone ? "chip-on" : ""}`}>Mine</button>
          <button role="tab" aria-selected={everyone} onClick={() => pick("everyone")} className={`chip ${everyone ? "chip-on" : ""}`}>Everyone</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Time frame">
        {PRESETS.map(([k, t]) => (
          <button key={k} role="tab" aria-selected={preset === k} onClick={() => go(k)} className={`chip ${preset === k ? "chip-on" : ""}`}>{t}</button>
        ))}
        <button role="tab" aria-selected={preset === "custom"} onClick={() => setShowCustom((s) => !s)} className={`chip ${preset === "custom" ? "chip-on" : ""}`}>Custom</button>
      </div>

      {showCustom && (
        <div className="card space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="sp-from">From</label><input id="sp-from" type="date" className="field" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} /></div>
            <div><label className="label" htmlFor="sp-to">To</label><input id="sp-to" type="date" className="field" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} /></div>
          </div>
          <button onClick={applyCustom} className="btn btn-primary w-full">Show spending</button>
        </div>
      )}

      <p className="text-sm text-slate-500">{describeRange(from, to)}</p>

      {data.expenseCount === 0 ? (
        <div className="card py-10 text-center">
          <p className="font-medium">No expenses in this time frame</p>
          <p className="mt-1 text-sm text-slate-500">Try a different time frame above.</p>
        </div>
      ) : (
        <>
          <section className="card flex flex-col items-center" aria-label="Spending by account line">
            <div className="relative h-[220px] w-[220px]">
              <svg viewBox="0 0 200 200" className="h-full w-full" role="group" aria-label={`Spending by account line, total ${formatCents(data.totalCents)}`}>
                <circle cx="100" cy="100" r={R} fill="none" stroke="#f5f0e4" strokeWidth="28" />
                <g transform="rotate(-90 100 100)">
                  {slices.map((s) => {
                    const len = s.share * C;
                    const gap = slices.length > 1 ? 2 : 0;
                    const dash = `${Math.max(len - gap, 0.5)} ${C}`;
                    const el = (
                      <circle
                        key={s.key} cx="100" cy="100" r={R} fill="none" stroke={swatch(s.color)} strokeWidth="28"
                        strokeDasharray={dash} strokeDashoffset={-offset}
                        opacity={selSlice && selSlice.key !== s.key ? 0.3 : 1}
                        className="cursor-pointer outline-none transition-opacity" style={{ outline: "none" }}
                        role="button" tabIndex={0} aria-label={`${s.label}: ${formatCents(s.cents)}, ${pct(s.share)}`}
                        onClick={() => s.color === "other" ? setOpen(null) : toggle(s.key)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (s.color !== "other") toggle(s.key); } }}
                      ><title>{`${s.label}: ${formatCents(s.cents)} (${pct(s.share)})`}</title></circle>
                    );
                    offset += len;
                    return el;
                  })}
                </g>
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-12 text-center">
                {selected ? (
                  <>
                    <span className="line-clamp-2 text-xs text-slate-500">{selected.number ? `${selected.number} ${selected.name}` : selected.name}</span>
                    <span className="text-xl font-extrabold tabular-nums">{formatCents(selected.totalCents)}</span>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-slate-500">Total spent</span>
                    <span className="text-xl font-extrabold tabular-nums">{formatCents(data.totalCents)}</span>
                    <span className="text-xs text-slate-500">{data.expenseCount} expense{data.expenseCount === 1 ? "" : "s"}</span>
                  </>
                )}
              </div>
            </div>
            {slices.length === 0 && <p className="text-sm text-slate-500">Nothing positive to chart in this time frame.</p>}
            {positiveTotal > 0 && slices.some((s) => s.color === "other") && <p className="mt-2 text-sm text-slate-500">Smaller lines are grouped as “Other” in the wheel; every line is in the list below.</p>}
          </section>

          <section aria-label="Account lines" className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display font-bold">By account line</h2>
              <span className="text-sm text-slate-500">Tap a line to see its expenses</span>
            </div>
            <ul className="list">
              {data.lines.map((l) => {
                const isOpen = open === l.key;
                const color = colorFor(data.lines, l.key);
                const share = l.totalCents > 0 && positiveTotal > 0 ? l.totalCents / positiveTotal : null;
                const title = l.number ? `${l.number} ${l.name}` : l.name;
                return (
                  <li key={l.key}>
                    <button
                      onClick={() => toggle(l.key)} aria-expanded={isOpen} aria-controls={`sp-${l.key}`}
                      title={title}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50"
                    >
                      <span className="mt-1.5 h-3.5 w-3.5 shrink-0 rounded-sm" style={{ background: swatch(color) }} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{l.name}</span>
                        <span className="mt-0.5 flex items-baseline justify-between gap-3">
                          <span className="text-xs text-slate-500">{l.number ? `${l.number} · ` : ""}{l.count} expense{l.count === 1 ? "" : "s"}{share !== null ? ` · ${pct(share)}` : ""}</span>
                          <span className="shrink-0 font-semibold tabular-nums">{formatCents(l.totalCents)}</span>
                        </span>
                      </span>
                      <span className={`mt-1 shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-90" : ""}`}><ChevronIcon /></span>
                    </button>
                    {isOpen && (
                      <ul id={`sp-${l.key}`} className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50">
                        {l.items.map((it, i) => (
                          <li key={`${it.expenseId}-${i}`}>
                            {everyone && it.userId !== viewerId ? (
                              <div className={ROW}>{rowBody(it)}</div> // another person's receipt: /expenses/[id] is owner-only
                            ) : (
                              <Link href={`/expenses/${it.expenseId}`} className={`${ROW} hover:bg-slate-100`}>{rowBody(it)}</Link>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between px-1 pt-1 text-sm">
              <span className="font-semibold">Total</span>
              <span className="font-semibold tabular-nums">{formatCents(data.totalCents)}</span>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
