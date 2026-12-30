"use client";
import { create } from "zustand";
import type { DestinationId } from "@/config/destinations";

type S = {
  /** Vue affichée derrière le hublot d'accueil. null : la mer de nuages. */
  heroView: DestinationId | null;
  heroShade: "closed" | "open";
  /** Hublot survolé ou ciblé dans la paroi. */
  active: DestinationId | null;
  /** Destination ouverte en plein écran. */
  open: DestinationId | null;
  /** Le hublot est en train de se refermer. */
  closing: boolean;
  /** Images calculées une fois par le moteur. */
  shots: Partial<Record<DestinationId, string>>;
  set: (p: Partial<Omit<S, "set" | "addShot">>) => void;
  addShot: (id: DestinationId, url: string) => void;
};

export const useDestinations = create<S>()((set) => ({
  heroView: null,
  heroShade: "closed",
  active: null,
  open: null,
  closing: false,
  shots: {},
  set: (p) => set(p),
  addShot: (id, url) => set((s) => ({ shots: { ...s.shots, [id]: url } })),
}));
