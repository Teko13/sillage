import * as THREE from "three";
import { GROUND_Y, SEAT_WINDOW, type PlaneState } from "./airframe";
import { clamp, lerp, pchip, smooth, smoother } from "./geometry";
import { TaxiPath, type Pt } from "./taxi-path";

/* ------------------------------------------------------------------ */
/* Mise en page mesurée                                                */
/* ------------------------------------------------------------------ */

export type Layout = {
  vw: number;
  vh: number; // hauteur stable (svh)
  ch: number; // hauteur réelle du canvas
  mobile: boolean;
  /** pixels de page par mètre, au sol */
  k: number;
  /** hauteur de la caméra verticale au-dessus du sol, m */
  camH: number;
  land: number;
  facon: number;
  dest: number;
  takeoff: number;
  trip: number;
  footer: number;
  total: number;
  path: TaxiPath;
  touch: number; // scroll du toucher des roues
  segs: Seg[];
  stops: number[]; // scroll du milieu de chaque arrêt de lecture
};

type Seg = { y0: number; y1: number; s0: number; s1: number; kind: "line" | "hold" | "move" | "in" | "out" };

export const PAGE_FOV = 28;
const HERO_FOV = 50;
const TAN_PAGE = Math.tan((PAGE_FOV * Math.PI) / 360);
const TAN_HERO = Math.tan((HERO_FOV * Math.PI) / 360);
/** Encombrement du hublot, cadre compris (m). */
export const WINDOW_UNIT = { w: 0.46, h: 0.62 };

export const F_IN = 0.57; // l'avion arrive à l'arrêt au bas de sa plage
export const F_OUT = 0.39; // et repart en haut de sa plage

export function planeScale(vw: number, vh: number, mobile: boolean) {
  return (mobile ? vw * 0.65 : Math.min(vw * 0.3, vh * 0.5)) / 30;
}

export type RawLayout = Pick<Layout, "vw" | "vh" | "ch" | "mobile" | "land" | "facon" | "dest" | "takeoff" | "trip" | "footer" | "total"> & {
  stands: Pt[]; // centre des emplacements d'arrêt, dans l'ordre, dernier = stationnement
  runwayX: number;
};

export function buildLayout(r: RawLayout): Layout {
  const k = planeScale(r.vw, r.vh, r.mobile);
  const camH = r.ch / k / 2 / TAN_PAGE;
  const cx = r.vw / 2;
  const nose = 11.4 * k;
  const pts: Pt[] = [
    { x: cx, y: r.land - r.vh },
    { x: cx, y: r.facon - r.vh * 0.04 },
    ...r.stands.map((s) => ({ x: s.x, y: s.y + nose })),
    { x: r.runwayX, y: r.takeoff + r.vh * 0.2 },
    { x: r.runwayX, y: r.trip + r.vh },
  ];
  const path = new TaxiPath(pts, k);
  const vh = r.vh;
  const touch = r.land + vh * 0.52;
  const sc = (y: number) => path.sAtCenterY(y);
  const segs: Seg[] = [];
  const s0 = sc(touch + 0.44 * vh);
  segs.push({ y0: -Infinity, y1: touch, s0, s1: s0, kind: "line" });
  let py = touch;
  let ps = s0;
  const stops: number[] = [];
  r.stands.forEach((s, i) => {
    const st = sc(s.y);
    const arr = Math.max(py + 40, s.y - F_IN * vh);
    const dep = Math.max(arr + 10, s.y - F_OUT * vh);
    segs.push({ y0: py, y1: arr, s0: ps, s1: st, kind: i === 0 ? "in" : "move" });
    segs.push({ y0: arr, y1: dep, s0: st, s1: st, kind: "hold" });
    stops.push((arr + dep) / 2);
    py = dep;
    ps = st;
  });
  const yr = r.takeoff - vh * 0.12;
  const sr = sc(yr + 0.42 * vh);
  segs.push({ y0: py, y1: yr, s0: ps, s1: sr, kind: "out" });
  segs.push({ y0: yr, y1: Infinity, s0: sr, s1: sr, kind: "line" });
  return { ...r, k, camH, path, touch, segs, stops };
}

const ACC = 0.16;
const trapezoid = (u: number) => {
  const v = 1 / (1 - ACC);
  if (u < ACC) return (v * u * u) / (2 * ACC);
  if (u > 1 - ACC) return 1 - (v * (1 - u) * (1 - u)) / (2 * ACC);
  return v * (u - ACC / 2);
};

/** Longueur parcourue sur la ligne pour une position de défilement. */
export function taxiProgress(L: Layout, y: number) {
  for (const g of L.segs) {
    if (y > g.y1) continue;
    if (g.kind === "hold") return g.s0;
    if (g.kind === "line") return g.y0 === -Infinity ? g.s0 + (y - g.y1) : g.s0 + (y - g.y0);
    const d = g.y1 - g.y0;
    const u = clamp((y - g.y0) / d);
    const D = g.s1 - g.s0;
    if (g.kind === "move") return g.s0 + D * trapezoid(u);
    const u2 = u * u;
    const u3 = u2 * u;
    // Hermite : arrivée (vitesse 1 → 0) ou départ (0 → 1)
    if (g.kind === "in") return g.s0 + D * (3 * u2 - 2 * u3) + d * (u3 - 2 * u2 + u);
    return g.s0 + D * (3 * u2 - 2 * u3) + d * (u3 - u2);
  }
  return 0;
}

/* ------------------------------------------------------------------ */
/* État complet                                                        */
/* ------------------------------------------------------------------ */

export type FlightState = {
  pos: THREE.Vector3; // centre de l'avion
  yaw: number;
  pitch: number; // positif : nez vers le haut
  roll: number;
  alt: number; // hauteur des roues au-dessus de la page
  parts: PlaneState;
  camPos: THREE.Vector3;
  camQuat: THREE.Quaternion;
  fov: number;
  shiftX: number; // décalage optique, en fraction d'écran
  shiftY: number;
  cabin: boolean;
  /** opacité générale du ciel */
  sky: number;
  /** ouverture vers la page, à travers les trous des nuages */
  reveal: number;
  cover: number;
  deck: number; // hauteur de la caméra au-dessus du sommet des nuages
  air: number; // distance parcourue dans l'air, m
  fog: number; // nuages de premier plan
  coast: number; // z (monde) du rivage ; > 1e5 : pas de mer
  time: number; // 0 aube, 1 soir, 2 nuit
  sunMix: number; // 0 : soleil rasant en vol, 1 : soleil de la page
  shadow: number;
  glow: number;
  trail: number;
  trailLoop: number; // 0..1 progression dans la boucle, -1 hors boucle
  trailFar: boolean; // l'avion est reparti vers l'horizon
  puff: number; // px de page depuis le toucher, -1 sinon
  planeVisible: boolean;
  phase: "hero" | "cross" | "land" | "taxi" | "wall" | "takeoff" | "trip" | "night";
};

export const createState = (): FlightState => ({
  pos: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, alt: 0,
  parts: { gear: 0, flaps: 0, spoilers: 0, aileron: 0, elevator: 0, steer: 0, roll: 0, fan: 0, compress: 0 },
  camPos: new THREE.Vector3(), camQuat: new THREE.Quaternion(), fov: HERO_FOV, shiftX: 0, shiftY: 0, cabin: true,
  sky: 1, reveal: 0, cover: 1, deck: 60, air: 0, fog: 0, coast: 1e6, time: 0, sunMix: 0, shadow: 0, glow: 0,
  trail: 0, trailLoop: -1, trailFar: false, puff: -1, planeVisible: true, phase: "hero",
});

/* La traversée : positions et cibles relatives à l'avion. */
type Key = { u: number; p: [number, number, number]; t: [number, number, number]; f: number };
const [WX, WY, WZ] = SEAT_WINDOW;

function crossing(L: Layout) {
  const frac = L.mobile ? 0.5 : 0.78;
  const visH = WINDOW_UNIT.h / frac;
  // sur un écran étroit, la largeur du cadre décide
  const visH2 = Math.max(visH, (WINDOW_UNIT.w / 0.9) * (L.ch / L.vw));
  const dist = visH2 / 2 / TAN_HERO;
  const wall = WX - 0.09;
  const top = L.camH * 0.7;
  const far = L.mobile ? 1.55 : 1;
  const keys: Key[] = [
    { u: 0, p: [wall - dist, WY + 0.05, WZ - dist * 0.055], t: [wall, WY, WZ], f: HERO_FOV },
    { u: 0.1, p: [wall - dist * 0.62, WY + 0.045, WZ - dist * 0.05], t: [wall + 1.2, WY - 0.03, WZ + 0.1], f: HERO_FOV },
    { u: 0.21, p: [wall + 0.02, WY + 0.03, WZ - 0.02], t: [wall + 12, WY - 0.3, WZ + 1.7], f: 50 },
    { u: 0.28, p: [wall + 1.5, WY + 0.32, WZ - 0.35], t: [15, 0.1, -3.4], f: 50 },
    { u: 0.4, p: [9.4, 1.75, -7.6], t: [16.5, 0.6, -2.4], f: 48 },
    { u: 0.52, p: [18.5, 3.6, -8.2], t: [8, 0.6, -0.6], f: 46 },
    { u: 0.66, p: [31 * far, 9.5, 8], t: [0, 0.6, 0], f: 42 },
    { u: 0.8, p: [21 * far, 29 * far, 33 * far], t: [0, 0, 0], f: 37 },
    { u: 0.92, p: [3.2, lerp(29, top, 0.82), 21 * far], t: [0, 0, 0], f: 31 },
    { u: 1, p: [0, top, 0], t: [0, 0, 0], f: PAGE_FOV },
  ];
  const us = keys.map((q) => q.u);
  const comp = (g: (q: Key) => number) => pchip(us, keys.map(g));
  return {
    px: comp((q) => q.p[0]), py: comp((q) => q.p[1]), pz: comp((q) => q.p[2]),
    tx: comp((q) => q.t[0]), ty: comp((q) => q.t[1]), tz: comp((q) => q.t[2]),
    f: comp((q) => q.f),
  };
}
const crossCache = new WeakMap<Layout, ReturnType<typeof crossing>>();

/* La boucle du décollage, vue du dessus : une grande anse, comme un ruban. */
const LOOP_N = 300;
const loopTable = (() => {
  const yaw = pchip([0, 0.1, 0.24, 0.5, 0.7, 0.84, 1], [0, -0.42, -0.5, 1.7, 3.35, 3.72, Math.PI]);
  const x = new Float32Array(LOOP_N + 1);
  const z = new Float32Array(LOOP_N + 1);
  const a = new Float32Array(LOOP_N + 1);
  for (let i = 0; i <= LOOP_N; i++) {
    a[i] = yaw(i / LOOP_N);
    if (i) {
      x[i] = x[i - 1] + Math.sin(a[i]) / LOOP_N;
      z[i] = z[i - 1] + Math.cos(a[i]) / LOOP_N;
    }
  }
  return { x, z, a };
})();
export const LOOP_SIZE = (mobile: boolean) => (mobile ? 0.95 : 1.3);
export function loopSample(u: number, size: number, out: { x: number; z: number; yaw: number }) {
  if (u < 0) { out.x = 0; out.z = u * size; out.yaw = 0; return out; }
  const v = Math.min(u, 1) * LOOP_N;
  const i = Math.min(LOOP_N - 1, Math.floor(v));
  const t = v - i;
  out.x = lerp(loopTable.x[i], loopTable.x[i + 1], t) * size;
  out.z = lerp(loopTable.z[i], loopTable.z[i + 1], t) * size;
  out.yaw = lerp(loopTable.a[i], loopTable.a[i + 1], t);
  if (u > 1) out.z -= (u - 1) * size;
  return out;
}

const V = { a: new THREE.Vector3(), b: new THREE.Vector3(), up: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: { x: 0, y: 0, yaw: 0, steer: 0 }, l: { x: 0, z: 0, yaw: 0 } };
const X_AXIS = new THREE.Vector3(1, 0, 0);
const DOWN = new THREE.Quaternion().setFromAxisAngle(X_AXIS, -Math.PI / 2);

const wheel = -GROUND_Y;

/** Repères de défilement, exposés pour les ancres et les tests. */
export const marks = (L: Layout) => ({
  crossEnd: L.land - 0.42 * L.vh,
  touch: L.touch,
  roll: L.takeoff - 0.1 * L.vh,
  liftoff: L.takeoff + 0.6 * L.vh,
  loop0: L.trip - 0.45 * L.vh,
  loop1: L.trip + 0.45 * L.vh,
  tilt1: L.trip + 0.8 * L.vh,
  night0: L.footer - 1.0 * L.vh,
  night1: L.footer - 0.1 * L.vh,
});

/** Distance supplémentaire défilée par la piste au décollage, en px. */
export function runwayExtra(L: Layout, y: number) {
  const m = marks(L);
  const u = clamp((y - m.roll) / (m.liftoff + 0.5 * L.vh - m.roll));
  return u * u * L.vh * 1.15;
}

/**
 * Fonction pure : une position de défilement donne un état complet.
 * Le défilement arrière, une ancre ou un saut donnent donc toujours le bon état.
 */
export function computeFlight(L: Layout, y: number, o: FlightState): FlightState {
  const m = marks(L);
  const vh = L.vh;
  const P = o.parts;
  const A0 = L.camH * 0.3 - wheel;
  P.aileron = 0; P.elevator = 0; P.steer = 0; P.compress = 0;
  o.shiftX = 0; o.shiftY = 0; o.pitch = 0; o.roll = 0; o.yaw = 0;
  o.coast = 1e6; o.trailLoop = -1; o.trailFar = false; o.puff = -1; o.glow = 0; o.fog = 0; o.cabin = false;
  o.planeVisible = true;
  o.fov = PAGE_FOV;
  o.time = 0;
  o.sunMix = 1;

  // position sur la page, valable pendant toute la partie au sol
  const s = taxiProgress(L, y);
  L.path.sample(s, V.s);
  const gx = (V.s.x - L.vw / 2) / L.k;
  const gz = (V.s.y - y - L.ch / 2) / L.k;
  P.roll = s / L.k;
  P.fan = y * 0.02;

  if (y < m.crossEnd) {
    /* 1 et 2 : le hublot, la traversée */
    const u = clamp(y / m.crossEnd);
    let c = crossCache.get(L);
    if (!c) crossCache.set(L, (c = crossing(L)));
    o.phase = u < 0.02 ? "hero" : "cross";
    o.pos.set(0, A0 + wheel, 0);
    o.alt = A0;
    o.camPos.set(c.px(u), c.py(u), c.pz(u)).add(o.pos);
    V.b.set(c.tx(u), c.ty(u), c.tz(u)).add(o.pos);
    const w = smoother(0.78, 1, u);
    V.up.set(0, 1 - w, -w).normalize();
    V.m.lookAt(o.camPos, V.b, V.up);
    o.camQuat.setFromRotationMatrix(V.m);
    o.fov = c.f(u);
    const h = 1 - smooth(0, 0.16, u);
    o.shiftY = L.mobile ? 0.19 * h : 0;
    o.cabin = u < 0.235;
    o.sky = 1; o.reveal = 0;
    o.cover = 1;
    o.deck = lerp(74, 74 + (o.camPos.y - o.pos.y) * 0.9, 1);
    o.air = u * 1500;
    o.sunMix = smooth(0.7, 1, u) * 0.6;
    o.shadow = 0;
    o.trail = smooth(0.24, 0.4, u);
    P.gear = 0; P.flaps = 0; P.spoilers = 0;
    // un vol confortable : à peine un souffle d'inclinaison
    o.roll = -0.05 * smooth(0.3, 0.55, u) * (1 - smooth(0.6, 0.92, u));
    P.aileron = -0.3 * smooth(0.3, 0.42, u) * (1 - smooth(0.42, 0.55, u));
    return o;
  }

  // caméra verticale de la page
  o.camPos.set(0, L.camH, 0);
  o.camQuat.copy(DOWN);
  o.sky = 0; o.reveal = 1; o.cover = 0; o.deck = 100; o.air = 1500; o.trail = 0; o.shadow = 1;

  if (y < m.touch) {
    /* 3 : l'atterrissage sur la page */
    const v = clamp((y - m.crossEnd) / (m.touch - m.crossEnd));
    o.phase = "land";
    const a = Math.pow(1 - v, 1.45) * A0;
    o.alt = a;
    const blend = smooth(0, 0.75, v);
    o.pos.set(lerp(0, gx, blend), a + wheel, lerp(0, gz, blend));
    o.pitch = 0.05 * smooth(0.35, 0.85, v);
    o.sky = 1;
    o.cover = 1 - 0.5 * clamp((v - 0.2) / 0.72);
    o.reveal = smooth(0.2, 0.36, v);
    if (v > 0.92) o.sky = 0;
    o.deck = lerp(74 + L.camH * 0.63, 84, smooth(0, 0.6, v));
    o.air = 1500 + (y - m.crossEnd) / L.k;
    o.fog = 0.8 * smooth(0.04, 0.28, v) * (1 - smooth(0.34, 0.74, v));
    o.sunMix = lerp(0.6, 1, smooth(0.2, 0.6, v));
    o.shadow = smooth(0.42, 0.66, v);
    o.trail = 1 - smooth(0.1, 0.4, v);
    P.gear = smoother(0.12, 0.5, v);
    P.flaps = smoother(0.18, 0.62, v);
    P.spoilers = 0;
    o.glow = smooth(0.7, 1, v);
    return o;
  }

  o.alt = 0;
  o.pos.set(gx, wheel, gz);
  o.yaw = V.s.yaw;
  P.steer = V.s.steer;
  P.gear = 1;
  o.glow = 1;

  if (y < m.roll) {
    /* 4 et 5 : le roulage, puis le passage sous la paroi des destinations */
    o.phase = y > L.dest - vh * 0.1 ? "wall" : "taxi";
    const d = y - m.touch;
    o.puff = d < vh * 0.7 ? d : -1;
    P.spoilers = smooth(0, vh * 0.05, d) * (1 - smooth(vh * 0.55, vh * 0.85, d));
    P.flaps = 1 - smoother(vh * 0.5, vh * 1.1, d);
    P.compress = 0.12 * smooth(0, vh * 0.04, d) * (1 - smooth(vh * 0.04, vh * 0.2, d)) + 0.03;
    o.pitch = 0.05 * (1 - smooth(0, vh * 0.16, d));
    // la caméra s'incline de 12° autour de l'avion à chaque arrêt de lecture
    let tilt = 0;
    for (let i = 0; i < L.stops.length - 1; i++) tilt = Math.max(tilt, 1 - smooth(vh * 0.09, vh * 0.34, Math.abs(y - L.stops[i])));
    if (tilt > 0) orbit(o, gx, gz, tilt * 0.21);
    o.planeVisible = !(y > L.dest - 2 && y < L.takeoff - L.ch + 2);
    const near = smooth(L.takeoff - vh * 0.6, L.takeoff - vh * 0.15, y);
    P.flaps = Math.max(P.flaps, 0.55 * near);
    return o;
  }

  /* 6 : le décollage */
  const extra = runwayExtra(L, y);
  P.roll = (s + extra) / L.k;
  P.flaps = 0.55;
  const rot = smoother(m.liftoff - vh * 0.24, m.liftoff + vh * 0.12, y);
  const up = clamp((y - m.liftoff) / (m.loop0 - m.liftoff));
  const climb = Math.pow(smooth(0, 1, up), 1.25);
  o.phase = "takeoff";
  o.alt = climb * A0 * 1.25;
  o.pitch = rot * 0.2 * (1 - 0.7 * smooth(0.7, 1, up));
  P.elevator = 0.8 * smooth(m.liftoff - vh * 0.3, m.liftoff - vh * 0.12, y) * (1 - smooth(m.liftoff, m.liftoff + vh * 0.2, y));
  P.gear = 1 - smoother(0.16, 0.5, up);
  P.flaps = 0.55 * (1 - smooth(0.4, 0.85, up));
  o.yaw = 0;
  P.steer = 0;
  o.pos.set(gx * (1 - smooth(m.roll, m.roll + vh * 0.3, y)), o.alt + wheel, gz);
  // l'avion pivote autour du train principal quand le nez se lève
  o.pos.y += Math.sin(o.pitch) * 1.15 * (1 - clamp(up * 3));
  o.shadow = 1 - smooth(0.45, 0.85, up);
  o.glow = 1 - clamp(up * 4);
  o.air = 3000 + (y - m.liftoff) / L.k;
  o.trail = smooth(0.35, 0.8, up);

  const seaIn = smooth(0.06, 0.62, up);
  if (up > 0.02) {
    const H = L.ch / L.k;
    o.coast = lerp(H * 0.72, -H * 0.85, seaIn);
    o.sky = 1;
    o.reveal = up < 0.66 ? 1 : 0;
  }
  o.cover = smooth(0.4, 1, up) * 0.96;
  o.deck = lerp(60, 74 + L.camH * 0.5, smooth(0.3, 1, up));
  o.time = smooth(0.25, 1.0, up);
  o.fog = 0.62 * smooth(0.42, 0.66, up) * (1 - smooth(0.7, 0.98, up));
  if (y < m.loop0) return o;

  /* La boucle, puis l'horizon du soir */
  o.phase = "trip";
  o.reveal = 0;
  o.coast = 1e6;
  o.sky = 1;
  const size = (L.ch / L.k) * LOOP_SIZE(L.mobile);
  const lu = (y - m.loop0) / (m.loop1 - m.loop0);
  const lt = lu < 1 ? lu * (0.35 + 0.65 * smooth(0, 0.6, lu)) : lu;
  o.trailLoop = lt;
  loopSample(lt, size, V.l);
  const z0 = lerp(gz, -L.ch / L.k * 0.3, smooth(0, 0.5, lu));
  o.pos.x = V.l.x;
  o.pos.z = V.l.z + z0;
  o.yaw = V.l.yaw;
  o.pitch = 0.06;
  const e = 0.012;
  loopSample(lt + e, size, V.l);
  o.roll = clamp((o.yaw - V.l.yaw) * 7, -0.62, 0.62) * smooth(0, 0.12, lu);
  P.aileron = clamp(o.roll, -1, 1) * 0.4;
  // la caméra relève le regard vers l'horizon
  const tl = smoother(m.loop0 + (m.loop1 - m.loop0) * 0.7, m.tilt1, y);
  const night = smooth(m.night0, m.night1, y);
  const ang = lerp(-Math.PI / 2, lerp(L.mobile ? -0.05 : -0.035, L.mobile ? 0.085 : 0.07, smoother(0, 1, night)), tl);
  o.camQuat.copy(V.q.setFromAxisAngle(X_AXIS, ang));
  o.camPos.y = L.camH;
  o.deck = lerp(74 + L.camH * 0.5, 96, tl);
  o.cover = 0.96;
  // l'avion s'éloigne vers le couchant, au-dessus de l'horizon
  if (tl > 0) {
    const aspect = L.vw / L.ch;
    const zf = -lerp(120, 640, smooth(0, 1, tl));
    const reach = Math.abs(zf) * TAN_PAGE;
    o.pos.x = lerp(o.pos.x, reach * aspect * (L.mobile ? 0.36 : 0.52), tl);
    o.pos.y = lerp(o.pos.y, L.camH + reach * (L.mobile ? 0.62 : 0.52), tl);
    o.pos.z = lerp(o.pos.z, zf, tl * tl);
    o.yaw = lerp(o.yaw, Math.PI + 0.5, tl);
    o.pitch = lerp(0.06, 0.07, tl);
    o.roll *= 1 - tl;
  }
  o.air = 3000 + (m.loop0 - m.liftoff) / L.k + lt * 60;
  o.trail = 1 - smooth(0.3, 0.52, tl) + 0.9 * smooth(0.72, 1, tl);
  o.trailFar = tl > 0.56;
  o.shadow = 0;
  o.glow = 0;
  P.gear = 0; P.flaps = 0;
  o.time = 1 + night;
  if (night > 0) o.phase = "night";
  if (night > 0) o.pos.z -= night * 2600;
  o.trail *= 1 - smooth(0.1, 0.6, night);
  o.planeVisible = night < 0.7;
  return o;
}

/** Fait tourner la caméra autour du point posé de l'avion : il ne quitte pas sa place à l'écran. */
function orbit(o: FlightState, x: number, z: number, a: number) {
  V.q.setFromAxisAngle(X_AXIS, a);
  V.a.set(o.camPos.x - x, o.camPos.y, o.camPos.z - z).applyQuaternion(V.q);
  o.camPos.set(V.a.x + x, V.a.y, V.a.z + z);
  o.camQuat.premultiply(V.q);
}

/* ------------------------------------------------------------------ */
/* Animations réduites : une image fixe par séquence                   */
/* ------------------------------------------------------------------ */
export function stillScroll(L: Layout, y: number) {
  const m = marks(L);
  const keys = [0, m.crossEnd - 1, L.touch, ...L.stops, m.liftoff + L.vh * 0.35, L.trip + L.vh * 0.9, L.footer];
  let best = keys[0];
  let bd = Infinity;
  for (const q of keys) {
    const d = Math.abs(q - y);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}
