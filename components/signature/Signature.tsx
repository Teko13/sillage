"use client";

import { useEffect, useRef, useState } from "react";
import { sampleStroke, STROKES, toPath, type Point } from "@/lib/signature-path";
import { live } from "@/store/live";
import { useFlight } from "@/store/useFlight";

const INK = STROKES.map((s) => sampleStroke(s, 2.2));
const PATHS = INK.map(toPath);
const VB = { x: -52, y: -6, w: 620, h: 160 };
const KEY = "sillage-signature";
/** Entrée par la gauche, écriture en quatre secondes, sortie. */
const T = { in: 0.8, write: 4, out: 0.7 };

type Way = { x: number; y: number; a: number; stroke: number; i: number };

/** Le vol complet : lettres, passages en l'air et entrée, en un seul geste sans rupture. */
function flightWay(): { way: Way[]; start: number; end: number } {
  const way: Way[] = [];
  const air = (from: Point, tf: Point, to: Point, tt: Point) => {
    const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const n = Math.max(6, Math.round(d / 5));
    for (let i = 1; i < n; i++) {
      const u = i / n, u2 = u * u, u3 = u2 * u;
      const h = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, -2 * u3 + 3 * u2, u3 - u2];
      way.push({ x: h[0] * from[0] + h[1] * tf[0] * d + h[2] * to[0] + h[3] * tt[0] * d, y: h[0] * from[1] + h[1] * tf[1] * d + h[2] * to[1] + h[3] * tt[1] * d, a: 0, stroke: -1, i: 0 });
    }
  };
  const dir = (p: Point[], end: boolean): Point => {
    const [a, b] = end ? [p[Math.max(0, p.length - 4)], p[p.length - 1]] : [p[0], p[Math.min(3, p.length - 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const origin: Point = [-330, 66];
  way.push({ x: origin[0], y: origin[1], a: 0, stroke: -1, i: 0 });
  air(origin, [1, 0.12], INK[0][0], dir(INK[0], false));
  const start = way.length;
  INK.forEach((p, s) => {
    if (s) air(INK[s - 1][INK[s - 1].length - 1], dir(INK[s - 1], true), p[0], dir(p, false));
    p.forEach(([x, y], i) => way.push({ x, y, a: 0, stroke: s, i }));
  });
  const end = way.length;
  const last = INK[INK.length - 1];
  air(last[last.length - 1], dir(last, true), [-420, 40], [-1, -0.3]);
  // cap lissé, pour des virages continus dans les boucles
  let prev = 0;
  for (let i = 0; i < way.length; i++) {
    const a = way[Math.max(0, i - 2)], b = way[Math.min(way.length - 1, i + 2)];
    let h = Math.atan2(b.y - a.y, b.x - a.x);
    while (h - prev > Math.PI) h -= Math.PI * 2;
    while (h - prev < -Math.PI) h += Math.PI * 2;
    way[i].a = prev = h;
  }
  return { way, start, end };
}

/** 8. « Teko Fabrice », écrit dans le ciel par l'avion du site. */
export function Signature() {
  const link = useRef<HTMLAnchorElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [lit, setLit] = useState(false);
  const { gl, ready, reduced } = useFlight();

  useEffect(() => {
    const el = svg.current, a = link.current;
    if (!el || !a) return;
    const layers = [...el.querySelectorAll<SVGGElement>("g[data-couche]")].map((g) => [...g.querySelectorAll("path")]);
    const lens = layers[0].map((p) => p.getTotalLength());
    const draw = (s: number, f: number) => {
      for (const l of layers) {
        const p = l[s];
        if (f >= 1) { p.style.strokeDasharray = ""; p.style.strokeDashoffset = ""; p.style.visibility = ""; } else {
          p.style.visibility = f <= 0 ? "hidden" : "";
          p.style.strokeDasharray = `${lens[s]} ${lens[s] + 40}`;
          p.style.strokeDashoffset = String(lens[s] * (1 - f));
        }
      }
    };
    const all = () => INK.forEach((_, s) => draw(s, 1));
    const seen = sessionStorage.getItem(KEY) === "1";
    if (gl === "pending") return;
    const still = gl === "none" || reduced;
    if (still) { all(); return; }

    const { way, start, end } = flightWay();
    let mode: "wait" | "write" | "idle" | "pass" = seen ? "idle" : "wait";
    let t0 = 0, raf = 0, visible = false, heat = 0, over = false;
    const pt = { x: 0, y: 0 };
    if (mode === "wait") INK.forEach((_, s) => draw(s, 0)); else all();

    const plane = (w: Way, bank: number, alpha: number) => {
      const r = el.getBoundingClientRect();
      const k = r.width / VB.w;
      const s = live.sig;
      s.on = true;
      s.x = r.left + (w.x - VB.x) * k;
      s.y = r.top + (w.y - VB.y) * k;
      s.angle = w.a;
      s.bank += (bank - s.bank) * 0.22;
      s.size = Math.max(19, 30 * k * 1.5);
      s.alpha = alpha;
    };
    const at = (f: number) => way[Math.min(way.length - 1, Math.max(0, Math.round(f)))];
    const bankAt = (f: number) => Math.max(-0.95, Math.min(0.95, (at(f + 5).a - at(f - 5).a) * 1.15));

    const frame = (now: number) => {
      raf = 0;
      const t = (now - t0) / 1000;
      if (mode === "write") {
        let f: number, alpha = 1;
        if (t < T.in) { f = (t / T.in) * start; alpha = Math.min(1, t * 4); } else if (t < T.in + T.write) f = start + ((t - T.in) / T.write) * (end - start);
        else { const u = (t - T.in - T.write) / T.out; f = end + u * (way.length - end); alpha = 1 - u; }
        const w = at(f);
        plane(w, bankAt(f), Math.max(0, alpha));
        if (f >= start) {
          const c = f >= end ? INK.length : 0;
          let cur = c;
          if (!c) for (let i = Math.round(f); i >= start; i--) if (way[i].stroke >= 0) { cur = way[i].stroke; if (i < f - 1) cur += 1; break; }
          INK.forEach((p, s) => draw(s, s < cur ? 1 : s === cur && w.stroke === s ? (w.i + 1) / p.length : 0));
        }
        if (t >= T.in + T.write + T.out) { mode = "idle"; live.sig.on = false; all(); sessionStorage.setItem(KEY, "1"); }
      } else if (mode === "pass") {
        // l'avion repasse au-dessus du soulignement
        const from = end - INK[INK.length - 1].length;
        const u = t / 2.6;
        const f = from + u * (way.length - from);
        plane(at(f), bankAt(f) * 0.6, Math.min(1, u * 6, (1 - u) * 5));
        if (u >= 1) { mode = "idle"; live.sig.on = false; }
      }
      // une brise légère, seulement près du pointeur
      heat += ((over ? 1 : 0) - heat) * 0.06;
      if (mode !== "write" && (over || heat > 0.01)) {
        const ti = now / 1000;
        INK.forEach((p, s) => {
          const d = toPath(p.map(([x, y]) => {
            const g = Math.exp(-((x - pt.x) ** 2 + (y - pt.y) ** 2) / 4200) * heat;
            return [x + g * 2.4 * Math.sin(ti * 2.1 + y * 0.06), y + g * 3.6 * Math.sin(ti * 2.6 + x * 0.045)] as Point;
          }));
          layers.forEach((l) => l[s].setAttribute("d", d));
        });
      } else if (heat <= 0.01 && heat > 0) { heat = 0; layers.forEach((l) => l.forEach((p, s) => p.setAttribute("d", PATHS[s]))); }
      if (visible && (mode === "write" || mode === "pass" || heat > 0)) raf = requestAnimationFrame(frame);
    };
    const run = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (e.intersectionRatio > 0.85 && mode === "wait" && ready) { mode = "write"; t0 = performance.now(); }
      // quittée en plein geste : le nom reste écrit
      if (!visible && mode !== "wait") { if (mode === "write") { all(); sessionStorage.setItem(KEY, "1"); } mode = "idle"; live.sig.on = false; }
      run();
    }, { threshold: [0, 0.3, 0.86, 1] });
    io.observe(el);
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pt.x = ((e.clientX - r.left) / r.width) * VB.w + VB.x;
      pt.y = ((e.clientY - r.top) / r.height) * VB.h + VB.y;
    };
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      move(e);
      over = true;
      if (mode === "idle") { mode = "pass"; t0 = performance.now(); live.sig.bank = 0; }
      run();
    };
    const out = () => { over = false; run(); };
    a.addEventListener("pointerenter", enter);
    a.addEventListener("pointermove", move);
    a.addEventListener("pointerleave", out);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      live.sig.on = false;
      a.removeEventListener("pointerenter", enter);
      a.removeEventListener("pointermove", move);
      a.removeEventListener("pointerleave", out);
    };
  }, [gl, ready, reduced]);

  const strokes = PATHS.map((d, i) => <path key={i} d={d} />);
  return (
    <a
      ref={link} className="signature" data-allumee={lit} href="https://teko-fabrice.vercel.app/" target="_blank" rel="noopener"
      aria-label="Site imaginé et développé par Teko Fabrice, voir son site"
      onClick={() => { setLit(true); setTimeout(() => setLit(false), 700); }}
    >
      <span>Ce voyage a été imaginé et développé par</span>
      <svg ref={svg} viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} aria-hidden="true">
        <defs>
          <filter id="vapeur-large" x="-10%" y="-40%" width="120%" height="180%"><feTurbulence type="fractalNoise" baseFrequency="0.028 0.05" numOctaves="2" seed="4" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" /><feGaussianBlur stdDeviation="5" /></filter>
          <filter id="vapeur" x="-10%" y="-40%" width="120%" height="180%"><feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="9" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G" /><feGaussianBlur stdDeviation="1.5" /></filter>
        </defs>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <g data-couche="halo" className="v-halo" stroke="#f08a70" strokeWidth="13" transform="translate(0 2)" filter="url(#vapeur-large)">{strokes}</g>
          <g data-couche="corps" stroke="#ffc9b4" strokeWidth="6" opacity="0.62" filter="url(#vapeur)">{strokes}</g>
          <g data-couche="trait" stroke="#fff4ec" strokeWidth="2.7">{strokes}</g>
        </g>
      </svg>
    </a>
  );
}
