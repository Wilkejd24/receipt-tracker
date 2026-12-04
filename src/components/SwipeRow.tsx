"use client";
import { useRef, useState, type ReactNode } from "react";

export interface SwipeAction { label: string; onAct: () => void; className: string }

const W = 96; // width of each action button

/**
 * A list row you can swipe sideways to reveal quick actions.
 * Swipe right shows `leftActions` (on the left edge), swipe left shows `rightActions`.
 * Vertical scrolling is left alone, and a tap on an open row just closes it.
 */
export default function SwipeRow({ children, leftActions = [], rightActions = [] }: { children: ReactNode; leftActions?: SwipeAction[]; rightActions?: SwipeAction[] }) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; mode: "none" | "h" | "v" } | null>(null);
  const moved = useRef(false);
  const maxL = leftActions.length * W;
  const maxR = rightActions.length * W;
  const clamp = (v: number) => Math.max(-maxR, Math.min(maxL, v));

  function down(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, base: x, mode: "none" };
    moved.current = false;
  }
  function move(e: React.PointerEvent) {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (s.mode === "none") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.mode = Math.abs(dx) > Math.abs(dy) * 1.5 ? "h" : "v";
      if (s.mode === "h") { setDragging(true); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }
    }
    if (s.mode === "h") { moved.current = true; setX(clamp(s.base + dx)); }
  }
  function up() {
    const s = start.current;
    start.current = null;
    setDragging(false);
    if (!s || s.mode !== "h") return;
    // settle open or closed depending on how far it was pulled
    setX((cur) => (cur > W * 0.4 && maxL ? maxL : cur < -W * 0.4 && maxR ? -maxR : 0));
  }
  function close() { setX(0); }
  // Swallow the click that ends a drag, and let a tap on an open row just close it.
  function click(e: React.MouseEvent) {
    if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; return; }
    if (x !== 0) { e.preventDefault(); e.stopPropagation(); close(); }
  }
  const run = (a: SwipeAction) => { close(); a.onAct(); };

  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-y-0 left-0 flex" style={{ visibility: x > 0 ? "visible" : "hidden" }} aria-hidden={x <= 0}>
        {leftActions.map((a) => (
          <button key={a.label} tabIndex={x > 0 ? 0 : -1} onClick={() => run(a)} style={{ width: W }} className={`px-1 text-[13px] font-semibold leading-tight break-words ${a.className}`}>{a.label}</button>
        ))}
      </div>
      <div className="absolute inset-y-0 right-0 flex" style={{ visibility: x < 0 ? "visible" : "hidden" }} aria-hidden={x >= 0}>
        {rightActions.map((a) => (
          <button key={a.label} tabIndex={x < 0 ? 0 : -1} onClick={() => run(a)} style={{ width: W }} className={`px-1 text-[13px] font-semibold leading-tight break-words ${a.className}`}>{a.label}</button>
        ))}
      </div>
      <div
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={click}
        style={{ transform: `translateX(${x}px)`, transition: dragging ? "none" : "transform 180ms ease-out", touchAction: "pan-y" }}
        className="relative bg-white"
      >
        {children}
      </div>
    </div>
  );
}
