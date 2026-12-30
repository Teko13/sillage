import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { gridSurface, range } from "./geometry";

const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** Toit à croupe, pentes légèrement creusées et coins relevés. */
function roof(w: number, d: number, h: number, lift: number) {
  const f = (u: number, v: number): [number, number, number] => {
    const x = u * 2 - 1, z = v * 2 - 1;
    const r = Math.max(Math.abs(x), Math.abs(z));
    const k = 1 - r;
    const y = h * Math.pow(k, 1.45) + lift * Math.pow(Math.abs(x * z), 4);
    return [x * w * (1 - 0.0 * k), y, z * d];
  };
  const g = gridSurface(f, range(0, 1, 12), range(0, 1, 12));
  const n = g.attributes.normal;
  if (n.getY(6 * 13 + 3) < 0) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
const paint = (g: THREE.BufferGeometry, c: string) => {
  const k = new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace);
  const a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([k.r * k.r, k.g * k.g, k.b * k.b], i);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.deleteAttribute("uv");
  return g;
};
const box = (w: number, h: number, d: number, y: number) => {
  const g = new THREE.BoxGeometry(w * 2, h, d * 2);
  g.translate(0, y + h / 2, 0);
  return g;
};

/** Toits sombres, temple et pagode originale à cinq étages, posés dans la vallée. */
export function buildTown(uniforms: Record<string, THREE.IUniform>, shade: string, mobile: boolean) {
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 color; varying vec3 vC,vN,wp;
      void main(){ mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
      m=m*instanceMatrix;
      #endif
      vec4 w=m*vec4(position,1.); wp=w.xyz; vN=normalize(mat3(m)*normal); vC=color; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `precision highp float; varying vec3 vC,vN,wp; uniform sampler2D uL; ${shade}
      void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=N; float nl=max(dot(N,uSunDir),0.); float sh=mix(.55,1.,texture2D(uL,wp.xz/8.+.5).r);
      vec3 sky=uZen*uZen*.95+uHaze*uHaze*.35; vec3 c=vC*(uSunCol*nl*sh*2.05+sky*(.5+.5*N.y)+uSunCol*.10);
      vec3 H=normalize(uSunDir+normalize(uEye-wp)); c+=uSunCol*pow(max(dot(N,H),0.),24.)*.16;
      gl_FragColor=vec4(tone(fog(c,wp)),1.); }`,
  });
  const root = new THREE.Group();
  const house = mergeGeometries([paint(box(0.8, 0.5, 0.62, 0), "#8a6f57").toNonIndexed(), (() => { const g = roof(1, 0.84, 0.52, 0.05); g.translate(0, 0.5, 0); return paint(g, "#4d565e").toNonIndexed(); })()]);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const list: THREE.Matrix4[] = [];
  const step = mobile ? 0.098 : 0.082;
  for (let i = -16; i <= 16; i++)
    for (let j = -10; j <= 12; j++) {
      const x = i * step + 0.05 + (rnd(i * 7 + j) - 0.5) * 0.018;
      const z = 0.75 + j * step + (rnd(i + j * 13) - 0.5) * 0.018;
      const r = Math.hypot((x - 0.05) * 0.62, (z - 0.75) * 0.86);
      if (r > 0.45 || (Math.abs(x + 0.1) < 0.2 && Math.abs(z - 0.72) < 0.23) || rnd(i * 31 + j * 17) < 0.17 || i % 5 === 0) continue;
      const s = 0.029 + rnd(i * 3 + j * 5) * 0.012;
      M.compose(P.set(x, 0, z), Q.setFromAxisAngle(Y, (rnd(i + j * 3) > 0.5 ? 0 : Math.PI / 2) + 0.04), S.set(s, s * (0.8 + rnd(i * j) * 0.4), s));
      list.push(M.clone());
    }
  const inst = new THREE.InstancedMesh(house, mat, list.length);
  list.forEach((m, i) => inst.setMatrixAt(i, m));
  inst.frustumCulled = false;
  root.add(inst);
  /* pagode */
  const parts: THREE.BufferGeometry[] = [paint(box(0.074, 0.016, 0.074, 0), "#b9ad9a").toNonIndexed()];
  let y = 0.016;
  for (let i = 0; i < 5; i++) {
    const w = 0.047 - i * 0.0052;
    parts.push(paint(box(w, 0.036, w, y), "#8d3f2c").toNonIndexed());
    parts.push(paint(box(w * 1.12, 0.004, w * 1.12, y + 0.005), "#d9c7a8").toNonIndexed());
    y += 0.032;
    const g = roof(w * 1.95, w * 1.95, 0.022, 0.014);
    g.translate(0, y, 0);
    parts.push(paint(g, "#434c54").toNonIndexed());
    y += 0.014;
  }
  const mast = new THREE.CylinderGeometry(0.0016, 0.0026, 0.085, 8);
  mast.translate(0, y + 0.045, 0);
  parts.push(paint(mast, "#a4814a").toNonIndexed());
  const pagoda = new THREE.Mesh(mergeGeometries(parts), mat);
  pagoda.position.set(-0.2, 0, 0.72);
  pagoda.scale.setScalar(1.35);
  pagoda.rotation.y = 0.3;
  root.add(pagoda);
  /* pavillon du temple */
  const hall = [paint(box(0.105, 0.012, 0.075, 0), "#b9ad9a").toNonIndexed(), paint(box(0.085, 0.045, 0.056, 0.012), "#8d3f2c").toNonIndexed()];
  const g = roof(0.135, 0.098, 0.066, 0.018);
  g.translate(0, 0.055, 0);
  hall.push(paint(g, "#3f4850").toNonIndexed());
  const temple = new THREE.Mesh(mergeGeometries(hall), mat);
  temple.position.set(0.02, 0, 0.66);
  temple.rotation.y = 0.3;
  root.add(temple);
  root.traverse((o) => (o.frustumCulled = false));
  return root;
}
