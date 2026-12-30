import * as THREE from "three";
import { LOOP_SIZE, loopSample, type FlightState } from "./flight";
import { premult } from "./sky";

/** Le sillage : un ruban toujours face à l'œil, net à la source, dissipé au loin. */
const N = 160;
export class Trail {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private tan: Float32Array;
  private geo = new THREE.BufferGeometry();
  readonly mat: THREE.ShaderMaterial;
  private s = { x: 0, z: 0, yaw: 0 };

  constructor(noise: THREE.Texture) {
    const n = (N + 1) * 2 * 2;
    this.pos = new Float32Array(n * 3);
    this.tan = new Float32Array(n * 3);
    const side = new Float32Array(n * 3);
    const idx: number[] = [];
    for (let e = 0; e < 2; e++)
      for (let i = 0; i <= N; i++)
        for (let j = 0; j < 2; j++) {
          const k = (e * (N + 1) + i) * 2 + j;
          side.set([j ? 1 : -1, 0, e], k * 3);
          if (i < N && j === 0) idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
        }
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("tan", new THREE.BufferAttribute(this.tan, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("side", new THREE.BufferAttribute(side, 3));
    const dist = new Float32Array(n);
    this.geo.setAttribute("dist", new THREE.BufferAttribute(dist, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uNoise: { value: noise }, uOpacity: { value: 0 }, uAir: { value: 0 }, uSpread: { value: 1 }, uLen: { value: 600 }, uTint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `
        attribute vec3 tan; attribute vec3 side; attribute float dist; varying vec2 vQ; varying float vD; uniform float uSpread, uLen;
        void main(){
          vec3 toEye=normalize(cameraPosition-position);
          vec3 t=normalize(tan);
          vec3 s=cross(t,toEye); float l=length(s); s=l>1e-3?s/l:vec3(1.,0.,0.);
          float w=(.26+.034*pow(dist,.86))*uSpread;
          vQ=vec2(side.x,dist); vD=dist/uLen;
          gl_Position=projectionMatrix*viewMatrix*vec4(position+s*side.x*w,1.);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float; varying vec2 vQ; varying float vD; uniform sampler2D uNoise; uniform float uOpacity,uAir; uniform vec3 uTint;
        void main(){
          float n=texture2D(uNoise,vec2(vQ.x*.05+.3,(vQ.y-uAir)*.006)).g;
          float m=texture2D(uNoise,vec2(vQ.x*.16,(vQ.y-uAir)*.021)).b;
          float e=1.-abs(vQ.x);
          float body=smoothstep(0.,.55+vD*.4,e-(.75-n-m*.3)*.55*smoothstep(0.,.25,vD));
          float a=body*smoothstep(0.,.006,vD)*pow(max(1.-vD,0.),1.5)*uOpacity*mix(.95,.55,smoothstep(0.,.5,vD));
          gl_FragColor=vec4(uTint*a,a);
        }`,
      ...premult, depthTest: true, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
  }

  update(s: FlightState, viewH: number, mobile: boolean, tint: THREE.Color) {
    const vis = s.trail > 0.01;
    this.mesh.visible = vis;
    if (!vis) return;
    const looping = s.trailLoop >= 0;
    const len = looping && !s.trailFar ? viewH * 3.4 : 620;
    this.mat.uniforms.uLen.value = len;
    this.mat.uniforms.uOpacity.value = s.trail * 0.9;
    this.mat.uniforms.uAir.value = s.air;
    this.mat.uniforms.uSpread.value = looping ? 0.92 : 1;
    (this.mat.uniforms.uTint.value as THREE.Color).copy(tint);
    const size = viewH * LOOP_SIZE(mobile);
    const d = this.geo.attributes.dist.array as Float32Array;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const rx = fz, rz = -fx;
    loopSample(s.trailLoop, size, this.s);
    // décalage entre la courbe théorique et l'avion : nul pendant la boucle, puis étiré vers l'horizon
    const ox = s.pos.x - this.s.x;
    const oz = s.pos.z - this.s.z;
    const oy = s.pos.y;
    const straight = s.trailFar;
    for (let e = 0; e < 2; e++) {
      const sd = e ? 1 : -1;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const q = t * t * len;
        const merge = 5 * Math.exp(-q / 90) + 0.6;
        let x: number, y: number, z: number, tx: number, tz: number;
        if (looping && !straight) {
          const u = s.trailLoop - (q + 5) / size;
          loopSample(u, size, this.s);
          tx = Math.sin(this.s.yaw);
          tz = Math.cos(this.s.yaw);
          x = this.s.x + ox + tz * merge * sd;
          z = this.s.z + oz - tx * merge * sd;
          y = oy - 1.6;
        } else {
          x = s.pos.x - fx * (q + 4) + rx * merge * sd;
          z = s.pos.z - fz * (q + 4) + rz * merge * sd;
          y = oy - 1.6 - Math.sin(s.pitch) * q * 0.9;
          tx = fx;
          tz = fz;
        }
        for (let j = 0; j < 2; j++) {
          const k = (e * (N + 1) + i) * 2 + j;
          this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
          this.tan[k * 3] = tx; this.tan[k * 3 + 1] = 0; this.tan[k * 3 + 2] = tz;
          d[k] = q;
        }
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.tan.needsUpdate = true;
    this.geo.attributes.dist.needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
