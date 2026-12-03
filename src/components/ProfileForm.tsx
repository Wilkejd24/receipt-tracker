"use client";
import { useEffect, useState } from "react";

export default function ProfileForm() {
  const [displayName, setDisplayName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(({ settings }) => {
      setDisplayName(settings.displayName ?? "");
      setRoleTitle(settings.roleTitle ?? "");
    });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName, roleTitle }),
    });
    setSaving(false);
    setMsg({ ok: res.ok, text: res.ok ? "Saved" : "Could not save" });
    setTimeout(() => setMsg(null), 2500);
  }

  return (
    <form onSubmit={save} className="card space-y-4">
      <h2 className="font-semibold">About you</h2>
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
      <div className="flex items-center gap-3">
        <button disabled={saving} className="btn btn-primary btn-sm">{saving ? "Saving…" : "Save"}</button>
        <span role="status" className={`text-sm ${msg?.ok === false ? "text-red-700" : "text-green-700"}`}>{msg?.text}</span>
      </div>
    </form>
  );
}
