import * as THREE from "three";
import type { LightSprite } from "./airframe";
import { premult } from "./sky";

function instancedQuads(n: number) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = n;
  return g;
}

/** Feux de position et feux clignotants. */
export class Lights {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  constructor(list: LightSprite[]) {
    const g = instancedQuads(list.length);
    g.setAttribute("aPos", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.pos.toArray())), 3));
    g.setAttribute("aCol", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.color.toArray())), 3));
    g.setAttribute("aInfo", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [l.size, l.kind === "strobe" ? 1 : l.kind === "beacon" ? 2 : 0])), 2));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uGain: { value: 1 }, uSize: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aPos,aCol; attribute vec2 aInfo; varying vec2 vQ; varying vec3 vC; uniform float uTime,uSize,uGain;
        void main(){
          vQ=position.xy; float t=uTime;
          float on=1.;
          if(aInfo.y>1.5) on=pow(max(0.,sin(t*2.6)),10.);
          else if(aInfo.y>.5){ float c=mod(t,1.9); on=smoothstep(.0,.02,c)*smoothstep(.09,.03,c)+smoothstep(.16,.18,c)*smoothstep(.25,.19,c); }
          vC=aCol*on*uGain;
          vec4 p=modelViewMatrix*vec4(aPos,1.); float sc=length(modelMatrix[0].xyz);
          p.xyz+=normalize(-p.xyz)*.9*sc; p.xy+=position.xy*aInfo.x*uSize*sc*clamp(-p.z/(26.*sc),.2,1.);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float; varying vec2 vQ; varying vec3 vC;
        void main(){ float d=length(vQ); float g=exp(-d*d*7.)*(1.-smoothstep(.8,1.,d)); float c=smoothstep(.16,.06,d);
          vec3 col=vC*g*.55+mix(vC,vec3(1.),.6)*c*min(1.,max(vC.r,max(vC.g,vC.b))); float a=clamp(max(col.r,max(col.g,col.b))*.55,0.,1.); gl_FragColor=vec4(col,a); }`,
      ...premult, depthTest: true,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
    this.mesh.renderOrder = 5;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

/** Deux petites bouffées de fumée au toucher des roues, attachées au sol. */
export class Puffs {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  constructor(noise: THREE.Texture) {
    const n = 18;
    const g = instancedQuads(n);
    const a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const h = (k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
      a.set([i % 2 ? 1 : -1, h(1), h(2), h(3)], i * 4);
    }
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(a, 4));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uNoise: { value: noise }, uT: { value: 0 }, uAt: { value: new THREE.Vector2() } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; varying vec2 vQ; varying float vA; varying float vS; uniform float uT; uniform vec2 uAt;
        void main(){
          vQ=position.xy; vS=aSeed.z;
          float delay=aSeed.y*.16; float t=clamp((uT-delay)/(1.-delay),0.,1.);
          float e=1.-pow(1.-t,2.6);
          vec3 c=vec3(uAt.x+aSeed.x*(2.95+(aSeed.z-.3)*2.6*e), .5+1.6*e, uAt.y+(aSeed.y-.35)*1.6*4.*aSeed.y-e*2.6*aSeed.w);
          vA=smoothstep(0.,.05,t)*pow(1.-t,1.7);
          float s=.7+4.4*e*(.6+aSeed.w*.7);
          vec4 p=viewMatrix*vec4(c,1.); p.xy+=position.xy*s; gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: /* glsl */ `
        precision highp float; varying vec2 vQ; varying float vA; varying float vS; uniform sampler2D uNoise;
        void main(){ float d=length(vQ); float n=texture2D(uNoise,vQ*.055+vS).g; float a=smoothstep(1.,.1,d+(.6-n)*.9)*vA*.8; gl_FragColor=vec4(vec3(.985,.98,.965)*a*mix(.86,1.,n),a); }`,
      ...premult, depthTest: true,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
    this.mesh.renderOrder = 4;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}
