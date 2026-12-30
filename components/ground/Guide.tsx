"use client";

import { useFlight } from "@/store/useFlight";

/** La ligne corail : exactement la courbe que suit la roulette de nez. */
export function Guide() {
  const g = useFlight((s) => s.guide);
  if (!g) return null;
  return (
    <svg className="guide" style={{ top: g.top, height: g.height }} aria-hidden="true">
      <path d={g.d} fill="none" stroke="var(--craie)" strokeWidth="11" />
      <path d={g.d} fill="none" stroke="var(--corail)" strokeWidth="4.5" />
    </svg>
  );
}
