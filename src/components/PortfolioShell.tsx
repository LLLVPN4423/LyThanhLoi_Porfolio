"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArchiveSync, MythosLoader } from "./MythosLoader";
import { boot } from "@/lib/boot";

type Props = {
  children: React.ReactNode;
};

/**
 * The loader is server-rendered on top of the real page, so the Gateway mounts and compiles
 * underneath it; the page is only made inert from the client so it stays usable without JS.
 */
export function PortfolioShell({ children }: Props) {
  // A remount after entry (hot reload, error boundary) must not bring the loader back.
  const [loading, setLoading] = useState(() => boot.get().phase !== "entered");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.inert = loading;
  }, [loading]);

  const onDone = useCallback(() => setLoading(false), []);

  return (
    <>
      {loading ? <MythosLoader onDone={onDone} /> : null}
      <ArchiveSync />
      <div ref={rootRef} className="portfolio-root">
        {children}
      </div>
    </>
  );
}
