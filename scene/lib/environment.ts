import * as THREE from "three";

export type EnvPalette = { zenith: string; mid: string; horizon: string; ground: string; sun: string; sunDir: [number, number, number]; sunPower: number };

/** Petit ciel de studio, uniquement destiné aux reflets de la peinture. */
export function makeEnvironment(gl: THREE.WebGLRenderer, p: EnvPalette) {
  const pm = new THREE.PMREMGenerator(gl);
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      a: { value: new THREE.Color(p.zenith) },
      b: { value: new THREE.Color(p.mid) },
      c: { value: new THREE.Color(p.horizon) },
      g: { value: new THREE.Color(p.ground) },
      s: { value: new THREE.Color(p.sun) },
      d: { value: new THREE.Vector3(...p.sunDir).normalize() },
      k: { value: p.sunPower },
    },
    vertexShader: `varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      varying vec3 v; uniform vec3 a,b,c,g,s,d; uniform float k;
      void main(){
        vec3 r = normalize(v);
        vec3 col = mix(c, b, smoothstep(0.,.38,r.y));
        col = mix(col, a, smoothstep(.3,.95,r.y));
        col = mix(col, g, smoothstep(.02,-.16,r.y));
        float m = max(dot(r,d),0.);
        col += s*(pow(m,220.)*k + pow(m,12.)*k*.035);
        // grande nappe de nuages hauts : un reflet doux et large sur le dos de l'avion
        float band = smoothstep(.55,.0,abs(r.x*.8+r.z*.35-.18))*smoothstep(.35,.9,r.y);
        col += band*.22;
        gl_FragColor = vec4(col,1.);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  scene.add(m);
  const rt = pm.fromScene(scene, 0.012);
  m.geometry.dispose();
  mat.dispose();
  pm.dispose();
  return rt.texture;
}
