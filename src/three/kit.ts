import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { Anchor } from "./types";

export { THREE, mergeGeometries, mergeVertices };

/* ——— Motion ——— */

export const damp = THREE.MathUtils.damp;

export function wrapAngle(d: number) {
  d = (d + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

export function dampAngle(a: number, b: number, lambda: number, dt: number) {
  return a + wrapAngle(b - a) * (1 - Math.exp(-lambda * dt));
}

/**
 * Critically damped spring (exact integration): eases in and out, carries inertia,
 * never overshoots. `omega` ≈ responsiveness (rad/s).
 */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(target: number, omega: number, dt: number) {
    const x0 = this.x - target;
    const e = Math.exp(-omega * dt);
    const k = (this.v + omega * x0) * dt;
    this.x = target + (x0 + k) * e;
    this.v = (this.v - omega * k) * e;
    return this.x;
  }
  stepAngle(target: number, omega: number, dt: number) {
    return this.step(this.x + wrapAngle(target - this.x), omega, dt);
  }
  snap(x: number) {
    this.x = x;
    this.v = 0;
    return x;
  }
  settled(target: number, eps = 1e-3) {
    return Math.abs(this.x - target) < eps && Math.abs(this.v) < eps;
  }
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cheap smooth 1D noise for CPU-side shaping (seeded). */
export function noise1(seed: number) {
  const rnd = mulberry32(seed);
  const table = Array.from({ length: 256 }, () => rnd() * 2 - 1);
  return (x: number) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return table[i & 255] * (1 - u) + table[(i + 1) & 255] * u;
  };
}

/** Cheap 2D value noise for CPU terrain shaping. */
export function noise2(seed: number) {
  const rnd = mulberry32(seed);
  const table = Array.from({ length: 512 }, () => rnd() * 2 - 1);
  const h = (x: number, y: number) => table[(x * 73 + y * 151) & 511];
  return (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = h(ix, iy);
    const b = h(ix + 1, iy);
    const c = h(ix, iy + 1);
    const d = h(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
}

export function fbm2(n: (x: number, y: number) => number, x: number, y: number, oct = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * n(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

/** Camera distance so a width × height box fits a perspective camera. */
export function fitDistance(fovDeg: number, aspect: number, width: number, height: number) {
  const t = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  return Math.max(height / 2 / t, width / 2 / (t * aspect));
}

/* ——— Anchors ——— */

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();

export function projectTo(out: Anchor, world: THREE.Vector3, camera: THREE.Camera, w: number, h: number, radius?: number) {
  _p.copy(world).project(camera);
  out.x = (_p.x * 0.5 + 0.5) * w;
  out.y = (-_p.y * 0.5 + 0.5) * h;
  out.z = _p.z;
  out.visible = _p.z > -1 && _p.z < 1;
  if (radius !== undefined) {
    _q.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(radius).add(world).project(camera);
    out.r = Math.abs(_q.x - _p.x) * 0.5 * w;
  }
}

export function makeAnchors(n: number): Anchor[] {
  return Array.from({ length: n }, () => ({ x: 0, y: 0, visible: false }));
}

/* ——— Lifecycle ——— */

/** Disposes everything a scene owns; shared library textures/materials are skipped. */
export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    (mesh.userData.disposeRT as THREE.WebGLRenderTarget | undefined)?.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      if (m.userData.shared) continue;
      for (const v of Object.values(m)) {
        if (v instanceof THREE.Texture && !v.userData.shared) v.dispose();
      }
      m.dispose();
    }
  });
}

/** Precompiles programs (parallel when supported) and uploads textures before first view. */
export async function prepareScene(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture && !(v as THREE.Texture).isRenderTargetTexture) renderer.initTexture(v);
    }
  });
  await renderer.compileAsync(scene, camera);
}

/**
 * Renders onto a transparent stage. three clears its transmission target to half-white
 * whenever the clear alpha is < 1, which turns refractive glass milky; clearing the stage
 * ourselves and rendering with an opaque clear colour gives glass the real backdrop tone.
 */
const shadowClearPatched = new WeakSet<THREE.WebGLRenderer>();
const _clearTmp = new THREE.Color();

/** WebGLShadowMap leaves the GL clear colour at white, and the transmission pass
 *  only re-applies the renderer clear colour when its alpha is < 1 — so glass
 *  would sample a white buffer. Re-sync the clear colour after shadow rendering. */
function patchShadowClear(renderer: THREE.WebGLRenderer) {
  if (shadowClearPatched.has(renderer)) return;
  shadowClearPatched.add(renderer);
  const sm = renderer.shadowMap as THREE.WebGLShadowMap & { render: (...args: unknown[]) => void };
  const original = sm.render.bind(sm);
  sm.render = (...args: unknown[]) => {
    original(...args);
    renderer.setClearColor(renderer.getClearColor(_clearTmp), renderer.getClearAlpha());
  };
}

export function renderStage(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, backdrop: THREE.ColorRepresentation = 0x070a10) {
  patchShadowClear(renderer);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.setClearColor(backdrop, 1);
  renderer.autoClear = false;
  renderer.render(scene, camera);
  renderer.autoClear = true;
}

/* ——— Shaders ——— */

export const NOISE_GLSL = /* glsl */ `
float hash12(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  float a = hash12(i); float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0)); float d = hash12(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}
float fbm(vec2 p){ float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++){ v += a * vnoise(p); p *= 2.03; a *= 0.5; } return v; }
`;

export const OUTPUT_GLSL = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

export const UV_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vPos;
void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/** View-facing soft volume (light shafts, cones, mist): fades at silhouette and ends. */
export function volumeMaterial(color: THREE.ColorRepresentation, gain = 0.1) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uGain: { value: gain }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vFacing;
      void main(){
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 n = normalize(mat3(modelMatrix) * normal);
        vec3 v = normalize(cameraPosition - wp.xyz);
        vFacing = abs(dot(n, v));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform vec3 uColor; uniform float uGain; uniform float uTime;
      varying vec2 vUv; varying float vFacing;
      void main(){
        float along = smoothstep(1.0, 0.55, vUv.y) * smoothstep(0.0, 0.25, vUv.y);
        float edge = pow(vFacing, 2.2);
        float motes = 0.75 + 0.25 * fbm(vec2(vUv.x * 9.0, vUv.y * 3.0 - uTime * 0.05));
        float a = along * edge * motes * uGain;
        gl_FragColor = vec4(uColor * a, a);
        ${OUTPUT_GLSL}
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Energy conduit: travelling pulses along a tube's length (uv.x). */
export function conduitMaterial(color: THREE.ColorRepresentation) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPhase: { value: 0 },
      uState: { value: 0.2 },
      uColor: { value: new THREE.Color(color) },
      uDensity: { value: 2.5 },
    },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      uniform float uPhase; uniform float uState; uniform vec3 uColor; uniform float uDensity;
      varying vec2 vUv;
      void main(){
        float x = vUv.x;
        float p = fract(x * uDensity - uPhase);
        float pulse = smoothstep(0.0, 0.05, p) * (1.0 - smoothstep(0.05, 0.3, p));
        float glow = 0.05 + uState * 0.25 + pulse * (0.06 + uState * 1.3);
        float fade = smoothstep(0.0, 0.06, x) * smoothstep(1.0, 0.94, x);
        gl_FragColor = vec4(uColor * glow * fade, 1.0);
        ${OUTPUT_GLSL}
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/* ——— Textures ——— */

let glowTex: THREE.CanvasTexture | null = null;

export function glowTexture() {
  if (glowTex) return glowTex;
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
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  glowTex.userData.shared = true;
  return glowTex;
}

export function glowSprite(color: THREE.ColorRepresentation, scale: number, opacity = 0.6) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  s.scale.setScalar(scale);
  return s;
}

export function fontFamily(cssVar: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
  return v || fallback;
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * Height (canvas luminance, white = high) → tangent-space normal map + cavity map.
 * Lets engravings and embossing read as real relief without extra geometry.
 */
export function reliefMaps(height: HTMLCanvasElement, strength = 2) {
  const w = height.width;
  const h = height.height;
  const src = height.getContext("2d")!.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = src[i * 4] / 255;
  const nc = document.createElement("canvas");
  const ac = document.createElement("canvas");
  nc.width = ac.width = w;
  nc.height = ac.height = h;
  const nImg = nc.getContext("2d")!.createImageData(w, h);
  const aImg = ac.getContext("2d")!.createImageData(w, h);
  const at = (x: number, y: number) => lum[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const o = (y * w + x) * 4;
      nImg.data[o] = (-dx * inv * 0.5 + 0.5) * 255;
      nImg.data[o + 1] = (dy * inv * 0.5 + 0.5) * 255;
      nImg.data[o + 2] = (inv * 0.5 + 0.5) * 255;
      nImg.data[o + 3] = 255;
      const v = at(x, y);
      const cav = Math.round(255 * (0.45 + 0.55 * Math.min(1, v * 1.4)));
      aImg.data[o] = aImg.data[o + 1] = aImg.data[o + 2] = cav;
      aImg.data[o + 3] = 255;
    }
  }
  nc.getContext("2d")!.putImageData(nImg, 0, 0);
  ac.getContext("2d")!.putImageData(aImg, 0, 0);
  const normalMap = new THREE.CanvasTexture(nc);
  const cavity = new THREE.CanvasTexture(ac);
  normalMap.colorSpace = cavity.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = cavity.anisotropy = 8;
  return { normalMap, cavity };
}

/** Planar uv1 (x,y → 0..1 over [-r, r]) for decals on a face oriented along +z. */
export function planarUV1(g: THREE.BufferGeometry, r: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / (2 * r) + 0.5;
    uv[i * 2 + 1] = p.getY(i) / (2 * r) + 0.5;
  }
  g.setAttribute("uv1", new THREE.BufferAttribute(uv, 2));
  return g;
}

/* ——— Geometry ——— */

export function scaleUV(g: THREE.BufferGeometry, su: number, sv: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return g;
}

/** Texture repeats per world unit shared by every procedural surface (keeps texel density uniform). */
export const TEXEL_DENSITY = 0.9;

/**
 * Lathe with world-space texel density: u wraps an integer number of repeats around
 * the widest ring, v follows profile arc length (no stretching on steep steps).
 */
export function lathe(points: THREE.Vector2[], segments: number, density = 1, phiStart = 0, phiLength = Math.PI * 2) {
  const g = new THREE.LatheGeometry(points, segments, phiStart, phiLength);
  const d = TEXEL_DENSITY * density;
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + points[i].distanceTo(points[i - 1]));
  const maxR = Math.max(...points.map((p) => p.x), 1e-3);
  const around = Math.max(1, Math.round(maxR * phiLength * d));
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const rows = points.length;
  for (let i = 0; i < uv.count; i++) {
    const j = i % rows;
    uv.setXY(i, uv.getX(i) * around, cum[j] * d);
  }
  return g;
}

/** Profile helper: [r, y] pairs → Vector2[]. */
export function profile(pairs: [number, number][]) {
  return pairs.map(([r, y]) => new THREE.Vector2(r, y));
}

/** Open cylinder with concave classical fluting. */
export function flutedColumn(radius: number, height: number, flutes = 20, depth = 0.045) {
  const g = new THREE.CylinderGeometry(radius * 0.93, radius, height, flutes * 6, 24, true);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const c = Math.cos(Math.atan2(z, x) * flutes);
    const k = 1 - depth * Math.pow(0.5 + 0.5 * c, 0.6);
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return scaleUV(g, 2, height / (Math.PI * 2 * radius) * 2);
}

export type TubeOpts = {
  segments: number;
  radial: number;
  radius: (t: number) => number;
  /** Cross-section multiplier (lobes, buttresses, bark ridges). */
  shape?: (theta: number, t: number) => number;
  /** Texture repeats around the circumference. */
  uRepeat?: number;
  /** Vertex AO (written to color attribute when provided). */
  ao?: (theta: number, t: number) => number;
};

/** Organic tube: arbitrary radius profile, lobed cross-section, arc-length UVs. */
export function organicTube(curve: THREE.Curve<THREE.Vector3>, o: TubeOpts) {
  const { segments, radial } = o;
  const frames = curve.computeFrenetFrames(segments, false);
  const len = curve.getLength();
  const uRep = o.uRepeat ?? 1;
  const r0 = Math.max(o.radius(0), 1e-3);
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const P = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, P);
    const r = o.radius(t);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const k = r * (o.shape ? o.shape(th, t) : 1);
      const s = Math.sin(th);
      const c = -Math.cos(th);
      pos.push(P.x + k * (c * n.x + s * b.x), P.y + k * (c * n.y + s * b.y), P.z + k * (c * n.z + s * b.z));
      uv.push((j / radial) * uRep, ((t * len) / (Math.PI * 2 * r0)) * uRep);
      if (o.ao) {
        const a = o.ao(th, t);
        col.push(a, a, a);
      }
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = (i + 1) * (radial + 1) + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (o.ao) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Tube with linearly tapering radius (r0 at t=0 → r1 at t=1). */
export function taperTube(curve: THREE.Curve<THREE.Vector3>, segments: number, radial: number, r0: number, r1: number) {
  return organicTube(curve, { segments, radial, radius: (t) => r0 + (r1 - r0) * t });
}

/** Strips attributes so geometries with/without uv/color can be merged. */
export function harmonize(geos: THREE.BufferGeometry[], withColor = false) {
  return geos.map((g) => {
    let x = g.index ? g : g;
    if (!x.attributes.uv) {
      const n = x.attributes.position.count;
      x.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (withColor && !x.attributes.color) {
      const n = x.attributes.position.count;
      x.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    }
    if (!withColor && x.attributes.color) x.deleteAttribute("color");
    for (const k of Object.keys(x.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) x.deleteAttribute(k);
    if (!x.index) x = mergeVertices(x);
    return x;
  });
}

export function merge(geos: THREE.BufferGeometry[], withColor = false) {
  const out = mergeGeometries(harmonize(geos, withColor), false);
  geos.forEach((g) => g.dispose());
  return out!;
}

/* ——— Particles ——— */

export type DustField = THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

/** Depth-aware drifting motes: fade near the lens and into the distance. */
export function dustField(
  count: number,
  box: { w: number; h: number; d: number; x?: number; y?: number; z?: number },
  color: THREE.ColorRepresentation,
  size: number,
  opts: { rise?: number; seed?: number } = {},
): DustField {
  const rnd = mulberry32(opts.seed ?? 3);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const by = (box.y ?? 0) - box.h / 2;
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (box.x ?? 0) + (rnd() - 0.5) * box.w;
    pos[i * 3 + 1] = by + rnd() * box.h;
    pos[i * 3 + 2] = (box.z ?? 0) + (rnd() - 0.5) * box.d;
    seed[i] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uSize: { value: size },
      uPR: { value: 1 },
      uRise: { value: opts.rise ?? 0.06 },
      uBase: { value: by },
      uHeight: { value: box.h },
      uGain: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime; uniform float uSize; uniform float uPR; uniform float uRise; uniform float uBase; uniform float uHeight;
      varying float vA;
      void main(){
        vec3 p = position;
        p.y = uBase + mod(p.y - uBase + uTime * uRise * (0.4 + aSeed), uHeight);
        p.x += sin(uTime * 0.21 + aSeed * 6.283) * 0.12;
        p.z += cos(uTime * 0.17 + aSeed * 4.0) * 0.08;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        gl_PointSize = uSize * uPR * (0.5 + aSeed) * (10.0 / max(d, 0.5));
        float yy = (p.y - uBase) / uHeight;
        vA = smoothstep(0.0, 0.12, yy) * (1.0 - smoothstep(0.85, 1.0, yy)) * smoothstep(0.8, 3.5, d) * (1.0 - smoothstep(22.0, 48.0, d))
           * (0.6 + 0.4 * sin(uTime * (0.4 + aSeed) + aSeed * 20.0));
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uGain;
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA * uGain;
        gl_FragColor = vec4(uColor * a, a);
        ${OUTPUT_GLSL}
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}
