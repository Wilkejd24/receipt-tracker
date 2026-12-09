export default function BackupCard({ lastBackupAt, nudge }: { lastBackupAt: string | null; nudge: string | null }) {
  const last = lastBackupAt ? new Date(lastBackupAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "never";
  return (
    <section className="card space-y-3">
      <h2 className="font-display font-bold">Backup</h2>
      <p className="text-sm text-slate-600">One zip with everything: all expenses, mileage, accounts, and every receipt (originals included). Save it to Files or iCloud Drive.</p>
      {nudge && <p role="status" className="alert alert-warn">{nudge} Download one now.</p>}
      <a href="/api/backup" download className="btn btn-primary w-full">Download backup</a>
      <p className="text-xs text-slate-500">Last backup: {last}</p>
    </section>
  );
}
