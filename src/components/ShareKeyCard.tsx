"use client";
import { useState } from "react";

/** Set-up help for sending PDFs and photos from the iPhone Share Sheet (Safari can't share straight to a web app). */
export default function ShareKeyCard({ hasKey: initial, origin }: { hasKey: boolean; origin: string }) {
  const [hasKey, setHasKey] = useState(initial);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function make() {
    if (hasKey && !window.confirm("This replaces your old key, so the shortcut on your phone will need the new one. Continue?")) return;
    setBusy(true);
    const r = await fetch("/api/settings/share-key", { method: "POST" });
    setBusy(false);
    if (r.ok) { setKey((await r.json()).key); setHasKey(true); setCopied(false); }
  }
  async function turnOff() {
    if (!window.confirm("Turn off sharing from the Share Sheet? Your shortcut will stop working.")) return;
    await fetch("/api/settings/share-key", { method: "DELETE" });
    setHasKey(false); setKey("");
  }
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* the key is also selectable on screen */ }
  }

  return (
    <section className="card space-y-3" aria-labelledby="share-h">
      <h2 id="share-h" className="font-semibold">Share a PDF or photo to this app</h2>
      <p className="text-sm text-slate-600">
        iPhone doesn’t let web apps appear in the Share menu, so we use a small Shortcut that does it. Set it up once, then in Safari (or Mail, Files, Photos) tap Share → <b>Send to Receipts</b>.
      </p>
      {key ? (
        <div className="space-y-2 rounded-xl bg-peach-100 p-3">
          <p className="text-sm font-medium">Your upload key (shown only now):</p>
          <p className="break-all rounded-lg bg-white p-2 font-mono text-sm select-all">{key}</p>
          <button onClick={() => copy(key)} className="btn btn-secondary btn-sm">{copied ? "Copied" : "Copy key"}</button>
        </div>
      ) : (
        <p className="text-sm text-slate-500">{hasKey ? "A key is set up. If you lost it, make a new one." : "No key yet."}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button onClick={make} disabled={busy} className="btn btn-primary btn-sm">{hasKey ? "Make a new key" : "Make my upload key"}</button>
        {hasKey && <button onClick={turnOff} className="btn btn-danger btn-sm">Turn off</button>}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-brand">How to set up the Shortcut (2 minutes)</summary>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-slate-700">
          <li>Open the <b>Shortcuts</b> app → tap <b>+</b> and name it <b>Send to Receipts</b>.</li>
          <li>Tap the <b>ⓘ</b> (settings) button → turn on <b>Show in Share Sheet</b>, and set it to accept <b>Images, PDFs</b>.</li>
          <li>Add the action <b>Get Contents of URL</b>. Set URL to <span className="break-all font-mono">{origin}/api/share</span>, tap <b>Show More</b>, Method <b>POST</b>.</li>
          <li>Under Headers add <b>Authorization</b> = <span className="font-mono">Bearer</span> then a space, then your key.</li>
          <li>Set Request Body to <b>Form</b>, add a <b>File</b> field named <span className="font-mono">files</span>, and choose <b>Shortcut Input</b> as its value.</li>
          <li>Add <b>Show Result</b> after it, so you see “Saved” when it works.</li>
          <li>Open a PDF in Safari → Share → <b>Send to Receipts</b>. Then open this app: it appears under <b>Waiting for review</b> on Home.</li>
        </ol>
      </details>
    </section>
  );
}
