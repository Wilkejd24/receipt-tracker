"use client";
import { useState } from "react";

export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const password = new FormData(e.currentTarget).get("password");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) window.location.href = "/";
    else setError((await res.json().catch(() => ({}))).error ?? "Login failed");
    setBusy(false);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <h1 className="page-title">Receipts &amp; Mileage</h1>
      <p className="mb-8 mt-1 text-slate-500">Sign in to continue</p>
      <form onSubmit={submit} className="card space-y-4">
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoFocus
            required
            autoComplete="current-password"
            aria-invalid={!!error}
            aria-describedby={error ? "login-error" : undefined}
            className="field"
          />
        </div>
        {error && <p id="login-error" role="alert" className="alert alert-error">{error}</p>}
        <button disabled={busy} className="btn btn-primary btn-lg">{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
