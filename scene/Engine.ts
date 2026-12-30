import * as THREE from "three";
import type { DestinationId } from "@/config/destinations";
import { live } from "@/store/live";
import { useDestinations } from "@/store/useDestinations";
import { useFlight } from "@/store/useFlight";
import { Airplane, SEAT_WINDOW, wingSpine } from "./lib/airframe";
import { Cabin, HOLE, WALL_X } from "./lib/cabin";
import { makeEnvironment } from "./lib/environment";
import { computeFlight, createState, stillScroll, type FlightState, type Layout } from "./lib/flight";
import { Lights, Puffs } from "./lib/fx";
import { clamp, lerp, smooth } from "./lib/geometry";
import { GroundShadow } from "./lib/shadow";
import { bakeNoise, Sky } from "./lib/sky";
import { Terrain } from "./lib/terrain";
import { Trail } from "./lib/trail";

const SUN_AIR = new THREE.Vector3(0.9, 0.16, -0.36).normalize();
const SUN_PAGE = new THREE.Vector3(0.62, 0.72, -0.42).normalize();
const WARM = new THREE.Color("#ffd3ad");
const DAY = new THREE.Color("#fff0dd");
const DUSK = new THREE.Color("#ffc4a6");
const NIGHT = new THREE.Color("#5f86a8");

export type EngineOptions = { mobile: boolean; reduced: boolean; fontFamily: string; modelUrl?: string };

/**
 * Le moteur : une seule position de défilement → un seul état → une image.
 * React ne fait que le monter ; rien ici ne provoque de rendu d'interface.
 */
export class Engine {
  readonly cam = new THREE.PerspectiveCamera(28, 1, 0.5, 4000);
  private cabinCam = new THREE.PerspectiveCamera(50, 1, 0.004, 60);
  private pageCam = new THREE.PerspectiveCamera(28, 1, 0.5, 800);
  private world = new THREE.Scene();
  private plane!: Airplane;
  private lights!: Lights;
  private puffs!: Puffs;
  private trail!: Trail;
  private sky!: Sky;
  private cabin: Cabin | null = null;
  private shadow!: GroundShadow;
  private terrain!: Terrain;
  private noise!: THREE.WebGLRenderTarget;
  private env: { dawn: THREE.Texture; page: THREE.Texture; dusk: THREE.Texture } | null = null;
  private sun = new THREE.DirectionalLight("#fff0dd", 2.4);
  private sunDir = new THREE.Vector3();
  readonly state: FlightState = createState();
  private y = 0;
  private first = true;
  private light = 0;
  private lookX = 0;
  private lookY = 0;
  private w = 1;
  private h = 1;
  private crop = new THREE.Vector4();
  private v = new THREE.Vector3();
  private tl = new THREE.Vector3();
  private tr = new THREE.Vector3();
  private col = new THREE.Color();
  private outside = new THREE.Color();
  private outsideSun = new THREE.Color();
  private outsideDir = new THREE.Vector3();
  private stillKey = -1;
  private stillFade = 1;
  private queue: (() => void)[] = [];
  private booted = false;
  private skyScale: number;
  private shots = new Set<DestinationId>();
  private lastRender = "";

  constructor(private gl: THREE.WebGLRenderer, private o: EngineOptions) {
    gl.autoClear = false;
    gl.setClearColor(0x000000, 0);
    gl.toneMapping = THREE.NeutralToneMapping;
    gl.toneMappingExposure = 1;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    gl.info.autoReset = true;
    this.skyScale = o.mobile ? 0.42 : 0.5;
    this.noise = bakeNoise(gl, o.mobile ? 512 : 1024);
    this.sky = new Sky(this.noise.texture, o.mobile, 60);
    this.cabin = new Cabin(this.noise.texture);
    this.terrain = new Terrain(gl, this.noise.texture, o.mobile);
    // la suite se construit par tranches, derrière le rideau baissé
    this.queue.push(
      () => this.buildPlane(),
      () => this.buildLight(),
      () => {
        this.shadow = new GroundShadow(o.mobile ? 384 : 512);
        this.trail = new Trail(this.noise.texture);
        this.puffs = new Puffs(this.noise.texture);
        this.world.add(this.trail.mesh, this.puffs.mesh);
        for (const c of [this.cam, this.pageCam]) c.layers.enable(1);
      },
      () => {
        this.booted = true;
      },
    );
  }

  private buildPlane() {
    this.plane = new Airplane(this.o.fontFamily, this.o.mobile ? 0.7 : 1);
    this.lights = new Lights(this.plane.lights);
    this.plane.group.add(this.lights.mesh);
    this.plane.group.rotation.order = "YXZ";
    this.world.add(this.plane.group);
    if (this.o.modelUrl) void this.loadModel(this.o.modelUrl);
  }

  /** Facultatif : remplace la cellule générée par un modèle glTF à la même échelle et au même repère. */
  private async loadModel(url: string) {
    try {
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const g = await new GLTFLoader().loadAsync(url);
      for (const c of [...this.plane.group.children]) if (c !== this.lights.mesh) c.visible = false;
      g.scene.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      this.plane.group.add(g.scene);
    } catch {
      console.warn("[sillage] modèle introuvable, l'avion généré est conservé.");
    }
  }

  private buildLight() {
    const gl = this.gl;
    this.env = {
      dawn: makeEnvironment(gl, { zenith: "#a9add6", mid: "#e3c0cc", horizon: "#ffd0a8", ground: "#e9d6d8", sun: "#ffdcb4", sunDir: [0.9, 0.2, -0.36], sunPower: 16 }),
      page: makeEnvironment(gl, { zenith: "#aebfe0", mid: "#dfe0ea", horizon: "#ffd9bd", ground: "#cfd9d2", sun: "#ffe6cc", sunDir: [0.62, 0.72, -0.42], sunPower: 14 }),
      dusk: makeEnvironment(gl, { zenith: "#4a5890", mid: "#8d79ae", horizon: "#ffab86", ground: "#6a6394", sun: "#ff9c6c", sunDir: [-0.34, 0.14, -0.93], sunPower: 16 }),
    };
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.setScalar(this.o.mobile ? 1024 : 2048);
    const c = s.shadow.camera;
    c.left = c.bottom = -21;
    c.right = c.top = 21;
    c.near = 10;
    c.far = 110;
    s.shadow.normalBias = 0.04;
    s.shadow.bias = -0.0004;
    s.shadow.radius = 3;
    this.world.add(s, s.target);
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.sky.resize(w, h, this.skyScale);
    this.lastRender = "";
  }

  private applyCamera(cam: THREE.PerspectiveCamera, s: FlightState, near: number, far: number) {
    cam.fov = s.fov;
    cam.aspect = this.w / this.h;
    cam.near = near;
    cam.far = far;
    cam.updateProjectionMatrix();
    // décentrement optique : le hublot reste de face, même placé en haut de l'écran
    if (s.shiftX || s.shiftY) {
      cam.projectionMatrix.elements[8] -= s.shiftX * 2;
      cam.projectionMatrix.elements[9] -= s.shiftY * 2;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    cam.position.copy(s.camPos);
    cam.quaternion.copy(s.camQuat);
    cam.updateMatrixWorld(true);
  }

  /** Rectangle du hublot à l'écran, pour ne calculer le ciel que là où il se voit. */
  private windowRect(out: THREE.Vector4) {
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.v.set(WALL_X, SEAT_WINDOW[1] + b * HOLE.h * 1.04, SEAT_WINDOW[2] + a * HOLE.w * 1.04).add(this.state.pos).project(this.cabinCam);
      x0 = Math.min(x0, this.v.x); x1 = Math.max(x1, this.v.x);
      y0 = Math.min(y0, this.v.y); y1 = Math.max(y1, this.v.y);
    }
    const a = clamp(x0 * 0.5 + 0.5), b = clamp(y0 * 0.5 + 0.5);
    out.set(a, b, clamp(x1 * 0.5 + 0.5) - a, clamp(y1 * 0.5 + 0.5) - b);
  }

  /** Position du hublot en pixels d'écran, pour y poser la poignée HTML. */
  readonly windowPx = { x: 0, y: 0, w: 0, h: 0 };

  frame(dt: number, time: number) {
    const L = live.layout;
    if (!L) return;
    const gl = this.gl;
    const job = this.queue.shift();
    if (job) job();

    /* 1. Une position de défilement, amortie en vol, exacte au sol */
    let target = live.hold ? Math.min(live.scroll, 0) : live.scroll;
    const reduced = this.o.reduced;
    if (reduced) {
      const key = stillScroll(L, target);
      if (key !== this.stillKey) {
        this.stillFade = this.stillKey < 0 ? 1 : 0;
        this.stillKey = key;
      }
      this.stillFade = Math.min(1, this.stillFade + dt / 0.35);
      target = key;
    }
    if (this.first || reduced || Math.abs(target - this.y) > L.vh * 2.4) {
      this.y = target;
      this.first = false;
    } else {
      const air = Math.max(1 - smooth(L.touch - L.vh * 0.5, L.touch - L.vh * 0.04, target), smooth(L.takeoff + L.vh * 0.6, L.takeoff + L.vh * 1.1, target));
      if (air < 0.01) this.y = target;
      else this.y += (target - this.y) * (1 - Math.exp(-dt * lerp(60, 8, air)));
      if (Math.abs(target - this.y) < 0.05) this.y = target;
    }
    const s = computeFlight(L, this.y, this.state);
    // avec les animations réduites, l'avion garé reste à sa place dans la page
    if (reduced && s.sky === 0) s.pos.z += (this.y - live.scroll) / L.k - (this.y === L.touch ? (L.vh * 0.2) / L.k : 0);
    // un fondu court d'une image fixe à la suivante
    if (reduced) gl.domElement.style.opacity = String(this.stillFade);

    for (const f of live.listeners) f(s, L, reduced ? live.scroll : this.y, dt);
    const D = useDestinations.getState();
    const openT = live.open.t;

    if (!this.booted) {
      // premières images : seule la cabine, rideau baissé
      this.light = 0;
    }

    /* 2. Paysage plein écran : lui seul est calculé */
    if (openT >= 0.999 && D.open) {
      gl.setRenderTarget(null);
      gl.clear();
      this.terrain.render(gl, D.open, null, { time, dt, look: live.look, light: live.daylight.v, still: reduced });
      return;
    }

    /* 3. Lumière générale */
    this.sky.setTime(s.time);
    const dusk = clamp(s.time);
    const night = clamp(s.time - 1);
    this.sunDir.copy(SUN_AIR).lerp(SUN_PAGE, s.sunMix).normalize();
    if (dusk > 0) this.sunDir.lerp(this.v.set(-0.45, 0.42, -0.78).normalize(), dusk).normalize();
    this.world.environment = this.env ? (s.time > 0.42 ? this.env.dusk : s.sunMix > 0.72 ? this.env.page : this.env.dawn) : null;
    this.world.environmentIntensity = lerp(lerp(lerp(0.86, 0.62, s.sunMix), 0.8, dusk), 0.12, night);
    this.sun.color.copy(WARM).lerp(DAY, s.sunMix).lerp(DUSK, dusk).lerp(NIGHT, night);
    this.sun.intensity = lerp(lerp(2.8, 2.3, dusk), 1.1, night);

    /* 4. Rideau, cabine, adaptation de l'œil */
    const px = clamp(live.pointer.x, -1, 1);
    const py = clamp(live.pointer.y, -1, 1);
    const kl = 1 - Math.exp(-dt * 3.2);
    this.lookX += (px - this.lookX) * kl;
    this.lookY += (py - this.lookY) * kl;
    const heroK = s.cabin && !reduced ? clamp(1 - this.y / (L.vh * 0.45)) : 0;
    if (heroK > 0) {
      s.camPos.z += this.lookX * 0.03 * heroK;
      s.camPos.y -= this.lookY * 0.022 * heroK;
    }
    const opened = smooth(0, 1, live.shade.v);
    this.light += (opened - this.light) * (1 - Math.exp(-dt * (opened > this.light ? 3.4 : 7)));
    if (reduced && live.shade.v >= 1) this.light = 1;
    const glare = Math.max(0, opened - this.light);

    const cam = this.cam;
    this.applyCamera(cam, s, s.cabin ? 0.6 : 1, 4000);

    /* 5. Fond : mer de nuages, ou paysage aperçu par le hublot */
    gl.setRenderTarget(null);
    gl.clear();
    const heroView = s.cabin && (D.heroView && this.y < 4 || live.hold && D.heroView) ? D.heroView : null;
    if (s.cabin) this.applyCamera(this.cabinCam, s, 0.004, 60);
    if (s.cabin && L) {
      this.windowRect(this.crop);
      const p = this.windowPx;
      p.x = this.crop.x * this.w; p.w = this.crop.z * this.w;
      p.h = this.crop.w * this.h; p.y = (1 - this.crop.y - this.crop.w) * this.h;
    }
    const inside = s.cabin && s.camPos.x < s.pos.x + WALL_X - 0.12;
    if (heroView) {
      this.terrain.render(gl, heroView, { x: this.windowPx.x - 6, y: this.windowPx.y - 6, w: this.windowPx.w + 12, h: this.windowPx.h + 12 }, {
        time, dt, look: { x: this.lookX * 0.25, y: this.lookY * 0.18 }, light: -1, still: reduced,
      });
      gl.clearDepth();
      this.terrain.ambience(heroView, this.outside, this.outsideSun, this.outsideDir);
    } else {
      if (s.sky > 0.001 && !(s.cabin && live.shade.v <= 0.001 && inside)) this.sky.render(gl, cam, s, reduced ? 0 : time, inside ? this.crop : null);
      this.outside.setRGB(1, 0.86, 0.8);
      this.outsideSun.setRGB(1, 0.76, 0.52);
      this.outsideDir.copy(this.sky.sun);
    }

    if (this.booted) {
      /* 6. L'avion */
      const g = this.plane.group;
      const sig = live.sig;
      const useSig = sig.on && s.time > 1.2;
      g.scale.setScalar(1);
      g.position.copy(s.pos);
      g.rotation.set(-s.pitch, s.yaw, s.roll);
      if (live.depart.t > 0 && s.phase === "trip") {
        const d = live.depart.t * live.depart.t;
        g.position.z -= d * 2400;
        g.position.y += d * 210;
      }
      this.plane.apply(s.parts);
      this.lights.mat.uniforms.uTime.value = reduced ? 1 : time;
      this.lights.mat.uniforms.uGain.value = lerp(0.8, 1.25, dusk);
      this.lights.mat.uniforms.uSize.value = 1;
      this.plane.group.visible = s.planeVisible && !useSig;
      this.puffs.mesh.visible = s.puff >= 0 && !reduced;
      if (s.puff >= 0) {
        this.puffs.mat.uniforms.uT.value = clamp(s.puff / (L.vh * 0.7));
        const gy = L.touch + 0.44 * L.vh;
        this.puffs.mat.uniforms.uAt.value.set(0, (gy - this.y - L.ch / 2) / L.k - 1.6);
      }
      this.col.copy(this.sky.lit).lerp(this.v2c(1, 1, 1), 0.55);
      this.trail.update(s, L.ch / L.k, L.mobile, this.col);
      if (heroView) {
        // l'aile prend la lumière du lieu survolé
        this.sun.color.copy(this.outsideSun);
        this.world.environmentIntensity *= clamp(this.outside.g * 1.1, 0.12, 1);
        this.sun.intensity *= clamp(this.outsideSun.r, 0.1, 1);
      }
      this.sun.position.copy(this.sunDir).multiplyScalar(60).add(s.pos);
      this.sun.target.position.copy(s.pos);
      this.world.updateMatrixWorld(true);
      const w = this.world;
      if (s.shadow > 0.002 && this.plane.group.visible) {
        const t = wingSpine(13.75);
        this.tl.set(t.p[0], 0, t.p[2]).applyMatrix4(g.matrixWorld);
        this.tr.set(-t.p[0], 0, t.p[2]).applyMatrix4(g.matrixWorld);
        this.shadow.update(gl, w, g, this.sunDir, s.alt, s.shadow, { l: this.tl, r: this.tr }, 0.15 * s.glow);
        gl.render(this.shadow.scene, cam);
      }
      if (this.plane.group.visible || this.puffs.mesh.visible) gl.render(w, cam);

      /* 7. Nuages de premier plan */
      if (s.fog > 0.002) this.sky.renderFog(gl, s.fog, this.y);

      /* 8. L'avion de la signature, minuscule, au bout de sa vapeur */
      if (useSig && !reduced) this.signature(L);
    }

    /* 9. La cabine, toujours au premier plan */
    if (s.cabin && this.cabin) {
      gl.clearDepth();
      this.cabin.update({ shade: live.shade.v, light: this.light, glare, out: this.outside, sun: this.outsideDir, sunColor: this.outsideSun, planePos: s.pos, cam: this.cabinCam });
      gl.render(this.cabin.scene, this.cabinCam);
    }

    /* 10. Le hublot vivant de la paroi des destinations */
    const el = live.windowEl;
    const id = D.open ?? D.active;
    if (el && id) {
      const r = el.getBoundingClientRect();
      const t = openT;
      const x = lerp(r.left, 0, t), y = lerp(r.top, 0, t);
      const rect = { x, y, w: lerp(r.width, this.w, t), h: lerp(r.height, this.h, t) };
      if (rect.y < this.h && rect.y + rect.h > 0) {
        gl.clearDepth();
        this.terrain.render(gl, id, rect, { time, dt, look: live.look, light: D.open ? live.daylight.v : -1, still: reduced });
        live.windowDrawn = id;
      }
    }

    if (this.booted && !this.queue.length) {
      if (!useFlight.getState().ready) this.warm();
      else this.prepareShots(L);
    }
  }

  private c1 = new THREE.Color();
  private v2c(r: number, g: number, b: number) { return this.c1.setRGB(r, g, b); }

  private warm() {
    useFlight.getState().set({ ready: true });
  }

  private signature(L: Layout) {
    const sig = live.sig;
    if (sig.alpha <= 0.01) return;
    const cam = this.pageCam;
    cam.fov = 28;
    cam.aspect = this.w / this.h;
    cam.near = 1;
    cam.far = L.camH * 2;
    cam.position.set(0, L.camH, 0);
    cam.quaternion.setFromAxisAngle(this.v.set(1, 0, 0), -Math.PI / 2);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const g = this.plane.group;
    g.visible = true;
    this.puffs.mesh.visible = false;
    this.trail.mesh.visible = false;
    g.scale.setScalar((sig.size * sig.alpha) / (32 * L.k));
    g.position.set((sig.x - this.w / 2) / L.k, 0, (sig.y - this.h / 2) / L.k);
    // angle d'écran (0 : droite) → cap
    g.rotation.set(-0.12, Math.PI / 2 - sig.angle, sig.bank);
    this.sunDir.set(0.5, 0.6, 0.35).normalize();
    this.sun.position.copy(this.sunDir).multiplyScalar(60).add(g.position);
    this.sun.target.position.copy(g.position);
    this.sun.color.copy(DUSK);
    this.sun.intensity = 2.4;
    this.world.environmentIntensity = 0.55;
    this.lights.mat.uniforms.uSize.value = 5.2;
    this.lights.mat.uniforms.uGain.value = 1.5;
    this.world.updateMatrixWorld(true);
    this.gl.clearDepth();
    this.gl.render(this.world, cam);
  }

  /** Images fixes des hublots : une par image de rendu, pendant le roulage. */
  private shotDelay = 0;
  private prepareShots(L: Layout) {
    const D = useDestinations.getState();
    if (this.shots.size === 6 || live.open.t > 0 || D.active || D.heroView) return;
    const idle = this.y > L.touch - L.vh * 0.2 || this.y < 4;
    if (!idle || live.shade.v < 1 && this.y < 4) return;
    if (++this.shotDelay % 14) return;
    const next = this.terrain.ids.find((i) => !this.shots.has(i));
    if (!next) return;
    this.shots.add(next);
    this.terrain.snapshot(this.gl, next, this.o.mobile ? 300 : 340, this.o.mobile ? 440 : 500).then((url) => {
      if (url) useDestinations.getState().addShot(next, url);
    });
  }

  dispose() {
    this.plane?.dispose();
    this.lights?.dispose();
    this.puffs?.dispose();
    this.trail?.dispose();
    this.sky.dispose();
    this.cabin?.dispose();
    this.shadow?.dispose();
    this.terrain.dispose();
    this.noise.dispose();
    if (this.env) for (const t of Object.values(this.env)) t.dispose();
  }
}
