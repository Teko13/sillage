"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { runwayExtra } from "@/scene/lib/flight";
import { clamp, smooth } from "@/scene/lib/geometry";
import { onFrame } from "@/store/live";
import { useFlight } from "@/store/useFlight";
import { PlaneIllustration } from "@/components/ui/Illustrations";

const css = (o: Record<string, string | number>) => o as CSSProperties;

function Runway({ dashes = 8, top = "0" }: { dashes?: number; top?: string }) {
  return (
    <div className="piste" style={{ top, bottom: 0 }} aria-hidden="true">
      <i className="piste-bord" style={{ left: 0 }} />
      <i className="piste-bord" style={{ right: 0 }} />
      {Array.from({ length: dashes }, (_, i) => (
        <i key={i} className="axe" style={{ top: `${((i + 0.3) / dashes) * 100}%`, height: `${52 / dashes}%` }} />
      ))}
    </div>
  );
}

const Comb = ({ top }: { top: string }) => (
  <div className="peignes" style={{ top }}>{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
);

/** 3. L'atterrissage : la terre qu'on découvre sous les nuages, c'est la page. */
export function Landing() {
  return (
    <section id="atterrissage" className="sol atterrissage" aria-label="L’atterrissage">
      <Runway dashes={7} />
      <h2 className="titre"><span>Bienvenue</span><span>ailleurs.</span></h2>
    </section>
  );
}

/** Le souffle des réacteurs, pour un élément léger posé au sol. */
function useBlow(refs: React.RefObject<HTMLElement | null>[], reach = 1) {
  useEffect(() => {
    const boxes = refs.map(() => ({ x: 0, y: 0, v: 0, t: 0 }));
    let width = 0;
    let total = 0;
    return onFrame((s, L, y, dt) => {
      if (L.vw !== width || L.total !== total) {
        width = L.vw;
        total = L.total;
        refs.forEach((r, i) => {
          if (!r.current) return;
          let e: HTMLElement | null = r.current;
          let ox = r.current.offsetWidth / 2, oy = r.current.offsetHeight / 2;
          while (e) { ox += e.offsetLeft; oy += e.offsetTop; e = e.offsetParent as HTMLElement | null; }
          boxes[i].x = ox;
          boxes[i].y = oy;
        });
      }
      if (s.phase !== "taxi") return;
      // queue de l'avion, en pixels de page
      const px = L.vw / 2 + s.pos.x * L.k - Math.sin(s.yaw) * 15 * L.k;
      const py = y + L.ch / 2 + s.pos.z * L.k - Math.cos(s.yaw) * 15 * L.k;
      refs.forEach((r, i) => {
        const b = boxes[i];
        if (!r.current) return;
        const dx = b.x - px;
        const dy = b.y - py;
        const back = -(dx * Math.sin(s.yaw) + dy * Math.cos(s.yaw)) / L.k; // m derrière
        const side = Math.abs(dx * Math.cos(s.yaw) - dy * Math.sin(s.yaw)) / L.k;
        const w = smooth(-9, 4, back) * (1 - smooth(16 * reach, 46 * reach, back)) * (1 - smooth(9 * reach, 26 * reach, side));
        const flutter = w > 0.02 ? 1 + 0.16 * Math.sin(performance.now() * 0.013 + i * 2) : 1;
        b.t = w * flutter;
        b.v += (b.t - b.v) * (1 - Math.exp(-dt * 7));
        if (Math.abs(b.t - b.v) > 0.0005 || b.v > 0.001) r.current.style.setProperty("--blow", b.v.toFixed(3));
      });
    });
    // les refs sont stables
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

const LEAVES = [
  { x: 58, y: 18, r: 20, dx: 54, dy: -46 }, { x: 66, y: 30, r: 140, dx: 88, dy: -20 }, { x: 52, y: 38, r: 80, dx: 40, dy: 52 },
  { x: 61, y: 44, r: 210, dx: 96, dy: 34 }, { x: 47, y: 26, r: 300, dx: -46, dy: -40 },
];

function Leaf({ l }: { l: (typeof LEAVES)[number] }) {
  const r = useRef<HTMLElement>(null);
  useBlow([r], 1.25);
  return <i ref={r} className="feuille" aria-hidden="true" style={css({ left: `${l.x}%`, top: `${l.y}svh`, "--r": `${l.r}deg`, "--dx": `${l.dx}px`, "--dy": `${l.dy}px` })} />;
}

const WISHES = ["Voir la mer au réveil", "Marcher sans horaire", "Goûter à tout"];

function Tag() {
  const el = useRef<HTMLUListElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useBlow([box]);
  useEffect(
    () =>
      onFrame((_, L, y) => {
        if (!el.current) return;
        const p = clamp((y - (L.stops[0] - L.vh * 0.42)) / (L.vh * 0.5));
        [...el.current.children].forEach((c, i) => (c as HTMLElement).style.setProperty("--t", String(smooth(i * 0.28, i * 0.28 + 0.4, p))));
      }),
    [],
  );
  return (
    <div className="demo">
      <div ref={box} className="etiquette">
        <ul ref={el} aria-label="Trois envies, par exemple">
          {WISHES.map((w) => <li key={w}><span>{w}</span></li>)}
        </ul>
      </div>
    </div>
  );
}

const ROUTE = "M8 138 C 40 138 48 92 84 92 S 132 150 176 128 S 214 34 262 44 S 306 100 352 70";
const POINTS = [[8, 138], [84, 92], [176, 128], [262, 44], [352, 70]] as const;

function Itinerary() {
  const path = useRef<SVGPathElement>(null);
  const dots = useRef<SVGGElement>(null);
  useEffect(
    () =>
      onFrame((_, L, y) => {
        const p = smooth(0, 1, (y - (L.stops[1] - L.vh * 0.44)) / (L.vh * 0.56));
        if (path.current) path.current.style.strokeDashoffset = String(1 - p);
        if (dots.current) [...dots.current.children].forEach((c, i) => ((c as SVGElement).style.opacity = String(smooth(i * 0.235 - 0.02, i * 0.235 + 0.05, p))));
      }),
    [],
  );
  return (
    <div className="demo">
      <svg viewBox="0 0 360 160" width="100%" style={{ maxWidth: 420, overflow: "visible", display: "block" }} role="img" aria-label="Un itinéraire se dessine, étape après étape">
        <path d={ROUTE} fill="none" stroke="var(--craie)" strokeWidth="13" strokeLinecap="round" />
        <path ref={path} d={ROUTE} pathLength={1} strokeDasharray="1" strokeDashoffset="0" fill="none" stroke="var(--sapin)" strokeWidth="3" strokeLinecap="round" />
        <g ref={dots}>
          {POINTS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === 0 || i === 4 ? 9 : 7} fill="var(--celadon)" stroke="var(--sapin)" strokeWidth="3" />)}
        </g>
      </svg>
    </div>
  );
}

/** Des balises de part et d'autre du chemin, allumées au passage de l'avion. */
function Beacons() {
  const box = useRef<HTMLDivElement>(null);
  const n = 7;
  useEffect(
    () =>
      onFrame((_, L, y) => {
        if (!box.current) return;
        const p = (y - (L.stops[2] - L.vh * 0.46)) / (L.vh * 0.5);
        [...box.current.children].forEach((c, i) => (c as HTMLElement).style.setProperty("--on", String(smooth(0, 0.1, p - Math.floor(i / 2) / n))));
      }),
    [],
  );
  return (
    <div ref={box} aria-hidden="true">
      {Array.from({ length: n * 2 }, (_, i) => (
        <i key={i} className="balise" style={{ left: i % 2 ? "112%" : "-12%", "--p": Math.floor(i / 2) / (n - 1) } as React.CSSProperties} />
      ))}
    </div>
  );
}

/** 4. Le roulage : trois arrêts de lecture, l'avion passe entre les textes. */
export function Facon() {
  const gl = useFlight((s) => s.gl);
  const stand = (extra?: React.ReactNode) => (
    <div className="place" data-place>
      {extra}
      {gl === "none" && <PlaneIllustration />}
    </div>
  );
  return (
    <section id="notre-facon" className="sol" aria-labelledby="facon-titre">
      {LEAVES.map((l, i) => <Leaf key={i} l={l} />)}
      <div className="facon-tete">
        <h2 id="facon-titre" className="titre"><span>On s’occupe du trajet.</span><span>Vous, du voyage.</span></h2>
      </div>
      <article className="arret" data-cote="gauche">
        <div className="arret-texte">
          <h3 className="sous-titre">On vous écoute.</h3>
          <p className="texte">Un conseiller, un seul, du premier appel au retour.</p>
          <Tag />
        </div>
        {stand()}
      </article>
      <article className="arret" data-cote="droite">
        <div className="arret-texte">
          <h3 className="sous-titre">On dessine.</h3>
          <p className="texte">Un itinéraire à votre rythme, ajusté autant de fois que nécessaire.</p>
          <Itinerary />
        </div>
        {stand()}
      </article>
      <article className="arret" data-cote="gauche">
        <div className="arret-texte">
          <h3 className="sous-titre">On veille.</h3>
          <p className="texte">Avant, pendant, après. Quelqu’un répond.</p>
        </div>
        {stand(<Beacons />)}
      </article>
      <div className="stationnement">
        <div className="place" data-place>
          <i className="point-arret" style={{ bottom: "-1.5%", left: "26%", right: "26%" }} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

/** 6. Le décollage : la piste occupe toute la hauteur, les feux s'allument un par un. */
export function Takeoff() {
  const band = useRef<HTMLDivElement>(null);
  const lights = useRef<HTMLDivElement>(null);
  const n = 26;
  useEffect(
    () =>
      onFrame((_, L, y) => {
        if (y < L.takeoff - L.vh * 1.2 || y > L.trip) return;
        if (band.current) band.current.style.transform = `translate3d(0, ${-runwayExtra(L, y)}px, 0)`;
        if (lights.current) {
          const p = (y - (L.takeoff - L.vh * 0.62)) / (L.vh * 0.62);
          [...lights.current.children].forEach((c, i) => (c as HTMLElement).style.setProperty("--on", String(smooth(0, 0.06, p - Math.floor(i / 2) / n))));
        }
      }),
    [],
  );
  return (
    <section id="decollage" className="sol decollage" aria-label="Le décollage">
      <div ref={band} className="decollage-defile">
        <Runway dashes={15} top="12svh" />
        <div className="piste" style={{ top: "12svh", height: "calc(var(--envergure) * 0.42)" }} aria-hidden="true"><Comb top="24px" /></div>
        <div ref={lights} className="piste" style={{ top: "12svh", bottom: 0 }} aria-hidden="true">
          {Array.from({ length: n * 2 }, (_, i) => (
            <i key={i} className="feu" style={{ left: i % 2 ? "calc(100% + 16px)" : "-16px", top: `${(Math.floor(i / 2) / n) * 100}%` }} />
          ))}
        </div>
        <h2 className="titre"><span>Et maintenant,</span><span>on part.</span></h2>
      </div>
    </section>
  );
}
