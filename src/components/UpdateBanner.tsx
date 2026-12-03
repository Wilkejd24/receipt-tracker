"use client";
import { useEffect, useRef, useState } from "react";

const CHECK_EVERY_MS = 5 * 60_000;

/**
 * Tells people when a newer version of the app has been deployed. The page remembers which build it
 * loaded; when the server reports a different one, a banner asks them to reload (closing and
 * reopening the app does the same thing).
 */
export default function UpdateBanner({ build }: { build: string }) {
  const [stale, setStale] = useState(false);
  const dismissed = useRef(false);

  useEffect(() => {
    if (build === "dev") return;
    let alive = true;
    async function check() {
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        if (!r.ok) return;
        const d = (await r.json()) as { build?: string };
        if (alive && d.build && d.build !== build && !dismissed.current) setStale(true);
      } catch { /* offline or restarting: try again later */ }
    }
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", check);
    check();
    return () => { alive = false; clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("online", check); };
  }, [build]);

  if (!stale) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[80] bg-ink px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white shadow-lg">
      <div className="mx-auto flex max-w-xl items-center gap-3">
        <p className="flex-1 text-sm leading-snug"><b>A new version is available.</b> Close and reopen the app to update, or tap Update now.</p>
        <button onClick={() => window.location.reload()} className="btn btn-sm shrink-0 bg-peach-300 text-ink hover:bg-peach-400">Update now</button>
        <button onClick={() => { dismissed.current = true; setStale(false); }} aria-label="Dismiss" className="shrink-0 px-1 text-xl leading-none text-white/80">×</button>
      </div>
    </div>
  );
}
