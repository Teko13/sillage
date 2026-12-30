type P = [number, number];

/** « Teko Fabrice », écriture liée dessinée pour ce site. Ligne de base : 100, hauteur d'x : 60. */
export const STROKES: P[][] = [
  // Teko
  [[2, 34], [18, 25], [42, 25], [66, 24], [80, 16], [77, 8], [62, 10], [50, 26], [42, 54], [37, 80], [40, 96], [52, 98], [66, 88], [78, 73], [77, 61], [67, 60], [59, 72], [59, 89], [69, 100], [83, 96], [95, 80], [108, 50], [115, 27], [111, 17], [104, 24], [101, 48], [99, 76], [98, 100], [100, 84], [108, 67], [120, 60], [126, 67], [118, 78], [104, 81], [114, 86], [122, 97], [133, 99], [142, 88], [150, 70], [162, 60], [151, 65], [145, 81], [151, 97], [165, 98], [174, 82], [170, 65], [161, 61], [166, 70], [180, 70], [192, 64]],
  // F
  [[222, 34], [238, 25], [260, 26], [282, 24], [296, 16], [292, 8], [278, 11], [267, 28], [259, 56], [251, 84], [239, 100], [224, 99], [218, 88], [228, 73], [248, 64], [282, 58]],
  // abrice
  [[316, 67], [307, 60], [295, 64], [288, 80], [294, 97], [306, 97], [316, 82], [319, 62], [317, 82], [322, 98], [334, 93], [346, 70], [356, 40], [357, 21], [349, 18], [344, 34], [341, 64], [342, 88], [351, 100], [364, 95], [370, 79], [364, 65], [357, 68], [366, 76], [380, 70], [390, 58], [393, 66], [404, 64], [402, 82], [405, 97], [416, 95], [426, 78], [431, 61], [429, 81], [433, 98], [445, 93], [455, 76], [467, 62], [478, 66], [466, 60], [455, 70], [453, 87], [463, 100], [478, 96], [492, 83], [503, 70], [500, 60], [489, 62], [483, 78], [488, 95], [501, 100], [516, 94], [530, 82]],
  // point du i
  [[434, 40], [436, 38], [438, 40]],
  // le long soulignement
  [[552, 96], [558, 112], [530, 122], [420, 126], [280, 124], [150, 129], [50, 140], [-40, 132]],
];

/** Interpolation Catmull-Rom centripète, échantillonnée à pas régulier. */
export function sampleStroke(pts: P[], step = 1.6): P[] {
  const raw: P[] = [];
  const p = [mirror(pts[0], pts[1]), ...pts, mirror(pts[pts.length - 1], pts[pts.length - 2])];
  for (let i = 1; i < p.length - 2; i++) {
    const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const t0 = 0, t1 = t0 + k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d);
    for (let j = 0; j < 14; j++) {
      const t = t1 + ((t2 - t1) * j) / 14;
      const m = (u: P, v: P, x: number, y: number): P => [(u[0] * (y - t) + v[0] * (t - x)) / (y - x), (u[1] * (y - t) + v[1] * (t - x)) / (y - x)];
      const A = m(a, b, t0, t1), B = m(b, c, t1, t2), C = m(c, d, t2, t3);
      raw.push(m(m(A, B, t0, t2), m(B, C, t1, t3), t1, t2));
    }
  }
  raw.push(pts[pts.length - 1]);
  const out: P[] = [raw[0]];
  let acc = 0;
  for (let i = 1; i < raw.length; i++) {
    let [x0, y0] = raw[i - 1];
    const [x1, y1] = raw[i];
    let l = Math.hypot(x1 - x0, y1 - y0);
    while (acc + l >= step) {
      const t = (step - acc) / l;
      x0 += (x1 - x0) * t; y0 += (y1 - y0) * t;
      out.push([x0, y0]);
      l = Math.hypot(x1 - x0, y1 - y0);
      acc = 0;
    }
    acc += l;
  }
  out.push(raw[raw.length - 1]);
  return out;
}
const k = (a: P, b: P) => Math.max(1e-4, Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5));
const mirror = (a: P, b: P): P => [2 * a[0] - b[0], 2 * a[1] - b[1]];
export const toPath = (pts: P[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
export type Point = P;
