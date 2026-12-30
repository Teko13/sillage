import { GLASS, superPath, UNIT } from "@/lib/shapes";

const W = UNIT.w * 100;
const H = UNIT.h * 100;
const gw = (GLASS.w * 100) / 2;
const gh = (GLASS.h * 100) / 2;
const at = (o: number) => superPath(W / 2, H / 2, gw + o, gh + o, 3.1, 64, 2);
/** Anneaux du cadre moulé, de l'extérieur vers la vitre. */
const KEYS: [number, number[]][] = [[7.7, [250, 243, 238]], [6.4, [246, 237, 231]], [4.6, [236, 224, 217]], [2.6, [219, 204, 195]], [1.1, [203, 187, 178]]];
const RINGS: [number, string][] = [[8.15, "#c9bab1"]];
for (let o = 7.75; o > 0.7; o -= 0.36) {
  const i = Math.max(0, KEYS.findIndex(([k]) => k <= o) - 1);
  const [a, b] = [KEYS[i], KEYS[Math.min(i + 1, KEYS.length - 1)]];
  const t = a === b ? 0 : Math.min(1, Math.max(0, (a[0] - o) / (a[0] - b[0])));
  RINGS.push([Number(o.toFixed(2)), `rgb(${a[1].map((c, j) => Math.round(c + (b[1][j] - c) * t)).join(" ")})`]);
}
RINGS.push([0.75, "#3a3231"]);

const HOLE_D = at(0);

/** Cadre de hublot, plat et net : il reste précis même agrandi jusqu'au plein écran. */
export function WindowFrame() {
  return <svg className="cadre" viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><use href="#hublot-cadre" /></svg>;
}

/** Formes partagées, écrites une seule fois : découpe de la vitre et cadre. */
export function ShapeDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <clipPath id="hublot-forme" clipPathUnits="objectBoundingBox"><path d={superPath(0.5, 0.5, 0.5, 0.5)} /></clipPath>
        <g id="hublot-cadre">
          {RINGS.map(([o, c]) => <path key={o} d={at(o) + HOLE_D} fill={c} fillRule="evenodd" />)}
        </g>
      </defs>
    </svg>
  );
}
