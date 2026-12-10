"use client";

import Link from "next/link";
import { profile } from "@/data/profile";
import { useEffect, useState } from "react";
import { setDepthEnabled, useDepthEnabled, useDepthSupported } from "@/three/depthStore";

function DepthToggle() {
  const supported = useDepthSupported();
  const on = useDepthEnabled();
  if (!supported) return null;
  return (
    <button
      type="button"
      className="nav-depth"
      aria-pressed={on}
      title={on ? "Switch to flat (2D) rendering" : "Switch on the dimensional (3D) layer"}
      onClick={() => setDepthEnabled(!on)}
    >
      <span aria-hidden className="nav-depth-dot" />
      {on ? "Depth" : "Flat"}
    </button>
  );
}

const links = [
  { hash: "#hero", label: "00 Gateway", short: "00" },
  { hash: "#about", label: "01 Identity", short: "01" },
  { hash: "#skills", label: "02 Tech Core", short: "02" },
  { hash: "#projects", label: "03 Vault", short: "03" },
  { hash: "#timeline", label: "04 World Tree", short: "04" },
  { hash: "#contact", label: "05 Nexus", short: "05" },
];

export function Navigation() {
  const [active, setActive] = useState("#hero");
  const [open, setOpen] = useState(false);
  const [elevated, setElevated] = useState(false);

  useEffect(() => {
    const sections = links
      .map((l) => document.querySelector(l.hash))
      .filter(Boolean) as HTMLElement[];

    if (sections.length === 0) return;

    const onScroll = () => {
      const y = window.scrollY + 120;
      let current = "#hero";
      for (const section of sections) {
        if (section.offsetTop <= y) current = `#${section.id}`;
      }
      setActive(current);
      setElevated(window.scrollY > 12);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 z-50 w-full transition-[background,box-shadow,border-color] duration-300 ${
        elevated
          ? "border-b border-panel-border/90 bg-void/90 shadow-[0_12px_40px_-28px_rgba(0,0,0,0.85)] backdrop-blur-xl"
          : "border-b border-transparent bg-void/40 backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
        <Link href="/#hero" className="group flex flex-col leading-none">
          <span className="font-[family-name:var(--font-mono)] text-[9px] tracking-[0.28em] text-accent-warm uppercase">
            Mythos OS
          </span>
          <span className="mt-1 font-[family-name:var(--font-display)] text-sm tracking-[0.12em] text-text-primary uppercase">
            Future Archive
          </span>
        </Link>

        <nav className="hidden items-center gap-0.5 xl:flex" aria-label="MYTHOS OS">
          {links.map((link) => (
            <Link
              key={link.hash}
              href={`/${link.hash}`}
              className={`nav-link ${active === link.hash ? "is-active" : ""}`}
            >
              {link.label}
            </Link>
          ))}
          <a
            href={profile.mythosUrl}
            className="nav-link ml-2 text-accent-warm/90 hover:text-accent-warm"
          >
            3D Realm
          </a>
          <DepthToggle />
        </nav>

        <div className="flex items-center gap-2 xl:hidden">
          <DepthToggle />
          <a
            href={profile.mythosUrl}
            className="rounded-md border border-panel-border px-2.5 py-1.5 text-[10px] tracking-wide text-accent-warm uppercase"
          >
            3D
          </a>
          <button
            type="button"
            className="rounded-md border border-panel-border px-3 py-1.5 text-xs text-text-muted"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            Modules
          </button>
        </div>
      </div>

      {open ? (
        <nav
          id="mobile-nav"
          className="border-t border-panel-border bg-void-elevated px-4 py-3 xl:hidden"
          aria-label="Mobile MYTHOS OS"
        >
          <ul className="flex flex-col gap-1">
            {links.map((link) => (
              <li key={link.hash}>
                <Link
                  href={`/${link.hash}`}
                  className={`block rounded-md px-2 py-2.5 font-[family-name:var(--font-mono)] text-sm tracking-wide ${
                    active === link.hash ? "text-cyan-glow" : "text-text-primary"
                  }`}
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
