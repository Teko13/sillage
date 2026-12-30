import { destinationById } from "@/config/destinations";
import { dateLabel, monthLabel, plural } from "./format";
import type { Trip } from "./trip";

/** Les mots du billet, dans l'ordre où ils se remplissent. */
export const stopNames = (t: Trip) => [...t.stops.map((s) => destinationById(s)?.name ?? ""), ...(t.surprise ? ["Surprenez-moi"] : [])];

export function whenLabel(t: Trip) {
  if (t.dateMode === "month") return monthLabel(t.month);
  if (t.start && t.end) return `${dateLabel(t.start)} au ${dateLabel(t.end)}`;
  return dateLabel(t.start);
}
export function nights(t: Trip) {
  if (t.dateMode !== "dates" || !t.start || !t.end) return 0;
  return Math.max(0, Math.round((Date.parse(t.end) - Date.parse(t.start)) / 864e5));
}
export const durationLabel = (t: Trip) => (t.dateMode === "month" ? t.duration : nights(t) ? plural(nights(t), "nuit") : "");
export const whoLabel = (t: Trip) => plural(t.adults, "adulte") + (t.children ? `, ${plural(t.children, "enfant")}` : "");
