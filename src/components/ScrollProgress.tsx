"use client";

import { useEffect, useRef } from "react";

/** Scroll bar driven by a compositor-only scaleX write per frame (no React render on scroll). */
export function ScrollProgress() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    let shown = -1;
    const update = () => {
      frame = 0;
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - doc.clientHeight;
      const p = scrollable > 0 ? Math.min(1, window.scrollY / scrollable) : 0;
      el.style.transform = `scaleX(${p.toFixed(4)})`;
      const pct = Math.round(p * 100);
      if (pct !== shown) {
        shown = pct;
        el.setAttribute("aria-valuenow", String(pct));
      }
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={ref}
      className="fixed top-0 left-0 z-[60] h-0.5 w-full origin-left bg-gradient-to-r from-cyan-glow to-violet-glow will-change-transform"
      style={{ transform: "scaleX(0)" }}
      role="progressbar"
      aria-valuenow={0}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Scroll progress"
    />
  );
}
