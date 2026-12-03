"use client";
import { OPEN_TOUR_EVENT } from "./Walkthrough";

export default function TourButton() {
  return (
    <button onClick={() => window.dispatchEvent(new Event(OPEN_TOUR_EVENT))} className="card flex min-h-[56px] w-full items-center justify-between text-left font-medium hover:bg-slate-50">
      Take the tour <span className="text-sm font-normal text-slate-500">Home Screen setup and basics</span>
    </button>
  );
}
