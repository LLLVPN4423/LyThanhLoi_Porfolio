"use client";

import { useMemo, useState, type CSSProperties } from "react";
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

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

function SealFallback() {
  const pts = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 === 0 ? 74 : 31;
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    return `${(100 + Math.cos(a) * r).toFixed(2)},${(100 + Math.sin(a) * r).toFixed(2)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 200 200" className="id-seal-svg" aria-hidden>
      <circle cx="100" cy="100" r="96" fill="#5a4325" stroke="#b08a4e" strokeWidth="2" />
      <circle cx="100" cy="100" r="80" fill="none" stroke="#e2c27f" strokeOpacity="0.5" />
      <polygon points={pts} fill="#2a2016" stroke="#e2c27f" strokeWidth="1" />
      <circle cx="100" cy="100" r="24" fill="#1b1611" stroke="#c9a45c" />
      <text x="100" y="106" textAnchor="middle" fontSize="16" fill="#e9cf91" fontFamily="var(--font-carved)">
        {monogram}
      </text>
    </svg>
  );
}

/** Engraved marble ring behind the seal; turns with the seal so the chosen numeral sits at the crown. */
function EngravedRing({ count }: { count: number }) {
  const deg = Array.from({ length: 120 }, (_, i) => i * 3);
  return (
    <svg className="id-ring" viewBox="0 0 400 400" aria-hidden>
      <circle cx="200" cy="200" r="196" className="id-ring-edge" />
      <circle cx="200" cy="200" r="168" className="id-ring-edge is-inner" />
      {deg.map((d) => (
        <line
          key={d}
          x1="200"
          y1={d % 15 === 0 ? 6 : 12}
          x2="200"
          y2="20"
          transform={`rotate(${d} 200 200)`}
          className={d % 15 === 0 ? "id-ring-tick is-major" : "id-ring-tick"}
        />
      ))}
      {Array.from({ length: count }, (_, i) => (
        <text key={i} x="200" y="46" transform={`rotate(${(i * 360) / count} 200 200)`} className="id-ring-numeral">
          {ROMAN[i]}
        </text>
      ))}
    </svg>
  );
}

export function About() {
  const [openSeal, setOpenSeal] = useState<number | null>(0);
  const [showSpecs, setShowSpecs] = useState(true);
  const principles = profile.aboutSummary;
  const n = principles.length;

  // Cumulative ring angle (shortest path), mirroring the seal's spring in the 3D scene.
  const [ring, setRing] = useState({ seal: openSeal, turn: 0 });
  if (ring.seal !== openSeal) {
    const target = openSeal === null ? ring.turn : -(openSeal * 360) / n;
    const delta = ((((target - ring.turn) % 360) + 540) % 360) - 180;
    setRing({ seal: openSeal, turn: ring.turn + delta });
  }
  const turn = ring.turn;

  const state = useMemo<IdentityState>(
    () => ({ active: openSeal, open: showSpecs, monogram, count: n }),
    [openSeal, showSpecs, n],
  );

  const record: [string, string][] = [
    ["Identity", profile.nameDisplay],
    ["Born", profile.birthDate],
    ["Academy", profile.education.school],
    ["Program", profile.education.program],
    ["Cycle", profile.education.period],
    ["Focus", profile.roles.join(" · ")],
  ];
  const featured = openSeal !== null ? principles[openSeal] : null;
  const toggle = (i: number) => setOpenSeal(openSeal === i ? null : i);

  const principleButton = (i: number) => {
    const p = principles[i];
    const on = openSeal === i;
    return (
      <li key={p.title}>
        <button
          type="button"
          className={`id-index-item ${on ? "is-on" : ""} ${openSeal !== null && !on ? "is-muted" : ""}`}
          aria-pressed={on}
          aria-controls="id-inscription"
          onClick={() => toggle(i)}
        >
          <span className="id-index-no">{ROMAN[i]}</span>
          <span className="id-index-title">{p.title}</span>
        </button>
      </li>
    );
  };

  return (
    <MythosEnvironment realm="identity" id="about">
      <div className={`id ${featured ? "has-focus" : ""}`} style={{ "--turn": `${turn}deg` } as CSSProperties}>
        <header className="id-masthead">
          <Reveal>
            <p className="id-cat">
              <span>Hall of Origins</span>
              <span>Gallery 01</span>
              <span>Object Nº 01 — Seal of Origins</span>
            </p>
            <h2 className="id-title">
              <em>Identity</em>
              <span>Archive</span>
            </h2>
          </Reveal>
        </header>

        <div className="id-hall">
          <nav className="id-index" aria-label="Principles">
            <p className="id-index-k">Catalogue · {ROMAN[0]}–{ROMAN[n - 1]}</p>
            <ol>{principles.map((_, i) => principleButton(i))}</ol>
          </nav>

          <figure className="id-plinth">
            <div className="id-ring-wrap">
              <EngravedRing count={n} />
            </div>
            <span className="id-crown-mark" aria-hidden />
            <DimensionStage<IdentityState>
              bootKey="identity"
              className="id-stage"
              load={loadIdentity}
              state={state}
              draggable
              label="Seal of Origins: a bronze astrolabe medallion with a monogram and four numbered principle plaques."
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
                  onClick={() => toggle(i)}
                  title={p.title}
                />
              ))}
            </DimensionStage>
            <figcaption className="id-label">
              Bronze, obsidian, gold leaf · drag to inspect
            </figcaption>
          </figure>

          <section id="id-inscription" className="id-inscription" aria-live="polite">
          {featured && openSeal !== null ? (
            <article key={featured.title}>
              <p className="id-inscription-no">
                Principle {ROMAN[openSeal]} <span>— at the crown</span>
              </p>
              <h3>{featured.title}</h3>
              <p className="id-inscription-body">{featured.body}</p>
            </article>
          ) : (
            <article>
              <p className="id-inscription-no">The seal rests</p>
              <h3>Choose a principle</h3>
              <p className="id-inscription-body">
                Each numeral on the ring is one principle. Selecting it turns its plaque to the crown of the seal.
              </p>
            </article>
          )}
          </section>
        </div>

        <section className="id-placard" aria-label="Identity record">
          <button
            type="button"
            className="id-placard-toggle"
            aria-expanded={showSpecs}
            onClick={() => setShowSpecs((v) => !v)}
          >
            <span>Catalogue record</span>
            <span>{showSpecs ? "Unsealed — the lock ring is parted" : "Sealed — open to read"}</span>
          </button>
          {showSpecs ? (
            <dl className="id-placard-rail">
              {record.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="id-dossiers">
            <span>Further reading</span>
            {personalDossiers.map((d) => (
              <Link key={d.slug} href={`/dossier/${d.slug}`} title={d.hint}>
                {d.label}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </MythosEnvironment>
  );
}
