import {
  Spring,
  THREE,
  disposeObject,
  dustField,
  fitDistance,
  glowSprite,
  glowTexture,
  lathe,
  makeAnchors,
  merge,
  mulberry32,
  noise1,
  organicTube,
  prepareScene,
  renderStage,
  profile,
  projectTo,
  volumeMaterial,
  wrapAngle,
} from "../kit";
import type { SceneFactory } from "../types";

export type TreeNodeSpec = {
  kind: "education" | "work" | "milestone";
  /** Chronological rank among events (0 = oldest). Undated events sort last. */
  rank: number;
  era: string;
  dated: boolean;
};

export type TreeState = { active: number; era: string | null; nodes: TreeNodeSpec[] };

const FOV = 30;
const TRUNK_TOP = 5.6;
const KIND_COLOR = { education: 0x8fe0a8, work: 0x8fe6ff, milestone: 0xf2cf86 } as const;
/** The three wells under the great roots: Urðr (gold), Mímir (jade), Hvergelmir (ice). */
const WELL_COLOR = [0xf2cf86, 0x8fe0a8, 0x8fc8ff];
const SAP = 0x9effc8;

type Limb = { curve: THREE.CatmullRomCurve3; len: number; r0: number; t: number; angle: number; tier: number };

/** Flowing light along tube length (uv.y is arc length in tube-radius units). */
function sapMaterial(color: number, gain: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uGain: { value: gain } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uTime; uniform float uGain; varying vec2 vUv;
      void main(){
        float p = fract(vUv.y * 0.012 - uTime * 0.12);
        float pulse = smoothstep(0.0, 0.08, p) * smoothstep(0.4, 0.08, p);
        gl_FragColor = vec4(uColor * (0.22 + pulse * 1.3) * uGain, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

const createTree: SceneFactory<TreeState> = async (env, ctx, initial) => {
  const { lib } = env;
  const lite = ctx.lite;
  const shadows = env.tier !== "low";
  const rnd = mulberry32(1847);
  const n1 = noise1(5);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07110e, 0.016);
  scene.environment = lib.room();
  scene.environmentIntensity = 0.22;
  const camera = new THREE.PerspectiveCamera(FOV, ctx.aspect, 0.1, 90);

  /* ——— Light: low warm sun raking through the tiers, cool rim from behind ——— */
  scene.add(new THREE.HemisphereLight(0x9fb8c0, 0x1a120a, 0.6));
  const sun = new THREE.DirectionalLight(0xffd9a8, 2.6);
  sun.position.set(-7, 14, 6);
  sun.target.position.set(0, 3, 0);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(env.tier === "high" ? 2048 : 1024);
    const sc = sun.shadow.camera;
    sc.left = -8;
    sc.right = 8;
    sc.top = 10;
    sc.bottom = -7;
    sc.near = 2;
    sc.far = 34;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
  }
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x8fc8ff, 1.2);
  rim.position.set(6, 7, -8);
  scene.add(rim);
  const nodeLight = new THREE.PointLight(0x8fe6ff, 0, 4, 2);
  const rootLight = new THREE.PointLight(0x8fe0a8, 0, 5, 2);

  const tree = new THREE.Group();
  scene.add(tree);
  tree.add(nodeLight, rootLight);

  const geos: THREE.BufferGeometry[] = [];
  const veins: THREE.BufferGeometry[] = [];
  const veinTube = (curve: THREE.Curve<THREE.Vector3>, segs: number) =>
    veins.push(organicTube(curve, { segments: segs, radial: 4, radius: () => 0.011 }));

  /* ——— Trunk: a heartwood core braided by six twisting strands ——— */
  const coreR = (t: number) => THREE.MathUtils.lerp(0.62, 0.3, Math.pow(t, 0.8)) + 0.45 * Math.exp(-t * 8);
  const axis = (t: number) => new THREE.Vector3(Math.sin(t * 2.4) * 0.12, THREE.MathUtils.lerp(-0.3, TRUNK_TOP, t), Math.cos(t * 1.7) * 0.08 - 0.08);
  const coreCurve = new THREE.CatmullRomCurve3(Array.from({ length: 8 }, (_, k) => axis(k / 7)), false, "centripetal");
  geos.push(
    organicTube(coreCurve, {
      segments: lite ? 60 : 100,
      radial: lite ? 16 : 24,
      radius: coreR,
      shape: (th, t) => 1 + 0.05 * n1(th * 2 + t * 14),
      uRepeat: 3,
      ao: (_, t) => THREE.MathUtils.clamp(0.7 - Math.exp(-(t + 0.02) * 30) * 0.3, 0.35, 1),
    }),
  );
  const STRANDS = 6;
  const strandOff = (t: number) => THREE.MathUtils.lerp(0.66, 0.26, Math.pow(t, 0.7)) + 1.0 * Math.exp(-t * 6.5);
  const strandR = (t: number) => THREE.MathUtils.lerp(0.32, 0.13, t) + 0.16 * Math.exp(-t * 8);
  for (let s = 0; s < STRANDS; s++) {
    const a0 = (s / STRANDS) * Math.PI * 2;
    const at = (t: number, extra = 0) => {
      const a = a0 + t * 2.3;
      const r = strandOff(t) + extra;
      return axis(t).add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    };
    const pts = Array.from({ length: 12 }, (_, k) => at(k / 11));
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    geos.push(
      organicTube(curve, {
        segments: lite ? 50 : 80,
        radial: lite ? 10 : 14,
        radius: (t) => strandR(t) * (0.9 + 0.12 * n1(t * 9 + s * 3)),
        uRepeat: 1,
        ao: (th) => 0.62 + 0.38 * Math.max(0, Math.cos(th)),
      }),
    );
    // Luminous sap vein riding the outer face of every other strand.
    if (s % 2 === 0) {
      const vp = Array.from({ length: 14 }, (_, k) => {
        const t = 0.04 + (k / 13) * 0.9;
        return at(t, strandR(t) * 1.02);
      });
      veinTube(new THREE.CatmullRomCurve3(vp, false, "centripetal"), lite ? 40 : 70);
    }
  }
  const trunkAt = (t: number) => coreCurve.getPointAt(THREE.MathUtils.clamp(t, 0, 1));

  /* ——— Roots: three great roots arch out to the wells; buttress roots between ——— */
  type Root = { curve: THREE.CatmullRomCurve3; tip: THREE.Vector3; a: number; great: boolean };
  const roots: Root[] = [];
  const rootTube = (curve: THREE.CatmullRomCurve3, r0: number, seed: number, segs: number) =>
    organicTube(curve, {
      segments: segs,
      radial: lite ? 10 : 14,
      radius: (t) => r0 * Math.pow(1 - t, 1.2) + 0.03,
      shape: (th, t) => 1 + 0.1 * n1(th * 3 + t * 12 + seed * 7),
      uRepeat: 1,
      ao: (_, t) => 0.5 + 0.5 * Math.min(1, t * 3),
    });
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i / 3) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const reach = 5.0 + rnd() * 0.5;
    const pts = [
      new THREE.Vector3(0, 1.1, 0).addScaledVector(dir, 0.55),
      new THREE.Vector3(0, 0.95, 0).addScaledVector(dir, 1.5).addScaledVector(side, 0.15),
      new THREE.Vector3(0, 0.8, 0).addScaledVector(dir, reach * 0.48).addScaledVector(side, 0.45),
      new THREE.Vector3(0, 0.42, 0).addScaledVector(dir, reach * 0.74).addScaledVector(side, 0.55),
      new THREE.Vector3(0, 0.05, 0).addScaledVector(dir, reach * 0.93).addScaledVector(side, 0.3),
      new THREE.Vector3(0, -0.45, 0).addScaledVector(dir, reach),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    geos.push(rootTube(curve, 0.56, i, lite ? 40 : 64));
    roots.push({ curve, tip: curve.getPointAt(0.93), a, great: true });
    veinTube(
      new THREE.CatmullRomCurve3(
        Array.from({ length: 10 }, (_, k) => {
          const t = 0.02 + (k / 9) * 0.86;
          const p = curve.getPointAt(t);
          return p.setY(p.y + 0.56 * Math.pow(1 - t, 1.2) + 0.03);
        }),
        false,
        "centripetal",
      ),
      lite ? 30 : 50,
    );
    // Secondary roots split from the great root and dive into the floor.
    for (const [t, sgn] of [
      [0.32, 1],
      [0.58, -1],
    ] as const) {
      const p0 = curve.getPointAt(t);
      const sdir = dir.clone().multiplyScalar(0.6).addScaledVector(side, sgn).normalize();
      const len = 1.6 + rnd() * 0.8;
      const sub = new THREE.CatmullRomCurve3(
        [p0, p0.clone().addScaledVector(sdir, len * 0.5).setY(p0.y * 0.55), p0.clone().addScaledVector(sdir, len).setY(-0.35)],
        false,
        "centripetal",
      );
      geos.push(rootTube(sub, 0.56 * Math.pow(1 - t, 1.2) * 0.55, i + t, lite ? 14 : 22));
    }
  }
  for (let i = 0; i < (lite ? 3 : 6); i++) {
    const a = (i / (lite ? 3 : 6)) * Math.PI * 2 + Math.PI / 6 + (rnd() - 0.5) * 0.3;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const reach = 1.8 + rnd() * 0.8;
    const curve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0.7, 0).addScaledVector(dir, 0.5),
        new THREE.Vector3(0, 0.32, 0).addScaledVector(dir, 1.05),
        new THREE.Vector3(0, 0.02, 0).addScaledVector(dir, reach * 0.8),
        new THREE.Vector3(0, -0.4, 0).addScaledVector(dir, reach),
      ],
      false,
      "centripetal",
    );
    geos.push(rootTube(curve, 0.34, 10 + i, lite ? 16 : 26));
    roots.push({ curve, tip: curve.getPointAt(0.8), a, great: false });
  }

  /* ——— Limbs in three tiers: dragon arms, rising mid limbs, crown ——— */
  const nodes = initial.nodes;
  const branchEvents = nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.kind !== "education");
  const limbCount = Math.max(branchEvents.length + 1, 13);
  const tierN = [Math.round(limbCount * 0.3), 0, Math.round(limbCount * 0.3)];
  tierN[1] = limbCount - tierN[0] - tierN[2];
  const TIERS = [
    { t: [0.5, 0.6], len: [4.1, 4.7], el: [0.02, 0.14], lift: 0.55 },
    { t: [0.68, 0.8], len: [3.0, 3.5], el: [0.3, 0.45], lift: 0.4 },
    { t: [0.87, 0.97], len: [2.0, 2.5], el: [0.62, 0.8], lift: 0.25 },
  ];
  const limbs: Limb[] = [];
  TIERS.forEach((tier, ti) => {
    const n = tierN[ti];
    const off = ti * 2.39996;
    for (let k = 0; k < n; k++) {
      const t = THREE.MathUtils.lerp(tier.t[0], tier.t[1], (k + rnd()) / n);
      const az = off + (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const len = THREE.MathUtils.lerp(tier.len[0], tier.len[1], rnd());
      const el = THREE.MathUtils.lerp(tier.el[0], tier.el[1], rnd());
      const base = trunkAt(t);
      const out = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
      const side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar((rnd() - 0.5) * 0.5);
      const y = (u: number) => len * el * u + (ti === 0 ? -Math.sin(u * Math.PI) * 0.28 : 0) + Math.pow(u, 3) * tier.lift;
      const pts = [0, 0.28, 0.55, 0.8, 1].map((u) =>
        base
          .clone()
          .addScaledVector(out, len * u)
          .addScaledVector(side, len * Math.sin(u * Math.PI) * 0.3)
          .add(new THREE.Vector3(0, y(u), 0)),
      );
      limbs.push({
        curve: new THREE.CatmullRomCurve3(pts, false, "centripetal"),
        len,
        r0: coreR(t) * (ti === 0 ? 0.82 : 0.68),
        t,
        angle: az,
        tier: ti,
      });
    }
  });
  // Crown leader continues the trunk up to Asgard.
  const crownTop = trunkAt(1);
  const ASGARD_Y = TRUNK_TOP + 2.7;
  limbs.push({
    curve: new THREE.CatmullRomCurve3(
      [crownTop.clone(), crownTop.clone().add(new THREE.Vector3(0.15, 1.0, -0.1)), new THREE.Vector3(0, ASGARD_Y - 0.25, 0)],
      false,
      "centripetal",
    ),
    len: 2.6,
    r0: coreR(1) * 0.85,
    t: 1,
    angle: 0,
    tier: 3,
  });

  const pads: { p: THREE.Vector3; s: number }[] = [];
  const tmpT = new THREE.Vector3();
  const tmpP = new THREE.Vector3();
  const perp = (d: THREE.Vector3) => {
    const a = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    return new THREE.Vector3().crossVectors(d, a).normalize();
  };
  const spawn = (parent: THREE.Curve<THREE.Vector3>, pr: (t: number) => number, plen: number, level: number, count: number) => {
    const ts = Array.from({ length: count }, (_, k) => 0.3 + ((k + rnd()) / count) * 0.62).sort();
    for (const t of ts) {
      parent.getPointAt(t, tmpP);
      parent.getTangentAt(t, tmpT);
      const side = perp(tmpT).applyAxisAngle(tmpT, rnd() * Math.PI * 2);
      side.y = Math.abs(side.y) * 0.4;
      const dir = tmpT
        .clone()
        .multiplyScalar(0.6)
        .addScaledVector(side.normalize(), 0.7 + rnd() * 0.3)
        .add(new THREE.Vector3(0, 0.2 + rnd() * 0.3, 0))
        .normalize();
      const len = level === 2 ? (plen * (1 - t) * 0.6 + 0.6) * (0.75 + rnd() * 0.45) : 0.4 + rnd() * 0.4;
      const r0 = Math.max(0.014, pr(t) * (level === 2 ? 0.55 : 0.5));
      const p0 = tmpP.clone();
      const p1 = p0.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, len * 0.06, 0));
      const p2 = p0
        .clone()
        .addScaledVector(dir, len)
        .add(new THREE.Vector3((rnd() - 0.5) * len * 0.2, len * 0.1, (rnd() - 0.5) * len * 0.2));
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const rad = (u: number) => r0 * (1 - u * 0.82);
      geos.push(
        organicTube(curve, {
          segments: level === 2 ? (lite ? 6 : 10) : 4,
          radial: level === 2 ? (lite ? 5 : 7) : 4,
          radius: rad,
          uRepeat: 1,
          ao: () => 0.9,
        }),
      );
      if (level === 2) spawn(curve, rad, len, 3, lite ? 2 : 3);
      else pads.push({ p: p2.clone(), s: 0.8 });
      if (level === 2) pads.push({ p: p2.clone(), s: 1.05 });
    }
  };
  for (const limb of limbs) {
    const rad = (u: number) => limb.r0 * Math.pow(1 - u, 1.05) * 0.92 + 0.035;
    geos.push(
      organicTube(limb.curve, {
        segments: lite ? 20 : 34,
        radial: lite ? 9 : 13,
        radius: rad,
        shape: (th, u) => 1 + 0.07 * n1(th * 2 + u * 10 + limb.angle * 5),
        uRepeat: 1,
        ao: (_, u) => 0.62 + 0.38 * Math.min(1, u * 4),
      }),
    );
    if (limb.tier < 3) {
      spawn(limb.curve, rad, limb.len, 2, lite ? 3 : 4 + Math.floor(rnd() * 2));
      pads.push({ p: limb.curve.getPointAt(1), s: 1.35 });
      if (limb.tier === 0) veinTube(new THREE.CatmullRomCurve3(limb.curve.getSpacedPoints(10).map((p, k) => p.clone().setY(p.y + rad(k / 10) * 1.02)), false, "centripetal"), lite ? 20 : 34);
    }
  }
  await env.yieldFrame();

  const bark = lib.own("bark");
  bark.vertexColors = true;
  const wood = new THREE.Mesh(merge(geos, true), bark);
  wood.castShadow = shadows;
  wood.receiveShadow = shadows;
  tree.add(wood);
  const sapMat = sapMaterial(SAP, 0.9);
  const sap = new THREE.Mesh(merge(veins), sapMat);
  sap.renderOrder = 2;
  tree.add(sap);
  await env.yieldFrame();

  /* ——— Timeline nodes hang from real limbs, ordered by chronology (old → low, recent → crown) ——— */
  const byHeight = limbs
    .filter((l) => l.tier < 3)
    .map((l, k) => ({ l, k }))
    .sort((a, b) => a.l.t - b.l.t);
  const sortedEvents = [...branchEvents].sort((a, b) => a.n.rank - b.n.rank);
  const stride = byHeight.length / Math.max(1, sortedEvents.length);
  const nodeWorld: THREE.Vector3[] = new Array(nodes.length);
  const nodeAngle: number[] = new Array(nodes.length);
  const stems: THREE.BufferGeometry[] = [];
  sortedEvents.forEach(({ i }, k) => {
    const limb = byHeight[Math.min(byHeight.length - 1, Math.floor(k * stride + stride * 0.5))].l;
    const at = limb.curve.getPointAt(0.74);
    const hang = at.clone().add(new THREE.Vector3(0, -0.46, 0));
    stems.push(organicTube(new THREE.LineCurve3(at, hang.clone().add(new THREE.Vector3(0, 0.12, 0))), { segments: 2, radial: 4, radius: () => 0.009 }));
    nodeWorld[i] = hang;
    nodeAngle[i] = Math.atan2(hang.z, hang.x);
  });
  const greatRoots = roots.filter((r) => r.great);
  const eduRoot = greatRoots[0];
  nodes.forEach((n, i) => {
    if (n.kind !== "education") return;
    nodeWorld[i] = eduRoot.tip.clone().setY(0.12);
    nodeAngle[i] = eduRoot.a;
  });
  const stemMesh = new THREE.Mesh(merge(stems), lib.get("gold"));
  tree.add(stemMesh);

  /* ——— Canopy: layered foliage pads (flattened tiers with sky gaps) ——— */
  const leafTex = lib.leaves();
  const leafCount = lite ? 900 : 1900;
  const leafGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const cells = new Float32Array(leafCount * 2);
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.45,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.7,
    metalness: 0,
    emissive: new THREE.Color(0x0f170a),
    emissiveMap: leafTex,
  });
  const cellPatch = (sh: { vertexShader: string }) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aCell;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * 0.5 + aCell;\n#endif\n#ifdef USE_EMISSIVEMAP\n vEmissiveMapUv = vEmissiveMapUv * 0.5 + aCell;\n#endif");
  };
  leafMat.onBeforeCompile = cellPatch;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leaves.geometry.setAttribute("aCell", new THREE.InstancedBufferAttribute(cells, 2));
  if (shadows) {
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide });
    depthMat.onBeforeCompile = cellPatch;
    leaves.customDepthMaterial = depthMat;
    leaves.castShadow = true;
  }
  leaves.receiveShadow = shadows;
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  const tilt = new THREE.Vector3();
  const clear = (p: THREE.Vector3) => p.y < 2.7 || nodeWorld.some((w) => w && w.distanceToSquared(p) < 0.36);
  let placed = 0;
  for (let i = 0; placed < leafCount && i < leafCount * 3; i++) {
    const pad = pads[Math.floor(rnd() * pads.length)];
    const a = rnd() * Math.PI * 2;
    const rr = Math.sqrt(rnd()) * 0.85 * pad.s;
    o.position.copy(pad.p).add(new THREE.Vector3(Math.cos(a) * rr, (rnd() - 0.25) * 0.16 * pad.s, Math.sin(a) * rr));
    if (clear(o.position)) continue;
    tilt.set((rnd() - 0.5) * 0.9, 1, (rnd() - 0.5) * 0.9).normalize();
    o.quaternion.setFromUnitVectors(up, tilt);
    o.rotateY(rnd() * Math.PI * 2);
    o.rotateX(-1.1 + rnd() * 0.5);
    o.scale.setScalar((0.42 + rnd() * 0.4) * pad.s);
    o.updateMatrix();
    leaves.setMatrixAt(placed, o.matrix);
    cells[placed * 2] = rnd() < 0.5 ? 0 : 0.5;
    cells[placed * 2 + 1] = rnd() < 0.5 ? 0 : 0.5;
    // Pad tops catch the sun, undersides fall into shade: reads as stacked tiers.
    const top = THREE.MathUtils.clamp((o.position.y - pad.p.y) / (0.16 * pad.s) + 0.4, 0, 1);
    const sunlit = THREE.MathUtils.clamp((o.position.y - 3) / 5, 0, 1) * Math.max(0, -o.position.x / 5 + 0.6);
    col.setHSL(0.27 + (rnd() - 0.5) * 0.06 - sunlit * 0.08, 0.28 + rnd() * 0.14, 0.3 + sunlit * 0.14 + top * 0.08).multiplyScalar(0.75 + top * 0.6);
    leaves.setColorAt(placed, col);
    placed++;
  }
  leaves.count = placed;
  leaves.instanceMatrix.needsUpdate = true;
  leaves.instanceColor!.needsUpdate = true;
  leaves.computeBoundingSphere();
  tree.add(leaves);
  await env.yieldFrame();

  /* ——— Forest floor: moss fading out, stones ——— */
  const moss = lib.own("moss");
  moss.transparent = true;
  moss.depthWrite = false;
  const floorGeo = new THREE.CircleGeometry(8.5, 72).rotateX(-Math.PI / 2);
  const fuv = floorGeo.attributes.uv as THREE.BufferAttribute;
  // The radial alpha fade must not tile: it reads the untouched uv1 channel.
  floorGeo.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(fuv.array), 2));
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 7, fuv.getY(i) * 7);
  const alphaTex = glowTexture().clone();
  alphaTex.channel = 1;
  alphaTex.userData.shared = false;
  moss.alphaMap = alphaTex;
  const floor = new THREE.Mesh(floorGeo, moss);
  floor.receiveShadow = shadows;
  floor.renderOrder = -1;
  tree.add(floor);

  const rock = lib.get("rock");
  const stoneCount = lite ? 14 : 28;
  const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.12, 1), rock, stoneCount + greatRoots.length * 7);
  let si = 0;
  for (; si < stoneCount; si++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.4 + rnd() * 3.6;
    o.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
    o.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    o.scale.set(0.6 + rnd() * 1.6, 0.35 + rnd() * 0.5, 0.6 + rnd() * 1.4);
    o.updateMatrix();
    stones.setMatrixAt(si, o.matrix);
  }

  /* ——— The three wells beneath the great roots ——— */
  const wellMats: THREE.MeshBasicMaterial[] = [];
  const gold = lib.get("gold");
  greatRoots.forEach((r, k) => {
    const c = r.tip.clone().setY(0.015).add(new THREE.Vector3(Math.cos(r.a), 0, Math.sin(r.a)).multiplyScalar(0.35));
    const wm = new THREE.MeshBasicMaterial({ map: glowTexture(), color: WELL_COLOR[k], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    wellMats.push(wm);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.85, 40).rotateX(-Math.PI / 2), wm);
    pool.position.copy(c);
    pool.renderOrder = 1;
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.018, 6, 64).rotateX(Math.PI / 2), gold);
    rimRing.position.copy(c).setY(0.03);
    tree.add(pool, rimRing);
    for (let j = 0; j < 7; j++) {
      const a = (j / 7) * Math.PI * 2;
      o.position.set(c.x + Math.cos(a) * 0.72, 0.03, c.z + Math.sin(a) * 0.72);
      o.rotation.set(rnd(), rnd() * 3, rnd());
      o.scale.set(1.1, 0.7, 1.1);
      o.updateMatrix();
      stones.setMatrixAt(si++, o.matrix);
    }
  });
  stones.count = si;
  stones.receiveShadow = shadows;
  stones.castShadow = shadows;
  tree.add(stones);

  if (!shadows) {
    const contact = lib.contactShadow(scene, [wood], { size: 11, height: 2.5, darkness: 1.4, blur: 3 });
    tree.add(contact);
  }

  /* ——— Celestial geometry: Midgard rune ring, an orbit, and the Asgard crown ——— */
  const MIDGARD_Y = 2.35;
  const midgard = new THREE.Group();
  midgard.position.y = MIDGARD_Y;
  const ringR = 2.7;
  midgard.add(new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.022, 8, lite ? 128 : 220).rotateX(Math.PI / 2), lib.get("goldPolished")));
  const runeTicks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.12, 0.03), lib.get("goldPolished"), 24);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    o.position.set(Math.cos(a) * ringR, k % 3 === 0 ? 0.04 : 0, Math.sin(a) * ringR);
    o.rotation.set(0, -a, (k % 2 ? 0.5 : -0.5) * (k % 3 === 0 ? 0 : 1));
    o.scale.set(1, k % 3 === 0 ? 1.8 : 1, 1);
    o.updateMatrix();
    runeTicks.setMatrixAt(k, o.matrix);
  }
  midgard.add(runeTicks);
  tree.add(midgard);

  const orbitMat = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.008, 4, 200).rotateX(Math.PI / 2), orbitMat);
  orbit.position.y = 5.2;
  orbit.rotation.z = 0.18;
  scene.add(orbit);

  const asgard = new THREE.Group();
  asgard.position.set(0, ASGARD_Y, 0);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.34, 0.14, 8), rock);
  deck.castShadow = shadows;
  const deckRim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.02, 6, 48).rotateX(Math.PI / 2), gold);
  deckRim.position.y = 0.07;
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xf2cf86, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.012, 6, 120), haloMat);
  halo.position.y = 0.9;
  asgard.add(deck, deckRim, halo, glowSprite(0xf2cf86, 2.4, 0.22).translateY(0.9));
  tree.add(asgard);

  /* ——— Event nodes: glass lantern pods (work), gold fruit (milestone), well crystal (education) ——— */
  const capGeo = lathe(profile([[0, 0.05], [0.05, 0.045], [0.075, 0.01], [0.06, -0.01], [0, -0.012]]), 24);
  const podGeo = new THREE.SphereGeometry(0.13, 32, 20).scale(1, 1.18, 1);
  const coreGeo = new THREE.IcosahedronGeometry(0.055, 2);
  const fruitGeo = (() => {
    const g = lathe(
      profile(Array.from({ length: 17 }, (_, k) => {
        const a = (k / 16) * Math.PI;
        return [Math.sin(a) * 0.17, -Math.cos(a) * 0.19] as [number, number];
      })),
      48,
    );
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const k = 1 - 0.07 * Math.pow(Math.abs(Math.cos(Math.atan2(z, x) * 4)), 3);
      p.setX(i, x * k);
      p.setZ(i, z * k);
    }
    g.computeVertexNormals();
    return g;
  })();
  const crystalGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const cr = mulberry32(9);
    for (let k = 0; k < 6; k++) {
      const h = 0.4 + cr() * 0.5;
      const r = 0.06 + cr() * 0.05;
      const body = new THREE.CylinderGeometry(r, r * 1.05, h, 6, 1).translate(0, h / 2, 0);
      const tip = new THREE.ConeGeometry(r, r * 2.2, 6).translate(0, h + r * 1.1, 0);
      const g = merge([body, tip]);
      g.rotateZ((cr() - 0.5) * 0.9);
      g.rotateX((cr() - 0.5) * 0.7);
      g.translate((cr() - 0.5) * 0.22, 0, (cr() - 0.5) * 0.22);
      parts.push(g);
    }
    return merge(parts);
  })();

  const pods = nodes.map((n, i) => {
    const color = KIND_COLOR[n.kind];
    const g = new THREE.Group();
    g.position.copy(nodeWorld[i]);
    let shell: THREE.Mesh;
    const coreMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: n.dated ? 1 : 0.35 });
    if (n.kind === "education") {
      shell = new THREE.Mesh(crystalGeo, lib.crystal(color, 0.25));
      shell.castShadow = false;
    } else if (n.kind === "milestone") {
      shell = new THREE.Mesh(fruitGeo, lib.get("goldPolished"));
      shell.castShadow = shadows;
      const cap = new THREE.Mesh(capGeo, lib.get("bronze"));
      cap.position.y = 0.18;
      g.add(cap);
    } else {
      shell = new THREE.Mesh(podGeo, lib.glass(n.dated ? 0xf4fbff : 0x9aa4ab, { thickness: 0.2 }));
      const cap = new THREE.Mesh(capGeo, lib.get("gold"));
      cap.position.y = 0.15;
      g.add(cap);
    }
    const core = new THREE.Mesh(coreGeo, coreMat);
    if (n.kind === "education") core.position.y = 0.3;
    if (n.kind === "milestone") core.visible = false;
    const glow = glowSprite(color, 0.9, 0);
    glow.position.copy(core.position);
    g.add(shell, core, glow);
    tree.add(g);
    return { g, core, coreMat, glow, level: new Spring(0.3) };
  });

  /* ——— Atmosphere: shafts between the tiers + sparse motes ——— */
  const shafts: THREE.ShaderMaterial[] = [];
  const shaftDir = sun.position.clone().sub(sun.target.position).normalize();
  for (const [x, z, w] of [
    [-1.2, 1.2, 1.0],
    [1.4, -0.4, 0.7],
    [-2.2, -1.0, 0.55],
  ] as const) {
    const m = volumeMaterial(0xffe2b4, lite ? 0.045 : 0.065);
    shafts.push(m);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.6, w, 8, 16, 1, true), m);
    shaft.position.set(x, 3.6, z);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftDir);
    shaft.position.addScaledVector(shaftDir, 0.5);
    scene.add(shaft);
  }
  const motes = dustField(lite ? 50 : 110, { w: 10, h: 8, d: 8, y: 4 }, 0xffe7b0, 1.2, { rise: 0.03, seed: 9 });
  scene.add(motes);

  const anchors = makeAnchors(nodes.length);
  ctx.anchors = anchors;
  const world = new THREE.Vector3();
  const nodeW = new THREE.Vector3();
  const look = new THREE.Vector3();
  const camOver = new THREE.Vector3();
  const camNear = new THREE.Vector3();
  const lookOver = new THREE.Vector3();

  let t = 0;
  // rotation.y = a − π/2 brings a node at local azimuth `a` to face the camera (+z).
  const yawFor = (i: number) => (nodeAngle[i] ?? Math.PI / 2) - Math.PI / 2;
  const yaw = new Spring(yawFor(initial.active));
  let yawVel = 0;
  let follow = true;
  // Camera stays on the whole tree until the visitor chooses an event; dragging returns to it.
  let engaged = false;
  let lastActive = initial.active;
  const zoom = new Spring(0);
  const parX = new Spring(0);
  const parY = new Spring(0);
  const lightLvl = new Spring(0);

  return {
    update(dt, s, c) {
      const R = c.reduced;
      if (!R) t += dt;
      if (s.active !== lastActive) {
        lastActive = s.active;
        follow = true;
        engaged = true;
      }
      const dx = c.drag.dx;
      c.drag.dx = 0;
      c.drag.dy = 0;
      if (dx) {
        yaw.snap(yaw.x + dx * 0.006);
        yawVel = R ? 0 : (dx * 0.006) / Math.max(dt, 1 / 120);
        follow = false;
        engaged = false;
      } else if (!c.drag.active && !follow && !R) {
        yawVel *= Math.exp(-2.6 * dt);
        yaw.snap(yaw.x + yawVel * dt);
      }
      const targetYaw = yaw.x + wrapAngle(yawFor(s.active) - yaw.x);
      let busy = false;
      if (follow) {
        if (R) yaw.snap(targetYaw);
        else yaw.step(targetYaw, 2.2, dt);
        busy = !yaw.settled(targetYaw, 0.002);
      } else if (Math.abs(yawVel) > 0.002) busy = true;
      tree.rotation.y = yaw.x;
      tree.updateMatrixWorld(true);

      const active = nodes[s.active];
      pods.forEach((p, i) => {
        const spec = nodes[i];
        const target = i === s.active ? 1 : s.era && spec.era === s.era ? 0.6 : 0.25;
        const k = R ? p.level.snap(target) : p.level.step(target, 7, dt);
        if (!p.level.settled(target, 0.004)) busy = true;
        p.g.scale.setScalar(0.9 + k * 0.45);
        p.coreMat.color.set(KIND_COLOR[spec.kind]).multiplyScalar(0.35 + k * 1.6);
        (p.glow.material as THREE.SpriteMaterial).opacity = k * k * 0.55 * (spec.dated ? 1 : 0.4);
        p.glow.scale.setScalar(0.5 + k * 0.8);
        if (!R) p.g.rotation.z = Math.sin(t * 0.7 + i * 1.7) * 0.04 * (spec.kind === "education" ? 0 : 1);
      });

      const lit = R ? lightLvl.snap(1) : lightLvl.step(1, 4, dt);
      const wp = nodeWorld[s.active];
      const edu = active?.kind === "education";
      if (active && wp) {
        if (edu) {
          rootLight.position.copy(wp).add(new THREE.Vector3(0, 0.7, 0.3));
          rootLight.intensity = 6 * lit;
          nodeLight.intensity = 0;
        } else {
          nodeLight.position.copy(wp).add(new THREE.Vector3(0, 0.05, 0.25));
          nodeLight.color.set(KIND_COLOR[active.kind]);
          nodeLight.intensity = 2.6 * lit;
          rootLight.intensity = 0.8;
        }
      }
      wellMats.forEach((m, k) => (m.opacity = (0.4 + (edu && k === 0 ? 0.45 : 0) + (R ? 0 : Math.sin(t * 0.8 + k * 2) * 0.06)) * lit));
      sapMat.uniforms.uTime.value = t;
      sapMat.uniforms.uGain.value = 0.42 + (edu ? 0.3 : 0);
      if (!R) {
        midgard.rotation.y = t * 0.03;
        orbit.rotation.y = -t * 0.05;
        halo.rotation.x = Math.PI / 2 + Math.sin(t * 0.4) * 0.08;
      } else halo.rotation.x = Math.PI / 2;
      shafts.forEach((m) => (m.uniforms.uTime.value = t));
      motes.material.uniforms.uTime.value = t;
      motes.material.uniforms.uPR.value = c.dpr;

      const narrow = c.width < 700;
      const zt = engaged && follow ? 1 : 0;
      const z = R ? zoom.snap(zt) : zoom.step(zt, 1.6, dt);
      if (!zoom.settled(zt, 0.002)) busy = true;
      const px = R || !c.pointer.inside ? 0 : c.pointer.x;
      const py = R || !c.pointer.inside ? 0 : c.pointer.y;
      parX.step(px, 2, dt);
      parY.step(py, 2, dt);
      if (!parX.settled(px, 0.002) || !parY.settled(py, 0.002) || !lightLvl.settled(1, 0.004)) busy = true;

      // Overview frames roots-to-Asgard; focus pulls in to the chosen pod.
      const over = fitDistance(FOV, c.aspect, narrow ? 9.5 : 12.5, 11.6);
      lookOver.set(0, 4.5, 0);
      camOver.set(parX.x * 0.7, 5.3 + parY.x * 0.3, over);
      pods[s.active]?.g.getWorldPosition(nodeW);
      camNear.set(nodeW.x * 0.5 + parX.x * 0.4, nodeW.y + (edu ? 1.6 : 0.9) + parY.x * 0.2, nodeW.z + (narrow ? 8.4 : 7.4));
      const k = z * z * (3 - 2 * z);
      camera.position.lerpVectors(camOver, camNear, k);
      look.lerpVectors(lookOver, nodeW, k * 0.9);
      camera.lookAt(look);
      camera.updateMatrixWorld();

      pods.forEach((p, i) => {
        p.g.getWorldPosition(world);
        projectTo(anchors[i], world, camera, c.width, c.height, 0.24);
      });
      return busy;
    },
    idleHz: 30,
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

export default createTree;
