"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Send reports to: the report email addresses. Saves, then returns to the Settings hub (SM-2). */
export default function ReportEmailsForm({ initial, emailOn }: { initial: string; emailOn: boolean }) {
  const router = useRouter();
  const [reportEmails, setReportEmails] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setError("");
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reportEmails }),
    }).catch(() => null);
    if (res?.ok) { router.push("/settings"); router.refresh(); return; }
    setSaving(false);
    setError((res && ((await res.json().catch(() => ({}))) as { error?: string }).error) || "Couldn’t save. Check your connection and try again.");
  }

  return (
    <form onSubmit={save} className="card space-y-4">
      <div>
        <label htmlFor="reportEmails" className="label">Email addresses</label>
        <input id="reportEmails" className="field" type="text" inputMode="email" autoCapitalize="off" autoComplete="email" placeholder="e.g. finance@yourchurch.org" value={reportEmails} onChange={(e) => setReportEmails(e.target.value)} />
        <p className="hint">{emailOn ? "Where the “Email” buttons on reports send to. You get a copy. Separate several with commas." : "Email isn’t set up on the server yet, so you can save addresses now and they’ll be used once it is."}</p>
      </div>
      {error && <p role="alert" className="alert alert-error">{error}</p>}
      <button disabled={saving} className="btn btn-primary w-full">{saving ? "Saving…" : "Save"}</button>
    </form>
  );
}
