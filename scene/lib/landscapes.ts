import type { DestinationId } from "@/config/destinations";

/** Six préréglages du même terrain : relief, matières, cadrage, lumière. */
export type Landscape = {
  index: number;
  cam: [number, number, number];
  at: [number, number, number];
  fov: number;
  water: number; // niveau de l'eau, -9 : aucune
  azimuth: number; // cap du soleil à midi, rad
  far: number; // distance de brume
  haze: [string, string, string]; // horizon aube, jour, soir
  zenith: [string, string, string];
  sun: [string, string, string];
  elev: [number, number, number]; // hauteur du soleil, degrés
  height: string;
  surface: string;
};

export const LANDSCAPES: Record<DestinationId, Landscape> = {
  namibie: {
    index: 0, cam: [0.25, 1.55, 3.25], at: [-0.02, 0.0, 0.35], fov: 46, water: -9, azimuth: 1.05, far: 9.5,
    haze: ["#f3c4a4", "#e9d9c8", "#eba27c"], zenith: ["#93a3cc", "#6f9fcb", "#5d5b94"], sun: ["#ffc08a", "#fff1dc", "#ff9a5e"], elev: [11, 58, 7],
    height: /* glsl */ `
      float dune(vec2 p, float w){ float u=fract(p.x); float a=u<w?u/w:(1.-u)/(1.-w); return a*a*(1.55-.55*a); }
      vec4 land(vec2 p){
        vec2 c=p-vec2(.02,.62); c.x*=.82;
        float ang=atan(c.y,c.x);
        float r=length(c)*(1.+.16*sin(ang*3.+.8)+.10*sin(ang*5.+2.)+.05*sin(ang*9.));
        float pan=1.-smoothstep(.74,.80,r);
        vec2 q=p; q.x+=.34*sin(p.y*1.15+.6)+.10*sin(p.y*3.1+1.); q.y+=.30*sin(p.x*.95+.4);
        float env=.62+.62*smoothstep(-.35,.40,gn(p*.55+3.));
        float a=dune(vec2(q.x*.66+q.y*.17+.12,0.),.68)*env;
        float b=dune(vec2(q.y*.52-q.x*.20+.37,0.),.38)*(1.15-env*.5);
        float h=max(a,b*.86)*.80+min(a,b)*.10;
        float s=dune(vec2(q.x*2.1+q.y*1.3,0.),.7)*.055*(1.-smoothstep(.0,.5,h));
        h=(h+s)*smoothstep(.70,1.55,r)+.012;
        return vec4(h*(1.-pan),pan,a>b*.86?1.:0.,0.);
      }`,
    surface: /* glsl */ `
      float pan=smoothstep(.35,.65,m.y);
      vec3 al=mix(vec3(.74,.31,.135),vec3(.64,.185,.07),smoothstep(.05,.55,hgt));
      al=mix(al,vec3(.82,.46,.26),(1.-smoothstep(.0,.13,hgt))*(1.-pan)*.65);
      float rip=sin((wp.x*1.1+wp.z*.45+tex(wp.xz*.33).r*.35)*150.);
      N=normalize(N+vec3(rip*.05,0.,rip*.02)*(1.-pan)*nearK);
      vec2 cell=wp.xz*9.; float cr=wcell(cell);
      vec3 salt=mix(vec3(.90,.865,.80),vec3(.955,.94,.90),tex(wp.xz*.4).g);
      salt*=1.-.17*smoothstep(.07,.0,cr)*nearK;
      al=mix(al,salt,pan);
      // quelques arbres morts, minuscules, donnent l'échelle
      vec2 tc=wp.xz*7.5; vec2 id=floor(tc); vec2 o=h22(id)*.6+.2; float td=length(fract(tc)-o);
      float tree=step(.90,h12(id+4.))*pan*step(.02,m.y);
      al=mix(al,vec3(.12,.08,.07),tree*smoothstep(.055,.03,td));
      rough=.95;`,
  },
  lofoten: {
    index: 1, cam: [0.1, 0.98, 3.5], at: [0.0, 0.42, 0], fov: 50, water: 0, azimuth: 2.5, far: 11,
    haze: ["#c3b2c9", "#c9dbe4", "#173a4c"], zenith: ["#6f7fb0", "#5d93bd", "#050f22"], sun: ["#ffc6a4", "#fff4e6", "#a9cfe6"], elev: [8, 32, 30],
    height: /* glsl */ `
      vec4 land(vec2 p){
        vec2 q=p+.16*vec2(fbm(p*1.6),fbm(p*1.6+7.));
        // bras de mer sinueux au centre
        float fj=abs(q.x-.15-.38*sin(q.y*1.05+.4)-.12*sin(q.y*2.7));
        float open=smoothstep(.20,.95,fj-.05*q.y);
        float isl=smoothstep(-.42,.25,fbm(q*.75+11.)+.32*open-.12);
        float r=ridge(q*1.05+vec2(3.1,1.7));
        float r2=ridge(q*2.6+9.);
        float h=pow(r,1.7)*1.35+r2*.20*r;
        float pk=1.15*exp(-pow(length((q-vec2(-1.28,-.55))*vec2(1.1,.95)),1.5)*1.6)+1.35*exp(-pow(length((q-vec2(1.45,-1.15))*vec2(1.0,.95)),1.5)*1.5)+.9*exp(-pow(length((q-vec2(-.55,-2.35))*vec2(1.,1.)),1.5)*1.7);
        h=(h*.46+pk*(.50+.42*r+.13*r2))*smoothstep(0.,1.,open)*isl;
        float beach=smoothstep(.0,.07,h);
        h=h*1.02-.07*(1.-open)-.055+.02*fbm(q*9.)*beach;
        return vec4(h,open*isl,r2,0.);
      }`,
    surface: /* glsl */ `
      vec3 rock=mix(vec3(.075,.085,.10),vec3(.17,.18,.20),tex(wp.xz*.9+hgt).g);
      vec3 moss=vec3(.10,.125,.09);
      vec3 al=mix(moss,rock,smoothstep(.10,.32,hgt+(1.-N.y)*.4));
      float snow=smoothstep(.36,.60,N.y+(tex(wp.xz*.7).r-.5)*.35)*smoothstep(.06,.30,hgt+(tex(wp.xz*1.7).g-.5)*.22);
      al=mix(al,vec3(.80,.85,.92),snow);
      rough=.8;`,
  },
  acores: {
    index: 2, cam: [0.15, 2.1, 3.0], at: [0.02, 0.0, -0.05], fov: 46, water: 0, azimuth: 0.9, far: 13,
    haze: ["#e3cfd0", "#d3e2e6", "#e7b7a4"], zenith: ["#8fa3cf", "#6ea6cf", "#66679d"], sun: ["#ffd2ac", "#fff5e4", "#ffa878"], elev: [13, 50, 9],
    height: /* glsl */ `
      vec4 land(vec2 p){
        vec2 q=p+.10*vec2(fbm(p*2.),fbm(p*2.+5.));
        vec2 c=q-vec2(0.,.05); float r=length(c*vec2(.92,1.08));
        float an=atan(c.y,c.x);
        float rimR=1.33+.10*sin(an*2.+1.)+.05*sin(an*5.);
        float gul=ridge(vec2(an*2.6,r*.7)+2.);
        float outer=smoothstep(3.0+.35*sin(an*3.+.5)+.18*fbm(p*2.6),rimR,r);
        float h=(.50+.13*sin(an+2.4)+.10*fbm(q*2.2))*pow(outer,1.35)*(1.-.24*gul*(1.-outer));
        float in_=smoothstep(rimR-.02,rimR-.46,r);
        h=mix(h,.085+.03*fbm(q*4.),in_);
        // lacs jumeaux, séparés par un isthme étroit
        float la=length((c-vec2(-.36,-.08))*vec2(1.,1.12))-.58-.05*fbm(p*4.);
        float lb=length((c-vec2(.55,.30))*vec2(1.05,1.))-.33-.04*fbm(p*4.+3.);
        float lk=min(la,lb);
        h=mix(.052,h,smoothstep(-.02,.09,lk));
        // petits cônes
        for(int i=0;i<5;i++){ float f=float(i); vec2 k=vec2(cos(f*1.35+.5),sin(f*1.35+.5))*(1.95+.22*sin(f*4.)); float d=length(q-k); h+=.15*smoothstep(.30,.05,d)-.075*smoothstep(.09,.02,d); }
        h-=.035*(1.-smoothstep(.0,.25,outer))+.05*step(outer,.001);
        float mk=lk<0.?(la<lb?1.:2.):0.;
        return vec4(h,mk,outer,in_);
      }`,
    surface: /* glsl */ `
      vec2 w0=wp.xz*vec2(9.,11.5)+.8*tex(wp.xz*.22).rg; vec2 id; float ed=vcell(w0,id);
      float rr=h12(id+2.);
      vec3 field=mix(vec3(.13,.235,.08),vec3(.255,.35,.125),rr); field=mix(field,vec3(.095,.18,.065),step(.78,h12(id+9.)));
      vec3 forest=mix(vec3(.075,.17,.08),vec3(.13,.26,.10),tex(wp.xz*1.4).g);
      float slope=1.-N.y;
      vec3 al=mix(field,forest,max(smoothstep(.08,.22,slope+(tex(wp.xz*.6).r-.5)*.3),smoothstep(.54,.62,tex(wp.xz*.31+.2).r)*.85));
      float hedge=smoothstep(.075,.03,ed)*(1.-smoothstep(.16,.24,slope))*nearK;
      al=mix(al,mix(vec3(.07,.14,.06),vec3(.24,.30,.55),step(.72,h12(id+5.))*.6),hedge*.8);
      al=mix(al,forest*.9,m.w*.75);
      al=mix(al,vec3(.115,.10,.095),smoothstep(.40,.62,slope)*(1.-m.w));
      al=mix(al,vec3(.16,.14,.13),smoothstep(.03,.0,hgt)*step(m.w,.3));
      float lakeA=smoothstep(.6,1.,m.y)*(1.-smoothstep(1.,1.4,m.y)), lakeB=smoothstep(1.6,2.,m.y);
      float lake=clamp(lakeA+lakeB,0.,1.)*smoothstep(.0555,.0535,hgt);
      if(lake>.01){ isWater=max(isWater,lake); waterCol=mix(vec3(.02,.115,.34),vec3(.06,.27,.10),lakeB); }
      rough=.9;`,
  },
  patagonie: {
    index: 3, cam: [0.1, 0.86, 3.75], at: [0.02, 0.66, 0], fov: 46, water: 0, azimuth: 1.15, far: 12,
    haze: ["#f1c1b8", "#d3dfe9", "#d99fa6"], zenith: ["#8797c8", "#5f97cb", "#57598f"], sun: ["#ff9c80", "#fff4e6", "#ff8f74"], elev: [12, 46, 8],
    height: /* glsl */ `
      float spire(vec2 p, vec2 c, float w, float H){
        vec2 d=(p-c); float a=atan(d.y,d.x);
        float r=length(d*vec2(1.,.82))*(1.+.14*sin(a*3.+c.x*9.)+.09*sin(a*7.+c.y*5.)+.05*sin(a*13.));
        float k=clamp(1.-r/w,0.,1.);
        return H*(pow(k,.62)*.72+pow(k,2.6)*.28);
      }
      vec4 land(vec2 p){
        vec2 q=p+.05*vec2(fbm(p*3.),fbm(p*3.+4.));
        float r=ridge(q*.9+5.); float r2=ridge(q*2.4+1.);
        float back=smoothstep(.35,-1.1,q.y+.22*sin(q.x*1.6));
        float h=back*(.30+.42*r+.12*r2);
        float s=max(max(spire(q,vec2(.05,-1.0),.44,1.55),spire(q,vec2(-.52,-1.12),.36,1.08)),max(spire(q,vec2(.62,-1.18),.38,1.22),max(spire(q,vec2(-1.02,-1.42),.36,.80),spire(q,vec2(1.16,-1.5),.40,.86))));
        s=max(s,max(spire(q,vec2(.31,-.96),.20,.78),spire(q,vec2(-.24,-.93),.19,.72)));
        h=h*.62+s*(.86+.20*r2);
        // langue glaciaire, du cirque au lac
        float gx=q.x+.15-.26*sin(q.y*1.7+.6);
        float gl=(1.-smoothstep(.22,.46,abs(gx)-.10*smoothstep(-.4,-1.,q.y)))*smoothstep(-1.02,-.72,q.y)*smoothstep(1.02,.86,q.y+.10*sin(q.x*9.));
        gl*=1.-smoothstep(.30,.7,s);
        float gh=.07+.30*smoothstep(1.,-.95,q.y)+.018*ridge(vec2(q.x*2.,q.y*7.));
        h=mix(h,gh,gl);
        // moraines puis lac au premier plan
        float mor=exp(-pow((abs(gx)-.52)*7.,2.))*smoothstep(1.35,.4,q.y)*smoothstep(-.9,-.3,q.y); h+=mor*.13*(1.-gl);
        float side=smoothstep(.55,1.9,abs(q.x+.1)); h+=side*(.18+.55*r)*smoothstep(3.6,.4,q.y);
        float lake=smoothstep(.72,1.12,q.y+.14*sin(q.x*3.+1.)+.10*fbm(q*3.))*(1.-smoothstep(.75,1.35,abs(q.x-.05)+.12*fbm(q*2.5)+max(0.,q.y-2.6)*.6));
        h=mix(h+.035,-.06,lake);
        return vec4(h,gl,s,lake);
      }`,
    surface: /* glsl */ `
      float cr=tex(vec2(wp.x*2.3+wp.z*.6,hgt*.45)).a;
      vec3 gran=mix(vec3(.34,.27,.24),vec3(.58,.48,.42),cr);
      vec3 scree=mix(vec3(.20,.175,.155),vec3(.30,.27,.235),tex(wp.xz*1.2).g);
      vec3 step_=mix(vec3(.28,.25,.13),vec3(.34,.24,.12),tex(wp.xz*.5).r);
      vec3 al=mix(scree,gran,smoothstep(.18,.5,m.z));
      al=mix(mix(step_,al,smoothstep(.12,.40,hgt)),al,smoothstep(.1,.3,m.z));
      float snow=smoothstep(.60,.78,N.y+(tex(wp.xz*1.3).g-.5)*.3)*smoothstep(.34,.56,hgt+(tex(wp.xz*.8).r-.5)*.2);
      al=mix(al,vec3(.88,.91,.96),snow);
      float cv=tex(vec2(wp.x*.55,wp.z*2.1)).a;
      vec3 ice=mix(vec3(.80,.88,.94),vec3(.42,.64,.76),smoothstep(.55,.82,cv)*nearK);
      al=mix(al,ice,smoothstep(.3,.7,m.y));
      if(isWater>.0) waterCol=vec3(.13,.47,.47);
      milky=1.; rough=.85;`,
  },
  kyoto: {
    index: 4, cam: [0.1, 1.02, 3.15], at: [0.0, 0.2, 0.25], fov: 46, water: -9, azimuth: 1.0, far: 7.5,
    haze: ["#ead0c8", "#dbe4e0", "#f2c290"], zenith: ["#9aa6cc", "#83b1cd", "#8a84ac"], sun: ["#ffcda6", "#fff3df", "#ffb767"], elev: [11, 48, 15],
    height: /* glsl */ `
      vec4 land(vec2 p){
        vec2 q=p+.18*vec2(fbm(p*1.2+2.),fbm(p*1.2+8.));
        float val=1.-smoothstep(.40,1.05,length((p-vec2(.05,.75))*vec2(.62,.86))+.10*fbm(p*3.));
        float h=0.;
        h+=.42*exp(-pow(length((q-vec2(-1.5,.35))*vec2(.95,.8)),2.)*1.3);
        h+=.50*exp(-pow(length((q-vec2(1.62,.05))*vec2(.9,.85)),2.)*1.2);
        h+=.60*exp(-pow((q.y+1.05+.22*sin(q.x*1.5))*1.6,2.))*(.62+.38*sin(q.x*1.9+.7));
        h+=.86*exp(-pow((q.y+2.35+.25*sin(q.x*1.1+2.))*1.2,2.))*(.66+.34*sin(q.x*1.35+2.2));
        h+=.16*fbm(q*1.8)+.06*fbm(q*4.);
        h=max(h,0.)*(1.-val);
        float wood=smoothstep(.015,.07,h);
        vec2 id; float cd=wcell(p*21.);
        h+=wood*.040*sqrt(max(0.,1.-cd*cd*1.5));
        return vec4(h,wood,val,cd);
      }`,
    surface: /* glsl */ `
      vec2 tc=wp.xz*21.; float cd; vec2 id=wid(tc,cd);
      float k=h12(id+3.); float zone=smoothstep(.46,.64,tex(wp.xz*.17+.3).r+(k-.5)*.22+.16*exp(-pow(length(wp.xz-vec2(-.72,1.1)),2.)*3.)+.14*exp(-pow(length(wp.xz-vec2(.85,.85)),2.)*4.));
      vec3 gr=mix(vec3(.085,.165,.070),vec3(.19,.285,.095),k);
      vec3 er=k<.35?vec3(.66,.12,.055):k<.7?vec3(.80,.27,.06):vec3(.86,.50,.11);
      vec3 al=mix(gr,er,zone*step(.25,h12(id+8.)));
      al*=.62+.5*sqrt(max(0.,1.-cd*cd));
            vec3 ground=mix(vec3(.50,.45,.37),vec3(.60,.56,.47),tex(wp.xz*.8).g);
      ground=mix(ground,vec3(.17,.22,.11),smoothstep(.50,.62,tex(wp.xz*.55+.2).g));
      al=mix(ground,al,smoothstep(.4,.7,m.y));
      rough=.95;`,
  },
  oman: {
    index: 5, cam: [-0.15, 1.75, 3.45], at: [0.05, 0.0, 0.1], fov: 46, water: 0, azimuth: 0.75, far: 13,
    haze: ["#ecccb6", "#dfe4e2", "#eab394"], zenith: ["#93a3ca", "#5b9fcf", "#6b6b9f"], sun: ["#ffc79c", "#fff6e8", "#ffa06c"], elev: [12, 66, 9],
    height: /* glsl */ `
      vec4 land(vec2 p){
        vec2 q=p+.12*vec2(fbm(p*1.3),fbm(p*1.3+6.));
        // plis parallèles, inclinés et cassés, comme un tapis froissé
        float u=q.x*.78+q.y*.50+.22*sin(q.y*1.7+.5)+.13*sin(q.x*2.6);
        float f=fract(u*1.18); float fold=f<.64?f/.64:(1.-f)/.36;
        float env=.55+.6*smoothstep(-.3,.4,fbm(q*.8+4.));
        float cut=ridge(vec2(q.y*2.4-q.x*1.4,u*1.2)+3.);
        float h=(.62*fold*env+.10)*(1.-.40*cut*cut);
        float st=.055; float t=h/st; h=mix(h,(floor(t)+smoothstep(.2,1.,fract(t)))*st,.46);
        // l'oued
        float wx=q.x+.10-.42*sin(q.y*1.45+.35)-.13*sin(q.y*3.7+1.);
        float wd=abs(wx); float wide=.052+.034*sin(q.y*2.3+1.)+.05*smoothstep(-.7,-1.6,q.y);
        float canyon=smoothstep(wide+.03,wide+.36,wd);
        h=h*canyon+.03; h=mix(-.035,h,smoothstep(wide-.012,wide+.03,wd));
        // la mer, au fond
        float coast=q.y+1.62+.20*sin(q.x*1.5+.6)+.07*sin(q.x*4.1);
        h=mix(-.10,h,smoothstep(-.02,.10,coast)); h*=mix(.10,1.,smoothstep(.06,.62,coast))*step(0.,h)+step(h,0.);
        return vec4(h,u,wd-wide,coast);
      }`,
    surface: /* glsl */ `
      float bd=hgt*18.+m.y*7.+tex(wp.xz*.7).r*1.3;
      float s1=.5+.5*sin(bd*2.1), s2=.5+.5*sin(bd*5.3+1.);
      vec3 al=mix(vec3(.33,.20,.125),vec3(.57,.40,.27),s1); al=mix(al,vec3(.22,.125,.085),s2*.5);
      al=mix(al,vec3(.76,.65,.51),(1.-smoothstep(.03,.12,hgt))*.75);
      float palm=smoothstep(.115,.035,m.z)*smoothstep(-.005,.012,m.z)*smoothstep(.10,.25,m.w);
      vec2 pc=wp.xz*46.; float pd; wid(pc,pd);
      al=mix(al,mix(vec3(.075,.17,.06),vec3(.16,.30,.09),1.-pd),palm*smoothstep(.75,.45,pd-tex(wp.xz*.9).g*.3));
      al=mix(al,vec3(.90,.83,.70),smoothstep(.20,.05,m.w)*smoothstep(-.03,.0,m.w));
      if(isWater>0.) waterCol=mix(vec3(.055,.47,.47),vec3(.03,.33,.47),smoothstep(.05,-.55,m.w));
      shallow=1.; rough=.95;`,
  },
};
