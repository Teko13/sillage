"use client";

import dynamic from "next/dynamic";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect } from "react";
import { buildLayout, computeFlight, createState, type Layout } from "@/scene/lib/flight";
import { live } from "@/store/live";
import { hasRender, runRender } from "@/store/loop";
import { scroller } from "@/store/scroller";
import { useFlight } from "@/store/useFlight";
import { useTrip } from "@/store/useTrip";

const SceneCanvas = dynamic(() => import("./scene/SceneCanvas"), { ssr: false });

const MOBILE = "(max-width: 899px), (max-aspect-ratio: 1/1)";

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    const g = c.getContext("webgl2");
    if (!g) return false;
    g.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function measure(): Layout | null {
  const top = (sel: string) => {
    const e = document.querySelector<HTMLElement>(sel);
    return e ? e.getBoundingClientRect().top + window.scrollY : 0;
  };
  const gauge = document.querySelector<HTMLElement>(".jauge");
  const stands = [...document.querySelectorAll<HTMLElement>("[data-place]")].map((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 + window.scrollY };
  });
  if (!gauge || stands.length < 4) return null;
  const vw = document.documentElement.clientWidth;
  const vh = gauge.getBoundingClientRect().height;
  const scene = document.querySelector<HTMLElement>(".scene");
  const dest = top("#destinations");
  // le nez s'arrête juste au bord de la paroi
  const mobile = window.matchMedia(MOBILE).matches;
  return buildLayout({
    vw, vh, ch: scene?.getBoundingClientRect().height || window.innerHeight, mobile,
    land: top("#atterrissage"), facon: top("#notre-facon"), dest, takeoff: top("#decollage"),
    trip: top("#mon-voyage"), footer: top("#contact"), total: document.documentElement.scrollHeight,
    stands, runwayX: vw / 2,
  });
}

/** Monte la scène et la boucle unique ; ne rend aucun contenu. */
export function Experience() {
  const gl = useFlight((s) => s.gl);

  useEffect(() => { document.documentElement.dataset.gl = gl; }, [gl]);

  useEffect(() => {
    void useTrip.persist.rehydrate();
    gsap.registerPlugin(ScrollTrigger);
    const set = useFlight.getState().set;
    const mqR = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqM = window.matchMedia(MOBILE);
    const forced = new URLSearchParams(location.search).get("webgl") === "0";
    const ok = !forced && hasWebGL();
    set({ reduced: mqR.matches, mobile: mqM.matches, gl: ok ? "ok" : "none", ready: !ok });

    const lenis = mqR.matches ? null : new Lenis({ lerp: 0.11, wheelMultiplier: 0.95, anchors: false });
    scroller.lenis = lenis;

    let width = 0;
    let height = 0;
    const refresh = (keep: boolean) => {
      const old = live.layout;
      const y = window.scrollY;
      const L = measure();
      if (!L) return;
      live.layout = L;
      width = L.vw;
      height = L.vh;
      const top = L.land;
      set({
        mobile: L.mobile,
        guide: {
          top, height: L.trip - top,
          d: L.path.toSvg(top, L.path.sAtLineY(L.facon - L.vh * 0.02), L.path.sAtLineY(L.takeoff + L.vh * 0.2)),
          dRunway: "",
        },
      });
      if (keep && old && y > 0) {
        // garde la même place dans la même séquence, sans saut de l'avion
        const a = (l: Layout) => [0, l.land, l.facon, l.dest, l.takeoff, l.trip, l.footer, l.total];
        const o = a(old);
        const n = a(L);
        let i = 0;
        while (i < o.length - 2 && y >= o[i + 1]) i++;
        const to = n[i] + ((y - o[i]) / (o[i + 1] - o[i] || 1)) * (n[i + 1] - n[i]);
        if (Math.abs(to - y) > 1) scroller.jump(to);
      }
      ScrollTrigger.refresh();
    };
    refresh(false);

    // source de vérité : la position de défilement donnée par ScrollTrigger
    const st = ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => void (live.scroll = s.scroll()) });
    live.scroll = window.scrollY;
    lenis?.on("scroll", ScrollTrigger.update);

    const fallbackState = createState();
    let last = 0;
    const tick = (t: number) => {
      if (document.hidden) return;
      lenis?.raf(t * 1000);
      live.scroll = Math.max(0, window.scrollY);
      if (hasRender()) runRender(performance.now());
      else if (live.layout) {
        // sans WebGL, les contenus animés suivent le même état
        computeFlight(live.layout, live.scroll, fallbackState);
        for (const f of live.listeners) f(fallbackState, live.layout, live.scroll, Math.min(0.1, t - last));
      }
      last = t;
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    let timer = 0;
    const onResize = () => {
      const vw = document.documentElement.clientWidth;
      const vh = document.querySelector<HTMLElement>(".jauge")?.getBoundingClientRect().height ?? 0;
      // la barre d'adresse mobile ne change que innerHeight : on l'ignore
      if (vw === width && Math.abs(vh - height) < 2) return;
      clearTimeout(timer);
      timer = window.setTimeout(() => refresh(true), 140);
    };
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(() => {
      if (!live.layout) return;
      const L = measure();
      if (L && (Math.abs(L.total - live.layout.total) > 2 || Math.abs(L.takeoff - live.layout.takeoff) > 1)) refresh(false);
    });
    ro.observe(document.body);
    void document.fonts?.ready.then(() => refresh(true));

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      live.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      live.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    // ancres internes, y compris celle de l'adresse
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href^='#']");
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      const id = a.getAttribute("href")!.slice(1);
      if (scroller.toAnchor(id, a.classList.contains("evitement"))) {
        e.preventDefault();
        history.replaceState(null, "", id ? `#${id}` : location.pathname);
      }
    };
    document.addEventListener("click", onClick);
    if (location.hash) requestAnimationFrame(() => scroller.toAnchor(location.hash.slice(1), true));

    const onReduce = () => location.reload();
    mqR.addEventListener("change", onReduce);

    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("click", onClick);
      mqR.removeEventListener("change", onReduce);
      clearTimeout(timer);
      ro.disconnect();
      st.kill();
      lenis?.destroy();
      scroller.lenis = null;
    };
  }, []);

  return gl === "ok" ? <SceneCanvas /> : null;
}
