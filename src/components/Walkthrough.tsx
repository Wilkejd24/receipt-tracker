"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** Open the walkthrough again from anywhere (Settings has a button for it). */
export const OPEN_TOUR_EVENT = "open-tour";

type Platform = "ios-safari" | "ios-other" | "android" | "other";
function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (iOS) return /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua) ? "ios-other" : "ios-safari";
  return /Android/.test(ua) ? "android" : "other";
}
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

const ShareGlyph = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="inline align-[-4px]">
    <path d="M12 15V3M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 00-1 1v8a1 1 0 001 1h14a1 1 0 001-1v-8a1 1 0 00-1-1h-1" />
  </svg>
);
const PlusBox = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="inline align-[-4px]">
    <rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8v8M8 12h8" />
  </svg>
);

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-3">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">{i + 1}</span>
          <span className="pt-0.5 leading-snug">{it}</span>
        </li>
      ))}
    </ol>
  );
}

interface Page { title: string; body: ReactNode }

export default function Walkthrough({ auto }: { auto: boolean }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [platform, setPlatform] = useState<Platform>("other");
  const [installed, setInstalled] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [saving, setSaving] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  const start = useCallback(() => {
    setPlatform(detectPlatform());
    setInstalled(isInstalled());
    setStep(0);
    fetch("/api/settings").then((r) => r.json()).then(({ settings }) => {
      setName(settings.displayName ?? "");
      setRole(settings.roleTitle ?? "");
    }).catch(() => {});
    setOpen(true);
  }, []);

  useEffect(() => { if (auto) start(); }, [auto, start]);
  useEffect(() => {
    const h = () => start();
    window.addEventListener(OPEN_TOUR_EVENT, h);
    return () => window.removeEventListener(OPEN_TOUR_EVENT, h);
  }, [start]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);
  useEffect(() => { panel.current?.scrollTo({ top: 0 }); }, [step]);

  async function finish() {
    setSaving(true);
    await fetch("/api/settings", {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: name.trim() || undefined, roleTitle: role.trim() || undefined, tourDone: true }),
    }).catch(() => {});
    setSaving(false);
    setOpen(false);
  }
  async function skip() {
    await fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ tourDone: true }) }).catch(() => {});
    setOpen(false);
  }

  if (!open) return null;

  const homeScreen: ReactNode =
    installed ? (
      <p className="alert alert-info">You’re already using the app from your Home Screen. Nothing to do here.</p>
    ) : platform === "ios-safari" ? (
      <>
        <p>Adding it to your Home Screen makes it open full screen, like any other app.</p>
        <Steps items={[
          <>Tap the <b>Share</b> button <ShareGlyph /> at the bottom of Safari.</>,
          <>Scroll down and tap <b>Add to Home Screen</b> <PlusBox />.</>,
          <>Tap <b>Add</b> in the top corner.</>,
          <>Open the app from its new icon on your Home Screen.</>,
        ]} />
      </>
    ) : platform === "ios-other" ? (
      <>
        <p className="alert alert-warn">On an iPhone this only works in <b>Safari</b>.</p>
        <Steps items={[
          <>Open this same address in <b>Safari</b> (copy the link from your browser’s address bar).</>,
          <>Tap the <b>Share</b> button <ShareGlyph /> and choose <b>Add to Home Screen</b> <PlusBox />.</>,
          <>Tap <b>Add</b>, then open the app from its icon.</>,
        ]} />
      </>
    ) : platform === "android" ? (
      <>
        <p>Adding it to your Home Screen makes it open full screen, like any other app.</p>
        <Steps items={[
          <>Tap the <b>⋮ menu</b> in your browser.</>,
          <>Tap <b>Install app</b> or <b>Add to Home screen</b>.</>,
          <>Confirm, then open the app from its icon.</>,
        ]} />
      </>
    ) : (
      <p>On a phone, open this address in Safari (iPhone) or Chrome (Android) and choose <b>Add to Home Screen</b> from the share or browser menu. You can also just keep using it in your browser.</p>
    );

  const pages: Page[] = [
    {
      title: "Welcome",
      body: (
        <>
          <p>This app keeps your ministry receipts and mileage in one place, and gets them ready to submit for reimbursement.</p>
          <ul className="space-y-2">
            <li className="card"><b>Snap a receipt.</b> The app reads it and suggests where it belongs.</li>
            <li className="card"><b>Log your miles</b> in a few taps.</li>
            <li className="card"><b>Hand in</b> a PDF packet whenever you’re ready, as often as you like.</li>
          </ul>
          <p className="hint">This takes about a minute. You can replay it any time from Settings (the gear on Home).</p>
        </>
      ),
    },
    { title: "Put it on your Home Screen", body: homeScreen },
    {
      title: "Tell us about you",
      body: (
        <>
          <p>Your role helps the app suggest the right accounts, and gets smarter as you use it.</p>
          <div><label htmlFor="tour-name" className="label">Your name</label><input id="tour-name" className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /><p className="hint">Shown on your reports.</p></div>
          <div><label htmlFor="tour-role" className="label">Your role</label><input id="tour-role" className="field" placeholder="e.g. Pastor for Discipleship" value={role} onChange={(e) => setRole(e.target.value)} /><p className="hint">Use the same wording as others in your role so suggestions carry over.</p></div>
        </>
      ),
    },
    {
      title: "Add a receipt",
      body: (
        <Steps items={[
          <>Tap the <b>+</b> button in the middle of the bottom bar. It’s there on every tab.</>,
          <>Tap <b>Take a photo of a receipt</b>, or <b>Choose a file or photo</b>.</>,
          <>The app fills in the vendor, date and total. <b>Check them</b>; anything it wasn’t sure about is highlighted.</>,
          <>Pick the account (the first suggestion is already chosen) and tap <b>Save</b>. Or tap <b>Later</b>: it waits for you on Home.</>,
        ]} />
      ),
    },
    {
      title: "Log mileage",
      body: (
        <>
          <Steps items={[
            <>Tap the <b>+</b> button, then <b>Log a trip</b>.</>,
            <>Tap one of <b>Your usual trips</b>, or enter the miles <b>one way</b>. Choose <b>Round trip</b> and it doubles them.</>,
            <>Add a short description and tap <b>Save trip</b>.</>,
          ]} />
          <p className="hint">The reimbursement rate is set by your admin, so there’s nothing for you to calculate.</p>
        </>
      ),
    },
    {
      title: "Hand it in",
      body: (
        <ul className="space-y-2">
          <li className="card"><b>Home</b> shows what’s ready to hand in. Tap <b>Hand in now</b>, tick what to include, and tap <b>Create PDF</b>.</li>
          <li className="card"><b>Expenses</b> has tabs for <b>To hand in</b>, <b>Handed in</b> and <b>Paid back</b>. Tap a receipt’s status to change it.</li>
          <li className="card"><b>Spending</b> shows a wheel of where the money went. <b>Mileage</b> has its own <b>Make a report</b> button.</li>
        </ul>
      ),
    },
    {
      title: "You’re all set",
      body: (
        <>
          <p>Start with your first receipt. The more you use the app, the better its suggestions get.</p>
          <p className="hint">Need this again? The gear on Home → Take the tour.</p>
        </>
      ),
    },
  ];

  const last = step === pages.length - 1;
  const pg = pages[step];

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-50" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="mx-auto flex w-full max-w-xl items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="text-sm font-medium text-slate-500" aria-live="polite">Step {step + 1} of {pages.length}</p>
        {!last && <button onClick={skip} className="btn btn-ghost btn-sm">Skip</button>}
      </div>
      <div className="mx-auto flex w-full max-w-xl gap-1.5 px-4 pt-2" aria-hidden>
        {pages.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-ink" : "bg-slate-200"}`} />)}
      </div>
      <div ref={panel} className="mx-auto w-full max-w-xl flex-1 space-y-4 overflow-y-auto px-4 py-6">
        <h2 id="tour-title" className="page-title">{pg.title}</h2>
        {pg.body}
      </div>
      <div className="mx-auto flex w-full max-w-xl gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {step > 0 && <button onClick={() => setStep(step - 1)} className="btn btn-secondary">Back</button>}
        {last
          ? <button onClick={finish} disabled={saving} className="btn btn-primary flex-1">{saving ? "Saving…" : "Start using the app"}</button>
          : <button onClick={() => setStep(step + 1)} className="btn btn-primary flex-1">{step === 0 ? "Show me around" : "Next"}</button>}
      </div>
    </div>
  );
}
