"use client";

import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";
import { agency } from "@/config/agency";
import { destinationById, type DestinationId } from "@/config/destinations";
import { live, onFrame } from "@/store/live";
import { scroller } from "@/store/scroller";
import { useDestinations } from "@/store/useDestinations";
import { useFlight } from "@/store/useFlight";
import { HubloIllustration } from "@/components/ui/Illustrations";

const ORDER: DestinationId[] = ["acores", "namibie", "lofoten", "oman", "patagonie", "kyoto"];
/** Fraction de la vitre occupée par la course du rideau. */
const bottomOf = (v: number) => 0.986 + (0.072 - 0.986) * v;

export function Hero() {
  const root = useRef<HTMLElement>(null);
  const handle = useRef<HTMLButtonElement>(null);
  const glass = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const turn = useRef(0);
  const busy = useRef(false);
  const drag = useRef<{ y: number; v: number; moved: boolean } | null>(null);
  const seen = useRef(false); // le rideau a-t-il été fermé depuis la dernière vue ?
  const { ready, reduced, gl } = useFlight();
  const view = useDestinations((s) => s.heroView);
  const [closed, setClosed] = useState(true);
  const [clear, setClear] = useState(false);
  const [say, setSay] = useState("");

  const move = useCallback(
    (to: number, duration: number, ease = "power2.inOut") =>
      new Promise<void>((done) => {
        gsap.killTweensOf(live.shade);
        gsap.to(live.shade, { v: to, duration: reduced ? 0.01 : duration, ease, onComplete: done, onInterrupt: done });
      }),
    [reduced],
  );

  const nextView = useCallback(() => {
    const id = ORDER[turn.current % ORDER.length];
    turn.current++;
    useDestinations.getState().set({ heroView: id });
    setSay(`Par le hublot : ${destinationById(id)!.name}.`);
  }, []);

  const change = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    if (live.shade.v > 0.02) await move(0, 0.62, "power2.in");
    nextView();
    await new Promise((r) => setTimeout(r, reduced ? 0 : 160));
    await move(1, 1.1);
    busy.current = false;
  }, [move, nextView, reduced]);

  const toggle = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    if (live.shade.v > 0.5) {
      await move(0, 0.7);
      nextView();
    } else await move(1, 1.1);
    busy.current = false;
  }, [move, nextView]);

  // la scène est prête : le rideau se lève sur l'aube
  useEffect(() => {
    if (!ready) return;
    const y = window.scrollY;
    const d = reduced || y > window.innerHeight * 0.4 ? 0.01 : 1.4;
    const c = gsap.delayedCall(d > 1 ? 0.25 : 0, () => void move(1, d, "power2.inOut"));
    return () => void c.kill();
  }, [ready, reduced, move]);

  // au premier défilement, le hublot retrouve la mer de nuages avant le départ
  useEffect(() => {
    const back = async () => {
      if (live.hold) return;
      live.hold = true;
      busy.current = true;
      if (live.shade.v > 0.02) await move(0, 0.26, "power2.in");
      useDestinations.getState().set({ heroView: null });
      await move(1, 0.42, "power2.out");
      live.hold = false;
      busy.current = false;
    };
    let wasClosed: boolean | null = null;
    let wasClear: boolean | null = null;
    return onFrame((s, L) => {
      const v = live.shade.v;
      const h = handle.current;
      if (live.scroll > 6 && live.scroll < L.vh * 3) {
        if (useDestinations.getState().heroView) void back();
        else if (v < 0.99 && !busy.current && !drag.current && useFlight.getState().ready) void move(1, 0.4, "power2.out");
      } else if (live.scroll >= L.vh * 3 && useDestinations.getState().heroView) useDestinations.getState().set({ heroView: null });
      const w = window.__sillage?.engine.windowPx;
      if (w && s.cabin && live.scroll < L.vh) Object.assign(glass.current, w);
      if (h) {
        const g = glass.current;
        const on = live.scroll < 8 && g.w > 10;
        h.style.visibility = on ? "visible" : "hidden";
        if (on) {
          const hw = Math.max(64, g.w * 0.52);
          h.style.width = `${hw}px`;
          h.style.transform = `translate(${g.x + g.w / 2 - hw / 2}px, ${g.y + g.h * bottomOf(v) - 36}px)`;
        }
      }
      if (root.current) {
        // les textes s'effacent avant que la vitre n'arrive dessous
        const o = Math.max(0, 1 - live.scroll / (L.vh * 0.17));
        root.current.style.setProperty("--texte", o.toFixed(3));
        root.current.style.setProperty("--rideau", v.toFixed(3));
        root.current.dataset.passe = String(o <= 0);
      }
      const c = v < 0.5;
      if (c !== wasClosed) setClosed((wasClosed = c));
      const cl = v > 0.42;
      if (cl !== wasClear) setClear((wasClear = cl));
    });
  }, [move]);

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gsap.killTweensOf(live.shade);
    busy.current = false;
    drag.current = { y: e.clientY, v: live.shade.v, moved: false };
    seen.current = live.shade.v < 0.05;
  };
  const drags = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 5) d.moved = true;
    if (!d.moved) return;
    live.shade.v = Math.min(1, Math.max(0, d.v - dy / (glass.current.h * 0.914)));
    if (live.shade.v < 0.03 && !seen.current) {
      seen.current = true;
      nextView();
    }
    if (live.shade.v > 0.25) seen.current = false;
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    const close = live.shade.v < 0.5;
    const already = seen.current;
    void move(close ? 0 : 1, 0.45, "power2.out").then(() => {
      if (close && !already && live.shade.v < 0.02) nextView();
    });
  };
  const suppress = useRef(false);

  return (
    <section ref={root} id="hublot" className="air hublot-section" data-clair={clear} aria-label="Le hublot">
      {gl !== "ok" && <HubloIllustration view={view} live={gl === "none"} />}
      <button
        ref={handle}
        type="button"
        className="poignee"
        aria-label={closed ? "Relever le rideau du hublot" : "Baisser le rideau du hublot"}
        aria-pressed={closed}
        onPointerDown={down}
        onPointerMove={drags}
        onPointerUp={() => { suppress.current = Boolean(drag.current?.moved); up(); }}
        onPointerCancel={up}
        onClick={() => { if (suppress.current) { suppress.current = false; return; } void toggle(); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" && closed) { e.preventDefault(); void toggle(); }
          if (e.key === "ArrowDown" && !closed) { e.preventDefault(); void toggle(); }
        }}
      />
      <div className="hublot-titre encre">
        <h1 className="titre"><span>Vous êtes</span><span>déjà ailleurs.</span></h1>
      </div>
      <div className="hublot-suite encre">
        <p className="texte">{agency.baseline}</p>
        <div className="hublot-actions">
          <a className="btn btn-corail" href="#mon-voyage">Composer mon voyage</a>
          <button type="button" className="btn btn-ligne" onClick={() => { const L = live.layout; if (L) scroller.to(reduced ? L.touch + L.vh * 0.5 : L.land - L.vh * 0.42); }}>
            Embarquer
          </button>
        </div>
      </div>
      <div className="hublot-legende encre">
        {view && !closed && <span>{destinationById(view)!.name}</span>}
        <button type="button" className="lien" onClick={() => void change()}>Changer d’ailleurs</button>
      </div>
      <p className="sr-only" aria-live="polite">{say}</p>
    </section>
  );
}
