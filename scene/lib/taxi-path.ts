import { NOSE_GEAR_Z, WHEELBASE } from "./airframe";

export type Pt = { x: number; y: number };

/**
 * La ligne de guidage : une seule courbe, en pixels de page. Elle sert au tracé
 * SVG et au déplacement de l'avion. La roulette de nez suit la ligne ; le train
 * principal suit la roulette (tractrice) : jamais de rotation sur place ni de
 * glissade latérale, dans un sens comme dans l'autre.
 */
export class TaxiPath {
  readonly length: number;
  readonly step: number;
  private n: number;
  private px: Float32Array;
  private py: Float32Array;
  private cx: Float32Array;
  private cy: Float32Array;
  private yaw: Float32Array;
  private steer: Float32Array;
  readonly start: Pt;
  readonly end: Pt;

  constructor(points: Pt[], readonly k: number) {
    // échantillonnage dense des Béziers à tangentes verticales
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const h = (b.y - a.y) * 0.5;
      const N = 160;
      for (let j = i === 0 ? 0 : 1; j <= N; j++) {
        const t = j / N;
        const u = 1 - t;
        const w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
        xs.push(a.x * (w0 + w1) + b.x * (w2 + w3));
        ys.push(a.y * w0 + (a.y + h) * w1 + (b.y - h) * w2 + b.y * w3);
      }
    }
    const acc = [0];
    for (let i = 1; i < xs.length; i++) acc.push(acc[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
    const total = acc[acc.length - 1];
    this.length = total;
    this.n = Math.max(2, Math.ceil(total / 3));
    this.step = total / this.n;
    const n = this.n + 1;
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.cx = new Float32Array(n);
    this.cy = new Float32Array(n);
    this.yaw = new Float32Array(n);
    this.steer = new Float32Array(n);
    // rééchantillonnage par longueur parcourue
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = i * this.step;
      while (j < acc.length - 2 && acc[j + 1] < s) j++;
      const t = (s - acc[j]) / (acc[j + 1] - acc[j] || 1);
      this.px[i] = xs[j] + (xs[j + 1] - xs[j]) * t;
      this.py[i] = ys[j] + (ys[j + 1] - ys[j]) * t;
    }
    const L = WHEELBASE * k;
    let th = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const phi = Math.atan2(this.px[b] - this.px[a], this.py[b] - this.py[a]);
      th += (Math.sin(phi - th) / L) * this.step;
      this.yaw[i] = th;
      this.steer[i] = phi - th;
      this.cx[i] = this.px[i] - Math.sin(th) * NOSE_GEAR_Z * k;
      this.cy[i] = this.py[i] - Math.cos(th) * NOSE_GEAR_Z * k;
    }
    this.start = points[0];
    this.end = points[points.length - 1];
  }

  private at(a: Float32Array, s: number) {
    const u = Math.min(this.n, Math.max(0, s / this.step));
    const i = Math.min(this.n - 1, Math.floor(u));
    return a[i] + (a[i + 1] - a[i]) * (u - i);
  }

  /** Position du centre de l'avion, cap et braquage, pour une longueur parcourue. */
  sample(s: number, out: { x: number; y: number; yaw: number; steer: number }) {
    out.x = this.at(this.cx, s);
    out.y = this.at(this.cy, s);
    // au-delà des extrémités, la ligne se prolonge tout droit
    if (s < 0) out.y += s;
    else if (s > this.length) out.y += s - this.length;
    out.yaw = this.at(this.yaw, s);
    out.steer = this.at(this.steer, s);
    return out;
  }

  line(s: number): Pt {
    return { x: this.at(this.px, s), y: this.at(this.py, s) };
  }

  /** Longueur parcourue quand le centre de l'avion est à la hauteur y (page). */
  sAtCenterY(y: number) {
    let a = 0;
    let b = this.n;
    if (y <= this.cy[0]) return y - this.cy[0];
    if (y >= this.cy[this.n]) return this.length + y - this.cy[this.n];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (this.cy[m] < y) a = m;
      else b = m;
    }
    return (a + (y - this.cy[a]) / (this.cy[b] - this.cy[a])) * this.step;
  }

  sAtLineY(y: number) {
    let a = 0;
    let b = this.n;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (this.py[m] < y) a = m;
      else b = m;
    }
    return a * this.step;
  }

  /** Tracé SVG, dans un repère dont l'origine est (0, top). */
  toSvg(top: number, from = 0, to = this.length) {
    let d = "";
    const N = Math.ceil((to - from) / 14);
    for (let i = 0; i <= N; i++) {
      const p = this.line(from + ((to - from) * i) / N);
      d += `${i ? "L" : "M"}${p.x.toFixed(1)} ${(p.y - top).toFixed(1)}`;
    }
    return d;
  }
}
