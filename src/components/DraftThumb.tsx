"use client";

import { useEffect, useRef, useState } from "react";

/** A draft's thumbnail; a plain grey tile when there is none or the image fails to load. */
export default function DraftThumb({ fileId }: { fileId: string | null }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The image can fail before React attaches onError (server-rendered page), so check once after mount too.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  if (!fileId || failed) return <span aria-hidden className="h-12 w-12 shrink-0 rounded-lg bg-slate-100" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={img} src={`/api/files/${fileId}?v=thumb`} alt="" onError={() => setFailed(true)} className="h-12 w-12 shrink-0 rounded-lg object-cover" />
  );
}
