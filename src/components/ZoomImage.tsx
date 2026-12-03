"use client";
import { useRef, useState } from "react";

/** Pinch-to-zoom + drag-to-pan + double-tap image viewer (touch and mouse wheel). */
export default function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [t, setT] = useState({ x: 0, y: 0, s: 1 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef<{ dist: number; x: number; y: number } | null>(null);
  const tap = useRef(0);

  const clamp = (v: { x: number; y: number; s: number }) => {
    const s = Math.min(5, Math.max(1, v.s));
    return s === 1 ? { x: 0, y: 0, s } : { ...v, s };
  };

  function onDown(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    last.current = null;
    const n = Date.now();
    if (pts.current.size === 1 && n - tap.current < 300) setT((c) => (c.s > 1 ? { x: 0, y: 0, s: 1 } : { x: 0, y: 0, s: 2.5 }));
    tap.current = n;
  }
  function onMove(e: React.PointerEvent) {
    const p = pts.current.get(e.pointerId);
    if (!p) return;
    const prev = { ...p };
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const all = [...pts.current.values()];
    if (all.length === 2) {
      const dist = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y);
      if (last.current) {
        const ratio = dist / last.current.dist;
        setT((c) => clamp({ ...c, s: c.s * ratio }));
      }
      last.current = { dist, x: 0, y: 0 };
    } else if (all.length === 1) {
      setT((c) => (c.s > 1 ? { ...c, x: c.x + e.clientX - prev.x, y: c.y + e.clientY - prev.y } : c));
    }
  }
  function onUp(e: React.PointerEvent) {
    pts.current.delete(e.pointerId);
    last.current = null;
  }

  return (
    <div
      className="relative overflow-hidden rounded-lg bg-slate-200"
      style={{ touchAction: t.s > 1 ? "none" : "pan-y" }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={(e) => setT((c) => clamp({ ...c, s: c.s * (e.deltaY < 0 ? 1.1 : 0.9) }))}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="mx-auto block max-h-[55vh] w-auto select-none"
        style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`, transformOrigin: "center" }}
      />
      {t.s === 1 && <p className="pointer-events-none absolute bottom-1 right-2 text-xs text-slate-500">Pinch or double-tap to zoom</p>}
    </div>
  );
}
