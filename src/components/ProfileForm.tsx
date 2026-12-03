"use client";
import { useEffect, useState } from "react";

export default function ProfileForm() {
  const [displayName, setDisplayName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(({ settings }) => {
      setDisplayName(settings.displayName ?? "");
      setRoleTitle(settings.roleTitle ?? "");
    });
  }, []);

  async function save() {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName, roleTitle }),
    });
    setMsg(res.ok ? "Saved" : "Could not save");
    setTimeout(() => setMsg(""), 2000);
  }

  const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-base";
  return (
    <section className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
      <h2 className="font-semibold">About you</h2>
      <div>
        <label className="mb-1 block text-sm text-slate-600">Your name (shown on reports)</label>
        <input className={input} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      </div>
      <div>
        <label className="mb-1 block text-sm text-slate-600">Your role (helps pick accounts)</label>
        <input className={input} placeholder="e.g. Pastor for Discipleship" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <button onClick={save} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Save</button>
        <span className="text-sm text-green-700">{msg}</span>
      </div>
    </section>
  );
}
