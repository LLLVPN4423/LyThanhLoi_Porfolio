import {
  Spring,
  THREE,
  disposeObject,
  dustField,
  fitDistance,
  flutedColumn,
  fontFamily,
  glowSprite,
  glowTexture,
  lathe,
  makeAnchors,
  merge,
  organicTube,
  prepareScene,
  renderStage,
  profile,
  projectTo,
  volumeMaterial,
} from "../kit";
import type { SceneFactory } from "../types";

export type VaultItem = {
  name: string;
  glyph: string;
  accent: "cyan" | "violet" | "amber" | "emerald";
  tech: string[];
};

export type VaultState = { focus: number; items: VaultItem[]; open: boolean };

const ACCENT: Record<VaultItem["accent"], number> = {
  cyan: 0x65ddf2,
  violet: 0x9b8beb,
  amber: 0xe0b25a,
  emerald: 0x5fd3a0,
};

const FOV = 30;
const ART_Y = 2.2;
const TOP = 1.3;
const COLLAR_Y = 1.66;

/** Gem cuts as faceted lathe profiles (flat-shaded): brilliant, emerald, trillion, rose, cushion, obelisk. */
function gemGeometry(i: number): THREE.BufferGeometry {
  const cuts: [number, [number, number][]][] = [
    [16, [[0, -0.6], [0.6, 0.02], [0.62, 0.07], [0.36, 0.3], [0, 0.31]]],
    [8, [[0, -0.42], [0.3, -0.38], [0.5, -0.2], [0.56, 0], [0.56, 0.12], [0.42, 0.32], [0, 0.34]]],
    [6, [[0, -0.72], [0.54, 0], [0.32, 0.38], [0, 0.44]]],
    [12, [[0, -0.12], [0.6, -0.08], [0.62, 0], [0.5, 0.3], [0.28, 0.48], [0, 0.55]]],
    [10, [[0, -0.5], [0.36, -0.34], [0.58, -0.04], [0.58, 0.06], [0.44, 0.3], [0, 0.4]]],
    [6, [[0, -0.8], [0.26, -0.5], [0.3, 0.42], [0, 0.82]]],
  ];
  const [seg, pts] = cuts[i % cuts.length];
  const geo = new THREE.LatheGeometry(profile(pts), seg, Math.PI / seg).toNonIndexed();
  geo.computeVertexNormals();
  // Opaque stand-in for internal refraction: each facet (quad) gets its own depth
  // value so the cut reads as dark windows and bright fire instead of one flat body.
  const nrm = geo.getAttribute("normal");
  const count = geo.getAttribute("position").count;
  const col = new Float32Array(count * 3);
  for (let t = 0; t < count / 3; t++) {
    const facet = Math.floor(t / 2);
    const h = Math.abs(Math.sin(facet * 91.7 + i * 13.3) * 43758.5453) % 1;
    const down = Math.max(0, -nrm.getY(t * 3));
    const v = 0.22 + h * h * 1.1 + down * 0.35;
    for (let k = 0; k < 3; k++) col.set([v, v, v], (t * 3 + k) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

function gearShape(rIn: number, rOut: number, teeth: number, h: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const da = (Math.PI * 2) / teeth;
    const pts: [number, number][] = [
      [rOut, a0],
      [rOut + h, a0 + da * 0.12],
      [rOut + h, a0 + da * 0.45],
      [rOut, a0 + da * 0.57],
    ];
    pts.forEach(([r, a], k) => (i === 0 && k === 0 ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r)));
  }
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

const createVault: SceneFactory<VaultState> = async (env, ctx, initial) => {
  const { lib } = env;
  const lite = ctx.lite;
  const shadows = env.tier !== "low";
  await document.fonts?.ready;
  const display = fontFamily("--font-space-grotesk", "sans-serif");
  const mono = fontFamily("--font-ibm-plex-mono", "monospace");

  const scene = new THREE.Scene();
  scene.environment = lib.studio();
  scene.environmentIntensity = 1.1;
  const camera = new THREE.PerspectiveCamera(FOV, ctx.aspect, 0.1, 60);

  /* ——— Light: museum spot from above, two cool rims sculpting the column ——— */
  scene.add(new THREE.HemisphereLight(0x8a98b4, 0x120d08, 0.3));
  const spot = new THREE.SpotLight(0xffe7c4, 120, 16, 0.36, 0.55, 2);
  spot.position.set(0.3, 7.6, 1.4);
  spot.target.position.set(0, TOP, 0);
  if (shadows) {
    spot.castShadow = true;
    spot.shadow.mapSize.setScalar(env.tier === "high" ? 1024 : 512);
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.02;
    spot.shadow.radius = 4;
    spot.shadow.camera.near = 3;
    spot.shadow.camera.far = 10;
  }
  scene.add(spot, spot.target);
  for (const [x, c, k] of [
    [-3.4, 0x8fd0ff, 22],
    [3.6, 0xa89cff, 16],
  ] as const) {
    const rim = new THREE.SpotLight(c, k, 12, 0.6, 0.9, 2);
    rim.position.set(x, 2.6, -2.6);
    rim.target.position.set(0, 1.2, 0);
    scene.add(rim, rim.target);
  }
  const coreLight = new THREE.PointLight(0xffffff, 0, 3.2, 2);
  coreLight.position.set(0, ART_Y, 0);
  scene.add(coreLight);

  const marble = lib.get("marble");
  const obsidian = lib.get("obsidian");
  const gold = lib.get("gold");
  const goldPolished = lib.get("goldPolished");
  const steel = lib.get("machined");
  const cast = <T extends THREE.Mesh>(m: T) => {
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    return m;
  };

  /* ——— Floor: polished black stone fading into the vault ——— */
  const floorMat = lib.own("obsidian");
  floorMat.transparent = true;
  floorMat.depthWrite = false;
  const floorGeo = new THREE.CircleGeometry(5, 72).rotateX(-Math.PI / 2);
  const fuv = floorGeo.attributes.uv as THREE.BufferAttribute;
  floorGeo.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(fuv.array), 2));
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 4, fuv.getY(i) * 4);
  const fade = glowTexture().clone();
  fade.channel = 1;
  fade.userData.shared = false;
  floorMat.alphaMap = fade;
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = shadows;
  scene.add(floor);

  /* ——— Pedestal: octagonal obsidian steps → fluted marble drum → bronze capital ——— */
  const pedestal = new THREE.Group();
  scene.add(pedestal);
  const steps = lathe(
    profile([
      [0, 0],
      [1.62, 0],
      [1.62, 0.1],
      [1.54, 0.12],
      [1.54, 0.2],
      [1.4, 0.22],
      [1.4, 0.3],
      [1.3, 0.32],
      [0, 0.32],
    ]),
    8,
     1,
    Math.PI / 8,
  ).toNonIndexed();
  steps.computeVertexNormals();
  pedestal.add(cast(new THREE.Mesh(steps, obsidian)));
  const base = lathe(
    profile([
      [1.22, 0.32],
      [1.24, 0.36],
      [1.2, 0.42],
      [1.12, 0.44],
      [1.08, 0.47],
      [1.06, 0.5],
    ]),
    lite ? 64 : 128,
     1,
  );
  pedestal.add(cast(new THREE.Mesh(base, marble)));
  const drumH = 0.56;
  const drum = flutedColumn(1.04, drumH, lite ? 16 : 24, 0.05);
  drum.translate(0, 0.5 + drumH / 2, 0);
  pedestal.add(cast(new THREE.Mesh(drum, marble)));
  const cap = lathe(
    profile([
      [0.97, 1.06],
      [1.04, 1.08],
      [1.1, 1.12],
      [1.2, 1.15],
      [1.24, 1.2],
      [1.24, 1.26],
      [1.2, TOP],
      [0, TOP],
    ]),
    lite ? 64 : 128,
     1,
  );
  pedestal.add(cast(new THREE.Mesh(cap, lib.get("bronze"))));
  for (const [r, y] of [
    [1.07, 0.5],
    [1.02, 1.07],
  ] as const) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 8, lite ? 96 : 160), goldPolished);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    pedestal.add(band);
  }

  // Selection gear: turns one division per artifact, like an index wheel.
  const gearGeo = new THREE.ExtrudeGeometry(gearShape(0.72, 0.9, 36, 0.06), {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 48,
  }).rotateX(-Math.PI / 2);
  const gear = cast(new THREE.Mesh(gearGeo, steel));
  gear.position.y = TOP + 0.01;
  pedestal.add(gear);
  const hub = cast(
    new THREE.Mesh(
      lathe(profile([[0, TOP + 0.02], [0.68, TOP + 0.02], [0.7, TOP + 0.06], [0.6, TOP + 0.1], [0.3, TOP + 0.12], [0, TOP + 0.12]]), lite ? 48 : 96),
      obsidian,
    ),
  );
  pedestal.add(hub);

  await env.yieldFrame();

  /* ——— Cradle: three gold arms carry a prong collar under the artifact ——— */
  const armGeos: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6;
    const dir = (r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const curve = new THREE.CatmullRomCurve3([dir(0.62, TOP + 0.08), dir(0.78, TOP + 0.22), dir(0.66, COLLAR_Y - 0.1), dir(0.44, COLLAR_Y)], false, "centripetal");
    armGeos.push(organicTube(curve, { segments: 28, radial: 10, radius: (t) => 0.05 - t * 0.024 }));
    const prong = new THREE.CatmullRomCurve3([dir(0.44, COLLAR_Y), dir(0.42, COLLAR_Y + 0.22), dir(0.28, COLLAR_Y + 0.42)], false, "centripetal");
    armGeos.push(organicTube(prong, { segments: 16, radial: 8, radius: (t) => 0.024 * (1 - t * 0.6) }));
  }
  const arms = cast(new THREE.Mesh(merge(armGeos), goldPolished));
  scene.add(arms);
  const collar = cast(new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.026, 10, 96), goldPolished));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = COLLAR_Y;
  scene.add(collar);

  /* ——— Vitrine: glass drum and dome with a gilded frame ——— */
  const VR = 1.16;
  const glassGeo = lathe(
    profile([
      [VR, TOP + 0.02],
      [VR, 2.95],
      [VR * 0.97, 3.08],
      [VR * 0.86, 3.22],
      [VR * 0.62, 3.34],
      [VR * 0.3, 3.4],
      [0, 3.42],
    ]),
    lite ? 48 : 96,
  );
  const glass = lib.glass(0xf4f8ff, { thickness: 0.06, roughness: 0.03, ior: 1.5 });
  const vitrine = new THREE.Mesh(glassGeo, glass);
  vitrine.renderOrder = 2;
  scene.add(vitrine);
  for (const y of [TOP + 0.03, 2.95]) {
    const ring = cast(new THREE.Mesh(new THREE.TorusGeometry(VR + 0.015, 0.022, 8, lite ? 96 : 160), gold));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    scene.add(ring);
  }
  const mullion = new THREE.CylinderGeometry(0.012, 0.012, 2.95 - TOP, 8);
  const mullions = new THREE.InstancedMesh(mullion, gold, 4);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const m = new THREE.Matrix4().makeTranslation(Math.cos(a) * (VR + 0.012), (TOP + 2.95) / 2, Math.sin(a) * (VR + 0.012));
    mullions.setMatrixAt(k, m);
  }
  scene.add(mullions);
  const finial = cast(new THREE.Mesh(lathe(profile([[0, 3.41], [0.09, 3.43], [0.05, 3.5], [0.07, 3.56], [0, 3.66]]), 32), goldPolished));
  scene.add(finial);

  /* ——— Apse behind: bevelled marble arch with a gold inner fillet ——— */
  const archShape = new THREE.Shape();
  archShape.absarc(0, 0, 3.25, 0, Math.PI, false);
  archShape.absarc(0, 0, 3.0, Math.PI, 0, true);
  archShape.closePath();
  const arch = new THREE.Mesh(
    new THREE.ExtrudeGeometry(archShape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2, curveSegments: 64 }),
    marble,
  );
  arch.position.set(0, 1.25, -2.6);
  scene.add(arch);
  const fillet = new THREE.Mesh(new THREE.TorusGeometry(2.99, 0.018, 8, 160, Math.PI), goldPolished);
  fillet.position.set(0, 1.25, -2.38);
  scene.add(fillet);

  await env.yieldFrame();

  /* ——— Artifacts: one cut gem per featured project ——— */
  const holder = new THREE.Group();
  holder.position.y = ART_Y;
  scene.add(holder);
  const artifacts = initial.items.map((item, i) => {
    const color = new THREE.Color(ACCENT[item.accent]);
    const mat = new THREE.MeshPhysicalMaterial({
      color: color.clone().multiplyScalar(0.42),
      vertexColors: true,
      metalness: 0.1,
      roughness: 0.02,
      ior: 2.2,
      specularIntensity: 1,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      iridescence: lite ? 0 : 0.35,
      iridescenceIOR: 1.6,
      emissive: color,
      emissiveIntensity: 0.07,
      envMapIntensity: 3.2,
      flatShading: true,
    });
    const mesh = cast(new THREE.Mesh(gemGeometry(i), mat));
    mesh.rotation.z = 0.12;
    const g = new THREE.Group();
    g.add(mesh, glowSprite(color, 1.6, 0.16));
    g.visible = i === initial.focus;
    holder.add(g);
    return { g, mesh, mat, vis: new Spring(i === initial.focus ? 1 : 0), color };
  });

  /* ——— Hologram label (real project data) and engraved tech band ——— */
  const holoCanvas = document.createElement("canvas");
  holoCanvas.width = 512;
  holoCanvas.height = 256;
  const holoTex = new THREE.CanvasTexture(holoCanvas);
  holoTex.colorSpace = THREE.SRGBColorSpace;
  const holo = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.05),
    new THREE.MeshBasicMaterial({ map: holoTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  holo.position.y = 4.05;
  holo.renderOrder = 3;
  scene.add(holo);

  const bandCanvas = document.createElement("canvas");
  bandCanvas.width = 2048;
  bandCanvas.height = 64;
  const bandTex = new THREE.CanvasTexture(bandCanvas);
  bandTex.colorSpace = THREE.SRGBColorSpace;
  bandTex.wrapS = THREE.RepeatWrapping;
  bandTex.anisotropy = 8;
  const techBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.255, 1.255, 0.08, 128, 1, true),
    new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  techBand.position.y = TOP - 0.065;
  scene.add(techBand);

  const paintLabels = (i: number) => {
    const item = initial.items[i];
    const hex = `#${new THREE.Color(ACCENT[item.accent]).getHexString()}`;
    const g = holoCanvas.getContext("2d")!;
    g.clearRect(0, 0, 512, 256);
    g.textAlign = "center";
    g.fillStyle = hex;
    g.font = `400 80px ${display}`;
    g.fillText(item.glyph, 256, 98);
    g.fillStyle = "#e8eef2";
    let size = 34;
    do {
      g.font = `500 ${size}px ${display}`;
      size -= 2;
    } while (size > 16 && g.measureText(item.name).width > 480);
    g.fillText(item.name, 256, 162, 496);
    g.fillStyle = hex;
    g.fillRect(196, 184, 120, 2);
    g.font = `500 18px ${mono}`;
    g.fillStyle = "#9aabba";
    g.fillText(`ARTIFACT ${String(i + 1).padStart(2, "0")} · FEATURED`, 256, 218);
    holoTex.needsUpdate = true;

    const b = bandCanvas.getContext("2d")!;
    b.clearRect(0, 0, 2048, 64);
    b.font = `500 30px ${mono}`;
    b.fillStyle = hex;
    b.textBaseline = "middle";
    const text = `${item.tech.join("  ·  ")}  ·  `;
    let x = 0;
    while (x < 2048) {
      b.fillText(text, x, 33);
      x += b.measureText(text).width;
    }
    bandTex.needsUpdate = true;
  };
  paintLabels(initial.focus);
  let painted = initial.focus;

  /* ——— Volumetric cone of the museum spot (no bloom) ——— */
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 1.5, 6.3, 40, 1, true), volumeMaterial(0xffe2b0, 0.07));
  cone.geometry.translate(0, -3.15, 0);
  cone.position.set(0.3, 7.6, 1.4);
  cone.lookAt(0, TOP, 0);
  cone.rotateX(-Math.PI / 2);
  scene.add(cone);
  const coneMat = cone.material as THREE.ShaderMaterial;

  const motes = dustField(lite ? 30 : 60, { w: 2.2, h: 4.2, d: 2.2, y: 3.6 }, 0xffe7c4, 1.2, { rise: 0.04, seed: 5 });
  scene.add(motes);

  if (!shadows) {
    scene.add(lib.contactShadow(scene, [pedestal], { size: 4.4, height: 1.2, darkness: 1.4, blur: 3 }));
  }

  const anchors = makeAnchors(1);
  ctx.anchors = anchors;
  const world = new THREE.Vector3();

  let t = 0;
  let yaw = 0;
  let yawVel = 0;
  const open = new Spring(initial.open ? 1 : 0);
  const gearA = new Spring(0);
  const parX = new Spring(0);

  return {
    update(dt, s, c) {
      const R = c.reduced;
      if (!R) t += dt;
      let busy = false;

      artifacts.forEach((a, i) => {
        const target = i === s.focus ? 1 : 0;
        const k = R ? a.vis.snap(target) : a.vis.step(target, 6, dt);
        if (!a.vis.settled(target, 0.003)) busy = true;
        a.g.visible = k > 0.01;
        a.g.scale.setScalar(Math.max(0.001, k));
        a.g.position.y = (1 - k) * -0.35;
      });
      if (s.focus !== painted && artifacts[s.focus].vis.x > 0.4) {
        paintLabels(s.focus);
        painted = s.focus;
      }
      const accent = artifacts[s.focus]?.color;
      if (accent) coreLight.color.copy(accent);

      const gT = -(s.focus / Math.max(1, s.items.length)) * Math.PI * 2;
      gear.rotation.y = R ? gearA.snap(gT) : gearA.step(gT, 3.5, dt);
      if (!gearA.settled(gT, 0.001)) busy = true;

      const dx = c.drag.dx;
      c.drag.dx = 0;
      c.drag.dy = 0;
      if (dx) {
        yaw += dx * 0.01;
        yawVel = R ? 0 : (dx * 0.01) / Math.max(dt, 1 / 120);
        busy = true;
      } else if (!c.drag.active && !R) {
        yawVel *= Math.exp(-2.5 * dt);
        if (Math.abs(yawVel) > 0.01) busy = true;
        yaw += (yawVel + 0.22) * dt;
      }
      holder.rotation.y = yaw;
      artifacts.forEach((a) => (a.mesh.rotation.x = R ? 0.2 : Math.sin(t * 0.4) * 0.12));
      techBand.rotation.y = R ? 0 : -t * 0.08;

      const o = R ? open.snap(s.open ? 1 : 0) : open.step(s.open ? 1 : 0, 4, dt);
      if (!open.settled(s.open ? 1 : 0, 0.002)) busy = true;
      coneMat.uniforms.uGain.value = 0.05 + o * 0.05;
      coneMat.uniforms.uTime.value = t;
      spot.intensity = 90 + o * 50;
      coreLight.intensity = 0.6 + o * 1.6;
      artifacts.forEach((a) => (a.mat.emissiveIntensity = 0.12 + o * 0.16));
      motes.material.uniforms.uTime.value = t;
      motes.material.uniforms.uPR.value = c.dpr;

      const px = R || !c.pointer.inside ? 0 : c.pointer.x;
      parX.step(px, 2, dt);
      if (!parX.settled(px, 0.002)) busy = true;
      const dist = fitDistance(FOV, c.aspect, 4.9, 5.6);
      camera.position.set(parX.x * 0.5, 2.95, dist);
      camera.lookAt(0, 2.15, 0);
      holo.quaternion.copy(camera.quaternion);
      camera.updateMatrixWorld();

      world.set(0, ART_Y, 0);
      projectTo(anchors[0], world, camera, c.width, c.height, 0.85);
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

export default createVault;
