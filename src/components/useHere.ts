"use client";
import { useEffect, useState } from "react";
import type { HereState } from "./PlaceSearch";

/**
 * Where the phone is, named by the server (TD-8). Copied from TripSheet's Here logic (story 3 is editing
 * TripSheet in parallel; consolidate once both have merged). Starts only when `active`, so opening a
 * settings page doesn't ask for location until place search opens.
 */
export function useHere(active: boolean): HereState {
  const [here, setHere] = useState<HereState>({ status: "locating" });
  useEffect(() => {
    if (!active) return;
    let alive = true;
    if (typeof navigator === "undefined" || !navigator.geolocation) { setHere({ status: "off", why: "unavailable" }); return () => { alive = false; }; }
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const lat = p.coords.latitude, lon = p.coords.longitude;
        const w = await fetch(`/api/geo/where?near=${lat.toFixed(5)},${lon.toFixed(5)}&mode=here`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (!alive) return;
        setHere({ status: "ok", lat, lon, label: w?.label ?? "", name: w?.name ?? "", saved: w?.saved ?? null, area: w?.area ?? "" });
      },
      (e) => { if (alive) setHere({ status: "off", why: e.code === 1 ? "denied" : "unavailable" }); },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
    return () => { alive = false; };
  }, [active]);
  return here;
}
