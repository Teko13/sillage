import * as THREE from "three";

export type Vec3 = [number, number, number];

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const smoother = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/** Interpolation cubique monotone : aucune oscillation entre les points donnés. */
export function pchip(xs: number[], ys: number[]) {
  const n = xs.length;
  const d: number[] = [];
  const m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const h0 = xs[i] - xs[i - 1];
      const h1 = xs[i + 1] - xs[i];
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      ys[i] * (2 * t3 - 3 * t2 + 1) +
      m[i] * h * (t3 - 2 * t2 + t) +
      ys[i + 1] * (3 * t2 - 2 * t3) +
      m[i + 1] * h * (t3 - t2)
    );
  };
}

/** Table lissée : efface les ruptures de courbure, donc les facettes dans les reflets. */
export function smoothTable(f: (x: number) => number, a: number, b: number, n = 640, passes = 26) {
  let t = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) t[i] = f(a + ((b - a) * i) / n);
  for (let p = 0; p < passes; p++) {
    const q = new Float64Array(t);
    for (let i = 1; i < n; i++) q[i] = (t[i - 1] + 2 * t[i] + t[i + 1]) / 4;
    t = q;
  }
  return (x: number) => {
    const u = clamp((x - a) / (b - a)) * n;
    const i = Math.min(n - 1, Math.floor(u));
    return t[i] + (t[i + 1] - t[i]) * (u - i);
  };
}

/** Surface paramétrée (u, v) en grille, normales analytiques par différences. */
export function gridSurface(
  f: (u: number, v: number) => Vec3,
  us: number[],
  vs: number[],
  opts: { flip?: boolean; uv?: (u: number, v: number) => [number, number] } = {},
) {
  const nu = us.length;
  const nv = vs.length;
  const pos = new Float32Array(nu * nv * 3);
  const nor = new Float32Array(nu * nv * 3);
  const uv = new Float32Array(nu * nv * 2);
  const idx: number[] = [];
  const e = 1e-3;
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const su = us[nu - 1] - us[0];
  const sv = vs[nv - 1] - vs[0];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const k = i * nv + j;
      const p = f(us[i], vs[j]);
      pos.set(p, k * 3);
      const du = e * su;
      const dv = e * sv;
      const p1 = f(us[i] + du, vs[j]);
      const p0 = f(us[i] - du, vs[j]);
      const q1 = f(us[i], vs[j] + dv);
      const q0 = f(us[i], vs[j] - dv);
      A.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      B.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]);
      A.cross(B).normalize();
      if (opts.flip) A.negate();
      nor.set([A.x, A.y, A.z], k * 3);
      uv.set(opts.uv ? opts.uv(us[i], vs[j]) : [i / (nu - 1), j / (nv - 1)], k * 2);
      if (i < nu - 1 && j < nv - 1) {
        const a = k;
        const b = k + nv;
        const c = k + nv + 1;
        const d = k + 1;
        if (opts.flip) idx.push(a, d, c, a, c, b);
        else idx.push(a, b, c, a, c, d);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export const range = (a: number, b: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Superellipse verticale : la forme du hublot, partagée par la 3D et l'interface. */
export function superPoint(theta: number, hw: number, hh: number, n = 3.1): [number, number] {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [
    hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / n),
    hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / n),
  ];
}
