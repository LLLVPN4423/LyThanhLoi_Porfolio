"use client";

import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

type Props = {
  children: React.ReactNode;
  className?: string;
  strength?: number;
};

/** Soft pointer/scroll depth for midground layers. */
export function MythosParallax({ children, className = "", strength = 12 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;

    let raf = 0;
    let px = 0;
    let py = 0;
    let sx = 0;
    let sy = 0;

    const apply = () => {
      raf = 0;
      el.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0)`;
    };

    const onMove = (e: PointerEvent) => {
      const r = el.ownerDocument.documentElement;
      const nx = (e.clientX / r.clientWidth - 0.5) * 2;
      const ny = (e.clientY / r.clientHeight - 0.5) * 2;
      px = -nx * strength;
      py = -ny * (strength * 0.55);
      if (!raf) raf = requestAnimationFrame(() => {
        sx += (px - sx) * 0.08;
        sy += (py - sy) * 0.08;
        apply();
        if (Math.abs(px - sx) > 0.05 || Math.abs(py - sy) > 0.05) {
          raf = requestAnimationFrame(apply);
        }
      });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduced, strength]);

  return (
    <div ref={ref} className={`mythos-parallax-layer ${className}`.trim()} style={{ willChange: "transform" }}>
      {children}
    </div>
  );
}
