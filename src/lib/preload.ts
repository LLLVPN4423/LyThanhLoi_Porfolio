"use client";

import { boot, withTimeout, type StageEvent } from "./boot";
import { isDepthEnabled } from "@/three/depthStore";

/**
 * Staged asset preparation behind the MYTHOS loader.
 *
 * Group 1 (gates entry): shell, the first realm's typefaces, three.js, the WebGL
 * context, the GPU material bakes the first realm samples, and that realm's scene
 * (module → build → shader compile → first frame, reported by the engine).
 * Group 2 (while the first scene compiles, then after entry): next realms' modules + faces.
 * Group 3 (idle, after entry): far realms' modules, faces and network-only warmups.
 * Scenes other than the first are still built lazily by the engine's proximity scheduler.
 */

type Realm = "gateway" | "identity" | "tech" | "vault" | "tree" | "nexus";

const REALM_NAME: Record<Realm, string> = {
  gateway: "Gateway",
  identity: "Identity",
  tech: "Tech Core",
  vault: "Vault",
  tree: "World Tree",
  nexus: "Nexus",
};

type MatKey = "studio" | "room" | "leaves" | "marble" | "gold" | "goldPolished" | "tiles" | "bronze" | "obsidian" | "machined" | "steel" | "concrete" | "bark" | "moss" | "rock";

/** What each scene samples from the shared library at build time (see src/three/scenes/*). */
const REALM_MATS: Record<Realm, MatKey[]> = {
  gateway: ["studio", "marble", "gold", "goldPolished", "tiles"],
  identity: ["studio", "bronze", "gold", "goldPolished", "obsidian"],
  tech: ["studio", "machined", "gold", "goldPolished", "steel"],
  vault: ["studio", "concrete"],
  tree: ["room", "bark", "gold", "goldPolished", "moss", "rock", "leaves"],
  nexus: ["room", "rock", "moss", "marble", "gold", "goldPolished", "leaves"],
};

const SCENE_MODULE: Record<Realm, () => Promise<unknown>> = {
  gateway: () => import("@/three/scenes/gateway"),
  identity: () => import("@/three/scenes/identity"),
  tech: () => import("@/three/scenes/tech"),
  vault: () => import("@/three/scenes/vault"),
  tree: () => import("@/three/scenes/tree"),
  nexus: () => import("@/three/scenes/nexus"),
};

/** Faces each realm sets in type (next/font CSS variables + weights used in realms.css). */
const REALM_FACES: Record<Realm, Array<[string, string[], string?]>> = {
  gateway: [
    ["--font-gateway", ["300", "700", "800"]],
    ["--font-ibm-plex-mono", ["400", "500"]],
    ["--font-manrope", ["400"]],
    ["--font-space-grotesk", ["500"]],
  ],
  identity: [["--font-identity", ["300", "400"]], ["--font-identity", ["400"], "italic"], ["--font-carved", ["400"]]],
  tech: [["--font-tech", ["300", "500", "700"]]],
  vault: [["--font-vault", ["400"]]],
  tree: [["--font-runic", ["400"]], ["--font-carved", ["400", "600"]]],
  nexus: [["--font-nexus", ["300", "400"]], ["--font-nexus", ["300"], "italic"]],
};

const ORDER: Realm[] = ["gateway", "identity", "tech", "vault", "tree", "nexus"];

let started = false;

function idle(timeout = 1200) {
  return new Promise<void>((r) => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(() => r(), { timeout });
    else setTimeout(r, 60);
  });
}

function frame() {
  return new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
}

/** The realm whose stage is on screen at boot (reloads restore scroll; hashes deep-link). */
function bootRealm(): Realm {
  const mid = window.innerHeight / 2;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-boot-key]"))) {
    const r = el.getBoundingClientRect();
    if (r.top <= mid && r.bottom >= mid * 0.4) return el.dataset.bootKey as Realm;
  }
  return "gateway";
}

async function loadFaces(specs: Array<[string, string[], string?]>) {
  const css = getComputedStyle(document.documentElement);
  const queries: string[] = [];
  for (const [v, weights, style] of specs) {
    const family = css.getPropertyValue(v).trim();
    if (!family) continue;
    for (const w of weights) queries.push(`${style ?? "normal"} ${w} 1em ${family}`);
  }
  const cached = queries.every((q) => document.fonts.check(q));
  const faces = await Promise.all(queries.map((q) => document.fonts.load(q)));
  return { cached, faces: faces.reduce((a, f) => a + f.length, 0) };
}

/** Bytes come from Resource Timing: transferSize 0 with a body means a cache hit. */
function watchNetwork() {
  let bytes = 0;
  let requests = 0;
  let cached = 0;
  const seen = new WeakSet<PerformanceEntry>();
  const add = (list: PerformanceEntryList) => {
    for (const e of list as PerformanceResourceTiming[]) {
      if (seen.has(e)) continue;
      seen.add(e);
      requests++;
      if (e.transferSize === 0 && e.decodedBodySize > 0) cached++;
      bytes += e.transferSize || 0;
    }
    boot.net({ bytes, requests, cached });
  };
  const nav = performance.getEntriesByType("navigation") as PerformanceResourceTiming[];
  add(nav);
  add(performance.getEntriesByType("resource"));
  let po: PerformanceObserver | null = null;
  try {
    po = new PerformanceObserver((l) => add(l.getEntries()));
    po.observe({ type: "resource", buffered: false });
  } catch {
    /* Resource Timing unavailable — the ledger simply stays at its last value */
  }
  return () => po?.disconnect();
}

type EngineMod = typeof import("@/three/engine");

async function bakeMaterials(id: string, mod: EngineMod, keys: MatKey[]) {
  const { lib } = mod.getEngine();
  let i = 0;
  for (const k of keys) {
    if (k === "studio") lib.studio();
    else if (k === "room") lib.room();
    else if (k === "leaves") lib.leaves();
    else lib.get(k);
    boot.part(id, ++i / keys.length);
    // Each bake compiles a program and renders three passes; give the loader its frame back.
    await frame();
  }
}

/** Mirrors the engine's lifecycle for the boot realm's stage into one weighted task. */
function trackScene(id: string, realm: Realm) {
  const PART: Record<StageEvent, number> = { loading: 0.08, building: 0.3, compiling: 0.72, live: 1, failed: 1 };
  return new Promise<void>((resolve) => {
    let done = false;
    const apply = (ev: StageEvent) => {
      if (done) return;
      boot.start(id);
      if (ev === "live" || ev === "failed") {
        done = true;
        off();
        boot.finish(id, ev === "live" ? "done" : "failed", ev === "failed" ? "static fallback" : undefined);
        resolve();
        return;
      }
      boot.part(id, PART[ev]);
    };
    const off = boot.onStage((key, ev) => key === realm && apply(ev));
    const now = boot.get().stages[realm];
    if (now) apply(now);
  });
}

export function startBoot() {
  if (started) return;
  started = true;
  document.documentElement.dataset.mythos = boot.get().phase;
  (window as Window & { __mythosBoot?: unknown }).__mythosBoot = { get: boot.get };
  const stopNet = watchNetwork();
  const depth = isDepthEnabled();
  const first = bootRealm();
  const firstName = REALM_NAME[first];
  const later = ORDER.filter((r) => r !== first);
  const next = later.slice(0, 3);
  const far = later.slice(3);

  boot.register([
    { id: "shell", label: "Archive shell", group: 1, weight: 1 },
    { id: "fonts", label: `${firstName} typefaces`, group: 1, weight: 1 },
    ...(depth
      ? ([
          { id: "three", label: "Rendering core · three.js", group: 1, weight: 3 },
          { id: "engine", label: "WebGL context · quality tier", group: 1, weight: 1 },
          { id: "materials", label: `${firstName} materials · GPU bakes`, group: 1, weight: 3 },
          { id: "scene", label: `${firstName} scene · build + shaders`, group: 1, weight: 4 },
        ] as const)
      : []),
    ...next.flatMap((r) => [
      ...(depth ? [{ id: `mod-${r}`, label: `${REALM_NAME[r]} module`, group: 2 as const, weight: 1 }] : []),
      { id: `faces-${r}`, label: `${REALM_NAME[r]} typefaces`, group: 2 as const, weight: 1 },
    ]),
    ...far.flatMap((r) => [
      ...(depth ? [{ id: `mod-${r}`, label: `${REALM_NAME[r]} module`, group: 3 as const, weight: 1 }] : []),
      { id: `faces-${r}`, label: `${REALM_NAME[r]} typefaces`, group: 3 as const, weight: 1 },
    ]),
    ...(depth ? [{ id: "sky", label: "Nexus sky · HDRI (network warm-up)", group: 3 as const, weight: 1 }] : []),
  ]);

  boot.start("shell");
  boot.finish("shell");

  const fontsP = boot.run("fonts", () => loadFaces(REALM_FACES[first]), {
    timeoutMs: 6000,
    note: (r) => (r.cached ? "cached" : `${r.faces} faces`),
  });

  let engineMod: EngineMod | undefined;
  const sceneP = depth
    ? (async () => {
        const sceneTask = trackScene("scene", first);
        const three = await boot.run("three", () => import("three"), { timeoutMs: 30000 });
        if (!three) {
          boot.finish("engine", "skipped");
          boot.finish("materials", "skipped");
          boot.finish("scene", "failed", "static fallback");
          return;
        }
        engineMod = await boot.run(
          "engine",
          async () => {
            const m = await import("@/three/engine");
            const e = m.getEngine();
            // Only the on-screen realm builds while the loader runs; neighbours wait for entry.
            e.holdBuilds(boot.whenPhase("entered").then(() => idle(2000)));
            return m;
          },
          { timeoutMs: 20000, note: (m) => m.getEngine().quality },
        );
        if (!engineMod) {
          boot.finish("materials", "skipped");
          boot.finish("scene", "failed", "static fallback");
          return;
        }
        const mod = engineMod;
        await boot.run("materials", () => bakeMaterials("materials", mod, REALM_MATS[first]));
        await withTimeout(sceneTask, 45000).catch(() => boot.finish("scene", "failed", "timed out"));
      })()
    : Promise.resolve();

  // Group 2 starts once the first scene's network work is done (it is GPU-bound from here).
  const group2 = async () => {
    await Promise.race([
      new Promise<void>((r) => {
        const off = boot.onStage((key, ev) => {
          if (key === first && ev !== "loading") {
            off();
            r();
          }
        });
        const now = boot.get().stages[first];
        if (now && now !== "loading") {
          off();
          r();
        }
      }),
      boot.whenPhase("ready"),
    ]);
    for (const r of next) {
      await idle();
      // The portal hand-off owns the main thread; resume once the Gateway is reached.
      if (boot.get().phase === "entering") await boot.whenPhase("entered");
      await boot.run(`faces-${r}`, () => loadFaces(REALM_FACES[r]), { timeoutMs: 8000, note: (x) => (x.cached ? "cached" : undefined) });
      if (depth) await boot.run(`mod-${r}`, () => SCENE_MODULE[r](), { timeoutMs: 30000 });
    }
  };

  // Group 3 waits for entry and the transition to finish, then trickles in at idle priority.
  const group3 = async () => {
    await boot.whenPhase("entered");
    await idle(3000);
    for (const r of far) {
      await idle();
      await boot.run(`faces-${r}`, () => loadFaces(REALM_FACES[r]), { timeoutMs: 8000, note: (x) => (x.cached ? "cached" : undefined) });
      if (depth) await boot.run(`mod-${r}`, () => SCENE_MODULE[r](), { timeoutMs: 30000 });
    }
    if (depth) {
      const tier = engineMod?.getEngine().tier;
      if (tier === "low") boot.finish("sky", "skipped", "not used on this tier");
      else {
        await idle();
        // Network only: decoding + PMREM stay lazy until the Nexus scene is built.
        await boot.run(
          "sky",
          async () => {
            const res = await fetch("/3d/assets/hdri/industrial_sunset_puresky_1k.hdr", { priority: "low" } as RequestInit);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            await res.arrayBuffer();
          },
          { timeoutMs: 30000 },
        );
      }
    }
  };

  void Promise.all([fontsP, sceneP, group2(), group3()]).finally(() => {
    // Keep the ledger accurate a moment longer for late lazy requests, then stop observing.
    setTimeout(stopNet, 4000);
  });
}
