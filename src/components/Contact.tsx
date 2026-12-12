"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { profile } from "@/data/profile";
import type { NexusState } from "@/three/scenes/nexus";
import { DimensionStage } from "./DimensionStage";
import { MythosEnvironment } from "./mythos/MythosEnvironment";
import { NexusPortalRing } from "./mythos/structures";
import { Reveal } from "./Reveal";

const loadNexus = () => import("@/three/scenes/nexus");

const channels = [
  {
    id: "email",
    href: `mailto:${profile.email}`,
    label: profile.email,
    sub: "Email · open mail client",
    short: "Email",
  },
  {
    id: "github",
    href: profile.github,
    label: `@${profile.githubHandle}`,
    sub: "GitHub · repositories",
    short: "GitHub",
    external: true,
  },
  {
    id: "phone",
    href: `tel:+84${profile.phone.replace(/^0/, "")}`,
    label: profile.phone,
    sub: "Phone · call",
    short: "Phone",
  },
  {
    id: "facebook",
    href: profile.facebook,
    label: "Facebook",
    sub: "Social · profile",
    short: "Facebook",
    external: true,
  },
  {
    id: "mythos",
    href: profile.mythosUrl,
    label: "3D Mythos Realm",
    sub: "Enter the living world",
    short: "3D Realm",
  },
] as const;

function ext(ch: (typeof channels)[number]) {
  return "external" in ch && ch.external
    ? { target: "_blank", rel: "noopener noreferrer" }
    : {};
}

/** Sacred-geometry mandala behind the island: flower of life, petals and a 12-fold rosette (static). */
function Mandala() {
  const petals = Array.from({ length: 12 }, (_, i) => i * 30);
  // Rounded so SSR and browser trig agree during hydration.
  const seeds = [
    [0, 0],
    ...Array.from({ length: 6 }, (_, i) => [Math.round(Math.cos((i * Math.PI) / 3) * 4000) / 100, Math.round(Math.sin((i * Math.PI) / 3) * 4000) / 100]),
  ];
  return (
    <svg className="nx-mandala" viewBox="-200 -200 400 400" aria-hidden>
      <circle r="196" className="nx-m-line is-faint" />
      <circle r="160" className="nx-m-line" />
      <circle r="120" className="nx-m-line is-faint" />
      {petals.map((d) => (
        <path key={d} d="M0 -160 C 28 -120 28 -80 0 -40 C -28 -80 -28 -120 0 -160 Z" transform={`rotate(${d})`} className="nx-m-petal" />
      ))}
      {seeds.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="40" className="nx-m-line" />
      ))}
      {petals.map((d) => (
        <line key={`r${d}`} x1="0" y1="-196" x2="0" y2="-168" transform={`rotate(${d + 15})`} className="nx-m-line" />
      ))}
    </svg>
  );
}

export function Contact() {
  const [awake, setAwake] = useState(false);
  const [focus, setFocus] = useState(-1);

  const state = useMemo<NexusState>(() => ({ awake, focus, count: channels.length }), [awake, focus]);
  const mid = (channels.length - 1) / 2;

  return (
    <MythosEnvironment realm="nexus" id="contact">
      <div className={`nx ${awake ? "is-awake" : ""} ${focus >= 0 ? "has-focus" : ""}`}>
        <header className="nx-copy">
          <Reveal>
            <p className="nx-kicker">05 · Garden of Eternity</p>
            <h2 className="nx-title">
              <span>the</span> Nexus
            </h2>
            <p className="nx-lede">
              {awake
                ? "The lotus gate is open. Each lantern carries a way to reach me."
                : "A floating garden at the end of the archive. Open the lotus gate to release the lanterns."}
            </p>
          </Reveal>
        </header>

        <div className="nx-sanctum">
          <Mandala />
          <DimensionStage<NexusState>
            bootKey="nexus"
            className="nx-stage"
            load={loadNexus}
            state={state}
            draggable
            label="Floating garden island with a lotus gate; lanterns carry the contact channels."
            fallback={
              <div className="nx-fallback">
                <NexusPortalRing className="nx-fallback-ring" />
              </div>
            }
          >
            {channels.map((ch, i) => (
              <a
                key={ch.id}
                href={ch.href}
                {...ext(ch)}
                data-anchor={i}
                tabIndex={-1}
                aria-hidden
                className={`nx-lantern ${focus === i ? "is-on" : ""}`}
                onMouseEnter={() => setFocus(i)}
                onMouseLeave={() => setFocus(-1)}
              >
                {ch.short}
              </a>
            ))}
            <button
              type="button"
              data-anchor={channels.length}
              tabIndex={-1}
              aria-hidden
              className="nx-gate-hit"
              onClick={() => setAwake((v) => !v)}
            />
          </DimensionStage>

          <button type="button" className="nx-awaken" aria-pressed={awake} onClick={() => setAwake((v) => !v)}>
            <span className="nx-awaken-lotus" aria-hidden>
              ❀
            </span>
            {awake ? "Close the gate" : "Open the lotus gate"}
          </button>
        </div>

        <nav className="nx-channels" aria-label="Contact channels">
          {channels.map((ch, i) => (
            <a
              key={ch.id}
              href={ch.href}
              {...ext(ch)}
              className={focus === i ? "is-focused" : ""}
              style={{ "--i": i - mid } as CSSProperties}
              onFocus={() => setFocus(i)}
              onBlur={() => setFocus(-1)}
              onMouseEnter={() => setFocus(i)}
              onMouseLeave={() => setFocus(-1)}
            >
              <span className="nx-ch-no" aria-hidden>
                {["I", "II", "III", "IV", "V"][i]}
              </span>
              <span className="nx-ch-label">{ch.label}</span>
              <span className="nx-ch-sub">{ch.sub}</span>
            </a>
          ))}
        </nav>
      </div>
    </MythosEnvironment>
  );
}
