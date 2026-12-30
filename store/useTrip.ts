"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DestinationId } from "@/config/destinations";
import { emptyTrip, MAX_STOPS, sanitizeTrip, type Trip } from "@/lib/trip";

type S = {
  trip: Trip;
  step: number;
  /** Message destiné aux lecteurs d'écran. */
  notice: string;
  set: (p: Partial<Trip>) => void;
  setStep: (n: number) => void;
  addStop: (id: DestinationId) => "added" | "full" | "already";
  removeStop: (id: DestinationId) => void;
  moveStop: (from: number, to: number) => void;
  say: (m: string) => void;
  reset: () => void;
};

export const useTrip = create<S>()(
  persist(
    (set, get) => ({
      trip: emptyTrip,
      step: 0,
      notice: "",
      set: (p) => set((s) => ({ trip: { ...s.trip, ...p } })),
      setStep: (step) => set({ step }),
      addStop: (id) => {
        const { stops } = get().trip;
        if (stops.includes(id)) return "already";
        if (stops.length >= MAX_STOPS) return "full";
        set((s) => ({ trip: { ...s.trip, stops: [...stops, id] } }));
        return "added";
      },
      removeStop: (id) => set((s) => ({ trip: { ...s.trip, stops: s.trip.stops.filter((x) => x !== id) } })),
      moveStop: (from, to) =>
        set((s) => {
          const stops = [...s.trip.stops];
          if (to < 0 || to >= stops.length || from === to) return s;
          const [x] = stops.splice(from, 1);
          stops.splice(to, 0, x);
          return { trip: { ...s.trip, stops } };
        }),
      say: (notice) => set({ notice }),
      reset: () => set({ trip: emptyTrip, step: 0 }),
    }),
    {
      name: "sillage-brouillon",
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
      partialize: (s) => ({ trip: s.trip, step: s.step }),
      merge: (p, c) => {
        const q = p as Partial<S> | undefined;
        if (!q?.trip) return c;
        const t = sanitizeTrip(q.trip);
        return { ...c, trip: { ...t, adults: t.adults || 2, children: t.children || 0 }, step: Math.min(3, Math.max(0, q.step ?? 0)) };
      },
    },
  ),
);
