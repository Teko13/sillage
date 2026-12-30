import * as THREE from "three";
import { destinations, type DestinationId } from "@/config/destinations";
import { clamp, lerp } from "./geometry";
import { LANDSCAPES, type Landscape } from "./landscapes";
import { FULL_VERT } from "./shaders";
import { runPass } from "./sky";
import { buildTown } from "./town";

export type Rect = { x: number; y: number; w: number; h: number };
export type View = { time: number; dt: number; look: { x: number; y: number }; light: number; still: boolean };

const SIZE = 4; // demi-côté du terrain

export const LIB = /* glsl */ `
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float gn(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(dot(h22(i)*2.-1.,f),dot(h22(i+vec2(1,0))*2.-1.,f-vec2(1,0)),u.x),mix(dot(h22(i+vec2(0,1))*2.-1.,f-vec2(0,1)),dot(h22(i+1.)*2.-1.,f-1.),u.x),u.y); }
float fbm(vec2 p){ float r=0.,a=.62; for(int i=0;i<6;i++){ r+=a*gn(p); p=mat2(1.62,1.18,-1.18,1.62)*p+3.1; a*=.48; } return r; }
float ridge(vec2 p){ float r=0.,a=.56,w=1.; for(int i=0;i<6;i++){ float n=1.-abs(gn(p))*2.1; n=n*n*w; r+=n*a; w=clamp(n*1.4,0.,1.); p=mat2(1.62,1.18,-1.18,1.62)*p+1.7; a*=.5; } return clamp(r,0.,1.2); }
vec2 wid(vec2 p, out float d){ vec2 i=floor(p),f=fract(p); d=9.; vec2 b=i; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+h22(i+g)-f; float k=dot(r,r); if(k<d){ d=k; b=i+g; } } d=sqrt(d); return b; }
float wcell(vec2 p){ float d; wid(p,d); return d; }
float vcell(vec2 p, out vec2 id){ vec2 i=floor(p),f=fract(p); float d=9.; vec2 mr=vec2(0.); id=i;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+h22(i+g)-f; float k=dot(r,r); if(k<d){ d=k; mr=r; id=i+g; } }
  float e=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+h22(i+g)-f; vec2 q=r-mr; if(dot(q,q)>1e-5) e=min(e,dot(.5*(mr+r),normalize(q))); } return e; }
`;

/** Lumière et brume communes au relief et aux constructions. */
export const SHADE = /* glsl */ `
uniform vec3 uSunDir,uSunCol,uHaze,uZen,uEye; uniform float uFar,uNight,uTime,uFogLow;
vec3 lin(vec3 c){ return c; }
vec3 tone(vec3 c){ c=1.-exp(-c*1.16); c=pow(max(c,0.),vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.22); return clamp(mix(c,c*c*(3.-2.*c),.42),0.,1.); }
vec3 hazeAt(vec3 rd){ float s=max(dot(rd,uSunDir),0.); vec3 h=uHaze*uHaze; return h*(1.-.18*(1.-s))+uSunCol*pow(s,6.)*.18*(1.-uNight); }
vec3 fog(vec3 c, vec3 wp){
  vec3 v=wp-uEye; float d=length(v); vec3 rd=v/d;
  float f=1.-exp(-pow(d/uFar,2.5)*1.05);
  float low=uFogLow*exp(-max(wp.y,0.)*9.)*smoothstep(1.6,5.,d);
  return mix(c,hazeAt(rd),clamp(max(f,low),0.,1.));
}`;

const HEIGHT_FRAG = (l: Landscape) => /* glsl */ `
precision highp float; varying vec2 vUv; ${LIB} ${l.height}
void main(){ vec2 p=(vUv*2.-1.)*${SIZE.toFixed(1)}; vec4 a=land(p);
  vec2 e=smoothstep(vec2(${SIZE.toFixed(1)}),vec2(3.1),abs(p)); float k=min(e.x,e.y); float b=${l.water > -1 ? "-.08" : "0."};
  a.x=mix(b,a.x,k); gl_FragColor=a; }`;

const NORMAL_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uH; uniform float uPx;
void main(){ float s=uPx*${(2 * SIZE).toFixed(1)};
  float l=texture2D(uH,vUv-vec2(uPx,0.)).r,r=texture2D(uH,vUv+vec2(uPx,0.)).r,d=texture2D(uH,vUv-vec2(0.,uPx)).r,u=texture2D(uH,vUv+vec2(0.,uPx)).r;
  float c=texture2D(uH,vUv).r;
  vec3 n=normalize(vec3(l-r,2.*s,d-u));
  // occlusion ambiante à plusieurs échelles
  float ao=0.; for(int i=0;i<16;i++){ float a=float(i)*2.4; float k=(float(i)+1.)/16.; float q=k*k*.11+.004; float h=texture2D(uH,vUv+vec2(cos(a),sin(a))*q).r; ao+=clamp((h-c)/(q*${(2 * SIZE).toFixed(1)}),0.,1.6); }
  gl_FragColor=vec4(n.xz,exp(-ao/16.*2.1),(l+r+d+u-4.*c)/s); }`;

const LIGHT_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uH; uniform vec3 uSunDir; uniform float uWater;
void main(){ vec3 p=vec3((vUv.x*2.-1.)*${SIZE.toFixed(1)},max(texture2D(uH,vUv).r,uWater)+.004,(vUv.y*2.-1.)*${SIZE.toFixed(1)});
  float sh=1.,t=.012; vec3 d=uSunDir;
  for(int i=0;i<72;i++){ vec3 q=p+d*t; vec2 uv=q.xz/${(2 * SIZE).toFixed(1)}+.5; if(q.y>1.9||uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) break; float h=q.y-texture2D(uH,uv).r; sh=min(sh,.5+h*26./(1.+t*7.)*1.0); if(sh<0.) break; t+=max(.012,h*.42)+t*.012; }
  gl_FragColor=vec4(vec3(smoothstep(0.,1.,sh)),1.); }`;

const TERRAIN_VERT = /* glsl */ `
uniform sampler2D uH; uniform float uWater; varying vec3 wp; varying vec2 tuv;
void main(){ vec2 p=position.xz; tuv=clamp(p/${(2 * SIZE).toFixed(1)}+.5,.0005,.9995); float h=texture2D(uH,tuv).r; wp=vec3(p.x,max(h,uWater),p.y); gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`;

const TERRAIN_FRAG = (l: Landscape) => /* glsl */ `
precision highp float; varying vec3 wp; varying vec2 tuv; uniform sampler2D uH,uN,uL,uNoise; uniform float uWater;
${LIB} ${SHADE}
vec4 tex(vec2 p){ return texture2D(uNoise,p); }
void main(){
  vec4 m=texture2D(uH,tuv), nn=texture2D(uN,tuv); float hgt=m.x;
  vec3 N=normalize(vec3(nn.x,sqrt(max(.02,1.-dot(nn.xy,nn.xy))),nn.y));
  float dist=length(wp-uEye); float nearK=1.-smoothstep(2.6,6.,dist);
  float g=tex(wp.xz*1.9).g, g1=tex(wp.xz*1.9+vec2(.004,0.)).g, g2=tex(wp.xz*1.9+vec2(0.,.004)).g;
  N=normalize(N+vec3(g-g1,0.,g-g2)*1.1*nearK);
  float isWater=uWater>-1.?smoothstep(uWater+.0015,uWater-.0015,hgt):0.;
  vec3 waterCol=vec3(.02,.12,.20); float rough=1.,milky=0.,shallow=0.;
  ${l.surface}
  float sh=texture2D(uL,tuv).r, ao=nn.z;
  vec3 V=normalize(uEye-wp);
  float nl=max(dot(N,uSunDir),0.);
  vec3 sky=uZen*uZen*.95+uHaze*uHaze*.35;
  vec3 amb=sky*(.55+.45*N.y)*ao+uSunCol*.055*(1.-N.y)*ao;
  vec3 c=al*(uSunCol*nl*sh*2.05+amb*1.02);
  if(uNight>.01){
    // villages : quelques points chauds, au ras de l'eau
    vec2 vc=wp.xz*17.; vec2 id=floor(vc); vec2 o=h22(id+1.)*.5+.25; float d=length(fract(vc)-o);
    float town=smoothstep(.56,.70,tex(id/17.*.085+.13).g+.09*h12(id+5.));
    float on=step(.38,h12(id+2.))*step(.004,hgt)*smoothstep(.13,.02,hgt)*town;
    c+=vec3(1.,.56,.20)*on*(smoothstep(.13,.05,d)*3.2+exp(-d*d*26.)*.42)*uNight;
    float gl=town*smoothstep(.12,.0,hgt)*step(.001,hgt); c+=vec3(1.,.5,.2)*gl*.035*uNight;
  }
  if(isWater>0.){
    float t=uTime*.02; vec2 q=wp.xz;
    float a=tex(q*1.1+t*.4).g, b=tex(q*1.1+vec2(.007,.004)+t*.4).g, a2=tex(q*3.7-t).r, b2=tex(q*3.7+vec2(.006,.002)-t).r;
    float calm=mix(.18,.07,milky);
    vec3 W=normalize(vec3((a-b)*calm*5.+(a2-b2)*calm*3.,1.,(b-a)*calm*3.));
    vec3 R=reflect(-V,W); float fr=.03+mix(.62,.30,milky)*pow(1.-max(dot(V,W),0.),4.6);
    vec3 rs=mix(hazeAt(normalize(vec3(R.x,max(R.y,.0),R.z))),uZen*uZen,smoothstep(.0,.6,R.y));
    float depth=smoothstep(0.,-.075,hgt);
    vec3 wc=mix(waterCol,mix(vec3(.25,.72,.62),waterCol,depth),shallow);
    vec3 wl=wc*(uSunCol*max(uSunDir.y,0.)*mix(.9,1.5,milky)+sky*.8);
    wl=mix(wl,rs,fr);
    wl+=uSunCol*pow(max(dot(R,uSunDir),0.),260.)*3.*sh;
    if(uNight>.01){ float n=tex(q*vec2(1.2,.35)+t).r; wl+=vec3(.05,.52,.32)*smoothstep(.25,.75,n)*.24*uNight*smoothstep(1.6,-2.4,q.y); }
    // écume : un trait clair le long des rives exposées
    float sw=.5+.5*sin(uTime*.55+tex(q*.6).r*16.);
    float fo=smoothstep(-.020-.014*sw,-.002,hgt)*smoothstep(.36,.62,tex(q*4.+t).g)*(1.-milky)*step(uWater-.5,hgt)*(1.-uNight*.75);
    if(m.y>.5&&${l.index === 2 ? "true" : "false"}) fo=0.;
    wl=mix(wl,vec3(.86,.90,.90)*(uSunCol*.7+sky*.6),clamp(fo,0.,1.)*.8);
    c=mix(c,wl,isWater);
  }
  gl_FragColor=vec4(tone(fog(c,wp)),1.);
}`;

const SKY_FRAG2 = (l: Landscape) => /* glsl */ `
precision highp float; varying vec2 vUv; uniform mat4 uIP,uCW; uniform sampler2D uNoise; ${LIB} ${SHADE}
float hill(float a, float f, float s){ return .5*gn(vec2(a*f+s,s))+.25*gn(vec2(a*f*2.3+s,s+4.))+.10*gn(vec2(a*f*5.1+s,s+9.)); }
void main(){ vec4 v=uIP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(mat3(uCW)*v.xyz); float h=rd.y;
  vec3 z=uZen*uZen, hz=hazeAt(rd); vec3 c=mix(hz,z,smoothstep(.0,.62,h));
  float s=max(dot(rd,uSunDir),0.); c+=uSunCol*(pow(s,900.)*6.*(1.-uNight)+pow(s,22.)*.16*(1.-uNight));
  if(h>0.){ vec2 q=rd.xz/(h+.16)*.09+uTime*.0004; float n=texture2D(uNoise,q).r*.6+texture2D(uNoise,q*2.7).g*.4; float cl=smoothstep(.52,.80,n)*smoothstep(.02,.22,h)*(1.-uNight*.85); c=mix(c,(uSunCol*.55+uHaze*.45),cl*.45); }
  if(uNight>.01&&h>0.){
    vec2 q=vec2(atan(rd.x,-rd.z)*2.,h*2.)*60.; vec2 id=floor(q),r=h22(id); c+=smoothstep(.10,.0,length(fract(q)-.2-.6*r))*step(.88,h12(id+3.))*vec3(.7,.8,1.)*.55*uNight;
    // aurore : trois rideaux plissés, rayons verticaux
    float an=atan(rd.x,-rd.z);
    for(int i=0;i<3;i++){ float f=float(i);
      float w=.10*sin(an*(2.3+f)+uTime*.05+f*2.)+.055*sin(an*(5.7+f*1.7)-uTime*.08+f);
      float base=.052+f*.052+w*.55; float y=h-base;
      float ray=.45+.75*texture2D(uNoise,vec2(an*(1.1+.25*f)+uTime*.0045+f*.3,.13*f+h*.05)).g*(.6+.8*texture2D(uNoise,vec2(an*4.1-uTime*.006,f*.2)).r);
      float I=smoothstep(-.012,.012,y)*exp(-max(y,0.)*(13.-2.*f))*ray*(1.-.24*f)*smoothstep(1.9,.5,abs(an-.1+.35*f));
      c+=(vec3(.05,.80,.42)*I+vec3(.36,.12,.52)*I*smoothstep(.02,.14,y)*.9)*.80*uNight; }
  }
  ${[1, 3, 4].includes(l.index) ? `float an2=atan(rd.x,-rd.z); float h1=.050+.085*hill(an2,3.2,2.); float h2=.022+.070*hill(an2,5.,7.);
  c=mix(c,mix(hz,z*.5+hz*.25,.30*smoothstep(-.005,.05,h)),smoothstep(.002,-.002,h-h1)); c=mix(c,mix(hz,z*.4+hz*.2,.44*smoothstep(-.005,.035,h)),smoothstep(.002,-.002,h-h2));` : ""}
  if(h<0.) c=hz;
  gl_FragColor=vec4(tone(c),1.); }`;

const lc = (h: string) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace);
const mix3 = (a: THREE.Color[], t: number, out: THREE.Color) =>
  t < 0.5 ? out.lerpColors(a[0], a[1], t * 2) : out.lerpColors(a[1], a[2], t * 2 - 1);

type Kit = {
  l: Landscape; height: THREE.ShaderMaterial; surf: THREE.ShaderMaterial; sky: THREE.ShaderMaterial; colors: { haze: THREE.Color[]; zen: THREE.Color[]; sun: THREE.Color[] };
  town: THREE.Object3D | null;
};

/** Un seul système de terrain, un seul paysage vivant à la fois. */
export class Terrain {
  readonly ids: DestinationId[] = destinations.map((d) => d.id);
  private kits = new Map<DestinationId, Kit>();
  private hRT: THREE.WebGLRenderTarget;
  private nRT: THREE.WebGLRenderTarget;
  private lRT: THREE.WebGLRenderTarget;
  private nMat: THREE.ShaderMaterial;
  private lMat: THREE.ShaderMaterial;
  private scene = new THREE.Scene();
  private mesh: THREE.Mesh;
  private cam = new THREE.PerspectiveCamera(46, 1, 0.05, 80);
  private current: DestinationId | null = null;
  private lit = -9;
  private light = 0.5;
  private lx = 0;
  private ly = 0;
  private shared: Record<string, THREE.IUniform>;
  private at = new THREE.Vector3();
  private size = new THREE.Vector2();

  constructor(gl: THREE.WebGLRenderer, noise: THREE.Texture, private mobile: boolean) {
    const R = mobile ? 512 : 1024;
    const o = { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.hRT = new THREE.WebGLRenderTarget(R, R, o);
    this.nRT = new THREE.WebGLRenderTarget(R, R, { ...o, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    this.lRT = new THREE.WebGLRenderTarget(R, R, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    void gl;
    this.shared = {
      uH: { value: this.hRT.texture }, uN: { value: this.nRT.texture }, uL: { value: this.lRT.texture }, uNoise: { value: noise },
      uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uZen: { value: new THREE.Color() },
      uEye: { value: new THREE.Vector3() }, uFar: { value: 8 }, uNight: { value: 0 }, uTime: { value: 0 }, uWater: { value: 0 }, uFogLow: { value: 0 }, uPx: { value: 1 / R },
      uIP: { value: this.cam.projectionMatrixInverse }, uCW: { value: this.cam.matrixWorld },
    };
    const pass = (f: string) => new THREE.ShaderMaterial({ uniforms: this.shared, vertexShader: FULL_VERT, fragmentShader: f, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.nMat = pass(NORMAL_FRAG);
    this.lMat = pass(LIGHT_FRAG);
    this.mesh = new THREE.Mesh(this.grid(mobile ? 260 : 460));
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  /** Grille plus dense au centre, étirée jusqu'à l'horizon sur ses bords. */
  private grid(n: number) {
    const f = (t: number) => { const a = Math.abs(t); const s = Math.sign(t); return a < 0.94 ? s * SIZE * (0.62 * (a / 0.94) + 0.38 * Math.pow(a / 0.94, 2.2)) : s * (SIZE + Math.pow((a - 0.94) / 0.06, 2) * 40); };
    const pos = new Float32Array((n + 1) ** 2 * 3);
    const idx = new Uint32Array(n * n * 6);
    let k = 0;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { pos[k++] = f((i / n) * 2 - 1); pos[k++] = 0; pos[k++] = f((j / n) * 2 - 1); }
    k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.set([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2], k); k += 6; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }

  private kit(id: DestinationId): Kit {
    let k = this.kits.get(id);
    if (k) return k;
    const l = LANDSCAPES[id];
    const u = this.shared;
    k = {
      l,
      height: new THREE.ShaderMaterial({ uniforms: u, vertexShader: FULL_VERT, fragmentShader: HEIGHT_FRAG(l), depthTest: false, depthWrite: false, blending: THREE.NoBlending }),
      surf: new THREE.ShaderMaterial({ uniforms: u, vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG(l) }),
      sky: new THREE.ShaderMaterial({ uniforms: u, vertexShader: FULL_VERT, fragmentShader: SKY_FRAG2(l), depthTest: false, depthWrite: false, blending: THREE.NoBlending }),
      colors: { haze: l.haze.map(lc), zen: l.zenith.map(lc), sun: l.sun.map(lc) },
      town: id === "kyoto" ? buildTown(u, SHADE, this.mobile) : null,
    };
    this.kits.set(id, k);
    return k;
  }

  private prepare(gl: THREE.WebGLRenderer, id: DestinationId) {
    if (this.current === id) return;
    const k = this.kit(id);
    this.current = id;
    this.lit = -9;
    this.light = destinations.find((d) => d.id === id)!.light;
    this.lx = this.ly = 0;
    this.shared.uWater.value = k.l.water;
    runPass(gl, k.height, this.hRT);
    runPass(gl, this.nMat, this.nRT);
    this.mesh.material = k.surf;
    for (const q of this.kits.values()) if (q.town) this.scene.remove(q.town);
    if (k.town) this.scene.add(k.town);
  }

  private sunAt(l: Landscape, t: number, out: THREE.Vector3) {
    const e = (t < 0.5 ? lerp(l.elev[0], l.elev[1], Math.sin(t * Math.PI)) : lerp(l.elev[2], l.elev[1], Math.sin(t * Math.PI))) * (Math.PI / 180);
    const a = l.azimuth + (t - 0.5) * 1.5;
    return out.set(Math.cos(a) * Math.cos(e), Math.sin(e), -Math.sin(a) * Math.cos(e) * 0.9).normalize();
  }

  /** rect : zone d'écran en pixels CSS, null pour tout l'écran. light < 0 : heure propre au lieu. */
  render(gl: THREE.WebGLRenderer, id: DestinationId, rect: Rect | null, v: View) {
    this.prepare(gl, id);
    const k = this.kit(id);
    const l = k.l;
    const u = this.shared;
    const own = destinations.find((d) => d.id === id)!.light;
    const target = v.light < 0 ? own : v.light;
    this.light += (target - this.light) * (v.still ? 1 : 1 - Math.exp(-v.dt * 5));
    const t = clamp(this.light);
    this.sunAt(l, t, u.uSunDir.value as THREE.Vector3);
    mix3(k.colors.haze, t, u.uHaze.value as THREE.Color);
    mix3(k.colors.zen, t, u.uZen.value as THREE.Color);
    const sc = mix3(k.colors.sun, t, u.uSunCol.value as THREE.Color);
    sc.setRGB(sc.r * sc.r, sc.g * sc.g, sc.b * sc.b);
    const night = id === "lofoten" ? clamp((t - 0.68) / 0.27) : 0;
    u.uNight.value = night;
    if (night) sc.multiplyScalar(lerp(1, 0.2, night));
    u.uFar.value = l.far;
    u.uFogLow.value = id === "kyoto" ? 0.62 : id === "acores" ? 0.16 : id === "patagonie" ? 0.2 : 0;
    u.uTime.value = v.still ? 20 : v.time;
    if (Math.abs(t - this.lit) > 0.003) {
      this.lit = t;
      runPass(gl, this.lMat, this.lRT);
    }
    /* caméra : survol lent, regard libre dans des limites douces */
    const kd = v.still ? 1 : 1 - Math.exp(-v.dt * 4.5);
    this.lx += (clamp(v.look.x, -1, 1) - this.lx) * kd;
    this.ly += (clamp(v.look.y, -1, 1) - this.ly) * kd;
    const s = v.still ? 0 : v.time * 0.045;
    const cam = this.cam;
    cam.position.set(l.cam[0] + Math.sin(s) * 0.22, l.cam[1] + Math.sin(s * 0.7 + 1) * 0.04, l.cam[2] - 0.1 + Math.cos(s * 0.8) * 0.2);
    this.at.set(l.at[0] + Math.sin(s * 0.6) * 0.08, l.at[1], l.at[2]);
    cam.lookAt(this.at);
    cam.rotateOnWorldAxis(UP, -this.lx * 0.42);
    cam.rotateX(-this.ly * 0.14);
    gl.getSize(this.size);
    const r = rect ?? { x: 0, y: 0, w: this.size.x, h: this.size.y };
    const aspect = Math.max(0.2, r.w / Math.max(1, r.h));
    cam.aspect = aspect;
    // en portrait, un angle un peu plus ouvert garde la composition entière
    cam.fov = l.fov + clamp((1 - aspect) * 26, 0, 14);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    (u.uEye.value as THREE.Vector3).copy(cam.position);
    this.draw(gl, k, rect);
  }

  private draw(gl: THREE.WebGLRenderer, k: Kit, r: Rect | null) {
    const rt = gl.getRenderTarget();
    if (r && !rt) {
      const y = this.size.y - r.y - r.h;
      gl.setViewport(r.x, y, r.w, r.h);
      gl.setScissor(r.x, y, r.w, r.h);
      gl.setScissorTest(true);
    }
    const sh = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    runPass(gl, k.sky, rt);
    gl.render(this.scene, this.cam);
    gl.shadowMap.autoUpdate = sh;
    if (r && !rt) {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, this.size.x, this.size.y);
    }
  }

  /** Lumière que ce paysage envoie dans la cabine. */
  ambience(id: DestinationId, out: THREE.Color, sun: THREE.Color, dir: THREE.Vector3) {
    const k = this.kit(id);
    const t = destinations.find((d) => d.id === id)!.light;
    mix3(k.colors.haze, t, out);
    mix3(k.colors.sun, t, sun);
    if (id === "lofoten") { out.setRGB(0.2, 0.42, 0.42); sun.setRGB(0.12, 0.34, 0.26); }
    const e = (t < 0.5 ? lerp(k.l.elev[0], k.l.elev[1], t * 2) : lerp(k.l.elev[1], k.l.elev[2], t * 2 - 1)) * (Math.PI / 180);
    dir.set(0.9 * Math.cos(e), Math.sin(e), -0.34 * Math.cos(e)).normalize();
  }

  /** Image fixe d'un hublot, calculée une fois puis conservée. */
  async snapshot(gl: THREE.WebGLRenderer, id: DestinationId, w: number, h: number): Promise<string | null> {
    const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
    const old = gl.getRenderTarget();
    gl.setRenderTarget(rt);
    gl.clear();
    const kt = this.shared.uTime.value;
    gl.getSize(this.size);
    this.render(gl, id, { x: 0, y: 0, w, h }, { time: 6, dt: 1, look: { x: 0, y: 0 }, light: -1, still: true });
    this.shared.uTime.value = kt;
    const buf = new Uint8Array(w * h * 4);
    gl.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    gl.setRenderTarget(old);
    rt.dispose();
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d");
    if (!x) return null;
    const img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) img.data.set(buf.subarray((h - 1 - j) * w * 4, (h - j) * w * 4), j * w * 4);
    x.putImageData(img, 0, 0);
    return new Promise((r) => c.toBlob((b) => r(b ? URL.createObjectURL(b) : null), "image/webp", 0.9));
  }

  dispose() {
    this.hRT.dispose(); this.nRT.dispose(); this.lRT.dispose(); this.nMat.dispose(); this.lMat.dispose(); this.mesh.geometry.dispose();
    for (const k of this.kits.values()) {
      k.height.dispose(); k.surf.dispose(); k.sky.dispose();
      k.town?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0);
