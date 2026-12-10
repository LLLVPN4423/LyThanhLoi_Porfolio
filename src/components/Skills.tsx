"use client";

import { useMemo, useState } from "react";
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

export function Skills() {
  const [active, setActive] = useState<number | null>(0);
  const [hover, setHover] = useState<number | null>(null);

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

  return (
    <MythosEnvironment realm="tech" id="skills">
      <div
        className="tc"
        onKeyDown={(e) => {
          if (e.key === "Escape") setActive(null);
        }}
      >
        <header className="tc-head text-on-scene">
          <Reveal>
            <p className="compose-kicker">02 · Neural Temple</p>
            <h2 className="tc-title">
              Technology <span>Core</span>
            </h2>
          </Reveal>
          <Reveal delayMs={80}>
            <p className="tc-lede">
              Six bays feed one core. Select a bay to route power through its conduit — related bays
              stay lit along the gold relation arcs.
            </p>
            <p className="dim-hint mt-3">
              Click a node · drag to rotate · <kbd>Esc</kbd> releases the core
            </p>
          </Reveal>
        </header>

        <div className="tc-body">
          <DimensionStage<TechState>
            className="tc-stage"
            load={loadTech}
            state={state}
            draggable
            label="Technology core installation: an energy core on a plinth, ringed by six bay nodes joined by conduits and relation arcs."
            fallback={<TechConduitMap className="tc-fallback-map" activeBay={active} />}
          >
            <div className="tc-nodes" role="listbox" aria-label="Technology bays">
              {skillGroups.map((g, i) => {
                const on = active === i;
                const linked = connections.some((c) => c.bay === i);
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="option"
                    aria-selected={on}
                    data-anchor={i}
                    className={`tc-node ${on ? "is-active" : ""} ${linked ? "is-linked" : ""} ${
                      active !== null && !on && !linked ? "is-dim" : ""
                    }`}
                    style={{ "--accent": ACCENTS[i] } as React.CSSProperties}
                    onClick={() => select(i)}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                  >
                    <span className="tc-node-tag">
                      {g.rune} {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="tc-node-name">{g.title}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-anchor={skillGroups.length}
              className="tc-core-hit"
              aria-label="Neural core — release bay selection"
              title="Release selection"
              onClick={() => setActive(null)}
            />
          </DimensionStage>

          <aside className="tc-detail" aria-live="polite">
            {group && active !== null ? (
              <div key={group.id} className="tc-detail-inner" style={{ "--accent": ACCENTS[active] } as React.CSSProperties}>
                <p className="dim-hint">Active conduit · bay {String(active + 1).padStart(2, "0")}</p>
                <h3>
                  <span aria-hidden>{group.rune}</span> {group.title}
                </h3>
                <ul className="tc-stack">
                  {group.items.map((item) => (
                    <li key={item.name}>
                      <span>{item.name}</span>
                      {item.note ? <em>{item.note}</em> : null}
                    </li>
                  ))}
                </ul>
                {connections.length ? (
                  <div className="tc-links">
                    <p className="dim-hint">Connected bays</p>
                    {connections.map((c) => (
                      <button
                        key={c.bay}
                        type="button"
                        onClick={() => setActive(c.bay)}
                        style={{ "--accent": ACCENTS[c.bay] } as React.CSSProperties}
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
              <div className="tc-detail-inner is-idle">
                <p className="dim-hint">Core idle</p>
                <h3>Select a bay</h3>
                <p className="tc-idle-copy">
                  {skillGroups.reduce((n, g) => n + g.items.length, 0)} systems across{" "}
                  {skillGroups.length} bays. Choose a node to inspect its stack and the bays it powers.
                </p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </MythosEnvironment>
  );
}
