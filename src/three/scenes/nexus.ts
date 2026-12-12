import {
  NOISE_GLSL,
  OUTPUT_GLSL,
  Spring,
  THREE,
  UV_VERT,
  disposeObject,
  dustField,
  fbm2,
  fitDistance,
  glowSprite,
  lathe,
  makeAnchors,
  merge,
  mulberry32,
  noise2,
  organicTube,
  prepareScene,
  renderStage,
  profile,
  projectTo,
} from "../kit";
import type { SceneFactory } from "../types";

export type NexusState = { awake: boolean; focus: number; count: number };

const FOV = 34;
const PETALS = 10;
const GATE_Y = 2.15;
const ISLAND_R = 2.78;
const POND = new THREE.Vector2(1.25, 1.2);
const POND_R = 0.58;

const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Cupped, tapering petal surface (y = length), coloured deeper at the base. */
function petalGeometry(len: number, width: number, cup: number, bend: number) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 14);
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const base = new THREE.Color(0xd98aac);
  const tip = new THREE.Color(0xfff4f6);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2;
    const v = p.getY(i) + 0.5;
    const w = width * Math.pow(Math.sin(Math.PI * Math.min(0.999, v * 0.92 + 0.04)), 0.75) * (1 - Math.pow(v, 4) * 0.85);
    p.setXYZ(i, u * w, v * len, cup * u * u * w + bend * v * v * len);
    c.copy(base).lerp(tip, smooth(0.05, 0.75, v));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

const createNexus: SceneFactory<NexusState> = async (env, ctx, initial) => {
  const { lib } = env;
  const lite = ctx.lite;
  const shadows = env.tier !== "low";
  const rnd = mulberry32(17);
  const n2 = noise2(29);

  const scene = new THREE.Scene();
  // The HDRI is the one network asset in the scene; lose it and the procedural room still lights the island.
  scene.environment = env.tier === "low" ? lib.room() : await lib.sky().catch(() => lib.room());
  scene.environmentIntensity = env.tier === "low" ? 0.5 : 0.45;
  const camera = new THREE.PerspectiveCamera(FOV, ctx.aspect, 0.1, 80);

  /* ——— Light: high warm sun, sky fill, cool rim on the rock underside ——— */
  scene.add(new THREE.HemisphereLight(0xdfeaf0, 0x2b3a40, 0.85));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.3);
  sun.position.set(4.5, 9, 5);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(env.tier === "high" ? 2048 : 1024);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -4.2;
    sc.right = sc.top = 4.2;
    sc.near = 3;
    sc.far = 22;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 4;
  }
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8fd8ff, 1.2);
  rim.position.set(-5, -2, -4);
  scene.add(rim);
  const gateLight = new THREE.PointLight(0x9fe8d8, 0, 7, 2);
  gateLight.position.set(0, GATE_Y, 0.5);
  scene.add(gateLight);

  const island = new THREE.Group();
  scene.add(island);
  const cast = <T extends THREE.Mesh>(m: T, receive = true) => {
    m.castShadow = shadows;
    m.receiveShadow = shadows && receive;
    return m;
  };

  /* ——— Terrain height field (shared by ground, vegetation and water) ——— */
  const height = (x: number, z: number) => {
    const r = Math.hypot(x, z);
    const plateau = smooth(1.55, 2.05, r);
    let h = 0.03 + (0.07 + 0.11 * (fbm2(n2, x * 0.9 + 3, z * 0.9 - 2, 4) * 0.5 + 0.5)) * plateau;
    h *= 1 - smooth(2.45, ISLAND_R, r);
    const d = Math.hypot(x - POND.x, z - POND.y);
    h -= smooth(POND_R + 0.3, POND_R * 0.55, d) * (h + 0.07);
    return h;
  };

  /* ——— Rock body: displaced lathe with strata ledges and hanging spires ——— */
  const NY = lite ? 22 : 40;
  const NS = lite ? 56 : 112;
  const rockPos: number[] = [];
  const rockUv: number[] = [];
  const rockCol: number[] = [];
  const rockIdx: number[] = [];
  const DEPTH = 2.7;
  for (let j = 0; j <= NY; j++) {
    const t = j / NY;
    const y = -t * DEPTH;
    const rb = ISLAND_R * Math.pow(1 - t, 0.62) + 0.04;
    for (let i = 0; i <= NS; i++) {
      const a = (i / NS) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const ramp = smooth(0.0, 0.08, t);
      const nn = fbm2(n2, cx * 1.6 + y * 0.6, cz * 1.6 - y * 0.45, 4);
      const strata = (((t * 9 + nn * 0.4) % 1) + 1) % 1;
      const ledge = 0.06 * smooth(0.6, 1, strata) * ramp;
      const r = rb * (1 + nn * 0.2 * ramp) + ledge;
      rockPos.push(cx * r, y + (nn * 0.06 - 0.02) * ramp, cz * r);
      rockUv.push((i / NS) * 9, y * 1.1);
      const ao = THREE.MathUtils.clamp(0.95 - t * 0.45 + nn * 0.35 + ledge * 2, 0.25, 1);
      rockCol.push(ao, ao, ao);
    }
  }
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NS; i++) {
      const a = j * (NS + 1) + i;
      const b = a + NS + 1;
      rockIdx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const rockBody = new THREE.BufferGeometry();
  rockBody.setIndex(rockIdx);
  rockBody.setAttribute("position", new THREE.Float32BufferAttribute(rockPos, 3));
  rockBody.setAttribute("uv", new THREE.Float32BufferAttribute(rockUv, 2));
  rockBody.setAttribute("color", new THREE.Float32BufferAttribute(rockCol, 3));
  rockBody.computeVertexNormals();
  const spires = [
    [0.9, -0.4, 1.6, 0.42],
    [-1.1, 0.5, 1.25, 0.34],
    [0.2, -1.2, 1.0, 0.28],
    [-0.4, 1.3, 0.8, 0.22],
  ].map(([x, z, h, r]) => {
    const g = new THREE.ConeGeometry(r, h, 10, 6, true).rotateX(Math.PI);
    const p = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const nn = fbm2(n2, p.getX(i) * 4 + x, p.getZ(i) * 4 + p.getY(i) * 2, 3);
      p.setXYZ(i, p.getX(i) * (1 + nn * 0.35) + x, p.getY(i) - h / 2 - 0.9 * (1 - Math.hypot(x, z) / 2), p.getZ(i) * (1 + nn * 0.35) + z);
      col.fill(THREE.MathUtils.clamp(0.55 + nn * 0.4, 0.2, 1), i * 3, i * 3 + 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
  const rockMat = lib.own("rock");
  rockMat.vertexColors = true;
  rockMat.color.set(0xb9b2a6);
  island.add(cast(new THREE.Mesh(merge([rockBody, ...spires], true), rockMat)));

  await env.yieldFrame();

  /* ——— Ground: polar height-field skin with moss tint and a pond hollow ——— */
  const NR = lite ? 18 : 34;
  const gPos: number[] = [];
  const gUv: number[] = [];
  const gCol: number[] = [];
  const gIdx: number[] = [];
  const tint = new THREE.Color();
  for (let j = 0; j <= NR; j++) {
    const r = (j / NR) * ISLAND_R;
    for (let i = 0; i <= NS; i++) {
      const a = (i / NS) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = height(x, z);
      gPos.push(x, h, z);
      gUv.push(x * 0.9, z * 0.9);
      const d = Math.hypot(x - POND.x, z - POND.y);
      const wet = smooth(POND_R + 0.35, POND_R * 0.7, d);
      const lift = THREE.MathUtils.clamp(h * 4, 0, 1);
      tint.setRGB(0.78 + lift * 0.25, 0.86 + lift * 0.2, 0.72);
      tint.multiplyScalar(1 - wet * 0.45 - smooth(2.5, ISLAND_R, r) * 0.25);
      gCol.push(tint.r, tint.g, tint.b);
    }
  }
  for (let j = 0; j < NR; j++) {
    for (let i = 0; i < NS; i++) {
      const a = j * (NS + 1) + i;
      const b = a + NS + 1;
      gIdx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const groundGeo = new THREE.BufferGeometry();
  groundGeo.setIndex(gIdx);
  groundGeo.setAttribute("position", new THREE.Float32BufferAttribute(gPos, 3));
  groundGeo.setAttribute("uv", new THREE.Float32BufferAttribute(gUv, 2));
  groundGeo.setAttribute("color", new THREE.Float32BufferAttribute(gCol, 3));
  groundGeo.computeVertexNormals();
  const mossMat = lib.own("moss");
  mossMat.vertexColors = true;
  const ground = new THREE.Mesh(groundGeo, mossMat);
  ground.receiveShadow = shadows;
  island.add(ground);

  // Pond: dark reflective water mirroring the sky.
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(POND_R + 0.12, 48).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({
      color: 0x0c2a30,
      roughness: 0.05,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.8,
      transparent: true,
      opacity: 0.9,
    }),
  );
  water.position.set(POND.x, 0.005, POND.y);
  water.receiveShadow = shadows;
  island.add(water);
  const padGeo = new THREE.CircleGeometry(0.09, 20, 0.35, Math.PI * 2 - 0.35).rotateX(-Math.PI / 2);
  const pads = new THREE.InstancedMesh(padGeo, new THREE.MeshStandardMaterial({ color: 0x3f7a4a, roughness: 0.55, side: THREE.DoubleSide }), 9);
  const o = new THREE.Object3D();
  for (let k = 0; k < pads.count; k++) {
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * POND_R * 0.85;
    o.position.set(POND.x + Math.cos(a) * rr, 0.012, POND.y + Math.sin(a) * rr);
    o.rotation.set(0, rnd() * Math.PI * 2, 0);
    o.scale.setScalar(0.7 + rnd() * 0.8);
    o.updateMatrix();
    pads.setMatrixAt(k, o.matrix);
  }
  island.add(pads);

  /* ——— Waterfalls: pond overflow pours over the rim; mist at the foot ——— */
  const fallMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform float uTime; varying vec2 vUv;
      void main(){
        float s = vnoise(vec2(vUv.x * 26.0, vUv.y * 3.0 + uTime * 1.4)) * 0.6 + vnoise(vec2(vUv.x * 60.0, vUv.y * 7.0 + uTime * 2.3)) * 0.4;
        float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float fade = smoothstep(0.0, 0.45, vUv.y);
        float foam = smoothstep(0.85, 1.0, vUv.y) * 0.5;
        float a = edge * fade * (0.28 + 0.55 * s + foam);
        gl_FragColor = vec4(mix(vec3(0.62, 0.84, 0.92), vec3(1.0), s * 0.6 + foam), a * 0.8);
        ${OUTPUT_GLSL}
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fallAngles = [Math.atan2(POND.y, POND.x), 3.7];
  const mists: THREE.Sprite[] = [];
  for (const [k, a] of fallAngles.entries()) {
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const r0 = k === 0 ? Math.hypot(POND.x, POND.y) + POND_R * 0.6 : ISLAND_R - 0.25;
    const drop = k === 0 ? 3.4 : 2.6;
    const curve = new THREE.CatmullRomCurve3([
      dir.clone().multiplyScalar(r0).setY(0.02),
      dir.clone().multiplyScalar(ISLAND_R + 0.06).setY(-0.04),
      dir.clone().multiplyScalar(ISLAND_R + 0.22).setY(-0.5),
      dir.clone().multiplyScalar(ISLAND_R + 0.42).setY(-drop),
    ]);
    const N = 40;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const P = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      curve.getPoint(t, P);
      const w = (k === 0 ? 0.2 : 0.14) * (1 + t * 1.4);
      for (const s of [-1, 1]) {
        pos.push(P.x + side.x * w * s, P.y, P.z + side.z * w * s);
        uv.push(s < 0 ? 0 : 1, 1 - t);
      }
      if (i < N) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    const fall = new THREE.Mesh(g, fallMat);
    fall.renderOrder = 2;
    island.add(fall);
    for (let m = 0; m < 3; m++) {
      const mist = glowSprite(0xe8f6ff, 0.9 + m * 0.5, 0.14);
      (mist.material as THREE.SpriteMaterial).blending = THREE.NormalBlending;
      mist.position.copy(dir.clone().multiplyScalar(ISLAND_R + 0.42 + m * 0.1)).setY(-drop + 0.15 + m * 0.18);
      island.add(mist);
      mists.push(mist);
    }
  }

  // Low cloud bank beneath the island.
  const mistMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform float uTime; varying vec2 vUv;
      void main(){
        vec2 p = vUv - 0.5; float r = length(p) * 2.0;
        float n = fbm(vUv * 5.0 + vec2(uTime * 0.02, -uTime * 0.015));
        float a = smoothstep(1.0, 0.35, r) * smoothstep(0.35, 0.75, n) * 0.4;
        gl_FragColor = vec4(vec3(0.86, 0.93, 0.97), a);
        ${OUTPUT_GLSL}
      }`,
    transparent: true,
    depthWrite: false,
  });
  for (const [y, s] of [
    [-2.3, 10],
    [-1.4, 7.5],
  ] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2), mistMat);
    m.position.y = y;
    m.renderOrder = 1;
    scene.add(m);
  }

  await env.yieldFrame();

  /* ——— Dais: moulded marble steps with gold inlay ——— */
  const marble = lib.get("marble");
  const gold = lib.get("gold");
  const goldPolished = lib.get("goldPolished");
  for (let s = 0; s < 3; s++) {
    const R0 = 1.5 - s * 0.28;
    const y0 = 0.05 + s * 0.12;
    const g = lathe(
      profile([
        [R0, y0],
        [R0, y0 + 0.08],
        [R0 - 0.02, y0 + 0.11],
        [R0 - 0.05, y0 + 0.12],
        [0, y0 + 0.12],
      ]),
      lite ? 64 : 112,
       1,
    );
    island.add(cast(new THREE.Mesh(g, marble)));
    const inlay = new THREE.Mesh(new THREE.TorusGeometry(R0 - 0.1, 0.008, 6, lite ? 96 : 160), gold);
    inlay.rotation.x = Math.PI / 2;
    inlay.position.y = y0 + 0.121;
    island.add(inlay);
  }

  /* ——— Vegetation: instanced grass, leaf shrubs, glass-bulb flora ——— */
  const bladeGeo = (() => {
    const g = new THREE.PlaneGeometry(0.03, 1, 1, 4).translate(0, 0.5, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setX(i, p.getX(i) * (1 - y * 0.85));
      p.setZ(i, y * y * 0.18);
      const c = 0.35 + y * 0.75;
      col.set([c * 0.82, c, c * 0.62], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  })();
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x7fae6a, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  const windU = { value: 0 };
  grassMat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windU;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        transformed.x += sin(uWind * 1.3 + ip.x * 2.1 + ip.z * 1.7) * 0.06 * position.y * position.y;`,
      );
  };
  const grassCount = lite ? 900 : 2600;
  const grass = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  const gc = new THREE.Color();
  let placed = 0;
  for (let tries = 0; placed < grassCount && tries < grassCount * 6; tries++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.45 + Math.sqrt(rnd()) * (ISLAND_R - 1.55);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - POND.x, z - POND.y) < POND_R + 0.12) continue;
    const clump = fbm2(n2, x * 2.2, z * 2.2, 2);
    if (clump < -0.15 && rnd() < 0.7) continue;
    o.position.set(x, height(x, z) - 0.01, z);
    o.rotation.set((rnd() - 0.5) * 0.4, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.4);
    o.scale.set(1 + rnd() * 0.6, 0.12 + rnd() * 0.22 + Math.max(0, clump) * 0.25, 1);
    o.updateMatrix();
    grass.setMatrixAt(placed, o.matrix);
    gc.setHSL(0.24 + rnd() * 0.08, 0.35 + rnd() * 0.2, 0.45 + rnd() * 0.2);
    grass.setColorAt(placed, gc);
    placed++;
  }
  grass.count = placed;
  grass.receiveShadow = shadows;
  island.add(grass);

  const leafTex = lib.leaves();
  const cellPatch = (sh: { vertexShader: string }) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aCell;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * 0.5 + aCell;\n#endif");
  };
  const shrubMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.7, color: 0xc8e0b0 });
  shrubMat.onBeforeCompile = cellPatch;
  const shrubCount = lite ? 120 : 320;
  const shrubGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
  const cells = new Float32Array(shrubCount * 2);
  const clumps = Array.from({ length: lite ? 9 : 14 }, (_, k) => {
    const a = (k / (lite ? 9 : 14)) * Math.PI * 2 + rnd() * 0.3;
    return new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(2.1 + rnd() * 0.5);
  }).filter((p) => p.distanceTo(POND) > POND_R + 0.4);
  for (let k = 0; k < shrubCount; k++) {
    const c = clumps[k % clumps.length];
    const x = c.x + (rnd() - 0.5) * 0.45;
    const z = c.y + (rnd() - 0.5) * 0.45;
    o.position.set(x, height(x, z) - 0.02, z);
    o.rotation.set(-0.3 + rnd() * 0.6, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.9);
    o.scale.setScalar(0.22 + rnd() * 0.24);
    o.updateMatrix();
    shrubs.setMatrixAt(k, o.matrix);
    cells[k * 2] = rnd() < 0.5 ? 0 : 0.5;
    cells[k * 2 + 1] = rnd() < 0.5 ? 0 : 0.5;
    gc.setHSL(0.22 + rnd() * 0.1, 0.4, 0.5 + rnd() * 0.25);
    shrubs.setColorAt(k, gc);
  }
  shrubs.geometry.setAttribute("aCell", new THREE.InstancedBufferAttribute(cells, 2));
  if (shadows) {
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide });
    depthMat.onBeforeCompile = cellPatch;
    shrubs.customDepthMaterial = depthMat;
    shrubs.castShadow = true;
  }
  shrubs.receiveShadow = shadows;
  island.add(shrubs);

  const stemGeos: THREE.BufferGeometry[] = [];
  const bulbColors = [0x9fe8d8, 0xe7a5c3, 0xf2d9a0];
  const bulbs: { s: THREE.Sprite; p: number }[] = [];
  const bulbGeo = new THREE.SphereGeometry(0.045, 16, 12);
  const bulbMats = bulbColors.map((c) => lib.crystal(c, 0.6));
  const flora = lite ? 8 : 14;
  for (let i = 0; i < flora; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.7 + rnd() * 0.85;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - POND.x, z - POND.y) < POND_R + 0.15) continue;
    const base = new THREE.Vector3(x, height(x, z), z);
    const h = 0.35 + rnd() * 0.6;
    const tip = base.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.35, h, (rnd() - 0.5) * 0.35));
    const curve = new THREE.QuadraticBezierCurve3(base, base.clone().lerp(tip, 0.5).add(new THREE.Vector3(0.12, 0, 0.05)), tip);
    stemGeos.push(organicTube(curve, { segments: 12, radial: 5, radius: (t) => 0.016 * (1 - t * 0.6) }));
    const bulb = new THREE.Mesh(bulbGeo, bulbMats[i % 3]);
    bulb.position.copy(tip);
    const g = glowSprite(bulbColors[i % 3], 0.32, 0.25);
    g.position.copy(tip);
    island.add(bulb, g);
    bulbs.push({ s: g, p: rnd() * 6 });
  }
  if (stemGeos.length) island.add(cast(new THREE.Mesh(merge(stemGeos), new THREE.MeshStandardMaterial({ color: 0x4f7a5c, roughness: 0.6 }))));

  await env.yieldFrame();

  /* ——— Lotus gate: moulded ring, filigree, two layers of cupped petals, living portal ——— */
  const gate = new THREE.Group();
  gate.position.y = GATE_Y;
  scene.add(gate);
  const ringGeo = lathe(
    profile([
      [1.2, -0.05],
      [1.27, -0.065],
      [1.32, -0.035],
      [1.33, 0],
      [1.32, 0.035],
      [1.27, 0.065],
      [1.2, 0.05],
      [1.185, 0],
      [1.2, -0.05],
    ]),
    lite ? 96 : 192,
  ).rotateX(Math.PI / 2);
  gate.add(cast(new THREE.Mesh(ringGeo, goldPolished), false));
  const filigree = new THREE.CatmullRomCurve3(
    Array.from({ length: 160 }, (_, i) => {
      const a = (i / 160) * Math.PI * 2;
      const r = 1.13 + Math.sin(a * 20) * 0.035;
      return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
    }),
    true,
  );
  gate.add(new THREE.Mesh(organicTube(filigree, { segments: lite ? 320 : 640, radial: 6, radius: () => 0.009 }), gold));
  gate.add(new THREE.Mesh(new THREE.TorusGeometry(1.085, 0.012, 8, lite ? 96 : 192), gold));
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 10, 8), goldPolished, 48);
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    o.position.set(Math.cos(a) * 1.355, Math.sin(a) * 1.355, 0);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(k % 4 === 0 ? 1.5 : 1);
    o.updateMatrix();
    beads.setMatrixAt(k, o.matrix);
  }
  gate.add(beads);

  // Gold stalks rising from the dais into the ring.
  const stalkGeos: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.62, 0.42 - GATE_Y, 0.05),
      new THREE.Vector3(sx * 0.78, 0.75 - GATE_Y, 0.0),
      new THREE.Vector3(sx * 0.98, -0.75, -0.02),
      new THREE.Vector3(sx * 1.05, -0.62, -0.02),
    ]);
    stalkGeos.push(organicTube(c, { segments: 32, radial: 10, radius: (t) => 0.05 - t * 0.025 }));
    const leaf = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.74, 0.62 - GATE_Y, 0.02),
      new THREE.Vector3(sx * 0.98, 0.78 - GATE_Y, 0.08),
      new THREE.Vector3(sx * 1.18, 1.0 - GATE_Y, 0.02),
    ]);
    stalkGeos.push(organicTube(leaf, { segments: 16, radial: 8, radius: (t) => 0.03 * Math.sin(Math.PI * Math.min(0.98, t + 0.05)) }));
  }
  gate.add(cast(new THREE.Mesh(merge(stalkGeos), gold), false));

  const portalMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform float uTime; uniform float uOpen; varying vec2 vUv;
      void main(){
        vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
        float swirl = fbm(vec2(a * 1.9 + r * 2.4 - uTime * 0.18, r * 2.5 - uTime * 0.3));
        float ripple = 0.5 + 0.5 * sin(r * 30.0 - uTime * 1.2 + swirl * 3.0);
        vec3 deep = vec3(0.05, 0.18, 0.2);
        vec3 c = mix(vec3(0.55, 0.92, 0.84), vec3(1.0, 0.9, 0.68), swirl);
        float core = smoothstep(1.0, 0.0, r);
        float rimGlow = smoothstep(0.75, 0.98, r) * (1.0 - smoothstep(0.98, 1.0, r));
        vec3 col = mix(deep, c, core * (0.45 + 0.55 * swirl)) + ripple * core * 0.12 + rimGlow * vec3(0.9, 0.85, 0.6) * 0.6;
        float alpha = (core * (0.55 + 0.45 * swirl) + rimGlow * 0.5) * (0.12 + 0.95 * uOpen);
        gl_FragColor = vec4(col * alpha, alpha);
        ${OUTPUT_GLSL}
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const portal = new THREE.Mesh(new THREE.CircleGeometry(1.09, 96), portalMat);
  portal.position.z = -0.02;
  gate.add(portal);

  const petalMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: 0xe7a5c3,
    emissiveIntensity: 0.08,
    roughness: 0.42,
    sheen: 1,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xffd6e6),
    side: THREE.DoubleSide,
  });
  const outerPetal = petalGeometry(1.16, 0.36, -0.22, -0.12);
  const innerPetal = petalGeometry(1.0, 0.3, -0.26, -0.16);
  const petals = [
    ...Array.from({ length: PETALS }, (_, i) => ({ a: (i / PETALS) * Math.PI * 2, geo: outerPetal, z: 0.02, open: 1.38, layer: 0 })),
    ...Array.from({ length: PETALS }, (_, i) => ({ a: ((i + 0.5) / PETALS) * Math.PI * 2, geo: innerPetal, z: -0.05, open: 1.2, layer: 1 })),
  ].map((p) => {
    const pivot = new THREE.Group();
    pivot.rotation.z = p.a;
    const hinge = new THREE.Group();
    hinge.position.set(0, 1.22, p.z);
    pivot.add(hinge);
    const mesh = cast(new THREE.Mesh(p.geo, petalMat), false);
    mesh.rotation.z = Math.PI;
    hinge.add(mesh);
    gate.add(pivot);
    return { hinge, ...p };
  });

  /* ——— Lanterns: hexagonal paper-and-gold lamps carrying the contact channels ——— */
  const paperGeo = lathe(profile([[0.06, -0.14], [0.115, -0.1], [0.13, 0], [0.115, 0.1], [0.06, 0.14]]), 6, 1, Math.PI / 6);
  const capGeo = lathe(profile([[0, 0.2], [0.04, 0.19], [0.1, 0.15], [0.14, 0.13], [0.13, 0.12], [0, 0.12]]), 6, 1, Math.PI / 6);
  const footGeo = lathe(profile([[0, -0.13], [0.09, -0.13], [0.1, -0.15], [0.05, -0.18], [0, -0.24]]), 6, 1, Math.PI / 6);
  const ribGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.26, 4);
  const lanterns = Array.from({ length: initial.count }, (_, i) => {
    const g = new THREE.Group();
    const paper = new THREE.MeshPhysicalMaterial({
      color: 0xfff1d6,
      emissive: 0xffc977,
      emissiveIntensity: 0.4,
      roughness: 0.6,
      sheen: 0.6,
      sheenColor: new THREE.Color(0xffe0b0),
      flatShading: true,
    });
    g.add(new THREE.Mesh(paperGeo, paper));
    g.add(new THREE.Mesh(capGeo, goldPolished), new THREE.Mesh(footGeo, gold));
    const ribs = new THREE.InstancedMesh(ribGeo, gold, 6);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      o.position.set(Math.cos(a) * 0.128, 0, Math.sin(a) * 0.128);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      ribs.setMatrixAt(k, o.matrix);
    }
    g.add(ribs);
    const glow = glowSprite(0xffd28a, 0.9, 0.3);
    g.add(glow);
    scene.add(g);
    return { g, paper, glow, a: (i / initial.count) * Math.PI * 2 + 0.3, level: new Spring(0), rise: new Spring(initial.awake ? 1 : 0), bob: rnd() * 6 };
  });

  const motes = dustField(lite ? 50 : 110, { w: 9, h: 6, d: 7, y: 1.5 }, 0xfff2cf, 1.3, { rise: 0.05, seed: 21 });
  scene.add(motes);

  const anchors = makeAnchors(initial.count + 1);
  ctx.anchors = anchors;
  const world = new THREE.Vector3();
  const gateCentre = new THREE.Vector3(0, GATE_Y, 0);

  let t = 0;
  const open = new Spring(initial.awake ? 1 : 0);
  let spin = 0;
  let spinVel = 0;
  const parX = new Spring(0);
  const parY = new Spring(0);

  return {
    update(dt, s, c) {
      const R = c.reduced;
      if (!R) t += dt;
      let busy = false;
      const target = s.awake ? 1 : 0;
      const k = R ? open.snap(target) : open.step(target, 1.9, dt);
      if (!open.settled(target, 0.002)) busy = true;

      for (const p of petals) {
        const lag = p.layer ? 0.85 : 1;
        p.hinge.rotation.x = -k * p.open * lag - (R ? 0 : Math.sin(t * 0.6 + p.a * 3) * 0.015);
        p.hinge.position.y = 1.22 + k * (p.layer ? 0.08 : 0.18);
        p.hinge.scale.setScalar(1 - k * (p.layer ? 0.2 : 0.28));
      }
      portalMat.uniforms.uTime.value = t;
      portalMat.uniforms.uOpen.value = k;
      petalMat.emissiveIntensity = 0.06 + k * 0.22;
      gateLight.intensity = k * 9;
      fallMat.uniforms.uTime.value = t;
      mistMat.uniforms.uTime.value = t;
      windU.value = t;
      motes.material.uniforms.uTime.value = t;
      motes.material.uniforms.uPR.value = c.dpr;
      bulbs.forEach((b) => {
        (b.s.material as THREE.SpriteMaterial).opacity = 0.18 + 0.1 * Math.sin(t * 1.1 + b.p) + k * 0.15;
      });
      mists.forEach((m, i) => {
        (m.material as THREE.SpriteMaterial).opacity = 0.1 + 0.04 * Math.sin(t * 0.7 + i);
      });

      const dx = c.drag.dx;
      c.drag.dx = 0;
      c.drag.dy = 0;
      if (dx) {
        spin += dx * 0.006;
        spinVel = R ? 0 : (dx * 0.006) / Math.max(dt, 1 / 120);
        busy = true;
      } else if (!c.drag.active && !R) {
        spinVel *= Math.exp(-2.4 * dt);
        if (Math.abs(spinVel) > 0.005) busy = true;
        spin += spinVel * dt;
      }
      island.rotation.y = spin + (R ? 0 : Math.sin(t * 0.1) * 0.08);
      island.position.y = R ? 0 : Math.sin(t * 0.45) * 0.03;
      gate.position.y = GATE_Y + island.position.y;

      const orbitSpeed = s.focus >= 0 ? 0 : 0.04;
      lanterns.forEach((l, i) => {
        if (!R) l.a += dt * orbitSpeed;
        const rise = R ? l.rise.snap(target) : l.rise.step(target, 1.5 + i * 0.22, dt);
        const lv = s.focus === i ? 1 : 0;
        const lev = R ? l.level.snap(lv) : l.level.step(lv, 7, dt);
        if (!l.rise.settled(target, 0.002) || !l.level.settled(lv, 0.002)) busy = true;
        const r = 2.0 + rise * 0.9;
        const y = 0.4 + rise * (1.5 + (i % 2) * 1.1) + (R ? 0 : Math.sin(t * 0.8 + l.bob) * 0.04);
        l.g.position.set(Math.cos(l.a) * r, y + island.position.y, Math.sin(l.a) * r * 0.55 + 0.4);
        l.g.rotation.y = l.a + t * 0.1;
        l.g.scale.setScalar(0.45 + rise * 1.15 + lev * 0.35);
        l.paper.emissiveIntensity = 0.3 + rise * 0.8 + lev * 1.4;
        (l.glow.material as THREE.SpriteMaterial).opacity = 0.08 + rise * 0.25 + lev * 0.35;
      });

      const px = R || !c.pointer.inside ? 0 : c.pointer.x;
      const py = R || !c.pointer.inside ? 0 : c.pointer.y;
      parX.step(px, 2, dt);
      parY.step(py, 2, dt);
      if (!parX.settled(px, 0.002) || !parY.settled(py, 0.002)) busy = true;
      const dist = fitDistance(FOV, c.aspect, 7.4, 6.6);
      camera.position.set(parX.x * 0.6, 2.1 + parY.x * 0.3 - c.scroll * 0.8, dist);
      camera.lookAt(0, 1.3, 0);
      camera.updateMatrixWorld();

      lanterns.forEach((l, i) => {
        l.g.getWorldPosition(world);
        projectTo(anchors[i], world, camera, c.width, c.height, 0.2);
        anchors[i].visible = anchors[i].visible && l.rise.x > 0.6;
      });
      world.copy(gateCentre).add(island.position);
      projectTo(anchors[initial.count], world, camera, c.width, c.height, 1.15);
      return busy;
    },
    idleHz: 30,
    scrollLinked: true,
    render(r) {
      renderStage(r, scene, camera);
    },
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    async prepare(r) {
      await prepareScene(r, scene, camera);
    },
    dispose() {
      disposeObject(scene);
    },
  };
};

export default createNexus;
