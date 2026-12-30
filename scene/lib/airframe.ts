import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cleanEdges } from "./materials";
import { clamp, gridSurface, lerp, pchip, range, smoothTable, type Vec3 } from "./geometry";

/**
 * L'avion de Sillage : biréacteur original, 32 m de long, 30 m d'envergure.
 * Repère : nez vers +Z, haut vers +Y, aile gauche vers +X. 1 unité = 1 mètre.
 */
export const LENGTH = 32;
export const NOSE_Z = 16;
/** Altitude du sol dans le repère de l'avion quand les roues touchent. */
export const GROUND_Y = -3.72;
export const NOSE_GEAR_Z = 11.4;
export const MAIN_GEAR_Z = -1.15;
export const WHEELBASE = NOSE_GEAR_Z - MAIN_GEAR_Z;
/** Hublot du passager : même position dans la cabine et sur le fuselage. */
export const SEAT_WINDOW: Vec3 = [1.82, 0.45, -5.1];
export const WINDOW_PITCH = 0.62;

const CORAL = "#F2603F";
const SAPIN = "#10312B";

/* ------------------------------------------------------------------ */
/* Fuselage                                                            */
/* ------------------------------------------------------------------ */

const w = (d: number) => Math.sqrt(d);
const D = [0, 0.15, 0.5, 1, 1.6, 2.2, 2.9, 3.8, 5, 6.6, 14, 20, 22, 24.5, 27, 29.5, 31.2, 32];
const TOP = [-0.55, -0.2, 0.06, 0.3, 0.58, 0.97, 1.36, 1.65, 1.83, 1.9, 1.9, 1.9, 1.9, 1.88, 1.8, 1.6, 1.36, 1.12];
const BOT = [-0.55, -0.86, -1.1, -1.3, -1.47, -1.6, -1.7, -1.8, -1.87, -1.9, -1.9, -1.9, -1.76, -1.22, -0.46, 0.25, 0.64, 0.8];
const WID = [0, 0.36, 0.72, 1.02, 1.28, 1.47, 1.63, 1.77, 1.87, 1.9, 1.9, 1.9, 1.86, 1.67, 1.28, 0.76, 0.36, 0.17];
const WS = D.map(w);
const WMAX = w(LENGTH);
const fTop = smoothTable(pchip(WS, TOP), 0, WMAX);
const fBot = smoothTable(pchip(WS, BOT), 0, WMAX);
const fWid = smoothTable(pchip(WS, WID), 0, WMAX);

/** d : distance depuis le nez. a : angle, 0 au sommet, positif vers +X. */
export function fuselagePoint(d: number, a: number, off = 0): Vec3 {
  const s = w(clamp(d, 0, LENGTH));
  const t = fTop(s);
  const b = fBot(s);
  const rx = fWid(s);
  const cy = (t + b) / 2;
  const ry = (t - b) / 2;
  const sa = Math.sin(a);
  const ca = Math.cos(a);
  if (!off) return [rx * sa, cy + ry * ca, NOSE_Z - d];
  const e = 0.02;
  const p1 = fuselagePoint(d + e, a);
  const p0 = fuselagePoint(Math.max(0, d - e), a);
  const q1 = fuselagePoint(d, a + e);
  const q0 = fuselagePoint(d, a - e);
  const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
  const vx = q1[0] - q0[0], vy = q1[1] - q0[1], vz = q1[2] - q0[2];
  let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux;
  const l = Math.hypot(nx, ny, nz) || 1;
  const sgn = nx * sa + ny * ca >= 0 ? 1 : -1;
  nx = (nx / l) * sgn; ny = (ny / l) * sgn; nz = (nz / l) * sgn;
  return [rx * sa + nx * off, cy + ry * ca + ny * off, NOSE_Z - d + nz * off];
}

function patchOnFuselage(corners: [number, number][], off: number, nu = 12, nv = 8, round = 0) {
  // coins : [d, angle] dans l'ordre avant-haut, arrière-haut, arrière-bas, avant-bas
  const map = (u: number, v: number): [number, number] => {
    let x = u * 2 - 1;
    let y = v * 2 - 1;
    if (round) {
      // disque → carré arrondi, pour des coins doux
      const k = round;
      const m = Math.pow(Math.pow(Math.abs(x), k) + Math.pow(Math.abs(y), k), 1 / k) || 1;
      const mx = Math.max(Math.abs(x), Math.abs(y));
      x *= mx / m;
      y *= mx / m;
    }
    const uu = (x + 1) / 2;
    const vv = (y + 1) / 2;
    const [a, b, c, d] = corners;
    return [
      lerp(lerp(a[0], b[0], uu), lerp(d[0], c[0], uu), vv),
      lerp(lerp(a[1], b[1], uu), lerp(d[1], c[1], uu), vv),
    ];
  };
  const g = gridSurface(
    (u, v) => {
      const [d, a] = map(clamp(u), clamp(v));
      return fuselagePoint(d, a, off);
    },
    range(0, 1, nu),
    range(0, 1, nv),
  );
  // normales issues de la surface réelle
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const [d, a] = map(i / nu, j / nv);
      const p = fuselagePoint(d, a);
      const q = fuselagePoint(d, a, 1);
      n.setXYZ(i * (nv + 1) + j, q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    }
  // sens des faces : vers l'extérieur
  const pos = g.attributes.position as THREE.BufferAttribute;
  const ix = g.index!.array as Uint16Array | Uint32Array;
  const mid = Math.floor(ix.length / 6 / 2) * 6;
  const A = new THREE.Vector3().fromBufferAttribute(pos, ix[mid]);
  const B = new THREE.Vector3().fromBufferAttribute(pos, ix[mid + 1]);
  const C = new THREE.Vector3().fromBufferAttribute(pos, ix[mid + 2]);
  const N = new THREE.Vector3().fromBufferAttribute(n, ix[mid]);
  if (B.sub(A).cross(C.sub(A)).dot(N) < 0)
    for (let i = 0; i < ix.length; i += 3) {
      const t = ix[i + 1];
      ix[i + 1] = ix[i + 2];
      ix[i + 2] = t;
    }
  return g;
}

function fuselageTexture(fontFamily: string) {
  const W = 4096;
  const H = 1024;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const X = (d: number) => (d / LENGTH) * W;
  const Y = (a: number) => ((a + Math.PI) / (2 * Math.PI)) * H; // a ∈ [-π, π]
  g.fillStyle = "#F6F4F0";
  g.fillRect(0, 0, W, H);
  // dessous plus froid
  for (const [y0, y1, y2] of [[0, Y(-2.05), Y(-1.85)], [H, Y(2.05), Y(1.85)]]) {
    const gr = g.createLinearGradient(0, y1, 0, y2);
    gr.addColorStop(0, "#D3DAE0");
    gr.addColorStop(1, "rgba(211,218,224,0)");
    g.fillStyle = gr;
    g.fillRect(0, Math.min(y0, y2), W, Math.abs(y2 - y0));
  }
  // empennage corail : la couleur remonte de la dérive sur l'arrière du fuselage
  g.fillStyle = CORAL;
  g.beginPath();
  g.moveTo(X(24.6), Y(0));
  g.bezierCurveTo(X(26.2), Y(0.75), X(28.2), Y(1.55), X(29.6), Y(Math.PI));
  g.lineTo(X(32), Y(Math.PI));
  g.lineTo(X(32), Y(-Math.PI));
  g.lineTo(X(29.6), Y(-Math.PI));
  g.bezierCurveTo(X(28.2), Y(-1.55), X(26.2), Y(-0.75), X(24.6), Y(0));
  g.fill();
  g.strokeStyle = "#FAFAF5";
  g.lineWidth = 9;
  for (const s of [1, -1]) {
    g.beginPath();
    g.moveTo(X(25.35), Y(0));
    g.bezierCurveTo(X(26.95), Y(0.75 * s), X(28.85), Y(1.55 * s), X(30.2), Y(Math.PI * s));
    g.stroke();
  }
  // tôles : joints circonférentiels et longitudinaux, très discrets
  g.strokeStyle = "rgba(38,52,60,.17)";
  g.lineWidth = 1.6;
  for (const d of [2.05, 4.1, 6.3, 9.2, 12, 14.8, 17.6, 20.4, 23, 25.6, 28.3, 30.4]) {
    g.beginPath();
    g.moveTo(X(d), 0);
    g.lineTo(X(d), H);
    g.stroke();
  }
  g.strokeStyle = "rgba(38,52,60,.11)";
  for (const a of [-2.3, -1.72, -0.98, -0.42, 0.42, 0.98, 1.72, 2.3]) {
    g.beginPath();
    g.moveTo(X(3.4), Y(a));
    g.lineTo(X(28.5), Y(a));
    g.stroke();
  }
  // rivets
  g.fillStyle = "rgba(38,52,60,.1)";
  for (const d of [6.3, 9.2, 12, 14.8, 17.6, 20.4, 23])
    for (let a = -2.4; a < 2.4; a += 0.045) {
      g.fillRect(X(d) - 5, Y(a), 1.6, 1.6);
      g.fillRect(X(d) + 5, Y(a), 1.6, 1.6);
    }
  // portes et issues
  g.strokeStyle = "rgba(38,52,60,.42)";
  g.lineWidth = 2.4;
  const door = (d: number, wd: number, a0: number, a1: number) => {
    for (const s of [1, -1]) {
      g.beginPath();
      const y0 = Y(s * a0);
      const y1 = Y(s * a1);
      g.roundRect(X(d), Math.min(y0, y1), X(wd), Math.abs(y1 - y0), 14);
      g.stroke();
    }
  };
  door(4.75, 0.84, 0.92, 1.93);
  door(26.1, 0.8, 0.92, 1.82);
  door(14.62, 0.52, 1.0, 1.52);
  // trappes de visite sur le dessus
  g.lineWidth = 1.6;
  g.strokeStyle = "rgba(38,52,60,.2)";
  g.strokeRect(X(7.4), Y(-0.1), X(0.6), Y(0.1) - Y(-0.1));
  g.strokeRect(X(21.3), Y(-0.09), X(0.7), Y(0.09) - Y(-0.09));
  // nom de la compagnie imaginaire, sur les flancs
  g.fillStyle = SAPIN;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `400 84px ${fontFamily}`;
  // côté +X : le nez est à droite de l'observateur, le texte se lit de l'arrière vers le nez
  const name = "sillage";
  const place = (a: number, flip: boolean) => {
    g.save();
    g.translate(X(10.1), Y(a));
    if (flip) g.rotate(Math.PI);
    g.scale(1.45, 1.0);
    g.letterSpacing = "2px";
    g.fillText(name, 0, 0);
    g.restore();
  };
  place(0.84, false);
  place(-0.84, true);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ------------------------------------------------------------------ */
/* Voilures : aile, empennages, volets                                 */
/* ------------------------------------------------------------------ */

type Station = { p: Vec3; chord: number; tc: number; cant: number; camber?: number };
type Spine = (l: number) => Station;

/** Profil : c de 0 (bord d'attaque) à 1, dessus ou dessous. */
function airfoil(c: number, upper: boolean, tc: number, camber: number) {
  const x = clamp(c);
  const yt = 5 * tc * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const p = 0.42;
  const yc = x < p ? (camber / (p * p)) * (2 * p * x - x * x) : (camber / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x);
  return yc + (upper ? yt : -yt) + (upper ? 0.0009 : -0.0009);
}

function wingPoint(spine: Spine, l: number, c: number, upper: boolean, side: number, vertical = false): Vec3 {
  const s = spine(l);
  const h = airfoil(c, upper, s.tc, s.camber ?? 0) * s.chord;
  const z = s.p[2] - c * s.chord;
  if (vertical) return [h, s.p[1], z];
  return [(s.p[0] - Math.sin(s.cant) * h) * side, s.p[1] + Math.cos(s.cant) * h, z];
}

/** Pièce fermée de voilure, entre deux envergures et deux cordes. */
function wingPiece(
  spine: Spine, l0: number, l1: number, c0: number, c1: number, side: number,
  o: { nl?: number; nc?: number; vertical?: boolean; uv?: (l: number, c: number) => [number, number] } = {},
) {
  const nl = o.nl ?? 24;
  const nc = o.nc ?? 22;
  const loop: { c: number; up: boolean }[] = [];
  const cs = range(0, 1, nc).map((t) => (c0 === 0 ? c0 + (c1 - c0) * t * t : c0 + (c1 - c0) * t));
  for (let i = nc; i >= 0; i--) loop.push({ c: cs[i], up: true });
  for (let i = c0 === 0 ? 1 : 0; i <= nc; i++) loop.push({ c: cs[i], up: false });
  const m = loop.length;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const ls = range(l0, l1, nl);
  for (const l of ls)
    for (const q of loop) {
      pos.push(...wingPoint(spine, l, q.c, q.up, side, o.vertical));
      uvs.push(...(o.uv ? o.uv(l, q.c) : ([0, 0] as [number, number])));
    }
  const quad = (a: number, b: number, c: number, d: number) => {
    if (side > 0) idx.push(a, b, c, a, c, d);
    else idx.push(a, c, b, a, d, c);
  };
  for (let i = 0; i < nl; i++)
    for (let j = 0; j < m; j++) {
      const j2 = (j + 1) % m;
      quad(i * m + j, i * m + j2, (i + 1) * m + j2, (i + 1) * m + j);
    }
  // flancs
  const half = Math.floor(m / 2);
  for (const [row, dir] of [[0, 1], [nl, -1]] as const)
    for (let j = 0; j < half; j++) {
      const a = row * m + j;
      const b = row * m + j + 1;
      const c = row * m + (m - 2 - j);
      const d = row * m + (m - 1 - j);
      if (dir > 0) quad(a, d, c, b);
      else quad(a, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  // orientation sûre : volume signé positif
  if (signedVolume(g) < 0) {
    const a = g.index!.array;
    for (let i = 0; i < a.length; i += 3) {
      const t = a[i + 1];
      a[i + 1] = a[i + 2];
      a[i + 2] = t;
    }
  }
  return toCreasedNormals(g, 0.62);
}

function signedVolume(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  const ix = g.index!;
  let v = 0;
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
    v +=
      p.getX(a) * (p.getY(b) * p.getZ(c) - p.getZ(b) * p.getY(c)) -
      p.getY(a) * (p.getX(b) * p.getZ(c) - p.getZ(b) * p.getX(c)) +
      p.getZ(a) * (p.getX(b) * p.getY(c) - p.getY(b) * p.getX(c));
  }
  return v;
}

const DIH = 0.072;
const ROOT_Y = -1.12;
const L_BEND = 13.35;
const R_BEND = 1.25;
const CANT = 1.22;
const L_ARC = R_BEND * CANT;
export const WING_SPAN_L = L_BEND + L_ARC + 0.95;
const chordAt = smoothTable(
  pchip([0, 1.7, 5.6, 13.35, 14.9, WING_SPAN_L], [7.0, 6.35, 4.35, 1.95, 1.3, 0.62]), 0, WING_SPAN_L, 400, 60,
);
const sweepZ = smoothTable(
  pchip([0, 1.7, 13.35, 14.9, WING_SPAN_L], [5.05, 4.2, -1.95, -3.05, -4.05]), 0, WING_SPAN_L, 400, 60,
);

export const wingSpine: Spine = (l) => {
  let x: number, y: number, cant: number;
  if (l <= L_BEND) {
    x = l;
    y = ROOT_Y + l * DIH;
    cant = DIH;
  } else {
    const a = Math.min(CANT, (l - L_BEND) / R_BEND);
    const y0 = ROOT_Y + L_BEND * DIH;
    x = L_BEND + R_BEND * Math.sin(a);
    y = y0 + R_BEND * (1 - Math.cos(a));
    cant = DIH + a;
    const rest = l - L_BEND - L_ARC;
    if (rest > 0) {
      x += rest * Math.cos(CANT);
      y += rest * Math.sin(CANT);
    }
  }
  return {
    p: [x, y, sweepZ(l)],
    chord: chordAt(l),
    tc: lerp(0.135, 0.095, clamp(l / 13)),
    cant,
    camber: 0.014 * (1 - clamp((l - 12.5) / 2)),
  };
};

const stabSpine: Spine = (l) => ({
  p: [l, 0.98 + l * 0.095, -11.0 - l * 0.62],
  chord: lerp(3.35, 1.35, l / 5.5),
  tc: 0.095,
  cant: 0.095,
});
const finSpine: Spine = (l) => ({
  p: [0, 1.35 + l, -9.0 - l * 0.8 + 1.5 * Math.exp(-l * 1.5)],
  chord: lerp(5.4, 2.15, l / 6.1) + 1.5 * Math.exp(-l * 1.5),
  tc: 0.1,
  cant: 0,
});

function wingTexture() {
  const W = 2048, H = 1024;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const X = (l: number) => (l / WING_SPAN_L) * W;
  const Y = (k: number) => k * H;
  g.fillStyle = "#EEEFEE";
  g.fillRect(0, 0, W, H);
  // caisson de voilure, légèrement plus gris comme une aile réelle
  g.fillStyle = "#E1E5E6";
  g.fillRect(X(1.9), Y(0.13), X(11.3), Y(0.42));
  g.strokeStyle = "rgba(38,52,60,.3)";
  g.lineWidth = 2;
  for (const k of [0.13, 0.55]) {
    g.beginPath(); g.moveTo(X(1.8), Y(k)); g.lineTo(X(13.6), Y(k)); g.stroke();
  }
  g.strokeStyle = "rgba(38,52,60,.16)";
  g.beginPath(); g.moveTo(X(1.8), Y(0.35)); g.lineTo(X(13.3), Y(0.35)); g.stroke();
  for (let l = 2.7; l < 13.5; l += 1.08) {
    g.beginPath(); g.moveTo(X(l), Y(0.05)); g.lineTo(X(l), Y(0.55)); g.stroke();
  }
  // trappes ovales
  g.strokeStyle = "rgba(38,52,60,.2)";
  for (let l = 3.2; l < 13; l += 1.08) {
    g.beginPath(); g.ellipse(X(l), Y(0.45), 15, 24, 0, 0, 7); g.stroke();
  }
  // cheminement autorisé, au-dessus de l'emplanture
  g.strokeStyle = "rgba(16,49,43,.4)";
  g.lineWidth = 3;
  g.strokeRect(X(2.0), Y(0.2), X(2.6), Y(0.31));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  return t;
}

function finTexture() {
  const W = 512, H = 512;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = CORAL;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "#FAFAF5";
  g.lineWidth = 17;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(-10, 120);
  g.bezierCurveTo(150, 190, 330, 210, 530, 120);
  g.stroke();
  g.strokeStyle = "rgba(60,20,10,.35)";
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(20, 356); g.lineTo(490, 356); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  return t;
}

/* ------------------------------------------------------------------ */
/* Assemblage                                                          */
/* ------------------------------------------------------------------ */

export type PlaneState = {
  gear: number; // 1 = train sorti
  flaps: number; // 0..1
  spoilers: number; // 0..1
  aileron: number; // -1..1
  elevator: number; // -1..1
  steer: number; // rad
  roll: number; // distance parcourue par les roues, m
  fan: number; // angle cumulé des soufflantes
  compress: number; // enfoncement des amortisseurs, m
};

type Hinged = { group: THREE.Group; axis: THREE.Vector3; kind: "flap" | "aileron" | "spoiler" | "elevator" | "rudder"; side: number; back: THREE.Vector3 };

export type LightSprite = { pos: THREE.Vector3; color: THREE.Color; size: number; kind: "nav" | "strobe" | "beacon" };

export class Airplane {
  readonly group = new THREE.Group();
  readonly lights: LightSprite[] = [];
  readonly materials: Record<string, THREE.Material>;
  private hinged: Hinged[] = [];
  private fans: THREE.Object3D[] = [];
  private noseLeg = new THREE.Group();
  private noseSteer = new THREE.Group();
  private mainLegs: { g: THREE.Group; side: number }[] = [];
  private wheels: { o: THREE.Object3D; r: number }[] = [];
  private q = new THREE.Quaternion();

  constructor(fontFamily = "system-ui, sans-serif", detail = 1) {
    const paintBase = {
      roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.09, envMapIntensity: 1,
    };
    const m = (this.materials = {
      body: new THREE.MeshPhysicalMaterial({ ...paintBase, map: fuselageTexture(fontFamily) }),
      wing: new THREE.MeshPhysicalMaterial({ ...paintBase, map: wingTexture(), clearcoat: 0.8 }),
      white: new THREE.MeshPhysicalMaterial({ ...paintBase, color: "#F3F1ED" }),
      fin: new THREE.MeshPhysicalMaterial({ ...paintBase, map: finTexture() }),
      coral: new THREE.MeshPhysicalMaterial({ ...paintBase, color: CORAL }),
      flap: new THREE.MeshPhysicalMaterial({ ...paintBase, color: "#E6E8E8", clearcoat: 0.6 }),
      metal: new THREE.MeshStandardMaterial({ color: "#C6CACC", metalness: 1, roughness: 0.24, envMapIntensity: 1.1 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: "#6B6660", metalness: 0.9, roughness: 0.42 }),
      dark: new THREE.MeshStandardMaterial({ color: "#1B2024", metalness: 0.2, roughness: 0.6 }),
      rubber: new THREE.MeshStandardMaterial({ color: "#23272A", roughness: 0.85 }),
      glass: new THREE.MeshPhysicalMaterial({ color: "#0E1A21", roughness: 0.08, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.6 }),
      trim: new THREE.MeshStandardMaterial({ color: "#A9B2B6", metalness: 0.6, roughness: 0.4 }),
      blade: new THREE.MeshStandardMaterial({ color: "#4A5258", metalness: 0.85, roughness: 0.32, side: THREE.DoubleSide }),
      seam: new THREE.MeshStandardMaterial({ color: "#5C666B", roughness: 0.8 }),
    });
    const add = (g: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = this.group) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    /* fuselage */
    const nd = Math.round(190 * detail);
    const na = Math.round(112 * detail);
    const ds = range(0, 1, nd).map((t) => {
      // stations resserrées au nez et en queue
      const k = t < 0.3 ? 6.8 * Math.pow(t / 0.3, 2) : 6.8 + ((t - 0.3) / 0.7) * (LENGTH - 6.8);
      return Math.max(k, 1e-5);
    });
    add(
      gridSurface((d, a) => fuselagePoint(d, a), ds, range(-Math.PI, Math.PI, na), {
        flip: false,
        uv: (d, a) => [d / LENGTH, (a + Math.PI) / (2 * Math.PI)],
      }),
      m.body,
    );
    fixOutward(this.group.children[0] as THREE.Mesh);
    // carénage d'emplanture sous le ventre
    const belly = new THREE.SphereGeometry(1, 48, 32);
    belly.scale(2.12, 0.98, 5.3);
    belly.translate(0, -1.34, 0.9);
    add(belly, new THREE.MeshPhysicalMaterial({ ...paintBase, color: "#DDE2E5" }));
    // sortie d'APU
    const apu = new THREE.CylinderGeometry(0.15, 0.17, 0.14, 24);
    apu.rotateX(Math.PI / 2);
    apu.translate(0, 0.96, -16.03);
    add(apu, m.darkMetal);

    /* pare-brise : six vitres et leurs montants */
    const panes: [number, number][][] = [];
    for (const s of [1, -1]) {
      panes.push([[2.72, 0.035 * s], [1.86, 0.045 * s], [1.93, 0.62 * s], [2.78, 0.5 * s]].map((p) => [p[0], p[1]] as [number, number]));
      panes.push([[2.83, 0.555 * s], [2.0, 0.68 * s], [2.32, 1.2 * s], [3.02, 1.0 * s]].map((p) => [p[0], p[1]] as [number, number]));
      panes.push([[3.08, 1.045 * s], [2.44, 1.225 * s], [2.98, 1.43 * s], [3.52, 1.2 * s]].map((p) => [p[0], p[1]] as [number, number]));
    }
    // masque sombre qui dessine les montants
    const mask: THREE.BufferGeometry[] = [];
    for (const s of [1, -1]) {
      mask.push(patchOnFuselage([[2.8, 0], [1.78, 0], [1.88, 0.66 * s], [2.86, 0.53 * s]], 0.004, 12, 12));
      mask.push(patchOnFuselage([[2.86, 0.53 * s], [1.88, 0.66 * s], [2.28, 1.25 * s], [3.1, 1.02 * s]], 0.004, 12, 12));
      mask.push(patchOnFuselage([[3.1, 1.02 * s], [2.28, 1.25 * s], [2.98, 1.5 * s], [3.66, 1.21 * s]], 0.004, 12, 12));
    }
    add(mergeGeometries(mask), m.seam);
    add(mergeGeometries(panes.map((p) => patchOnFuselage(p, 0.014, 12, 12, 9))), m.glass);

    /* hublots */
    const rims: THREE.BufferGeometry[] = [];
    const glasses: THREE.BufferGeometry[] = [];
    const seatD = NOSE_Z - SEAT_WINDOW[2];
    for (let i = -26; i < 16; i++) {
      const d = seatD + i * WINDOW_PITCH;
      if (d < 6.1 || d > 25.8 || Math.abs(d - 5.2) < 0.7) continue;
      for (const s of [1, -1]) {
        const a = 1.332 * s;
        const box = (hw: number, hh: number) =>
          [[d - hw, a - hh * s], [d + hw, a - hh * s], [d + hw, a + hh * s], [d - hw, a + hh * s]] as [number, number][];
        rims.push(patchOnFuselage(box(0.165, 0.128), 0.004, 8, 8, 3.2));
        glasses.push(patchOnFuselage(box(0.13, 0.101), 0.009, 8, 8, 3.2));
      }
    }
    add(mergeGeometries(rims), m.trim);
    add(mergeGeometries(glasses), m.glass);

    /* antennes */
    for (const [d, h, c] of [[8.4, 0.34, 0.42], [17.2, 0.3, 0.36], [22.4, 0.22, 0.6]] as const) {
      const g = new THREE.BoxGeometry(0.035, h, c, 1, 1, 1);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setZ(i, p.getZ(i) * 0.55 - c * 0.18);
      g.translate(0, 1.88 + h / 2, NOSE_Z - d);
      add(g, m.white);
    }
    const dome = new THREE.SphereGeometry(1, 32, 16);
    dome.scale(0.42, 0.2, 1.15);
    dome.translate(0, 1.87, NOSE_Z - 19.6);
    add(dome, m.white);

    /* ailes */
    const wuv = (l: number, c: number): [number, number] => [l / WING_SPAN_L, c];
    const HC = 0.735;
    const pieces: [number, number, "fixed" | "flap" | "aileron"][] = [
      [0.6, 2.05, "fixed"],
      [2.07, 5.5, "flap"],
      [5.525, 9.6, "flap"],
      [9.625, 9.9, "fixed"],
      [9.925, 12.5, "aileron"],
      [12.525, WING_SPAN_L, "fixed"],
    ];
    for (const s of [1, -1]) {
      add(wingPiece(wingSpine, 0.4, WING_SPAN_L, 0, HC, s, { nl: Math.round(90 * detail), nc: 26, uv: wuv }), m.wing);
      // bord d'attaque en métal nu
      const le = wingPiece(
        (l) => { const q = wingSpine(l); return { ...q, tc: q.tc + 0.004, p: [q.p[0], q.p[1], q.p[2] + 0.012] }; },
        2.1, 13.2, 0, 0.055, s, { nl: 40, nc: 12 },
      );
      add(le, m.metal);
      for (const [l0, l1, kind] of pieces) {
        const g = wingPiece(wingSpine, l0, l1, HC + 0.0012, 1, s, { nl: kind === "fixed" && l1 > 13 ? 40 : 10, nc: 10, uv: wuv });
        if (kind === "fixed") add(g, m.wing);
        else {
          const a = new THREE.Vector3(...wingPoint(wingSpine, l0, HC + 0.01, false, s));
          const b = new THREE.Vector3(...wingPoint(wingSpine, l1, HC + 0.01, false, s));
          this.hinge(g, a, b, kind, s, m.flap, add);
        }
      }
      // spoilers
      for (const [l0, l1] of [[2.6, 4.2], [4.26, 5.45], [5.6, 6.85], [6.91, 8.16], [8.22, 9.45]] as const) {
        const up = (c: number, l: number, o: number): Vec3 => {
          const p = wingPoint(wingSpine, l, c, true, s);
          return [p[0], p[1] + o, p[2]];
        };
        const g = gridSurface((u, v) => up(lerp(0.565, 0.728, u), lerp(l0, l1, v), 0.014), range(0, 1, 6), range(0, 1, 6), { flip: s < 0 });
        fixUp(g);
        const a = new THREE.Vector3(...up(0.565, l0, 0.01));
        const b = new THREE.Vector3(...up(0.565, l1, 0.01));
        this.hinge(g, a, b, "spoiler", s, m.flap, add);
      }
      // carénages de rails de volets
      for (const l of [3.1, 6.6, 9.0]) {
        const g = new THREE.SphereGeometry(1, 16, 12);
        const st = wingSpine(l);
        g.scale(0.13, 0.17, 0.95);
        g.translate(st.p[0] * s, st.p[1] - 0.16, st.p[2] - st.chord * 0.93);
        add(g, m.wing);
      }
      /* moteurs */
      this.engine(s, m, add);
      /* empennage horizontal */
      add(wingPiece(stabSpine, 0, 5.5, 0, 0.7, s, { nl: 16, nc: 20 }), m.white);
      const stLe = wingPiece((l) => { const q = stabSpine(l); return { ...q, tc: 0.099, p: [q.p[0], q.p[1], q.p[2] + 0.01] }; }, 1.0, 5.4, 0, 0.06, s, { nl: 10, nc: 10 });
      add(stLe, m.metal);
      const el = wingPiece(stabSpine, 0.75, 5.4, 0.708, 1, s, { nl: 10, nc: 8 });
      this.hinge(el, new THREE.Vector3(...wingPoint(stabSpine, 0.75, 0.71, false, s)), new THREE.Vector3(...wingPoint(stabSpine, 5.4, 0.71, false, s)), "elevator", s, m.flap, add);
    }

    /* dérive */
    const fuv = (l: number, c: number): [number, number] => [l / 6.1, c];
    const fin = wingPiece(finSpine, 0, 6.1, 0, 1, 1, { nl: 34, nc: 26, vertical: true, uv: fuv });
    add(fin, m.fin);
    const finCap = new THREE.SphereGeometry(1, 24, 12);
    finCap.scale(0.1, 0.09, 1.06);
    finCap.translate(0, 7.45, -9.0 - 6.1 * 0.8 - 1.06);
    add(finCap, m.coral);

    /* train */
    this.gear(m, add);

    /* feux */
    const tip = wingSpine(13.75);
    const L = (x: number, y: number, z: number, c: string, size: number, kind: LightSprite["kind"]) =>
      this.lights.push({ pos: new THREE.Vector3(x, y, z), color: new THREE.Color(c), size, kind });
    L(tip.p[0], tip.p[1] + 0.05, tip.p[2] + 0.02, "#ff2a1c", 0.95, "nav");
    L(-tip.p[0], tip.p[1] + 0.05, tip.p[2] + 0.02, "#19e07a", 0.95, "nav");
    L(tip.p[0], tip.p[1] + 0.06, tip.p[2] - tip.chord, "#ffffff", 2.4, "strobe");
    L(-tip.p[0], tip.p[1] + 0.06, tip.p[2] - tip.chord, "#ffffff", 2.4, "strobe");
    L(0, 0.96, -16.15, "#ffffff", 0.7, "nav");
    L(0, 2.02, NOSE_Z - 14.4, "#ff3a22", 1.2, "beacon");
    for (const s of [1, -1]) {
      const g = new THREE.SphereGeometry(0.07, 12, 8);
      g.scale(1, 0.7, 2.2);
      g.translate(tip.p[0] * s, tip.p[1] + 0.02, tip.p[2] - 0.05);
      add(g, new THREE.MeshStandardMaterial({ color: s > 0 ? "#ff4a3a" : "#33e08a", emissive: s > 0 ? "#ff2a1c" : "#19c06a", emissiveIntensity: 1.4 }));
    }
    const bc = new THREE.SphereGeometry(0.1, 16, 10);
    bc.translate(0, 1.93, NOSE_Z - 14.4);
    add(bc, new THREE.MeshStandardMaterial({ color: "#c8301c", emissive: "#ff3a22", emissiveIntensity: 0.5 }));
    this.finish();
  }

  private hinge(
    g: THREE.BufferGeometry, a: THREE.Vector3, b: THREE.Vector3, kind: Hinged["kind"], side: number, mat: THREE.Material,
    add: (g: THREE.BufferGeometry, mat: THREE.Material, p?: THREE.Object3D) => THREE.Mesh,
  ) {
    const group = new THREE.Group();
    group.position.copy(a);
    g.translate(-a.x, -a.y, -a.z);
    add(g, mat, group);
    this.group.add(group);
    // axe toujours orienté vers +X : une rotation positive abaisse… l'arrière relève
    const axis = b.clone().sub(a).normalize();
    if (axis.x < 0) axis.negate();
    this.hinged.push({ group, axis, kind, side, back: a.clone() });
  }

  private engine(s: number, m: Record<string, THREE.Material>, add: (g: THREE.BufferGeometry, mat: THREE.Material, p?: THREE.Object3D) => THREE.Mesh) {
    const e = new THREE.Group();
    e.position.set(5.0 * s, -2.02, 5.35);
    const lathe = (pts: [number, number][], n = 64) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([a, r]) => new THREE.Vector3(r, a, 0)), false, "centripetal");
      const p = curve.getPoints(pts.length * 7).map((v) => new THREE.Vector2(Math.max(0.0001, v.x), v.y));
      const g = new THREE.LatheGeometry(p, n);
      g.rotateX(-Math.PI / 2); // axe vers -Z : a = distance vers l'arrière
      return g;
    };
    const dbl = (x: THREE.Material) => { const c = x.clone(); c.side = THREE.DoubleSide; return c; };
    // capot, lèvre, conduit
    add(lathe([[0.2, 1.07], [0.6, 1.14], [1.3, 1.17], [2.2, 1.1], [3.0, 0.97], [3.45, 0.87]]), m.white, e);
    add(lathe([[0.24, 0.885], [0.1, 0.9], [0.02, 0.95], [0.0, 0.985], [0.03, 1.02], [0.1, 1.05], [0.22, 1.077]]), dbl(m.metal), e);
    add(lathe([[0.2, 0.888], [0.5, 0.87], [0.95, 0.89]]), dbl(m.trim), e);
    const disc = new THREE.CircleGeometry(0.92, 40);
    disc.translate(0, 0, -1.02);
    add(disc, m.dark, e);
    // soufflante
    const fan = new THREE.Group();
    fan.position.z = -0.86;
    const blades: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 22; i++) {
      const g = gridSurface(
        (u, v) => {
          const r = lerp(0.2, 0.86, u);
          const tw = lerp(0.5, 1.1, u);
          const c = lerp(0.1, 0.24, u) * (v - 0.5);
          const sweep = 0.12 * u * u;
          const ang = (c * Math.sin(tw)) / Math.max(r, 0.2) + sweep;
          return [r * Math.cos(ang), r * Math.sin(ang), c * Math.cos(tw)];
        },
        range(0, 1, 6), range(0, 1, 3),
      );
      g.rotateZ((i / 22) * Math.PI * 2);
      blades.push(g);
    }
    add(mergeGeometries(blades), m.blade, fan);
    const spin = lathe([[-0.42, 0.0], [-0.36, 0.08], [-0.2, 0.17], [0, 0.235]], 32);
    add(spin, m.white, fan);
    const comma = new THREE.TorusGeometry(0.12, 0.018, 8, 24, 2.1);
    comma.translate(0.02, 0, 0.27);
    add(comma, m.coral, fan);
    e.add(fan);
    this.fans.push(fan);
    // tuyère
    add(lathe([[3.3, 0.8], [3.45, 0.86]]), dbl(m.darkMetal), e);
    add(lathe([[2.7, 0.66], [3.5, 0.6], [4.35, 0.42]]), dbl(m.darkMetal), e);
    add(lathe([[3.9, 0.27], [4.5, 0.18], [4.95, 0.02]]), m.darkMetal, e);
    const ring = new THREE.RingGeometry(0.55, 0.87, 48);
    ring.rotateY(Math.PI);
    ring.translate(0, 0, -3.2);
    add(ring, m.dark, e);
    // mât
    const py = gridSurface(
      (u, v) => {
        const a = v * Math.PI * 2;
        const z = lerp(-0.75, -5.0, (1 - Math.cos(a)) / 2);
        const t = 0.17 * Math.sin(a) * (1 - 0.35 * ((1 - Math.cos(a)) / 2));
        const top = lerp(1.2, 1.34, clamp((-z - 0.75) / 2.4));
        return [t, lerp(0.86, top, u), z];
      },
      range(0, 1, 6), range(0, 1, 40),
    );
    const mesh = add(py, m.white, e);
    (mesh.material as THREE.MeshPhysicalMaterial) = (m.white as THREE.MeshPhysicalMaterial).clone();
    (mesh.material as THREE.Material).side = THREE.DoubleSide;
    this.group.add(e);
  }

  private gear(m: Record<string, THREE.Material>, add: (g: THREE.BufferGeometry, mat: THREE.Material, p?: THREE.Object3D) => THREE.Mesh) {
    const wheel = (r: number, wd: number, x: number, y: number, parent: THREE.Object3D) => {
      const o = new THREE.Group();
      o.position.set(x, y, 0);
      const pts = [[0.55, -0.5], [0.9, -0.5], [0.985, -0.36], [1, 0], [0.985, 0.36], [0.9, 0.5], [0.55, 0.5]].map(
        ([a, b]) => new THREE.Vector2(a * r, b * wd),
      );
      const t = new THREE.LatheGeometry(pts, 36);
      t.rotateZ(Math.PI / 2);
      add(t, m.rubber, o);
      const hub = new THREE.CylinderGeometry(r * 0.56, r * 0.56, wd * 0.7, 24);
      hub.rotateZ(Math.PI / 2);
      add(hub, m.trim, o);
      for (let i = 0; i < 5; i++) {
        const h = new THREE.CylinderGeometry(r * 0.1, r * 0.1, wd * 0.78, 10);
        h.rotateZ(Math.PI / 2);
        h.translate(0, Math.cos((i / 5) * 6.283) * r * 0.34, Math.sin((i / 5) * 6.283) * r * 0.34);
        add(h, m.dark, o);
      }
      parent.add(o);
      this.wheels.push({ o, r });
    };
    const leg = (len: number, r: number, parent: THREE.Object3D) => {
      const g = new THREE.CylinderGeometry(r, r * 0.8, len, 16);
      g.translate(0, -len / 2, 0);
      add(g, m.trim, parent);
    };
    // train avant
    const ny = -1.55;
    this.noseLeg.position.set(0, ny, NOSE_GEAR_Z);
    this.noseLeg.add(this.noseSteer);
    const nr = 0.38;
    const nl = ny - GROUND_Y - nr;
    leg(nl, 0.085, this.noseSteer);
    wheel(nr, 0.22, 0.19, -nl, this.noseSteer);
    wheel(nr, 0.22, -0.19, -nl, this.noseSteer);
    const lamp = new THREE.CylinderGeometry(0.09, 0.09, 0.06, 16);
    lamp.rotateX(Math.PI / 2);
    lamp.translate(0, -nl * 0.45, 0.12);
    add(lamp, new THREE.MeshStandardMaterial({ color: "#fff", emissive: "#fff6e0", emissiveIntensity: 2 }), this.noseSteer);
    this.group.add(this.noseLeg);
    // train principal
    for (const s of [1, -1]) {
      const g = new THREE.Group();
      const my = -1.15;
      g.position.set(2.95 * s, my, MAIN_GEAR_Z);
      const mr = 0.56;
      const ml = my - GROUND_Y - mr;
      leg(ml, 0.13, g);
      wheel(mr, 0.38, 0.36, -ml, g);
      wheel(mr, 0.38, -0.36, -ml, g);
      const brace = new THREE.CylinderGeometry(0.06, 0.06, 1.5, 10);
      brace.rotateZ(0.9 * s);
      brace.translate(-0.55 * s, -0.55, 0);
      add(brace, m.trim, g);
      const door = new THREE.BoxGeometry(0.04, 1.25, 0.9);
      door.translate(0.3 * s, -0.75, 0);
      add(door, m.white, g);
      this.group.add(g);
      this.mainLegs.push({ g, side: s });
    }
  }

  /** À appeler une fois assemblé : contours propres sur fond transparent. */
  private finish() {
    const seen = new Set<THREE.Material>();
    this.group.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mat && !seen.has(mat)) seen.add(cleanEdges(mat));
    });
  }

  /** Applique l'état articulé. Fonction pure de l'état : aucun cumul caché. */
  apply(s: PlaneState) {
    for (const h of this.hinged) {
      let a = 0;
      let back = 0;
      let down = 0;
      if (h.kind === "flap") { a = -s.flaps * 0.6; back = s.flaps * 0.55; down = s.flaps * 0.12; }
      else if (h.kind === "aileron") a = -s.aileron * 0.3 * h.side - s.flaps * 0.12;
      else if (h.kind === "spoiler") a = s.spoilers * 0.86;
      else if (h.kind === "elevator") a = s.elevator * 0.34;
      h.group.quaternion.copy(this.q.setFromAxisAngle(h.axis, a));
      h.group.position.set(h.back.x, h.back.y - down, h.back.z - back);
    }
    for (const f of this.fans) f.rotation.z = s.fan;
    const up = 1 - s.gear;
    this.noseLeg.visible = s.gear > 0.02;
    this.noseLeg.rotation.x = -up * 1.75;
    this.noseLeg.position.y = -1.55 + s.compress;
    this.noseSteer.rotation.y = s.steer;
    for (const l of this.mainLegs) {
      l.g.visible = s.gear > 0.02;
      l.g.rotation.z = -up * 1.5 * l.side;
      l.g.position.y = -1.15 + s.compress;
    }
    for (const k of this.wheels) k.o.rotation.x = (s.roll / k.r) % (Math.PI * 2);
  }

  dispose() {
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.map?.dispose();
        mat.dispose();
      }
    });
  }
}

function fixOutward(mesh: THREE.Mesh) {
  const g = mesh.geometry;
  if (signedVolume(g) >= 0) {
    // vérifie simplement que les normales suivent les faces
    alignNormals(g);
    return;
  }
  const a = g.index!.array;
  for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  alignNormals(g);
}

function alignNormals(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index!;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
  const k = Math.floor(ix.count / 6) * 3;
  A.fromBufferAttribute(p, ix.getX(k)); B.fromBufferAttribute(p, ix.getX(k + 1)); C.fromBufferAttribute(p, ix.getX(k + 2));
  N.fromBufferAttribute(n, ix.getX(k));
  if (B.sub(A).cross(C.sub(A)).dot(N) < 0) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
}

function fixUp(g: THREE.BufferGeometry) {
  const p = g.attributes.position, ix = g.index!;
  const A = new THREE.Vector3().fromBufferAttribute(p, ix.getX(0));
  const B = new THREE.Vector3().fromBufferAttribute(p, ix.getX(1));
  const C = new THREE.Vector3().fromBufferAttribute(p, ix.getX(2));
  if (B.sub(A).cross(C.sub(A)).y < 0) {
    const a = ix.array;
    for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  }
  const n = g.attributes.normal;
  if (n.getY(0) < 0) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
}
