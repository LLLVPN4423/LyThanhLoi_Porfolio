# Project Context — LyThanhLoi Portfolio (2D + Mythos 3D)

> **Agents: read this file first.** Prefer this over scanning the whole repo.  
> After every meaningful change, append an entry under [Change log](#change-log).

## What this project is

- **2D site:** Next.js 15 (App Router) + React 19 + Tailwind 4 — fantasy × tech personal portfolio.
- **3D experience:** static Mythos Nexus scene at `/3d/index.html` (Three.js 0.147 single HTML file + GLBs).
- **Live:** https://ly-thanh-loi-porfolio.vercel.app/  
  **3D:** https://ly-thanh-loi-porfolio.vercel.app/3d/index.html  
- **GitHub:** `LLLVPN4423/LyThanhLoi_Porfolio` · Vercel project `ly-thanh-loi-porfolio`

Visitors switch modes: Hero CTA **Enter 3D Mythos** ↔ Mythos boot/end **2D Portfolio**.

## Repo map (read these, not everything)

| Path | Role |
|------|------|
| `src/app/` | Next routes / layout |
| `src/components/` | UI (Hero, Contact, projects, etc.) |
| `src/data/` | Content: `profile.ts`, `projects.ts`, `timeline.ts`, skills, dossiers |
| `public/3d/` | **Shipped** Mythos build (`index.html` + slim `assets/mythos/models/**`) |
| `scripts/sync-mythos-3d.mjs` | Sync allowlisted GLBs + HTML from Mythos workspace → `public/3d` |
| `next.config.ts` | Next config (keep `/3d` simple — avoid trailing-slash redirect loops) |

### Mythos authoring workspace (outside this git repo)

- Edit source here: `D:\repos\lythanhloi porfolio 3d\ver3\ltl-portfolio-final\index-mythos.html`
- Do **not** overwrite that folder’s `index.html` with Mythos.
- After Mythos edits: `node scripts/sync-mythos-3d.mjs` then commit `public/3d`.

## Architecture notes

### 2D
- Content-driven: change copy in `src/data/*`, not hardcode in components when possible.
- `profile.mythosUrl` → `/3d/index.html` (use this path; `/3d/` can 308-loop with redirects).

### 2.5D dimensional layer (`src/three/*`, main site)
- npm `three@0.187` (separate from the `/3d` page's CDN three 0.147 — different pages, never both on one page).
- **One shared WebGL context** (`src/three/engine.ts`, `getEngine()`): each `DimensionStage` owns only a 2D canvas; the engine renders a stage into the shared buffer (viewport+scissor) and `drawImage`-copies it. Scenes (`src/three/scenes/{gateway,identity,tech,vault,tree,nexus}.ts`) are built one at a time (visible first, then by distance), capped by `MAX_LIVE` per tier; `?depth=0`/flat never imports the engine (0 canvases).
- Tiers `high|medium|low` (`detectTier`): low = touch/narrow/≤4 cores (no shadow maps/transmission, fewer instances). Adaptive DPR (cap/floor per tier) is driven by the engine's own simulate+render time (`workEma`), not rAF interval; builds open an 800 ms quiet window.
- Render on demand: `SceneHandle.update()` returns true only while a transition/interaction needs full-rate frames; settled scenes tick at `idleHz` (30, identity 4) and reduced motion = 0 idle draws. Page scroll only redraws scenes with `scrollLinked: true` (gateway, tech, nexus). `shadowMap.autoUpdate=false`; engine refreshes each view's shadows at 15 Hz (30 mid-transition).
- Materials: `src/three/lib.ts` GPU-bakes PBR sets (bronze, gold, marble, obsidian, bark, rock, moss, tiles, steel, machined); `lib.get()` shared, `lib.own()` for per-scene tweaks; `lib.room()`/`lib.studio()` PMREM environments. Transparent stages render via `kit.renderStage()` (opaque clear for the transmission pass + shadow-map clear-colour fix — otherwise glass samples white).
- Scenes project `ctx.anchors` → CSS vars `--ax/--ay/--ar` on DOM `[data-anchor]` buttons: the DOM stays the real, accessible UI; canvas is presentation.
- Each stage has a 2D `fallback` (SVG/photo). Depth toggle in nav: localStorage `mythos-depth` (`on`/`off`), `?depth=0|1`.
- Shared helpers in `src/three/kit.ts` (`lathe` with world texel density, `reliefMaps`, `planarUV1`, `renderStage`); styles in `src/app/dimension.css`. Debug: `window.__mythosEngine.stats()`.

### 3D (`public/3d/index.html`)
- One CONFIG block at top: profile, skills, projects, chronicle, contacts, models.
- Scroll progress `pr` → camera keyframes `K`, beat weights (`skillW`, `archW`, `chronW`, `warnW`, `ko`, `wakeW`).
- HUD panels = CanvasTexture holograms (`mkTex` / `tx` / `txProfile` / `txSkillCard` / `paintChronicle`) + shader `hp()`.
- Asset load: queued (`_lq`), critical planet/airlock first → unlock Enter; heavy hull/wreck `late:1` after enter; beats 1–3 on enter/scroll (not all at boot).
- Do **not** reuse identifier `_q` (already used for `?q=` quality). Load queue is `_lq`.
- Quality tiers: `performance` | `balanced` (default) | `cinematic` — boot picker + `?q=` + `sessionStorage` `mythos-quality`. Bloom/HDRI on balanced+; HDR in `public/3d/assets/hdri/`.

### Deploy size
- Only ~17 allowlisted GLBs in `public/3d` (~60MB+). Never copy full Mythos `assets/` (~445MB).

## Hard constraints

- Never commit secrets / `.env` with credentials.
- Don’t invent portfolio facts — sync from `src/data` / Mythos CONFIG / verified GitHub.
- Prefer small, focused diffs; update this CONTEXT change log when done.
- Windows: this clone may need `git -c safe.directory=...` if ownership is “dubious”; don’t rewrite global git config unless the user asks.

## Agent workflow (token-saving)

1. Read **this file** (+ only files listed for the task).
2. Do the change.
3. Append a **Change log** entry (date, what, why, key paths).
4. If Mythos: edit workspace HTML → run sync script → commit `public/3d`.
5. Commit/push only when the user asks (unless they already asked in the same turn).

## Change log

### 2026-12-10 — 2.5D cinematic quality & performance upgrade (local, not committed/deployed)
- Hero assets rebuilt without primitives: identity astrolabe seal (engraved tympan, rete escapement, gimbals, lock arcs), vault pedestal/vitrine/gem artifacts, world tree canopy/roots, nexus island (strata rock, water, lotus gate), monumental gateway (no bloom/composer), engineered tech installation.
- Engine: shared renderer, `idleHz` ambient rate, `scrollLinked`, 15 Hz shadow refresh, work-time adaptive DPR, build quiet window; `lib.studio()`, `machined` bake, marble/gold bake rework; `renderStage` fixes milky transmission glass (three shadow-map clear colour bug).
- Measured (1440×900 @1.5, GTX 1650, dev server): settled sections 60 fps at DPR 1.5, engine work ≈1.5–5 ms/frame; warm full-page scroll best runs 18.6–20 ms avg (flat mode 17.3); cold scroll 32 ms avg vs 37.8 before. Mobile 390 = low tier, 3 live scenes. Paths: `src/three/{engine,lib,kit,types}.ts`, `src/three/scenes/*`, `src/components/DimensionStage.tsx`.

### 2026-12-09 — 2.5D cinematic dimensional layer (local, not deployed)
- Added `three@0.187` + `src/three/` engine (`kit.ts`, `depthStore.ts`, `types.ts`) and `DimensionStage`; per-section procedural scenes: gateway arch/portal (bloom desktop only), identity seal, tech installation, vault plinth, data-driven world tree, nexus floating garden.
- Rewrote `Hero`, `About`, `Skills`, `Projects`, `Timeline`, `Contact` around anchored DOM controls; nav depth toggle (`mythos-depth`). Timeline now sorted chronologically with era filters + ←/→ stepping.
- Realm seams: section borders removed, edges fade to shared ink (`dimension.css`).
- Verified desktop 1440 + mobile 390: interactions, `?depth=0` fallback (0 canvases), reduced motion (0 idle draws), ~60fps, ≤4 live contexts.

### 2026-12-08 — Interaction QA fixes (local)
- Tech Core: removed `onFocus` auto-select that raced with click and cleared bay; capsule core `pointer-events: auto` so it clears selection.
- Vault: changing tier filter closes open artifact detail so Lab/Archive lists stay reachable.
- Verified: portal enter, seals, bay/conduits, vault filters+detail, tree nodes, nexus awaken+channels, `/3d` boot. Still local-only.

### 2026-12-08 — MYTHOS interactive world overhaul (local)
- Gateway: activatable portal (scrolls to Identity) + pointer tilt on arch.
- Identity: expandable inscription + principle seals (progressive disclosure).
- Tech Core: selectable bays energize conduits + detail status; core clears selection.
- Vault/Tree: clearer affordances; tree glow follows event kind.
- Nexus: awaken portal then reveal working contact channels.
- `interact.css` + updated `TechConduitMap` hot paths. Still local-only.

### 2026-12-08 — MYTHOS structural composition redesign (local)
- Removed photo-plate-first design; realms use material CSS atmospheres.
- Structural SVG architecture: ArchGate, TechConduitMap, PedestalNiche, NexusPortalRing (`structures.tsx` + `structure.css`).
- Sections rebuilt so content lives inside structures (gateway arch stage, identity tablet, tech machine bays, vault niches, tree monument, nexus portal).
- Still local-only.

### 2026-12-08 — MYTHOS composition reconstruction (local)
- New `compose.css` + rewritten sections: monumental Gateway typography, Identity exhibition, Tech constellation (no HUD cards), Vault editorial index, World Tree inscription, Nexus display links.
- Reduced plate/card dominance — content participates in composition; midground ornaments quieted.
- Still local-only.

### 2026-12-08 — MYTHOS visual integration rescue (local)
- Soft-mask environment plates (no hard JPG rectangles); open Tech Core veil for capsule.
- World Tree: remove center JPG box — SVG organism + interactive nodes; lighter env-surface UI.
- Capsule: drop void side-shades / black rectangular feather; elliptical mask + glow only.
- Pointer parallax midground, atmosphere drift; thinner glass panels / editorial Identity.
- Still local-only.

### 2026-12-08 — MYTHOS visual worldbuilding overhaul (local)
- Environment plates in `public/mythos/` (gateway, identity, neural, vault, world-tree, nexus).
- SVG ornament library + `MythosEnvironment` shells: columns, orrery, meander, mandala, vines, World Tree.
- Sections rewritten as distinct realms (Citadel / Hall of Origins / Neural Temple / Celestial Library / Yggdrasil / Garden of Eternity).
- Still local-only — no deploy until approved.

### 2026-12-08 — MYTHOS // FUTURE ARCHIVE local redesign (no deploy yet)
- Palette/fonts → Void/Deep Space + Ion Cyan/Holo Violet/Mythic Gold/Solar Green; Space Grotesk / Manrope / IBM Plex Mono.
- MYTHOS OS modules: Gateway, Identity Archive, Technology Core, Artifact Vault (featured/archive/lab), World Tree (kind labels), Nexus.
- Data: `vault` on projects; education root on timeline (`edu-hutech`).
- Paths: `layout.tsx`, `globals.css`, `Navigation`, `Hero`, `About`, `Skills`, `Projects`, `Timeline`, `Contact`, `Footer`, `AmbientSciFi`.
- Local-only until user approves deploy. Production `next build` may still hit Windows EISDIR on this machine; `tsc --noEmit` clean.

### 2026-12-08 — Add local R&D: JARVIS Neural Touchpad + AI Research Studio
- Projects from local folders (`JARVIS_Gesture_Desktop`, `AI Research Studio`); optional `repositoryUrl`; Mythos entries without public links.

### 2026-12-08 — Add Aura Hi-Fi web player to project archive
- New project `aura-player` in `src/data/projects.ts` + theme + Mythos CONFIG / `public/3d`; live https://lllvpn4423.github.io/aura-player/

### 2026-12-08 — Sync project archive copy with live repo READMEs
- Updated `src/data/projects.ts` + themes + Mythos CONFIG for Celestial Cat (72), Study Desk JP/EN/ZH+Culture, PT Desk, Trang Tran Web ops, client portfolios, AWS report; synced `public/3d`.

### 2026-12-08 — Portfolio README + GitHub About refresh
- Updated `README.md` (2D + Mythos) and GitHub About/topics for this repo; also READMEs/About for client portfolios `MaiYenVy_Portfolio`, `porfolio_Tran_Dan_Dan`, `Trang_Tran_Porfolio`.

### 2026-12-03 — Mythos A–D: tiers, perf, IBL, bloom, shadows, cinematic
- Boot **Performance / Balanced / Cinematic** + particle/DPR budgets; HDRI shipped to `public/3d/assets/hdri/`; balanced bloom/shadows/vignette/camera easing; sync script copies HDR.
- Source: `index-mythos.html` · ship: `public/3d/index.html`, `scripts/sync-mythos-3d.mjs`.

### 2026-12-03 — Mythos 3D visual alignment with 2D archive
- Boot + HUD palette (#2ec4d6 / warm accent), copy aligned with 2D Digital Archive; synced `public/3d/index.html` via `sync-mythos-3d.mjs` (source: `index-mythos.html`).

### 2026-12-03 — Add Study Desk agent prompt doc
- `docs/study-workspace-agent-prompt.md` — product brief for future bilingual study workspace (separate repo).

### 2026-12-03 — 2D premium visual pass (3D unchanged)
- Editorial typography tokens, section headings, refined Hero manifest panel, nav/footer polish, softer project card gradients & ambient layer.
- Paths: `src/app/globals.css`, `src/components/SectionHeading.tsx`, `Hero`, `Navigation`, `About`, `Skills`, `Projects`, `Timeline`, `Contact`, `Footer`, `AmbientSciFi`, `layout.tsx`.

### 2026-11-05 — Add agent CONTEXT + always-on Cursor rule
- Added `CONTEXT.md` (project brief + map + constraints + this log).
- Added `.cursor/rules/project-context.mdc` (`alwaysApply: true`) so agents must read/update this file.
- **Why:** Cut token burn from full-repo rediscovery on every agent session.

### 2026-11-02 — Mythos on same repo + readability / boot fixes (summary)
- Shipped slim Mythos under `public/3d/`; Hero CTA; cross-links 2D↔3D.
- Boot crash fix: rename load queue `_q` → `_lq`.
- Faster boot (crit-first queue, defer heavy GLBs); lower particles/DPR for less lag.
- HUD text pass: higher canvas supersample, Segoe UI bold, stronger contrast, shorter archive cards, less fog on HUD beats, more frontal camera.
- Paths: `public/3d/index.html`, `src/components/Hero.tsx`, `src/data/profile.ts`, `scripts/sync-mythos-3d.mjs`.
