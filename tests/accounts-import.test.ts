import { describe, expect, it } from "vitest";
import { parseChart } from "@/lib/accounts-import";

const SAMPLE = `Assets,,
1000,,General Checking - Busey
,,
Expenses,,
,,
5000,,Personnel
5050.1,,Office Administrator Paid Vacation time
5082,,"Director of Volunteers, Missions & Special Projects Salary "
,,
5600,,Hospitality & Relational Expense
5603,,Hospitality & Hospitality Events
5720,,VBS - all expenses & income (use class 3005)
5720,,Vacation Bible School
`;

describe("parseChart", () => {
  const r = parseChart(SAMPLE);
  it("keeps decimal numbers as text and trims names", () => {
    expect(r.accounts.find((a) => a.number === "5050.1")?.name).toBe("Office Administrator Paid Vacation time");
  });
  it("handles quoted commas", () => {
    expect(r.accounts.find((a) => a.number === "5082")?.name).toBe("Director of Volunteers, Missions & Special Projects Salary");
  });
  it("treats number-less single-cell lines as headings, not accounts", () => {
    expect(r.headings).toEqual(["Assets", "Expenses"]);
    expect(r.accounts.some((a) => a.name === "Assets")).toBe(false);
  });
  it("groups expense accounts under their round parent", () => {
    expect(r.accounts.find((a) => a.number === "5050.1")?.group).toBe("5000 Personnel");
    expect(r.accounts.find((a) => a.number === "5603")?.group).toBe("5600 Hospitality & Relational Expense");
    expect(r.accounts.find((a) => a.number === "1000")?.group).toBe("Assets");
  });
  it("keeps the first duplicate and reports the rest", () => {
    expect(r.accounts.filter((a) => a.number === "5720")).toHaveLength(1);
    expect(r.duplicates).toEqual([{ number: "5720", kept: "VBS - all expenses & income (use class 3005)", skipped: "Vacation Bible School" }]);
  });
  it("parses pasted lists in several shapes", () => {
    const p = parseChart("6120 - Hospitality\n6130: Missions\n6140 Youth\n6150\tKids\nAccount Number,Name\n");
    expect(p.accounts.map((a) => [a.number, a.name])).toEqual([["6120", "Hospitality"], ["6130", "Missions"], ["6140", "Youth"], ["6150", "Kids"]]);
  });
});
