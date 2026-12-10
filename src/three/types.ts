/** Runtime-free types shared by DimensionStage and scene modules (no `three` import here). */

import type { WebGLRenderer } from "three";
import type { MaterialLibrary } from "./lib";

export type Anchor = {
  /** CSS px relative to the stage box. */
  x: number;
  y: number;
  /** Optional projected radius in CSS px. */
  r?: number;
  /** NDC depth (-1 near … 1 far). */
  z?: number;
  visible: boolean;
};

/** high = desktop GPU, medium = hi-DPI laptop / adaptive downgrade, low = phones & weak devices. */
export type Tier = "high" | "medium" | "low";

export type StageCtx = {
  width: number;
  height: number;
  aspect: number;
  dpr: number;
  tier: Tier;
  /** Shorthand for tier === "low": fewer instances, no shadow maps or transmission. */
  lite: boolean;
  reduced: boolean;
  /** Window pointer relative to the stage, -1…1 (y up). */
  pointer: { x: number; y: number; inside: boolean };
  /** Accumulated drag in CSS px since the scene last consumed it. */
  drag: { dx: number; dy: number; active: boolean };
  /** Stage centre relative to viewport centre, in viewport heights (0 = centred, + = scrolled past). */
  scroll: number;
  /** Scenes write projected positions; the stage applies them to `[data-anchor]` elements. */
  anchors: Anchor[];
};

/** Shared rendering services handed to every scene (one WebGL context for the whole page). */
export type SceneEnv = {
  renderer: WebGLRenderer;
  tier: Tier;
  lib: MaterialLibrary;
  /** Lets long builds give the main thread back between steps. */
  yieldFrame: () => Promise<void>;
};

export type SceneHandle<S> = {
  /** Returns true while a transition or interaction needs full-rate frames. */
  update(dt: number, state: S, ctx: StageCtx): boolean;
  /** Ambient motion rate (Hz) while settled; 0/undefined = fully still until invalidated. */
  idleHz?: number;
  /** Reads `ctx.scroll`; only these scenes re-render on page scroll (others just move with the page). */
  scrollLinked?: boolean;
  /** Render into the renderer's current viewport (device px). */
  render(renderer: WebGLRenderer, width: number, height: number): void;
  /** CSS size of the stage. */
  resize(width: number, height: number): void;
  /** Compile programs and upload textures ahead of first visibility. */
  prepare?(renderer: WebGLRenderer): Promise<void>;
  dispose(): void;
};

export type SceneFactory<S> = (env: SceneEnv, ctx: StageCtx, initial: S) => SceneHandle<S> | Promise<SceneHandle<S>>;
