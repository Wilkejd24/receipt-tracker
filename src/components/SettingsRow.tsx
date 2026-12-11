"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { HubGroup, HubRow, RowIcon } from "@/lib/settings-hub";
import { OPEN_TOUR_EVENT } from "./Walkthrough";

const svg = { className: "h-[18px] w-[18px]", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24", "aria-hidden": true };
const PATHS: Record<RowIcon, ReactNode> = {
  backup: <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></>,
  people: <><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5" /><circle cx="17" cy="9" r="2.4" /><path d="M16.5 14c2.4.2 4 1.8 4.5 4.5" /></>,
  chart: <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r=".6" /><circle cx="4.5" cy="12" r=".6" /><circle cx="4.5" cy="18" r=".6" /></>,
  rate: <><path d="M12 3v18" /><path d="M16.5 7.5c-.6-1.5-2.3-2.5-4.5-2.5-2.6 0-4.5 1.4-4.5 3.4 0 4.6 9.5 2.4 9.5 7.2 0 2-2 3.4-4.8 3.4-2.3 0-4.1-1-4.7-2.7" /></>,
  usage: <><path d="M5 20V10M12 20V4M19 20v-7" /></>,
  church: <><path d="M12 2v4M10 4h4M6 21V11l6-5 6 5v10M6 21h12M10 21v-4a2 2 0 014 0v4" /></>,
  status: <><path d="M3 12h4l2.5-6 5 12 2.5-6H21" /></>,
  home: <><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1v-9z" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 6.5L12 13l8.5-6.5" /></>,
  share: <><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5" /><path d="M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" /></>,
  tour: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></>,
  signout: <><path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 16l-4-4 4-4M6 12h10" /></>,
};
const TILE: Record<RowIcon, string> = {
  backup: "bg-terracotta-deep", people: "bg-espresso", chart: "bg-espresso", rate: "bg-espresso", church: "bg-espresso", usage: "bg-espresso",
  status: "bg-seafoam-deep", home: "bg-sage-deep", mail: "bg-sage-deep", share: "bg-seafoam-deep", tour: "bg-seafoam-deep", key: "bg-ink", signout: "bg-ink",
};

export function RowTile({ icon }: { icon: RowIcon }) {
  return <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-porcelain ${TILE[icon]}`}><svg {...svg}>{PATHS[icon]}</svg></span>;
}
export function Chevron() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>;
}

/** The value on the right: amber with a dot when it needs action, never colour alone. */
function Value({ row }: { row: HubRow }) {
  if (!row.value) return null;
  return (
    <span className={`flex min-w-0 shrink items-center gap-2 text-[15px] ${row.attention ? "font-semibold text-terracotta-dark" : "text-slate-500"}`}>
      {row.attention && <span className="h-2 w-2 shrink-0 rounded-full bg-terracotta" aria-hidden />}
      {row.attention && <span className="sr-only">Needs attention: </span>}
      <span className="truncate">{row.value}</span>
    </span>
  );
}

const rowCls = "flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left";

export function SettingsRowView({ row }: { row: HubRow }) {
  const inner = (
    <>
      <RowTile icon={row.icon} />
      <span className="shrink-0 text-base text-ink">{row.label}</span>
      <span className="flex min-w-0 flex-1 justify-end"><Value row={row} /></span>
    </>
  );
  if (row.action === "signout") {
    return (
      <li>
        <button type="button" className={`${rowCls} font-medium text-brand hover:bg-alabaster-50`} onClick={async () => {
          await fetch("/api/auth/logout", { method: "POST" });
          window.location.href = "/login";
        }}>Sign out</button>
      </li>
    );
  }
  if (row.action === "tour") {
    return <li><button type="button" className={`${rowCls} hover:bg-alabaster-50`} onClick={() => window.dispatchEvent(new Event(OPEN_TOUR_EVENT))}>{inner}<Chevron /></button></li>;
  }
  if (row.href) return <li><Link href={row.href} className={`${rowCls} hover:bg-alabaster-50`}>{inner}<Chevron /></Link></li>;
  return <li className={rowCls}>{inner}</li>;
}

export function SettingsGroup({ group }: { group: HubGroup }) {
  return (
    <section aria-labelledby={`grp-${group.id}`} className="space-y-2">
      <h2 id={`grp-${group.id}`} className="px-1 text-sm font-semibold text-slate-600">{group.title}</h2>
      <ul className="list">{group.rows.map((r) => <SettingsRowView key={r.id} row={r} />)}</ul>
    </section>
  );
}

/** A settings sub-page: "‹ Settings" back link, the page title, then one job. */
export function SubPage({ title, children, back = { href: "/settings", label: "Settings" } }: { title: string; children: ReactNode; back?: { href: string; label: string } }) {
  return (
    <main className="space-y-4">
      <Link href={back.href} className="inline-flex min-h-[44px] items-center text-base font-medium text-brand">‹ {back.label}</Link>
      <h1 className="page-title">{title}</h1>
      {children}
    </main>
  );
}
