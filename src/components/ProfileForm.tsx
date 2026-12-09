"use client";
import { useEffect, useState } from "react";

export default function ProfileForm() {
  const [displayName, setDisplayName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [homeArea, setHomeArea] = useState("");
  const [reportEmails, setReportEmails] = useState("");
  const [emailOn, setEmailOn] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(({ settings, emailAvailable }) => {
      setEmailOn(!!emailAvailable);
      setDisplayName(settings.displayName ?? "");
      setRoleTitle(settings.roleTitle ?? "");
      setHomeArea(settings.homeLabel ?? "");
      setReportEmails(settings.reportEmails ?? "");
    }).catch(() => {});
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName, roleTitle, homeArea, reportEmails }),
    });
    setSaving(false);
    const err = res.ok ? "" : ((await res.json().catch(() => ({}))) as { error?: string }).error;
    setMsg({ ok: res.ok, text: res.ok ? "Saved" : err || "Could not save" });
    setTimeout(() => setMsg(null), 4000);
  }

  return (
    <form onSubmit={save} className="card space-y-4">
      <h2 className="font-display font-bold">About you</h2>
      <div>
        <label htmlFor="displayName" className="label">Your name</label>
        <input id="displayName" className="field" autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        <p className="hint">Shown on reports.</p>
      </div>
      <div>
        <label htmlFor="roleTitle" className="label">Your role</label>
        <input id="roleTitle" className="field" placeholder="e.g. Pastor for Discipleship" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
        <p className="hint">Helps pick the right accounts.</p>
      </div>
      <div>
        <label htmlFor="homeArea" className="label">Home area</label>
        <input id="homeArea" className="field" placeholder="City and state, or ZIP code" value={homeArea} onChange={(e) => setHomeArea(e.target.value)} autoComplete="postal-code" />
        <p className="hint">Used for mileage, so addresses near you are listed first even when location sharing is off.</p>
      </div>
      <div>
        <label htmlFor="reportEmails" className="label">Email reports to</label>
        <input id="reportEmails" className="field" type="text" inputMode="email" autoCapitalize="off" placeholder="e.g. finance@yourchurch.org" value={reportEmails} onChange={(e) => setReportEmails(e.target.value)} />
        <p className="hint">{emailOn ? "Where the “Email” buttons on reports send to. You get a copy. Separate several with commas." : "Email isn’t set up on the server yet, so you can save addresses now and they’ll be used once it is."}</p>
      </div>
      <div className="flex items-center gap-3">
        <button disabled={saving} className="btn btn-primary btn-sm">{saving ? "Saving…" : "Save"}</button>
        <span role="status" className={`text-sm ${msg?.ok === false ? "text-red-700" : "text-brand"}`}>{msg?.text}</span>
      </div>
    </form>
  );
}
