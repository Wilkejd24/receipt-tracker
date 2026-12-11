import { formatBytes, type AppStatus } from "@/lib/status";
import { diskWarning } from "@/lib/storage";

function Row({ k, v, bad }: { k: string; v: string; bad?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-600">{k}</dt>
      <dd className={`text-right font-medium ${bad ? "text-red-700" : ""}`}>{v}</dd>
    </div>
  );
}

export default function StatusCard({ s }: { s: AppStatus }) {
  const diskWarn = diskWarning(s.disk);
  const claude = s.claude.mock ? "Test mode (not reading receipts)" : s.claude.configured ? "Connected" : "Not set up";
  return (
    <section className="card">
      <dl className="divide-y divide-slate-100">
        <Row k="Receipt reading (Claude)" v={claude} bad={!s.claude.configured && !s.claude.mock} />
        {s.claude.configured && !s.claude.mock && <Row k="Model" v={s.claude.model} />}
        <Row k="Emailing reports" v={s.email.configured ? "Connected" : "Not set up"} bad={!s.email.configured} />
        <Row k="Maps" v="Photon (places) and OSRM (driving distance)" />
        <Row k="Data storage" v={s.storage.risk ? "Not saved between updates" : s.storage.onVolume ? "Saved on a persistent volume" : "Local folder"} bad={s.storage.risk} />
        <Row k="Saved" v={`${s.counts.expenses} expenses · ${s.counts.trips} trips · ${s.counts.receipts} receipt files (${formatBytes(s.dataBytes)})`} />
        {s.disk && (
          <Row k="Free space" v={`${formatBytes(s.disk.freeBytes)} of ${formatBytes(s.disk.totalBytes)} (${Math.floor((s.disk.freeBytes / s.disk.totalBytes) * 100)}%)`} bad={!!diskWarn} />
        )}
      </dl>
      {diskWarn && <p className="alert alert-warn mt-3">{diskWarn}</p>}
      {!s.claude.configured && !s.claude.mock && (
        <p className="alert alert-warn mt-3">Receipts can still be entered by hand. To have Claude read them, add an <code>ANTHROPIC_API_KEY</code> variable to the server and redeploy.</p>
      )}
    </section>
  );
}
