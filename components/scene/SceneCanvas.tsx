"use client";

import { advance, Canvas, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import type { WebGLRenderer } from "three";
import { Engine } from "@/scene/Engine";
import { registerRender } from "@/store/loop";
import { live } from "@/store/live";
import { useFlight } from "@/store/useFlight";
import { MODEL_URL } from "@/config/scene";

declare global {
  interface Window {
    /** Accès de lecture, utile aux tests et au réglage. */
    __sillage?: { engine: Engine; live: typeof live };
  }
}

function Director() {
  const gl = useThree((s) => s.gl) as WebGLRenderer;
  const size = useThree((s) => s.size);
  const engine = useRef<Engine | null>(null);

  useEffect(() => {
    const { mobile, reduced } = useFlight.getState();
    const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
    let e: Engine;
    try {
      e = new Engine(gl, { mobile, reduced, fontFamily: font, modelUrl: MODEL_URL });
    } catch (err) {
      console.warn("[sillage] scène 3D indisponible, passage aux illustrations.", err);
      useFlight.getState().set({ gl: "none", ready: true });
      return;
    }
    engine.current = e;
    window.__sillage = { engine: e, live };
    const el = gl.domElement;
    const lost = (ev: Event) => {
      ev.preventDefault();
      useFlight.getState().set({ gl: "none", ready: true });
    };
    el.addEventListener("webglcontextlost", lost);
    let last = performance.now();
    const stop = registerRender((now) => {
      const dt = Math.min(0.12, (now - last) / 1000);
      last = now;
      e.frame(dt, now / 1000);
      advance(now);
    });
    return () => {
      stop();
      el.removeEventListener("webglcontextlost", lost);
      e.dispose();
      engine.current = null;
    };
  }, [gl]);

  useEffect(() => {
    engine.current?.resize(size.width, size.height);
  }, [size, gl]);

  return null;
}

export default function SceneCanvas() {
  const mobile = useFlight((s) => s.mobile);
  const max = mobile ? 1.5 : 1.75;
  const [dpr, setDpr] = useState(() => Math.min(max, typeof window === "undefined" ? 1 : window.devicePixelRatio));
  return (
    <div className="scene" aria-hidden="true">
      <Canvas
        frameloop="never"
        dpr={dpr}
        gl={{ antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance", stencil: false }}
        onCreated={(s) => {
          // une passe de rendu enregistrée avec priorité : R3F laisse la main
          s.internal.priority = 1;
        }}
        resize={{ scroll: false, debounce: { scroll: 0, resize: 120 } }}
      >
        <PerformanceMonitor
          flipflops={3}
          onDecline={() => setDpr((d) => Math.max(1, d - 0.25))}
          onIncline={() => setDpr((d) => Math.min(max, window.devicePixelRatio, d + 0.25))}
          onFallback={() => setDpr(1)}
        >
          <Director />
        </PerformanceMonitor>
      </Canvas>
    </div>
  );
}
