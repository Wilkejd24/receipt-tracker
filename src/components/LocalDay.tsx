"use client";
import { useEffect, useState } from "react";

const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** A UTC timestamp shown as the viewer's own calendar day (the server renders it in UTC first, the phone then corrects it). */
export default function LocalDay({ iso, none }: { iso: string | null; none: string }) {
  const [text, setText] = useState(iso ? fmt(new Date(iso.length === 10 ? iso + "T12:00:00" : iso)) : none);
  useEffect(() => { if (iso && iso.length > 10) setText(fmt(new Date(iso))); }, [iso]);
  return <>{text}</>;
}
