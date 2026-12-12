"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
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
  id: p.id,
  name: p.name,
  glyph: p.glyph,
  accent: p.accent,
  tech: p.technologies,
}));

const ACCENT_HEX: Record<Project["accent"], string> = {
  cyan: "#65ddf2",
  violet: "#9b8beb",
  amber: "#e0b25a",
  emerald: "#5fd3a0",
};

const pad = (n: number) => String(n).padStart(2, "0");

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
      <div className="vt" style={{ "--accent": ACCENT_HEX[onPlinth.accent] } as CSSProperties}>
        <p className="vt-backword" aria-hidden>
          VAULT
        </p>

        <header className="vt-head">
          <Reveal>
            <p className="vt-no">03</p>
          </Reveal>
          <Reveal delayMs={60}>
            <h2 className="vt-title">
              <span>Artifact</span>
              <span>Vault</span>
            </h2>
            <p className="vt-sub">Celestial Library — exhibition of works</p>
          </Reveal>
          <Reveal delayMs={120} className="vt-stats">
            <dl>
              <div>
                <dt>Featured</dt>
                <dd>{pad(featured.length)}</dd>
              </div>
              <div>
                <dt>Archive</dt>
                <dd>{pad(archive.length)}</dd>
              </div>
              <div>
                <dt>Lab</dt>
                <dd>{pad(lab.length)}</dd>
              </div>
            </dl>
            <p className="vt-lede">
              Every record opens real source and live links where they exist. Each featured work stands as its
              own object.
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
                bootKey="vault"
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
              <div className="vt-plaque" aria-live="polite">
                <span className="vt-plaque-no">
                  No.{pad(plinthFocus + 1)} / {pad(featured.length)}
                </span>
                <strong className="vt-chrome" key={onPlinth.id}>
                  {onPlinth.name}
                </strong>
                <span className="vt-plaque-theme">{projectThemes[onPlinth.id]?.label}</span>
                <ul className="vt-tags" aria-label="Technologies">
                  {onPlinth.technologies.slice(0, 5).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
              <p className="vt-hint">Point at a row to place it on the plinth · drag to turn · select the object to open</p>
            </div>

            <div className="vt-side">
              {active && activeFeatured >= 0 ? (
                <div className="vt-dossier">
                  <ProjectDetailView project={active} onBack={clear} />
                </div>
              ) : (
                <ol className="vt-index">
                  <li className="vt-index-head" aria-hidden>
                    <span>No.</span>
                    <span>Work</span>
                    <span>Links</span>
                  </li>
                  {featured.map((p, i) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={i === plinthFocus ? "is-on" : ""}
                        style={{ "--row": ACCENT_HEX[p.accent] } as CSSProperties}
                        onMouseEnter={() => setFocus(i)}
                        onFocus={() => setFocus(i)}
                        onClick={() => setActiveId(p.id)}
                      >
                        <span className="vt-row-no">{pad(i + 1)}</span>
                        <span className="vt-row-main">
                          <span className="vt-row-name">
                            <span aria-hidden>{p.glyph}</span> {p.name}
                          </span>
                          <span className="vt-row-blurb">{p.purpose || p.shortDescription}</span>
                          <span className="vt-row-meta">{p.technologies.slice(0, 3).join(" / ")}</span>
                        </span>
                        <span className="vt-row-links">
                          {linkCount(p) ? `${linkCount(p)}↗` : p.status ?? "rec"}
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
          <div className="vt-catalog-detail vt-dossier">
            <ProjectDetailView project={catalogDetail} onBack={clear} />
          </div>
        ) : (
          <div className="vt-catalogs">
            {showA ? (
              <section className="vt-catalog">
                <p className="vt-catalog-k">
                  <span>A</span> Archive catalog
                </p>
                {archive.map((p, i) => (
                  <button key={p.id} type="button" onClick={() => setActiveId(p.id)}>
                    <span className="vt-cat-no">A{pad(i + 1)}</span>
                    <span className="vt-cat-name">
                      {p.glyph} {p.name}
                    </span>
                    <span className="meta">{p.technologies.slice(0, 3).join(" / ")}</span>
                  </button>
                ))}
              </section>
            ) : null}
            {showL ? (
              <section className="vt-catalog is-lab">
                <p className="vt-catalog-k">
                  <span>L</span> Experimental lab
                </p>
                {lab.map((p, i) => (
                  <button key={p.id} type="button" onClick={() => setActiveId(p.id)}>
                    <span className="vt-cat-no">L{pad(i + 1)}</span>
                    <span className="vt-cat-name">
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
