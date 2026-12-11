"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import PlaceSearch, { type PickedPlace, type SavedPlaceView } from "./PlaceSearch";
import { useHere } from "./useHere";

/**
 * The Home address and Church address sub-pages (SM-4, Flow 5): the current value, and "Change" or "Add"
 * opening place search in saved mode. When nothing is saved yet the search opens at once. A pick is saved
 * (Home through `PUT /api/settings`, Church through `PUT /api/org/church`), then the page returns to the hub.
 */
export default function SavedPlacePage({ kind, current, saved }: {
  kind: "home" | "church";
  current: { label: string; precision: "address" | "area" } | null;
  saved: { church: SavedPlaceView | null; home: SavedPlaceView | null };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(current === null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const here = useHere(open);
  const title = kind === "home" ? "Your home address" : "Church address";

  async function put(body: unknown) {
    setBusy(true); setError("");
    const res = await fetch(kind === "home" ? "/api/settings" : "/api/org/church", {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    }).catch(() => null);
    if (res?.ok) { router.push("/settings"); router.refresh(); return; }
    setBusy(false);
    setError((res && ((await res.json().catch(() => ({}))) as { error?: string }).error) || "Couldn’t save. Check your connection and try again.");
  }

  function pick(p: PickedPlace) {
    setOpen(false);
    if (p.lat === null || p.lon === null) return setError("That place has no map location. Search for the address.");
    const place = { label: p.label, lat: p.lat, lon: p.lon };
    put(kind === "home" ? { home: { ...place, precision: p.precision ?? "address" } } : place);
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        {current ? (
          <>
            <p className="text-sm font-semibold text-slate-600">{kind === "home" ? "Saved · private" : "Saved for everyone at church"}</p>
            <p className="text-base text-ink">{current.label}</p>
          </>
        ) : (
          <p className="text-base text-ink">{kind === "home" ? "No home address yet." : "No church address yet."}</p>
        )}
        <p className="text-sm text-slate-600">
          {kind === "church"
            ? "Everyone sees “Church” as a one-tap place when they log a trip."
            : current?.precision === "area"
              ? "This is a city or ZIP, so it only centres your searches. Pick your street address to get a one-tap “Home”."
              : "Only you see this. Trips to it print “Home” on reports, never the street."}
        </p>
        {error && <p role="alert" className="alert alert-error">{error}</p>}
        <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={() => { setError(""); setOpen(true); }}>
          {busy ? "Saving…" : current ? "Change" : "Add"}
        </button>
      </div>
      {kind === "home" && current && (
        <button type="button" className="btn btn-danger w-full" disabled={busy} onClick={() => put({ home: null })}>Remove home address</button>
      )}
      {open && (
        <PlaceSearch title={title} mode="saved" requireStreet={kind === "church"} here={here} saved={saved} recents={[]}
          centre={here.status === "ok" ? { lat: here.lat, lon: here.lon, label: here.area || "where you are" } : null}
          onPick={pick} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}
