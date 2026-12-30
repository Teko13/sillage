import * as THREE from "three";

/**
 * Ombre au sol : la silhouette réelle de l'avion est projetée selon le soleil
 * dans une petite texture, puis adoucie selon l'altitude. Rendue en alpha
 * prémultiplié : elle tombe donc réellement sur les textes HTML.
 */
export class GroundShadow {
  readonly scene = new THREE.Scene();
  private rt: THREE.WebGLRenderTarget;
  private cast: THREE.ShaderMaterial;
  private mat: THREE.ShaderMaterial;
  private quad: THREE.Mesh;
  private cam = new THREE.OrthographicCamera(-1e4, 1e4, 1e4, -1e4, -1e4, 1e4);
  private prevClear = new THREE.Color();

  constructor(size = 512) {
    this.rt = new THREE.WebGLRenderTarget(size, size, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      depthBuffer: false,
    });
    this.cam.layers.set(0);
    this.cast = new THREE.ShaderMaterial({
      uniforms: { uCenter: { value: new THREE.Vector2() }, uHalf: { value: 24 }, uShear: { value: new THREE.Vector2() } },
      vertexShader: /* glsl */ `
        uniform vec2 uCenter; uniform float uHalf; uniform vec2 uShear;
        void main(){
          vec4 w = modelMatrix * vec4(position,1.);
          vec2 g = w.xz - w.y*uShear;
          gl_Position = vec4((g-uCenter)/uHalf, 0., 1.);
        }`,
      fragmentShader: `void main(){ gl_FragColor = vec4(1.); }`,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.rt.texture },
        uBlur: { value: 0.01 },
        uOpacity: { value: 0.4 },
        uContact: { value: 0 },
        uUnder: { value: new THREE.Vector2() },
        uColor: { value: new THREE.Color("#10312B").convertLinearToSRGB() },
        uHalf: { value: 24 },
        uCenter: { value: new THREE.Vector2() },
        uRed: { value: new THREE.Vector2() },
        uGreen: { value: new THREE.Vector2() },
        uGlow: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec2 vW; uniform float uHalf; uniform vec2 uCenter;
        void main(){
          vUv = position.xz*.5+.5;
          vW = position.xz*uHalf + uCenter;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, 0., vW.y, 1.);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv; varying vec2 vW;
        uniform sampler2D uMap; uniform float uBlur, uOpacity, uContact, uGlow; uniform vec2 uUnder, uRed, uGreen; uniform vec3 uColor;
        float soft(vec2 uv, float r){
          float s = 0., w = 0.;
          float lod = log2(max(1., r*512.*.42));
          for(int i=0;i<26;i++){
            float k = (float(i)+.5)/26.;
            float a = float(i)*2.39996;
            vec2 o = vec2(cos(a),sin(a))*sqrt(k)*r;
            float g = exp(-k*2.2);
            s += textureLod(uMap, uv+o, lod).r*g; w += g;
          }
          return s/w;
        }
        void main(){
          float a = soft(vUv, uBlur)*uOpacity;
          float c = uContact > .001 ? soft(vUv + uUnder, .055)*uContact : 0.;
          a = 1.-(1.-a)*(1.-c);
          vec2 e = min(vUv, 1.-vUv);
          a *= smoothstep(0.,.03,min(e.x,e.y));
          vec3 col = uColor*a;
          float gr = exp(-dot(vW-uRed,vW-uRed)*.55)*uGlow, gg = exp(-dot(vW-uGreen,vW-uGreen)*.55)*uGlow;
          col += vec3(1.,.32,.24)*gr + vec3(.2,.85,.55)*gg;
          gl_FragColor = vec4(col, clamp(a + (gr+gg)*.8, 0., 1.));
        }`,
      transparent: true,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false,
      depthTest: false,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.quad = new THREE.Mesh(g, this.mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** altitude : hauteur des roues au-dessus de la page, en mètres. */
  update(gl: THREE.WebGLRenderer, planeScene: THREE.Scene, plane: THREE.Object3D, sun: THREE.Vector3, altitude: number, strength: number, tips: { l: THREE.Vector3; r: THREE.Vector3 }, glow: number) {
    const u = this.mat.uniforms;
    const c = this.cast.uniforms;
    const sx = sun.x / sun.y;
    const sz = sun.z / sun.y;
    const h = plane.position.y;
    c.uShear.value.set(sx, sz);
    const cx = plane.position.x - h * sx;
    const cz = plane.position.z - h * sz;
    const half = 23 + altitude * 0.25;
    c.uCenter.value.set(cx, cz);
    c.uHalf.value = half;
    u.uCenter.value.set(cx, cz);
    u.uHalf.value = half;
    u.uUnder.value.set((-2.2 * sx) / (2 * half), (-2.2 * sz) / (2 * half));
    u.uBlur.value = 0.009 + altitude * 0.0042;
    u.uOpacity.value = strength * (0.43 / (1 + altitude * 0.045));
    u.uContact.value = strength * 0.3 * Math.max(0, 1 - altitude / 5);
    u.uRed.value.set(tips.l.x, tips.l.z);
    u.uGreen.value.set(tips.r.x, tips.r.z);
    u.uGlow.value = glow * Math.max(0, 1 - altitude / 12);

    const oldT = gl.getRenderTarget();
    const oldA = gl.getClearAlpha();
    gl.getClearColor(this.prevClear);
    const oldSh = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    planeScene.overrideMaterial = this.cast;
    gl.setRenderTarget(this.rt);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(planeScene, this.cam);
    planeScene.overrideMaterial = null;
    gl.setRenderTarget(oldT);
    gl.setClearColor(this.prevClear, oldA);
    gl.shadowMap.autoUpdate = oldSh;
  }

  dispose() {
    this.rt.dispose();
    this.cast.dispose();
    this.mat.dispose();
  }
}
