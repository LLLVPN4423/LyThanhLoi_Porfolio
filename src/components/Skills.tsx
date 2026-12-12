"use client";

import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { skillGroups } from "@/data/skills";
import type { TechState } from "@/three/scenes/tech";
import { DimensionStage } from "./DimensionStage";
import { MythosEnvironment } from "./mythos/MythosEnvironment";
import { TechConduitMap } from "./mythos/structures";
import { Reveal } from "./Reveal";

const loadTech = () => import("@/three/scenes/tech");

const ACCENTS = ["#65ddf2", "#9b8beb", "#83b98b", "#c5a45e", "#e7a5c3", "#7fb2ff"];

/** How bays depend on each other in practice (by bay index in `skillGroups`). */
const BAY_LINKS: { pair: [number, number]; note: string }[] = [
  { pair: [0, 1], note: "C# and Java run the .NET MAUI, ASP.NET Core and Spring Boot stacks" },
  { pair: [1, 2], note: "Framework apps persist to SQL Server, MySQL, SQLite or Firebase" },
  { pair: [1, 3], note: "MVVM structures MAUI clients; DI wires ASP.NET Core services" },
  { pair: [3, 2], note: "Repository Pattern isolates the data layer" },
  { pair: [0, 4], note: "NUnit and Gauge verify the language-level code" },
  { pair: [5, 0], note: "Git and AI IDEs drive day-to-day development" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const TOTAL = skillGroups.reduce((n, g) => n + g.items.length, 0);

/** Schematic of the six bays and their relation arcs; the active bay and its links light up. */
function BaySchematic({ active }: { active: number | null }) {
  const n = skillGroups.length;
  const pt = (i: number) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    // Rounded so SSR and browser trig agree during hydration.
    return [Math.round((60 + Math.cos(a) * 44) * 100) / 100, Math.round((60 + Math.sin(a) * 44) * 100) / 100] as const;
  };
  return (
    <svg className="tc-schematic" viewBox="0 0 120 120" aria-hidden>
      <circle cx="60" cy="60" r="44" className="tc-sch-orbit" />
      {skillGroups.map((_, i) => {
        const [x, y] = pt(i);
        return <line key={`s${i}`} x1="60" y1="60" x2={x} y2={y} className={`tc-sch-spoke ${active === i ? "is-on" : ""}`} />;
      })}
      {BAY_LINKS.map(({ pair: [a, b] }) => {
        const [x1, y1] = pt(a);
        const [x2, y2] = pt(b);
        const on = active !== null && (a === active || b === active);
        return (
          <path
            key={`${a}-${b}`}
            d={`M${x1} ${y1} Q60 60 ${x2} ${y2}`}
            className={`tc-sch-link ${on ? "is-on" : ""}`}
          />
        );
      })}
      <circle cx="60" cy="60" r="7" className="tc-sch-core" />
      {skillGroups.map((g, i) => {
        const [x, y] = pt(i);
        return (
          <circle
            key={g.id}
            cx={x}
            cy={y}
            r={active === i ? 5.5 : 3.5}
            className={`tc-sch-node ${active === i ? "is-on" : ""}`}
            style={{ "--accent": ACCENTS[i] } as CSSProperties}
          />
        );
      })}
    </svg>
  );
}

export function Skills() {
  const [active, setActive] = useState<number | null>(0);
  const [hover, setHover] = useState<number | null>(null);
  const keys = useRef<(HTMLButtonElement | null)[]>([]);

  const state = useMemo<TechState>(
    () => ({ active, hover, links: BAY_LINKS.map((l) => l.pair), accents: ACCENTS }),
    [active, hover],
  );

  const group = active !== null ? skillGroups[active] : null;
  const connections =
    active === null
      ? []
      : BAY_LINKS.filter((l) => l.pair.includes(active)).map((l) => ({
          bay: l.pair[0] === active ? l.pair[1] : l.pair[0],
          note: l.note,
        }));

  const select = (i: number | null) => setActive((cur) => (cur === i ? null : i));

  const onKeyStrip = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const n = skillGroups.length;
    const cur = active ?? 0;
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (cur + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
    setActive(next);
    keys.current[next]?.focus();
  };

  const nodeClass = (i: number) => {
    const on = active === i;
    const linked = connections.some((c) => c.bay === i);
    return `${on ? "is-active" : ""} ${linked ? "is-linked" : ""} ${active !== null && !on && !linked ? "is-dim" : ""}`;
  };

  return (
    <MythosEnvironment realm="tech" id="skills">
      <div
        className={`tc ${active !== null ? "is-powered" : "is-idle"}`}
        style={{ "--accent": active !== null ? ACCENTS[active] : "#ffb547" } as CSSProperties}
        onKeyDown={(e) => {
          if (e.key === "Escape") setActive(null);
        }}
      >
        <Reveal className="tc-deck">
          <header className="tc-faceplate">
            <div className="tc-brand">
              <p className="tc-model">
                <span>02</span> Neural Temple · Model NT-6
              </p>
              <h2 className="tc-title">
                <span>Technology</span>
                <span>Core</span>
              </h2>
            </div>
            <div className="tc-counter" aria-hidden>
              <svg className="tc-reel" viewBox="0 0 40 40">
                <circle cx="20" cy="20" r="18" />
                <circle cx="20" cy="20" r="6" />
                <path d="M20 4v8M20 28v8M4 20h8M28 20h8" />
              </svg>
              <div className="tc-lcd">
                <span className="tc-lcd-row">
                  <small>BAY</small>
                  <b>{active !== null ? pad(active + 1) : "--"}</b>
                  <small>/{pad(skillGroups.length)}</small>
                </span>
                <span className="tc-lcd-row">
                  <small>SYS</small>
                  <b>{group ? pad(group.items.length) : pad(TOTAL)}</b>
                  <small>{group ? "LIVE" : "TOTAL"}</small>
                </span>
              </div>
              <svg className="tc-reel" viewBox="0 0 40 40">
                <circle cx="20" cy="20" r="18" />
                <circle cx="20" cy="20" r="6" />
                <path d="M20 4v8M20 28v8M4 20h8M28 20h8" />
              </svg>
            </div>
            <p className="tc-lede">
              Six bays feed one core. Patch a bay to route power through its conduit — related bays stay lit
              along the relation arcs.
            </p>
          </header>
        </Reveal>

        <div className="tc-installation">
          <DimensionStage<TechState>
            bootKey="tech"
            className="tc-stage"
            load={loadTech}
            state={state}
            draggable
            label="Technology core installation: an energy core on a plinth, ringed by six bay nodes joined by conduits and relation arcs."
            fallback={<TechConduitMap className="tc-fallback-map" activeBay={active} />}
          >
            {skillGroups.map((g, i) => (
              <button
                key={g.id}
                type="button"
                tabIndex={-1}
                aria-hidden
                data-anchor={i}
                className={`tc-node ${nodeClass(i)}`}
                style={{ "--accent": ACCENTS[i] } as CSSProperties}
                onClick={() => select(i)}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <span className="tc-node-tag">
                  {g.rune} {pad(i + 1)}
                </span>
                <span className="tc-node-name">{g.title}</span>
              </button>
            ))}
            <button
              type="button"
              data-anchor={skillGroups.length}
              className="tc-core-hit"
              aria-label="Neural core — release bay selection"
              title="Release selection"
              onClick={() => setActive(null)}
            />
          </DimensionStage>

          <aside className="tc-holo" aria-live="polite">
            <span className="tc-holo-corner is-tl" aria-hidden />
            <span className="tc-holo-corner is-br" aria-hidden />
            {group && active !== null ? (
              <div key={group.id} className="tc-holo-inner" style={{ "--accent": ACCENTS[active] } as CSSProperties}>
                <div className="tc-holo-head">
                  <BaySchematic active={active} />
                  <div>
                    <p className="tc-holo-k">Active conduit · bay {pad(active + 1)}</p>
                    <h3>
                      <span aria-hidden>{group.rune}</span> {group.title}
                    </h3>
                  </div>
                </div>
                <ul className="tc-stack">
                  {group.items.map((item, k) => (
                    <li key={item.name}>
                      <span className="tc-stack-no" aria-hidden>
                        {pad(active + 1)}.{pad(k + 1)}
                      </span>
                      <span className="tc-stack-name">{item.name}</span>
                      {item.note ? <em>{item.note}</em> : null}
                    </li>
                  ))}
                </ul>
                {connections.length ? (
                  <div className="tc-links">
                    <p className="tc-holo-k">Patched to</p>
                    {connections.map((c) => (
                      <button
                        key={c.bay}
                        type="button"
                        onClick={() => setActive(c.bay)}
                        style={{ "--accent": ACCENTS[c.bay] } as CSSProperties}
                      >
                        <strong>
                          {skillGroups[c.bay].rune} {skillGroups[c.bay].title}
                        </strong>
                        <span>{c.note}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="tc-holo-inner is-idle">
                <div className="tc-holo-head">
                  <BaySchematic active={null} />
                  <div>
                    <p className="tc-holo-k">Core idle</p>
                    <h3>Patch a bay</h3>
                  </div>
                </div>
                <p className="tc-idle-copy">
                  {TOTAL} systems across {skillGroups.length} bays. Choose a key below — or a node in the
                  installation — to inspect its stack and the bays it powers.
                </p>
              </div>
            )}
          </aside>
        </div>

        <div className="tc-patchbay" role="listbox" aria-label="Technology bays" aria-orientation="horizontal" onKeyDown={onKeyStrip}>
          {skillGroups.map((g, i) => (
            <button
              key={g.id}
              ref={(el) => {
                keys.current[i] = el;
              }}
              type="button"
              role="option"
              aria-selected={active === i}
              tabIndex={active === null ? (i === 0 ? 0 : -1) : active === i ? 0 : -1}
              className={`tc-key ${nodeClass(i)}`}
              style={{ "--accent": ACCENTS[i] } as CSSProperties}
              onClick={() => select(i)}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <span className="tc-key-led" aria-hidden />
              <span className="tc-key-no">
                {g.rune} {pad(i + 1)}
              </span>
              <span className="tc-key-name">{g.title}</span>
              <span className="tc-key-count">{pad(g.items.length)} sys</span>
            </button>
          ))}
        </div>
        <p className="tc-hint">
          ← → patch bays · drag to rotate · <kbd>Esc</kbd> releases the core
        </p>
      </div>
    </MythosEnvironment>
  );
}
