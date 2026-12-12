"use client";

import { useEffect } from "react";

const LAYERS: [string, number][] = [
  [".ambient-parallax-slow", 0.22],
  [".ambient-parallax-fast", 0.38],
];

/** Drives the ambient parallax layers on scroll (one transform write per layer per frame). */
export function PageParallax() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layers = LAYERS.flatMap(([sel, k]) => Array.from(document.querySelectorAll<HTMLElement>(sel), (el) => [el, k] as const));
    if (!layers.length) return;

    let frame = 0;
    let lastY = -1;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      if (y === lastY) return;
      lastY = y;
      for (const [el, k] of layers) el.style.transform = `translate3d(0, ${(-y * k).toFixed(1)}px, 0)`;
    };

    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
