import { listAccounts } from "@/lib/accounts";
import { listMembers } from "@/lib/auth";
import { getLastBackup } from "@/lib/backup";
import { listRates } from "@/lib/mileage";
import { orgIdOf } from "@/lib/org";

export interface SetupItem { key: "chart" | "rate" | "people" | "backup"; label: string; href: string; done: boolean }

/** The four things a new admin should do first, each ticked from real data. The caller checks the user is an admin. */
export function setupChecklist(userId: string): SetupItem[] {
  const { members, invites } = listMembers(orgIdOf(userId));
  return [
    { key: "chart", label: "Import the chart of accounts", href: "/settings/accounts", done: listAccounts(userId).length > 0 },
    { key: "rate", label: "Set the mileage rate", href: "/settings/mileage", done: listRates(userId).length > 0 },
    { key: "people", label: "Invite your team", href: "/settings/organization", done: members.length > 1 || invites.length > 0 },
    { key: "backup", label: "Make your first backup", href: "/settings", done: getLastBackup(userId) !== null },
  ];
}
