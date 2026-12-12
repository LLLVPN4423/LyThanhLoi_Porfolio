"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { profile } from "@/data/profile";
import type { GatewayState } from "@/three/scenes/gateway";
import { DimensionStage } from "./DimensionStage";
import { MythosEnvironment } from "./mythos/MythosEnvironment";
import { ArchGateShell } from "./mythos/structures";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useBootPhase } from "@/lib/boot";

const loadGateway = () => import("@/three/scenes/gateway");

function goTo(hash: string) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  else window.location.hash = hash;
}

/** SSR and browser trig can differ in the last digits; rounding keeps hydration stable. */
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Orbital instrument around the portal: tick ring + bearing labels (decorative). */
function PortalOrbit() {
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const long = i % 6 === 0;
    const r0 = long ? 86 : 90;
    return (
      <line
        key={i}
        x1={r2(100 + Math.cos(a) * r0)}
        y1={r2(100 + Math.sin(a) * r0)}
        x2={r2(100 + Math.cos(a) * 94)}
        y2={r2(100 + Math.sin(a) * 94)}
        className={long ? "is-long" : undefined}
      />
    );
  });
  return (
    <svg className="gw-orbit" viewBox="0 0 200 200" aria-hidden>
      <g className="gw-orbit-ticks">{ticks}</g>
      <circle cx="100" cy="100" r="98" className="gw-orbit-dash" />
      <ellipse cx="100" cy="100" rx="99" ry="34" className="gw-orbit-ellipse" transform="rotate(-18 100 100)" />
      <circle cx="199" cy="100" r="2.4" className="gw-orbit-sat" transform="rotate(-18 100 100)" />
    </svg>
  );
}

const REALMS = [
  { hash: "#about", no: "01", label: "Identity" },
  { hash: "#skills", no: "02", label: "Tech Core" },
  { hash: "#projects", no: "03", label: "Vault" },
  { hash: "#timeline", no: "04", label: "World Tree" },
  { hash: "#contact", no: "05", label: "Nexus" },
];

export function Hero() {
  const reduced = usePrefersReducedMotion();
  const phase = useBootPhase();
  const arrived = phase === "entering" || phase === "entered";
  const [armed, setArmed] = useState(false);
  const [entered, setEntered] = useState(false);
  const state = useMemo<GatewayState>(() => ({ armed, entered, arrived }), [armed, entered, arrived]);

  const enterArchive = useCallback(() => {
    setArmed(true);
    setEntered(true);
    window.setTimeout(() => goTo("#about"), reduced ? 0 : 650);
  }, [reduced]);

  useEffect(() => {
    if (!entered) return;
    const id = window.setTimeout(() => {
      setEntered(false);
      setArmed(false);
    }, 1800);
    return () => window.clearTimeout(id);
  }, [entered]);

  const [first, ...rest] = profile.nameDisplay.split(" ");

  return (
    <MythosEnvironment realm="gateway" id="hero">
      <div className={`gw ${armed ? "is-armed" : ""} ${entered ? "is-entered" : ""}`}>
        <p className="gw-backword" aria-hidden>
          <span>MYTH</span>
          <span>OS</span>
        </p>

        <DimensionStage<GatewayState>
          bootKey="gateway"
          className="gw-stage"
          load={loadGateway}
          state={state}
          label="Gateway: a marble arch on a stepped dais holding a celestial portal and armillary rings, with a colonnade receding into the dark."
          fallback={
            <div className="gw-fallback">
              <ArchGateShell className="struct-gateway-arch" />
            </div>
          }
        >
          <button
            type="button"
            data-anchor="0"
            className={`gw-portal-hit ${armed ? "is-armed" : ""}`}
            aria-label="Activate portal and enter the Hall of Origins"
            onClick={enterArchive}
            onFocus={() => setArmed(true)}
            onBlur={() => !entered && setArmed(false)}
            onMouseEnter={() => setArmed(true)}
            onMouseLeave={() => !entered && setArmed(false)}
          >
            <PortalOrbit />
            <span className="gw-portal-label">
              <em>Portal 00</em>
              {entered ? "Entering…" : armed ? "Step through" : "Enter portal"}
            </span>
          </button>
        </DimensionStage>

        <div className="gw-crown gw-in" style={{ "--gw-d": "0.15s" } as React.CSSProperties}>
          <p className="gw-kicker">
            <span>00</span>
            Celestial Citadel
            <span>Mythos // Future Archive</span>
          </p>
        </div>

        <div className="gw-ident text-on-scene">
          <h1 className="gw-title gw-in" style={{ "--gw-d": "0.35s" } as React.CSSProperties}>
            <span>{first}</span>
            <span>{rest.join(" ")}</span>
          </h1>
          <ul className="gw-roles gw-in" style={{ "--gw-d": "0.5s" } as React.CSSProperties} aria-label="Disciplines">
            {["Information Technology", "Backend", "Systems", "AI"].map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>

        <div className="gw-mission text-on-scene">
          <p className="gw-lede gw-in" style={{ "--gw-d": "0.55s" } as React.CSSProperties}>
            {profile.headline}
          </p>
          <nav className="gw-index gw-in" style={{ "--gw-d": "0.7s" } as React.CSSProperties} aria-label="Realm index">
            <ol>
              {REALMS.map((r) => (
                <li key={r.hash}>
                  <a href={r.hash}>
                    <span aria-hidden>{r.no}</span>
                    {r.label}
                  </a>
                </li>
              ))}
            </ol>
            <a className="gw-index-ext" href={profile.github} target="_blank" rel="noopener noreferrer">
              GitHub ↗
            </a>
          </nav>
        </div>

        <div className="gw-horizon gw-in" style={{ "--gw-d": "0.85s" } as React.CSSProperties}>
          <dl className="gw-meta">
            <div>
              <dt>Academy</dt>
              <dd>{profile.education.school}</dd>
            </div>
            <div>
              <dt>Program</dt>
              <dd>{profile.education.program}</dd>
            </div>
            <div>
              <dt>Cycle</dt>
              <dd>{profile.education.period}</dd>
            </div>
            <div>
              <dt>Focus</dt>
              <dd className="is-accent">{profile.roles.join(" · ")}</dd>
            </div>
          </dl>
        </div>
      </div>
    </MythosEnvironment>
  );
}
