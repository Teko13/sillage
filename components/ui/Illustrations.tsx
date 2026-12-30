import type { DestinationId } from "@/config/destinations";
import { WindowFrame } from "./WindowFrame";

/** L'avion vu du dessus, nez vers le bas. Sert sans WebGL et dans les petits tracés. */
export function PlaneShape() {
  return (
    <g>
      <path d="M0 160C-13 160-18 141-18.5 118V-70C-18.5-104-9-138-3-160H3C9-138 18.5-104 18.5-70V118C18.5 141 13 160 0 160Z" fill="#f8f5f1" />
      <path d="M-18 44-128-16C-138-22-146-32-150-44L-146-46-122-30-18-14ZM18 44 128-16C138-22 146-32 150-44L146-46 122-30 18-14Z" fill="#e8ebeb" />
      <path d="M-18 44-128-16-130-20-18 36ZM18 44 128-16 130-20 18 36Z" fill="#b9c1c5" />
      <path d="M-64 24h24v26c0 6-4 9-12 9s-12-3-12-9ZM40 24h24v26c0 6-4 9-12 9s-12-3-12-9Z" fill="#f4f1ec" />
      <path d="M-10-112-54-142-54-152-7-138ZM10-112 54-142 54-152 7-138Z" fill="#e8ebeb" />
      <path d="M0-82C-7-104-9-124-3-160H3C9-124 7-104 0-82Z" fill="#F2603F" />
      <path d="M-14 128C-8 121 8 121 14 128L12 137C6 132-6 132-12 137Z" fill="#14222a" />
    </g>
  );
}

/** Ciel de secours : l'avion et quelques nuages plats. */
export function SkyIllustration({ plane = true }: { plane?: boolean }) {
  return (
    <svg className="ciel-plat" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="#fff0e2" opacity="0.75">
        <path d="M-40 250q50-70 120-34 44-72 128-22 66-34 96 26 70-8 76 44H-40Z" /><path d="M1120 150q40-56 100-28 42-58 112-18 70-16 90 52H1120Z" /><path d="M1010 812q60-88 150-40 60-90 160-26 90-46 170 66v88h-480Z" /><path d="M-60 900q40-120 170-84 70-96 190-20 80-34 120 40l20 64Z" />
      </g>
      {plane && <g transform="translate(830 400) rotate(24) scale(1.35)"><path d="M-68 34h3l-6-520h-3ZM68 34h-3l6-520h3Z" transform="translate(0 -30)" fill="#fff" opacity="0.55" /><PlaneShape /></g>}
    </svg>
  );
}

export function PlaneIllustration() {
  return (
    <svg className="avion-plat" viewBox="-160 -170 320 340" role="img" aria-label="L’avion de Sillage, stationné à côté du texte">
      <g transform="translate(-20 14)" opacity="0.28" style={{ filter: "blur(5px)" }}>
        <path d="M0 160C-13 160-18 141-18.5 118V44L-128-16-150-44-122-30-18.5-14V-70L-54-142 0-150 54-142 18.5-70V-14L122-30 150-44 128-16 18.5 44V118C18.5 141 13 160 0 160Z" fill="#10312B" />
      </g>
      <PlaneShape />
    </svg>
  );
}

const Sky = ({ c }: { c: [string, string, string] }) => (
  <>
    <rect width="300" height="440" fill={c[0]} />
    <rect y="70" width="300" height="370" fill={c[1]} />
    <rect y="130" width="300" height="310" fill={c[2]} />
  </>
);

const VIEWS: Record<DestinationId, React.ReactNode> = {
  namibie: (
    <>
      <Sky c={["#a9a3c9", "#e6b9a5", "#f3cba6"]} />
      <path d="M0 210C50 150 80 168 120 196S210 130 300 188V440H0Z" fill="#cf6a37" /><path d="M120 196C160 168 190 150 214 156 200 190 180 230 190 260H90Z" fill="#8c3a20" />
      <path d="M60 290C90 262 220 258 262 284S250 352 150 350 30 318 60 290Z" fill="#f3e9dc" />
      <path d="M0 330C60 280 90 330 150 372S260 350 300 320V440H0Z" fill="#c1531f" /><path d="M150 372C110 344 92 330 60 322 70 360 60 400 40 440H190Z" fill="#7c2f18" />
    </>
  ),
  lofoten: (
    <>
      <Sky c={["#07162a", "#0c2438", "#12384a"]} />
      <path d="M0 92C70 40 120 132 190 82S270 60 300 78V128C240 100 210 142 150 140S60 100 0 140Z" fill="#3fd49a" opacity="0.75" />
      <path d="M0 260 40 150 66 210 92 128 130 250 142 300H0ZM300 260 262 120 236 200 212 156 176 270 164 300H300Z" fill="#131c26" /><path d="M92 128 104 168 92 176 82 164ZM262 120 274 166 260 174 250 160ZM40 150 50 178 38 184 30 176Z" fill="#c9d8e4" />
      <path d="M0 300H300V440H0Z" fill="#0b2a3a" /><path d="M130 300 90 440H214L170 300Z" fill="#1c6a62" opacity="0.7" />
      {[[30, 298], [42, 300], [54, 297], [236, 299], [250, 296], [262, 300], [110, 302]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.6" fill="#ffc46b" />)}
    </>
  ),
  acores: (
    <>
      <Sky c={["#a9bfda", "#c9d8de", "#5f93ab"]} />
      <path d="M0 250C40 190 90 176 150 176S262 192 300 252V440H0Z" fill="#6b9a45" /><ellipse cx="150" cy="248" rx="112" ry="56" fill="#2f5a2c" /><ellipse cx="150" cy="262" rx="98" ry="42" fill="#4f7f3a" />
      <ellipse cx="122" cy="262" rx="50" ry="22" fill="#2657a0" /><ellipse cx="202" cy="272" rx="27" ry="13" fill="#3f9a68" />
      <path d="M0 340C80 318 220 318 300 342M60 440 90 326M150 440V320M240 440 214 326" stroke="#466f33" strokeWidth="4" fill="none" />
    </>
  ),
  patagonie: (
    <>
      <Sky c={["#a7a6cf", "#dcb3c0", "#efc3b4"]} />
      <path d="M0 270 40 210 74 236 100 160 118 208 146 74 176 200 200 142 226 232 262 196 300 262V330H0Z" fill="#8d5d58" /><path d="M146 74 176 200 160 236 140 190ZM100 160 118 208 104 232ZM200 142 226 232 206 236Z" fill="#d9907c" />
      <path d="M116 244C150 226 180 236 176 262S206 300 200 330H104C112 300 100 262 116 244Z" fill="#e4eef4" /><path d="M0 300C60 280 96 306 110 330H196C220 300 260 286 300 300V440H0Z" fill="#7a5a36" /><path d="M20 440C40 350 100 328 150 328S262 350 282 440Z" fill="#69b4b2" />
    </>
  ),
  kyoto: (
    <>
      <Sky c={["#cfc4c9", "#ecd2b4", "#f0d9b8"]} />
      <path d="M0 200C60 150 120 186 160 170S260 150 300 196V440H0Z" fill="#a9ab8b" /><path d="M0 250C50 206 110 240 160 226S250 210 300 246V440H0Z" fill="#5c7440" />
      {Array.from({ length: 34 }, (_, i) => <circle key={i} cx={(i * 47) % 300} cy={236 + ((i * 29) % 52)} r="11" fill={["#b5381c", "#d9702a", "#47652f", "#e0a03a"][i % 4]} />)}
      <path d="M0 300H300V440H0Z" fill="#c9b898" />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${92 + i * 5} ${330 - i * 24}h${88 - i * 10}l-9-14h${-(70 - i * 10)}Z`} fill="#39424a" />)}<path d="M136 218V190" stroke="#8d6a3a" strokeWidth="2.5" />
      {[[30, 360], [72, 384], [200, 352], [244, 380], [160, 396], [30, 412], [232, 420]].map(([x, y]) => <path key={x + y} d={`M${x - 24} ${y}h48l-11-13h-26Z`} fill="#4b555d" />)}
    </>
  ),
  oman: (
    <>
      <Sky c={["#9fc4dc", "#d6e3e4", "#4fb0c4"]} />
      <path d="M0 230 50 176 92 214 140 168 190 220 240 180 300 228V440H0Z" fill="#b98d62" />
      <path d="M0 262 60 206 120 250 160 214 220 262 300 214M0 300 70 246 130 290 180 256 240 300 300 256M0 344 80 292 130 330M190 330 250 340 300 300M0 392 60 350M220 396 300 350" stroke="#7d5434" strokeWidth="7" fill="none" />
      <path d="M150 214C170 250 120 280 146 320S196 380 150 440H112C150 384 110 350 104 322S136 250 142 214Z" fill="#4d8a3c" /><path d="M148 214C164 252 126 282 140 320S184 382 142 440H120C158 384 122 350 114 322S140 252 144 214Z" fill="#35c4c4" />
    </>
  ),
};

export function LandscapeIllustration({ id, wide = false }: { id: DestinationId; wide?: boolean }) {
  return <svg className="paysage-plat" viewBox={wide ? "0 60 300 320" : "0 0 300 440"} preserveAspectRatio="xMidYMid slice" aria-hidden="true">{VIEWS[id]}</svg>;
}

/** Hublot de secours : aussi la toute première image, avant que la scène ne démarre. */
export function HubloIllustration({ view, live }: { view: DestinationId | null; live: boolean }) {
  return (
    <div className="hublot-plat" data-vivant={live} aria-hidden="true">
      <div className="hublot-plat-unite">
        <div className="hublot-plat-vitre">
          {view ? <LandscapeIllustration id={view} /> : (
            <svg className="paysage-plat" viewBox="0 0 300 440" preserveAspectRatio="xMidYMid slice">
              <rect width="300" height="440" fill="#A9A3D6" /><rect y="90" width="300" height="90" fill="#EFA3A6" /><rect y="150" width="300" height="70" fill="#FFC7A0" /><circle cx="70" cy="190" r="17" fill="#fff6e2" />
              <path d="M0 220H300V440H0Z" fill="#cbbfe0" /><path d="M0 236q30-22 62-6 34-24 70 0 40-26 76 0 44-24 92 4V262H0ZM0 300q50-40 96-8 60-34 110 2 44-26 94 2V350H0ZM0 390q70-46 140-6 80-40 160 6V440H0Z" fill="#fff0e2" />
              <path d="M300 252 196 226 170 160 186 158 224 214 300 236Z" fill="#8f87a6" />
            </svg>
          )}
          <i className="hublot-plat-rideau" />
        </div>
        <WindowFrame />
      </div>
    </div>
  );
}
