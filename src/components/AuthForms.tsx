"use client";
import { useState } from "react";
import { Logo, ShieldSymbol } from "./Logo";

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col bg-ink">
      {/* Charcoal ground with the church's shield as a graphic device, then a Porcelain sheet for the form */}
      <div className="relative flex min-h-[38vh] flex-1 flex-col justify-end overflow-hidden px-6 pb-7 pt-[max(2.5rem,env(safe-area-inset-top))]">
        <ShieldSymbol className="pointer-events-none absolute -right-16 -top-6 h-64 w-64 sm:right-[calc(50%-15rem)]" />
        <div className="relative mx-auto w-full max-w-sm">
          <Logo size={44} className="mb-4 ring-1 ring-porcelain/20 rounded-[10px]" />
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-terracotta-50">Christ Community Church</p>
          <h1 className="mt-1 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-porcelain">{title}</h1>
        </div>
      </div>
      <div className="rounded-t-2xl bg-porcelain px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-7">
        <div className="mx-auto w-full max-w-sm">
          {subtitle && <p className="mb-6 text-slate-500">{subtitle}</p>}
          {children}
        </div>
      </div>
    </main>
  );
}

function useSubmit(url: string, extra: Record<string, string> = {}, onOk = () => { window.location.href = "/"; }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError("");
    const body = { ...Object.fromEntries(new FormData(e.currentTarget).entries()), ...extra };
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return onOk();
    setError((await res.json().catch(() => ({}))).error ?? "Something went wrong. Try again.");
    setBusy(false);
  }
  return { error, busy, submit };
}

function Err({ error }: { error: string }) {
  return error ? <p role="alert" className="alert alert-error">{error}</p> : null;
}

const pwHint = "At least 8 characters.";

export function LoginForm() {
  const { error, busy, submit } = useSubmit("/api/auth/login");
  return (
    <Shell title="Receipts & Mileage" subtitle="Sign in to continue">
      <form onSubmit={submit} className="card space-y-4">
        <div><label htmlFor="email" className="label">Email</label><input id="email" name="email" type="email" autoFocus required autoComplete="username" inputMode="email" className="field" /></div>
        <div><label htmlFor="password" className="label">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" className="field" /></div>
        <Err error={error} />
        <button disabled={busy} className="btn btn-primary btn-lg">{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-500">Forgot your password? Ask your admin for a reset link.</p>
      <p className="mt-2 text-center text-sm text-slate-500">Server owner and locked out? <a href="/recover" className="font-medium text-brand underline">Recover your admin login</a></p>
    </Shell>
  );
}

export function SetupForm({ needsCode }: { needsCode: boolean }) {
  const { error, busy, submit } = useSubmit("/api/auth/setup");
  return (
    <Shell title="Set up your login" subtitle="You'll be the admin. Your existing receipts, trips and accounts stay yours.">
      <form onSubmit={submit} className="card space-y-4">
        {needsCode && (
          <div><label htmlFor="code" className="label">Setup code</label><input id="code" name="code" type="password" required className="field" />
            <p className="hint">The APP_PASSWORD you set on the server.</p></div>
        )}
        <div><label htmlFor="name" className="label">Your name</label><input id="name" name="name" autoComplete="name" className="field" /></div>
        <div><label htmlFor="email" className="label">Email</label><input id="email" name="email" type="email" required autoComplete="username" inputMode="email" className="field" /></div>
        <div><label htmlFor="password" className="label">Choose a password</label><input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field" /><p className="hint">{pwHint}</p></div>
        <Err error={error} />
        <button disabled={busy} className="btn btn-primary btn-lg">{busy ? "Saving…" : "Create my login"}</button>
      </form>
    </Shell>
  );
}

export function RecoverForm() {
  const { error, busy, submit } = useSubmit("/api/auth/recover");
  return (
    <Shell title="Recover your admin login" subtitle="For the person who runs the server. Use the APP_PASSWORD from your hosting settings to choose a new password.">
      <form onSubmit={submit} className="card space-y-4">
        <div><label htmlFor="code" className="label">Server code</label><input id="code" name="code" type="password" required autoComplete="off" className="field" /><p className="hint">The APP_PASSWORD variable on the server.</p></div>
        <div><label htmlFor="email" className="label">Admin email</label><input id="email" name="email" type="email" required autoComplete="username" inputMode="email" className="field" /></div>
        <div><label htmlFor="password" className="label">New password</label><input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field" /><p className="hint">{pwHint}</p></div>
        <Err error={error} />
        <button disabled={busy} className="btn btn-primary btn-lg">{busy ? "Saving…" : "Save and sign in"}</button>
      </form>
      <a href="/login" className="mt-4 text-center text-sm text-slate-500 underline">Back to sign in</a>
    </Shell>
  );
}

export function InviteForm({ token, email }: { token: string; email: string }) {
  const { error, busy, submit } = useSubmit("/api/auth/invite", { token });
  return (
    <Shell title="Join" subtitle={`You've been invited as ${email}. Choose a password to finish.`}>
      <form onSubmit={submit} className="card space-y-4">
        <div><label htmlFor="name" className="label">Your name</label><input id="name" name="name" required autoComplete="name" className="field" /><p className="hint">Shown on your reports.</p></div>
        <div><label htmlFor="password" className="label">Choose a password</label><input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="field" /><p className="hint">{pwHint}</p></div>
        <Err error={error} />
        <button disabled={busy} className="btn btn-primary btn-lg">{busy ? "Saving…" : "Create my login"}</button>
      </form>
    </Shell>
  );
}

export function ResetForm({ token, email }: { token: string; email: string }) {
  const { error, busy, submit } = useSubmit("/api/auth/reset", { token });
  return (
    <Shell title="Choose a new password" subtitle={`For ${email}`}>
      <form onSubmit={submit} className="card space-y-4">
        <div><label htmlFor="password" className="label">New password</label><input id="password" name="password" type="password" required minLength={8} autoFocus autoComplete="new-password" className="field" /><p className="hint">{pwHint}</p></div>
        <Err error={error} />
        <button disabled={busy} className="btn btn-primary btn-lg">{busy ? "Saving…" : "Save and sign in"}</button>
      </form>
    </Shell>
  );
}

export function LinkProblem({ message }: { message: string }) {
  return (
    <Shell title="This link can't be used" subtitle="">
      <p className="alert alert-warn">{message}</p>
      <a href="/login" className="btn btn-secondary mt-4">Go to sign in</a>
    </Shell>
  );
}
