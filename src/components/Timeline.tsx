"use client";

import { useCallback, useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import { timeline, type TimelineEntry } from "@/data/timeline";
import type { TreeNodeSpec, TreeState } from "@/three/scenes/tree";
import { DimensionStage } from "./DimensionStage";
import { MythosEnvironment } from "./mythos/MythosEnvironment";
import { WorldTreeSvg } from "./mythos/ornaments";
import { Reveal } from "./Reveal";

const loadTree = () => import("@/three/scenes/tree");

const kindLabel = {
  education: "Root",
  work: "Branch",
  milestone: "Fruit",
} as const;

const kindClass = {
  education: "tree-kind-education",
  work: "tree-kind-work",
  milestone: "tree-kind-milestone",
} as const;

/** "MM/YYYY …" or "YYYY …" → sortable month index; null when undated. */
function startOf(period: string): number | null {
  const mmYYYY = period.match(/^(\d{1,2})\/(\d{4})/);
  if (mmYYYY) return Number(mmYYYY[2]) * 12 + Number(mmYYYY[1]) - 1;
  const yyyy = period.match(/^(\d{4})/);
  return yyyy ? Number(yyyy[1]) * 12 : null;
}

function eraOf(e: TimelineEntry) {
  const s = startOf(e.period);
  return s === null ? "Undated" : String(Math.floor(s / 12));
}

/** Chronological order (oldest first); undated entries close the chronicle. */
const order = timeline
  .map((e, i) => ({ i, s: startOf(e.period) }))
  .sort((a, b) => (a.s ?? Infinity) - (b.s ?? Infinity) || a.i - b.i)
  .map((x) => x.i);

const nodes: TreeNodeSpec[] = timeline.map((e, i) => ({
  kind: e.kind,
  rank: order.indexOf(i),
  era: eraOf(e),
  dated: startOf(e.period) !== null,
}));

const eras = [...new Set(order.map((i) => nodes[i].era))];

/** Fallback positions over the illustrated tree, derived from rank. */
function fallbackPos(i: number): CSSProperties {
  const n = nodes[i];
  if (n.kind === "education") return { "--fx": "50%", "--fy": "84%" } as CSSProperties;
  const k = n.rank / Math.max(1, timeline.length - 1);
  const side = n.rank % 2 ? 1 : -1;
  return {
    "--fx": `${50 + side * (12 + (n.rank % 3) * 7)}%`,
    "--fy": `${74 - k * 58}%`,
  } as CSSProperties;
}

export function Timeline() {
  const [activeIndex, setActiveIndex] = useState(
    () => [...order].reverse().find((i) => nodes[i].dated) ?? order[0] ?? 0,
  );
  const [era, setEra] = useState<string | null>(null);
  const active = timeline[activeIndex] ?? timeline[0];
  const pos = order.indexOf(activeIndex);

  const step = useCallback(
    (d: number) => {
      const next = order[(pos + d + order.length) % order.length];
      setActiveIndex(next);
    },
    [pos],
  );

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      step(-1);
    }
  };

  const state = useMemo<TreeState>(() => ({ active: activeIndex, era, nodes }), [activeIndex, era]);

  return (
    <MythosEnvironment realm="tree" id="timeline">
      <div className="tr text-on-scene">
        <header className="tr-head">
          <Reveal>
            <p className="compose-kicker">04 · Yggdrasil</p>
            <h2 className="tr-title">World Tree</h2>
            <p className="tr-lede">
              {timeline.length} recorded events. Study is the root; every role grows its own branch,
              higher as it gets more recent; certificates hang as gold fruit.
            </p>
          </Reveal>
        </header>

        <div className="tr-body">
          <DimensionStage<TreeState>
            className={`tr-stage is-kind-${active.kind}`}
            load={loadTree}
            state={state}
            draggable
            label="World Tree: events grow as branches from the trunk in chronological order."
            fallback={
              <div className="tr-fallback world-tree-visual">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/mythos/world-tree.jpg" alt="" className="world-tree-photo" decoding="async" aria-hidden />
                <WorldTreeSvg className="world-tree-svg-overlay" />
              </div>
            }
          >
            {timeline.map((entry, i) => (
              <button
                key={entry.id}
                type="button"
                data-anchor={i}
                tabIndex={-1}
                aria-hidden
                className={`tr-node is-${entry.kind} ${i === activeIndex ? "is-on" : ""} ${
                  era && nodes[i].era !== era ? "is-dim" : ""
                }`}
                style={fallbackPos(i)}
                onClick={() => setActiveIndex(i)}
              >
                <span className="tr-node-tag">{entry.period}</span>
              </button>
            ))}
          </DimensionStage>

          <aside className="tr-panel">
            <div className="tr-eras" role="group" aria-label="Filter by era">
              <button type="button" aria-pressed={era === null} onClick={() => setEra(null)}>
                All
              </button>
              {eras.map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-pressed={era === e}
                  onClick={() => {
                    setEra(e);
                    const first = order.find((i) => nodes[i].era === e);
                    if (first !== undefined) setActiveIndex(first);
                  }}
                >
                  {e}
                </button>
              ))}
            </div>

            <article className="tr-inscription" key={active.id} aria-live="polite">
              <p className={`compose-annotate ${kindClass[active.kind]}`}>
                {active.period} · {kindLabel[active.kind]} · {String(pos + 1).padStart(2, "0")}/
                {String(order.length).padStart(2, "0")}
              </p>
              <h3>{active.title}</h3>
              <p className="tr-org">{active.org}</p>
              <p className="tr-desc">{active.description}</p>
            </article>

            <div className="tr-step">
              <button type="button" onClick={() => step(-1)} aria-label="Earlier event">
                ← Earlier
              </button>
              <button type="button" onClick={() => step(1)} aria-label="Later event">
                Later →
              </button>
            </div>

            <ol className="tr-chronicle" aria-label="Chronicle, oldest first" onKeyDown={onKey}>
              {order.map((i) => {
                const e = timeline[i];
                const hidden = era !== null && nodes[i].era !== era;
                return (
                  <li key={e.id} hidden={hidden}>
                    <button
                      type="button"
                      className={`is-${e.kind} ${i === activeIndex ? "is-on" : ""}`}
                      aria-current={i === activeIndex ? "step" : undefined}
                      onClick={() => setActiveIndex(i)}
                    >
                      <span className="tr-when">{e.period}</span>
                      <span className="tr-what">{e.title}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="dim-hint">
              <kbd>←</kbd> <kbd>→</kbd> step through the chronicle · drag the tree to turn it
            </p>
          </aside>
        </div>
      </div>
    </MythosEnvironment>
  );
}
