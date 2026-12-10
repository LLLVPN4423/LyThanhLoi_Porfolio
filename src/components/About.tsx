"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { personalDossiers } from "@/data/personalDossiers";
import { profile } from "@/data/profile";
import type { IdentityState } from "@/three/scenes/identity";
import { DimensionStage } from "./DimensionStage";
import { MythosEnvironment } from "./mythos/MythosEnvironment";
import { Reveal } from "./Reveal";

const loadIdentity = () => import("@/three/scenes/identity");

const monogram = profile.nameDisplay
  .split(" ")
  .map((w) => w[0])
  .join("")
  .toUpperCase();

function SealFallback() {
  const pts = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 === 0 ? 74 : 31;
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    return `${100 + Math.cos(a) * r},${100 + Math.sin(a) * r}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 200 200" className="id-seal-svg" aria-hidden>
      <circle cx="100" cy="100" r="96" fill="#2a2216" stroke="#c9a45c" strokeWidth="2" />
      <circle cx="100" cy="100" r="80" fill="none" stroke="#c9a45c" strokeOpacity="0.5" />
      <polygon points={pts} fill="#0e131c" stroke="#e2c27f" strokeWidth="1" />
      <circle cx="100" cy="100" r="24" fill="#151b26" stroke="#c9a45c" />
      <text x="100" y="106" textAnchor="middle" fontSize="16" fill="#e9cf91" fontFamily="var(--font-display)">
        {monogram}
      </text>
    </svg>
  );
}

export function About() {
  const [openSeal, setOpenSeal] = useState<number | null>(0);
  const [showSpecs, setShowSpecs] = useState(true);
  const principles = profile.aboutSummary;

  const state = useMemo<IdentityState>(
    () => ({ active: openSeal, open: showSpecs, monogram, count: principles.length }),
    [openSeal, showSpecs, principles.length],
  );

  const record: [string, string][] = [
    ["Identity", profile.nameDisplay],
    ["Born", profile.birthDate],
    ["Academy", profile.education.school],
    ["Program", profile.education.program],
    ["Cycle", profile.education.period],
    ["Focus", profile.roles.join(" · ")],
  ];

  return (
    <MythosEnvironment realm="identity" id="about">
      <div className="id">
        <header className="id-wall text-on-scene">
          <Reveal>
            <p className="compose-kicker">01 · Hall of Origins</p>
            <h2 className="id-title">
              Identity
              <br />
              <em>Archive</em>
            </h2>
          </Reveal>
          <Reveal delayMs={80}>
            <p className="id-caption">
              <span>Object 01 — Seal of Origins.</span> A bronze medallion carrying four principles.
              Open a seal in the manuscript and its plaque turns to the crown of the medallion; drag
              the object to inspect it.
            </p>
          </Reveal>
        </header>

        <div className="id-hall">
          <figure className="id-niche">
            <DimensionStage<IdentityState>
              className="id-stage"
              load={loadIdentity}
              state={state}
              draggable
              label="Seal of Origins: a bronze medallion with an openwork star, a monogram and four numbered principle plaques."
              fallback={<SealFallback />}
            >
              {principles.map((p, i) => (
                <button
                  key={p.title}
                  type="button"
                  data-anchor={i}
                  tabIndex={-1}
                  aria-hidden
                  className={`id-plaque-hit ${openSeal === i ? "is-on" : ""}`}
                  onClick={() => setOpenSeal(openSeal === i ? null : i)}
                  title={p.title}
                />
              ))}
            </DimensionStage>
            <figcaption className="id-label">
              <span>Seal of Origins</span>
              <span>
                Bronze, obsidian, gold leaf · {profile.birthDate}
              </span>
            </figcaption>
          </figure>

          <div className="id-manuscript">
            <p className="dim-hint">Manuscript · open a seal</p>
            <ol>
              {principles.map((block, i) => {
                const open = openSeal === i;
                return (
                  <li key={block.title}>
                    <button
                      type="button"
                      className="ix-seal id-seal"
                      aria-expanded={open}
                      onClick={() => setOpenSeal(open ? null : i)}
                    >
                      <div className="ix-seal-head">
                        <span className="id-seal-no">{String(i + 1).padStart(2, "0")}</span>
                        <span className="ix-seal-title">{block.title}</span>
                      </div>
                      <div className="ix-seal-body">
                        <div>
                          <p>{block.body}</p>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>

            <div className="id-dossiers">
              <span className="dim-hint">Dossiers</span>
              {personalDossiers.map((d) => (
                <Link key={d.slug} href={`/dossier/${d.slug}`} title={d.hint}>
                  {d.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <section className="id-record" aria-label="Identity record">
          <button
            type="button"
            className="id-record-toggle"
            aria-expanded={showSpecs}
            onClick={() => setShowSpecs((v) => !v)}
          >
            <span className="dim-hint">Inscription</span>
            <span>Personal record {showSpecs ? "· unsealed" : "· sealed"}</span>
          </button>
          {showSpecs ? (
            <dl className="id-record-rail">
              {record.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="dim-hint mt-3">Unseal the inscription to read the identity record — the lock ring on the seal parts.</p>
          )}
        </section>
      </div>
    </MythosEnvironment>
  );
}
