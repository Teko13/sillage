import type { FlightState, Layout } from "@/scene/lib/flight";

/**
 * Valeurs lues à chaque image. Volontairement hors de React et de Zustand :
 * aucune mise à jour d'interface n'est déclenchée par la boucle de rendu.
 */
export type FrameListener = (s: FlightState, L: Layout, y: number, dt: number) => void;

export const live = {
  scroll: 0,
  layout: null as Layout | null,
  pointer: { x: 0, y: 0 },
  /** 0 : rideau baissé, 1 : relevé */
  shade: { v: 0 },
  /** Retient la caméra le temps que le rideau retrouve la mer de nuages. */
  hold: false,
  /** Hublot de la paroi actuellement animé. */
  windowEl: null as HTMLElement | null,
  /** Dernier hublot réellement dessiné par le moteur : on peut percer la paroi. */
  windowDrawn: "" as string,
  /** 0 : dans son cadre, 1 : plein écran */
  open: { t: 0 },
  look: { x: 0, y: 0 },
  daylight: { v: 0.5 },
  /** L'avion de la signature, en pixels d'écran. */
  sig: { on: false, x: 0, y: 0, angle: 0, bank: 0, size: 26, alpha: 1 },
  /** Départ de l'avion avec le billet, 0..1 */
  depart: { t: 0 },
  listeners: new Set<FrameListener>(),
};

export const onFrame = (f: FrameListener) => {
  live.listeners.add(f);
  return () => void live.listeners.delete(f);
};
