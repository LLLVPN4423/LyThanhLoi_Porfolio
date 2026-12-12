import {
  THREE,
  NOISE_GLSL,
  OUTPUT_GLSL,
  Spring,
  UV_VERT,
  disposeObject,
  dustField,
  fitDistance,
  flutedColumn,
  glowSprite,
  glowTexture,
  lathe,
  makeAnchors,
  merge,
  prepareScene,
  profile,
  projectTo,
  renderStage,
  scaleUV,
} from "../kit";
import type { SceneFactory } from "../types";

/** `arrived` is false while the opening sequence covers the page: the camera waits inside the portal. */
export type GatewayState = { armed: boolean; entered: boolean; arrived: boolean };

const BG = 0x06090f;
const FOV = 34;

/** Attic base: plinth torus · scotia · upper torus. */
const ATTIC: [number, number][] = [
  [0, 0],
  [0.56, 0],
  [0.58, 0.04],
  [0.57, 0.08],
  [0.53, 0.11],
  [0.48, 0.12],
  [0.46, 0.15],
  [0.48, 0.18],
  [0.5, 0.21],
  [0.48, 0.24],
  [0.44, 0.26],
  [0.41, 0.28],
  [0, 0.28],
];
/** Doric echinus under the abacus. */
const ECHINUS: [number, number][] = [
  [0, 0],
  [0.38, 0],
  [0.41, 0.03],
  [0.47, 0.1],
  [0.56, 0.18],
  [0.6, 0.23],
  [0.6, 0.26],
  [0, 0.26],
];

const createGateway: SceneFactory<GatewayState> = async (env, ctx) => {
  const { lib } = env;
  const lite = ctx.lite;
  const shadows = env.tier !== "low";
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(BG, 0.017);
  scene.environment = lib.studio();
  scene.environmentIntensity = 1.3;
  const camera = new THREE.PerspectiveCamera(FOV, ctx.aspect, 0.1, 220);

  const marble = lib.own("marble");
  marble.color.set(0xdcd8d0);
  const gold = lib.get("gold");
  const goldPolished = lib.get("goldPolished");
  const cast = <T extends THREE.Mesh>(m: T, receive = true) => {
    m.castShadow = shadows;
    m.receiveShadow = shadows && receive;
    return m;
  };

  /* ——— Light: high warm key with shadows, portal glow, violet rim behind ——— */
  scene.add(new THREE.HemisphereLight(0x8aa4c8, 0x06080c, 0.5));
  const key = new THREE.DirectionalLight(0xffe6c4, 2.0);
  key.position.set(-8, 12, 9);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.setScalar(env.tier === "high" ? 2048 : 1024);
    const sc = key.shadow.camera;
    sc.left = -8;
    sc.right = 8;
    sc.top = 12;
    sc.bottom = -4;
    sc.near = 4;
    sc.far = 40;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 4;
  }
  scene.add(key);

  /* ——— Floor: polished stone tiles fading into fog ——— */
  const tiles = lib.own("tiles");
  tiles.envMapIntensity = 1.3;
  const floor = new THREE.Mesh(scaleUV(new THREE.CircleGeometry(60, 96), 34, 34), tiles);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = shadows;
  scene.add(floor);

  const monument = new THREE.Group();
  scene.add(monument);
  const inlay = new THREE.MeshBasicMaterial({ color: 0xc5a45e, transparent: true, opacity: 0.28 });
  for (const r of [4.4, 6.1]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.03, 180), inlay);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    monument.add(ring);
  }

  /* ——— Dais: three moulded steps with gilded nosing ——— */
  const daisTop = 0.48;
  [3.9, 3.35, 2.85].forEach((r, i) => {
    const y0 = i * 0.16;
    const g = lathe(
      profile([
        [r + 0.05, y0],
        [r + 0.05, y0 + 0.12],
        [r + 0.02, y0 + 0.15],
        [r - 0.02, y0 + 0.16],
        [0, y0 + 0.16],
      ]),
      lite ? 72 : 128,
       1,
    );
    monument.add(cast(new THREE.Mesh(g, marble)));
    const nose = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.012, 6, lite ? 96 : 192), gold);
    nose.rotation.x = Math.PI / 2;
    nose.position.y = y0 + 0.145;
    monument.add(nose);
  });

  /* ——— Columns: plinth, Attic base, fluted shaft with entasis, echinus + abacus ——— */
  const colH = 5.5;
  const colR = 0.4;
  const colX = 2.55;
  const plinthGeo = new THREE.BoxGeometry(1.16, 0.22, 1.16);
  const baseGeo = lathe(profile(ATTIC), lite ? 48 : 64, 2);
  const shaftGeo = flutedColumn(colR, colH, 20, 0.05);
  const echinusGeo = lathe(profile(ECHINUS), lite ? 48 : 64, 2);
  const abacusGeo = new THREE.BoxGeometry(1.3, 0.2, 1.3);
  const astragalGeo = new THREE.TorusGeometry(colR * 0.95, 0.035, 10, 64);
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(sx * colX, daisTop, 0);
    const plinth = cast(new THREE.Mesh(plinthGeo, marble));
    plinth.position.y = 0.11;
    const base = cast(new THREE.Mesh(baseGeo, marble));
    base.position.y = 0.22;
    const shaft = cast(new THREE.Mesh(shaftGeo, marble));
    shaft.position.y = 0.5 + colH / 2;
    const astragal = new THREE.Mesh(astragalGeo, goldPolished);
    astragal.rotation.x = Math.PI / 2;
    astragal.position.y = 0.5 + colH - 0.04;
    const echinus = cast(new THREE.Mesh(echinusGeo, marble));
    echinus.position.y = 0.5 + colH;
    const abacus = cast(new THREE.Mesh(abacusGeo, marble));
    abacus.position.y = 0.5 + colH + 0.36;
    g.add(plinth, base, shaft, astragal, echinus, abacus);
    monument.add(g);
  }
  const springY = daisTop + 0.5 + colH + 0.46;

  await env.yieldFrame();

  /* ——— Arch: fifteen voussoirs, a raised keystone, coffered intrados ——— */
  const rOut = colX + 0.62;
  const rIn = colX - 0.5;
  const N = 15;
  const da = Math.PI / N;
  const gap = 0.006;
  const wedge = new THREE.Shape();
  wedge.absarc(0, 0, rOut, gap, da - gap, false);
  wedge.absarc(0, 0, rIn, da - gap, gap, true);
  wedge.closePath();
  const wedgeGeo = new THREE.ExtrudeGeometry(wedge, {
    depth: 1.1,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 8,
  }).translate(0, 0, -0.55);
  const voussoirs = new THREE.InstancedMesh(wedgeGeo, marble, N - 1);
  const tmp = new THREE.Object3D();
  let vi = 0;
  for (let k = 0; k < N; k++) {
    if (k === (N - 1) / 2) continue;
    tmp.position.set(0, springY, 0);
    tmp.rotation.set(0, 0, k * da);
    tmp.updateMatrix();
    voussoirs.setMatrixAt(vi++, tmp.matrix);
  }
  cast(voussoirs);
  monument.add(voussoirs);
  const keyShape = new THREE.Shape();
  const ka = da * 0.6;
  keyShape.moveTo(Math.cos(Math.PI / 2 + ka) * (rIn - 0.06), Math.sin(Math.PI / 2 + ka) * (rIn - 0.06));
  keyShape.lineTo(Math.cos(Math.PI / 2 - ka) * (rIn - 0.06), Math.sin(Math.PI / 2 - ka) * (rIn - 0.06));
  keyShape.lineTo(0.36, rOut + 0.22);
  keyShape.lineTo(-0.36, rOut + 0.22);
  keyShape.closePath();
  const keystone = cast(
    new THREE.Mesh(
      new THREE.ExtrudeGeometry(keyShape, { depth: 1.24, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2 }).translate(0, 0, -0.62),
      marble,
    ),
  );
  keystone.position.y = springY;
  monument.add(keystone);
  const crest = new THREE.Mesh(
    lathe(profile([[0, 0], [0.16, 0], [0.18, 0.03], [0.12, 0.07], [0.05, 0.09], [0, 0.12]]), 48).rotateX(Math.PI / 2),
    goldPolished,
  );
  crest.position.set(0, springY + rOut - 0.18, 0.66);
  monument.add(crest);
  for (const [r, w] of [
    [rIn - 0.005, 0.04],
    [rOut + 0.005, 0.026],
  ] as const) {
    const trim = new THREE.Mesh(new THREE.TorusGeometry(r, w, 10, lite ? 96 : 180, Math.PI), goldPolished);
    trim.position.set(0, springY, 0.58);
    monument.add(trim);
  }

  // Coffers: recessed frames with gold rosettes on the underside of the arch.
  const cofferFrame = merge([
    new THREE.BoxGeometry(0.4, 0.04, 0.06).translate(0, 0.19, 0),
    new THREE.BoxGeometry(0.4, 0.04, 0.06).translate(0, -0.19, 0),
    new THREE.BoxGeometry(0.04, 0.4, 0.06).translate(0.19, 0, 0),
    new THREE.BoxGeometry(0.04, 0.4, 0.06).translate(-0.19, 0, 0),
  ]);
  const CA = 9;
  const coffers = new THREE.InstancedMesh(cofferFrame, marble, CA * 2);
  const roses = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 12, 8).scale(1, 1, 0.45), goldPolished, CA * 2);
  for (let i = 0; i < CA; i++) {
    const a = ((i + 0.5) / CA) * Math.PI;
    for (const [k, z] of [-0.25, 0.25].entries()) {
      tmp.position.set(Math.cos(a) * (rIn - 0.02), springY + Math.sin(a) * (rIn - 0.02), z);
      tmp.lookAt(0, springY, z);
      tmp.updateMatrix();
      coffers.setMatrixAt(i * 2 + k, tmp.matrix);
      tmp.translateZ(0.02);
      tmp.updateMatrix();
      roses.setMatrixAt(i * 2 + k, tmp.matrix);
    }
  }
  monument.add(coffers, roses);

  /* ——— Veil and portal ——— */
  const veilW = rIn - 0.03;
  const veilShape = new THREE.Shape();
  veilShape.moveTo(-veilW, daisTop);
  veilShape.lineTo(veilW, daisTop);
  veilShape.lineTo(veilW, springY);
  veilShape.absarc(0, springY, veilW, 0, Math.PI, false);
  veilShape.lineTo(-veilW, daisTop);
  const veilMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 1 }, uHalfW: { value: veilW }, uColor: { value: new THREE.Color(0x5fd6ec) } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uPower; uniform vec3 uColor; uniform float uHalfW;
      varying vec3 vPos;
      ${NOISE_GLSL}
      void main(){
        float n = fbm(vec2(vPos.x * 1.6, vPos.y * 0.35 - uTime * 0.25));
        float floorGlow = 1.0 - smoothstep(0.5, 3.2, vPos.y);
        float side = 1.0 - smoothstep(0.2, 1.0, abs(vPos.x) / uHalfW);
        float a = (0.008 + 0.03 * n * n + floorGlow * 0.05) * side * uPower;
        gl_FragColor = vec4(uColor * a, 1.0);
        ${OUTPUT_GLSL}
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const veil = new THREE.Mesh(new THREE.ShapeGeometry(veilShape, 48), veilMat);
  veil.position.z = -0.02;
  monument.add(veil);

  const portalY = springY - 0.75;
  const portalR = 1.72;
  const portalMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 0.85 }, uA: { value: new THREE.Color(0x65ddf2) }, uB: { value: new THREE.Color(0x8f7fe6) } },
    vertexShader: UV_VERT,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uPower; uniform vec3 uA; uniform vec3 uB;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = uTime * 0.12 + r * 2.6;
        mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
        vec2 q = rot * p;
        float sw = fbm(q * 2.4 + vec2(0.0, -uTime * 0.35));
        float sw2 = fbm(q * 5.0 - vec2(uTime * 0.2, 0.0));
        vec3 col = mix(uB, uA, sw) * (0.14 + 0.85 * sw * sw2) * smoothstep(1.0, 0.1, r);
        float rim = smoothstep(0.86, 0.985, r) * (1.0 - smoothstep(0.985, 1.0, r));
        col += uA * rim * 0.9;
        col += vec3(1.0, 0.95, 0.86) * pow(max(1.0 - r, 0.0), 5.0) * 0.75;
        gl_FragColor = vec4(col * uPower, 1.0);
        ${OUTPUT_GLSL}
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const portal = new THREE.Mesh(new THREE.CircleGeometry(portalR, 96), portalMat);
  portal.position.set(0, portalY, 0.04);
  monument.add(portal);
  const frame = cast(
    new THREE.Mesh(
      lathe(
        profile([
          [portalR - 0.02, -0.04],
          [portalR + 0.06, -0.06],
          [portalR + 0.12, -0.02],
          [portalR + 0.13, 0.03],
          [portalR + 0.08, 0.07],
          [portalR, 0.05],
          [portalR - 0.02, -0.04],
        ]),
        lite ? 96 : 192,
      ).rotateX(Math.PI / 2),
      goldPolished,
    ),
    false,
  );
  frame.position.set(0, portalY, 0.08);
  monument.add(frame);

  // Armillary suspended in the portal: moulded rings with bead nodes.
  const armillary = new THREE.Group();
  armillary.position.set(0, portalY, 0.35);
  monument.add(armillary);
  const ringProfile = (r: number, w: number) =>
    lathe(profile([[r - w, -w * 0.6], [r, -w], [r + w * 0.8, 0], [r, w], [r - w, w * 0.6], [r - w, -w * 0.6]]), lite ? 96 : 160).rotateX(Math.PI / 2);
  const rings = [
    [1.95, 0.04],
    [1.72, 0.03],
    [1.5, 0.028],
  ].map(([r, w]) => {
    const m = cast(new THREE.Mesh(ringProfile(r, w), gold), false);
    armillary.add(m);
    return m;
  });
  rings[1].rotation.x = Math.PI / 2.4;
  rings[2].rotation.y = Math.PI / 2.6;
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.12, 0.024), goldPolished, 72);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    tmp.position.set(Math.cos(a) * 2.04, Math.sin(a) * 2.04, 0);
    tmp.rotation.set(0, 0, a - Math.PI / 2);
    tmp.scale.set(1, i % 6 === 0 ? 1.8 : 1, 1);
    tmp.updateMatrix();
    ticks.setMatrixAt(i, tmp.matrix);
  }
  rings[0].add(ticks);
  const nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 14, 10), goldPolished, 4);
  [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((a, i) => {
    tmp.position.set(Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0);
    tmp.rotation.set(0, 0, 0);
    tmp.scale.setScalar(1);
    tmp.updateMatrix();
    nodes.setMatrixAt(i, tmp.matrix);
  });
  rings[1].add(nodes);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 32, 16), new THREE.MeshBasicMaterial({ color: 0xfff4dc, fog: false }));
  armillary.add(orb, glowSprite(0x9fe8ff, 2.2, 0.4));

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x4fc6dc, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, daisTop + 0.01, 0.8);
  monument.add(pool);

  await env.yieldFrame();

  /* ——— Receding colonnade with moulded entablature ——— */
  const rows = lite ? 9 : 16;
  const cR = 0.34;
  const cH = 7.0;
  const cShaft = flutedColumn(cR, cH, 12, 0.05).translate(0, 0.24 + cH / 2, 0);
  const cBase = lathe(profile(ATTIC.map(([r, y]) => [r * 0.85, y * 0.85] as [number, number])), 24, 2);
  const cCap = lathe(profile(ECHINUS.map(([r, y]) => [r * 0.85, y * 0.85] as [number, number])), 24, 2).translate(0, 0.24 + cH, 0);
  const colonnade = [cShaft, cBase, cCap].map((g) => new THREE.InstancedMesh(g, marble, rows * 2));
  for (let i = 0; i < rows; i++) {
    for (const [k, side] of [
      [0, -1],
      [1, 1],
    ] as const) {
      tmp.position.set(side * 6.6, 0, -9 - i * 3.3);
      tmp.rotation.set(0, 0, 0);
      tmp.scale.setScalar(1);
      tmp.updateMatrix();
      colonnade.forEach((m) => m.setMatrixAt(i * 2 + k, tmp.matrix));
    }
  }
  colonnade.forEach((m) => scene.add(m));
  const cornice = new THREE.Shape();
  [
    [-0.5, 0],
    [0.5, 0],
    [0.5, 0.34],
    [0.56, 0.38],
    [0.62, 0.44],
    [0.66, 0.5],
    [-0.66, 0.5],
    [-0.62, 0.44],
    [-0.56, 0.38],
    [-0.5, 0.34],
  ].forEach(([x, y], i) => (i ? cornice.lineTo(x, y) : cornice.moveTo(x, y)));
  const beamLen = rows * 3.3;
  const beamGeo = new THREE.ExtrudeGeometry(cornice, { depth: beamLen, bevelEnabled: false }).translate(0, 0, -beamLen);
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(beamGeo, marble);
    beam.position.set(side * 6.6, 0.24 + cH + 0.22, -7.4);
    scene.add(beam);
  }

  /* ——— Celestial backdrop ——— */
  const sky = new THREE.Group();
  scene.add(sky);
  const haloMat = new THREE.MeshBasicMaterial({ color: 0x9b8beb, transparent: true, opacity: 0.16, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const halo = new THREE.Mesh(new THREE.RingGeometry(17, 17.1, 256), haloMat);
  halo.position.set(0, 10, -45);
  sky.add(halo);
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(8, 64, 32),
    new THREE.ShaderMaterial({
      uniforms: { uRim: { value: new THREE.Color(0x8f7fe6) }, uBase: { value: new THREE.Color(0x0b1020) } },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        ${NOISE_GLSL}
        uniform vec3 uRim; uniform vec3 uBase; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){
          float f = pow(1.0 - max(dot(vN, vV), 0.0), 3.0);
          float bands = fbm(vec2(vP.y * 0.9 + fbm(vP.xz * 0.3) * 1.5, vP.x * 0.08));
          float lit = smoothstep(-0.2, 0.8, dot(vN, normalize(vec3(-0.6, 0.4, 0.7))));
          vec3 surf = uBase * (0.6 + bands * 0.9) + vec3(0.1, 0.08, 0.16) * bands * lit;
          gl_FragColor = vec4(mix(surf, uRim, f) * (0.4 + f), 1.0);
          ${OUTPUT_GLSL}
        }`,
      fog: false,
    }),
  );
  planet.position.set(30, 30, -95);
  sky.add(planet);
  const starCount = lite ? 500 : 1100;
  const starPos = new Float32Array(starCount * 3);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < starCount; i++) {
    const u = rand() * Math.PI * 2;
    const v = rand() * 0.9 + 0.05;
    starPos[i * 3] = Math.cos(u) * Math.sin(v * Math.PI * 0.5) * 120;
    starPos[i * 3 + 1] = Math.cos(v * Math.PI * 0.5) * 96 + 5;
    starPos[i * 3 + 2] = -Math.abs(Math.sin(u)) * Math.sin(v * Math.PI * 0.5) * 120 - 20;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  sky.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdde6ff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false })));

  const dust = dustField(lite ? 90 : 200, { w: 12, h: 9, d: 10, y: 4.8, z: 1 }, 0xcfe6ff, 1.8);
  scene.add(dust);

  const portalLight = new THREE.PointLight(0x7fe3f5, 18, 16, 2);
  portalLight.position.set(0, portalY, 1.3);
  monument.add(portalLight);
  const rim = new THREE.PointLight(0xa597ff, 30, 24, 2);
  rim.position.set(0, 6, -4);
  monument.add(rim);

  const anchors = makeAnchors(1);
  ctx.anchors = anchors;
  const portalWorld = new THREE.Vector3();
  const look = new THREE.Vector3();
  let t = 0;
  const power = new Spring(0.85);
  const spin = new Spring(0.12);
  const enter = new Spring(0);
  const camX = new Spring(0);
  const camY = new Spring(0);
  const scrollS = new Spring(0);
  const arrive = new Spring(0);
  let primed = false;
  const ringA = [0, 0, 0];

  return {
    update(dt, s, c) {
      const R = c.reduced;
      if (!R) t += dt;
      const wide = c.width >= 900;
      let busy = false;

      const ta = s.arrived ? 1 : 0;
      if (!primed) {
        primed = true;
        arrive.snap(ta);
      }
      const ar = R ? arrive.snap(ta) : arrive.step(ta, 2.1, dt);
      const tp = s.entered ? 3 : s.armed ? 1.6 : 0.85 + (1 - ar) * 1.6;
      const p = R ? power.snap(tp) : power.step(tp, 4, dt);
      const ts = R ? 0 : s.armed || s.entered ? 0.85 : 0.12 + (1 - ar) * 0.6;
      const sp = R ? spin.snap(ts) : spin.step(ts, 3, dt);
      const te = s.entered ? 1 : 0;
      const en = R ? enter.snap(te) : enter.step(te, 3, dt);
      if (!power.settled(tp, 0.005) || !spin.settled(ts, 0.005) || !enter.settled(te, 0.002) || !arrive.settled(ta, 0.002)) busy = true;
      ringA[0] += sp * dt;
      ringA[1] += sp * 0.7 * dt;
      ringA[2] -= sp * 0.55 * dt;
      rings[0].rotation.z = ringA[0];
      rings[1].rotation.y = ringA[1];
      rings[2].rotation.x = ringA[2];
      portalMat.uniforms.uTime.value = t;
      portalMat.uniforms.uPower.value = p;
      veilMat.uniforms.uTime.value = t;
      veilMat.uniforms.uPower.value = 0.6 + p * 0.5;
      portalLight.intensity = 8 + p * 12;
      dust.material.uniforms.uTime.value = t;
      dust.material.uniforms.uPR.value = c.dpr;

      // Framing: the arch is the centred monument; editorial type is layered around it in the DOM.
      // Wide: hold a 13.8-unit-tall view, but pull back on squarer screens (4:3, 5:4) so the
      // arch keeps to the centre ~40% and the side columns of type stay clear of it.
      const d0 = wide || c.aspect > 1.6 ? fitDistance(FOV, c.aspect, 23.5, 13.8) : fitDistance(FOV, c.aspect, 9.4, 11.6);

      const px = R ? 0 : c.pointer.x;
      const py = R ? 0 : c.pointer.y;
      const sc = R ? 0 : THREE.MathUtils.clamp(c.scroll, 0, 1.2);
      camX.step(px, 2.2, dt);
      camY.step(py, 2.2, dt);
      if (R) scrollS.snap(sc);
      else scrollS.step(sc, 6, dt);
      if (!camX.settled(px, 0.002) || !camY.settled(py, 0.002) || !scrollS.settled(sc, 0.002)) busy = true;
      const push = scrollS.x * 0.3 + en * 0.55 + (1 - ar) * 0.42;
      camera.position.set(camX.x * 0.9, 2.6 + camY.x * 0.45 + push * 2.4, d0 * (1 - push));
      look.set(0, 4.9 + push * (portalY - 4.9) * 0.85, 0);
      camera.lookAt(look);
      camera.updateMatrixWorld();

      portal.getWorldPosition(portalWorld);
      projectTo(anchors[0], portalWorld, camera, c.width, c.height, portalR);
      return busy;
    },
    idleHz: 30,
    scrollLinked: true,
    render(r) {
      // Transparent clear: the realm's giant typography sits behind the architecture.
      // Fog still resolves to BG, which matches the section ground colour.
      renderStage(r, scene, camera, BG);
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

export default createGateway;
