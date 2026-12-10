import {
  THREE,
  NOISE_GLSL,
  OUTPUT_GLSL,
  Spring,
  conduitMaterial,
  disposeObject,
  dustField,
  fitDistance,
  glowSprite,
  lathe,
  makeAnchors,
  prepareScene,
  renderStage,
  profile,
  projectTo,
  wrapAngle,
} from "../kit";
import type { SceneFactory } from "../types";

export type TechState = {
  active: number | null;
  hover: number | null;
  /** Related bays (undirected). */
  links: [number, number][];
  accents: string[];
};

const FOV = 30;
const RING_R = 3.45;
const DECK_Y = -1.35;

/** Energy cell per bay: distinct cut so bays stay recognisable. */
function cellGeometry(i: number): THREE.BufferGeometry {
  switch (i % 6) {
    case 0:
      return new THREE.OctahedronGeometry(0.26, 0);
    case 1:
      return new THREE.CylinderGeometry(0.22, 0.22, 0.3, 6);
    case 2:
      return new THREE.IcosahedronGeometry(0.24, 0);
    case 3:
      return new THREE.BoxGeometry(0.3, 0.3, 0.3).rotateX(Math.PI / 4).rotateZ(Math.PI / 4);
    case 4:
      return new THREE.TorusGeometry(0.18, 0.06, 12, 40);
    default:
      return new THREE.DodecahedronGeometry(0.24, 0);
  }
}

/** Module housing profiles (r, y): each bay a different machined casing. */
const HOUSINGS: [number, [number, number][]][] = [
  [8, [[0.3, -0.5], [0.42, -0.48], [0.44, -0.4], [0.36, -0.36], [0.36, -0.26], [0.44, -0.22], [0.4, -0.16], [0.2, -0.15]]],
  [6, [[0.34, -0.5], [0.46, -0.46], [0.46, -0.3], [0.4, -0.26], [0.4, -0.2], [0.26, -0.16]]],
  [24, [[0.3, -0.5], [0.4, -0.48], [0.42, -0.44], [0.32, -0.4], [0.42, -0.34], [0.32, -0.28], [0.42, -0.22], [0.24, -0.16]]],
  [4, [[0.34, -0.5], [0.46, -0.48], [0.46, -0.24], [0.38, -0.18], [0.22, -0.16]]],
  [12, [[0.3, -0.5], [0.44, -0.47], [0.46, -0.36], [0.38, -0.3], [0.44, -0.22], [0.26, -0.16]]],
  [10, [[0.32, -0.5], [0.42, -0.46], [0.36, -0.38], [0.44, -0.3], [0.44, -0.22], [0.24, -0.16]]],
];

const createTech: SceneFactory<TechState> = async (env, ctx, initial) => {
  const { lib } = env;
  const lite = ctx.lite;
  const shadows = env.tier !== "low";
  const scene = new THREE.Scene();
  scene.environment = lib.studio();
  scene.environmentIntensity = 1;
  const camera = new THREE.PerspectiveCamera(FOV, ctx.aspect, 0.1, 100);

  const steel = lib.get("machined");
  const gold = lib.get("gold");
  const goldPolished = lib.get("goldPolished");
  const cast = <T extends THREE.Mesh>(m: T, receive = true) => {
    m.castShadow = shadows;
    m.receiveShadow = shadows && receive;
    return m;
  };

  /* ——— Light: cool key with shadows, warm rim, the core as practical light ——— */
  scene.add(new THREE.HemisphereLight(0x9fc4dd, 0x05070b, 0.45));
  const key = new THREE.DirectionalLight(0xeef6ff, 1.6);
  key.position.set(4, 9, 6);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.setScalar(env.tier === "high" ? 2048 : 1024);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -6;
    sc.right = sc.top = 6;
    sc.near = 3;
    sc.far = 24;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 4;
  }
  scene.add(key);
  const rimL = new THREE.DirectionalLight(0xffc98a, 0.7);
  rimL.position.set(-6, 3, -6);
  scene.add(rimL);
  const coreLight = new THREE.PointLight(0x65ddf2, 10, 9, 2);
  coreLight.position.set(0, 0.3, 0);
  scene.add(coreLight);

  /* ——— Deck: machined steel disc, rail track, engraved dial ——— */
  const dial = new THREE.Group();
  dial.position.y = DECK_Y;
  scene.add(dial);
  const deckMat = lib.own("steel");
  deckMat.color.set(0x5c6674);
  const deck = new THREE.Mesh(
    lathe(
      profile([
        [0, 0],
        [4.3, 0],
        [4.42, -0.04],
        [4.46, -0.14],
        [4.4, -0.2],
      ]),
      lite ? 96 : 160,
    ),
    deckMat,
  );
  deck.receiveShadow = shadows;
  dial.add(deck);
  const rail = cast(
    new THREE.Mesh(
      lathe(profile([[RING_R - 0.12, 0], [RING_R - 0.1, 0.05], [RING_R - 0.06, 0.06], [RING_R + 0.06, 0.06], [RING_R + 0.1, 0.05], [RING_R + 0.12, 0]]), lite ? 96 : 192),
      steel,
    ),
  );
  dial.add(rail);
  const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8), goldPolished, 48);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    tmp.position.set(Math.cos(a) * RING_R, 0.07, Math.sin(a) * RING_R);
    tmp.rotation.set(0, 0, 0);
    tmp.updateMatrix();
    bolts.setMatrixAt(i, tmp.matrix);
  }
  dial.add(bolts);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x65ddf2, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const r of [1.4, 2.4, 4.6]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.014, 160), lineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.003;
    dial.add(ring);
  }
  const spokes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.01, 2.2), lineMat, 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    tmp.position.set(Math.cos(a) * 2.35, 0.003, Math.sin(a) * 2.35);
    tmp.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 2);
    tmp.updateMatrix();
    spokes.setMatrixAt(i, tmp.matrix);
  }
  dial.add(spokes);

  const rig = new THREE.Group();
  scene.add(rig);

  /* ——— Reactor: stepped pedestal, radial heat-sink fins, glass containment ——— */
  const pedestal = cast(
    new THREE.Mesh(
      lathe(
        profile([
          [1.3, DECK_Y],
          [1.3, DECK_Y + 0.1],
          [1.22, DECK_Y + 0.14],
          [1.0, DECK_Y + 0.16],
          [0.98, DECK_Y + 0.34],
          [0.9, DECK_Y + 0.38],
          [0.72, DECK_Y + 0.4],
          [0.7, DECK_Y + 0.62],
          [0.62, DECK_Y + 0.66],
          [0, DECK_Y + 0.66],
        ]),
        lite ? 64 : 128,
         1,
      ),
      steel,
    ),
  );
  rig.add(pedestal);
  const finGeo = new THREE.BoxGeometry(0.28, 0.2, 0.018);
  const fins = new THREE.InstancedMesh(finGeo, steel, 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    tmp.position.set(Math.cos(a) * 1.1, DECK_Y + 0.26, Math.sin(a) * 1.1);
    tmp.rotation.set(0, -a, 0);
    tmp.updateMatrix();
    fins.setMatrixAt(i, tmp.matrix);
  }
  cast(fins);
  rig.add(fins);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.02, 8, 96), goldPolished);
  band.rotation.x = Math.PI / 2;
  band.position.y = DECK_Y + 0.5;
  rig.add(band);

  const CORE_Y = 0.3;
  const capGeo = lathe(
    profile([
      [0.98, 0],
      [1.02, 0.04],
      [1.0, 0.12],
      [0.86, 0.16],
      [0.5, 0.2],
      [0, 0.22],
    ]),
    lite ? 64 : 128,
     1,
  );
  const bottomCap = cast(new THREE.Mesh(capGeo, steel));
  bottomCap.position.y = CORE_Y - 0.99;
  const topCap = cast(new THREE.Mesh(capGeo, steel));
  topCap.rotation.x = Math.PI;
  topCap.position.y = CORE_Y + 0.99;
  rig.add(bottomCap, topCap);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 0.94, 1.98, lite ? 48 : 96, 1, true), lib.glass(0xe8f6ff, { thickness: 0.05, roughness: 0.04 }));
  glass.position.y = CORE_Y;
  rig.add(glass);
  const strut = new THREE.CylinderGeometry(0.03, 0.03, 1.98, 10);
  const struts = new THREE.InstancedMesh(strut, steel, 4);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    tmp.position.set(Math.cos(a) * 0.99, CORE_Y, Math.sin(a) * 0.99);
    tmp.rotation.set(0, 0, 0);
    tmp.updateMatrix();
    struts.setMatrixAt(k, tmp.matrix);
  }
  cast(struts);
  rig.add(struts);

  // Energy core (opaque, so it reads through the refractive containment).
  const coreMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 0.5 },
      uColor: { value: new THREE.Color(0x65ddf2) },
      uDeep: { value: new THREE.Color(0x3b2f8f) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uEnergy;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        vec3 p = position;
        float w = sin(p.y * 9.0 + uTime * 1.6) * sin(p.x * 7.0 - uTime * 1.1) * sin(p.z * 8.0 + uTime);
        p += normal * w * (0.02 + uEnergy * 0.03);
        vP = position;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uEnergy; uniform vec3 uColor; uniform vec3 uDeep;
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      ${NOISE_GLSL}
      void main(){
        float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
        float bands = fbm(vec2(atan(vP.z, vP.x) * 1.2 + uTime * 0.2, vP.y * 3.0 - uTime * 0.6));
        vec3 col = mix(uDeep, uColor, bands) * (0.3 + uEnergy * 0.55) + uColor * f * (0.7 + uEnergy * 0.8);
        gl_FragColor = vec4(col, 1.0);
        ${OUTPUT_GLSL}
      }`,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, lite ? 4 : 5), coreMat);
  core.position.y = CORE_Y;
  rig.add(core);
  const ringGeo = (r: number, w: number) =>
    lathe(profile([[r - w, -w * 0.5], [r, -w], [r + w, -w * 0.4], [r + w, w * 0.4], [r, w], [r - w, w * 0.5], [r - w, -w * 0.5]]), lite ? 96 : 160).rotateX(Math.PI / 2);
  const gimbals = [0.7, 0.8].map((r, i) => {
    const g = cast(new THREE.Mesh(ringGeo(r, 0.03), i ? goldPolished : steel), false);
    g.position.y = CORE_Y;
    g.rotation.x = i === 0 ? Math.PI / 2.2 : Math.PI / 1.6;
    rig.add(g);
    return g;
  });
  const coreGlow = glowSprite(0x65ddf2, 3.2, 0.3);
  coreGlow.position.y = CORE_Y;
  rig.add(coreGlow);

  /* ——— Bays: masted modules with machined housings and energy cells ——— */
  const n = initial.accents.length;
  const angles = Array.from({ length: n }, (_, i) => Math.PI / 2 + (i * Math.PI * 2) / n);
  const nodePos = angles.map((a, i) => new THREE.Vector3(Math.cos(a) * RING_R, 0.25 + (i % 2 ? 0.35 : -0.15), Math.sin(a) * RING_R));
  const collarGeo = new THREE.TorusGeometry(0.075, 0.018, 8, 24);
  const nodes = nodePos.map((p, i) => {
    const accent = new THREE.Color(initial.accents[i]);
    const g = new THREE.Group();
    g.position.copy(p);
    const [seg, pts] = HOUSINGS[i % HOUSINGS.length];
    const housing = lathe(profile([[0, -0.5], ...pts, [0, -0.16]]), seg,  1, Math.PI / seg).toNonIndexed();
    housing.computeVertexNormals();
    g.add(cast(new THREE.Mesh(housing, steel)));
    const trim = new THREE.Mesh(new THREE.TorusGeometry(pts[pts.length - 2][0] * 0.98, 0.012, 6, 48), goldPolished);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = pts[pts.length - 2][1];
    g.add(trim);
    const mat = new THREE.MeshPhysicalMaterial({
      color: accent.clone().multiplyScalar(0.35),
      metalness: 0.1,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      emissive: accent,
      emissiveIntensity: 0.4,
      flatShading: true,
      envMapIntensity: 1.6,
    });
    const body = new THREE.Group();
    body.position.y = 0.12;
    body.add(cast(new THREE.Mesh(cellGeometry(i), mat), false));
    g.add(body);
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.52, 64),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = DECK_Y - p.y + 0.08;
    g.add(pad);
    const mastH = p.y - DECK_Y - 0.5;
    const mast = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, mastH, 12), steel));
    mast.position.y = -0.5 - mastH / 2;
    g.add(mast);
    for (const f of [0.25, 0.7]) {
      const collar = new THREE.Mesh(collarGeo, gold);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = -0.5 - mastH * f;
      g.add(collar);
    }
    const glow = glowSprite(accent, 1.4, 0.15);
    glow.position.y = 0.12;
    g.add(glow);
    rig.add(g);
    return { g, body, mat, pad, glow, accent, level: new Spring(0.4) };
  });

  /* ——— Conduits: glowing core inside a glass sheath with steel collars ——— */
  const sheathMat = new THREE.MeshPhysicalMaterial({ color: 0x9fb4c8, metalness: 0, roughness: 0.15, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 1.4 });
  const collarCount = 6;
  const collars = new THREE.InstancedMesh(new THREE.TorusGeometry(0.062, 0.016, 8, 20), steel, nodePos.length * collarCount);
  const conduits = nodePos.map((p, i) => {
    const from = new THREE.Vector3(0, CORE_Y, 0);
    const dir = p.clone().sub(from).normalize();
    const start = from.clone().addScaledVector(dir, 1.02);
    const end = p.clone().addScaledVector(dir, -0.45);
    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, i % 2 ? 0.5 : -0.4, 0));
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    const mat = conduitMaterial(initial.accents[i]);
    rig.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.028, 8, false), mat));
    rig.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.055, 12, false), sheathMat));
    for (let k = 0; k < collarCount; k++) {
      const u = (k + 0.5) / collarCount;
      tmp.position.copy(curve.getPointAt(u));
      tmp.lookAt(tmp.position.clone().add(curve.getTangentAt(u)));
      tmp.updateMatrix();
      collars.setMatrixAt(i * collarCount + k, tmp.matrix);
    }
    return { mat, state: new Spring(0.2), phase: (i * 0.37) % 1 };
  });
  cast(collars, false);
  rig.add(collars);

  const links = initial.links.map(([a, b], k) => {
    const pa = nodePos[a];
    const pb = nodePos[b];
    const mid = pa.clone().add(pb).multiplyScalar(0.62).add(new THREE.Vector3(0, 1.15, 0));
    const curve = new THREE.QuadraticBezierCurve3(pa.clone().add(new THREE.Vector3(0, 0.35, 0)), mid, pb.clone().add(new THREE.Vector3(0, 0.35, 0)));
    const mat = conduitMaterial(0xc5a45e);
    mat.uniforms.uDensity.value = 1.6;
    rig.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 56, 0.014, 6, false), mat));
    return { a, b, mat, state: new Spring(0.05), phase: (k * 0.29) % 1 };
  });

  const motes = dustField(lite ? 50 : 110, { w: 9, h: 3.5, d: 9, y: 0.2 }, 0x9fe8ff, 1.3, { rise: 0.06, seed: 11 });
  scene.add(motes);

  const anchors = makeAnchors(n + 1);
  ctx.anchors = anchors;
  const world = new THREE.Vector3();
  const labelOffset = new THREE.Vector3();
  const look = new THREE.Vector3(0, -0.1, 0);

  let t = 0;
  const yaw = new Spring(0);
  let yawVel = 0;
  let follow = false;
  let lastActive: number | null | undefined;
  const energy = new Spring(0.5);
  const coreColor = new THREE.Color(0x65ddf2);
  const neutral = new THREE.Color(0x65ddf2);
  const camLift = new Spring(0);
  const parX = new Spring(0);
  const gim = [0, 0];

  return {
    update(dt, s, c) {
      const R = c.reduced;
      if (!R) t += dt;
      let busy = false;

      if (s.active !== lastActive) {
        lastActive = s.active;
        follow = s.active !== null;
      }
      const dx = c.drag.dx;
      c.drag.dx = 0;
      c.drag.dy = 0;
      if (dx !== 0) {
        yaw.snap(yaw.x + dx * 0.007);
        yawVel = R ? 0 : (dx * 0.007) / Math.max(dt, 1 / 120);
        follow = false;
        busy = true;
      } else if (!c.drag.active && !R && !follow) {
        yawVel *= Math.exp(-3.2 * dt);
        if (Math.abs(yawVel) > 0.01) busy = true;
        yaw.snap(yaw.x + (yawVel + (s.active === null ? 0.06 : 0)) * dt);
      }
      if (follow && s.active !== null) {
        const target = yaw.x + wrapAngle(angles[s.active] - Math.PI / 2 - yaw.x);
        if (R) yaw.snap(target);
        else yaw.step(target, 3.2, dt);
        if (!yaw.settled(target, 0.001)) busy = true;
      }
      rig.rotation.y = yaw.x;

      const related = new Set<number>();
      if (s.active !== null) {
        for (const [a, b] of s.links) {
          if (a === s.active) related.add(b);
          if (b === s.active) related.add(a);
        }
      }

      nodes.forEach((node, i) => {
        let target = 0.4;
        if (s.active !== null) target = i === s.active ? 1 : related.has(i) ? 0.55 : 0.1;
        if (s.hover === i && s.active !== i) target = Math.max(target, 0.75);
        const k = R ? node.level.snap(target) : node.level.step(target, 6, dt);
        if (!node.level.settled(target, 0.003)) busy = true;
        node.body.scale.setScalar(0.85 + k * 0.4);
        node.body.position.y = 0.12 + k * 0.12;
        node.body.rotation.y = R ? 0.4 : t * (0.2 + k * 0.5) + i;
        node.mat.emissiveIntensity = 0.06 + k * 0.95;
        (node.glow.material as THREE.SpriteMaterial).opacity = 0.03 + k * k * 0.45;
        (node.pad.material as THREE.MeshBasicMaterial).opacity = 0.1 + k * 0.55;

        const cd = conduits[i];
        const st = R ? cd.state.snap(k) : cd.state.step(k, 8, dt);
        cd.phase += dt * (0.12 + st * 0.9);
        cd.mat.uniforms.uPhase.value = cd.phase;
        cd.mat.uniforms.uState.value = st;
      });

      links.forEach((l) => {
        const lit = s.active !== null && (l.a === s.active || l.b === s.active);
        const target = lit ? 0.85 : s.active === null ? 0.14 : 0.02;
        const st = R ? l.state.snap(target) : l.state.step(target, 4, dt);
        if (!l.state.settled(target, 0.003)) busy = true;
        l.phase += dt * (0.1 + st * 0.6);
        l.mat.uniforms.uPhase.value = l.phase;
        l.mat.uniforms.uState.value = st;
      });

      const eTarget = s.active !== null ? 1 : 0.5;
      const e = R ? energy.snap(eTarget) : energy.step(eTarget, 3, dt);
      if (!energy.settled(eTarget, 0.003)) busy = true;
      coreColor.copy(s.active !== null ? nodes[s.active].accent : neutral);
      (coreMat.uniforms.uColor.value as THREE.Color).lerp(coreColor, R ? 1 : 1 - Math.exp(-3 * dt));
      coreMat.uniforms.uTime.value = t;
      coreMat.uniforms.uEnergy.value = e;
      coreLight.color.copy(coreMat.uniforms.uColor.value as THREE.Color);
      coreLight.intensity = 6 + e * 10;
      (coreGlow.material as THREE.SpriteMaterial).color.copy(coreLight.color);
      gim[0] += (R ? 0 : 0.2 + e * 0.5) * dt;
      gim[1] += (R ? 0 : 0.15 + e * 0.4) * dt;
      gimbals[0].rotation.z = gim[0];
      gimbals[1].rotation.y = gim[1];
      motes.material.uniforms.uTime.value = t;
      motes.material.uniforms.uPR.value = c.dpr;

      const dist = fitDistance(FOV, c.aspect, 10.6, 6.4);
      const lift = R ? 0 : THREE.MathUtils.clamp(c.scroll, -0.6, 0.6);
      if (R) camLift.snap(lift);
      else camLift.step(lift, 4, dt);
      const px = R ? 0 : c.pointer.inside ? c.pointer.x : 0;
      parX.step(px, 2.2, dt);
      if (!camLift.settled(lift, 0.002) || !parX.settled(px, 0.002)) busy = true;
      camera.position.set(parX.x * 0.6, 3.6 + camLift.x * 1.6, dist);
      camera.lookAt(look);
      camera.updateMatrixWorld();

      nodes.forEach((node, i) => {
        node.g.getWorldPosition(world);
        labelOffset.copy(world);
        labelOffset.y -= 0.78;
        projectTo(anchors[i], labelOffset, camera, c.width, c.height);
      });
      core.getWorldPosition(world);
      projectTo(anchors[n], world, camera, c.width, c.height, 1.1);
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

export default createTech;
