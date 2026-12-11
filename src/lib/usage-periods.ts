/** Client-safe: the period choices on the Usage page. */
export const USAGE_PERIODS = [
  ["this_month", "This month"],
  ["last_month", "Last month"],
  ["this_year", "This year"],
  ["last_year", "Last year"],
] as const;
export type UsagePeriod = (typeof USAGE_PERIODS)[number][0];
export const parsePeriod = (v: unknown): UsagePeriod => USAGE_PERIODS.find(([k]) => k === v)?.[0] ?? "this_month";
