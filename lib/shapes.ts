/** Superellipse verticale en tracé SVG : la même que celle du hublot 3D. */
export function superPath(cx: number, cy: number, hw: number, hh: number, n = 3.1, steps = 72, digits = 4) {
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const x = cx + hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
    const y = cy + hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    d += `${i ? "L" : "M"}${x.toFixed(digits)} ${y.toFixed(digits)}`;
  }
  return d + "Z";
}
/** Proportions communes : vitre et cadre. */
export const GLASS = { w: 0.294, h: 0.432 };
export const UNIT = { w: 0.46, h: 0.6 };
