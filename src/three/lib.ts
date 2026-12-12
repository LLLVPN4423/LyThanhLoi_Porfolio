import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { HorizontalBlurShader } from "three/addons/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/addons/shaders/VerticalBlurShader.js";
import type { Tier } from "./types";

/**
 * Shared, GPU-baked material library. One WebGL context means every texture,
 * environment map and material here is uploaded once and reused by all scenes.
 */

/* ——— Tileable noise for bakes (uv ∈ [0,1], integer periods) ——— */
const BAKE_GLSL = /* glsl */ `
float hash21(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
vec2 hash22(vec2 p){ float n = hash21(p); return vec2(n, hash21(p + n + 17.1)); }
float pnoise(vec2 p, vec2 per){
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(mod(i, per)); float b = hash21(mod(i + vec2(1.0, 0.0), per));
  float c = hash21(mod(i + vec2(0.0, 1.0), per)); float d = hash21(mod(i + vec2(1.0, 1.0), per));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float pfbm(vec2 uv, vec2 freq, int oct){
  float s = 0.0; float a = 0.5; vec2 f = freq;
  for (int i = 0; i < 7; i++){ if (i >= oct) break; s += a * pnoise(uv * f, f); f *= 2.0; a *= 0.5; }
  return s;
}
float pridge(vec2 uv, vec2 freq, int oct){
  float s = 0.0; float a = 0.5; vec2 f = freq;
  for (int i = 0; i < 7; i++){ if (i >= oct) break; float n = 1.0 - abs(pnoise(uv * f, f) * 2.0 - 1.0); s += a * n * n; f *= 2.0; a *= 0.5; }
  return s;
}
vec2 pvoronoi(vec2 uv, vec2 per){
  vec2 p = uv * per; vec2 i = floor(p); vec2 f = fract(p); float f1 = 8.0; float f2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y)); vec2 o = hash22(mod(i + g, per)); vec2 r = g + o - f; float d = dot(r, r);
    if (d < f1){ f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return sqrt(vec2(f1, f2));
}
`;

type BakeSpec = {
  /** Defines: float height(vec2 uv); vec3 albedo(vec2 uv, float h) [linear]; vec3 orm(vec2 uv, float h). */
  glsl: string;
  normal: number;
};

const SPECS = {
  bronze: {
    normal: 5,
    glsl: /* glsl */ `
      float patina(vec2 uv, float h){ return smoothstep(0.55, 0.74, pfbm(uv, vec2(5.0), 5) + (0.45 - h) * 0.45); }
      float height(vec2 uv){
        vec2 v = pvoronoi(uv, vec2(18.0));
        float dents = smoothstep(0.0, 0.85, v.x);
        float fine = pfbm(uv, vec2(48.0), 3);
        float scratch = pow(1.0 - abs(pnoise(uv * vec2(3.0, 220.0), vec2(3.0, 220.0)) * 2.0 - 1.0), 24.0);
        return dents * 0.5 + fine * 0.35 - scratch * 0.12 + 0.15;
      }
      vec3 albedo(vec2 uv, float h){
        vec3 lit = vec3(0.36, 0.19, 0.075); vec3 deep = vec3(0.11, 0.05, 0.02); vec3 pat = vec3(0.07, 0.17, 0.13);
        vec3 c = mix(deep, lit, smoothstep(0.1, 0.75, h)) * (0.8 + 0.35 * pfbm(uv, vec2(7.0), 4));
        return mix(c, pat, patina(uv, h) * 0.8);
      }
      vec3 orm(vec2 uv, float h){
        float p = patina(uv, h);
        return vec3(mix(0.6, 1.0, smoothstep(0.05, 0.55, h)), mix(0.26 + 0.2 * pfbm(uv, vec2(16.0), 3), 0.78, p), mix(1.0, 0.1, p));
      }`,
  },
  gold: {
    normal: 0.7,
    glsl: /* glsl */ `
      float brush(vec2 uv){ return pnoise(uv * vec2(24.0, 420.0), vec2(24.0, 420.0)); }
      float height(vec2 uv){ return brush(uv) * 0.14 + pfbm(uv, vec2(32.0), 3) * 0.12 + 0.5; }
      vec3 albedo(vec2 uv, float h){
        float tarnish = smoothstep(0.55, 0.8, pfbm(uv, vec2(4.0), 4));
        return mix(vec3(0.95, 0.63, 0.24), vec3(0.55, 0.36, 0.14), tarnish * 0.45) * (0.92 + 0.08 * pfbm(uv, vec2(9.0), 3));
      }
      vec3 orm(vec2 uv, float h){
        float tarnish = smoothstep(0.55, 0.8, pfbm(uv, vec2(4.0), 4));
        return vec3(1.0, 0.2 + 0.05 * brush(uv) + 0.16 * tarnish, 1.0);
      }`,
  },
  marble: {
    normal: 1.2,
    glsl: /* glsl */ `
      float veins(vec2 uv){
        vec2 q = vec2(pfbm(uv, vec2(3.0), 5), pfbm(uv + 0.37, vec2(3.0), 5));
        return pridge(fract(uv + q * 0.4), vec2(2.0), 5);
      }
      float height(vec2 uv){ return 0.6 - veins(uv) * 0.18 + pfbm(uv, vec2(40.0), 2) * 0.04; }
      vec3 albedo(vec2 uv, float h){
        float v = veins(uv); float cloud = pfbm(uv, vec2(4.0), 5);
        float fine = pridge(uv * 1.0 + vec2(pfbm(uv + 1.7, vec2(6.0), 4)) * 0.25, vec2(7.0), 4);
        vec3 base = mix(vec3(0.5, 0.48, 0.45), vec3(0.72, 0.7, 0.65), cloud);
        base *= 1.0 - smoothstep(0.62, 0.9, fine) * 0.28;
        base = mix(base, vec3(0.18, 0.19, 0.22), smoothstep(0.42, 0.82, v) * 0.8);
        return mix(base, vec3(0.55, 0.42, 0.22), smoothstep(0.86, 0.95, v) * 0.5);
      }
      vec3 orm(vec2 uv, float h){ return vec3(1.0, 0.14 + veins(uv) * 0.22 + pfbm(uv, vec2(10.0), 3) * 0.08, 0.0); }`,
  },
  obsidian: {
    normal: 2,
    glsl: /* glsl */ `
      float height(vec2 uv){
        vec2 v = pvoronoi(uv, vec2(6.0));
        return 0.6 + pfbm(uv, vec2(20.0), 4) * 0.15 - (1.0 - smoothstep(0.0, 0.04, v.y - v.x)) * 0.25;
      }
      vec3 albedo(vec2 uv, float h){
        float sp = step(0.994, hash21(floor(uv * 512.0)));
        vec3 c = vec3(0.012, 0.014, 0.02) * (0.7 + 0.6 * pfbm(uv, vec2(5.0), 4));
        return c + sp * vec3(0.18, 0.2, 0.24) + vec3(0.0, 0.01, 0.025) * smoothstep(0.6, 0.9, pridge(uv, vec2(3.0), 4));
      }
      vec3 orm(vec2 uv, float h){ return vec3(mix(0.7, 1.0, h), 0.08 + 0.3 * pfbm(uv, vec2(8.0), 3), 0.0); }`,
  },
  bark: {
    normal: 9,
    glsl: /* glsl */ `
      float fiss(vec2 uv){ vec2 v = pvoronoi(uv, vec2(9.0, 3.0)); return smoothstep(0.0, 0.16, v.y - v.x); }
      float height(vec2 uv){
        float plates = fiss(uv);
        float fibre = pfbm(uv, vec2(24.0, 4.0), 5);
        return plates * 0.62 + fibre * 0.33 + pfbm(uv, vec2(64.0), 2) * 0.05;
      }
      vec3 albedo(vec2 uv, float h){
        float f = fiss(uv);
        vec3 plate = mix(vec3(0.07, 0.06, 0.05), vec3(0.16, 0.14, 0.11), pfbm(uv, vec2(6.0, 3.0), 4));
        vec3 c = mix(vec3(0.018, 0.014, 0.01), plate, smoothstep(0.05, 0.6, f));
        float moss = smoothstep(0.58, 0.8, pfbm(uv + 0.21, vec2(4.0, 2.0), 5)) * (1.0 - f * 0.6);
        return mix(c, vec3(0.05, 0.1, 0.03), moss * 0.8);
      }
      vec3 orm(vec2 uv, float h){ return vec3(mix(0.3, 1.0, smoothstep(0.0, 0.6, fiss(uv))), 0.9, 0.0); }`,
  },
  rock: {
    normal: 7,
    glsl: /* glsl */ `
      float warp(vec2 uv){ return pfbm(uv, vec2(4.0, 2.0), 4); }
      float layer(vec2 uv){ return (uv.y + warp(uv) * 0.18) * 6.0; }
      float height(vec2 uv){
        float s = fract(layer(uv));
        float ledge = smoothstep(0.0, 0.12, s) * (1.0 - smoothstep(0.85, 1.0, s));
        vec2 v = pvoronoi(uv, vec2(10.0, 6.0));
        float crack = smoothstep(0.0, 0.05, v.y - v.x);
        return ledge * 0.35 + pfbm(uv, vec2(12.0, 6.0), 5) * 0.4 + crack * 0.25;
      }
      vec3 albedo(vec2 uv, float h){
        float id = hash21(vec2(floor(layer(uv)), 3.0));
        vec3 c = id < 0.25 ? vec3(0.17, 0.15, 0.13) : id < 0.5 ? vec3(0.23, 0.17, 0.1) : id < 0.75 ? vec3(0.1, 0.105, 0.11) : vec3(0.3, 0.28, 0.25);
        return c * (0.7 + 0.5 * h) * (0.85 + 0.3 * pfbm(uv, vec2(20.0), 3));
      }
      vec3 orm(vec2 uv, float h){ return vec3(mix(0.45, 1.0, h), 0.88, 0.0); }`,
  },
  moss: {
    normal: 6,
    glsl: /* glsl */ `
      float height(vec2 uv){ vec2 v = pvoronoi(uv, vec2(16.0)); return (1.0 - v.x) * 0.45 + pfbm(uv, vec2(24.0), 5) * 0.55; }
      vec3 albedo(vec2 uv, float h){
        float n = pfbm(uv, vec2(5.0), 5);
        vec3 c = mix(vec3(0.04, 0.08, 0.025), vec3(0.11, 0.17, 0.05), n);
        c = mix(c, vec3(0.12, 0.1, 0.06), smoothstep(0.62, 0.8, pfbm(uv + 0.5, vec2(3.0), 4)));
        return c * (0.6 + 0.6 * h);
      }
      vec3 orm(vec2 uv, float h){ return vec3(mix(0.5, 1.0, h), 0.95, 0.0); }`,
  },
  tiles: {
    normal: 3,
    glsl: /* glsl */ `
      float seam(vec2 uv){ vec2 g = fract(uv * 4.0); return smoothstep(0.0, 0.012, min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y))); }
      float height(vec2 uv){ return seam(uv) * 0.8 + pfbm(uv, vec2(32.0), 3) * 0.06; }
      vec3 albedo(vec2 uv, float h){
        float t = hash21(floor(uv * 4.0));
        float v = pridge(uv, vec2(3.0), 5);
        vec3 c = mix(vec3(0.022, 0.025, 0.032), vec3(0.04, 0.042, 0.05), t) + vec3(0.03) * smoothstep(0.7, 0.95, v);
        return c * mix(0.4, 1.0, seam(uv));
      }
      vec3 orm(vec2 uv, float h){ float s = seam(uv); return vec3(mix(0.4, 1.0, s), mix(0.7, 0.12 + 0.22 * pfbm(uv, vec2(6.0), 4), s), 0.0); }`,
  },
  steel: {
    normal: 2.5,
    glsl: /* glsl */ `
      float panel(vec2 uv){
        vec2 g = fract(uv * vec2(4.0, 2.0)); float e = min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y));
        return smoothstep(0.0, 0.008, e);
      }
      float brush(vec2 uv){ return pnoise(uv * vec2(256.0, 2.0), vec2(256.0, 2.0)); }
      float height(vec2 uv){ return panel(uv) * 0.7 + brush(uv) * 0.15 + 0.1; }
      vec3 albedo(vec2 uv, float h){
        float t = hash21(floor(uv * vec2(4.0, 2.0)));
        return vec3(0.42, 0.44, 0.47) * (0.75 + 0.2 * t) * mix(0.5, 1.0, panel(uv));
      }
      vec3 orm(vec2 uv, float h){ return vec3(mix(0.5, 1.0, panel(uv)), 0.3 + 0.12 * brush(uv) + 0.1 * pfbm(uv, vec2(4.0), 3), 1.0); }`,
  },
  concrete: {
    normal: 3,
    glsl: /* glsl */ `
      float form(vec2 uv){ vec2 g = fract(uv * vec2(1.0, 6.0)); return smoothstep(0.0, 0.015, min(g.y, 1.0 - g.y)); }
      float pores(vec2 uv){ vec2 v = pvoronoi(uv, vec2(48.0)); return smoothstep(0.0, 0.09, v.x); }
      float height(vec2 uv){ return form(uv) * 0.45 + pores(uv) * 0.3 + pfbm(uv, vec2(14.0), 4) * 0.25; }
      vec3 albedo(vec2 uv, float h){
        float n = pfbm(uv, vec2(5.0), 5);
        vec3 c = mix(vec3(0.15, 0.155, 0.16), vec3(0.32, 0.32, 0.315), n);
        c *= mix(0.5, 1.0, pores(uv)) * mix(0.72, 1.0, form(uv));
        return c * (0.9 + 0.1 * pfbm(uv * vec2(1.0, 6.0), vec2(1.0, 6.0), 3));
      }
      vec3 orm(vec2 uv, float h){ return vec3(mix(0.45, 1.0, pores(uv)), 0.86, 0.0); }`,
  },
  machined: {
    normal: 0.6,
    glsl: /* glsl */ `
      float brush(vec2 uv){ return pnoise(uv * vec2(6.0, 512.0), vec2(6.0, 512.0)); }
      float height(vec2 uv){ return brush(uv) * 0.12 + pfbm(uv, vec2(24.0), 3) * 0.06 + 0.5; }
      vec3 albedo(vec2 uv, float h){ return vec3(0.56, 0.58, 0.62) * (0.9 + 0.1 * pfbm(uv, vec2(5.0), 3)); }
      vec3 orm(vec2 uv, float h){ return vec3(1.0, 0.24 + 0.06 * brush(uv) + 0.08 * pfbm(uv, vec2(4.0), 3), 1.0); }`,
  },
} satisfies Record<string, BakeSpec>;

export type MapSet = { map: THREE.Texture; normalMap: THREE.Texture; orm: THREE.Texture };
export type BakeName = keyof typeof SPECS;

const BAKE_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function markShared<T extends THREE.Material | THREE.Texture>(x: T) {
  x.userData.shared = true;
  return x;
}

export class MaterialLibrary {
  private maps = new Map<string, MapSet>();
  private mats = new Map<string, THREE.Material>();
  private targets: THREE.WebGLRenderTarget[] = [];
  private roomTex: THREE.Texture | null = null;
  private studioTex: THREE.Texture | null = null;
  private skyTex: Promise<THREE.Texture> | null = null;
  private leafTex: THREE.Texture | null = null;
  private glowTex: THREE.Texture | null = null;
  private anisotropy: number;

  constructor(
    private renderer: THREE.WebGLRenderer,
    readonly tier: Tier,
  ) {
    this.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  /** Frees every shared texture, bake target and material (tier change / lost context). */
  dispose() {
    for (const m of this.mats.values()) m.dispose();
    for (const rt of this.targets) rt.dispose();
    this.roomTex?.dispose();
    this.studioTex?.dispose();
    this.leafTex?.dispose();
    this.glowTex?.dispose();
    void this.skyTex?.then((t) => t.dispose(), () => undefined);
    this.mats.clear();
    this.maps.clear();
    this.targets = [];
    this.roomTex = this.studioTex = this.leafTex = this.glowTex = null;
    this.skyTex = null;
  }

  /** Neutral studio reflections (shared PMREM). */
  room() {
    if (!this.roomTex) {
      const pm = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.roomTex = markShared(pm.fromScene(room, 0.04).texture);
      (room as unknown as { dispose?: () => void }).dispose?.();
      pm.dispose();
    }
    return this.roomTex;
  }

  /**
   * Dark studio: black room with a few softbox strips. Gives glass, gems and polished
   * metal controlled highlights and deep reflections instead of a uniformly bright box.
   */
  studio() {
    if (!this.studioTex) {
      const s = new THREE.Scene();
      const room = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x07090d, side: THREE.BackSide }));
      s.add(room);
      const box = (w: number, h: number, color: number, k: number, pos: [number, number, number]) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
        m.position.set(...pos);
        m.lookAt(0, 0, 0);
        s.add(m);
        return m;
      };
      box(10, 3, 0xfff1dc, 6, [-6, 9, 6]); // key softbox, warm, high left
      box(2, 12, 0xdbe8ff, 3, [9, 1, 2]); // vertical strip, cool, right
      box(2, 10, 0xffe6c8, 1.6, [-9, 0, -4]); // rim strip behind left
      box(14, 1.2, 0xffffff, 1.2, [0, -3, 10]); // low front bounce
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.studioTex = markShared(pm.fromScene(s, 0.02).texture);
      pm.dispose();
      s.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
    }
    return this.studioTex;
  }

  /** Same 1K HDRI the /3d realm ships, decoded and prefiltered once. */
  sky() {
    this.skyTex ??= new HDRLoader().loadAsync("/3d/assets/hdri/industrial_sunset_puresky_1k.hdr").then((tex) => {
      const pm = new THREE.PMREMGenerator(this.renderer);
      const out = markShared(pm.fromEquirectangular(tex).texture);
      tex.dispose();
      pm.dispose();
      return out;
    });
    return this.skyTex;
  }

  /** PBR maps baked on the GPU from tileable procedural noise. */
  bake(name: BakeName): MapSet {
    const hit = this.maps.get(name);
    if (hit) return hit;
    const spec: BakeSpec = SPECS[name];
    const hero = name === "bronze" || name === "bark" || name === "marble" || name === "gold";
    const size = this.tier === "low" ? (hero ? 512 : 256) : hero ? 1024 : 512;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPass: { value: 0 } },
      vertexShader: BAKE_VERT,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform int uPass; varying vec2 vUv;
        ${BAKE_GLSL}
        ${spec.glsl}
        void main(){
          vec2 uv = vUv; float h = height(uv);
          if (uPass == 0) { gl_FragColor = vec4(albedo(uv, h), 1.0); return; }
          if (uPass == 1) {
            float e = 1.0 / ${size.toFixed(1)};
            float hx = height(uv + vec2(e, 0.0)) - height(uv - vec2(e, 0.0));
            float hy = height(uv + vec2(0.0, e)) - height(uv - vec2(0.0, e));
            vec3 n = normalize(vec3(-hx * ${spec.normal.toFixed(2)} * ${(size / 64).toFixed(1)}, -hy * ${spec.normal.toFixed(2)} * ${(size / 64).toFixed(1)}, 1.0));
            gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); return;
          }
          gl_FragColor = vec4(orm(uv, h), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new FullScreenQuad(mat);
    const prevTarget = this.renderer.getRenderTarget();
    const out = [0, 1, 2].map((pass) => {
      const rt = new THREE.WebGLRenderTarget(size, size, {
        type: THREE.UnsignedByteType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: this.anisotropy,
        colorSpace: pass === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace,
        depthBuffer: false,
      });
      mat.uniforms.uPass.value = pass;
      this.renderer.setRenderTarget(rt);
      quad.render(this.renderer);
      this.targets.push(rt);
      return markShared(rt.texture);
    });
    this.renderer.setRenderTarget(prevTarget);
    quad.dispose();
    mat.dispose();
    const set = { map: out[0], normalMap: out[1], orm: out[2] };
    this.maps.set(name, set);
    return set;
  }

  private pbr(name: BakeName, extra: THREE.MeshPhysicalMaterialParameters = {}, physical = false) {
    const m = this.bake(name);
    const params = {
      map: m.map,
      normalMap: m.normalMap,
      aoMap: m.orm,
      roughnessMap: m.orm,
      metalnessMap: m.orm,
      roughness: 1,
      metalness: 1,
      ...extra,
    };
    return physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  }

  /** Cached shared material. Scenes must clone() before animating material properties. */
  get(key: "bronze" | "gold" | "goldPolished" | "marble" | "obsidian" | "bark" | "rock" | "moss" | "tiles" | "steel" | "machined" | "concrete") {
    const hit = this.mats.get(key);
    if (hit) return hit as THREE.MeshStandardMaterial;
    let m: THREE.MeshStandardMaterial;
    switch (key) {
      case "bronze":
        m = this.pbr("bronze", { envMapIntensity: 1.1 });
        break;
      case "gold":
        m = this.pbr("gold", { envMapIntensity: 1.2, normalScale: new THREE.Vector2(0.6, 0.6) });
        break;
      case "goldPolished":
        m = this.pbr(
          "gold",
          {
            envMapIntensity: 1.3,
            roughness: 0.55,
            normalScale: new THREE.Vector2(0.25, 0.25),
            clearcoat: this.tier === "low" ? 0 : 0.6,
            clearcoatRoughness: 0.12,
          },
          true,
        );
        break;
      case "marble":
        m = this.pbr("marble", { metalness: 0, envMapIntensity: 0.9, normalScale: new THREE.Vector2(0.4, 0.4) });
        break;
      case "obsidian":
        m = this.pbr("obsidian", { metalness: 0, envMapIntensity: 1.2 });
        break;
      case "bark":
        m = this.pbr("bark", { metalness: 0, normalScale: new THREE.Vector2(1.4, 1.4) });
        break;
      case "rock":
        m = this.pbr("rock", { metalness: 0, normalScale: new THREE.Vector2(1.3, 1.3) });
        break;
      case "concrete":
        m = this.pbr("concrete", { metalness: 0, envMapIntensity: 0.6, normalScale: new THREE.Vector2(0.9, 0.9) });
        break;
      case "moss":
        m = this.pbr("moss", { metalness: 0 });
        break;
      case "tiles":
        m = this.pbr("tiles", { metalness: 0, envMapIntensity: 1.1 });
        break;
      case "steel":
        m = this.pbr("steel", { envMapIntensity: 1 });
        break;
      case "machined":
        m = this.pbr("machined", { envMapIntensity: 1.1 });
        break;
    }
    markShared(m);
    this.mats.set(key, m);
    return m;
  }

  /** Scene-owned copy of a library material (safe to animate; disposed with the scene). */
  own(key: Parameters<MaterialLibrary["get"]>[0]) {
    const m = this.get(key).clone();
    m.userData.shared = false;
    return m;
  }

  /** Real refraction on capable GPUs; reflective thin glass elsewhere. */
  glass(tint: THREE.ColorRepresentation = 0xffffff, opts: { thickness?: number; roughness?: number; ior?: number } = {}) {
    if (this.tier === "high") {
      return new THREE.MeshPhysicalMaterial({
        color: tint,
        metalness: 0,
        roughness: opts.roughness ?? 0.04,
        transmission: 1,
        thickness: opts.thickness ?? 0.4,
        ior: opts.ior ?? 1.5,
        envMapIntensity: 1.2,
        specularIntensity: 1,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      color: tint,
      metalness: 0,
      roughness: opts.roughness ?? 0.05,
      transparent: true,
      opacity: 0.22,
      envMapIntensity: 1.6,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  /** Cut-stone crystal: dispersion + attenuation on high tier, faceted emissive glass otherwise. */
  crystal(color: THREE.ColorRepresentation, glow = 0.12) {
    const c = new THREE.Color(color);
    if (this.tier === "high") {
      return new THREE.MeshPhysicalMaterial({
        color: c.clone().lerp(new THREE.Color(0xffffff), 0.55),
        metalness: 0,
        roughness: 0.02,
        transmission: 1,
        thickness: 0.9,
        ior: 2.0,
        dispersion: 0.25,
        attenuationColor: c,
        attenuationDistance: 0.8,
        emissive: c,
        emissiveIntensity: glow,
        flatShading: true,
        envMapIntensity: 1.6,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      color: c,
      metalness: 0.1,
      roughness: 0.06,
      transparent: true,
      opacity: 0.88,
      emissive: c,
      emissiveIntensity: glow + 0.18,
      flatShading: true,
      envMapIntensity: 2,
      clearcoat: 1,
    });
  }

  /** Canvas-painted leaf spray atlas (2×2 variants) with alpha. */
  leaves() {
    if (this.leafTex) return this.leafTex;
    const S = this.tier === "low" ? 512 : 1024;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d")!;
    const rnd = seeded(11);
    const cell = S / 2;
    for (let v = 0; v < 4; v++) {
      const ox = (v % 2) * cell;
      const oy = Math.floor(v / 2) * cell;
      g.save();
      g.translate(ox + cell / 2, oy + cell * 0.95);
      g.strokeStyle = "#3a2f22";
      g.lineWidth = cell * 0.012;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(cell * 0.05, -cell * 0.45, -cell * 0.02, -cell * 0.85);
      g.stroke();
      const count = 7 + v * 2;
      for (let i = 0; i < count; i++) {
        const t = 0.15 + (i / count) * 0.8;
        const side = i % 2 ? 1 : -1;
        const len = cell * (0.16 + rnd() * 0.1) * (1.15 - t * 0.4);
        const ang = side * (0.6 + rnd() * 0.5) - Math.PI / 2;
        g.save();
        g.translate(cell * 0.03 * Math.sin(t * 3), -cell * 0.85 * t);
        g.rotate(ang + Math.PI / 2);
        const hue = 95 + rnd() * 40;
        const light = 22 + rnd() * 18;
        const grd = g.createLinearGradient(0, 0, 0, -len);
        grd.addColorStop(0, `hsl(${hue}, 45%, ${light - 6}%)`);
        grd.addColorStop(1, `hsl(${hue + 10}, 55%, ${light + 10}%)`);
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(len * 0.42, -len * 0.25, len * 0.3, -len * 0.8, 0, -len);
        g.bezierCurveTo(-len * 0.3, -len * 0.8, -len * 0.42, -len * 0.25, 0, 0);
        g.fill();
        g.strokeStyle = `hsla(${hue}, 40%, ${light + 22}%, 0.55)`;
        g.lineWidth = Math.max(1, len * 0.03);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -len * 0.92);
        g.stroke();
        g.restore();
      }
      g.restore();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.anisotropy;
    this.leafTex = markShared(tex);
    return tex;
  }

  glow() {
    if (this.glowTex) return this.glowTex;
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.22, "rgba(255,255,255,0.45)");
    grd.addColorStop(0.55, "rgba(255,255,255,0.1)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.glowTex = markShared(tex);
    return tex;
  }

  /**
   * Bakes a soft contact shadow once (drei-style depth-from-below + blur).
   * Only objects passed in `include` contribute.
   */
  contactShadow(
    scene: THREE.Scene,
    include: THREE.Object3D[],
    o: { size: number; height: number; y?: number; darkness?: number; blur?: number; res?: number },
  ) {
    const res = o.res ?? (this.tier === "low" ? 256 : 512);
    const opts = { type: THREE.HalfFloatType, depthBuffer: true };
    const rtA = new THREE.WebGLRenderTarget(res, res, opts);
    const rtB = new THREE.WebGLRenderTarget(res, res, opts);
    const half = o.size / 2;
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0, o.height);
    cam.position.set(0, o.y ?? 0, 0);
    cam.rotation.x = Math.PI / 2;
    cam.updateMatrixWorld();
    const LAYER = 7;
    cam.layers.set(LAYER);
    for (const obj of include) obj.traverse((x) => x.layers.enable(LAYER));
    scene.updateMatrixWorld(true);

    const depth = new THREE.MeshDepthMaterial();
    const darkness = (o.darkness ?? 1.2).toFixed(2);
    depth.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );",
        `gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * ${darkness} );`,
      );
    };
    depth.depthTest = false;
    depth.depthWrite = false;
    const blurMat = (s: typeof HorizontalBlurShader) =>
      new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.clone(s.uniforms),
        vertexShader: s.vertexShader,
        fragmentShader: s.fragmentShader,
      });
    const hb = blurMat(HorizontalBlurShader);
    const vb = blurMat(VerticalBlurShader as unknown as typeof HorizontalBlurShader);
    hb.depthTest = vb.depthTest = false;
    const quad = new FullScreenQuad(hb);

    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const prevColor = r.getClearColor(new THREE.Color());
    const prevAlpha = r.getClearAlpha();
    const prevBg = scene.background;
    const prevScissor = r.getScissorTest();
    r.setScissorTest(false);
    scene.background = null;
    scene.overrideMaterial = depth;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(rtA);
    r.clear();
    const shadowMapWas = r.shadowMap.enabled;
    r.shadowMap.enabled = false;
    r.render(scene, cam);
    r.shadowMap.enabled = shadowMapWas;
    scene.overrideMaterial = null;
    scene.background = prevBg;

    const blur = o.blur ?? 2.5;
    for (const k of [1, 0.5]) {
      quad.material = hb;
      hb.uniforms.tDiffuse.value = rtA.texture;
      hb.uniforms.h.value = (blur * k) / 256;
      r.setRenderTarget(rtB);
      quad.render(r);
      quad.material = vb;
      vb.uniforms.tDiffuse.value = rtB.texture;
      vb.uniforms.v.value = (blur * k) / 256;
      r.setRenderTarget(rtA);
      quad.render(r);
    }
    r.setRenderTarget(prevTarget);
    r.setClearColor(prevColor, prevAlpha);
    r.setScissorTest(prevScissor);
    for (const obj of include) obj.traverse((x) => x.layers.disable(LAYER));
    quad.dispose();
    hb.dispose();
    vb.dispose();
    depth.dispose();
    rtB.dispose();

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(o.size, o.size).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: rtA.texture, transparent: true, depthWrite: false, toneMapped: false }),
    );
    plane.scale.z = -1;
    plane.position.y = (o.y ?? 0) + 0.003;
    plane.renderOrder = 1;
    plane.userData.disposeRT = rtA;
    return plane;
  }
}

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
