"use client";

import { useEffect, useRef } from "react";
import { onFrame } from "@/store/live";
import { useFlight } from "@/store/useFlight";
import { SkyIllustration } from "@/components/ui/Illustrations";
import { smooth } from "@/scene/lib/geometry";

/** Les deux phrases de la traversée, posées pendant les parties calmes du vol. */
export function Crossing() {
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const gl = useFlight((x) => x.gl);
  useEffect(
    () =>
      onFrame((_, L, y) => {
        const u = y / (L.land - 0.42 * L.vh);
        const s = L.mobile ? 0.03 : 0;
        const oa = smooth(0.3 + s, 0.38 + s, u) * (1 - smooth(0.53, 0.6, u));
        const ob = smooth(0.66, 0.74, u) * (1 - smooth(0.93, 1, u));
        if (a.current) { a.current.style.opacity = String(oa); a.current.style.visibility = oa < 0.01 ? "hidden" : "visible"; }
        if (b.current) { b.current.style.opacity = String(ob); b.current.style.visibility = ob < 0.01 ? "hidden" : "visible"; }
      }),
    [],
  );
  return (
    <section className="air traversee" aria-label="La traversée">
      <div className="traversee-colle">
        {gl === "none" && <SkyIllustration />}
        <div ref={a} className="bloc bloc-1"><h2 className="titre"><span>Laissez la</span><span>fenêtre ouverte.</span></h2></div>
        <div ref={b} className="bloc bloc-2"><p className="sous-titre">Loin du bruit, près de l’essentiel.</p></div>
      </div>
    </section>
  );
}
