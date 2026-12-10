"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { profile } from "@/data/profile";
import type { GatewayState } from "@/three/scenes/gateway";
import { DimensionStage } from "./DimensionStage";
import { MythosEnvironment } from "./mythos/MythosEnvironment";
import { ArchGateShell } from "./mythos/structures";
import { Reveal } from "./Reveal";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

const loadGateway = () => import("@/three/scenes/gateway");

function goTo(hash: string) {
  const el = document.querySelector(hash);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  else window.location.hash = hash;
}

export function Hero() {
  const reduced = usePrefersReducedMotion();
  const [armed, setArmed] = useState(false);
  const [entered, setEntered] = useState(false);
  const state = useMemo<GatewayState>(() => ({ armed, entered }), [armed, entered]);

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
      <div className={`gw ${entered ? "is-entered" : ""}`}>
        <DimensionStage<GatewayState>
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
            <span className="gw-portal-label">{entered ? "Entering…" : "Enter portal"}</span>
          </button>
        </DimensionStage>

        <div className="gw-copy text-on-scene">
          <Reveal>
            <p className="gw-kicker">
              <span>00</span> Celestial Citadel <em>— Mythos // Future Archive</em>
            </p>
          </Reveal>
          <Reveal delayMs={80}>
            <h1 className="gw-title">
              <span>{first}</span>
              <span>{rest.join(" ")}</span>
            </h1>
          </Reveal>
          <Reveal delayMs={140}>
            <p className="gw-roles">Information Technology · Backend · Systems · AI</p>
          </Reveal>
          <Reveal delayMs={190}>
            <p className="gw-lede">{profile.headline}</p>
          </Reveal>
          <Reveal delayMs={240}>
            <nav className="gw-actions" aria-label="Enter the archive">
              <button type="button" className="gw-primary" onClick={enterArchive}>
                Enter the archive
                <span aria-hidden>→</span>
              </button>
              <div className="gw-routes">
                <a href="#projects">Artifact Vault</a>
                <a href="#skills">Neural Temple</a>
                <a href="#contact">Nexus</a>
                <a href={profile.github} target="_blank" rel="noopener noreferrer">
                  GitHub ↗
                </a>
              </div>
            </nav>
          </Reveal>
        </div>

        <Reveal delayMs={300}>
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
        </Reveal>
      </div>
    </MythosEnvironment>
  );
}
