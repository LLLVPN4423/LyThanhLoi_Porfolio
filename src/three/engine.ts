import * as THREE from "three";
import { MaterialLibrary } from "./lib";
import {
  getQuality,
  internalTier,
  lowerOf,
  probeCaps,
  reportGpuFailure,
  reportRuntimeTier,
  stepDown,
  stepUp,
  subscribeQuality,
  type QualityTier,
} from "./quality";
import type { SceneEnv, SceneFactory, SceneHandle, StageCtx, Tier } from "./types";

/**
 * One WebGL context for the whole page. Each DimensionStage owns a plain 2D canvas;
 * the engine renders visible stages into the shared drawing buffer and copies the
 * region into the stage canvas, so DOM layering, CSS masks and anchors stay intact.
 */

export type ViewStage = "loading" | "building" | "compiling" | "live" | "failed";

export type ViewOptions<S> = {
  host: HTMLElement;
  load: () => Promise<{ default: SceneFactory<S> }>;
  getState: () => S;
  ctx: StageCtx;
  onAnchors: () => void;
  onLive: (live: boolean) => void;
  /** Build lifecycle (the boot loader reports these for the first realm). */
  onStage?: (stage: ViewStage) => void;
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
  /** Main-thread cost of the last build, so trimming keeps the scenes that are dear to rebuild. */
  buildMs: number;
  pw: number;
  ph: number;
  io: IntersectionObserver;
  removed: boolean;
  /** Per-view resolution scale (0.55…1) driven by this view's own measured cost. */
  scale: number;
  costEma: number;
  slowFor: number;
  fastFor: number;
  lastCost: number;
  measuredAt: number;
  /** Sustained overload at minimum scale: ambient rate and shadow refresh are halved. */
  pressure: boolean;
};

export type ViewHandle = { invalidate(): void; scrolled(): void; remove(): void };

/*
 * Tier knobs. Everything in this table applies live (no rebuild). Geometry density,
 * shadow casting, bake sizes and transmission are chosen when a scene is built, so
 * an automatic step changes them only for scenes built afterwards; a manual change
 * (or a restored context) rebuilds the live scenes at the new tier.
 */
const DPR_CAP: Record<Tier, number> = { high: 1.5, medium: 1.25, low: 1.2 };
/** Device-pixel ceiling per stage: tall stages on 1080p+/hi-DPI screens trade DPR before frame time. */
const PX_BUDGET: Record<Tier, number> = { high: 4.2e6, medium: 2.6e6, low: 1.3e6 };
/** Engine work (simulate + render + copy) per frame, shared between the visible stages. */
const WORK_BUDGET: Record<Tier, number> = { high: 9, medium: 10, low: 12 };
const MIN_SCALE = 0.55;
const MAX_LIVE: Record<Tier, number> = { high: 6, medium: 5, low: 3 };
/** How far below the viewport (in viewport heights) scenes are prepared ahead of time. */
const REACH: Record<Tier, number> = { high: 3, medium: 2, low: 1.2 };
/** Shadow casters only move with slow ambient sway; 15 Hz (30 Hz mid-transition) reads as continuous. */
const SHADOW_HZ: Record<Tier, number> = { high: 15, medium: 12, low: 6 };
/** Ambient (settled) animation rate multiplier on each scene's own idleHz. */
const IDLE_K: Record<Tier, number> = { high: 1, medium: 1, low: 0.6 };
const TRANSMISSION_SCALE: Record<Tier, number> = { high: 0.75, medium: 0.6, low: 0.5 };

/* Runtime tier controller (hysteresis): fast to protect, slow to recover. */
const DOWN_AFTER = 5000;
const UP_AFTER = 30000;
const UP_COOLDOWN = 60000;
const MIN_GAP = 8000;
const SEVERE_AFTER = 10000;

type TierChange = { at: number; from: QualityTier; to: QualityTier; reason: string };

class Engine {
  readonly canvas = document.createElement("canvas");
  readonly renderer: THREE.WebGLRenderer;
  readonly gpu: string;
  lib: MaterialLibrary;
  readonly env: SceneEnv;
  /** Public quality tier currently applied (never "fallback": the engine shuts down instead). */
  private q: QualityTier;
  /** Internal tier for live knobs and for scenes built from now on. */
  tier: Tier;
  /** Tier the material library and shadow setting were created for. */
  private builtTier: Tier;
  private lost = false;
  private disposed = false;
  private distressFor = 0;
  private severeFor = 0;
  private headroomFor = 0;
  private lastSteer = 0;
  private enteredAt = 0;
  private lastTierStep = 0;
  private lastUpStep = 0;
  private buildFailures = 0;
  /** Bumped when the library is replaced: builds started before it are discarded. */
  private gen = 0;
  readonly changes: TierChange[] = [];
  private unsubQuality: () => void;
  private views = new Set<View>();
  private raf = 0;
  private last = 0;
  /** Device DPR capped per tier; each view renders at min(dpr, pixel budget) × its own scale. */
  private dpr: number;
  private ema = 8;
  private frameEma = 16.7;
  /** Shortest sustained frame interval seen — the display's refresh period. */
  private vsync = 16.7;
  private gpuSlowFor = 0;
  private gate: Promise<unknown> = Promise.resolve();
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
    this.gpu = probeCaps().gpu;
    const start = getQuality().tier;
    this.q = start === "fallback" ? "performance" : start;
    this.tier = internalTier(this.q);
    this.builtTier = this.tier;
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Shadow maps live in light space: camera parallax never invalidates them. Each
    // view refreshes its own maps at SHADOW_HZ (see draw) instead of every frame.
    this.renderer.shadowMap.autoUpdate = false;
    this.dpr = 1;
    this.lib = new MaterialLibrary(this.renderer, this.tier);
    this.env = {
      renderer: this.renderer,
      tier: this.tier,
      lib: this.lib,
      yieldFrame: () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))),
    };
    this.applyKnobs();
    this.renderer.shadowMap.enabled = this.tier !== "low";
    this.canvas.addEventListener("webglcontextlost", this.onLost);
    this.canvas.addEventListener("webglcontextrestored", this.onRestored);
    document.addEventListener("visibilitychange", () => this.kick());
    this.unsubQuality = subscribeQuality(this.onQuality);
  }

  /** Live knobs for the current tier: resolution ceiling, refraction pass, budgets. */
  private applyKnobs() {
    this.dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP[this.tier]);
    this.renderer.transmissionResolutionScale = TRANSMISSION_SCALE[this.tier];
    this.env.tier = this.tier;
    for (const v of this.views) {
      v.scale = 1;
      v.pressure = false;
      v.slowFor = v.fastFor = 0;
      v.dirty = true;
    }
  }

  /** Quality changed outside the engine (navigation preference, failure fallback). */
  private onQuality = () => {
    const s = getQuality();
    if (s.tier === this.q) return;
    if (s.tier === "fallback") {
      // DimensionStages unmount their views; release the GPU too.
      this.shutdown();
      return;
    }
    this.log(this.q, s.tier, s.reason || `preference: ${s.pref}`);
    this.q = s.tier;
    this.tier = internalTier(s.tier);
    this.applyKnobs();
    this.rebuildAll();
  };

  /** Drops every scene and the material library, then rebuilds visible-first at the current tier. */
  private rebuildAll() {
    for (const v of this.views) {
      if (!v.handle) continue;
      v.handle.dispose();
      v.handle = null;
      v.onLive(false);
    }
    this.gen++;
    this.lib.dispose();
    this.lib = new MaterialLibrary(this.renderer, this.tier);
    this.env.lib = this.lib;
    this.builtTier = this.tier;
    this.renderer.shadowMap.enabled = this.tier !== "low";
    this.schedule();
  }

  private log(from: QualityTier, to: QualityTier, reason: string) {
    this.changes.push({ at: Math.round(performance.now()), from, to, reason });
    if (this.changes.length > 20) this.changes.shift();
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const v of this.views) v.onLive(false);
    reportGpuFailure("GPU context lost");
  };

  private onRestored = () => {
    this.lost = false;
    if (this.disposed) return;
    // Every GPU object (bakes, PMREMs, programs, buffers) died with the context.
    this.bw = this.bh = 1;
    this.rebuildAll();
  };

  private shutdown() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const v of [...this.views]) this.remove(v);
    this.lib.dispose();
    this.unsubQuality();
    this.renderer.dispose();
    if (engine === this) engine = null;
  }

  get quality() {
    return this.q;
  }

  get pixelRatio() {
    return this.dpr;
  }

  /** Off-screen builds wait for `until` (the visible stage still builds immediately). */
  holdBuilds(until: Promise<unknown>) {
    this.gate = Promise.all([this.gate, until.catch(() => undefined)]);
  }

  private viewDpr(v: View) {
    const px = Math.max(1, v.ctx.width * v.ctx.height);
    return Math.max(0.5, Math.min(this.dpr, Math.sqrt(PX_BUDGET[this.tier] / px)) * v.scale);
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
      buildMs: 0,
      pw: 0,
      ph: 0,
      removed: false,
      scale: 1,
      costEma: 0,
      slowFor: 0,
      fastFor: 0,
      lastCost: 0,
      measuredAt: 0,
      pressure: false,
    } as unknown as View<S>;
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
        if (this.disposed || this.lost) break;
        const reach = REACH[this.tier];
        const next = pending.find((v) => v.near <= reach);
        if (!next) break;
        if (next.near > 0) {
          let g: Promise<unknown>;
          do {
            g = this.gate;
            await g;
          } while (g !== this.gate);
          await idle();
          // Visibility may have changed while waiting: re-rank before building.
          if (next.handle || next.removed) continue;
          if (!next.visible && pending.some((v) => v.visible && v !== next && !v.handle && !v.removed)) continue;
        }
        await this.build(next);
        this.trim();
      }
    });
  }

  private async build(view: View) {
    view.building = true;
    this.buildingCount++;
    const gen = this.gen;
    const stale = () => view.removed || gen !== this.gen || this.disposed;
    try {
      view.onStage?.("loading");
      const mod = await view.load();
      if (view.removed) return;
      if (this.disposed || this.lost) return;
      this.measure(view);
      // Geometry density follows the tier at build time; the library keeps its own.
      view.ctx.tier = this.tier;
      view.ctx.lite = this.tier === "low";
      view.ctx.dpr = this.viewDpr(view);
      view.onStage?.("building");
      const t0 = performance.now();
      const handle = await mod.default(this.env, view.ctx, view.getState());
      view.buildMs = performance.now() - t0;
      if (stale()) {
        handle.dispose();
        return;
      }
      handle.resize(view.ctx.width, view.ctx.height);
      handle.update(0, view.getState(), view.ctx);
      view.onStage?.("compiling");
      await handle.prepare?.(this.renderer);
      if (stale()) {
        handle.dispose();
        return;
      }
      view.handle = handle;
      view.dirty = true;
      view.lastShadow = 0;
      view.lastUsed = performance.now();
      // First frame (shadow maps, transmission targets, texture uploads) before reporting live.
      if (view.visible && !this.lost) {
        this.draw(view);
        await this.env.yieldFrame();
        if (view.removed) return;
      }
      view.onLive(true);
      view.onStage?.("live");
      this.kick();
    } catch (err) {
      console.warn("[mythos-depth] scene unavailable", err);
      view.onStage?.("failed");
      // A chunk that failed to download is a network problem, not a GPU one.
      const chunk = err instanceof Error && /chunk|fetch|import/i.test(`${err.name} ${err.message}`);
      if (!chunk && !this.lost && ++this.buildFailures >= 2) reportGpuFailure("scene build failed");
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
    // A scene that took ~300 ms to build is worth keeping over one a viewport nearer.
    const keep = (v: View) => v.near - Math.min(1, v.buildMs / 300);
    live
      .filter((v) => !v.visible)
      .sort((a, b) => keep(b) - keep(a) || a.lastUsed - b.lastUsed)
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
    if (this.raf || document.hidden || this.lost || this.disposed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    const active = [...this.views].filter((v) => v.visible && v.handle);
    if (!active.length || document.hidden || this.lost || this.disposed) return;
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
    let fullRate = false;
    const drawn: View[] = [];
    for (const v of active) {
      const h = v.handle!;
      // Settled scenes with ambient life advance at their own reduced rate (halved under pressure).
      const hz = v.ctx.reduced ? 0 : (h.idleHz ?? 0) * IDLE_K[this.tier] * (v.pressure ? 0.5 : 1);
      const ambientDue = hz > 0 && now - v.lastDraw >= 1000 / hz - 4;
      const step = v.settled && !v.dirty && !v.ctx.drag.active && !ambientDue ? 0 : (now - v.lastStep) / 1000;
      if (step === 0) {
        if (hz > 0) wantsMore = true;
        continue;
      }
      const t0 = performance.now();
      const animating = h.update(Math.min(v.settled ? 0.4 : 0.05, Math.max(dt, step)), v.getState(), v.ctx);
      v.lastStep = now;
      // Final frame of a transition: make sure shadows match the resting pose.
      if (!animating && !v.settled) v.lastShadow = 0;
      v.settled = !animating;
      if (!v.settled) fullRate = true;
      if (!v.settled || hz > 0) wantsMore = true;
      v.dirty = false;
      v.lastUsed = now;
      v.lastDraw = now;
      this.draw(v);
      v.lastCost = performance.now() - t0;
      drawn.push(v);
      rendered = true;
    }

    // Phase 3 — DOM writes only.
    for (const v of active) v.onAnchors();

    if (rendered) this.adapt(frameMs, performance.now() - workStart, drawn, active.length, fullRate);
    if (wantsMore) this.raf = requestAnimationFrame(this.tick);
  };

  private draw(v: View) {
    const dpr = this.viewDpr(v);
    const pw = Math.max(1, Math.round(v.ctx.width * dpr));
    const ph = Math.max(1, Math.round(v.ctx.height * dpr));
    v.ctx.dpr = dpr;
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
    const shadowHz = SHADOW_HZ[this.tier] * (v.settled ? 1 : 2) * (v.pressure ? 0.5 : 1);
    r.shadowMap.needsUpdate = now - v.lastShadow >= 1000 / shadowHz - 4;
    if (r.shadowMap.needsUpdate) v.lastShadow = now;
    r.setViewport(0, 0, pw, ph);
    r.setScissor(0, 0, pw, ph);
    r.setScissorTest(true);
    v.handle!.render(r, pw, ph);
    v.c2d.globalCompositeOperation = "copy";
    v.c2d.drawImage(this.canvas, 0, this.bh - ph, pw, ph, 0, 0, pw, ph);
  }

  /**
   * Per-view adaptive resolution. Each stage is measured on its own simulate + render +
   * copy time against its share of the work budget, so one heavy realm (the tree's
   * canopy) never costs the light ones pixels. Below MIN_SCALE a view goes under
   * pressure (half ambient rate, half shadow refresh) before anything else degrades.
   * A second signal catches GPU-bound frames, which barely show up in CPU timings:
   * during full-rate animation, a frame interval far above vsync with low CPU work.
   */
  private adapt(frameMs: number, workMs: number, drawn: View[], visible: number, fullRate: boolean) {
    const now = performance.now();
    if (frameMs > 200 || this.buildingCount > 0 || now < this.quietUntil) return;
    // While the loader covers the page the GPU also composites it: measurements would
    // describe the loader, not the realm. Adapt only once the Gateway has settled.
    if (document.documentElement.dataset.mythos !== "entered") {
      this.enteredAt = 0;
      return;
    }
    this.enteredAt ||= now;
    if (now - this.enteredAt < 3000) return;
    this.vsync = frameMs < this.vsync ? Math.max(4, frameMs) : this.vsync + 0.01;
    this.frameEma += (frameMs - this.frameEma) * 0.08;
    this.ema += (workMs - this.ema) * 0.08;
    const share = WORK_BUDGET[this.tier] / Math.max(1, visible);
    for (const v of drawn) {
      const since = v.measuredAt ? Math.min(100, now - v.measuredAt) : 16;
      v.measuredAt = now;
      v.costEma = v.costEma ? v.costEma + (v.lastCost - v.costEma) * 0.1 : v.lastCost;
      if (v.costEma > share) {
        v.slowFor += since;
        v.fastFor = 0;
      } else if (v.costEma < share * 0.5) {
        v.fastFor += since;
        v.slowFor = 0;
      } else {
        v.slowFor = 0;
        v.fastFor = 0;
      }
      if (v.slowFor > 900) {
        v.slowFor = 0;
        if (v.scale > MIN_SCALE) v.scale = Math.max(MIN_SCALE, +(v.scale * 0.87).toFixed(3));
        else v.pressure = true;
      } else if (v.fastFor > 4000) {
        v.fastFor = 0;
        if (v.pressure) v.pressure = false;
        else if (v.scale < 1) v.scale = Math.min(1, +(v.scale * 1.08).toFixed(3));
      }
    }
    // GPU-bound: frames take > 1.9 vsyncs while the CPU side is cheap.
    if (fullRate && frameMs > this.vsync * 1.9 && workMs < frameMs * 0.4) this.gpuSlowFor += frameMs;
    else this.gpuSlowFor = Math.max(0, this.gpuSlowFor - frameMs * 0.5);
    let gpuStuck = false;
    if (this.gpuSlowFor > 1200) {
      this.gpuSlowFor = 0;
      // Fill-rate is the usual culprit: shrink the largest visible stage first.
      const big = drawn.reduce<View | null>((a, v) => (!a || v.pw * v.ph > a.pw * a.ph ? v : a), null);
      if (big && big.scale > MIN_SCALE) big.scale = Math.max(MIN_SCALE, +(big.scale * 0.87).toFixed(3));
      else gpuStuck = true;
    }
    this.steer(now, drawn, fullRate, gpuStuck);
  }

  /**
   * Tier steps, after per-view resolution and pressure have run out. Down: ~5 s of
   * distress (a view pinned at minimum scale under pressure, or GPU-bound at minimum
   * scale). Up (Auto only, never above the detected tier): 30 s of clear headroom and
   * at most once a minute. A manual choice is only overridden by severe, sustained
   * overload (frames > 2.6 vsyncs for 10 s); at Performance that ends in the 2D fallback.
   */
  private steer(now: number, drawn: View[], fullRate: boolean, gpuStuck: boolean) {
    const dt = Math.min(100, now - (this.lastSteer || now));
    this.lastSteer = now;
    const pinned = drawn.some((v) => v.pressure && v.scale <= MIN_SCALE);
    const distress = pinned || gpuStuck;
    this.distressFor = distress ? this.distressFor + dt : Math.max(0, this.distressFor - dt * 0.5);
    const severe = fullRate && this.frameEma > this.vsync * 2.6;
    this.severeFor = severe ? this.severeFor + dt : Math.max(0, this.severeFor - dt);
    const clear =
      !distress &&
      drawn.every((v) => v.scale >= 1 && !v.pressure) &&
      this.frameEma < this.vsync * 1.2 &&
      this.ema < WORK_BUDGET[this.tier] * 0.35;
    this.headroomFor = clear ? this.headroomFor + dt : 0;

    const s = getQuality();
    const auto = s.pref === "auto" && !s.forced;
    if (now - this.lastTierStep < MIN_GAP) return;

    if (this.severeFor > SEVERE_AFTER) {
      this.severeFor = 0;
      if (this.q === "performance") {
        this.log(this.q, "fallback", "sustained overload at Performance");
        reportRuntimeTier("fallback", "sustained overload at Performance");
        return;
      }
      this.stepTo(stepDown(this.q), auto ? "sustained overload" : "severe overload (manual choice protected)", now);
      return;
    }
    if (auto && this.distressFor > DOWN_AFTER && this.q !== "performance") {
      this.stepTo(stepDown(this.q), "frame budget exceeded at minimum resolution", now);
      return;
    }
    if (auto && this.headroomFor > UP_AFTER && now - this.lastUpStep > UP_COOLDOWN) {
      const up = lowerOf(stepUp(this.q), s.detected);
      if (up !== this.q) {
        this.lastUpStep = now;
        this.stepTo(up, "sustained headroom", now);
      }
    }
  }

  private stepTo(to: QualityTier, reason: string, now: number) {
    if (to === this.q || to === "fallback") return;
    this.log(this.q, to, reason);
    this.q = to;
    this.tier = internalTier(to);
    this.lastTierStep = now;
    this.distressFor = this.headroomFor = 0;
    // Live knobs only: visible scenes keep their geometry; later builds use the new tier.
    this.applyKnobs();
    this.trim();
    reportRuntimeTier(to, reason);
    this.kick();
  }

  stats() {
    const info = this.renderer.info;
    return {
      quality: this.q,
      tier: this.tier,
      builtTier: this.builtTier,
      pref: getQuality().pref,
      detected: getQuality().detected,
      score: getQuality().score,
      changes: this.changes,
      lost: this.lost,
      shadows: this.renderer.shadowMap.enabled,
      dpr: this.dpr,
      buffer: [this.bw, this.bh],
      views: this.views.size,
      liveScenes: [...this.views].filter((v) => v.handle).length,
      visible: [...this.views].filter((v) => v.visible && v.handle).length,
      buildMs: [...this.views].map((v) => `${v.host.closest("section")?.id || "?"}:${Math.round(v.buildMs)}${v.handle ? "" : "(off)"}`).join(" "),
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      calls: info.render.calls,
      triangles: info.render.triangles,
      frameEma: +this.frameEma.toFixed(2),
      workEma: +this.ema.toFixed(2),
      vsync: +this.vsync.toFixed(2),
      gpu: this.gpu,
      perView: [...this.views]
        .filter((v) => v.handle)
        .map((v) => ({
          key: v.host.closest<HTMLElement>("[data-boot-key]")?.dataset.bootKey ?? "?",
          visible: v.visible,
          scale: v.scale,
          dpr: +this.viewDpr(v).toFixed(3),
          px: [v.pw, v.ph],
          costMs: +v.costEma.toFixed(2),
          pressure: v.pressure,
        })),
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
