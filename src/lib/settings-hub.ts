import { formatRate } from "./mileage";
import { backupAgeDays, backupNudge } from "./status";

/**
 * The Settings hub as data (SM-1, SM-3): groups of rows, each with its current value and whether it needs
 * action. Pure, so the order, the dots and the values can be tested without a browser.
 */
export type RowIcon = "backup" | "people" | "chart" | "rate" | "church" | "usage" | "status" | "home" | "mail" | "share" | "tour" | "key" | "signout";
export interface HubRow {
  id: string;
  label: string;
  /** Shown on the right. Empty for a row with no value. */
  value: string;
  /** The sub-page, or null for a read-only row (no chevron) or an action row. */
  href: string | null;
  /** Amber dot, with the value in amber. Always paired with the value's words. */
  attention: boolean;
  icon: RowIcon;
  /** A button instead of a link. */
  action?: "tour" | "signout";
}
export interface HubGroup { id: "admin" | "mileage" | "phone" | "login"; title: string; rows: HubRow[] }

export interface HubInput {
  admin: boolean;
  home: { label: string | null; lat: number | null; lon: number | null; precision: string | null };
  reportEmails: string;
  shareKey: boolean;
  /** The current rate in ten-thousandths of a dollar a mile (the rate today, else the newest), or null when none is set. */
  rate: number | null;
  /** The IRS rate check is due (`rateReminder(...).due`). Only admins see it. */
  rateDue: boolean;
  /** Admin-only inputs; ignored for staff. */
  church?: { label: string } | null;
  people?: { members: number; invites: number };
  chart?: { year: number; active: number } | null;
  backup?: { lastBackupAt: string | null; hasData: boolean };
  problems?: string[];
  now?: Date;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "41 days ago", "Today", "Never". */
export function backupValue(lastBackupAt: string | null, now = new Date()): string {
  const days = backupAgeDays(lastBackupAt, now);
  if (days === null) return "Never";
  if (days === 0) return "Today";
  return `${plural(days, "day", "days")} ago`;
}

/** "Set · private" for a street-address home, the label for a city or ZIP, "Add" when there is none. */
export function homeValue(h: HubInput["home"]): { value: string; attention: boolean } {
  if (!h.label || h.lat === null || h.lon === null) return { value: "Add", attention: true };
  return h.precision === "address" ? { value: "Set · private", attention: false } : { value: h.label, attention: false };
}

/** Rows needing action first, keeping their relative order (stable). */
const attentionFirst = (rows: HubRow[]) => [...rows.filter((r) => r.attention), ...rows.filter((r) => !r.attention)];

export function hubModel(i: HubInput): HubGroup[] {
  const now = i.now ?? new Date();
  const rateText = i.rate === null ? "Not set" : `$${formatRate(i.rate)} a mile`;
  const groups: HubGroup[] = [];

  if (i.admin) {
    const people = i.people ?? { members: 0, invites: 0 };
    const backup = i.backup ?? { lastBackupAt: null, hasData: false };
    const problems = i.problems ?? [];
    const church = i.church ?? null;
    groups.push({
      id: "admin", title: "Church admin",
      rows: attentionFirst([
        { id: "people", label: "People & invites", icon: "people", href: "/settings/organization", attention: false,
          value: plural(people.members, "person", "people") + (people.invites > 0 ? ` · ${plural(people.invites, "invite", "invites")}` : "") },
        { id: "usage", label: "Usage", icon: "usage", href: "/settings/usage", value: "", attention: false },
        { id: "chart", label: "Chart of accounts", icon: "chart", href: "/settings/accounts", attention: false,
          value: i.chart ? `${i.chart.year} · ${i.chart.active}` : "None yet" },
        { id: "rate", label: "Mileage rate", icon: "rate", href: "/settings/mileage", value: rateText, attention: i.rate === null || i.rateDue },
        { id: "church", label: "Church address", icon: "church", href: "/settings/church",
          value: church ? church.label.split(",")[0].trim() : "Add", attention: !church },
        { id: "backup", label: "Backup", icon: "backup", href: "/settings/backup",
          value: backupValue(backup.lastBackupAt, now), attention: backupNudge(backup.lastBackupAt, backup.hasData, now) !== null },
        { id: "status", label: "App status", icon: "status", href: "/settings/status",
          value: problems.length ? plural(problems.length, "problem", "problems") : "All working", attention: problems.length > 0 },
      ]),
    });
  }

  const home = homeValue(i.home);
  const mileage: HubRow[] = [
    { id: "home", label: "Home address", icon: "home", href: "/settings/home", ...home },
    { id: "reports", label: "Send reports to", icon: "mail", href: "/settings/reports", value: i.reportEmails.trim() || "Not set", attention: false },
  ];
  // Staff can't change the rate: a plain line with no page and no dot (State Patterns: staff see nothing).
  if (!i.admin) mileage.push({ id: "rate", label: "Mileage rate", icon: "rate", href: null, value: rateText, attention: false });
  groups.push({ id: "mileage", title: "Mileage and reports", rows: mileage });

  groups.push({ id: "phone", title: "This phone", rows: [
    { id: "share", label: "Send from the Share menu", icon: "share", href: "/settings/share", value: i.shareKey ? "On" : "Off", attention: false },
  ] });
  groups.push({ id: "login", title: "Your login", rows: [
    { id: "password", label: "Change password", icon: "key", href: "/settings/password", value: "", attention: false },
    { id: "tour", label: "Take the tour", icon: "tour", href: null, value: "", attention: false, action: "tour" },
    { id: "signout", label: "Sign out", icon: "signout", href: null, value: "", attention: false, action: "signout" },
  ] });
  return groups;
}
