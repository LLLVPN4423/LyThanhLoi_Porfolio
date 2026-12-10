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
const TRUNK_TOP = 5.3;
const KIND_COLOR = { education: 0x8fe0a8, work: 0x8fe6ff, milestone: 0xf2cf86 } as const;

type Limb = { curve: THREE.CatmullRomCurve3; len: number; r0: number; t: number; angle: number };

const createTree: SceneFactory<TreeState> = async (env, ctx, initial) => {
  const { lib } = env;
  const lite = ctx.lite;
  const shadows = env.tier !== "low";
  const rnd = mulberry32(1847);
  const n1 = noise1(5);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07110e, 0.032);
  scene.environment = lib.room();
  scene.environmentIntensity = 0.22;
  const camera = new THREE.PerspectiveCamera(FOV, ctx.aspect, 0.1, 80);

  /* ——— Light: low warm sun raking through the canopy, cool rim from behind ——— */
  scene.add(new THREE.HemisphereLight(0x9fb8c0, 0x1a120a, 0.55));
  const sun = new THREE.DirectionalLight(0xffd9a8, 2.6);
  sun.position.set(-6, 11, 5);
  sun.target.position.set(0, 2.5, 0);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(env.tier === "high" ? 2048 : 1024);
    const sc = sun.shadow.camera;
    sc.left = -6.5;
    sc.right = 6.5;
    sc.top = 7;
    sc.bottom = -5;
    sc.near = 2;
    sc.far = 26;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
  }
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x8fc8ff, 1.1);
  rim.position.set(5, 6, -7);
  scene.add(rim);
  const nodeLight = new THREE.PointLight(0x8fe6ff, 0, 3.6, 2);
  const rootLight = new THREE.PointLight(0x8fe0a8, 0, 4.5, 2);

  const tree = new THREE.Group();
  scene.add(tree);
  tree.add(nodeLight, rootLight);

  /* ——— Trunk: flared, lobed, spiral-grained ——— */
  const trunkCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, -0.35, 0),
      new THREE.Vector3(0.1, 0.9, 0.04),
      new THREE.Vector3(-0.1, 2.1, -0.08),
      new THREE.Vector3(0.14, 3.3, 0.06),
      new THREE.Vector3(0.02, 4.4, -0.04),
      new THREE.Vector3(-0.08, TRUNK_TOP, 0.04),
    ],
    false,
    "centripetal",
  );
  const trunkR = (t: number) => THREE.MathUtils.lerp(0.46, 0.16, Math.pow(t, 0.85)) + 0.62 * Math.exp(-t * 11);
  const lobe = (th: number, t: number) => {
    const flare = Math.exp(-t * 7.5);
    const buttress = Math.pow(Math.max(0, Math.cos(5 * th + 0.5 + t * 2.4)), 3) * 0.42 * flare;
    const grain = 0.035 * Math.sin(11 * th + t * 18) + 0.05 * n1(th * 2.1 + t * 9);
    return 1 + buttress + grain;
  };
  const geos: THREE.BufferGeometry[] = [];
  geos.push(
    organicTube(trunkCurve, {
      segments: lite ? 90 : 150,
      radial: lite ? 22 : 36,
      radius: trunkR,
      shape: lobe,
      uRepeat: 3,
      ao: (th, t) => {
        const valley = Math.pow(Math.max(0, -Math.cos(5 * th + 0.5 + t * 2.4)), 2) * Math.exp(-t * 7.5);
        return THREE.MathUtils.clamp(0.95 - valley * 0.5 - Math.exp(-(t + 0.02) * 30) * 0.4, 0.35, 1);
      },
    }),
  );
  const trunkAt = (t: number, out = new THREE.Vector3()) => trunkCurve.getPointAt(THREE.MathUtils.clamp(t, 0, 1), out);

  /* ——— Roots: buttresses arching out and diving under the floor ——— */
  const rootCount = lite ? 6 : 8;
  let ra = 0.4;
  const roots: { curve: THREE.CatmullRomCurve3; tip: THREE.Vector3; a: number }[] = [];
  for (let i = 0; i < rootCount; i++) {
    ra += (Math.PI * 2) / rootCount + (rnd() - 0.5) * 0.45;
    const reach = 2.0 + rnd() * 1.4;
    const dir = new THREE.Vector3(Math.cos(ra), 0, Math.sin(ra));
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar((rnd() - 0.5) * 0.7);
    const pts = [
      new THREE.Vector3(0, 0.55, 0).addScaledVector(dir, 0.15),
      new THREE.Vector3(0, 0.3, 0).addScaledVector(dir, 0.75),
      new THREE.Vector3(0, 0.12 + rnd() * 0.08, 0).addScaledVector(dir, reach * 0.55).add(side),
      new THREE.Vector3(0, -0.05, 0).addScaledVector(dir, reach * 0.85).addScaledVector(side, 1.6),
      new THREE.Vector3(0, -0.45, 0).addScaledVector(dir, reach).addScaledVector(side, 2),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
    const r0 = 0.3 + rnd() * 0.08;
    geos.push(
      organicTube(curve, {
        segments: lite ? 24 : 40,
        radial: lite ? 10 : 14,
        radius: (t) => r0 * Math.pow(1 - t, 1.35) + 0.025,
        shape: (th, t) => 1 + 0.08 * n1(th * 3 + t * 12 + i * 7),
        uRepeat: 1,
        ao: (_, t) => 0.55 + 0.45 * Math.min(1, t * 3),
      }),
    );
    roots.push({ curve, tip: curve.getPointAt(0.78), a: ra });
  }

  /* ——— Limbs, branches, twigs ——— */
  const nodes = initial.nodes;
  const branchEvents = nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.kind !== "education");
  const limbCount = Math.max(branchEvents.length + 1, lite ? 11 : 13);
  const limbs: Limb[] = [];
  let az = 0.7;
  for (let i = 0; i < limbCount; i++) {
    const t = 0.36 + ((i + 0.25 + rnd() * 0.5) / limbCount) * 0.62;
    az += 2.39996 + (rnd() - 0.5) * 1.1;
    const el = THREE.MathUtils.lerp(0.32, 1.0, t) + (rnd() - 0.5) * 0.25;
    const len = THREE.MathUtils.lerp(3.5, 1.7, t) * (0.8 + rnd() * 0.4);
    const r0 = trunkR(t) * (0.58 + rnd() * 0.2);
    const base = trunkAt(t);
    const out = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
    const up = new THREE.Vector3(0, 1, 0);
    const wob = () => new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.6, rnd() - 0.5).multiplyScalar(len * 0.12);
    const pts = [
      base.clone(),
      base.clone().addScaledVector(out, len * 0.25).addScaledVector(up, len * Math.sin(el) * 0.12),
      base.clone().addScaledVector(out, len * 0.55).addScaledVector(up, len * Math.sin(el) * 0.38).add(wob()),
      base.clone().addScaledVector(out, len * 0.82).addScaledVector(up, len * Math.sin(el) * 0.62).add(wob()),
      base.clone().addScaledVector(out, len).addScaledVector(up, len * (Math.sin(el) * 0.7 + 0.15)).add(wob()),
    ];
    limbs.push({ curve: new THREE.CatmullRomCurve3(pts, false, "centripetal"), len, r0, t, angle: az });
  }
  // Crown leader continues the trunk.
  const crownTop = trunkAt(1);
  limbs.push({
    curve: new THREE.CatmullRomCurve3(
      [crownTop.clone(), crownTop.clone().add(new THREE.Vector3(0.2, 0.9, -0.1)), crownTop.clone().add(new THREE.Vector3(-0.1, 1.8, 0.15))],
      false,
      "centripetal",
    ),
    len: 1.9,
    r0: trunkR(1) * 0.9,
    t: 1,
    angle: 0,
  });

  const leafSpots: { p: THREE.Vector3; d: THREE.Vector3; s: number }[] = [];
  const twigGeos: THREE.BufferGeometry[] = [];
  const tmpT = new THREE.Vector3();
  const tmpP = new THREE.Vector3();
  const perp = (d: THREE.Vector3) => {
    const a = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    return new THREE.Vector3().crossVectors(d, a).normalize();
  };
  const spawn = (
    parent: THREE.Curve<THREE.Vector3>,
    pr: (t: number) => number,
    plen: number,
    level: number,
    count: number,
    into: THREE.BufferGeometry[],
  ) => {
    const ts = Array.from({ length: count }, (_, k) => 0.3 + ((k + rnd()) / count) * 0.65).sort();
    for (const t of ts) {
      parent.getPointAt(t, tmpP);
      parent.getTangentAt(t, tmpT);
      const side = perp(tmpT).applyAxisAngle(tmpT, rnd() * Math.PI * 2);
      const dir = tmpT
        .clone()
        .multiplyScalar(0.55)
        .addScaledVector(side, 0.75 + rnd() * 0.3)
        .add(new THREE.Vector3(0, 0.25 + rnd() * 0.35, 0))
        .normalize();
      const len = level === 2 ? (plen * (1 - t) * 0.7 + 0.5) * (0.7 + rnd() * 0.5) : 0.35 + rnd() * 0.4;
      const r0 = Math.max(0.012, pr(t) * (level === 2 ? 0.55 : 0.5));
      const p0 = tmpP.clone();
      const p1 = p0.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, len * 0.08, 0));
      const p2 = p0
        .clone()
        .addScaledVector(dir, len)
        .add(new THREE.Vector3((rnd() - 0.5) * len * 0.25, len * 0.12 * (level === 2 ? 1 : -0.4), (rnd() - 0.5) * len * 0.25));
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const rad = (u: number) => r0 * (1 - u * 0.82);
      into.push(
        organicTube(curve, {
          segments: level === 2 ? (lite ? 6 : 10) : 4,
          radial: level === 2 ? (lite ? 5 : 7) : 4,
          radius: rad,
          uRepeat: 1,
          ao: () => 0.9,
        }),
      );
      if (level === 2) {
        spawn(curve, rad, len, 3, lite ? 2 : 3 + Math.floor(rnd() * 2), twigGeos);
        for (let k = 0; k < 2; k++) leafSpots.push({ p: curve.getPointAt(0.6 + k * 0.35), d: dir.clone(), s: 1 });
      } else {
        leafSpots.push({ p: p2.clone(), d: dir.clone(), s: 1.05 });
      }
    }
  };

  for (const limb of limbs) {
    const rad = (u: number) => limb.r0 * Math.pow(1 - u, 1.1) * 0.92 + 0.03;
    geos.push(
      organicTube(limb.curve, {
        segments: lite ? 18 : 30,
        radial: lite ? 9 : 13,
        radius: rad,
        shape: (th, u) => 1 + 0.06 * n1(th * 2 + u * 10 + limb.angle * 5),
        uRepeat: 1,
        ao: (_, u) => 0.65 + 0.35 * Math.min(1, u * 4),
      }),
    );
    spawn(limb.curve, rad, limb.len, 2, lite ? 3 : 4 + Math.floor(rnd() * 2), geos);
    leafSpots.push({ p: limb.curve.getPointAt(1), d: limb.curve.getTangentAt(1), s: 1.2 });
  }
  await env.yieldFrame();

  const bark = lib.own("bark");
  bark.vertexColors = true;
  const wood = new THREE.Mesh(merge([...geos, ...twigGeos], true), bark);
  wood.castShadow = shadows;
  wood.receiveShadow = shadows;
  tree.add(wood);
  await env.yieldFrame();

  /* ——— Timeline nodes hang from real limbs, ordered by chronology ——— */
  const byHeight = limbs
    .slice(0, limbCount)
    .map((l, k) => ({ l, k }))
    .sort((a, b) => a.l.t - b.l.t);
  const sortedEvents = [...branchEvents].sort((a, b) => a.n.rank - b.n.rank);
  const stride = byHeight.length / Math.max(1, sortedEvents.length);
  const nodeWorld: THREE.Vector3[] = new Array(nodes.length);
  const nodeAngle: number[] = new Array(nodes.length);
  const stems: THREE.BufferGeometry[] = [];
  sortedEvents.forEach(({ i }, k) => {
    const limb = byHeight[Math.min(byHeight.length - 1, Math.floor(k * stride + stride * 0.5))].l;
    const at = limb.curve.getPointAt(0.8);
    const hang = at.clone().add(new THREE.Vector3(0, -0.42, 0));
    stems.push(organicTube(new THREE.LineCurve3(at, hang.clone().add(new THREE.Vector3(0, 0.12, 0))), { segments: 2, radial: 4, radius: () => 0.008 }));
    nodeWorld[i] = hang;
    nodeAngle[i] = Math.atan2(hang.z, hang.x);
  });
  const eduRoot = roots.reduce((best, r) => (r.tip.lengthSq() > best.tip.lengthSq() ? r : best), roots[0]);
  nodes.forEach((n, i) => {
    if (n.kind !== "education") return;
    nodeWorld[i] = eduRoot.tip.clone().setY(0.12);
    nodeAngle[i] = eduRoot.a;
  });
  const stemMesh = new THREE.Mesh(merge(stems), lib.get("gold"));
  tree.add(stemMesh);

  /* ——— Canopy: one instanced draw of alpha-tested leaf sprays ——— */
  const leafTex = lib.leaves();
  const leafCount = lite ? 1200 : 2600;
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
  const canopyC = new THREE.Vector3(0, 5.6, 0);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  const q = new THREE.Quaternion();
  const clear = (p: THREE.Vector3) => p.y < 3.6 || nodeWorld.some((w) => w && w.distanceToSquared(p) < 0.3);
  let placed = 0;
  for (let i = 0; placed < leafCount && i < leafCount * 3; i++) {
    const spot = leafSpots[Math.floor(rnd() * leafSpots.length)];
    o.position.copy(spot.p).add(new THREE.Vector3((rnd() - 0.5) * 0.55, (rnd() - 0.4) * 0.4, (rnd() - 0.5) * 0.55));
    if (clear(o.position)) continue;
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spot.d.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.4, 0.4 + rnd() * 0.6, (rnd() - 0.5) * 1.4)).normalize());
    o.quaternion.copy(q);
    o.rotateY(rnd() * Math.PI * 2);
    o.scale.setScalar((0.4 + rnd() * 0.42) * spot.s);
    o.updateMatrix();
    leaves.setMatrixAt(placed, o.matrix);
    cells[placed * 2] = rnd() < 0.5 ? 0 : 0.5;
    cells[placed * 2 + 1] = rnd() < 0.5 ? 0 : 0.5;
    const d = o.position.distanceTo(canopyC) / 3.8;
    const ao = THREE.MathUtils.clamp(0.42 + d * 0.62, 0.42, 1.05);
    const sunlit = THREE.MathUtils.clamp((o.position.y - 4) / 4, 0, 1) * Math.max(0, -o.position.x / 4 + 0.5);
    col.setHSL(0.25 + (rnd() - 0.5) * 0.07 - sunlit * 0.07, 0.26 + rnd() * 0.16, 0.36 + sunlit * 0.16).multiplyScalar(ao * 1.35);
    leaves.setColorAt(placed, col);
    placed++;
  }
  leaves.count = placed;
  leaves.instanceMatrix.needsUpdate = true;
  leaves.instanceColor!.needsUpdate = true;
  leaves.computeBoundingSphere();
  tree.add(leaves);
  await env.yieldFrame();

  /* ——— Forest floor: moss, scattered stones and fallen leaves ——— */
  const moss = lib.own("moss");
  moss.transparent = true;
  moss.depthWrite = false;
  const floorGeo = new THREE.CircleGeometry(7, 72).rotateX(-Math.PI / 2);
  const fuv = floorGeo.attributes.uv as THREE.BufferAttribute;
  // The radial alpha fade must not tile: it reads the untouched uv1 channel.
  floorGeo.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(fuv.array), 2));
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 6, fuv.getY(i) * 6);
  const alphaTex = glowTexture().clone();
  alphaTex.channel = 1;
  alphaTex.userData.shared = false;
  moss.alphaMap = alphaTex;
  const floor = new THREE.Mesh(floorGeo, moss);
  floor.receiveShadow = shadows;
  floor.renderOrder = -1;
  tree.add(floor);

  const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.12, 1), lib.get("rock"), lite ? 14 : 30);
  for (let i = 0; i < stones.count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.2 + rnd() * 3.2;
    o.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
    o.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    o.scale.set(0.6 + rnd() * 1.6, 0.35 + rnd() * 0.5, 0.6 + rnd() * 1.4);
    o.updateMatrix();
    stones.setMatrixAt(i, o.matrix);
  }
  stones.receiveShadow = shadows;
  stones.castShadow = shadows;
  tree.add(stones);

  const fallenMat = leafMat.clone();
  fallenMat.onBeforeCompile = cellPatch;
  fallenMat.emissive = new THREE.Color(0x000000);
  const fallen = new THREE.InstancedMesh(leafGeo, fallenMat, lite ? 80 : 220);
  for (let i = 0; i < fallen.count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.8 + Math.pow(rnd(), 0.7) * 3.8;
    o.position.set(Math.cos(a) * r, 0.012 + rnd() * 0.01, Math.sin(a) * r);
    o.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.3, 0, rnd() * Math.PI * 2);
    o.scale.setScalar(0.25 + rnd() * 0.3);
    o.updateMatrix();
    fallen.setMatrixAt(i, o.matrix);
    col.setHSL(0.1 + rnd() * 0.08, 0.35, 0.22 + rnd() * 0.1);
    fallen.setColorAt(i, col);
  }
  fallen.geometry = leafGeo.clone();
  fallen.geometry.setAttribute("aCell", new THREE.InstancedBufferAttribute(new Float32Array(fallen.count * 2).map(() => (rnd() < 0.5 ? 0 : 0.5)), 2));
  fallen.receiveShadow = shadows;
  tree.add(fallen);

  if (!shadows) {
    const contact = lib.contactShadow(scene, [wood], { size: 9, height: 2.5, darkness: 1.4, blur: 3 });
    tree.add(contact);
  }

  /* ——— Event nodes: glass lantern pods, gold fruit, root crystal ——— */
  const capGeo = lathe(profile([[0, 0.05], [0.05, 0.045], [0.075, 0.01], [0.06, -0.01], [0, -0.012]]), 24);
  const podGeo = new THREE.SphereGeometry(0.115, 32, 20).scale(1, 1.18, 1);
  const coreGeo = new THREE.IcosahedronGeometry(0.05, 2);
  const fruitGeo = (() => {
    const g = lathe(
      profile(Array.from({ length: 17 }, (_, k) => {
        const a = (k / 16) * Math.PI;
        return [Math.sin(a) * 0.15, -Math.cos(a) * 0.17] as [number, number];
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
    for (let k = 0; k < 5; k++) {
      const h = 0.32 + cr() * 0.38;
      const r = 0.05 + cr() * 0.04;
      const body = new THREE.CylinderGeometry(r, r * 1.05, h, 6, 1).translate(0, h / 2, 0);
      const tip = new THREE.ConeGeometry(r, r * 2.2, 6).translate(0, h + r * 1.1, 0);
      const g = merge([body, tip]);
      g.rotateZ((cr() - 0.5) * 0.9);
      g.rotateX((cr() - 0.5) * 0.7);
      g.translate((cr() - 0.5) * 0.18, 0, (cr() - 0.5) * 0.18);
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
      cap.position.y = 0.16;
      g.add(cap);
    } else {
      shell = new THREE.Mesh(podGeo, lib.glass(n.dated ? 0xf4fbff : 0x9aa4ab, { thickness: 0.2 }));
      const cap = new THREE.Mesh(capGeo, lib.get("gold"));
      cap.position.y = 0.13;
      g.add(cap);
    }
    const core = new THREE.Mesh(coreGeo, coreMat);
    if (n.kind === "education") core.position.y = 0.25;
    if (n.kind === "milestone") core.visible = false;
    const glow = glowSprite(color, 0.9, 0);
    glow.position.copy(core.position);
    g.add(shell, core, glow);
    tree.add(g);
    return { g, core, coreMat, glow, level: new Spring(0.3) };
  });

  /* ——— Atmosphere: shafts through canopy gaps + sparse motes ——— */
  const shafts: THREE.ShaderMaterial[] = [];
  const shaftDir = sun.position.clone().sub(sun.target.position).normalize();
  for (const [x, z, w] of [
    [-0.8, 0.9, 0.9],
    [0.9, -0.3, 0.6],
    [-1.6, -0.8, 0.5],
  ] as const) {
    const m = volumeMaterial(0xffe2b4, lite ? 0.05 : 0.075);
    shafts.push(m);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.6, w, 7, 16, 1, true), m);
    shaft.position.set(x, 3.2, z);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftDir);
    shaft.position.addScaledVector(shaftDir, 0.5);
    scene.add(shaft);
  }
  const motes = dustField(lite ? 50 : 110, { w: 8, h: 6, d: 7, y: 3 }, 0xffe7b0, 1.2, { rise: 0.03, seed: 9 });
  scene.add(motes);

  const anchors = makeAnchors(nodes.length);
  ctx.anchors = anchors;
  const world = new THREE.Vector3();
  const look = new THREE.Vector3();

  let t = 0;
  // rotation.y = a − π/2 brings a node at local azimuth `a` to face the camera (+z).
  const yawFor = (i: number) => (nodeAngle[i] ?? Math.PI / 2) - Math.PI / 2;
  const yaw = new Spring(yawFor(initial.active));
  let yawVel = 0;
  let follow = true;
  let lastActive = initial.active;
  const focusY = new Spring(nodeWorld[initial.active]?.y ?? 3);
  const dolly = new Spring(0);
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
        dolly.v -= 0.8;
      }
      const dx = c.drag.dx;
      c.drag.dx = 0;
      c.drag.dy = 0;
      if (dx) {
        yaw.snap(yaw.x + dx * 0.006);
        yawVel = R ? 0 : (dx * 0.006) / Math.max(dt, 1 / 120);
        follow = false;
      } else if (!c.drag.active && !follow && !R) {
        yawVel *= Math.exp(-2.6 * dt);
        yaw.snap(yaw.x + yawVel * dt);
      }
      const targetYaw = yaw.x + wrapAngle(yawFor(s.active) - yaw.x);
      let busy = false;
      if (follow) {
        if (R) yaw.snap(targetYaw);
        else yaw.step(targetYaw, 2.4, dt);
        busy = !yaw.settled(targetYaw, 0.002);
      } else if (Math.abs(yawVel) > 0.002) busy = true;
      tree.rotation.y = yaw.x;

      const active = nodes[s.active];
      pods.forEach((p, i) => {
        const spec = nodes[i];
        const target = i === s.active ? 1 : s.era && spec.era === s.era ? 0.6 : 0.25;
        const k = R ? p.level.snap(target) : p.level.step(target, 7, dt);
        if (!p.level.settled(target, 0.004)) busy = true;
        p.g.scale.setScalar(0.85 + k * 0.4);
        p.coreMat.color.set(KIND_COLOR[spec.kind]).multiplyScalar(0.35 + k * 1.6);
        (p.glow.material as THREE.SpriteMaterial).opacity = k * k * 0.55 * (spec.dated ? 1 : 0.4);
        p.glow.scale.setScalar(0.5 + k * 0.7);
        if (!R) p.g.rotation.z = Math.sin(t * 0.7 + i * 1.7) * 0.04 * (spec.kind === "education" ? 0 : 1);
      });

      const lit = R ? lightLvl.snap(1) : lightLvl.step(1, 4, dt);
      const wp = nodeWorld[s.active];
      if (active && wp) {
        if (active.kind === "education") {
          rootLight.position.copy(wp).add(new THREE.Vector3(0, 0.6, 0.3));
          rootLight.intensity = 5 * lit;
          nodeLight.intensity = 0;
        } else {
          nodeLight.position.copy(wp).add(new THREE.Vector3(0, 0.05, 0.25));
          nodeLight.color.set(KIND_COLOR[active.kind]);
          nodeLight.intensity = 2.4 * lit;
          rootLight.intensity = 0.8;
        }
      }
      shafts.forEach((m) => (m.uniforms.uTime.value = t));
      motes.material.uniforms.uTime.value = t;
      motes.material.uniforms.uPR.value = c.dpr;

      const narrow = c.width < 700;
      const ty = THREE.MathUtils.clamp(wp?.y ?? 3, 0.6, 6.2);
      const fy = R ? focusY.snap(ty) : focusY.step(ty, 1.8, dt);
      if (!focusY.settled(ty, 0.002)) busy = true;
      const dl = R ? 0 : dolly.step(0, 2.2, dt);
      const px = R || !c.pointer.inside ? 0 : c.pointer.x;
      const py = R || !c.pointer.inside ? 0 : c.pointer.y;
      parX.step(px, 2, dt);
      parY.step(py, 2, dt);
      if (!parX.settled(px, 0.002) || !parY.settled(py, 0.002) || !dolly.settled(0, 0.002) || !lightLvl.settled(1, 0.004)) busy = true;
      const dist = Math.max(narrow ? 9.5 : 12, fitDistance(FOV, c.aspect, narrow ? 5.6 : 7.6, 7.4)) + dl;
      camera.position.set(parX.x * 0.55, fy + 1.15 + parY.x * 0.25, dist);
      look.set(parX.x * 0.15, fy + 0.25, 0);
      camera.lookAt(look);
      camera.updateMatrixWorld();

      pods.forEach((p, i) => {
        p.g.getWorldPosition(world);
        projectTo(anchors[i], world, camera, c.width, c.height, 0.22);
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
