import fs from "fs";

const p = "src/app/globals.css";
let s = fs.readFileSync(p, "utf8");

const start = s.indexOf(".mythos-plate {");
const end = s.indexOf(".mythos-frame-corner {");
if (start < 0 || end < 0) {
  console.error("markers", start, end);
  process.exit(1);
}

const insert = `.mythos-plate {
  z-index: 0;
}

.mythos-plate-mask {
  position: absolute;
  inset: 0;
  -webkit-mask-image: radial-gradient(ellipse 92% 88% at 50% 42%, #000 42%, transparent 78%);
  mask-image: radial-gradient(ellipse 92% 88% at 50% 42%, #000 42%, transparent 78%);
}

.mythos-plate-mask--gateway {
  -webkit-mask-image: radial-gradient(ellipse 105% 95% at 68% 45%, #000 38%, transparent 82%);
  mask-image: radial-gradient(ellipse 105% 95% at 68% 45%, #000 38%, transparent 82%);
}

.mythos-plate-mask--tech {
  -webkit-mask-image: radial-gradient(ellipse 70% 75% at 50% 48%, #000 28%, transparent 72%);
  mask-image: radial-gradient(ellipse 70% 75% at 50% 48%, #000 28%, transparent 72%);
}

.mythos-plate-mask--tree {
  -webkit-mask-image: radial-gradient(ellipse 78% 92% at 50% 38%, #000 32%, transparent 76%);
  mask-image: radial-gradient(ellipse 78% 92% at 50% 38%, #000 32%, transparent 76%);
}

.mythos-plate-mask--nexus {
  -webkit-mask-image: radial-gradient(ellipse 95% 80% at 50% 55%, #000 40%, transparent 80%);
  mask-image: radial-gradient(ellipse 95% 80% at 50% 55%, #000 40%, transparent 80%);
}

.mythos-plate-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  opacity: 0.88;
  filter: saturate(1.08) contrast(1.06);
}

.mythos-realm--gateway .mythos-plate-img {
  object-position: 72% center;
}

.mythos-realm--tree .mythos-plate-img {
  object-position: center 18%;
  opacity: 0.92;
}

.mythos-realm--nexus .mythos-plate-img {
  filter: saturate(1.12) brightness(1.04);
}

.mythos-plate-veil {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.mythos-plate-veil--gateway {
  background:
    linear-gradient(105deg, rgba(9, 13, 21, 0.78) 0%, rgba(9, 13, 21, 0.28) 40%, rgba(9, 13, 21, 0.12) 70%, rgba(9, 13, 21, 0.4) 100%),
    radial-gradient(ellipse 55% 65% at 78% 42%, rgba(155, 139, 235, 0.18), transparent 70%);
}

.mythos-plate-veil--identity {
  background:
    linear-gradient(180deg, rgba(12, 17, 26, 0.42) 0%, rgba(12, 17, 26, 0.62) 100%),
    linear-gradient(90deg, rgba(197, 164, 94, 0.08), transparent 45%, rgba(182, 160, 220, 0.08));
}

.mythos-plate-veil--tech {
  background:
    radial-gradient(ellipse 42% 52% at 50% 52%, transparent 0%, rgba(7, 11, 18, 0.35) 55%, rgba(7, 11, 18, 0.82) 100%),
    linear-gradient(180deg, rgba(7, 11, 18, 0.45) 0%, transparent 35%, rgba(7, 11, 18, 0.7) 100%);
}

.mythos-plate-veil--vault {
  background:
    linear-gradient(165deg, rgba(10, 14, 22, 0.4) 0%, rgba(10, 14, 22, 0.62) 55%, rgba(10, 14, 22, 0.78) 100%),
    radial-gradient(ellipse 45% 35% at 50% 0%, rgba(197, 164, 94, 0.12), transparent 60%);
}

.mythos-plate-veil--tree {
  background:
    linear-gradient(90deg, rgba(8, 17, 14, 0.55) 0%, transparent 42%, transparent 58%, rgba(8, 17, 14, 0.55) 100%),
    linear-gradient(180deg, rgba(8, 17, 14, 0.2) 0%, transparent 40%, rgba(8, 17, 14, 0.7) 100%);
}

.mythos-plate-veil--nexus {
  background:
    linear-gradient(180deg, rgba(18, 26, 31, 0.28) 0%, rgba(18, 26, 31, 0.5) 100%),
    radial-gradient(ellipse 65% 55% at 50% 60%, rgba(244, 243, 237, 0.1), transparent 70%);
}

.mythos-atmosphere {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    radial-gradient(1.5px 1.5px at 12% 22%, rgba(220, 229, 233, 0.35), transparent),
    radial-gradient(1px 1px at 28% 68%, rgba(101, 221, 242, 0.4), transparent),
    radial-gradient(1.5px 1.5px at 72% 18%, rgba(197, 164, 94, 0.35), transparent),
    radial-gradient(1px 1px at 84% 56%, rgba(155, 139, 235, 0.35), transparent),
    radial-gradient(1px 1px at 46% 42%, rgba(220, 229, 233, 0.25), transparent),
    radial-gradient(1.5px 1.5px at 58% 78%, rgba(131, 185, 139, 0.3), transparent);
  opacity: 0.55;
  animation: mythos-drift 36s linear infinite;
}

@keyframes mythos-drift {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(-1.5%, -2%, 0); }
}

.mythos-midground {
  z-index: 1;
}

.mythos-parallax-layer {
  z-index: 1;
}

.mythos-frame {
  border: none;
}

`;

s = s.slice(0, start) + insert + s.slice(end);

// Soften holo-panel
s = s.replace(
  /\.holo-panel \{[\s\S]*?\n\}/,
  `.holo-panel {
  border: 1px solid color-mix(in srgb, var(--color-cyan-glow) 18%, transparent);
  background: color-mix(in srgb, var(--color-void-elevated) 28%, transparent);
  backdrop-filter: blur(10px) saturate(1.1);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--color-silver) 14%, transparent);
}

.env-surface {
  border-left: 1px solid color-mix(in srgb, var(--color-accent-warm) 45%, transparent);
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--color-void) 55%, transparent),
    transparent 85%
  );
  padding: 1.25rem 1.25rem 1.25rem 1.35rem;
}

.env-surface--strong {
  border: 1px solid color-mix(in srgb, var(--color-silver) 22%, transparent);
  background: color-mix(in srgb, var(--color-void-elevated) 38%, transparent);
  backdrop-filter: blur(12px);
  border-radius: 1rem;
  padding: 1.35rem 1.5rem;
}

.text-on-scene {
  text-shadow:
    0 1px 2px rgba(9, 13, 21, 0.85),
    0 8px 28px rgba(9, 13, 21, 0.55);
}`,
);

// World tree: no rectangular jpg subject
s = s.replace(
  /\.world-tree-visual \{[\s\S]*?\.world-tree-svg-overlay \{[\s\S]*?\n\}/,
  `.world-tree-visual {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 420px;
  isolation: isolate;
}

.world-tree-glow {
  position: absolute;
  inset: 8% 18%;
  border-radius: 50%;
  background: radial-gradient(
    ellipse at center,
    color-mix(in srgb, var(--color-solar-green) 28%, transparent),
    color-mix(in srgb, var(--color-astral) 12%, transparent) 45%,
    transparent 70%
  );
  filter: blur(8px);
  z-index: 0;
  animation: mythos-breathe 8s ease-in-out infinite;
}

@keyframes mythos-breathe {
  0%, 100% { opacity: 0.55; transform: scale(1); }
  50% { opacity: 0.85; transform: scale(1.04); }
}

.world-tree-svg-overlay {
  position: relative;
  z-index: 1;
  width: min(100%, 420px);
  height: auto;
  filter: drop-shadow(0 12px 40px rgba(131, 185, 139, 0.35));
}`,
);

// Capsule: remove void-rectangle feather / side shades that create black boxes
s = s.replace(
  /\.skills-capsule-backdrop \{[\s\S]*?\.skills-capsule-core\.skills-capsule-live \.skills-capsule-backdrop \{[\s\S]*?\n\}/,
  `.skills-capsule-backdrop {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 0;
  width: 130%;
  height: 120%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  border-radius: 50%;
  background: radial-gradient(
    ellipse 45% 50% at 50% 48%,
    color-mix(in srgb, #65ddf2 12%, transparent) 0%,
    color-mix(in srgb, #9b8beb 8%, transparent) 35%,
    transparent 70%
  );
  opacity: 0;
  transition: opacity 0.9s ease;
}

.skills-capsule-core.skills-capsule-live .skills-capsule-backdrop {
  opacity: 1;
}`,
);

s = s.replace(
  /\.skills-capsule-edge-feather \{[\s\S]*?\n\}/,
  `.skills-capsule-edge-feather {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background: radial-gradient(
    ellipse 58% 64% at 50% 44%,
    transparent 42%,
    color-mix(in srgb, #070b12 35%, transparent) 68%,
    transparent 88%
  );
  opacity: 0.85;
}`,
);

s = s.replace(
  /\.skills-capsule-side-shade \{[\s\S]*?\.skills-capsule-side-shade--right \{[\s\S]*?\n\}/,
  `.skills-capsule-side-shade {
  display: none;
}

.skills-capsule-side-shade--left,
.skills-capsule-side-shade--right {
  display: none;
}`,
);

s = s.replace(
  /\.skills-capsule-video-mask \{[\s\S]*?\n\}/,
  `.skills-capsule-video-mask {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  -webkit-mask-image: radial-gradient(ellipse 48% 58% at 50% 44%, #000 52%, transparent 78%);
  mask-image: radial-gradient(ellipse 48% 58% at 50% 44%, #000 52%, transparent 78%);
}`,
);

// reduced motion for atmosphere
if (!s.includes("mythos-atmosphere")) {
  /* already inserted above */
}
s = s.replace(
  `@media (prefers-reduced-motion: reduce) {
  .mythos-spin-slow,
  .mythos-spin-med,
  .mythos-spin-fast {
    animation: none;
  }
}`,
  `@media (prefers-reduced-motion: reduce) {
  .mythos-spin-slow,
  .mythos-spin-med,
  .mythos-spin-fast,
  .mythos-atmosphere,
  .world-tree-glow {
    animation: none;
  }
}`,
);

fs.writeFileSync(p, s);
console.log("patched", p);
