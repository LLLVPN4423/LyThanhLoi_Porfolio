"use client";

/**
 * Rendering quality for the 2.5D layer. No `three` import: the loader and navigation
 * read this before the engine chunk exists.
 *
 * Viewport size never enters here — composition is CSS's job. Quality comes from what
 * the GPU reports (WebGL2, limits, renderer family, performance caveat), CPU/memory
 * hints, the device pixel load, and — once the engine runs — measured frame cost.
 */

import { useSyncExternalStore } from "react";
import type { Tier } from "./types";

export type QualityTier = "cinematic" | "balanced" | "performance" | "fallback";
export type QualityPref = "auto" | "high" | "balanced" | "performance";

export type Caps = {
  webgl: 0 | 1 | 2;
  /** Context only obtainable without failIfMajorPerformanceCaveat (software / blocklisted GPU). */
  caveat: boolean;
  gpu: string;
  maxTex: number;
  cores: number | null;
  memory: number | null;
  dpr: number;
  screenPx: number;
};

export type QualitySnapshot = {
  pref: QualityPref;
  /** What the capability score allows (ceiling for automatic recovery). */
  detected: QualityTier;
  /** What is rendering now (detected → runtime step-downs, or the manual choice). */
  tier: QualityTier;
  /** Why the current tier differs from the detected one ("" when it doesn't). */
  reason: string;
  /** `?quality=` testing override in effect. */
  forced: boolean;
  score: number;
};

const PREF_KEY = "mythos-2.5d-quality";
const FAIL_KEY = "mythos-2.5d-gl-failures";
const ORDER: QualityTier[] = ["fallback", "performance", "balanced", "cinematic"];
export const TIER_OF: Record<Exclude<QualityTier, "fallback">, Tier> = { cinematic: "high", balanced: "medium", performance: "low" };
const PREF_TIER: Record<Exclude<QualityPref, "auto">, QualityTier> = { high: "cinematic", balanced: "balanced", performance: "performance" };

let caps: Caps | null = null;
let snap: QualitySnapshot | null = null;
const listeners = new Set<() => void>();

const rank = (t: QualityTier) => ORDER.indexOf(t);
export const lowerOf = (a: QualityTier, b: QualityTier) => (rank(a) <= rank(b) ? a : b);
export const stepDown = (t: QualityTier): QualityTier => ORDER[Math.max(0, rank(t) - 1)];
export const stepUp = (t: QualityTier): QualityTier => ORDER[Math.min(ORDER.length - 1, rank(t) + 1)];

/** One throwaway context: is WebGL there, at what level, and what does the GPU report. */
export function probeCaps(): Caps {
  if (caps) return caps;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const out: Caps = {
    webgl: 0,
    caveat: false,
    gpu: "",
    maxTex: 0,
    cores: nav.hardwareConcurrency ?? null,
    memory: nav.deviceMemory ?? null,
    dpr: window.devicePixelRatio || 1,
    screenPx: Math.round(window.screen.width * window.screen.height * (window.devicePixelRatio || 1) ** 2),
  };
  try {
    const canvas = document.createElement("canvas");
    const strict = { failIfMajorPerformanceCaveat: true } as WebGLContextAttributes;
    let gl: WebGL2RenderingContext | WebGLRenderingContext | null = canvas.getContext("webgl2", strict);
    out.webgl = gl ? 2 : 0;
    if (!gl) {
      gl = canvas.getContext("webgl", strict);
      if (gl) out.webgl = 1;
    }
    if (!gl) {
      const c2 = document.createElement("canvas");
      gl = c2.getContext("webgl2") ?? c2.getContext("webgl");
      if (gl) {
        out.caveat = true;
        out.webgl = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? 2 : 1;
      }
    }
    if (gl) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      out.gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
      out.maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    out.webgl = 0;
  }
  caps = out;
  return out;
}

/** GPU family hint from the renderer string: [score delta, ceiling]. Strings can be masked; never decisive alone. */
function gpuHint(gpu: string): [number, QualityTier] {
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/.test(g)) return [-6, "performance"];
  if (/geforce|nvidia|quadro|rtx|gtx/.test(g)) return [2, "cinematic"];
  if (/radeon\s*(rx|pro|r9|vii)|amd radeon rx/.test(g)) return [2, "cinematic"];
  if (/apple m\d|apple, angle metal renderer: apple m/.test(g)) return [2, "cinematic"];
  if (/\barc\b/.test(g)) return [1, "cinematic"];
  if (/radeon|vega/.test(g)) return [0, "cinematic"];
  if (/iris/.test(g)) return [0, "cinematic"];
  if (/intel|uhd|hd graphics/.test(g)) return [-1, "cinematic"];
  // Mobile GPU families: thermals and shared bandwidth cap them at Balanced however fast they look.
  if (/adreno.*\b(7\d\d|8\d\d)\b|immortalis|mali-g7[1-9]\d|mali-g[89]\d\d|xclipse/.test(g)) return [0, "balanced"];
  if (/adreno.*\b6\d\d\b|mali-g[67]\d/.test(g)) return [-1, "balanced"];
  if (/adreno|mali|powervr|videocore|tegra/.test(g)) return [-2, "performance"];
  if (/apple gpu/.test(g)) return [0, "balanced"];
  return [0, "cinematic"];
}

export function classify(c: Caps): { tier: QualityTier; score: number } {
  if (!c.webgl) return { tier: "fallback", score: -99 };
  const [hint, ceiling] = gpuHint(c.gpu);
  let s = hint;
  s += c.webgl === 2 ? 1 : -2;
  if (c.caveat) s -= 4;
  if (c.maxTex >= 16384) s += 1;
  else if (c.maxTex && c.maxTex <= 4096) s -= 2;
  if (c.cores !== null) s += c.cores >= 8 ? 1 : c.cores <= 2 ? -2 : c.cores <= 4 ? -1 : 0;
  if (c.memory !== null) s += c.memory <= 2 ? -2 : c.memory <= 4 ? -1 : 0;
  // Fill rate: a 4K-class drawing surface costs far more per stage at the same CSS size.
  if (c.screenPx > 8.2e6) s -= 1;
  const byScore: QualityTier = s >= 3 ? "cinematic" : s >= 1 ? "balanced" : "performance";
  return { tier: lowerOf(byScore, ceiling), score: s };
}

function readPref(): QualityPref {
  try {
    const v = window.localStorage.getItem(PREF_KEY);
    if (v === "high" || v === "balanced" || v === "performance") return v;
  } catch {
    /* private mode */
  }
  return "auto";
}

function urlOverride(): QualityTier | null {
  const q = new URLSearchParams(window.location.search).get("quality");
  if (q === "cinematic" || q === "high") return "cinematic";
  if (q === "balanced" || q === "performance" || q === "fallback") return q;
  return null;
}

function failures(): number {
  try {
    return Number(window.sessionStorage.getItem(FAIL_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeAttr(t: QualityTier) {
  document.documentElement.dataset.q = t;
}

function init(): QualitySnapshot {
  const c = probeCaps();
  const { tier: detected, score } = classify(c);
  const pref = readPref();
  const forcedTier = urlOverride();
  let tier: QualityTier;
  let reason = "";
  if (forcedTier) {
    tier = forcedTier;
    reason = "url override";
  } else if (pref === "auto") {
    tier = detected;
  } else {
    // Manual choices are honoured, except where the device cannot run them at all.
    tier = PREF_TIER[pref];
    if (detected === "fallback") {
      tier = "fallback";
      reason = "WebGL unavailable";
    } else if (c.caveat && rank(tier) > rank("performance")) {
      tier = "performance";
      reason = "software renderer";
    }
  }
  if (!forcedTier && tier !== "fallback" && failures() >= 2) {
    tier = "fallback";
    reason = "GPU context lost repeatedly";
  }
  return { pref, detected, tier, reason, forced: !!forcedTier, score };
}

export function getQuality(): QualitySnapshot {
  if (!snap) {
    snap = init();
    writeAttr(snap.tier);
  }
  return snap;
}

function set(next: Partial<QualitySnapshot>) {
  snap = { ...getQuality(), ...next };
  writeAttr(snap.tier);
  listeners.forEach((l) => l());
}

export function subscribeQuality(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const SERVER: QualitySnapshot = { pref: "auto", detected: "balanced", tier: "balanced", reason: "", forced: false, score: 0 };

export function useQuality(): QualitySnapshot {
  return useSyncExternalStore(subscribeQuality, getQuality, () => SERVER);
}

/** User preference from the navigation control (persisted). */
export function setQualityPref(pref: QualityPref) {
  try {
    if (pref === "auto") window.localStorage.removeItem(PREF_KEY);
    else window.localStorage.setItem(PREF_KEY, pref);
  } catch {
    /* in-memory only */
  }
  const cur = getQuality();
  let tier = pref === "auto" ? cur.detected : PREF_TIER[pref];
  let reason = "";
  if (cur.detected === "fallback") {
    tier = "fallback";
    reason = "WebGL unavailable";
  } else if (probeCaps().caveat && rank(tier) > rank("performance")) {
    tier = "performance";
    reason = "software renderer";
  }
  set({ pref, tier, reason, forced: false });
}

/** Engine-driven change (runtime adaptation). Never raises above the detected tier in Auto. */
export function reportRuntimeTier(tier: QualityTier, reason: string) {
  const cur = getQuality();
  if (cur.tier === tier) return;
  set({ tier, reason });
}

/** Context loss or build failure: two in a session and the 2D fallback takes over. */
export function reportGpuFailure(kind: string) {
  const n = failures() + 1;
  try {
    window.sessionStorage.setItem(FAIL_KEY, String(n));
  } catch {
    /* ignore */
  }
  if (n >= 2 && getQuality().tier !== "fallback") set({ tier: "fallback", reason: `${kind} ×${n}` });
}

/** Visitor asked for depth again after a forced fallback: clear the failure count and retry. */
export function clearGpuFailures() {
  try {
    window.sessionStorage.removeItem(FAIL_KEY);
  } catch {
    /* ignore */
  }
  const cur = getQuality();
  if (cur.tier === "fallback" && cur.detected !== "fallback") {
    set({ tier: cur.pref === "auto" ? cur.detected : PREF_TIER[cur.pref], reason: "" });
  }
}

export function internalTier(t: QualityTier): Tier {
  return t === "fallback" ? "low" : TIER_OF[t];
}
