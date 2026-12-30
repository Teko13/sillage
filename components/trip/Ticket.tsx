"use client";

import { useRef, type Ref } from "react";
import { durationLabel, stopNames, whenLabel, whoLabel } from "@/lib/recap";
import type { Trip } from "@/lib/trip";

export type Phase = "edit" | "sending" | "torn";

const Line = ({ k, v }: { k: string; v: string }) => (
  <div className="b-ligne" data-plein={Boolean(v)}>
    <dt>{k}</dt>
    <dd key={v}>{v || <span aria-hidden="true" className="b-vide" />}</dd>
  </div>
);

/** Le sillage qui relie les étapes : une seule courbe, un point par lieu. */
function Route({ names }: { names: string[] }) {
  const n = Math.max(names.length, 1);
  const at = (i: number) => [((i + 0.5) / n) * 300, i % 2 ? 12 : 26];
  let d = `M-6 30`;
  let [px, py] = [-6, 30];
  for (let i = 0; i <= n; i++) {
    const [x, y] = i < n ? at(i) : [306, 6];
    const m = (px + x) / 2;
    d += `C${m} ${py} ${m} ${y} ${x} ${y}`;
    [px, py] = [x, y];
  }
  return (
    <div className="b-route">
      <svg key={names.join()} viewBox="0 0 300 38" preserveAspectRatio="none" aria-hidden="true"><path d={d} /></svg>
      <ol>
        {names.length ? names.map((x, i) => <li key={x} style={{ "--y": `${(at(i)[1] / 38) * 100}px` } as React.CSSProperties}>{x}</li>) : <li className="b-attente" style={{ "--y": `${(26 / 38) * 100}px` } as React.CSSProperties}>Quelque part</li>}
      </ol>
    </div>
  );
}

export function Ticket({ trip, phase, canTear, demo, vertical, bodyRef, stubRef, onTear }: {
  trip: Trip; phase: Phase; canTear: boolean; demo: boolean; vertical: boolean; bodyRef: Ref<HTMLDivElement>; stubRef: React.RefObject<HTMLDivElement | null>; onTear: () => void;
}) {
  const names = stopNames(trip);
  const drag = useRef<number | null>(null);
  const pull = useRef(0);
  const put = (d: number, ease = false) => {
    const e = stubRef.current;
    if (!e) return;
    e.style.transition = ease ? "transform .45s cubic-bezier(.2,.8,.2,1)" : "none";
    e.style.transform = d ? (vertical ? `translateY(${d}px) rotate(${d * 0.02}deg)` : `translateX(${d}px) rotate(${d * 0.035}deg)`) : "";
  };
  const end = () => {
    if (drag.current === null) return;
    drag.current = null;
    const go = pull.current > 62;
    pull.current = 0;
    put(go ? 12 : 0, true);
    if (go) onTear();
  };
  return (
    <div className="billet" data-phase={phase} data-vertical={vertical}>
      {phase !== "torn" && (
        <div ref={bodyRef} className="b-corps">
          <p className="b-tete"><strong>SILLAGE</strong><span>Demande de voyage, sans valeur de titre de transport</span></p>
          <Route names={names} />
          <dl>
            <Line k="Quand" v={[whenLabel(trip), trip.flexible ? "flexible" : ""].filter(Boolean).join(", ")} />
            <Line k="Durée" v={durationLabel(trip)} />
            <Line k="Voyageurs" v={whoLabel(trip)} />
            <Line k="Rythme" v={trip.pace} />
            <Line k="Envies" v={trip.wishes.join(", ")} />
            {trip.budget && <Line k="Budget par personne" v={trip.budget} />}
          </dl>
        </div>
      )}
      <div
        ref={stubRef} className="b-talon" data-libre={canTear && phase === "edit"}
        onPointerDown={(e) => { if (!canTear || phase !== "edit") return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = vertical ? e.clientY : e.clientX; }}
        onPointerMove={(e) => {
          if (drag.current === null) return;
          const d = Math.max(0, (vertical ? e.clientY : e.clientX) - drag.current);
          // le papier résiste, puis cède
          pull.current = d;
          put(d < 62 ? d * 0.3 : 18 + (d - 62) * 0.7);
        }}
        onPointerUp={end} onPointerCancel={() => { pull.current = 0; end(); }}
      >
        <p className="b-talon-tete">{phase === "torn" ? (demo ? "Démonstration" : "Votre talon") : "Talon"}</p>
        <p className="b-talon-nom">{trip.name.trim() || <span className="b-vide" aria-hidden="true" />}</p>
        <p>{names.join(", ")}</p>
        <p className="num">{whenLabel(trip)}</p>
        <p className="b-geste" aria-hidden="true">{phase === "sending" ? "Envoi en cours" : phase === "torn" ? (demo ? "Rien n’a été envoyé" : "Demande envoyée") : canTear ? (vertical ? "Tirez vers le bas pour envoyer" : "Tirez pour envoyer") : ""}</p>
      </div>
    </div>
  );
}
