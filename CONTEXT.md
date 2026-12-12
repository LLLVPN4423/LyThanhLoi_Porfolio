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
- Quality (`src/three/quality.ts`, no three import): public tiers `cinematic|balanced|performance|fallback` ↔ engine `high|medium|low` (fallback = no engine, designed 2D). `probeCaps()` (one throwaway context: WebGL version, `failIfMajorPerformanceCaveat`, unmasked GPU, MAX_TEXTURE_SIZE, cores, memory) → `classify()` score + GPU-family ceiling; screen width / UA are not inputs. Pref `auto|high|balanced|performance` in localStorage `mythos-2.5d-quality` (nav `QualitySelect`); GPU failures (context loss, 2 scene-build errors) counted in sessionStorage `mythos-2.5d-gl-failures`, ≥2 → fallback (Flat button retries and clears it). `?quality=cinematic|balanced|performance|fallback` test override. `<html data-q>` set provisionally by an inline head script, then by `quality.ts`. Engine runtime steering (`steer()`, only after entry +3 s): per-view scale/pressure first; Auto steps down after 5 s distress, up after 30 s headroom (60 s cooldown, ≤ detected); severe overload (10 s at >2.6 vsync) steps down even under a manual pref. Steps change live knobs only (DPR cap, px budget, live-scene cap, reach, shadow Hz, idle rate, transmission); shadows + material library change only on manual change / context restore (`rebuildAll`, generation counter). Trim keeps scenes that were costly to build (`buildMs`). DPR is per view: `min(dpr, sqrt(PX_BUDGET/area)) × view.scale`; a per-view controller (measured draw cost vs `WORK_BUDGET/visible`) shrinks `scale` (floor 0.55) then sets `pressure` (halves ambient + shadow Hz), recovers after 4 s; a GPU-bound detector shrinks the largest view. `holdBuilds(promise)` gates off-screen builds. `stats().perView` shows key/scale/dpr/cost.
- Opening sequence (replaces the old video intro + "Enter the archive" CTA): `MythosLoader` (SSR overlay, `src/app/loader.css`) shows real progress from the boot ledger `src/lib/boot.ts` (tasks: pending/active/done/failed/skipped, group 1 gates entry, phases loading→ready→entering→entered on `<html data-mythos>`). `src/lib/preload.ts` registers: G1 shell, boot-realm faces, three, engine, GPU material bakes, boot-realm scene (engine `onStage` via `DimensionStage bootKey`); G2 next 3 realms' modules + faces; G3 far realms + Nexus HDRI warm-up (idle, after entry). Every task has a timeout; failures mark "fallback" and never block entry; a skip button appears after 6 s. Hand-off: loader portal FLIPs onto the live `.gw-portal-hit` while the veil irises open and the Gateway camera eases out of the portal (`GatewayState.arrived`). Gateway type reveals key off `data-mythos`. Debug: `window.__mythosBoot.get()`.
- Render on demand: `SceneHandle.update()` returns true only while a transition/interaction needs full-rate frames; settled scenes tick at `idleHz` (30, identity 4) and reduced motion = 0 idle draws. Page scroll only redraws scenes with `scrollLinked: true` (gateway, tech, nexus). `shadowMap.autoUpdate=false`; engine refreshes each view's shadows at 15 Hz (30 mid-transition).
- Materials: `src/three/lib.ts` GPU-bakes PBR sets (bronze, gold, marble, obsidian, bark, rock, moss, tiles, steel, machined); `lib.get()` shared, `lib.own()` for per-scene tweaks; `lib.room()`/`lib.studio()` PMREM environments. Transparent stages render via `kit.renderStage()` (opaque clear for the transmission pass + shadow-map clear-colour fix — otherwise glass samples white).
- Scenes project `ctx.anchors` → CSS vars `--ax/--ay/--ar` on DOM `[data-anchor]` buttons: the DOM stays the real, accessible UI; canvas is presentation.
- Each stage has a 2D `fallback` (SVG/photo). Depth toggle in nav: localStorage `mythos-depth` (`on`/`off`), `?depth=0|1`.
- Shared helpers in `src/three/kit.ts` (`lathe` with world texel density, `reliefMaps`, `planarUV1`, `renderStage`, `fitDistance`); stage primitives in `src/app/dimension.css`, per-realm art direction in `src/app/realms.css` (`.mythos-realm--x`, realm fonts `--font-gateway|identity|carved|tech|vault|runic|nexus` loaded in `layout.tsx`). Debug: `window.__mythosEngine.stats()`.
- Vault artifacts are keyed by project `id` in `scenes/vault.ts` (tarot fan, open book, kettlebell, scissors, browser frames, vinyl; unknown ids → gem). Tree (`scenes/tree.ts`) = Yggdrasil: twisted trunk, 3 great roots + wells, tiered limbs, Midgard ring, Asgard deck; event pods hang on limbs by recency rank; selecting an event zooms the camera (`engaged`, cleared by drag). SVG fallbacks must round trig output (hydration).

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

### 2026-12-11 — Dimensional-portal loader, four quality tiers with runtime adaptation, responsive loader matrix (local, not committed/deployed)
- Loader rewritten (`src/components/MythosLoader.tsx`, `src/app/loader.css`): CSS-3D portal (plate, drum rings, dial, three axis orbits, gimbals, lens, core) inside a monumental frame (pylons with one lit cell per entry rite, lintel, keystone, dais), celestial layer, skyline, fog; seven chapters (Dormant → Opening) driven by real progress; cinematic title in a container-query info column; ledger collapsible (open by default ≥1500×850, bottom sheet on portrait, side sheet on phone landscape, close button + Esc). Compositions: wide, laptop, short desktop, tablet landscape/portrait, phone portrait/landscape, safe areas, `svh`. Tier CSS via `data-q`: performance/fallback still the orbits/core and drop parallax/glow; same art in every tier. Dev-only `?loader=dormant|structures|aligning|core|lit|ready` freezes a stage.
- Quality system: new `src/three/quality.ts`; `depthStore.ts` rebased on it; `engine.ts` live knobs, `steer()`, context lost/restored + `rebuildAll`, `shutdown()` on fallback, cost-aware trim; `lib.ts` `dispose()`; `boot.ts` `phaseAt` timestamps (+ auto-ready now sets `data-mythos=ready`); nav `QualitySelect` (`Navigation.tsx`, `.nav-quality` in `dimension.css`); `layout.tsx` head hint script.
- Measured (production build from a C: mirror, 1440×900 @1, GTX 1650 real hardware): uncached ready 2.1–2.9 s / Gateway interactive 4.4–4.8 s (before 3.0 / 5.0), 36–38 requests, ~770 KB; cached ready 2.0–2.2 s / interactive 4.0–4.2 s, 0 KB. Realm frames 16.6 ms avg, p95 ≤ 17 ms warm in all tiers; GPU resources cinematic 201 geo / 85 tex / 124 programs / 6 live, balanced 161 / 81 / 78 / 5, performance 77 / 51 / 54 / 3. Fallback: ready 0.5 s, 0 canvases. Context loss → restore rebuilds; second loss → 2D fallback. Tiers were forced via `?quality=` on the same GPU (simulated, not other hardware).

### 2026-12-10 — Cinematic MYTHOS opening sequence, real preloading, adaptive engine, responsive pass (local, not committed/deployed)
- Removed `PortfolioIntro` (2.1 MB video gate) + section unveil + reveal blur; new `MythosLoader`/`ArchiveSync`, `src/lib/{boot,preload}.ts`, `src/app/loader.css`; Gateway drops the CTA for a realm index, arrival spring in `scenes/gateway.ts`, squarer/landscape framing via `fitDistance(…, 23.5, 13.8)`.
- Scroll cost: `PageParallax` writes layer transforms (no `<html>` custom properties), `ScrollProgress` = rAF `scaleX` via ref, `Navigation` rAF + cached offsets; `world-tree.jpg` lazy; Nexus falls back to `lib.room()` if the HDRI fails; tree `__debug` removed.
- Responsive: short-desktop (`max-height:700px`) and phone-landscape Gateway compositions, coarse-pointer 40 px targets, anchored labels flip via `data-side`, sync chip moves bottom-centre on mobile. Navigation now sits inside the inert shell while loading.
- Measured (dev server, 1440×900 @1.5, GTX 1650): full-page scroll 36.4 → 18.1 ms avg (p95 66.7 → 16.8, >33 ms frames 55 → 2; warm reruns 16.6 / 0); realm p95 ≤ 16.9 ms everywhere (Identity/Tech were ~25). Cached entry: ready ≈3.7 s, interactive Gateway ≈5.4 s (old intro gated ~9.6 s). Heap after GC 160 MB (baseline 143 MB was not GC'd — not claimed as improved).

### 2026-12-10 — Distinct realm art direction + Yggdrasil refinement (local, not committed/deployed)
- Each realm has its own design language: Gateway (neo-futurist portal, transparent stage), Identity (ivory museum hall, rotating bronze seal ring driven by principle), Tech (cassette-futurist installation + holo panel), Vault (brutalist concrete + Y2K chrome, per-project artifacts from real data), World Tree (Norse/solarpunk Yggdrasil, runic chronicle staff, camera focus on event), Nexus (dawn sanctuary, sacred-geometry channel arc). Data/links unchanged.
- Paths: `src/app/realms.css`, `src/app/dimension.css`, `src/app/layout.tsx`, `src/components/{Hero,About,Skills,Projects,Timeline,Contact}.tsx`, `src/three/scenes/{gateway,vault,tree}.ts`, `src/three/lib.ts` (`concrete` bake).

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
