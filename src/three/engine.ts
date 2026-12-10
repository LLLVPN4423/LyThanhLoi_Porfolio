import * as THREE from "three";
import { MaterialLibrary } from "./lib";
import type { SceneEnv, SceneFactory, SceneHandle, StageCtx, Tier } from "./types";

/**
 * One WebGL context for the whole page. Each DimensionStage owns a plain 2D canvas;
 * the engine renders visible stages into the shared drawing buffer and copies the
 * region into the stage canvas, so DOM layering, CSS masks and anchors stay intact.
 */

export type ViewOptions<S> = {
  host: HTMLElement;
  load: () => Promise<{ default: SceneFactory<S> }>;
  getState: () => S;
  ctx: StageCtx;
  onAnchors: () => void;
  onLive: (live: boolean) => void;
};

type View<S = unknown> = ViewOptions<S> & {
  canvas: HTMLCanvasElement;
  c2d: CanvasRenderingContext2D;
  handle: SceneHandle<S> | null;
  building: boolean;
  visible: boolean;
  near: number;
  dirty: boolean;
  settled: boolean;
  lastStep: number;
  lastDraw: number;
  lastShadow: number;
  lastUsed: number;
  pw: number;
  ph: number;
  io: IntersectionObserver;
  removed: boolean;
};

export type ViewHandle = { invalidate(): void; scrolled(): void; remove(): void };

function detectTier(gl: WebGL2RenderingContext | WebGLRenderingContext): Tier {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return "low";
  if (coarse || window.innerWidth < 768 || cores <= 4 || mem <= 4) return "low";
  if ((window.devicePixelRatio || 1) >= 2 && window.screen.width * (window.devicePixelRatio || 1) > 3000) return "medium";
  return "high";
}

const DPR_CAP: Record<Tier, number> = { high: 1.5, medium: 1.25, low: 1.35 };
const DPR_FLOOR: Record<Tier, number> = { high: 0.85, medium: 0.8, low: 0.75 };
const MAX_LIVE: Record<Tier, number> = { high: 6, medium: 6, low: 3 };
/** Shadow casters only move with slow ambient sway; 15 Hz (30 Hz mid-transition) reads as continuous. */
const SHADOW_HZ = 15;

class Engine {
  readonly canvas = document.createElement("canvas");
  readonly renderer: THREE.WebGLRenderer;
  readonly tier: Tier;
  readonly lib: MaterialLibrary;
  readonly env: SceneEnv;
  private views = new Set<View>();
  private raf = 0;
  private last = 0;
  private dpr: number;
  private ema = 8;
  private frameEma = 16.7;
  private lastAdapt = 0;
  private slowFor = 0;
  private fastFor = 0;
  private queue = Promise.resolve();
  private bw = 1;
  private bh = 1;
  private buildingCount = 0;
  /** Scene builds and shader compiles stall frames; they must not read as GPU load. */
  private quietUntil = 0;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    const gl = this.renderer.getContext();
    this.tier = detectTier(gl);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = this.tier !== "low";
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Shadow maps live in light space: camera parallax never invalidates them. Each
    // view refreshes its own maps at SHADOW_HZ (see draw) instead of every frame.
    this.renderer.shadowMap.autoUpdate = false;
    // Refraction behind glass is soft anyway; the 0.75× pass saves ~45% of its fill.
    this.renderer.transmissionResolutionScale = 0.75;
    this.dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP[this.tier]);
    this.lib = new MaterialLibrary(this.renderer, this.tier);
    this.env = {
      renderer: this.renderer,
      tier: this.tier,
      lib: this.lib,
      yieldFrame: () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))),
    };
    this.canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    document.addEventListener("visibilitychange", () => this.kick());
  }

  get pixelRatio() {
    return this.dpr;
  }

  add<S>(opts: ViewOptions<S>): ViewHandle {
    const canvas = document.createElement("canvas");
    canvas.className = "dim-canvas";
    canvas.setAttribute("aria-hidden", "true");
    opts.host.appendChild(canvas);
    const c2d = canvas.getContext("2d", { alpha: true })!;
    const view = {
      ...opts,
      canvas,
      c2d,
      handle: null,
      building: false,
      visible: false,
      near: Infinity,
      dirty: true,
      settled: false,
      lastStep: performance.now(),
      lastDraw: 0,
      lastShadow: 0,
      lastUsed: performance.now(),
      pw: 0,
      ph: 0,
      removed: false,
    } as unknown as View<S>;
    view.ctx.tier = this.tier;
    view.ctx.lite = this.tier === "low";
    view.ctx.dpr = this.dpr;
    view.io = new IntersectionObserver(
      ([e]) => {
        view.visible = e.isIntersecting;
        if (view.visible) {
          view.dirty = true;
          this.kick();
        }
        this.schedule();
      },
      { rootMargin: "8% 0px" },
    );
    view.io.observe(opts.host);
    this.views.add(view as View);
    this.schedule();
    return {
      invalidate: () => {
        view.dirty = true;
        this.kick();
      },
      scrolled: () => {
        if (!view.handle?.scrollLinked) return;
        view.dirty = true;
        this.kick();
      },
      remove: () => this.remove(view as View),
    };
  }

  private remove(view: View) {
    view.removed = true;
    view.io.disconnect();
    view.handle?.dispose();
    view.handle = null;
    view.canvas.remove();
    this.views.delete(view);
  }

  /** Builds scenes one at a time: visible first, then by distance; trims to the tier budget. */
  private schedule() {
    this.queue = this.queue.then(async () => {
      for (;;) {
        const vh = window.innerHeight || 1;
        for (const v of this.views) {
          const r = v.host.getBoundingClientRect();
          v.near = v.visible ? 0 : Math.max(0, r.top > vh ? r.top - vh : -r.bottom) / vh;
        }
        const pending = [...this.views]
          .filter((v) => !v.handle && !v.building && !v.removed)
          .sort((a, b) => a.near - b.near);
        const reach = this.tier === "low" ? 1.2 : 3;
        const next = pending.find((v) => v.near <= reach);
        if (!next) break;
        if (next.near > 0) await idle();
        await this.build(next);
        this.trim();
      }
    });
  }

  private async build(view: View) {
    view.building = true;
    this.buildingCount++;
    try {
      const mod = await view.load();
      if (view.removed) return;
      this.measure(view);
      const handle = await mod.default(this.env, view.ctx, view.getState());
      if (view.removed) {
        handle.dispose();
        return;
      }
      handle.resize(view.ctx.width, view.ctx.height);
      handle.update(0, view.getState(), view.ctx);
      await handle.prepare?.(this.renderer);
      if (view.removed) {
        handle.dispose();
        return;
      }
      view.handle = handle;
      view.dirty = true;
      view.lastShadow = 0;
      view.lastUsed = performance.now();
      view.onLive(true);
      this.kick();
    } catch (err) {
      console.warn("[mythos-depth] scene unavailable", err);
    } finally {
      view.building = false;
      this.buildingCount--;
      this.quietUntil = performance.now() + 800;
    }
  }

  private trim() {
    const live = [...this.views].filter((v) => v.handle);
    const max = MAX_LIVE[this.tier];
    if (live.length <= max) return;
    live
      .filter((v) => !v.visible)
      .sort((a, b) => b.near - a.near || a.lastUsed - b.lastUsed)
      .slice(0, live.length - max)
      .forEach((v) => {
        v.handle?.dispose();
        v.handle = null;
        v.onLive(false);
      });
  }

  private measure(v: View) {
    const r = v.host.getBoundingClientRect();
    v.ctx.width = Math.max(1, r.width);
    v.ctx.height = Math.max(1, r.height);
    v.ctx.aspect = v.ctx.width / v.ctx.height;
    const vh = window.innerHeight || 1;
    v.ctx.scroll = (vh / 2 - (r.top + r.height / 2)) / vh;
  }

  kick() {
    if (this.raf || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    const active = [...this.views].filter((v) => v.visible && v.handle);
    if (!active.length || document.hidden) return;
    const frameMs = now - this.last;
    const dt = Math.min(0.05, frameMs / 1000);
    this.last = now;

    // Phase 1 — layout reads only.
    for (const v of active) {
      const w0 = v.ctx.width;
      const h0 = v.ctx.height;
      this.measure(v);
      if (w0 !== v.ctx.width || h0 !== v.ctx.height) {
        v.handle!.resize(v.ctx.width, v.ctx.height);
        v.dirty = true;
      }
    }

    // Phase 2 — simulate + render.
    const workStart = performance.now();
    let rendered = false;
    let wantsMore = false;
    for (const v of active) {
      const h = v.handle!;
      // Settled scenes with ambient life advance at their own reduced rate.
      const hz = v.ctx.reduced ? 0 : (h.idleHz ?? 0);
      const ambientDue = hz > 0 && now - v.lastDraw >= 1000 / hz - 4;
      const step = v.settled && !v.dirty && !v.ctx.drag.active && !ambientDue ? 0 : (now - v.lastStep) / 1000;
      if (step === 0) {
        if (hz > 0) wantsMore = true;
        continue;
      }
      const animating = h.update(Math.min(v.settled ? 0.4 : 0.05, Math.max(dt, step)), v.getState(), v.ctx);
      v.lastStep = now;
      // Final frame of a transition: make sure shadows match the resting pose.
      if (!animating && !v.settled) v.lastShadow = 0;
      v.settled = !animating;
      if (!v.settled || hz > 0) wantsMore = true;
      v.dirty = false;
      v.lastUsed = now;
      v.lastDraw = now;
      this.draw(v);
      rendered = true;
    }

    // Phase 3 — DOM writes only.
    for (const v of active) v.onAnchors();

    if (rendered) this.adapt(frameMs, performance.now() - workStart);
    if (wantsMore) this.raf = requestAnimationFrame(this.tick);
  };

  private draw(v: View) {
    const pw = Math.max(1, Math.round(v.ctx.width * this.dpr));
    const ph = Math.max(1, Math.round(v.ctx.height * this.dpr));
    v.ctx.dpr = this.dpr;
    if (pw > this.bw || ph > this.bh) {
      this.bw = Math.max(this.bw, pw);
      this.bh = Math.max(this.bh, ph);
      this.renderer.setSize(this.bw, this.bh, false);
    }
    if (v.pw !== pw || v.ph !== ph) {
      v.canvas.width = pw;
      v.canvas.height = ph;
      v.pw = pw;
      v.ph = ph;
    }
    const r = this.renderer;
    const now = performance.now();
    r.shadowMap.needsUpdate = now - v.lastShadow >= 1000 / (v.settled ? SHADOW_HZ : SHADOW_HZ * 2) - 4;
    if (r.shadowMap.needsUpdate) v.lastShadow = now;
    r.setViewport(0, 0, pw, ph);
    r.setScissor(0, 0, pw, ph);
    r.setScissorTest(true);
    v.handle!.render(r, pw, ph);
    v.c2d.globalCompositeOperation = "copy";
    v.c2d.drawImage(this.canvas, 0, this.bh - ph, pw, ph, 0, 0, pw, ph);
  }

  /** Adaptive resolution: trade pixels for frame time before touching scene detail.
   *  Driven by the engine's own simulate+render time (the 2D copy waits on the GPU),
   *  not the rAF interval — scroll/layout jank elsewhere on the page must not cost pixels. */
  private adapt(frameMs: number, workMs: number) {
    const now = performance.now();
    const since = Math.min(100, now - this.lastAdapt);
    this.lastAdapt = now;
    if (frameMs > 200 || this.buildingCount > 0 || now < this.quietUntil) return;
    this.frameEma += (frameMs - this.frameEma) * 0.08;
    this.ema += (workMs - this.ema) * 0.08;
    if (this.ema > 12) {
      this.slowFor += since;
      this.fastFor = 0;
    } else if (this.ema < 6.5) {
      this.fastFor += since;
      this.slowFor = 0;
    } else {
      this.slowFor = 0;
      this.fastFor = 0;
    }
    const cap = Math.min(window.devicePixelRatio || 1, DPR_CAP[this.tier]);
    if (this.slowFor > 1200 && this.dpr > DPR_FLOOR[this.tier]) {
      this.dpr = Math.max(DPR_FLOOR[this.tier], +(this.dpr * 0.85).toFixed(3));
      this.slowFor = 0;
    } else if (this.fastFor > 5000 && this.dpr < cap) {
      this.dpr = Math.min(cap, +(this.dpr * 1.1).toFixed(3));
      this.fastFor = 0;
    }
  }

  stats() {
    const info = this.renderer.info;
    return {
      tier: this.tier,
      dpr: this.dpr,
      buffer: [this.bw, this.bh],
      views: this.views.size,
      liveScenes: [...this.views].filter((v) => v.handle).length,
      visible: [...this.views].filter((v) => v.visible && v.handle).length,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      calls: info.render.calls,
      triangles: info.render.triangles,
      frameEma: +this.frameEma.toFixed(2),
      workEma: +this.ema.toFixed(2),
    };
  }
}

function idle() {
  return new Promise<void>((r) => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
      .requestIdleCallback;
    if (ric) ric(() => r(), { timeout: 1500 });
    else setTimeout(r, 120);
  });
}

let engine: Engine | null = null;

export function getEngine() {
  if (!engine) {
    engine = new Engine();
    (window as Window & { __mythosEngine?: Engine }).__mythosEngine = engine;
  }
  return engine;
}
