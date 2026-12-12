import {
  Spring,
  THREE,
  canvasTexture,
  disposeObject,
  dustField,
  fitDistance,
  fontFamily,
  glowSprite,
  glowTexture,
  makeAnchors,
  merge,
  prepareScene,
  renderStage,
  profile,
  projectTo,
  volumeMaterial,
} from "../kit";
import type { SceneFactory } from "../types";

export type VaultItem = {
  id: string;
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
const ACID = 0xd7ff3c;

const FOV = 30;
const ART_Y = 2.2;
const TOP = 1.3;

type Artifact = { root: THREE.Group; glow: THREE.MeshStandardMaterial[]; spin?: THREE.Object3D; flat?: boolean };
type Mats = { chrome: THREE.MeshPhysicalMaterial; accent: (c: THREE.Color) => THREE.MeshStandardMaterial };

/** Fallback cut gem for projects without a bespoke artifact. */
function gem(color: THREE.Color, m: Mats): Artifact {
  const geo = new THREE.LatheGeometry(profile([[0, -0.6], [0.6, 0.02], [0.62, 0.07], [0.36, 0.3], [0, 0.31]]), 16).toNonIndexed();
  geo.computeVertexNormals();
  const mat = m.accent(color);
  const root = new THREE.Group();
  root.add(new THREE.Mesh(geo, mat));
  return { root, glow: [mat] };
}

/** aiko-tarot — three fanned tarot cards with gilded borders and the moon sigil. */
function tarotCards(color: THREE.Color, glyph: string, display: string): Artifact {
  const hex = `#${color.getHexString()}`;
  const face = (k: number) =>
    canvasTexture(256, 416, (g) => {
      g.fillStyle = "#0c0f22";
      g.fillRect(0, 0, 256, 416);
      g.strokeStyle = "#e0b25a";
      g.lineWidth = 6;
      g.strokeRect(12, 12, 232, 392);
      g.lineWidth = 1.5;
      g.strokeRect(24, 24, 208, 368);
      for (let s = 0; s < 26; s++) {
        g.fillStyle = `rgba(255,240,200,${0.25 + ((s * 37) % 10) / 20})`;
        g.fillRect(30 + ((s * 71 + k * 19) % 196), 34 + ((s * 113 + k * 41) % 340), 2, 2);
      }
      g.fillStyle = hex;
      g.textAlign = "center";
      g.font = `400 120px ${display}`;
      g.fillText(k === 1 ? glyph : k === 0 ? "✦" : "☼", 128, 250);
      g.fillStyle = "#e0b25a";
      g.font = `600 22px ${display}`;
      g.fillText(["XVII", "XVIII", "XIX"][k], 128, 370);
    });
  const back = canvasTexture(128, 208, (g) => {
    g.fillStyle = "#151935";
    g.fillRect(0, 0, 128, 208);
    g.strokeStyle = "#e0b25a";
    g.lineWidth = 3;
    g.strokeRect(8, 8, 112, 192);
    g.beginPath();
    g.arc(64, 104, 34, 0, Math.PI * 2);
    g.stroke();
  });
  const backMat = new THREE.MeshStandardMaterial({ map: back, roughness: 0.5 });
  const edge = new THREE.MeshStandardMaterial({ color: 0xe0b25a, metalness: 1, roughness: 0.3 });
  const root = new THREE.Group();
  const glow: THREE.MeshStandardMaterial[] = [];
  [-0.38, 0, 0.38].forEach((a, k) => {
    const tex = face(k);
    const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.15 });
    glow.push(faceMat);
    const geo = new THREE.BoxGeometry(0.6, 0.98, 0.012).translate(0, 0.49, 0);
    const card = new THREE.Mesh(geo, [edge, edge, edge, edge, faceMat, backMat]);
    card.rotation.z = -a;
    card.position.set(0, -0.55, (1 - Math.abs(k - 1)) * 0.03 - k * 0.004);
    root.add(card);
  });
  return { root, glow, flat: true };
}

/** study-desk — an open study book with ruled pages and the 机 seal. */
function openBook(color: THREE.Color, glyph: string, display: string): Artifact {
  const hex = `#${color.getHexString()}`;
  const page = (left: boolean) =>
    canvasTexture(256, 320, (g) => {
      g.fillStyle = "#f2ede1";
      g.fillRect(0, 0, 256, 320);
      g.fillStyle = "rgba(40,50,60,0.35)";
      for (let y = 48; y < 300; y += 18) g.fillRect(28, y, 200 - ((y * 7) % 60), 3);
      if (left) {
        g.fillStyle = hex;
        g.font = `600 84px ${display}`;
        g.textAlign = "center";
        g.fillText(glyph, 128, 180);
      }
    });
  const pageGeo = (sign: number) => {
    const geo = new THREE.PlaneGeometry(0.62, 0.84, 16, 1);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.62 + 0.5; // 0..1 across the page
      p.setX(i, sign * u * 0.62);
      p.setZ(i, Math.sin(u * Math.PI) * 0.06 + u * 0.12);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const root = new THREE.Group();
  const lMat = new THREE.MeshStandardMaterial({ map: page(true), roughness: 0.85, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.02 });
  const rMat = new THREE.MeshStandardMaterial({ map: page(false), roughness: 0.85, side: THREE.DoubleSide });
  const left = new THREE.Mesh(pageGeo(-1), lMat);
  const right = new THREE.Mesh(pageGeo(1), rMat);
  const cover = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.35), roughness: 0.6 });
  const coverGeo = merge([
    new THREE.BoxGeometry(0.66, 0.9, 0.02).translate(-0.33, 0, 0).rotateY(0.18),
    new THREE.BoxGeometry(0.66, 0.9, 0.02).translate(0.33, 0, 0).rotateY(-0.18),
  ]);
  const covers = new THREE.Mesh(coverGeo, cover);
  covers.position.z = -0.03;
  const book = new THREE.Group();
  book.add(left, right, covers);
  book.rotation.x = -0.42;
  book.position.y = -0.05;
  root.add(book);
  return { root, glow: [lMat], flat: true };
}

/** pt-coach — a cast kettlebell with an accent load band. */
function kettlebell(color: THREE.Color, m: Mats): Artifact {
  const iron = new THREE.MeshStandardMaterial({ color: 0x1c1f24, metalness: 0.7, roughness: 0.42 });
  const band = m.accent(color);
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 48, 32).scale(1, 0.92, 1), iron);
  body.position.y = -0.18;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.06, 40), iron);
  base.position.y = -0.58;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.06, 14, 40, Math.PI), iron);
  handle.position.y = 0.3;
  const posts = merge([
    new THREE.CylinderGeometry(0.06, 0.075, 0.2, 14).translate(-0.27, 0.22, 0),
    new THREE.CylinderGeometry(0.06, 0.075, 0.2, 14).translate(0.27, 0.22, 0),
  ]);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.445, 0.018, 8, 80), band);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = -0.18;
  root.add(body, base, handle, new THREE.Mesh(posts, iron), stripe);
  return { root, glow: [band] };
}

/** trang-tran-hair — chrome shears, open, standing on their tips. */
function scissors(color: THREE.Color, m: Mats): Artifact {
  const blade = new THREE.Shape();
  blade.moveTo(0, 0);
  blade.quadraticCurveTo(0.07, 0.5, 0.012, 1.0);
  blade.lineTo(-0.012, 1.0);
  blade.quadraticCurveTo(-0.03, 0.4, -0.05, 0);
  blade.lineTo(0, 0);
  const bladeGeo = new THREE.ExtrudeGeometry(blade, { depth: 0.018, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 16 });
  bladeGeo.translate(0, -0.1, -0.009);
  const ringMat = m.accent(color);
  const root = new THREE.Group();
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    const b = new THREE.Mesh(bladeGeo, m.chrome);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.26, 10).translate(0, -0.23, 0), m.chrome);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 10, 36), ringMat);
    ring.position.set(s * 0.06, -0.46, 0);
    arm.add(b, shank, ring);
    arm.rotation.z = s * 0.24;
    arm.position.z = s * 0.014;
    root.add(arm);
  }
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.07, 18).rotateX(Math.PI / 2), m.chrome);
  root.add(screw);
  root.position.y = 0.06;
  return { root, glow: [ringMat], flat: true };
}

/** client-portfolios — a staircase of browser frames, one per client site. */
function frames(color: THREE.Color, m: Mats): Artifact {
  const hex = `#${color.getHexString()}`;
  const screen = (k: number) =>
    canvasTexture(320, 208, (g) => {
      g.fillStyle = "#0d1114";
      g.fillRect(0, 0, 320, 208);
      g.fillStyle = "#1d2328";
      g.fillRect(0, 0, 320, 22);
      ["#ff6a5a", "#ffc24a", "#5fd3a0"].forEach((c, i) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(14 + i * 14, 11, 4, 0, Math.PI * 2);
        g.fill();
      });
      g.fillStyle = hex;
      if (k === 0) {
        g.fillRect(20, 40, 180, 22);
        g.fillStyle = "rgba(255,255,255,0.4)";
        for (let y = 78; y < 190; y += 16) g.fillRect(20, y, 120 + ((y * 13) % 80), 6);
      } else if (k === 1) {
        for (let i = 0; i < 6; i++) g.fillRect(20 + (i % 3) * 98, 40 + Math.floor(i / 3) * 80, 86, 66);
      } else {
        g.beginPath();
        g.arc(160, 110, 56, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.45)";
        g.fillRect(60, 180, 200, 8);
      }
    });
  const root = new THREE.Group();
  const glow: THREE.MeshStandardMaterial[] = [];
  const frameGeo = new THREE.BoxGeometry(0.92, 0.62, 0.035);
  for (let k = 0; k < 3; k++) {
    const tex = screen(k);
    const scr = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.4, roughness: 0.3 });
    glow.push(scr);
    const panel = new THREE.Group();
    panel.add(new THREE.Mesh(frameGeo, m.chrome));
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.56), scr);
    s.position.z = 0.019;
    panel.add(s);
    panel.position.set((k - 1) * 0.2, (1 - k) * 0.32 - 0.02, (k - 1) * -0.22);
    root.add(panel);
  }
  return { root, glow, flat: true };
}

/** aura-player — a vinyl record with a chrome tonearm. */
function vinyl(color: THREE.Color, m: Mats, glyph: string, display: string): Artifact {
  const hex = `#${color.getHexString()}`;
  const grooves = canvasTexture(512, 512, (g) => {
    g.fillStyle = "#050506";
    g.fillRect(0, 0, 512, 512);
    for (let r = 250; r > 96; r -= 2.2) {
      g.strokeStyle = `rgba(255,255,255,${0.04 + ((r * 7) % 5) * 0.012})`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(256, 256, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = hex;
    g.beginPath();
    g.arc(256, 256, 86, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#0b0b0c";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `600 64px ${display}`;
    g.fillText(glyph, 256, 252);
    g.beginPath();
    g.arc(256, 256, 7, 0, Math.PI * 2);
    g.fill();
  });
  const top = new THREE.MeshStandardMaterial({ map: grooves, roughness: 0.28, metalness: 0.2, emissive: 0xffffff, emissiveMap: grooves, emissiveIntensity: 0.05 });
  const rim = new THREE.MeshStandardMaterial({ color: 0x080809, roughness: 0.3 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.016, 96), [rim, top, top]);
  const record = new THREE.Group();
  record.add(disc);
  const deck = new THREE.Group();
  deck.add(record);
  const armBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 24), m.chrome);
  armBase.position.set(0.62, 0.04, -0.52);
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.62, 0.1, -0.52),
    new THREE.Vector3(0.6, 0.11, -0.1),
    new THREE.Vector3(0.38, 0.06, 0.24),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 24, 0.014, 8), m.chrome);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.12), m.accent(color));
  head.position.set(0.36, 0.04, 0.27);
  head.rotation.y = 0.6;
  deck.add(armBase, arm, head);
  deck.rotation.x = 1.05;
  deck.position.y = 0.05;
  const root = new THREE.Group();
  root.add(deck);
  return { root, glow: [top, head.material as THREE.MeshStandardMaterial], spin: record, flat: true };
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

  /* ——— Light: hard gallery spot from above, chrome rim and an acid slit light ——— */
  scene.add(new THREE.HemisphereLight(0xb8c0cc, 0x141414, 0.32));
  const spot = new THREE.SpotLight(0xfff2de, 120, 16, 0.36, 0.45, 2);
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
    [-3.4, 0xc9dcff, 20],
    [3.4, ACID, 9],
  ] as const) {
    const rim = new THREE.SpotLight(c, k, 12, 0.6, 0.9, 2);
    rim.position.set(x, 2.6, -2.2);
    rim.target.position.set(0, 1.4, 0);
    scene.add(rim, rim.target);
  }
  const coreLight = new THREE.PointLight(0xffffff, 0, 3.2, 2);
  coreLight.position.set(0, ART_Y, 0.6);
  scene.add(coreLight);

  const concrete = lib.get("concrete");
  const cast = <T extends THREE.Mesh>(m: T) => {
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    return m;
  };
  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xe4e9f0,
    metalness: 1,
    roughness: 0.1,
    clearcoat: lite ? 0 : 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.8,
  });
  const mats: Mats = {
    chrome,
    accent: (c) =>
      new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.6), emissive: c, emissiveIntensity: 0.2, metalness: 0.3, roughness: 0.3 }),
  };

  /* ——— Floor: raw concrete slab fading into the hall ——— */
  const floorMat = lib.own("concrete");
  floorMat.transparent = true;
  floorMat.depthWrite = false;
  const floorGeo = new THREE.CircleGeometry(5.4, 72).rotateX(-Math.PI / 2);
  const fuv = floorGeo.attributes.uv as THREE.BufferAttribute;
  floorGeo.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(fuv.array), 2));
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 3, fuv.getY(i) * 3);
  const fade = glowTexture().clone();
  fade.channel = 1;
  fade.userData.shared = false;
  floorMat.alphaMap = fade;
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = shadows;
  scene.add(floor);

  /* ——— Plinth: cantilevered concrete blocks with a chrome index plate ——— */
  const plinth = new THREE.Group();
  scene.add(plinth);
  const lower = cast(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.46, 2.0), concrete));
  lower.position.set(-0.1, 0.23, 0);
  const upper = cast(new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.84, 1.55), concrete));
  upper.position.set(0.14, 0.46 + 0.42, 0.05);
  plinth.add(lower, upper);
  const plate = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.04, lite ? 48 : 96), chrome));
  plate.position.set(0, TOP + 0.02, 0);
  plinth.add(plate);
  // Index ticks: one notch per featured artifact; the plate turns to the focused one.
  const notch = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 0.012, 0.14), new THREE.MeshBasicMaterial({ color: ACID, toneMapped: false }), initial.items.length);
  initial.items.forEach((_, i) => {
    const a = (i / initial.items.length) * Math.PI * 2;
    notch.setMatrixAt(i, new THREE.Matrix4().makeRotationY(-a).setPosition(Math.sin(a) * 0.62, 0.026, Math.cos(a) * 0.62));
  });
  plate.add(notch);

  /* ——— Backdrop: two brutal slabs, a lintel beam and an acid light slit ——— */
  const slabL = cast(new THREE.Mesh(new THREE.BoxGeometry(1.7, 5.6, 0.5), concrete));
  slabL.position.set(-2.15, 2.8, -2.6);
  const slabR = cast(new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.1, 0.5), concrete));
  slabR.position.set(1.75, 2.05, -3.1);
  const lintel = cast(new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 0.7), concrete));
  lintel.position.set(0.5, 4.75, -2.85);
  scene.add(slabL, slabR, lintel);
  const slitMat = new THREE.MeshBasicMaterial({ color: ACID, toneMapped: false, transparent: true, opacity: 0.85 });
  const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 4.5), slitMat);
  slit.position.set(-1.12, 2.45, -2.7);
  scene.add(slit, glowSprite(ACID, 1.1, 0.2).translateX(-1.12).translateY(0.5).translateZ(-2.65));

  await env.yieldFrame();

  /* ——— Artifacts: a bespoke object per featured project ——— */
  const holder = new THREE.Group();
  holder.position.y = ART_Y;
  holder.scale.setScalar(1.3);
  scene.add(holder);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.012, 8, lite ? 96 : 160), chrome);
  halo.position.y = ART_Y;
  scene.add(halo);

  const artifacts = initial.items.map((item, i) => {
    const color = new THREE.Color(ACCENT[item.accent]);
    const built =
      item.id === "aiko-tarot"
        ? tarotCards(color, item.glyph, display)
        : item.id === "study-desk"
          ? openBook(color, item.glyph, display)
          : item.id === "pt-coach"
            ? kettlebell(color, mats)
            : item.id === "trang-tran-hair"
              ? scissors(color, mats)
              : item.id === "client-portfolios"
                ? frames(color, mats)
                : item.id === "aura-player"
                  ? vinyl(color, mats, item.glyph, display)
                  : gem(color, mats);
    built.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = shadows;
        o.receiveShadow = false;
      }
    });
    const g = new THREE.Group();
    g.add(built.root, glowSprite(color, 1.8, 0.14));
    g.visible = i === initial.focus;
    holder.add(g);
    return { g, ...built, vis: new Spring(i === initial.focus ? 1 : 0), color };
  });

  /* ——— Tech band: the project's real stack runs around the plate (the title lives in the DOM) ——— */
  const bandCanvas = document.createElement("canvas");
  bandCanvas.width = 2048;
  bandCanvas.height = 64;
  const bandTex = new THREE.CanvasTexture(bandCanvas);
  bandTex.colorSpace = THREE.SRGBColorSpace;
  bandTex.wrapS = THREE.RepeatWrapping;
  bandTex.anisotropy = 8;
  const techBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.18, 0.07, 128, 1, true),
    new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  techBand.position.y = TOP + 0.16;
  scene.add(techBand);

  const paintLabels = (i: number) => {
    const item = initial.items[i];
    const hex = `#${new THREE.Color(ACCENT[item.accent]).getHexString()}`;
    const b = bandCanvas.getContext("2d")!;
    b.clearRect(0, 0, 2048, 64);
    b.font = `500 28px ${mono}`;
    b.fillStyle = hex;
    b.textBaseline = "middle";
    const text = `${item.tech.join("  ■  ").toUpperCase()}  ■  `;
    let x = 0;
    while (x < 2048) {
      b.fillText(text, x, 33);
      x += b.measureText(text).width;
    }
    bandTex.needsUpdate = true;
  };
  paintLabels(initial.focus);
  let painted = initial.focus;

  /* ——— Volumetric cone of the gallery spot (no bloom) ——— */
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 1.5, 6.3, 40, 1, true), volumeMaterial(0xfff0d8, 0.07));
  cone.geometry.translate(0, -3.15, 0);
  cone.position.set(0.3, 7.6, 1.4);
  cone.lookAt(0, TOP, 0);
  cone.rotateX(-Math.PI / 2);
  scene.add(cone);
  const coneMat = cone.material as THREE.ShaderMaterial;

  const motes = dustField(lite ? 30 : 60, { w: 2.2, h: 4.2, d: 2.2, y: 3.6 }, 0xfff0d8, 1.2, { rise: 0.04, seed: 5 });
  scene.add(motes);

  if (!shadows) {
    scene.add(lib.contactShadow(scene, [plinth], { size: 4.4, height: 1.2, darkness: 1.4, blur: 3 }));
  }

  const anchors = makeAnchors(1);
  ctx.anchors = anchors;
  const world = new THREE.Vector3();

  let t = 0;
  let yaw = 0;
  let yawVel = 0;
  const open = new Spring(initial.open ? 1 : 0);
  const plateA = new Spring(0);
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
      const cur = artifacts[s.focus];
      if (cur) coreLight.color.copy(cur.color);

      const pT = (s.focus / Math.max(1, s.items.length)) * Math.PI * 2;
      plate.rotation.y = R ? plateA.snap(pT) : plateA.step(pT, 3.5, dt);
      if (!plateA.settled(pT, 0.001)) busy = true;

      const dx = c.drag.dx;
      c.drag.dx = 0;
      c.drag.dy = 0;
      // Flat artifacts (cards, book, frames, record) sway to stay legible; volumes turn fully.
      const flat = !!cur?.flat;
      if (dx) {
        yaw += dx * 0.01;
        yawVel = R ? 0 : (dx * 0.01) / Math.max(dt, 1 / 120);
        busy = true;
      } else if (!c.drag.active && !R) {
        yawVel *= Math.exp(-2.5 * dt);
        if (Math.abs(yawVel) > 0.01) busy = true;
        if (flat) {
          const home = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2 + Math.sin(t * 0.35) * 0.45;
          yaw += yawVel * dt + (home - yaw) * Math.min(1, dt * 0.9);
        } else yaw += (yawVel + 0.22) * dt;
      }
      holder.rotation.y = yaw;
      artifacts.forEach((a) => {
        a.root.rotation.x = R || a.flat ? 0 : Math.sin(t * 0.4) * 0.08;
        if (a.spin && !R) a.spin.rotation.y = t * 0.9;
      });
      halo.rotation.set(Math.PI / 2 + (R ? 0.3 : 0.3 + Math.sin(t * 0.3) * 0.08), R ? 0 : t * 0.2, 0);
      techBand.rotation.y = R ? 0 : -t * 0.08;

      const o = R ? open.snap(s.open ? 1 : 0) : open.step(s.open ? 1 : 0, 4, dt);
      if (!open.settled(s.open ? 1 : 0, 0.002)) busy = true;
      coneMat.uniforms.uGain.value = 0.05 + o * 0.05;
      coneMat.uniforms.uTime.value = t;
      spot.intensity = 95 + o * 45;
      coreLight.intensity = 0.6 + o * 1.8;
      slitMat.opacity = 0.6 + o * 0.4;
      artifacts.forEach((a) => a.glow.forEach((m) => (m.emissiveIntensity = (m.emissiveMap ? 0.12 : 0.18) + o * 0.22)));
      motes.material.uniforms.uTime.value = t;
      motes.material.uniforms.uPR.value = c.dpr;

      const px = R || !c.pointer.inside ? 0 : c.pointer.x;
      parX.step(px, 2, dt);
      if (!parX.settled(px, 0.002)) busy = true;
      const dist = fitDistance(FOV, c.aspect, 5.2, 5.8);
      camera.position.set(parX.x * 0.5, 2.85, dist);
      camera.lookAt(0, 2.25, 0);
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
