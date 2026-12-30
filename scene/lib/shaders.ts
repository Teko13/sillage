/** Bruits tuilables, partagés par le ciel et les paysages. */
export const NOISE = /* glsl */ `
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float gn(vec2 p, float per){
  vec2 i=floor(p), f=fract(p); vec2 u=f*f*f*(f*(f*6.-15.)+10.);
  vec2 a=mod(i,per), b=mod(i+1.,per);
  vec2 g0=h22(a)*2.-1., g1=h22(vec2(b.x,a.y))*2.-1., g2=h22(vec2(a.x,b.y))*2.-1., g3=h22(b)*2.-1.;
  return mix(mix(dot(g0,f),dot(g1,f-vec2(1,0)),u.x),mix(dot(g2,f-vec2(0,1)),dot(g3,f-vec2(1,1)),u.x),u.y);
}
float wn(vec2 p, float per){
  vec2 i=floor(p), f=fract(p); float d=9.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=h22(mod(i+g,per)+7.7); vec2 r=g+o-f; d=min(d,dot(r,r)); }
  return sqrt(d);
}
`;

/** Texture de bruit : R masses, G bourgeonnements, B détail, A volutes. */
export const NOISE_BAKE = /* glsl */ `
precision highp float; varying vec2 vUv;
${NOISE}
void main(){
  float r=0., a=.5, f=5.;
  for(int i=0;i<5;i++){ r+=a*gn(vUv*f+float(i)*0., f); a*=.52; f*=2.; }
  float g=0., s=0.; a=.6; f=9.;
  for(int i=0;i<4;i++){ g+=a*(1.-min(1.,wn(vUv*f,f)*1.08)); s+=a; a*=.5; f*=2.; }
  float b=0., t=0.; a=.6; f=28.;
  for(int i=0;i<3;i++){ b+=a*(1.-min(1.,wn(vUv*f+.37,f))); t+=a; a*=.5; f*=2.; }
  float w=0., e=0.; a=.6; f=6.;
  for(int i=0;i<5;i++){ w+=a*(1.-abs(gn(vUv*f,f))*2.6); e+=a; a*=.5; f*=2.; }
  gl_FragColor=vec4(clamp(r*1.05+.5,0.,1.), clamp(g/s*1.15,0.,1.), clamp(b/t*1.1,0.,1.), clamp(w/e,0.,1.));
}`;

export const FULL_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }`;

/**
 * Ciel, mer de nuages, mer et rivage. Les couleurs sont écrites directement en
 * valeurs d'écran, en alpha prémultiplié : ce qui n'est pas couvert laisse voir
 * la page HTML.
 */
export const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uNoise;
uniform mat4 uInvProj, uCam;
uniform vec3 uPos, uSun;
uniform vec3 uZenith, uMid, uLow, uHorizon, uSunCol, uLit, uShade, uDeep;
uniform float uDeck, uAir, uCover, uReveal, uSky, uCoast, uStars, uTime, uSunSize;

const float BASE=-66.;
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }

vec3 skyCol(vec3 rd){
  float h=rd.y;
  float s=max(dot(rd,uSun),0.);
  vec3 c=mix(uHorizon,uLow,smoothstep(-.01,mix(.085,.034,uStars),h));
  c=mix(c,uMid,smoothstep(.05,.24,h));
  c=mix(c,uZenith,smoothstep(.18,.75,h));
  c+=uSunCol*(pow(s,7.)*.13+pow(s,42.)*.20);
  // voiles d'altitude, étirés vers l'horizon
  if(h>.015){
    vec2 q=rd.xz/(h+.12);
    float v=textureLod(uNoise,q*vec2(.045,.13)+vec2(uAir*.00001,.2),1.).a*textureLod(uNoise,q*.11+.4,1.).r;
    c+=(uLit-c)*smoothstep(.34,.62,v)*.34*smoothstep(.02,.14,h)*(1.-smoothstep(.35,.8,h))*(1.-uStars*.8);
  }
  float disc=smoothstep(uSunSize,uSunSize+.00035,s);
  c=mix(c,vec3(1.,.985,.93),disc*(1.-uStars));
  if(uStars>.01 && h>0.){
    vec2 q=vec2(atan(rd.x,-rd.z)*2.,h*2.)*46.;
    vec2 id=floor(q); vec2 r=h22(id);
    float tw=.75+.25*sin(uTime*(.6+r.x)+r.y*40.);
    float st=smoothstep(.085*(.4+r.y*.6),0.,length(fract(q)-.2-.6*r))*step(.86,h12(id+3.1));
    c+=st*tw*uStars*smoothstep(.02,.3,h)*vec3(.85,.92,1.)*.8;
  }
  return c;
}

// la nuit, les nuages lointains s'assombrissent : il ne reste qu'une ligne claire
#define FAR mix(uHorizon,uShade*1.7,uStars*.82)

/* Bourgeonnements ronds : le détail varie aussi avec l'altitude, pour éviter tout effet de rideau. */
float field(vec3 p, float lod){
  vec2 q=vec2(p.x,p.z+uAir);
  float a=textureLod(uNoise,q*.00043,lod*.4).r;
  float n1=textureLod(uNoise,q*.00108+a*.03,lod*.8).g;
  float n2=textureLod(uNoise,mat2(.8,.6,-.6,.8)*q*.00061+.31,lod*.7).g;
  float m=smoothstep(.20,.86,a*.46+n1*.46+n2*.26+(uCover-1.)*1.05);
  float top=mix(BASE-34.-(1.-uCover)*230.,0.,m);
  float y=p.y;
  float e=textureLod(uNoise,q*.0033+y*vec2(.0030,.0012),lod+.9).g+textureLod(uNoise,q.yx*.0029+y*vec2(-.0011,.0027)+.5,lod+.9).g;
  float d=textureLod(uNoise,q*.0121+y*vec2(.0085,-.0082),lod+2.).g;
  top+=(e-1.02)*21.+(d-.5)*11.;
  return top-p.y;
}

#ifdef LAYERS
/* Variante mobile : des plans texturés, éclairés de la même façon. */
vec4 clouds(vec3 rd, vec3 ro){
  vec3 acc=vec3(0.); float al=0.;
  if(rd.y>-.004) return vec4(0.);
  for(int i=0;i<10;i++){
    float y=mix(-4.,BASE+6.,float(i)/9.);
    float t=(y-ro.y)/rd.y;
    if(t<0.) continue;
    vec3 p=ro+rd*t;
    float lod=log2(1.+t*.0022);
    float f=field(p,lod);
    float a=smoothstep(-3.,13.+t*.004,f)*.7;
    float g=field(p+uSun*17.,lod);
    float l=clamp(.5+(f-g)*.03,0.,1.)*mix(.45,1.,float(9-i)/9.);
    vec3 c=mix(uShade,uLit,l);
    c=mix(c,FAR,1.-exp(-max(t-300.,0.)/3600.));
    acc+=c*a*(1.-al); al+=a*(1.-al);
    if(al>.98) break;
  }
  return vec4(acc,al);
}
#else
vec4 clouds(vec3 rd, vec3 ro){
  float t0=0., t1=9000.;
  if(ro.y>18.){ if(rd.y>=-.0015) return vec4(0.); t0=(18.-ro.y)/rd.y; }
  if(rd.y<0.) t1=min(t1,(BASE-60.-ro.y)/rd.y);
  else t1=min(t1,(18.-ro.y)/max(rd.y,1e-4));
  float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float t=t0+ign*(2.+t0*.006);
  vec3 acc=vec3(0.); float al=0.;
  float s=max(dot(rd,uSun),0.);
  for(int i=0;i<STEPS;i++){
    if(t>t1||al>.985) break;
    vec3 p=ro+rd*t;
    float lod=log2(1.+t*.0026);
    float f=field(p,lod);
    float soft=5.+t*.0035;
    if(f>0.){
      float den=clamp(f/soft,0.,1.);
      float stp=2.6+t*.0058;
      float a=1.-exp(-den*stp*.17);
      float g=field(p+uSun*19.,lod+.6);
      float l=clamp(.50+(f-g)*.030,0.,1.);
      l*=mix(.36,1.,smoothstep(BASE-6.,-10.,p.y));
      vec3 c=mix(uShade,uLit,l);
      c+=uSunCol*pow(s,10.)*.16*(1.-den*.6);
      float far=1.-exp(-max(t-260.,0.)/3400.);
      c=mix(c,FAR,far*.94);
      acc+=c*a*(1.-al); al+=a*(1.-al);
      t+=stp;
    } else t+=max(-f*.5,1.6+t*.0062);
  }
  return vec4(acc,al);
}
#endif

void main(){
  vec4 v=uInvProj*vec4(vUv*2.-1.,1.,1.);
  vec3 rd=normalize(mat3(uCam)*v.xyz);
  vec3 ro=vec3(uPos.x,uDeck,uPos.z);
  vec4 c=uCover>.001?clouds(rd,ro):vec4(0.);
  vec3 bg; float ba=1.;
  if(rd.y>0.) bg=skyCol(rd);
  else {
    vec3 hz=mix(FAR,uDeep,smoothstep(0.,.42,-rd.y));
    bg=hz;
    if(uCoast<1e5){
      // rivage : la page devient mer
      float t=-uPos.y/rd.y; vec2 w=uPos.xz+rd.xz*t;
      vec2 q=(w+vec2(0.,uAir*.6))*.0062;
      float n=(textureLod(uNoise,q*.55,0.).r-.5)*46.+(textureLod(uNoise,q*2.3,0.).r-.5)*13.+(textureLod(uNoise,q*8.,0.).b-.5)*2.6;
      float d=w.y+n-uCoast;
      float sea=smoothstep(-.35,.35,d);
      vec2 r=q*5.+uTime*.004;
      float a=textureLod(uNoise,r,1.).r, b=textureLod(uNoise,r+vec2(.004,.0025),1.).r;
      vec3 sc=mix(vec3(.60,.76,.73),vec3(.17,.38,.40),smoothstep(0.,34.,d));
      sc=mix(sc,uDeep*.72,smoothstep(20.,110.,d)*.55);
      sc+=clamp((a-b)*2.4,-.035,.09);
      float foam=smoothstep(2.4,0.,abs(d-1.1-1.1*sin(uTime*.5+n*.3)))*.9+smoothstep(.62,.8,textureLod(uNoise,q*7.+uTime*.003,1.).a)*smoothstep(16.,2.,d)*.35;
      sc=mix(sc,vec3(.985,.985,.965),clamp(foam,0.,1.));
      bg=sc; ba=sea;
    }
  }
  float open=(rd.y<0.&&uCoast>1e5)?1.-uReveal:(uCoast<1e5?ba:1.);
  if(uCoast<1e5 && uReveal<.5) open=1.;
  vec3 col=c.rgb+bg*open*(1.-c.a);
  float al=c.a+open*(1.-c.a);
  col+=(h12(gl_FragCoord.xy)-.5)/200.*al;
  gl_FragColor=vec4(col,al)*uSky;
}`;

export const COMPOSITE_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx;
void main(){
  // léger filtre en croix : efface le grain du calcul en basse résolution
  vec4 c=texture2D(uMap,vUv)*.36;
  c+=(texture2D(uMap,vUv+uPx*vec2(.9,.35))+texture2D(uMap,vUv+uPx*vec2(-.35,.9))+texture2D(uMap,vUv+uPx*vec2(-.9,-.35))+texture2D(uMap,vUv+uPx*vec2(.35,-.9)))*.16;
  gl_FragColor=c;
}`;

/** Nuages de premier plan : ils passent entre la caméra et l'avion. */
export const FOG_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uNoise; uniform float uAmount, uFlow, uAspect; uniform vec3 uLit, uShade;
void main(){
  vec2 p=vec2((vUv.x-.5)*uAspect,vUv.y-.5);
  float al=0.; vec3 acc=vec3(0.);
  for(int i=0;i<3;i++){
    float k=float(i);
    float sc=.42-.11*k;
    vec2 q=p*sc+vec2(k*.37,-uFlow*(.00032+.00026*k)*sc*2.4+k*.21);
    float big=texture2D(uNoise,q*.62).r;
    float n=big*.62+texture2D(uNoise,q*1.7+big*.05).g*.42+(texture2D(uNoise,q*5.2).g-.5)*.16;
    float e=1.08-uAmount*(.72-.05*k);
    float a=smoothstep(e,e+.34,n+.12)*.93;
    float n2=texture2D(uNoise,q*1.7+big*.05+vec2(.02,.016)).g;
    vec3 c=mix(uShade,uLit,clamp(.72+(n-e-.2)*.9-(n2-.55)*.5,0.,1.));
    acc=acc*(1.-a)+c*a; al=al*(1.-a)+a;
  }
  gl_FragColor=vec4(acc,al);
}`;
