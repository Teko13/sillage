import * as THREE from "three";
import { clamp, lerp } from "./geometry";
import { COMPOSITE_FRAG, FOG_FRAG, FULL_VERT, NOISE_BAKE, SKY_FRAG } from "./shaders";
import type { FlightState } from "./flight";

const c = (h: string) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
type Pal = Record<"uZenith" | "uMid" | "uLow" | "uHorizon" | "uSunCol" | "uLit" | "uShade" | "uDeep", THREE.Color> & { sun: THREE.Vector3; stars: number };

/** Aube, soir, nuit : trois ambiances interpolées. */
const PALS: Pal[] = [
  { uZenith: c("#8f97cc"), uMid: c("#A9A3D6"), uLow: c("#EFA3A6"), uHorizon: c("#FFC7A0"), uSunCol: c("#ffd9a8"), uLit: c("#fff0e2"), uShade: c("#a49ccd"), uDeep: c("#a9b0cf"), sun: new THREE.Vector3(0.9, 0.105, -0.36).normalize(), stars: 0 },
  { uZenith: c("#3a4a80"), uMid: c("#7b6ba4"), uLow: c("#e08a8c"), uHorizon: c("#ffb585"), uSunCol: c("#ffb070"), uLit: c("#ffcbb0"), uShade: c("#6a6096"), uDeep: c("#5f6493"), sun: new THREE.Vector3(-0.34, 0.07, -0.93).normalize(), stars: 0 },
  { uZenith: c("#081622"), uMid: c("#0a1a27"), uLow: c("#123240"), uHorizon: c("#c9836b"), uSunCol: c("#5a3428"), uLit: c("#1f3949"), uShade: c("#0c1f2c"), uDeep: c("#0b1c28"), sun: new THREE.Vector3(-0.2, -0.04, -0.97).normalize(), stars: 1 },
];
const COLS = ["uZenith", "uMid", "uLow", "uHorizon", "uSunCol", "uLit", "uShade", "uDeep"] as const;

const quadGeo = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return g;
};
export const premult = {
  transparent: true, depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

export function bakeNoise(gl: THREE.WebGLRenderer, size = 1024) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false,
  });
  const m = new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: NOISE_BAKE, depthTest: false, depthWrite: false });
  runPass(gl, m, rt);
  m.dispose();
  return rt;
}

const passScene = new THREE.Scene();
const passMesh = new THREE.Mesh(quadGeo());
passMesh.frustumCulled = false;
passScene.add(passMesh);
const passCam = new THREE.Camera();
export function runPass(gl: THREE.WebGLRenderer, m: THREE.Material, rt: THREE.WebGLRenderTarget | null) {
  const old = gl.getRenderTarget();
  const sh = gl.shadowMap.autoUpdate;
  gl.shadowMap.autoUpdate = false;
  passMesh.material = m;
  gl.setRenderTarget(rt);
  gl.render(passScene, passCam);
  gl.setRenderTarget(old);
  gl.shadowMap.autoUpdate = sh;
}

export class Sky {
  readonly mat: THREE.ShaderMaterial;
  private comp: THREE.ShaderMaterial;
  private fog: THREE.ShaderMaterial;
  private rt: THREE.WebGLRenderTarget;
  private w = 1;
  private h = 1;
  readonly sun = new THREE.Vector3();
  readonly lit = new THREE.Color();
  private prevClear = new THREE.Color();

  constructor(noise: THREE.Texture, readonly layers: boolean, steps: number) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const u: Record<string, THREE.IUniform> = {
      uNoise: { value: noise }, uInvProj: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Matrix4() },
      uPos: { value: new THREE.Vector3() }, uSun: { value: this.sun }, uDeck: { value: 60 }, uAir: { value: 0 }, uCover: { value: 1 },
      uReveal: { value: 0 }, uSky: { value: 1 }, uCoast: { value: 1e6 }, uStars: { value: 0 }, uTime: { value: 0 }, uSunSize: { value: 0.99955 },
    };
    for (const k of COLS) u[k] = { value: new THREE.Color() };
    this.mat = new THREE.ShaderMaterial({
      uniforms: u, vertexShader: FULL_VERT, fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      defines: layers ? { LAYERS: 1 } : { STEPS: steps },
    });
    this.comp = new THREE.ShaderMaterial({ uniforms: { uMap: { value: this.rt.texture }, uPx: { value: new THREE.Vector2() } }, vertexShader: FULL_VERT, fragmentShader: COMPOSITE_FRAG, ...premult });
    this.fog = new THREE.ShaderMaterial({
      uniforms: { uNoise: { value: noise }, uAmount: { value: 0 }, uFlow: { value: 0 }, uAspect: { value: 1 }, uLit: u.uLit, uShade: u.uShade },
      vertexShader: FULL_VERT, fragmentShader: FOG_FRAG, ...premult,
    });
  }

  resize(w: number, h: number, scale: number) {
    this.w = Math.max(2, Math.round(w * scale));
    this.h = Math.max(2, Math.round(h * scale));
    this.rt.setSize(this.w, this.h);
    this.comp.uniforms.uPx.value.set(1 / this.w, 1 / this.h);
    this.fog.uniforms.uAspect.value = w / h;
  }

  setTime(t: number) {
    const i = Math.min(1, Math.floor(clamp(t, 0, 2)));
    const f = clamp(t - i);
    const a = PALS[i];
    const b = PALS[i + 1];
    const u = this.mat.uniforms;
    for (const k of COLS) (u[k].value as THREE.Color).lerpColors(a[k], b[k], f);
    this.sun.copy(a.sun).lerp(b.sun, f).normalize();
    u.uStars.value = lerp(a.stars, b.stars, f * f);
    this.lit.copy(u.uLit.value as THREE.Color);
  }

  /** crop : zone utile en fraction d'écran (x, y depuis le bas, largeur, hauteur). */
  render(gl: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, s: FlightState, time: number, crop: THREE.Vector4 | null) {
    const u = this.mat.uniforms;
    u.uInvProj.value.copy(cam.projectionMatrixInverse);
    u.uCam.value.copy(cam.matrixWorld);
    u.uPos.value.copy(cam.position);
    u.uDeck.value = s.deck;
    u.uAir.value = s.air + time * 9;
    u.uCover.value = s.cover;
    u.uReveal.value = s.reveal;
    u.uSky.value = s.sky;
    u.uCoast.value = s.coast;
    u.uTime.value = time;
    const oc = gl.getClearAlpha();
    gl.getClearColor(this.prevClear);
    if (crop) {
      this.rt.scissorTest = true;
      this.rt.scissor.set(Math.floor(crop.x * this.w), Math.floor(crop.y * this.h), Math.ceil(crop.z * this.w) + 1, Math.ceil(crop.w * this.h) + 1);
    } else {
      this.rt.scissorTest = false;
    }
    runPass(gl, this.mat, this.rt);
    gl.setClearColor(this.prevClear, oc);
    runPass(gl, this.comp, null);
  }

  renderFog(gl: THREE.WebGLRenderer, amount: number, flow: number) {
    this.fog.uniforms.uAmount.value = amount;
    this.fog.uniforms.uFlow.value = flow;
    runPass(gl, this.fog, null);
  }

  dispose() {
    this.rt.dispose();
    this.mat.dispose();
    this.comp.dispose();
    this.fog.dispose();
  }
}
