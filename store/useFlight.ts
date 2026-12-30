"use client";
import { create } from "zustand";

type S = {
  /** WebGL disponible ? */
  gl: "pending" | "ok" | "none";
  /** La scène est prête : le rideau peut se lever. */
  ready: boolean;
  reduced: boolean;
  mobile: boolean;
  /** Teinte de la navigation selon ce qui se trouve derrière. */
  tone: "dark" | "light";
  /** Tracé de la ligne de guidage, en pixels, relatif au sol. */
  guide: { d: string; top: number; height: number; dRunway: string } | null;
  set: (p: Partial<Omit<S, "set">>) => void;
};

export const useFlight = create<S>()((set) => ({
  gl: "pending",
  ready: false,
  reduced: false,
  mobile: false,
  tone: "light",
  guide: null,
  set: (p) => set(p),
}));
