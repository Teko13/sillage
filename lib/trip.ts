import { isDestinationId, type DestinationId } from "@/config/destinations";

/** Modèle et règles de validation, partagés par le navigateur et le serveur. */
export const MAX_STOPS = 3;
export const LIMITS = { adults: [1, 12], children: [0, 8] } as const;

export const WISHES = ["Nature", "Culture", "Repos", "Aventure", "Gastronomie"] as const;
export const PACES = ["Doux", "Équilibré", "Soutenu"] as const;
export const DURATIONS = ["Moins d’une semaine", "7 à 10 jours", "11 à 15 jours", "Plus de 15 jours"] as const;
export const BUDGETS = ["Moins de 2 000 €", "2 000 à 3 500 €", "3 500 à 5 000 €", "Plus de 5 000 €"] as const;
export const MOMENTS = ["Le matin", "Le midi", "L’après-midi", "En fin de journée"] as const;

export type Trip = {
  stops: DestinationId[];
  surprise: boolean;
  dateMode: "month" | "dates";
  month: string; // AAAA-MM
  start: string; // AAAA-MM-JJ
  end: string;
  duration: string;
  flexible: boolean;
  adults: number;
  children: number;
  wishes: string[];
  pace: string;
  budget: string;
  name: string;
  email: string;
  phone: string;
  moment: string;
  message: string;
};

export const emptyTrip: Trip = {
  stops: [], surprise: false, dateMode: "month", month: "", start: "", end: "", duration: "", flexible: false,
  adults: 2, children: 0, wishes: [], pace: "", budget: "", name: "", email: "", phone: "", moment: "", message: "",
};

export type Errors = Partial<Record<keyof Trip, string>>;

const pad = (n: number) => String(n).padStart(2, "0");
export const todayISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isDate = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const isMonth = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/;

/** Valide une étape (0 à 3), ou tout le voyage si `step` est omis. */
export function validateTrip(t: Trip, step?: number, today = todayISO()): Errors {
  const e: Errors = {};
  const on = (s: number) => step === undefined || step === s;
  if (on(0)) {
    if (!t.surprise && t.stops.length === 0) e.stops = "Choisissez au moins une destination, ou laissez-vous surprendre.";
    else if (t.stops.length > MAX_STOPS) e.stops = `Trois étapes au maximum par voyage.`;
  }
  if (on(1)) {
    if (t.dateMode === "month") {
      if (!t.month) e.month = "Indiquez le mois souhaité.";
      else if (!isMonth(t.month)) e.month = "Ce mois n’est pas valide.";
      else if (t.month < today.slice(0, 7)) e.month = "Ce mois est déjà passé.";
      if (!t.duration) e.duration = "Indiquez une durée, même approximative.";
    } else {
      if (!t.start) e.start = "Indiquez la date de départ.";
      else if (!isDate(t.start)) e.start = "Cette date n’est pas valide.";
      else if (t.start < today) e.start = "Le départ ne peut pas être dans le passé.";
      if (!t.end) e.end = "Indiquez la date de retour.";
      else if (!isDate(t.end)) e.end = "Cette date n’est pas valide.";
      else if (!e.start && t.start && t.end <= t.start) e.end = "Le retour doit être après le départ.";
    }
  }
  if (on(2)) {
    if (!Number.isInteger(t.adults) || t.adults < LIMITS.adults[0]) e.adults = "Il faut au moins un adulte.";
    else if (t.adults > LIMITS.adults[1]) e.adults = `Au-delà de ${LIMITS.adults[1]} adultes, appelez-nous : c’est un voyage de groupe.`;
    if (!Number.isInteger(t.children) || t.children < 0) e.children = "Ce nombre n’est pas valide.";
    else if (t.children > LIMITS.children[1]) e.children = `Le formulaire accepte jusqu’à ${LIMITS.children[1]} enfants.`;
    if (!t.pace) e.pace = "Choisissez un rythme.";
  }
  if (on(3)) {
    if (t.name.trim().length < 2) e.name = "Indiquez votre nom.";
    else if (t.name.length > 120) e.name = "Ce nom est trop long.";
    if (!t.email.trim()) e.email = "Indiquez votre e-mail, pour que nous puissions répondre.";
    else if (!EMAIL.test(t.email.trim()) || t.email.length > 200) e.email = "Cet e-mail semble incomplet. Exemple : prenom@domaine.fr";
    if (t.phone.trim() && !/^[+()\d\s.\-]{6,25}$/.test(t.phone.trim())) e.phone = "Ce numéro n’est pas valide.";
    if (t.message.length > 3000) e.message = "Votre message dépasse 3 000 caractères.";
  }
  return e;
}

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max) : "");
const oneOf = (v: unknown, list: readonly string[]) => (typeof v === "string" && list.includes(v) ? v : "");

/** Ne garde que des champs connus et bien typés. Indispensable côté serveur. */
export function sanitizeTrip(raw: unknown): Trip {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const stops = Array.isArray(r.stops) ? [...new Set(r.stops.filter(isDestinationId))].slice(0, MAX_STOPS + 1) : [];
  return {
    stops,
    surprise: r.surprise === true,
    dateMode: r.dateMode === "dates" ? "dates" : "month",
    month: str(r.month, 7),
    start: str(r.start, 10),
    end: str(r.end, 10),
    duration: oneOf(r.duration, DURATIONS),
    flexible: r.flexible === true,
    adults: typeof r.adults === "number" ? r.adults : NaN,
    children: typeof r.children === "number" ? r.children : NaN,
    wishes: Array.isArray(r.wishes) ? [...new Set(r.wishes.filter((w): w is string => (WISHES as readonly unknown[]).includes(w)))] : [],
    pace: oneOf(r.pace, PACES),
    budget: oneOf(r.budget, BUDGETS),
    name: str(r.name, 121),
    email: str(r.email, 201),
    phone: str(r.phone, 40),
    moment: oneOf(r.moment, MOMENTS),
    message: str(r.message, 3001),
  };
}
