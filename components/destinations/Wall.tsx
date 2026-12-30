"use client";

import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";
import { destinationById, destinations, type DestinationId } from "@/config/destinations";
import { superPath } from "@/lib/shapes";
import { live, onFrame } from "@/store/live";
import { scroller } from "@/store/scroller";
import { useDestinations } from "@/store/useDestinations";
import { useFlight } from "@/store/useFlight";
import { useTrip } from "@/store/useTrip";
import { LandscapeIllustration } from "@/components/ui/Illustrations";
import { WindowFrame } from "@/components/ui/WindowFrame";
import { DestinationView } from "./DestinationView";

/** 5. La paroi : six hublots, six ailleurs. Un seul paysage vit à la fois. */
export function Wall() {
  const wall = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLUListElement>(null);
  const glass = useRef(new Map<DestinationId, HTMLSpanElement>());
  const buttons = useRef(new Map<DestinationId, HTMLButtonElement>());
  const zoom = useRef<{ dx: number; dy: number; s: number; ox: number; oy: number } | null>(null);
  const moving = useRef(false);
  const { active, open, shots } = useDestinations();
  const { gl, mobile, reduced, ready } = useFlight();
  const [drawn, setDrawn] = useState<DestinationId | null>(null);
  const chosen = useTrip((s) => s.trip.stops);
  const alive = gl === "ok" && ready;

  /** Découpe un vrai trou dans la paroi, là où le canvas doit apparaître. */
  const pierce = useCallback((id: DestinationId | null) => {
    const b = back.current;
    if (!b) return;
    const el = id && glass.current.get(id);
    if (el && alive) live.windowEl = el;
    // le trou ne s'ouvre qu'une fois le paysage dessiné dessous
    if (el && alive && live.windowDrawn !== id) { setDrawn(null); return; }
    setDrawn(el && alive ? id : null);
    if (!el || !alive) {
      b.style.clipPath = "";
      live.windowEl = null;
      live.windowDrawn = "";
      return;
    }
    let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
    let p: HTMLElement | null = el;
    while (p && p !== wall.current) { x += p.offsetLeft - (p === rail.current ? p.scrollLeft : 0); y += p.offsetTop; p = p.offsetParent as HTMLElement | null; }
    const W = b.offsetWidth, H = b.offsetHeight;
    const hole = superPath(x, y, el.offsetWidth / 2 - 0.5, el.offsetHeight / 2 - 0.5);
    b.style.clipPath = `path(evenodd, "M-2 -2H${W + 2}V${H + 2}H-2Z${hole}")`;
  }, [alive]);

  useEffect(() => { pierce(open ?? active); }, [active, open, pierce]);

  const setActive = useCallback((id: DestinationId | null) => {
    const D = useDestinations.getState();
    if (D.open || D.active === id) return;
    D.set({ active: id });
  }, []);

  /* Sur mobile, le hublot au centre s'ouvre quand la rangée s'immobilise. */
  useEffect(() => {
    const r = rail.current;
    if (!r || !mobile) return;
    let t = 0;
    const settle = () => {
      const c = r.getBoundingClientRect();
      if (c.top > window.innerHeight * 0.72 || c.bottom < window.innerHeight * 0.3) return setActive(null);
      const mid = c.left + c.width / 2;
      let best: DestinationId | null = null;
      let bd = 1e9;
      buttons.current.forEach((b, id) => { const q = b.getBoundingClientRect(); const d = Math.abs(q.left + q.width / 2 - mid); if (d < bd) { bd = d; best = id; } });
      setActive(best);
      pierce(best);
    };
    const later = () => { clearTimeout(t); t = window.setTimeout(settle, 170); };
    const onRail = () => { if (useDestinations.getState().active) setActive(null); later(); };
    r.addEventListener("scroll", onRail, { passive: true });
    window.addEventListener("scroll", later, { passive: true });
    later();
    return () => { clearTimeout(t); r.removeEventListener("scroll", onRail); window.removeEventListener("scroll", later); };
  }, [mobile, pierce, setActive]);

  const waiting = useRef("");
  useEffect(() => onFrame(() => {
    const D = useDestinations.getState();
    const id = D.open ?? D.active;
    if (!id) { waiting.current = ""; return; }
    if (live.windowDrawn === id && waiting.current !== id) { waiting.current = id; pierce(id); }
  }), [pierce]);

  /* La section quitte l'écran : on referme tout. */
  useEffect(() => onFrame((_, L, y) => {
    if (useDestinations.getState().active && !useDestinations.getState().open && (y > L.takeoff || y < L.dest - L.vh)) setActive(null);
  }), [setActive]);

  const place = (t: number) => {
    const z = zoom.current;
    if (!z || !wall.current) return;
    const s = Math.pow(z.s, t);
    wall.current.style.transformOrigin = `${z.ox}px ${z.oy}px`;
    wall.current.style.transform = t ? `translate(${z.dx * t}px, ${z.dy * t}px) scale(${s})` : "";
  };

  const aim = (id: DestinationId) => {
    const el = glass.current.get(id)!;
    const w = wall.current!;
    w.style.transform = "";
    const r = el.getBoundingClientRect();
    const o = w.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    zoom.current = { dx: window.innerWidth / 2 - cx, dy: window.innerHeight / 2 - cy, ox: cx - o.left, oy: cy - o.top, s: Math.max(window.innerWidth / r.width, window.innerHeight / r.height) * 1.34 };
  };

  const enter = (id: DestinationId) => {
    if (moving.current || useDestinations.getState().open) return;
    moving.current = true;
    live.look.x = live.look.y = 0;
    live.daylight.v = destinationById(id)!.light;
    scroller.lock();
    useDestinations.getState().set({ active: id, open: id });
    pierce(id);
    if (reduced || !alive) { live.open.t = 1; moving.current = false; return; }
    aim(id);
    gsap.to(live.open, { t: 1, duration: 1.5, ease: "power2.inOut", delay: 0.18, onUpdate: () => place(live.open.t), onComplete: () => { moving.current = false; if (wall.current) wall.current.style.visibility = "hidden"; } });
  };

  const leave = () => {
    const id = useDestinations.getState().open;
    if (!id || moving.current) return;
    const done = () => {
      moving.current = false;
      if (wall.current) wall.current.style.transform = "";
      useDestinations.getState().set({ open: null, active: id });
      live.look.x = live.look.y = 0;
      scroller.unlock();
      requestAnimationFrame(() => { buttons.current.get(id)?.focus({ preventScroll: true }); });
    };
    if (wall.current) wall.current.style.visibility = "";
    if (mobile) { const b = buttons.current.get(id)!; const r = rail.current!; r.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - r.clientWidth / 2, behavior: "instant" as ScrollBehavior }); }
    pierce(id);
    if (reduced || !alive) { live.open.t = 0; done(); return; }
    moving.current = true;
    useDestinations.getState().set({ closing: true });
    aim(id);
    place(1);
    gsap.to(live.open, { t: 0, duration: 1.15, ease: "power2.inOut", onUpdate: () => place(live.open.t), onComplete: () => { useDestinations.getState().set({ closing: false }); done(); } });
  };

  return (
    <section id="destinations" className="air paroi" data-ouvert={open !== null} aria-labelledby="dest-titre">
      <div ref={wall} className="paroi-toile" inert={open !== null}>
        <div ref={back} className="paroi-fond" aria-hidden="true" />
        <h2 id="dest-titre" className="titre"><span>Choisissez</span><span>votre fenêtre.</span></h2>
        <ul ref={rail} className="rangee">
          {destinations.map((d) => {
            const on = active === d.id;
            const step = chosen.indexOf(d.id);
            return (
              <li key={d.id}>
                <button
                  ref={(e) => { if (e) buttons.current.set(d.id, e); }}
                  type="button"
                  className="fenetre actif"
                  data-ouverte={on}
                  aria-label={`${d.name}. ${d.promise} Ouvrir le hublot.`}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setActive(d.id)}
                  onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
                  onFocus={() => setActive(d.id)}
                  onBlur={() => !useDestinations.getState().open && setActive(null)}
                  onClick={() => enter(d.id)}
                >
                  <span className="unite">
                    <span ref={(e) => { if (e) glass.current.set(d.id, e); }} className="vitre">
                      <span className="image" data-cachee={on && drawn === d.id}>
                        <LandscapeIllustration id={d.id} />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {shots[d.id] && <img src={shots[d.id]} alt="" draggable={false} />}
                      </span>
                      <i className="rideau" />
                    </span>
                    <WindowFrame />
                  </span>
                  <span className="nom">{d.name}{step >= 0 && <span className="num"> · étape {step + 1}</span>}</span>
                  <span className="promesse">{d.promise}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {open && <DestinationView id={open} onClose={leave} onChange={(id) => { pierce(id); }} />}
    </section>
  );
}
