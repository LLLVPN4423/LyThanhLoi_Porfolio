"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useDepthEnabled } from "@/three/depthStore";
import type { SceneFactory, StageCtx } from "@/three/types";
import { boot } from "@/lib/boot";

type Props<S> = {
  /** Dynamic import of the scene module — keeps `three` out of the initial bundle. */
  load: () => Promise<{ default: SceneFactory<S> }>;
  state: S;
  /** Short description of what the dimensional layer shows (screen readers). */
  label: string;
  className?: string;
  /** Static composition shown while loading, when WebGL is unavailable, or when depth is off. */
  fallback?: ReactNode;
  /** Anchored DOM controls (`data-anchor="i"`) that ride on projected 3D positions. */
  children?: ReactNode;
  draggable?: boolean;
  /** Realm key reported to the boot ledger (which realm's scene is building/compiling/live). */
  bootKey?: string;
};

type ViewHandle = { invalidate(): void; scrolled(): void; remove(): void };

export function DimensionStage<S>({
  load,
  state,
  label,
  className = "",
  fallback,
  children,
  draggable = false,
  bootKey,
}: Props<S>) {
  const enabled = useDepthEnabled();
  const reduced = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const loadRef = useRef(load);
  const stateRef = useRef(state);
  const viewRef = useRef<ViewHandle | null>(null);
  const ctxRef = useRef<StageCtx | null>(null);
  const [live, setLive] = useState(false);

  useLayoutEffect(() => {
    loadRef.current = load;
    stateRef.current = state;
    viewRef.current?.invalidate();
  });

  useEffect(() => {
    if (ctxRef.current) ctxRef.current.reduced = reduced;
    viewRef.current?.invalidate();
  }, [reduced]);

  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    if (!enabled || !root || !host) return;

    let cancelled = false;
    let anchorEls: HTMLElement[] = [];
    const written = new Map<HTMLElement, string>();
    let frame = 0;

    const ctx: StageCtx = {
      width: 1,
      height: 1,
      aspect: 1,
      dpr: 1,
      tier: "high",
      lite: false,
      reduced,
      pointer: { x: 0, y: 0, inside: false },
      drag: { dx: 0, dy: 0, active: false },
      scroll: 0,
      anchors: [],
    };
    ctxRef.current = ctx;

    const collect = () => {
      anchorEls = Array.from(root.querySelectorAll<HTMLElement>("[data-anchor]"));
    };
    const onAnchors = () => {
      if (frame++ % 30 === 0) collect();
      for (const el of anchorEls) {
        const a = ctx.anchors[Number(el.dataset.anchor)];
        if (!a) continue;
        const key = `${a.x.toFixed(1)}|${a.y.toFixed(1)}|${a.r?.toFixed(1) ?? ""}|${a.visible ? 1 : 0}`;
        if (written.get(el) === key) continue;
        written.set(el, key);
        el.style.setProperty("--ax", `${a.x.toFixed(1)}px`);
        el.style.setProperty("--ay", `${a.y.toFixed(1)}px`);
        if (a.r !== undefined) el.style.setProperty("--ar", `${a.r.toFixed(1)}px`);
        el.dataset.depthHidden = a.visible ? "0" : "1";
        // Lets anchored labels open towards the stage centre instead of off its edge.
        el.dataset.side = a.x > ctx.width * 0.62 ? "left" : "right";
      }
    };

    let rect: DOMRect | null = null;
    const onPointer = (e: PointerEvent) => {
      rect ??= root.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      if (!inside && !ctx.pointer.inside) return;
      ctx.pointer.x = x * 2 - 1;
      ctx.pointer.y = -(y * 2 - 1);
      ctx.pointer.inside = inside;
      viewRef.current?.invalidate();
    };
    const resetRect = () => {
      rect = null;
    };
    const onScroll = () => {
      rect = null;
      // Only scroll-linked scenes redraw; the rest are composited with the page.
      viewRef.current?.scrolled();
    };

    let dragId: number | null = null;
    let lastX = 0;
    let lastY = 0;
    const onDown = (e: PointerEvent) => {
      if (!draggable) return;
      if ((e.target as HTMLElement).closest("[data-anchor], button, a, input")) return;
      dragId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      ctx.drag.active = true;
      root.classList.add("is-dragging");
      viewRef.current?.invalidate();
    };
    const onMove = (e: PointerEvent) => {
      onPointer(e);
      if (dragId !== e.pointerId) return;
      ctx.drag.dx += e.clientX - lastX;
      ctx.drag.dy += e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      viewRef.current?.invalidate();
    };
    const onUp = (e: PointerEvent) => {
      if (dragId !== e.pointerId) return;
      dragId = null;
      ctx.drag.active = false;
      root.classList.remove("is-dragging");
      viewRef.current?.invalidate();
    };
    root.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resetRect);

    import("@/three/engine")
      .then(({ getEngine }) => {
        if (cancelled) return;
        viewRef.current = getEngine().add<S>({
          host,
          load: () => loadRef.current(),
          getState: () => stateRef.current,
          ctx,
          onAnchors,
          onLive: (on) => {
            if (on) collect();
            setLive(on);
          },
          onStage: bootKey ? (ev) => boot.stage(bootKey, ev) : undefined,
        });
      })
      .catch((err) => {
        if (bootKey) boot.stage(bootKey, "failed");
        console.warn("[mythos-depth] dimensional layer unavailable", err);
      });

    return () => {
      cancelled = true;
      root.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resetRect);
      viewRef.current?.remove();
      viewRef.current = null;
      ctxRef.current = null;
      for (const el of anchorEls) {
        el.style.removeProperty("--ax");
        el.style.removeProperty("--ay");
        el.style.removeProperty("--ar");
        delete el.dataset.depthHidden;
        delete el.dataset.side;
      }
      setLive(false);
    };
    // `reduced` is applied live via ctxRef; re-registering would rebuild the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, draggable, bootKey]);

  return (
    <div
      ref={rootRef}
      data-boot-key={bootKey}
      className={`dim-stage ${live ? "is-live" : ""} ${draggable ? "is-draggable" : ""} ${className}`}
    >
      <span className="sr-only">{label}</span>
      {fallback ? (
        <div className="dim-fallback" aria-hidden>
          {fallback}
        </div>
      ) : null}
      <div ref={hostRef} className="dim-host" aria-hidden />
      <div className="dim-anchors">{children}</div>
    </div>
  );
}
