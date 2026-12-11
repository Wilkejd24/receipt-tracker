"use client";
import { useRouter } from "next/navigation";
import { USAGE_PERIODS, type UsagePeriod } from "@/lib/usage-periods";

export default function UsagePeriodSelect({ value }: { value: UsagePeriod }) {
  const router = useRouter();
  return (
    <label className="block text-sm font-medium text-ink">
      Period
      <select className="field mt-1 min-h-[44px] w-full text-base" value={value} onChange={(e) => router.push(`/settings/usage?period=${e.target.value}`)}>
        {USAGE_PERIODS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select>
    </label>
  );
}
