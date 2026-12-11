"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PasswordCard({ email }: { email: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setMsg(null);
    const f = new FormData(form);
    const res = await fetch("/api/account/password", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ current: f.get("current"), next: f.get("next") }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    // Back to the Settings hub (SM-2). The other devices were signed out; this one stays signed in.
    if (res.ok) { form.reset(); setMsg({ ok: true, text: "Password changed. Your other devices were signed out." }); router.push("/settings"); router.refresh(); }
    else setMsg({ ok: false, text: d.error ?? "Could not change the password." });
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <p className="text-sm text-slate-600">Signed in as <b>{email}</b></p>
      <div><label className="label" htmlFor="pw-cur">Current password</label><input id="pw-cur" name="current" type="password" required autoComplete="current-password" className="field" /></div>
      <div><label className="label" htmlFor="pw-new">New password</label><input id="pw-new" name="next" type="password" required minLength={8} autoComplete="new-password" className="field" /><p className="hint">At least 8 characters.</p></div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`alert ${msg.ok ? "alert-info" : "alert-error"}`}>{msg.text}</p>}
      <button disabled={busy} className="btn btn-primary w-full">{busy ? "Saving…" : "Change password"}</button>
    </form>
  );
}
