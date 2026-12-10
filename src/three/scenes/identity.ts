import {
  Spring,
  THREE,
  disposeObject,
  fitDistance,
  fontFamily,
  glowSprite,
  lathe,
  makeAnchors,
  planarUV1,
  prepareScene,
  renderStage,
  profile,
  projectTo,
  reliefMaps,
  scaleUV,
} from "../kit";
import type { SceneFactory } from "../types";

export type IdentityState = {
  /** Open principle seal (0-based) or null. */
  active: number | null;
  /** Identity inscription unsealed. */
  open: boolean;
  monogram: string;
  count: number;
};

const FOV = 30;
const PLAQUE_R = 2.5;
const TYMPAN_R = 1.82;
const TEETH = 120;
const RETE_STEP = (Math.PI * 2) / 48;

/* ——— 2D shape helpers ——— */

function annulus(r0: number, r1: number, cx = 0, cy = 0, a0 = 0, a1 = Math.PI * 2) {
  const s = new THREE.Shape();
  const full = a1 - a0 >= Math.PI * 2 - 1e-4;
  if (full) {
    s.absarc(cx, cy, r1, 0, Math.PI * 2, false);
    const h = new THREE.Path();
    h.absarc(cx, cy, r0, 0, Math.PI * 2, true);
    s.holes.push(h);
  } else {
    s.absarc(cx, cy, r1, a0, a1, false);
    s.absarc(cx, cy, r0, a1, a0, true);
    s.closePath();
  }
  return s;
}

/** Tapering curved blade along a quadratic bezier: the rete's flame-shaped star pointers. */
function blade(p0: THREE.Vector2, c: THREE.Vector2, p1: THREE.Vector2, w0: number) {
  const curve = new THREE.QuadraticBezierCurve(p0, c, p1);
  const n = 28;
  const left: THREE.Vector2[] = [];
  const right: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const w = w0 * Math.pow(1 - t, 0.8) * (1 + 0.6 * Math.sin(t * Math.PI) ** 2);
    left.push(new THREE.Vector2(p.x - tan.y * w, p.y + tan.x * w));
    right.push(new THREE.Vector2(p.x + tan.y * w, p.y - tan.x * w));
  }
  return new THREE.Shape([...left, ...right.reverse()]);
}

/** Rectilinear serif capitals — enough for a monogram without shipping a font. */
function letterShapes(ch: string, x0: number, w: number, h: number): THREE.Shape[] {
  const s = w * 0.3;
  const sf = s * 0.45;
  const rect = (x: number, y: number, rw: number, rh: number) =>
    new THREE.Shape([new THREE.Vector2(x, y), new THREE.Vector2(x + rw, y), new THREE.Vector2(x + rw, y + rh), new THREE.Vector2(x, y + rh)]);
  const y0 = -h / 2;
  const mid = x0 + w / 2;
  switch (ch) {
    case "L":
      return [
        rect(x0 + w * 0.12, y0, s, h),
        rect(x0 + w * 0.12, y0, w * 0.88, s * 0.9),
        rect(x0, y0 + h - sf, s + w * 0.24, sf),
        rect(x0 + w - sf * 0.8, y0, sf * 0.8, s * 1.5),
      ];
    case "T":
      return [
        rect(mid - s / 2, y0, s, h),
        rect(x0, y0 + h - s * 0.9, w, s * 0.9),
        rect(mid - s / 2 - w * 0.14, y0, s + w * 0.28, sf),
        rect(x0, y0 + h - s * 1.5, sf * 0.8, s * 1.5),
        rect(x0 + w - sf * 0.8, y0 + h - s * 1.5, sf * 0.8, s * 1.5),
      ];
    case "H":
      return [rect(x0 + w * 0.06, y0, s, h), rect(x0 + w * 0.94 - s, y0, s, h), rect(x0 + w * 0.06, -s * 0.45, w * 0.88, s * 0.9)];
    default:
      return [rect(mid - s / 2, y0, s, h), rect(mid - w * 0.3, y0, w * 0.6, sf), rect(mid - w * 0.3, y0 + h - sf, w * 0.6, sf)];
  }
}

/* ——— Engraving: one drawing routine, two passes (height → relief maps, albedo → colour) ——— */

function drawTympan(g: CanvasRenderingContext2D, S: number, pass: "height" | "albedo", serif: string, mono: string) {
  const c = S / 2;
  const R = c * 0.995;
  const ink = pass === "height" ? "#3a3a3a" : "#1e150b";
  const raised = pass === "height" ? "#ececec" : "#c9a35c";
  if (pass === "height") {
    g.fillStyle = "#9c9c9c";
    g.fillRect(0, 0, S, S);
  } else {
    const grd = g.createRadialGradient(c, c * 0.8, 0, c, c, R);
    grd.addColorStop(0, "#7a5832");
    grd.addColorStop(0.65, "#5e4224");
    grd.addColorStop(1, "#3b2915");
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    // Verdigris settles toward the rim.
    const pat = g.createRadialGradient(c, c, R * 0.55, c, c, R);
    pat.addColorStop(0, "rgba(60,96,80,0)");
    pat.addColorStop(1, "rgba(60,96,80,0.22)");
    g.fillStyle = pat;
    g.fillRect(0, 0, S, S);
  }
  g.save();
  g.translate(c, c);
  g.lineCap = "round";
  const lw = S / 1024;
  const circle = (r: number, w: number, col = ink, cy = 0) => {
    g.strokeStyle = col;
    g.lineWidth = w * lw;
    g.beginPath();
    g.arc(0, cy, r * R, 0, Math.PI * 2);
    g.stroke();
  };

  // Degree scale: 1° / 5° / 10° ticks between two rules.
  circle(0.975, 3);
  circle(0.905, 3);
  circle(0.885, 1.6);
  for (let d = 0; d < 360; d++) {
    const a = (d / 360) * Math.PI * 2;
    const len = d % 10 === 0 ? 0.07 : d % 5 === 0 ? 0.05 : 0.028;
    g.strokeStyle = ink;
    g.lineWidth = (d % 10 === 0 ? 2.6 : 1.5) * lw;
    g.beginPath();
    g.moveTo(Math.cos(a) * 0.975 * R, Math.sin(a) * 0.975 * R);
    g.lineTo(Math.cos(a) * (0.975 - len) * R, Math.sin(a) * (0.975 - len) * R);
    g.stroke();
  }

  // Hour numerals I–XII in a raised band.
  const romans = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  g.fillStyle = raised;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `600 ${Math.round(S * 0.042)}px ${serif}`;
  romans.forEach((t, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    g.save();
    g.rotate(a + Math.PI / 2);
    g.fillText(t, 0, -0.835 * R);
    g.restore();
  });
  circle(0.785, 2.4);

  // Almucantars: projected altitude circles drifting toward the zenith.
  g.save();
  g.beginPath();
  g.arc(0, 0, 0.77 * R, 0, Math.PI * 2);
  g.clip();
  for (let k = 0; k < 9; k++) {
    const r = 0.74 - k * 0.075;
    circle(r, k % 3 === 0 ? 2.2 : 1.3, ink, -k * 0.052 * R);
  }
  // Azimuth arcs.
  for (let k = -3; k <= 3; k++) {
    if (k === 0) continue;
    g.strokeStyle = ink;
    g.lineWidth = 1.1 * lw;
    g.beginPath();
    g.arc(k * 0.36 * R, -0.42 * R, Math.hypot(k * 0.36, 0.86) * R, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();

  // Legend running around the inner band.
  g.font = `500 ${Math.round(S * 0.026)}px ${mono}`;
  g.fillStyle = raised;
  const legend = "MYTHOS · ARCHIVUM ORIGINUM · FUTURE ARCHIVE · ";
  const chars = [...legend];
  chars.forEach((ch, i) => {
    const a = (i / chars.length) * Math.PI * 2 - Math.PI / 2;
    g.save();
    g.rotate(a + Math.PI / 2);
    g.fillText(ch, 0, -0.33 * R);
    g.restore();
  });
  circle(0.36, 1.8);
  circle(0.3, 1.8);
  g.restore();
}

function plaqueFace(i: number, display: string) {
  const S = 256;
  const make = (pass: "height" | "albedo" | "glow") => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = S;
    const g = cv.getContext("2d")!;
    const c = S / 2;
    if (pass === "albedo") {
      const grd = g.createRadialGradient(c, c * 0.8, 0, c, c, c);
      grd.addColorStop(0, "#5a4024");
      grd.addColorStop(1, "#2c1f12");
      g.fillStyle = grd;
    } else g.fillStyle = pass === "height" ? "#808080" : "#000";
    g.fillRect(0, 0, S, S);
    const fg = pass === "albedo" ? "#e6c27c" : "#fff";
    g.strokeStyle = pass === "height" ? "#404040" : pass === "glow" ? "#000" : "#20160c";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(c, c, c * 0.86, 0, Math.PI * 2);
    g.stroke();
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      g.fillStyle = pass === "glow" ? "#000" : fg;
      g.beginPath();
      g.arc(c + Math.cos(a) * c * 0.76, c + Math.sin(a) * c * 0.76, k % 6 === 0 ? 4 : 2.2, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `600 ${Math.round(S * 0.4)}px ${display}`;
    g.fillText(String(i + 1).padStart(2, "0"), c, c + S * 0.02);
    return cv;
  };
  const { normalMap, cavity } = reliefMaps(make("height"), 3);
  const map = new THREE.CanvasTexture(make("albedo"));
  const glow = new THREE.CanvasTexture(make("glow"));
  map.colorSpace = glow.colorSpace = THREE.SRGBColorSpace;
  return { map, glow, normalMap, cavity };
}

const createIdentity: SceneFactory<IdentityState> = async (env, ctx, initial) => {
  const { lib } = env;
  const lite = ctx.lite;
  const shadows = env.tier !== "low";
  await document.fonts?.ready;
  const display = fontFamily("--font-space-grotesk", "sans-serif");
  const mono = fontFamily("--font-ibm-plex-mono", "monospace");
  const serif = "Georgia, 'Times New Roman', serif";

  const scene = new THREE.Scene();
  scene.environment = lib.studio();
  scene.environmentIntensity = 1;
  const camera = new THREE.PerspectiveCamera(FOV, ctx.aspect, 0.1, 60);

  /* ——— Light: warm key raking from upper left, cool rim, low fill ——— */
  scene.add(new THREE.HemisphereLight(0x8fa3c4, 0x1c140b, 0.4));
  const key = new THREE.DirectionalLight(0xffe4bf, 2.0);
  key.position.set(-4.5, 5.5, 7);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.setScalar(env.tier === "high" ? 2048 : 1024);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -3.6;
    sc.right = sc.top = 3.6;
    sc.near = 2;
    sc.far = 20;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 5;
  }
  scene.add(key);
  const rim = new THREE.SpotLight(0x9fd8ff, 60, 14, 0.7, 0.8, 2);
  rim.position.set(4, -2.5, -2.2);
  scene.add(rim, rim.target);

  const bronze = lib.get("bronze");
  const gold = lib.get("gold");
  const goldPolished = lib.get("goldPolished");
  const obsidian = lib.get("obsidian");

  const seal = new THREE.Group();
  scene.add(seal);
  /** Rotates so the selected plaque reaches twelve o'clock. */
  const face = new THREE.Group();
  seal.add(face);
  const cast = (m: THREE.Mesh) => {
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    return m;
  };

  /* ——— Mater: knurled bronze limb with gold bevels ——— */
  const limbGeo = lathe(
    profile([
      [TYMPAN_R, 0.03],
      [1.86, 0.06],
      [1.9, 0.15],
      [1.95, 0.19],
      [2.06, 0.19],
      [2.11, 0.15],
      [2.15, 0.1],
      [2.15, -0.02],
      [2.1, -0.1],
      [0.2, -0.1],
    ]),
    lite ? 360 : 720,
    0.55,
  ).rotateX(Math.PI / 2);
  {
    const p = limbGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const r = Math.hypot(x, y);
      if (r < 2.14) continue;
      const a = Math.atan2(y, x);
      const tooth = THREE.MathUtils.clamp(Math.cos(a * TEETH) * 2.2, -1, 1) * 0.5 + 0.5;
      const k = (r + tooth * 0.045) / r;
      p.setXY(i, x * k, y * k);
    }
    limbGeo.computeVertexNormals();
  }
  const machined = lib.own("bronze");
  machined.normalScale.set(0.35, 0.35);
  machined.color.set(0xd8b48a);
  face.add(cast(new THREE.Mesh(limbGeo, machined)));
  for (const [r, z, tube] of [
    [TYMPAN_R + 0.005, 0.04, 0.016],
    [2.005, 0.19, 0.012],
  ] as const) {
    face.add(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, lite ? 160 : 320), goldPolished).translateZ(z));
  }

  // Raised gold scale on the limb crown.
  const tickGeo = new THREE.BoxGeometry(0.014, 0.06, 0.02);
  const ticks = new THREE.InstancedMesh(tickGeo, gold, 72);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const major = i % 6 === 0;
    tmp.position.set(Math.cos(a) * 2.005, Math.sin(a) * 2.005, 0.2);
    tmp.rotation.set(0, 0, a - Math.PI / 2);
    tmp.scale.set(major ? 1.6 : 1, major ? 1.6 : 1, 1);
    tmp.updateMatrix();
    ticks.setMatrixAt(i, tmp.matrix);
  }
  face.add(ticks);

  await env.yieldFrame();

  /* ——— Tympan: engraved plate (relief maps from a drawn height field) ——— */
  const S = lite ? 512 : 1024;
  const hCanvas = document.createElement("canvas");
  const aCanvas = document.createElement("canvas");
  hCanvas.width = hCanvas.height = aCanvas.width = aCanvas.height = S;
  drawTympan(hCanvas.getContext("2d")!, S, "height", serif, mono);
  drawTympan(aCanvas.getContext("2d")!, S, "albedo", serif, mono);
  const relief = reliefMaps(hCanvas, lite ? 1.6 : 2.6);
  const tympanMap = new THREE.CanvasTexture(aCanvas);
  tympanMap.colorSpace = THREE.SRGBColorSpace;
  tympanMap.anisotropy = 8;
  for (const t of [tympanMap, relief.normalMap, relief.cavity]) t.channel = 1;
  const tympanMat = lib.own("bronze");
  tympanMat.map = tympanMap;
  tympanMat.normalMap = relief.normalMap;
  tympanMat.normalScale.set(1, 1);
  tympanMat.aoMap = relief.cavity;
  tympanMat.aoMapIntensity = 1;
  const tympanGeo = scaleUV(new THREE.CircleGeometry(TYMPAN_R, lite ? 96 : 160), 3, 3);
  planarUV1(tympanGeo, TYMPAN_R);
  const tympan = new THREE.Mesh(tympanGeo, tympanMat);
  tympan.position.z = 0.03;
  tympan.receiveShadow = shadows;
  face.add(tympan);

  await env.yieldFrame();

  /* ——— Rete: bevelled openwork gold that steps like an escapement ——— */
  const V = (r: number, a: number) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  const bar = (a: number, r0: number, r1: number, w: number) => {
    const n = new THREE.Vector2(-Math.sin(a), Math.cos(a)).multiplyScalar(w / 2);
    const p0 = V(r0, a);
    const p1 = V(r1, a);
    return new THREE.Shape([p0.clone().add(n), p1.clone().add(n), p1.clone().sub(n), p0.clone().sub(n)]);
  };
  const reteShapes: THREE.Shape[] = [annulus(1.56, 1.64), annulus(1.1, 1.18, 0, 0.38), annulus(0.62, 0.69)];
  for (let k = 0; k < 4; k++) reteShapes.push(bar((k / 4) * Math.PI * 2 + Math.PI / 4, 0.66, 1.6, 0.05));
  // Star pointers: identical flames hung from the outer ring, as on a period rete.
  const POINTERS = 8;
  const tipAngle = (k: number) => (k / POINTERS) * Math.PI * 2 + 0.2 + 0.26;
  for (let k = 0; k < POINTERS; k++) {
    const a = (k / POINTERS) * Math.PI * 2 + 0.2;
    reteShapes.push(blade(V(1.6, a), V(1.44, a + 0.12), V(1.26, tipAngle(k)), 0.05));
  }
  const reteGeo = new THREE.ExtrudeGeometry(reteShapes, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.009,
    bevelSegments: lite ? 1 : 3,
    curveSegments: lite ? 48 : 96,
  });
  const rete = cast(new THREE.Mesh(reteGeo, goldPolished));
  rete.position.z = 0.07;
  face.add(rete);
  const jewel = lib.crystal(0xbfe8ff, 0.25);
  const jewelGeo = new THREE.OctahedronGeometry(0.035, 0);
  for (let k = 0; k < POINTERS; k++) {
    // Star jewels at the pointer tips.
    const a = tipAngle(k);
    const gem = new THREE.Mesh(jewelGeo, jewel);
    gem.position.set(Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0.1);
    rete.add(gem);
  }

  /* ——— Armillary gimbals: point toward the selected principle ——— */
  const gimbal = new THREE.Group();
  gimbal.position.z = 0.7;
  face.add(gimbal);
  const ringA = new THREE.Group();
  const ringB = new THREE.Group();
  gimbal.add(ringA);
  ringA.add(ringB);
  // Rings face the viewer and only tilt, so they frame the emblem instead of crossing it.
  const ringGeoA = lathe(profile([[0.98, -0.022], [1.01, -0.032], [1.03, 0], [1.01, 0.032], [0.98, 0.022], [0.98, -0.022]]), lite ? 96 : 192).rotateX(Math.PI / 2);
  const ringGeoB = lathe(profile([[0.86, -0.018], [0.885, -0.026], [0.9, 0], [0.885, 0.026], [0.86, 0.018], [0.86, -0.018]]), lite ? 96 : 192).rotateX(Math.PI / 2);
  ringA.add(cast(new THREE.Mesh(ringGeoA, gold)));
  ringB.add(cast(new THREE.Mesh(ringGeoB, gold)));
  for (const s of [-1, 1]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.14, 16).rotateZ(Math.PI / 2), goldPolished);
    pin.position.x = s * 0.94;
    ringA.add(pin);
  }

  /* ——— Emblem: bezelled boss, obsidian inlay, extruded serif monogram ——— */
  const emblem = new THREE.Group();
  face.add(emblem);
  emblem.add(
    cast(
      new THREE.Mesh(
        lathe(
          profile([
            [0.42, 0.2],
            [0.44, 0.23],
            [0.49, 0.24],
            [0.53, 0.21],
            [0.56, 0.14],
            [0.58, 0.06],
            [0.6, 0.03],
          ]),
          lite ? 96 : 160,
           1,
        ).rotateX(Math.PI / 2),
        goldPolished,
      ),
    ),
  );
  const inlay = new THREE.Mesh(new THREE.CircleGeometry(0.43, 96), obsidian);
  inlay.position.z = 0.2;
  emblem.add(inlay);
  const letters = [...initial.monogram.slice(0, 3)];
  const lw = 0.2;
  const gap = 0.05;
  const total = letters.length * lw + (letters.length - 1) * gap;
  const shapes = letters.flatMap((ch, i) => letterShapes(ch, -total / 2 + i * (lw + gap), lw, 0.34));
  const mono3d = cast(
    new THREE.Mesh(
      new THREE.ExtrudeGeometry(shapes, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: lite ? 1 : 2 }),
      goldPolished,
    ),
  );
  mono3d.position.z = 0.205;
  emblem.add(mono3d);

  /* ——— Lock: four bevelled arcs that part when the inscription is unsealed ——— */
  const lockGeo = new THREE.ExtrudeGeometry(annulus(2.24, 2.34, 0, 0, 0, Math.PI / 2 - 0.2), {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 48,
  });
  const lockArcs = [0, 1, 2, 3].map((k) => {
    const arc = cast(new THREE.Mesh(lockGeo, gold));
    const pivot = new THREE.Group();
    pivot.rotation.z = (k * Math.PI) / 2 + 0.1;
    pivot.position.z = 0.02;
    pivot.add(arc);
    face.add(pivot);
    return { pivot, arc, base: (k * Math.PI) / 2 + 0.1 };
  });

  /* ——— Principle plaques: bezel medallions with embossed numerals ——— */
  const bezelGeo = lathe(
    profile([
      [0.27, 0.02],
      [0.285, 0.06],
      [0.31, 0.075],
      [0.34, 0.06],
      [0.36, 0.02],
      [0.36, -0.04],
      [0.27, -0.04],
    ]),
    96,
     1,
  ).rotateX(Math.PI / 2);
  const faceGeo = new THREE.CircleGeometry(0.275, 64);
  planarUV1(faceGeo, 0.275);
  const bracketShape = new THREE.Shape();
  bracketShape.moveTo(-0.05, 0);
  bracketShape.quadraticCurveTo(-0.09, 0.14, -0.035, 0.3);
  bracketShape.lineTo(0.035, 0.3);
  bracketShape.quadraticCurveTo(0.09, 0.14, 0.05, 0);
  bracketShape.closePath();
  const bracketGeo = new THREE.ExtrudeGeometry(bracketShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 });
  const plaqueAngles = Array.from({ length: initial.count }, (_, i) => Math.PI * 0.75 - (i * Math.PI * 2) / initial.count);
  const plaques = plaqueAngles.map((a, i) => {
    const tex = plaqueFace(i, display);
    for (const t of [tex.map, tex.glow, tex.normalMap, tex.cavity]) t.channel = 1;
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      aoMap: tex.cavity,
      metalness: 0.85,
      roughness: 0.42,
      emissive: 0xffc777,
      emissiveMap: tex.glow,
      emissiveIntensity: 0,
    });
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * PLAQUE_R, Math.sin(a) * PLAQUE_R, 0.12);
    const disc = new THREE.Group();
    disc.add(cast(new THREE.Mesh(bezelGeo, goldPolished)));
    const f = new THREE.Mesh(faceGeo, faceMat);
    f.position.z = 0.02;
    f.receiveShadow = shadows;
    disc.add(f);
    g.add(disc);
    const bracket = cast(new THREE.Mesh(bracketGeo, bronze));
    bracket.rotation.z = a + Math.PI / 2;
    bracket.position.set(-Math.cos(a) * 0.3, -Math.sin(a) * 0.3, -0.1);
    g.add(bracket);
    const glow = glowSprite(0xffcf86, 1.3, 0);
    glow.position.z = -0.05;
    g.add(glow);
    face.add(g);
    return { g, disc, faceMat, glow, a, lift: new Spring(0) };
  });

  /* ——— The seal casts onto the niche wall ——— */
  if (shadows) {
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.38 }));
    catcher.position.z = -0.55;
    catcher.receiveShadow = true;
    scene.add(catcher);
  }

  const anchors = makeAnchors(initial.count);
  ctx.anchors = anchors;
  const world = new THREE.Vector3();

  let t = 0;
  const spin = new Spring(initial.active !== null ? Math.PI / 2 - plaqueAngles[initial.active] : 0);
  const tiltX = new Spring(0);
  const tiltY = new Spring(0);
  const unseal = new Spring(initial.open ? 1 : 0);
  const reteA = new Spring(0);
  let reteTarget = 0;
  let nextTick = 2.5;
  const aim = new Spring(0);
  let dragX = 0;
  let dragY = 0;

  return {
    update(dt, s, c) {
      const R = c.reduced;
      if (!R) t += dt;
      let busy = false;

      if (s.active !== null) {
        const target = spin.x + Math.atan2(Math.sin(Math.PI / 2 - plaqueAngles[s.active] - spin.x), Math.cos(Math.PI / 2 - plaqueAngles[s.active] - spin.x));
        if (R) spin.snap(target);
        else spin.step(target, 3.2, dt);
        if (!spin.settled(target, 0.001)) busy = true;
      }
      face.rotation.z = spin.x;
      emblem.rotation.z = -spin.x;

      // Escapement: the rete advances one division at a time.
      if (!R && t >= nextTick) {
        reteTarget -= RETE_STEP;
        nextTick = t + 3.4;
      }
      rete.rotation.z = R ? reteA.snap(0) : reteA.step(reteTarget, 7, dt);
      if (!reteA.settled(reteTarget, 0.0005)) busy = true;

      // Gimbals swing to aim at the selected plaque (in seal space it sits at twelve o'clock).
      const aimT = s.active !== null ? 0.55 : 0.15;
      if (R) aim.snap(aimT);
      else aim.step(aimT, 2.6, dt);
      if (!aim.settled(aimT, 0.001)) busy = true;
      ringA.rotation.set(0.2 + aim.x * 0.35, 0, -spin.x);
      ringB.rotation.set(0, 0.45 - aim.x * 0.25, 0);

      // Drag inspects; release returns smoothly.
      dragX = THREE.MathUtils.clamp(dragX + c.drag.dx * 0.006, -0.7, 0.7);
      dragY = THREE.MathUtils.clamp(dragY + c.drag.dy * 0.006, -0.5, 0.5);
      c.drag.dx = 0;
      c.drag.dy = 0;
      if (!c.drag.active) {
        dragX *= Math.exp(-3 * dt);
        dragY *= Math.exp(-3 * dt);
        if (Math.abs(dragX) < 1e-3) dragX = 0;
        if (Math.abs(dragY) < 1e-3) dragY = 0;
      }
      if (dragX || dragY) busy = true;
      const hx = R || !c.pointer.inside ? 0 : c.pointer.x * 0.16;
      const hy = R || !c.pointer.inside ? 0 : -c.pointer.y * 0.1;
      const ty = dragX + hx;
      const tx = dragY + hy;
      if (R || c.drag.active) {
        tiltY.snap(ty);
        tiltX.snap(tx);
      } else {
        tiltY.step(ty, 3, dt);
        tiltX.step(tx, 3, dt);
      }
      if (!tiltY.settled(ty, 0.0005) || !tiltX.settled(tx, 0.0005)) busy = true;
      seal.rotation.set(tiltX.x, tiltY.x, 0);

      const u = R ? unseal.snap(s.open ? 1 : 0) : unseal.step(s.open ? 1 : 0, 4, dt);
      if (!unseal.settled(s.open ? 1 : 0, 0.002)) busy = true;
      for (const l of lockArcs) {
        l.pivot.rotation.z = l.base + u * 0.3;
        const d = u * 0.12;
        l.arc.position.set(Math.cos(Math.PI / 4) * d, Math.sin(Math.PI / 4) * d, u * 0.06);
      }

      plaques.forEach((p, i) => {
        const target = s.active === i ? 1 : 0;
        const k = R ? p.lift.snap(target) : p.lift.step(target, 6, dt);
        if (!p.lift.settled(target, 0.002)) busy = true;
        p.disc.rotation.z = -spin.x;
        p.g.position.z = 0.12 + k * 0.4;
        p.g.scale.setScalar(1 + k * 0.2);
        p.faceMat.emissiveIntensity = k * 0.75;
        (p.glow.material as THREE.SpriteMaterial).opacity = k * 0.35;
      });

      const dist = fitDistance(FOV, c.aspect, 6.5, 6.5);
      camera.position.set(0, 0.1, dist);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();

      plaques.forEach((p, i) => {
        p.g.getWorldPosition(world);
        projectTo(anchors[i], world, camera, c.width, c.height, 0.36);
      });
      return busy;
    },
    // Slow clock: lets the escapement tick without rendering idle frames.
    idleHz: 4,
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

export default createIdentity;
