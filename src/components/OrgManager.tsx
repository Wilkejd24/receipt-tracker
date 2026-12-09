"use client";
import { useCallback, useEffect, useState } from "react";

interface Member { id: string; name: string; email: string | null; role: "admin" | "user"; disabledAt: string | null }
interface Invite { id: string; email: string | null; role: string; expiresAt: string }
interface LinkInfo { title: string; url: string; note: string }

const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function OrgManager() {
  const [name, setName] = useState("");
  const [meId, setMeId] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [link, setLink] = useState<LinkInfo | null>(null);
  const [form, setForm] = useState({ email: "", role: "user" });
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const d = await (await fetch("/api/org")).json();
    setName(d.name ?? ""); setMeId(d.me?.id ?? ""); setMembers(d.members ?? []); setInvites(d.invites ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const fail = (text: string) => setMsg({ ok: false, text });
  async function call(url: string, method: string, body?: unknown) {
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { fail(d.error ?? "That didn't work."); return null; }
    setMsg(null);
    return d;
  }

  async function rename() {
    const d = await call("/api/org", "PUT", { name });
    if (d) setMsg({ ok: true, text: "Saved." });
  }
  async function invite() {
    const d = await call("/api/org/invites", "POST", form);
    if (!d) return;
    setLink({ title: `Invite for ${form.email}`, url: window.location.origin + d.path, note: `Send this link to them. It works once and expires ${when(d.expiresAt)}.` });
    setCopied(false); setForm({ email: "", role: form.role }); load();
  }
  async function reset(m: Member) {
    if (!window.confirm(`Make a password reset link for ${m.name || m.email}? Their current password stops working once they use it.`)) return;
    const d = await call(`/api/org/members/${m.id}/reset`, "POST");
    if (!d) return;
    setLink({ title: `Password reset for ${d.email}`, url: window.location.origin + d.path, note: `Send this link to them. It works once and expires ${when(d.expiresAt)}.` });
    setCopied(false);
  }
  async function setRole(m: Member, role: "admin" | "user") {
    if (await call(`/api/org/members/${m.id}`, "PATCH", { role })) load();
  }
  async function setOff(m: Member, disabled: boolean) {
    if (disabled && !window.confirm(`Turn off ${m.name || m.email}'s login? They'll be signed out. Their receipts are kept.`)) return;
    if (await call(`/api/org/members/${m.id}`, "PATCH", { disabled })) load();
  }
  async function revoke(i: Invite) {
    if (await call(`/api/org/invites/${i.id}`, "DELETE")) load();
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link.url); setCopied(true); } catch { window.prompt("Copy this link", link.url); }
  }
  async function share() {
    if (link && navigator.share) await navigator.share({ title: link.title, url: link.url }).catch(() => {});
  }

  return (
    <div className="space-y-4">
      {msg && <p role={msg.ok ? "status" : "alert"} className={`alert ${msg.ok ? "alert-info" : "alert-error"}`}>{msg.text}</p>}

      {link && (
        <section className="card space-y-3 ring-2 ring-peach-300">
          <h2 className="font-display font-bold">{link.title}</h2>
          <input readOnly value={link.url} className="field text-sm" aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
          <p className="text-sm text-slate-600">{link.note}</p>
          <div className="flex gap-2">
            <button onClick={copy} className="btn btn-primary flex-1">{copied ? "Copied" : "Copy link"}</button>
            {typeof navigator !== "undefined" && "share" in navigator && <button onClick={share} className="btn btn-secondary">Share…</button>}
            <button onClick={() => setLink(null)} className="btn btn-ghost">Done</button>
          </div>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-display font-bold">Organization</h2>
        <div><label className="label" htmlFor="org-name">Name</label><input id="org-name" className="field" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <button onClick={rename} className="btn btn-secondary btn-sm">Save name</button>
      </section>

      <section className="space-y-2">
        <h2 className="font-display font-bold">People</h2>
        <ul className="list">
          {members.map((m) => (
            <li key={m.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{m.name || m.email}{m.id === meId && <span className="text-slate-500"> (you)</span>}</div>
                  <div className="truncate text-sm text-slate-500">{m.email}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className={`pill ${m.role === "admin" ? "pill-submitted" : "pill-unsubmitted"}`}>{m.role === "admin" ? "Admin" : "User"}</span>
                  {m.disabledAt && <span className="pill bg-red-100 text-red-800">Turned off</span>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-secondary btn-sm" onClick={() => setRole(m, m.role === "admin" ? "user" : "admin")}>{m.role === "admin" ? "Make user" : "Make admin"}</button>
                <button className="btn btn-secondary btn-sm" onClick={() => reset(m)}>Reset password</button>
                {m.id !== meId && (m.disabledAt
                  ? <button className="btn btn-secondary btn-sm" onClick={() => setOff(m, false)}>Turn on</button>
                  : <button className="btn btn-danger btn-sm" onClick={() => setOff(m, true)}>Turn off</button>)}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card space-y-3">
        <h2 className="font-display font-bold">Invite someone</h2>
        <p className="text-sm text-slate-600">Enter their email. You get a one-time link to send them; they open it and choose their own password.</p>
        <div><label className="label" htmlFor="inv-email">Email</label><input id="inv-email" type="email" inputMode="email" className="field" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></div>
        <div><label className="label" htmlFor="inv-role">They can</label>
          <select id="inv-role" className="field" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
            <option value="user">Use the app (own receipts and mileage)</option>
            <option value="admin">Also manage accounts, rates and people</option>
          </select></div>
        <button onClick={invite} className="btn btn-primary w-full">Make invite link</button>
        {invites.length > 0 && (
          <div className="space-y-2 pt-2">
            <div className="text-sm font-medium text-slate-600">Waiting to join</div>
            {invites.map((i) => (
              <div key={i.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                <div><div>{i.email}</div><div className="text-slate-500">{i.role === "admin" ? "Admin" : "User"} · expires {when(i.expiresAt)}</div></div>
                <button className="btn btn-ghost btn-sm text-red-700" onClick={() => revoke(i)}>Cancel</button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
