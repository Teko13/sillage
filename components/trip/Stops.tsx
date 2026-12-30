"use client";

import { useRef } from "react";
import { destinationById, destinations, type DestinationId } from "@/config/destinations";
import { MAX_STOPS } from "@/lib/trip";
import { useTrip } from "@/store/useTrip";
import { ErrorText } from "./fields";

/** Où ? Les étapes choisies, dans l'ordre du voyage. */
export function Stops({ error }: { error?: string }) {
  const { trip, set, addStop, removeStop, moveStop, say } = useTrip();
  const list = useRef<HTMLOListElement>(null);
  const full = trip.stops.length >= MAX_STOPS;

  const move = (from: number, to: number) => {
    const name = destinationById(trip.stops[from])?.name;
    moveStop(from, to);
    say(`${name}, étape ${to + 1} sur ${trip.stops.length}.`);
  };

  /** Suivi sur la fenêtre : la ligne change de place dans la page pendant le geste. */
  const grab = (id: DestinationId) => {
    const move = (e: PointerEvent) => {
      const r = list.current?.getBoundingClientRect();
      if (!r) return;
      const { stops } = useTrip.getState().trip;
      const to = Math.min(stops.length - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * stops.length)));
      const cur = stops.indexOf(id);
      if (cur >= 0 && to !== cur) moveStop(cur, to);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  return (
    <>
      <fieldset aria-describedby={error ? "stops-erreur" : "stops-aide"}>
        <legend>Une à trois destinations</legend>
        <div className="choix">
          {destinations.map((d, i) => {
            const on = trip.stops.includes(d.id);
            return (
              <label key={d.id} className="case">
                <input id={i === 0 ? "stops" : undefined} type="checkbox" checked={on} disabled={!on && full} onChange={() => { if (on) removeStop(d.id); else { addStop(d.id); say(`${d.name} ajoutée au billet.`); } }} />
                <span>{d.name}</span>
              </label>
            );
          })}
          <label className="case">
            <input type="checkbox" checked={trip.surprise} onChange={() => set({ surprise: !trip.surprise })} />
            <span>Surprenez-moi</span>
          </label>
        </div>
        <p id="stops-aide" className="aide">{full ? "Trois étapes, c’est complet. Retirez-en une pour en choisir une autre." : "Vous hésitez ? « Surprenez-moi » suffit."}</p>
        <ErrorText id="stops">{error}</ErrorText>
      </fieldset>
      {trip.stops.length > 1 && (
        <div>
          <p id="ordre-nom" className="legende">L’ordre des étapes</p>
          <ol ref={list} className="ordre" aria-labelledby="ordre-nom">
            {trip.stops.map((id, i) => {
              const name = destinationById(id)!.name;
              return (
                <li key={id}>
                  <span
                    className="ordre-prise" aria-hidden="true"
                    onPointerDown={(e) => { e.preventDefault(); grab(id); }}
                  >
                    <i /><i />
                  </span>
                  <span className="ordre-nom">{name}</span>
                  <button type="button" aria-label={`Avancer ${name} d’une étape`} disabled={i === 0} onClick={() => move(i, i - 1)}>↑</button>
                  <button type="button" aria-label={`Reculer ${name} d’une étape`} disabled={i === trip.stops.length - 1} onClick={() => move(i, i + 1)}>↓</button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </>
  );
}
