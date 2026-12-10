"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { projects, type Project } from "@/data/projects";
import { projectThemes } from "@/data/projectThemes";
import type { VaultState } from "@/three/scenes/vault";
import { DimensionStage } from "./DimensionStage";
import { MythosEnvironment } from "./mythos/MythosEnvironment";
import { PedestalNiche } from "./mythos/structures";
import { ProjectDetailView } from "./ProjectDetailPanel";
import { Reveal } from "./Reveal";

const loadVault = () => import("@/three/scenes/vault");

type VaultTier = "featured" | "archive" | "lab";

function vaultOf(p: Project): VaultTier {
  return p.vault ?? "archive";
}

const featured = projects.filter((p) => vaultOf(p) === "featured");
const archive = projects.filter((p) => vaultOf(p) === "archive");
const lab = projects.filter((p) => vaultOf(p) === "lab");

const vaultItems = featured.map((p) => ({
  name: p.name,
  glyph: p.glyph,
  accent: p.accent,
  tech: p.technologies,
}));

function linkCount(p: Project) {
  return (p.repositoryUrl ? 1 : 0) + (p.sourceRepos?.length ?? 0) + (p.liveDemos?.length ?? (p.demoUrl ? 1 : 0));
}

export function Projects() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | VaultTier>("all");
  const [focus, setFocus] = useState(0);
  const active = projects.find((p) => p.id === activeId) ?? null;

  const clear = useCallback(() => setActiveId(null), []);

  useEffect(() => {
    if (!activeId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") clear();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeId, clear]);

  const activeFeatured = active ? featured.findIndex((p) => p.id === active.id) : -1;
  const plinthFocus = activeFeatured >= 0 ? activeFeatured : focus;
  const onPlinth = featured[plinthFocus];

  const state = useMemo<VaultState>(
    () => ({ focus: plinthFocus, items: vaultItems, open: activeFeatured >= 0 }),
    [plinthFocus, activeFeatured],
  );

  const showF = filter === "all" || filter === "featured";
  const showA = filter === "all" || filter === "archive";
  const showL = filter === "all" || filter === "lab";
  const catalogDetail = active && activeFeatured < 0 ? active : null;

  return (
    <MythosEnvironment realm="vault" id="projects">
      <div className="vt">
        <header className="vt-head text-on-scene">
          <Reveal>
            <p className="compose-kicker">03 · Celestial Library</p>
            <h2 className="vt-title">Artifact Vault</h2>
          </Reveal>
          <Reveal delayMs={80}>
            <p className="vt-lede">
              {featured.length} featured artifacts on the exhibition plinth, {archive.length} archived
              works and {lab.length} lab experiments. Every record opens real source and live links
              where they exist.
            </p>
          </Reveal>
        </header>

        <div className="vt-filters" role="tablist" aria-label="Vault filters">
          {(
            [
              ["all", "All", projects.length],
              ["featured", "Featured", featured.length],
              ["archive", "Archive", archive.length],
              ["lab", "Lab", lab.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              onClick={() => {
                setFilter(id);
                setActiveId(null);
              }}
            >
              {label}
              <sup>{count}</sup>
            </button>
          ))}
        </div>

        {showF ? (
          <div className="vt-exhibit">
            <div className="vt-plinth">
              <DimensionStage<VaultState>
                className="vt-stage"
                load={loadVault}
                state={state}
                draggable
                label={`Exhibition plinth showing the ${onPlinth.name} artifact with its technology band.`}
                fallback={
                  <div className="vt-fallback">
                    <span aria-hidden>{onPlinth.glyph}</span>
                    <PedestalNiche className="vt-fallback-pedestal" />
                  </div>
                }
              >
                <button
                  type="button"
                  data-anchor="0"
                  className="vt-artifact-hit"
                  aria-label={`Open record: ${onPlinth.name}`}
                  onClick={() => setActiveId(onPlinth.id)}
                >
                  <span>Open record</span>
                </button>
              </DimensionStage>
              <div className="vt-plaque">
                <span>
                  Artifact {String(plinthFocus + 1).padStart(2, "0")} / {String(featured.length).padStart(2, "0")}
                </span>
                <strong>{onPlinth.name}</strong>
                <span>{projectThemes[onPlinth.id]?.label}</span>
              </div>
              <p className="dim-hint vt-hint">Point at a label to place it on the plinth · drag to turn · select the artifact to open</p>
            </div>

            <div className="vt-side">
              {active && activeFeatured >= 0 ? (
                <ProjectDetailView project={active} onBack={clear} />
              ) : (
                <ol className="vt-labels">
                  {featured.map((p, i) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={i === plinthFocus ? "is-on" : ""}
                        onMouseEnter={() => setFocus(i)}
                        onFocus={() => setFocus(i)}
                        onClick={() => setActiveId(p.id)}
                      >
                        <span className="vt-no">{String(i + 1).padStart(2, "0")}</span>
                        <span className="vt-name">
                          <span aria-hidden>{p.glyph}</span> {p.name}
                        </span>
                        <span className="vt-blurb">{p.purpose || p.shortDescription}</span>
                        <span className="vt-meta">
                          {p.technologies.slice(0, 3).join(" · ")}
                          <em>{linkCount(p) ? `${linkCount(p)} link${linkCount(p) > 1 ? "s" : ""}` : p.status ?? "record"}</em>
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        ) : null}

        {catalogDetail ? (
          <div className="vt-catalog-detail">
            <ProjectDetailView project={catalogDetail} onBack={clear} />
          </div>
        ) : (
          <div className="vt-catalogs">
            {showA ? (
              <section className="vt-catalog">
                <p className="dim-hint">Archive catalog</p>
                {archive.map((p) => (
                  <button key={p.id} type="button" onClick={() => setActiveId(p.id)}>
                    <span>
                      {p.glyph} {p.name}
                    </span>
                    <span className="meta">{p.technologies.slice(0, 3).join(" · ")}</span>
                  </button>
                ))}
              </section>
            ) : null}
            {showL ? (
              <section className="vt-catalog is-lab">
                <p className="dim-hint">Experimental lab</p>
                {lab.map((p) => (
                  <button key={p.id} type="button" onClick={() => setActiveId(p.id)}>
                    <span>
                      {p.glyph} {p.name}
                    </span>
                    <span className="meta">{p.status ?? "lab"}</span>
                  </button>
                ))}
              </section>
            ) : null}
          </div>
        )}
      </div>
    </MythosEnvironment>
  );
}
