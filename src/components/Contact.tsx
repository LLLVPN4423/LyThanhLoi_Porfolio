"use client";

import { useMemo, useState } from "react";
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

export function Contact() {
  const [awake, setAwake] = useState(false);
  const [focus, setFocus] = useState(-1);

  const state = useMemo<NexusState>(() => ({ awake, focus, count: channels.length }), [awake, focus]);

  return (
    <MythosEnvironment realm="nexus" id="contact">
      <div className={`nx ${awake ? "is-awake" : ""}`}>
        <div className="nx-copy text-on-scene">
          <Reveal>
            <p className="compose-kicker">05 · Garden of Eternity</p>
            <h2 className="nx-title">Nexus</h2>
            <p className="nx-lede">
              {awake
                ? "The lotus gate is open. Each lantern carries a way to reach me."
                : "A floating garden at the end of the archive. Open the lotus gate to release the lanterns."}
            </p>
          </Reveal>

          <button
            type="button"
            className="nx-awaken"
            aria-pressed={awake}
            onClick={() => setAwake((v) => !v)}
          >
            {awake ? "Close the gate" : "Open the lotus gate"}
          </button>

          <nav className="nx-channels" aria-label="Contact channels">
            {channels.map((ch, i) => (
              <a
                key={ch.id}
                href={ch.href}
                {...ext(ch)}
                className={focus === i ? "is-focused" : ""}
                onFocus={() => setFocus(i)}
                onBlur={() => setFocus(-1)}
                onMouseEnter={() => setFocus(i)}
                onMouseLeave={() => setFocus(-1)}
              >
                <span className="nx-ch-label">{ch.label}</span>
                <span className="nx-ch-sub">{ch.sub}</span>
              </a>
            ))}
          </nav>
        </div>

        <DimensionStage<NexusState>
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
      </div>
    </MythosEnvironment>
  );
}
