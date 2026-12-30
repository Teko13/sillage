"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { destinationById, destinations, type DestinationId } from "@/config/destinations";
import { price } from "@/lib/format";
import { MAX_STOPS } from "@/lib/trip";
import { live } from "@/store/live";
import { scroller } from "@/store/scroller";
import { useDestinations } from "@/store/useDestinations";
import { useFlight } from "@/store/useFlight";
import { useTrip } from "@/store/useTrip";
import { LandscapeIllustration } from "@/components/ui/Illustrations";

const lightName = (v: number) => (v < 25 ? "Aube" : v < 75 ? "Jour" : "Soir");

/** Une destination en plein écran : on regarde autour, on change la lumière, on garde l'étape. */
export function DestinationView({ id, onClose, onChange }: { id: DestinationId; onClose: () => void; onChange: (id: DestinationId) => void }) {
  const d = destinationById(id)!;
  const box = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const drag = useRef<{ x: number; y: number; lx: number; ly: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const closing = useDestinations((s) => s.closing);
  const { gl, reduced } = useFlight();
  const { trip, addStop, removeStop, say } = useTrip();
  const [light, setLight] = useState(Math.round(d.light * 100));
  const [shown, setShown] = useState(false);
  const [veil, setVeil] = useState(false);
  const [msg, setMsg] = useState("");
  const kept = trip.stops.includes(id);

  useEffect(() => {
    const t = setTimeout(() => setShown(true), reduced || gl !== "ok" ? 0 : 1250);
    return () => clearTimeout(t);
  }, [reduced, gl]);

  // la fiche est affichée : le clavier y entre
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => title.current?.focus({ preventScroll: true }), 40);
    return () => clearTimeout(t);
  }, [shown]);

  const go = (n: number) => {
    if (veil) return;
    const i = destinations.findIndex((x) => x.id === useDestinations.getState().open);
    const next = destinations[(i + n + destinations.length) % destinations.length];
    setVeil(true);
    setTimeout(() => {
      live.look.x = live.look.y = 0;
      live.daylight.v = next.light;
      setLight(Math.round(next.light * 100));
      setMsg("");
      useDestinations.getState().set({ open: next.id, active: next.id });
      onChange(next.id);
      setTimeout(() => { setVeil(false); title.current?.focus({ preventScroll: true }); }, reduced ? 0 : 220);
    }, reduced ? 0 : 320);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); closeRef.current(); return; }
      const range = (e.target as HTMLElement).tagName === "INPUT";
      const k = { ArrowLeft: [-0.14, 0], ArrowRight: [0.14, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key];
      if (k && !range) {
        live.look.x = Math.max(-1, Math.min(1, live.look.x + k[0]));
        live.look.y = Math.max(-1, Math.min(1, live.look.y + k[1]));
      }
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("button, a[href], input")].filter((x) => x.offsetParent !== null);
      const first = f[0], last = f[f.length - 1], cur = document.activeElement as HTMLElement;
      if (!box.current.contains(cur) || (e.shiftKey && (cur === first || !f.includes(cur)))) { e.preventDefault(); (e.shiftKey ? last : first)?.focus(); }
      else if (!e.shiftKey && cur === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const toggle = () => {
    if (kept) { removeStop(id); setMsg(`${d.name} est retirée de votre voyage.`); say(`${d.name} retirée.`); return; }
    const r = addStop(id);
    const n = useTrip.getState().trip.stops.length;
    setMsg(r === "full" ? `Un voyage compte ${MAX_STOPS} étapes au maximum. Retirez-en une dans « Mon voyage » pour ajouter ${d.name}.` : `${d.name} est votre étape ${n}.`);
  };

  return createPortal(
    <div
      ref={box} className="ailleurs" data-montre={shown && !closing} role="dialog" aria-modal="true" aria-labelledby="ailleurs-nom"
    >
      <div
        className="regard" aria-hidden="true"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, lx: live.look.x, ly: live.look.y }; }}
        onPointerMove={(e) => {
          const g = drag.current;
          if (!g) return;
          live.look.x = Math.max(-1, Math.min(1, g.lx - ((e.clientX - g.x) / window.innerWidth) * 2.2));
          live.look.y = Math.max(-1, Math.min(1, g.ly - ((e.clientY - g.y) / window.innerHeight) * 2));
        }}
        onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
      >
        {gl !== "ok" && <LandscapeIllustration id={id} wide />}
      </div>
      <div className="voile" data-actif={veil} />
      <div className="ailleurs-haut">
        <button type="button" className="btn btn-craie" onClick={onClose}>Refermer le hublot</button>
      </div>
      <aside className="fiche" data-defile>
        <div className="fiche-tete">
          <h2 id="ailleurs-nom" ref={title} tabIndex={-1} className="sous-titre">{d.name}</h2>
          <p className="texte">{d.promise}</p>
        </div>
        {d.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="fiche-photo" src={d.photo.src} alt={d.photo.alt} loading="lazy" />
        )}
        <dl className="num">
          <div><dt>Meilleure saison</dt><dd>{d.season}</dd></div>
          <div><dt>Durée conseillée</dt><dd>{d.duration}</dd></div>
          <div><dt>Prix</dt><dd>{price(d.priceFrom)}</dd></div>
        </dl>
        <ul className="temps-forts">{d.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
        <label className="lumiere">
          <span className="sr-only">Lumière du paysage</span>
          <input type="range" min={0} max={100} value={light} disabled={gl !== "ok"} aria-valuetext={lightName(light)} onChange={(e) => { const v = Number(e.target.value); setLight(v); live.daylight.v = v / 100; }} />
          <span className="lumiere-noms" aria-hidden="true"><span>Aube</span><span>Jour</span><span>Soir</span></span>
        </label>
        <div className="fiche-actions">
          <button type="button" className={kept ? "btn btn-ligne" : "btn btn-corail"} onClick={toggle}>{kept ? "Retirer de mon voyage" : "Ajouter à mon voyage"}</button>
          <div className="fiche-nav">
            <button type="button" className="lien" onClick={() => go(-1)}>Précédent</button>
            <button type="button" className="lien" onClick={() => go(1)}>Suivant</button>
            {trip.stops.length > 0 && <button type="button" className="lien" onClick={() => { onClose(); setTimeout(() => scroller.toAnchor("mon-voyage"), reduced ? 30 : 1300); }}>Mon voyage</button>}
          </div>
        </div>
        <p className="fiche-note" aria-live="polite">{msg || "Formalités et santé : votre conseiller vous oriente vers les sources officielles."}</p>
      </aside>
    </div>,
    document.body,
  );
}
