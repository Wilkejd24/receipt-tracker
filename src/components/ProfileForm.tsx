"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Profile sub-page: name and role title. Saves, then returns to the Settings hub (SM-2). */
export default function ProfileForm({ initial }: { initial: { displayName: string; roleTitle: string } }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [roleTitle, setRoleTitle] = useState(initial.roleTitle);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setError("");
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName, roleTitle }),
    }).catch(() => null);
    if (res?.ok) { router.push("/settings"); router.refresh(); return; }
    setSaving(false);
    setError((res && ((await res.json().catch(() => ({}))) as { error?: string }).error) || "Couldn’t save. Check your connection and try again.");
  }

  return (
    <form onSubmit={save} className="card space-y-4">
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
      {error && <p role="alert" className="alert alert-error">{error}</p>}
      <button disabled={saving} className="btn btn-primary w-full">{saving ? "Saving…" : "Save"}</button>
    </form>
  );
}
