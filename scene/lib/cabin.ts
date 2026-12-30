import * as THREE from "three";
import { SEAT_WINDOW, WINDOW_PITCH } from "./airframe";
import { clamp, lerp, superPoint } from "./geometry";
import { premult } from "./sky";

/** Ouverture visible du hublot, demi-largeur et demi-hauteur (m). */
export const HOLE = { w: 0.147, h: 0.216, n: 3.1 };
export const WALL_X = SEAT_WINDOW[0] - 0.09;

/** Profil moulé, du vitrage vers la paroi : [décalage, profondeur vers la cabine, teinte] */
const PROFILE: [number, number, number][] = [
  [0, -0.056, 1], [0.0035, -0.051, 1], [0.0065, -0.0505, 1], [0.0072, -0.049, 0], [0.0095, -0.047, 0],
  [0.016, -0.0385, 0], [0.026, -0.0235, 0], [0.036, -0.0095, 0], [0.044, -0.0005, 0], [0.05, 0.0045, 0],
  [0.057, 0.0072, 0], [0.065, 0.0074, 0], [0.072, 0.0052, 0], [0.077, 0.001, 0], [0.0795, -0.0022, 0.55],
  [0.0815, -0.0024, 0.7], [0.0835, -0.0016, 0.35], [0.087, -0.0002, 0], [0.092, 0.0002, 0],
];

function cellGeometry(NA = 176) {
  const pos: number[] = [];
  const tint: number[] = [];
  const idx: number[] = [];
  const rows: { o: number; c: number; t: number; blend: number }[] = PROFILE.map(([o, c, t]) => ({ o, c, t, blend: 0 }));
  // adoucit le profil par interpolation
  const fine: typeof rows = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i];
    const b = rows[i + 1];
    const p = rows[Math.max(0, i - 1)];
    const q = rows[Math.min(rows.length - 1, i + 2)];
    for (let j = 0; j < 4; j++) {
      const t = j / 4;
      const cr = (k: "o" | "c") => 0.5 * (2 * a[k] + (b[k] - p[k]) * t + (2 * p[k] - 5 * a[k] + 4 * b[k] - q[k]) * t * t + (3 * a[k] - p[k] - 3 * b[k] + q[k]) * t ** 3);
      fine.push({ o: cr("o"), c: cr("c"), t: lerp(a.t, b.t, t), blend: 0 });
    }
  }
  fine.push(rows[rows.length - 1]);
  for (const b of [0.12, 0.3, 0.6, 1]) fine.push({ o: 0.092, c: 0.0002, t: 0, blend: b });
  const HW = WINDOW_PITCH / 2;
  const HH = 1.1;
  for (const r of fine)
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * Math.PI * 2;
      const [x, y] = superPoint(a, HOLE.w + r.o, HOLE.h + r.o, HOLE.n);
      let px = x;
      let py = y;
      if (r.blend) {
        const c = Math.cos(a), s = Math.sin(a);
        const k = 1 / Math.max(Math.abs(c) / HW, Math.abs(s) / HH);
        px = lerp(x, clamp(c * k, -HW, HW), r.blend);
        py = lerp(y, clamp(s * k, -HH, HH), r.blend);
      }
      pos.push(px, py, r.c);
      tint.push(r.t);
    }
  const m = NA + 1;
  for (let i = 0; i < fine.length - 1; i++)
    for (let j = 0; j < NA; j++) {
      const a = i * m + j;
      idx.push(a, a + m, a + m + 1, a, a + m + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  // couture de l'angle 0 = 2π
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < fine.length; i++) {
    const a = i * m;
    const b = a + NA;
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

function shadeGeometry() {
  // panneau légèrement galbé, lèvre basse et poignée moulée ; origine au bord inférieur
  const NX = 60;
  const NY = 90;
  const W = HOLE.w + 0.02;
  const H = HOLE.h * 2 + 0.05;
  const pos: number[] = [];
  const idx: number[] = [];
  const tint: number[] = [];
  for (let j = 0; j <= NY; j++)
    for (let i = 0; i <= NX; i++) {
      const x = lerp(-W, W, i / NX);
      const v = j / NY;
      const y = v < 0.45 ? (v / 0.45) * 0.045 : 0.045 + ((v - 0.45) / 0.55) * (H - 0.045);
      const lip = Math.exp(-Math.pow((y - 0.0075) / 0.0055, 2)) * 0.0035;
      const hx = Math.abs(x) / 0.048;
      const handle = Math.pow(clamp(1.25 - Math.pow(hx, 6)), 0.5) * Math.exp(-Math.pow((y - 0.0205) / 0.0062, 4)) * 0.0085;
      const edge = Math.pow(1 - Math.min(1, y / 0.003), 2) * -0.002;
      pos.push(x, y, -0.0445 + lip + handle + edge);
      tint.push(0);
    }
  const m = NX + 1;
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const a = j * m + i;
      idx.push(a, a + 1, a + m + 1, a, a + m + 1, a + m);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const LIGHT = /* glsl */ `
uniform float uSb, uLight; uniform vec3 uOut, uSunC, uSunL, uFill, uDark;
const vec2 HOLE=vec2(${HOLE.w},${HOLE.h});
float inHole(vec2 p, float grow){ vec2 q=abs(p)/(HOLE+grow); return pow(pow(q.x,${HOLE.n})+pow(q.y,${HOLE.n}),1./${HOLE.n}); }
/* Lumière d'une ouverture : ciel étendu, puis soleil direct suivi jusqu'à la vitre. */
vec3 windowLight(vec3 P, vec3 N, float sb){
  float b0=-HOLE.y; float h=max(sb-b0,0.);
  vec3 e=vec3(0.);
  for(int i=0;i<5;i++){
    vec3 c=vec3(0., b0+h*(float(i)+.5)/5., -.058);
    vec3 L=c-P; float r2=dot(L,L); L/=sqrt(r2);
    e+=uOut*max(dot(N,L),0.)*max(L.z*-1.+.12,0.)*h/5.*.082/(r2+.008);
  }
  float t=(-.056-P.z)/min(uSunL.z,-.02);
  vec2 hit=P.xy+uSunL.xy*t;
  float vis=(1.-smoothstep(.965,1.0,inHole(hit,0.)))*(1.-smoothstep(-.004,.004,hit.y-sb))*step(0.,t);
  e+=uSunC*max(dot(N,uSunL),0.)*vis*.62;
  return e;
}`;

const CABIN_VERT = /* glsl */ `
attribute float tint; varying vec3 vP; varying vec3 vN; varying float vT; varying vec3 vV; uniform vec3 uEye; uniform vec3 uOff;
void main(){ vP=position+uOff; vN=normal; vT=tint; vV=uEye-(modelMatrix*vec4(position+uOff,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position+uOff,1.); }`;

const CABIN_FRAG = /* glsl */ `
precision highp float;
varying vec3 vP; varying vec3 vN; varying float vT; varying vec3 vV;
uniform sampler2D uNoise; uniform vec3 uEyeL; uniform float uKind, uCell, uGlow;
${LIGHT}
void main(){
  vec3 P=vP; vec3 N=normalize(vN);
  vec2 q=vP.xy+vec2(uCell*.31,0.);
  // grain moulé, très fin
  float g0=texture2D(uNoise,q*7.).b, g1=texture2D(uNoise,q*7.+vec2(.0014,0.)).b, g2=texture2D(uNoise,q*7.+vec2(0.,.0014)).b;
  N=normalize(N+vec3(g0-g1,g0-g2,0.)*.34*step(uKind,.5));
  vec3 V=normalize(uEyeL-P);
  vec3 ivory=vec3(.937,.890,.863);
  if(uKind>.5) ivory=vec3(.925,.885,.862);
  float sb=uCell==0.?uSb:-HOLE.y;
  // remplissage de la cabine : la lumière entrée rebondit, plus forte près du hublot
  float r=length(vec2((P.x+uCell*${WINDOW_PITCH})*.92,P.y*.72));
  float falloff=mix(1.,.86,smoothstep(.2,1.,r));
  float up=.93+.07*N.y+.05*N.x*-1.;
  vec3 fill=mix(uDark*(1.05-.35*smoothstep(-.4,.7,P.y)),uFill*falloff,uLight)*up;
  vec3 L=uCell==0.?windowLight(P,N,sb):vec3(0.);
  // occlusion douce dans la gorge et au fond du cadre
  float depth=smoothstep(.004,-.05,P.z);
  float ao=1.-.30*depth*(uKind<.5?1.:.35);
  vec3 col=ivory*(fill*ao*facing(N)+L);
  // reflet satiné du soleil et du ciel sur les arrondis
  vec3 H=normalize(V+normalize(vec3(0.,(sb-HOLE.y)*.5,-.056)-P));
  if(uCell==0.) col+=uOut*pow(max(dot(N,H),0.),38.)*.13*clamp((sb+HOLE.y)*3.,0.,1.);
  // rideau : translucide, il laisse deviner la lumière du dehors
  if(uKind>.5){
    vec2 a=abs(P.xy)/(HOLE+.012);
    float ed=pow(pow(a.x,3.1)+pow(a.y,3.1),1./3.1);
    float rail=smoothstep(.93,1.02,ed);
    vec3 tr=uOut*vec3(1.,.80,.68)*(uCell==0.?.15:.05+.05*uLight)*uGlow*(1.-.35*smoothstep(0.,1.,ed));
    col=col*(1.-rail*.45)+tr;
    float y=vP.y-uSb;
  }
  col=mix(col,col*vec3(.23,.21,.21),clamp(vT,0.,1.));
  col=1.-exp(-col*1.9*(1.+.25*dot(col,vec3(.33))))+0.;
  col=clamp((col-.0)/.862,0.,1.);
  gl_FragColor=vec4(col,1.);
}`.replace("void main(){", "float facing(vec3 n){ return mix(.74,1.,smoothstep(.1,1.,n.z)); }\nvoid main(){");

const GLASS_FRAG = /* glsl */ `
precision highp float; varying vec2 vQ; uniform sampler2D uNoise; uniform vec3 uSunC, uOut, uSunL, uEyeL; uniform float uOuter, uFade, uGlare, uSb, uFrost;
const vec2 HOLE=vec2(${HOLE.w},${HOLE.h});
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 a=abs(vQ)/(HOLE+.004); float d=pow(pow(a.x,3.1)+pow(a.y,3.1),1./3.1);
  float inside=1.-smoothstep(.985,1.,d);
  float al=0.; vec3 col=vec3(0.);
  // où se trouve le soleil sur la vitre, depuis l'œil
  vec2 sun=uEyeL.xy+uSunL.xy*((-.07-uEyeL.z)/min(uSunL.z,-.05));
  float gl=exp(-dot(vQ-sun,vQ-sun)*34.);
  if(uOuter>.5){
    float n=texture2D(uNoise,vQ*2.2).g, m=texture2D(uNoise,vQ*7.5+n*.05).a, k=texture2D(uNoise,vQ*19.).b;
    float bottom=smoothstep(.1,-1.,vQ.y/HOLE.y)*.10;
    float edge=smoothstep(.80-bottom-uFrost*.45,1.04,d+(n-.5)*.24);
    float cr=edge*(.25+.75*smoothstep(.42,.78,m*.7+k*.4));
    cr+=smoothstep(.06,0.,abs(length(vQ-vec2(0.,-HOLE.y*.80))-.012)-.004)*0.;
    float hole=length(vQ-vec2(0.,-HOLE.y*.78));
    cr+=smoothstep(.030,.004,hole+(m-.5)*.016)*.42*smoothstep(.4,.7,m+k*.3);
    al=clamp(cr,0.,1.)*.74; col=mix(vec3(.93,.93,.97),uSunC*.4+vec3(.75,.72,.74),.35+gl*.5)*al;
  } else {
    // micro-rayures : visibles seulement là où elles accrochent la lumière
    float sc=0.;
    for(int i=0;i<3;i++){
      float f=float(i); float an=1.1*f+.4; mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an));
      vec2 q=R*vQ*(24.+f*9.); vec2 id=floor(q); float r=hh(id+f*17.);
      vec2 c=fract(q)-.5; float th=r*6.283; vec2 dir=vec2(cos(th),sin(th));
      float along=dot(c,dir), across=dot(c,vec2(-dir.y,dir.x))+along*along*.25*(r-.5);
      vec2 wd=dir*R; vec2 to=normalize(vQ-sun+1e-4);
      float tang=pow(1.-abs(dot(normalize(wd),to)),2.);
      sc+=smoothstep(.022,0.,abs(across))*smoothstep(.42,.2,abs(along))*step(.45,r)*tang;
    }
    float hole=length(vQ-vec2(0.,-HOLE.y*.78));
    float ring=smoothstep(.0042,.0032,hole); float core=smoothstep(.0026,.0018,hole);
    float refl=pow(clamp(d,0.,1.),5.)*.07+.012;
    al=refl+sc*gl*.55+gl*.05; col=vec3(.94,.88,.85)*refl+uSunC*(sc*gl*.6+gl*.07);
    vec3 hc=mix(vec3(.62,.60,.60),vec3(.10,.12,.14),core);
    col=mix(col,hc,ring*.9); al=mix(al,1.,ring*.9);
    // l'œil s'adapte : au premier instant, le dehors éblouit
    col+=(vec3(1.,.93,.85)-0.)*uGlare*.8*(1.-al); al+=uGlare*.55*(1.-al);
  }
  gl_FragColor=vec4(col,al)*inside*uFade;
}`;

export class Cabin {
  readonly scene = new THREE.Scene();
  private root = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  private shades: { m: THREE.ShaderMaterial; cell: number }[] = [];
  private glass: THREE.ShaderMaterial[] = [];
  private shared: Record<string, THREE.IUniform>;
  private tmp = new THREE.Vector3();
  private inv = new THREE.Matrix4();

  constructor(noise: THREE.Texture) {
    const u = (this.shared = {
      uNoise: { value: noise }, uSb: { value: 0 }, uLight: { value: 0 },
      uOut: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSunL: { value: new THREE.Vector3(0, 0, -1) },
      uFill: { value: new THREE.Color() }, uDark: { value: new THREE.Color(0.11, 0.115, 0.155) },
      uEyeL: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uGlow: { value: 1 },
    });
    const wall = cellGeometry();
    const shade = shadeGeometry();
    for (const cell of [0, -1, 1, -2, 2, -3, 3]) {
      const mk = (kind: number) => {
        const m = new THREE.ShaderMaterial({
          uniforms: { ...u, uKind: { value: kind }, uCell: { value: cell }, uOff: { value: new THREE.Vector3() } },
          vertexShader: CABIN_VERT, fragmentShader: CABIN_FRAG, side: THREE.DoubleSide,
        });
        this.mats.push(m);
        return m;
      };
      const w = new THREE.Mesh(wall, mk(0));
      const sm = mk(1);
      const s = new THREE.Mesh(shade, sm);
      for (const o of [w, s]) {
        o.position.x = cell * WINDOW_PITCH;
        o.frustumCulled = false;
        this.root.add(o);
      }
      this.shades.push({ m: sm, cell });
    }
    for (const outer of [1, 0]) {
      const g = new THREE.PlaneGeometry(HOLE.w * 2.1, HOLE.h * 2.1);
      const m = new THREE.ShaderMaterial({
        uniforms: { ...u, uOuter: { value: outer }, uFade: { value: 1 }, uGlare: { value: 0 }, uFrost: { value: 0 } },
        vertexShader: `varying vec2 vQ; void main(){ vQ=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: GLASS_FRAG, ...premult, depthTest: true,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.z = outer ? -0.084 : -0.0565;
      mesh.renderOrder = outer ? 1 : 2;
      this.glass.push(m);
      this.root.add(mesh);
    }
    // repère local (droite, haut, vers l'œil) → avion (+Z, +Y, -X)
    const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0));
    M.setPosition(WALL_X, SEAT_WINDOW[1], SEAT_WINDOW[2]);
    this.root.applyMatrix4(M);
    this.scene.add(this.root);
    this.scene.matrixAutoUpdate = false;
  }

  static shadeBottom(v: number) {
    return lerp(-HOLE.h + 0.006, HOLE.h - 0.03, v);
  }

  update(o: { shade: number; light: number; glare: number; out: THREE.Color; sun: THREE.Vector3; sunColor: THREE.Color; planePos: THREE.Vector3; cam: THREE.PerspectiveCamera }) {
    const u = this.shared;
    const sb = Cabin.shadeBottom(o.shade);
    u.uSb.value = sb;
    for (const s of this.shades) {
      const v = s.m.uniforms.uOff.value as THREE.Vector3;
      v.y = s.cell === 0 ? sb : -HOLE.h - 0.004;
    }
    u.uLight.value = o.light;
    (u.uOut.value as THREE.Color).copy(o.out);
    (u.uSunC.value as THREE.Color).copy(o.sunColor);
    // lumière intérieure : ivoire, légèrement teintée par le dehors
    (u.uFill.value as THREE.Color).setRGB(lerp(1, o.out.r, 0.2), lerp(1, o.out.g, 0.2), lerp(1, o.out.b, 0.2)).multiplyScalar(0.87);
    (u.uSunL.value as THREE.Vector3).set(o.sun.z, o.sun.y, -Math.abs(o.sun.x)).normalize();
    this.scene.matrix.makeTranslation(o.planePos);
    this.scene.matrixWorldNeedsUpdate = true;
    this.scene.updateMatrixWorld(true);
    u.uEye.value.copy(o.cam.position);
    this.inv.copy(this.root.matrixWorld).invert();
    const e = u.uEyeL.value as THREE.Vector3;
    e.copy(o.cam.position).applyMatrix4(this.inv);
    // en approchant, on distingue le givre ; au contact, la vitre s'efface
    this.glass.forEach((m, i) => {
      const z = i === 0 ? -0.084 : -0.0565;
      m.uniforms.uFade.value = clamp((e.z - z - 0.012) / 0.1);
      m.uniforms.uFrost.value = clamp(1 - (e.z - z) / 0.55);
      m.uniforms.uGlare.value = i === 1 ? o.glare : 0;
    });
    void this.tmp;
  }

  dispose() {
    const seen = new Set<THREE.BufferGeometry>();
    this.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) seen.add(g); });
    seen.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.glass.forEach((m) => m.dispose());
  }
}
