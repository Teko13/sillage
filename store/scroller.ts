import type Lenis from "lenis";
import { live } from "./live";

/** Défilement programmé : ancres, sauts, blocage pendant les vues plein écran. */
export const scroller = {
  lenis: null as Lenis | null,
  locked: 0,

  jump(y: number) {
    if (this.lenis) this.lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
    live.scroll = y;
  },

  to(y: number, instant = false) {
    if (instant || !this.lenis) return this.jump(y);
    const d = Math.abs(y - window.scrollY) / window.innerHeight;
    this.lenis.scrollTo(y, { duration: Math.min(3.2, 0.9 + d * 0.24), easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
  },

  toAnchor(id: string, instant = false) {
    const L = live.layout;
    const el = id ? document.getElementById(id) : document.body;
    if (!el) return false;
    let y = id ? el.getBoundingClientRect().top + window.scrollY : 0;
    if (L) {
      if (id === "notre-facon") y = L.facon - L.vh * 0.08;
      if (id === "mon-voyage") y = (document.getElementById("billet")?.getBoundingClientRect().top ?? 0) + window.scrollY - (L.mobile ? 72 : 96);
      if (id === "atterrissage") y = L.land + L.vh * 0.1;
    }
    this.to(Math.max(0, y), instant);
    if (id) {
      // le clavier suit la vue
      const f = el.querySelector<HTMLElement>("h1, h2, h3") ?? el;
      if (!f.hasAttribute("tabindex")) f.setAttribute("tabindex", "-1");
      f.style.outline = "none";
      f.focus({ preventScroll: true });
    }
    return true;
  },

  /** Bloque le défilement sans toucher à la mise en page (aucun décalage de barre). */
  lock() {
    if (this.locked++ > 0) return;
    this.lenis?.stop();
    window.addEventListener("wheel", stop, { passive: false });
    window.addEventListener("touchmove", stop, { passive: false });
    window.addEventListener("keydown", stopKeys);
  },
  unlock() {
    if (this.locked === 0 || --this.locked > 0) return;
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchmove", stop);
    window.removeEventListener("keydown", stopKeys);
    this.lenis?.start();
  },
};

function stop(e: Event) {
  if ((e.target as Element | null)?.closest?.("[data-defile]")) return;
  e.preventDefault();
}
function stopKeys(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  if (["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"].includes(e.key)) e.preventDefault();
  if (e.key === " " && t.tagName !== "BUTTON" && t.tagName !== "A") e.preventDefault();
}
