import { formatBytes, type AppStatus } from "@/lib/status";

function Row({ k, v, bad }: { k: string; v: string; bad?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-600">{k}</dt>
      <dd className={`text-right font-medium ${bad ? "text-red-700" : ""}`}>{v}</dd>
    </div>
  );
}

export default function StatusCard({ s }: { s: AppStatus }) {
  const claude = s.claude.mock ? "Test mode (not reading receipts)" : s.claude.configured ? "Connected" : "Not set up";
  return (
    <section className="card">
      <h2 className="mb-1 font-display font-bold">Status</h2>
      <dl className="divide-y divide-slate-100">
        <Row k="Receipt reading (Claude)" v={claude} bad={!s.claude.configured && !s.claude.mock} />
        {s.claude.configured && !s.claude.mock && <Row k="Model" v={s.claude.model} />}
        <Row k="Emailing reports" v={s.email.configured ? "Connected" : "Not set up"} bad={!s.email.configured} />
        <Row k="Data storage" v={s.storage.risk ? "Not saved between updates" : s.storage.onVolume ? "Saved on a persistent volume" : "Local folder"} bad={s.storage.risk} />
        <Row k="Saved" v={`${s.counts.expenses} expenses · ${s.counts.trips} trips · ${s.counts.receipts} receipt files (${formatBytes(s.dataBytes)})`} />
      </dl>
      {!s.claude.configured && !s.claude.mock && (
        <p className="alert alert-warn mt-3">Receipts can still be entered by hand. To have Claude read them, add an <code>ANTHROPIC_API_KEY</code> variable to the server and redeploy.</p>
      )}
    </section>
  );
}
