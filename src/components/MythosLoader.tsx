"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { boot, useBoot, type BootTask } from "@/lib/boot";
import { startBoot } from "@/lib/preload";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useQuality, type QualityTier } from "@/three/quality";
import { useDepthEnabled } from "@/three/depthStore";

/** SSR and browser trig can differ in the last digits; rounding keeps hydration stable. */
const r2 = (v: number) => Math.round(v * 100) / 100;

/*
 * Seven chapters of the opening. The first five follow real weighted progress of the
 * entry tasks; "ready" and "opening" follow the boot phase. Nothing advances on a timer.
 */
type Stage = "dormant" | "structures" | "aligning" | "core" | "lit" | "ready" | "opening";

const STAGES: Array<{ id: Stage; numeral: string; name: string; title: string; sub: string }> = [
  { id: "dormant", numeral: "I", name: "Dormant", title: "The archive sleeps.", sub: "Distant structures wait in the dark." },
  { id: "structures", numeral: "II", name: "Structures", title: "Distant structures emerge.", sub: "The shell and its typefaces are sealed into memory." },
  { id: "aligning", numeral: "III", name: "Orbits", title: "The orbits align.", sub: "The rendering core takes hold of the GPU." },
  { id: "core", numeral: "IV", name: "Core", title: "The core awakens.", sub: "Marble, gold and stone are baked on the GPU." },
  { id: "lit", numeral: "V", name: "Light", title: "The architecture is lit.", sub: "The first realm is built; its shaders compile." },
  { id: "ready", numeral: "VI", name: "Ready", title: "The portal is ready.", sub: "Every entry rite is sealed." },
  { id: "opening", numeral: "VII", name: "Opening", title: "The portal opens.", sub: "Stepping through to the Gateway." },
];

const GROUP_LABEL = ["", "I · Required to enter", "II · Next realms", "III · After entry"];

const TIER_LABEL: Record<QualityTier, string> = {
  cinematic: "Cinematic",
  balanced: "Balanced",
  performance: "Performance",
  fallback: "2D fallback",
};

/** Development preview (`?loader=lit` etc.): holds the loader at one chapter for inspection. */
const PREVIEW_P: Record<Stage, number> = { dormant: 0, structures: 0.15, aligning: 0.42, core: 0.68, lit: 0.9, ready: 1, opening: 1 };

function readPreview(): Stage | null {
  if (process.env.NODE_ENV === "production") return null;
  const v = new URLSearchParams(window.location.search).get("loader");
  return v && v in PREVIEW_P ? (v as Stage) : null;
}

function stageOf(progress: number, phase: string, started: boolean): Stage {
  if (phase === "entering" || phase === "entered") return "opening";
  if (phase === "ready") return "ready";
  if (!started || progress <= 0) return "dormant";
  if (progress < 0.3) return "structures";
  if (progress < 0.55) return "aligning";
  if (progress < 0.8) return "core";
  return "lit";
}

function stateText(t: BootTask) {
  switch (t.state) {
    case "pending":
      return t.group === 3 ? "after entry" : "queued";
    case "active":
      return t.part > 0 && t.part < 1 ? `${Math.round(t.part * 100)}%` : "in progress";
    case "done":
      return t.note ?? "sealed";
    case "failed":
      return t.note ? `fallback · ${t.note}` : "fallback";
    case "skipped":
      return t.note ?? "not needed";
  }
}

function fmtBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1048576).toFixed(2)} MB`;
}

/* ——— Environment ——— */

/** Deterministic star field (no Math.random: SSR and client must agree). */
function useStars(n: number) {
  return useMemo(() => {
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: n }, () => ({ x: r2(rnd() * 1600), y: r2(rnd() * 620), r: r2(0.4 + rnd() * rnd() * 1.4), o: r2(0.25 + rnd() * 0.6) }));
  }, [n]);
}

function Celestial() {
  const stars = useStars(90);
  const ticks = useMemo(
    () =>
      Array.from({ length: 37 }, (_, i) => {
        const a = Math.PI * (1.08 + (i / 36) * 0.84);
        const r0 = i % 6 === 0 ? 1090 : 1102;
        return { x1: r2(800 + Math.cos(a) * r0), y1: r2(1180 + Math.sin(a) * r0), x2: r2(800 + Math.cos(a) * 1112), y2: r2(1180 + Math.sin(a) * 1112), major: i % 6 === 0 };
      }),
    [],
  );
  return (
    <svg className="ml-celestial" viewBox="0 0 1600 700" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <radialGradient id="ml-planet" cx="0.32" cy="0.28" r="0.82">
          <stop offset="0" stopColor="#a9a3d6" />
          <stop offset="0.3" stopColor="#4c4d84" />
          <stop offset="0.62" stopColor="#1a1c36" />
          <stop offset="1" stopColor="#06070e" />
        </radialGradient>
        <radialGradient id="ml-moon" cx="0.3" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#fff1da" />
          <stop offset="0.6" stopColor="#8b8070" />
          <stop offset="1" stopColor="#1d1a17" />
        </radialGradient>
        <clipPath id="ml-ring-front">
          <rect x="0" y="198" width="1600" height="400" />
        </clipPath>
      </defs>
      <g className="ml-stars">
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.o} />
        ))}
      </g>
      {/* Engraved meridian arc: the sky read as the face of an instrument. */}
      <g className="ml-meridian">
        <path d="M-160 520 A1112 1112 0 0 1 1760 520" />
        {ticks.map((t, i) => (
          <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} className={t.major ? "is-major" : undefined} />
        ))}
      </g>
      <g className="ml-constellation">
        <path d="M1180 120 L1236 92 L1292 128 L1348 104 L1394 150 M1292 128 L1300 186" />
        {[
          [1180, 120],
          [1236, 92],
          [1292, 128],
          [1348, 104],
          [1394, 150],
          [1300, 186],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" />
        ))}
      </g>
      {/* Ringed planet, its ring passing behind and in front of the body. */}
      <g className="ml-planet">
        <ellipse cx="300" cy="200" rx="170" ry="34" className="ml-planet-ring" transform="rotate(-14 300 200)" />
        <circle cx="300" cy="200" r="92" fill="url(#ml-planet)" />
        <ellipse cx="300" cy="200" rx="170" ry="34" className="ml-planet-ring" transform="rotate(-14 300 200)" clipPath="url(#ml-ring-front)" />
      </g>
      <circle cx="1460" cy="300" r="26" fill="url(#ml-moon)" className="ml-moon" />
    </svg>
  );
}

/** Far skyline: ziggurat, obelisks, a domed hall and space-age spires on a long terrace. */
const FAR_SHAPES = [
  "M0 420V372H1600V420Z",
  "M140 420V360H160V320H185V285H210V250H240V222H280V250H310V285H335V320H360V360H380V420Z",
  "M248 222V200H272V222Z",
  "M410 420V170L420 136L430 170V420Z",
  "M512 420V210H528V420Z",
  "M519 200V146H521V200Z",
  "M600 420V300H640V420Z",
  "M690 420V330H722V420Z",
  "M890 420V310H930V420Z",
  "M955 420V290H990V420Z",
  "M1030 420V330H1045V318H1155V330H1170V420Z",
  "M1048 318A52 52 0 0 1 1152 318Z",
  "M1094 268V252H1106V268Z",
  "M1190 420V320H1226V420Z",
  "M1262 420V150L1270 116L1278 150V420Z",
  "M1405 420V230L1412 200H1428L1435 230V420Z",
  "M1419 196V136H1421V196Z",
  "M1500 420V300H1544V420Z",
  "M20 420V310H60V420Z",
];
const SAUCERS: Array<[number, number, number]> = [
  [520, 206, 38],
  [1420, 197, 30],
];
const WINDOWS: Array<[number, number]> = [
  [516, 240], [516, 262], [516, 284], [1416, 250], [1416, 272], [1416, 294], [254, 236], [262, 236],
  [1060, 340], [1080, 340], [1100, 340], [1120, 340], [1140, 340], [612, 330], [626, 330], [970, 312], [1204, 342],
];

function Skyline() {
  const cols = useMemo(() => {
    const out: number[] = [];
    for (let x = 18; x < 1600; x += 44) out.push(x);
    return out;
  }, []);
  return (
    <>
      <svg className="ml-skyline is-far" viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <defs>
          <radialGradient id="ml-lit" cx="800" cy="460" r="760" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#ffd9a3" stopOpacity="0.55" />
            <stop offset="0.45" stopColor="#c99b54" stopOpacity="0.2" />
            <stop offset="1" stopColor="#c99b54" stopOpacity="0" />
          </radialGradient>
          <g id="ml-far-shapes">
            {FAR_SHAPES.map((d) => (
              <path key={d} d={d} />
            ))}
            {SAUCERS.map(([x, y, r]) => (
              <ellipse key={x} cx={x} cy={y} rx={r} ry={r * 0.18} />
            ))}
          </g>
        </defs>
        <use href="#ml-far-shapes" className="ml-far-base" />
        <use href="#ml-far-shapes" className="ml-far-lit" fill="url(#ml-lit)" />
        <g className="ml-windows">
          {WINDOWS.map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="6" height="9" />
          ))}
        </g>
        {SAUCERS.map(([x, y, r]) => (
          <ellipse key={x} cx={x} cy={y - 2} rx={r * 1.5} ry={r * 0.3} className="ml-halo-ring" />
        ))}
      </svg>
      <svg className="ml-skyline is-mid" viewBox="0 0 1600 300" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <defs>
          <linearGradient id="ml-col" x1="0" x2="1">
            <stop offset="0" stopColor="#0d1019" />
            <stop offset="0.45" stopColor="#1a1d27" />
            <stop offset="1" stopColor="#07090e" />
          </linearGradient>
        </defs>
        <path d="M0 300V250H1600V300Z" className="ml-mid-base" />
        <path d="M0 150V134H1600V150Z" className="ml-mid-base" />
        <g className="ml-cols">
          {cols.map((x) => (
            <rect key={x} x={x} y="150" width="14" height="100" fill="url(#ml-col)" />
          ))}
        </g>
        <path d="M0 134V128H1600V134Z" className="ml-mid-edge" />
        <path d="M0 250V247H1600V250Z" className="ml-mid-edge" />
      </svg>
    </>
  );
}

/**
 * Architectural frame around the portal: twin pylons carrying segmented amber readouts
 * (one cell per settled entry task), a chrome lintel arc and a stepped dais.
 */
function Frame({ lit, total }: { lit: number; total: number }) {
  const cells = Array.from({ length: Math.max(total, 1) }, (_, i) => i);
  return (
    <svg className="ml-frame" viewBox="0 0 1000 800" aria-hidden>
      <defs>
        <linearGradient id="ml-stone" x1="0" x2="1">
          <stop offset="0" stopColor="#07090e" />
          <stop offset="0.55" stopColor="#151924" />
          <stop offset="1" stopColor="#090b11" />
        </linearGradient>
        <linearGradient id="ml-chrome" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5d6575" />
          <stop offset="0.3" stopColor="#e6ebf5" />
          <stop offset="0.5" stopColor="#8890a0" />
          <stop offset="0.72" stopColor="#f4f6fb" />
          <stop offset="1" stopColor="#4d5464" />
        </linearGradient>
        <linearGradient id="ml-bronze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe3b0" />
          <stop offset="0.5" stopColor="#a87a3e" />
          <stop offset="1" stopColor="#4a3218" />
        </linearGradient>
      </defs>
      <g className="ml-dais">
        <ellipse cx="500" cy="736" rx="430" ry="40" />
        <ellipse cx="500" cy="708" rx="360" ry="32" />
        <ellipse cx="500" cy="684" rx="292" ry="25" />
      </g>
      <path className="ml-lintel" d="M180 390A320 320 0 0 1 820 390" />
      <path className="ml-lintel is-inner" d="M208 390A292 292 0 0 1 792 390" />
      <path className="ml-keystone" d="M484 56H516L522 88H478Z" />
      {[0, 1].map((side) => {
        const x = side ? 728 : 172;
        return (
          <g key={side} className="ml-pylon">
            <path d={`M${x} 800L${x + 16} 150H${x + 84}L${x + 100} 800Z`} fill="url(#ml-stone)" />
            <path d={`M${x + 8} 152H${x + 92}L${x + 88} 128H${x + 12}Z`} fill="url(#ml-bronze)" className="ml-pylon-cap" />
            <path d={`M${x + 32} 210V690M${x + 68} 210V690`} className="ml-pylon-groove" />
            <g className="ml-cells">
              {cells.map((i) => (
                <rect key={i} x={x + 38} y={640 - i * 38} width="24" height="24" rx="2" className={i < lit ? "is-on" : undefined} />
              ))}
            </g>
            <text x={x + 50} y="196" className="ml-pylon-text" transform={`rotate(90 ${x + 50} 196)`} dominantBaseline="middle">
              {side ? "ARCHIVE" : "MYTHOS"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ——— Portal mechanism ——— */

function Dial() {
  const ticks = useMemo(
    () =>
      Array.from({ length: 120 }, (_, i) => {
        const a = (i / 120) * Math.PI * 2 - Math.PI / 2;
        const major = i % 10 === 0;
        const r0 = major ? 180 : i % 5 === 0 ? 185 : 189;
        return { x1: r2(200 + Math.cos(a) * r0), y1: r2(200 + Math.sin(a) * r0), x2: r2(200 + Math.cos(a) * 193), y2: r2(200 + Math.sin(a) * 193), major };
      }),
    [],
  );
  const bearings = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        return { x: r2(200 + Math.cos(a) * 170), y: r2(200 + Math.sin(a) * 170), label: String(i * 30).padStart(3, "0") };
      }),
    [],
  );
  // Cassette-futurist segment band: 48 machined cells between the bearings and the lens.
  const cells = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * 360;
        return { a: r2(a), on: i % 4 !== 3 };
      }),
    [],
  );
  return (
    <div className="ml-dial" aria-hidden>
      <svg viewBox="0 0 400 400">
        <circle cx="200" cy="200" r="196" className="ml-ring-outer" />
        <g className="ml-ticks">
          {ticks.map((t, i) => (
            <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} className={t.major ? "is-major" : undefined} />
          ))}
        </g>
        {bearings.map((b) => (
          <text key={b.label} x={b.x} y={b.y} className="ml-bearing" textAnchor="middle" dominantBaseline="middle">
            {b.label}
          </text>
        ))}
        <g className="ml-cellband">
          {cells.map((c) => (
            <rect key={c.a} x="197" y="46" width="6" height="11" transform={`rotate(${c.a} 200 200)`} className={c.on ? undefined : "is-gap"} />
          ))}
        </g>
      </svg>
    </div>
  );
}

function ProgressRing() {
  return (
    <svg className="ml-progress-ring" viewBox="0 0 400 400" aria-hidden>
      <defs>
        <linearGradient id="ml-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe3b0" />
          <stop offset="0.5" stopColor="#c99b54" />
          <stop offset="1" stopColor="#f6d9a2" />
        </linearGradient>
      </defs>
      <circle cx="200" cy="200" r="158" className="ml-ring-track" />
      <circle cx="200" cy="200" r="158" className="ml-ring-progress" pathLength={1} transform="rotate(-90 200 200)" />
    </svg>
  );
}

function Gimbals() {
  return (
    <svg className="ml-gimbals" viewBox="0 0 400 400" aria-hidden>
      <defs>
        <linearGradient id="ml-gimbal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2f5fb" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#6b7384" stopOpacity="0.6" />
          <stop offset="1" stopColor="#e3e8f2" stopOpacity="0.85" />
        </linearGradient>
      </defs>
      <path d="M200 22A178 178 0 0 1 200 378" />
      <path d="M200 22A178 178 0 0 0 200 378" className="is-back" />
      <circle cx="200" cy="22" r="4" />
      <circle cx="200" cy="378" r="4" />
    </svg>
  );
}

/** One energy node per entry task on the progress ring; lit as each real task settles. */
function TaskNodes({ tasks }: { tasks: BootTask[] }) {
  return (
    <div className="ml-nodes" aria-hidden>
      {tasks.map((t, i) => {
        const a = -90 + ((i + 0.5) / tasks.length) * 360;
        return <i key={t.id} className={`ml-node is-${t.state}`} style={{ transform: `rotate(${r2(a)}deg) translateX(var(--ml-node-r)) rotate(${r2(-a)}deg)` }} />;
      })}
    </div>
  );
}

export function MythosLoader({ onDone }: { onDone: () => void }) {
  const { phase, tasks, progress, net } = useBoot();
  const reduced = usePrefersReducedMotion();
  const quality = useQuality();
  const depth = useDepthEnabled();
  const rootRef = useRef<HTMLDivElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [canSkip, setCanSkip] = useState(false);
  const [ledger, setLedger] = useState<"auto" | "open" | "closed">("auto");
  const [wide, setWide] = useState(false);
  const [preview, setPreview] = useState<Stage | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (ledger === "open") closeRef.current?.focus();
  }, [ledger]);
  const closeLedger = () => {
    setLedger("closed");
    toggleRef.current?.focus();
  };

  useEffect(() => {
    startBoot();
    setStarted(true);
    setPreview(readPreview());
    // Never trap the visitor behind a slow device or network: offer entry after a while.
    const id = window.setTimeout(() => setCanSkip(true), 6000);
    const mq = window.matchMedia("(min-width: 1500px) and (min-height: 850px)");
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => {
      window.clearTimeout(id);
      mq.removeEventListener("change", sync);
    };
  }, []);

  // Pointer parallax on Cinematic/Balanced only: one rAF write of two custom properties.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || reduced || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    const step = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      root.style.setProperty("--mx", x.toFixed(3));
      root.style.setProperty("--my", y.toFixed(3));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(step) : 0;
    };
    const onMove = (e: PointerEvent) => {
      const q = document.documentElement.dataset.q;
      if (q !== "cinematic" && q !== "balanced") return;
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(step);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  // Ready → a beat at full alignment → the portal opens. Fast (cached) boots skip the beat.
  useEffect(() => {
    if (phase !== "ready" || readPreview()) return;
    const fast = (boot.get().phaseAt.ready ?? Infinity) < 1800;
    const id = window.setTimeout(() => boot.setPhase("entering"), reduced ? 0 : fast ? 140 : 420);
    return () => window.clearTimeout(id);
  }, [phase, reduced]);

  useEffect(() => {
    if (phase !== "entering") return;
    const root = rootRef.current;
    const portal = portalRef.current;
    if (!root || !portal) {
      boot.setPhase("entered");
      onDone();
      return;
    }
    const fast = (boot.get().phaseAt.ready ?? Infinity) < 1800;
    const dur = reduced ? 320 : fast ? 1150 : 1500;
    const from = portal.getBoundingClientRect();
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    const far = Math.hypot(window.innerWidth, window.innerHeight);
    const t0 = performance.now();
    let raf = 0;
    const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      if (reduced) {
        root.style.opacity = String(1 - k);
      } else {
        // Hand-off: the loader portal travels onto the live Gateway portal (tracked every
        // frame while the scene camera pulls back), and the veil irises open around it.
        const e = ease(k);
        const r = document.querySelector(".gw-portal-hit")?.getBoundingClientRect();
        // A restored scroll position can leave the Gateway off screen: then open in place.
        const hit = r && r.width && r.bottom > 0 && r.top < window.innerHeight ? r : null;
        const tx = hit ? hit.left + hit.width / 2 : fx;
        const ty = hit ? hit.top + hit.height / 2 : fy;
        const ts = hit ? Math.max(0.2, (hit.width * 1.08) / from.width) : 1.6;
        const cx = fx + (tx - fx) * e;
        const cy = fy + (ty - fy) * e;
        const s = 1 + (ts - 1) * e;
        portal.style.transform = `translate3d(${(cx - fx).toFixed(1)}px, ${(cy - fy).toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
        portal.style.opacity = String(Math.max(0, 1 - Math.max(0, (k - 0.35) / 0.65) ** 1.4));
        const iris = Math.pow(Math.max(0, (k - 0.08) / 0.92), 1.7) * far;
        root.style.setProperty("--ml-ix", `${cx.toFixed(1)}px`);
        root.style.setProperty("--ml-iy", `${cy.toFixed(1)}px`);
        root.style.setProperty("--ml-iris", `${iris.toFixed(1)}px`);
      }
      if (k < 1) raf = requestAnimationFrame(step);
      else {
        boot.setPhase("entered");
        onDone();
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, reduced, onDone]);

  const stage = preview ?? stageOf(progress, phase, started && tasks.length > 0);
  const shownP = preview ? PREVIEW_P[preview] : progress;
  const si = STAGES.findIndex((s) => s.id === stage);
  const cur = STAGES[si];
  const req = tasks.filter((t) => t.group === 1);
  const reqDone = req.filter((t) => t.state === "done" || t.state === "failed" || t.state === "skipped").length;
  const failed = tasks.filter((t) => t.state === "failed").length;
  const groups = [1, 2, 3].map((g) => tasks.filter((t) => t.group === g));
  const current = req.find((t) => t.state === "active") ?? req.find((t) => t.state === "pending");
  const ledgerOpen = ledger === "auto" ? wide : ledger === "open";
  // Server render cannot know the device: the tier label appears once the client has probed it.
  const tierText = !started
    ? ""
    : depth
      ? `${TIER_LABEL[quality.tier]}${quality.forced ? " · url" : quality.pref === "auto" ? " · auto" : ""}`
      : quality.tier === "fallback"
        ? TIER_LABEL.fallback
        : "Flat · 2D";

  return (
    <div
      ref={rootRef}
      className={`mythos-loader is-${stage} ${phase === "entering" ? "is-entering" : ""}`}
      data-ledger={ledger}
      style={{ "--p": shownP.toFixed(3) } as React.CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ml-title"
      aria-describedby="ml-sub"
      aria-busy={phase === "loading"}
    >
      <div className="ml-veil">
        <div className="ml-scene" aria-hidden>
          <div className="ml-sky" />
          <div className="ml-layer is-celestial">
            <Celestial />
          </div>
          <div className="ml-layer is-far">
            <Skyline />
          </div>
          <div className="ml-fog" />
          <div className="ml-plaza" />
          <div className="ml-shafts" />
          <div className="ml-layer is-frame">
            <Frame lit={reqDone} total={req.length} />
          </div>
          <div className="ml-layer is-fore">
            <svg className="ml-fore" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
              <path d="M-20 900V420L40 404L64 430L96 408V900Z" />
              <path d="M30 420H110V440H30Z" className="ml-fore-cap" />
              <path d="M1520 900V520L1556 500L1590 526L1640 508V900Z" />
              <path d="M1504 560H1620V578H1504Z" className="ml-fore-cap" />
            </svg>
          </div>
          <div className="ml-motes">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        </div>

        <header className="ml-mast">
          <p className="ml-brand">
            MYTHOS <span>{"// Future Archive"}</span>
          </p>
          <p className="ml-seal">
            <span>Archive 00 · Ly Thanh Loi</span>
            <span className="ml-tier">{tierText}</span>
          </p>
        </header>

        <section className="ml-info">
          <p className="ml-kicker">
            <span className="ml-numeral">{cur.numeral}</span>
            <span>Chapter {cur.numeral} · {cur.name}</span>
          </p>
          <h1 id="ml-title" key={stage} className="ml-title">
            {cur.title}
          </h1>
          <p id="ml-sub" className="ml-sub">
            {cur.sub}
          </p>
          <ol className="ml-rail" aria-label="Opening sequence">
            {STAGES.map((s, i) => (
              <li key={s.id} className={i < si ? "is-done" : i === si ? "is-now" : undefined} aria-current={i === si ? "step" : undefined}>
                <span className="ml-rail-num">{s.numeral}</span>
                <span className="ml-rail-name">{s.name}</span>
              </li>
            ))}
          </ol>
          <p className="ml-readout" aria-live="polite">
            <span className="ml-count">
              {req.length ? `${String(reqDone).padStart(2, "0")} / ${String(req.length).padStart(2, "0")} entry rites` : "Preparing"}
              {failed ? ` · ${failed} on fallback` : ""}
            </span>
            <span className="ml-pct">{Math.round(shownP * 100)}% of entry work</span>
          </p>
          <p className="ml-current" aria-hidden>
            {current ? `${current.label} — ${stateText(current)}` : phase !== "loading" ? "All entry rites sealed" : "Preparing"}
          </p>
          <div className="ml-actions">
            <button
              ref={toggleRef}
              type="button"
              className="ml-ledger-toggle"
              aria-expanded={ledgerOpen}
              aria-controls="ml-ledger"
              onClick={() => setLedger(ledgerOpen ? "closed" : "open")}
            >
              Ledger · {reqDone}/{req.length || "—"}
            </button>
            {canSkip && phase === "loading" ? (
              <button type="button" className="ml-skip" onClick={() => boot.setPhase("entering")}>
                Enter now
              </button>
            ) : null}
          </div>
        </section>

        <aside
          id="ml-ledger"
          className={`ml-ledger ${ledgerOpen ? "is-open" : ""}`}
          aria-label="Preparation ledger"
          onKeyDown={(e) => {
            if (e.key === "Escape") closeLedger();
          }}
        >
          <header className="ml-ledger-head">
            <span>Preparation ledger</span>
            <button ref={closeRef} type="button" className="ml-ledger-close" aria-label="Close the ledger" onClick={closeLedger} tabIndex={ledgerOpen ? 0 : -1}>
              ×
            </button>
          </header>
          {groups.map((list, gi) =>
            list.length ? (
              <section key={gi} className={`ml-group is-g${gi + 1}`}>
                <h2>{GROUP_LABEL[gi + 1]}</h2>
                <ol>
                  {list.map((t) => (
                    <li key={t.id} className={`is-${t.state}`}>
                      <span className="ml-task">{t.label}</span>
                      <span className="ml-task-state">
                        {stateText(t)}
                        {t.state === "done" && t.ms ? ` · ${t.ms} ms` : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null,
          )}
          <p className="ml-net">
            {fmtBytes(net.bytes)} transferred · {net.requests} requests · {net.cached} from cache
          </p>
          <p className="ml-honest">Progress counts finished work only · bytes from Resource Timing</p>
        </aside>
      </div>

      <div ref={portalRef} className="ml-portal" aria-hidden>
        <div className="ml-rig">
          <div className="ml-plate" />
          <div className="ml-drum">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} />
            ))}
          </div>
          <Dial />
          <div className="ml-orbits">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ml-orbit">
                <div className="ml-orbit-spin">
                  <i />
                </div>
              </div>
            ))}
          </div>
          <Gimbals />
          <ProgressRing />
          <TaskNodes tasks={req} />
          <div className="ml-lens" />
          <div className="ml-core">
            <span />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Small status chip after entry while groups II–III finish in the background. */
export function ArchiveSync() {
  const { phase, tasks } = useBoot();
  const bg = tasks.filter((t) => t.group > 1);
  const left = bg.filter((t) => t.state === "pending" || t.state === "active");
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (phase !== "entered" || left.length) return;
    const id = window.setTimeout(() => setHidden(true), 2200);
    return () => window.clearTimeout(id);
  }, [phase, left.length]);
  if (phase !== "entered" || !bg.length || hidden) return null;
  const done = bg.length - left.length;
  const active = left.find((t) => t.state === "active");
  return (
    <p className={`archive-sync ${left.length ? "" : "is-done"}`} role="status">
      <span aria-hidden className="archive-sync-dot" />
      {left.length ? `Archive sync ${done}/${bg.length}${active ? ` · ${active.label}` : ""}` : "Archive fully prepared"}
    </p>
  );
}
