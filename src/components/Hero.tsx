import { profile } from "@/data/profile";
import { Reveal } from "./Reveal";

export function Hero() {
  return (
    <section
      id="hero"
      className="relative flex min-h-[92vh] flex-col justify-center overflow-hidden pt-28 pb-20"
    >
      <div
        className="parallax-grid-bg pointer-events-none absolute inset-0 grid-bg opacity-40"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-panel-border to-transparent"
        aria-hidden
      />

      <div className="relative mx-auto grid w-full max-w-6xl gap-14 px-4 md:grid-cols-[1.15fr_0.85fr] md:items-end md:gap-12 md:px-6 lg:items-center">
        <div>
          <Reveal>
            <p className="section-eyebrow text-cyan-glow/80">{profile.tagline}</p>
          </Reveal>
          <Reveal delayMs={70}>
            <h1 className="display-hero mt-5">{profile.nameDisplay}</h1>
          </Reveal>
          <Reveal delayMs={140}>
            <p className="prose-muted mt-6">{profile.headline}</p>
          </Reveal>
          <Reveal delayMs={210}>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-text-muted/95">
              {profile.careerGoal}
            </p>
          </Reveal>

          <Reveal delayMs={280}>
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Focus areas">
              {profile.roles.map((role) => (
                <li key={role}>
                  <span className="role-chip">{role}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delayMs={360}>
            <div className="mt-10 flex flex-wrap gap-3">
              <a href="#about" className="btn btn-primary">
                Profile
              </a>
              <a href="#projects" className="btn btn-secondary">
                Project archive
              </a>
              <a href={profile.mythosUrl} className="btn btn-accent">
                3D Mythos
              </a>
              <a
                href={profile.github}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
              >
                GitHub
              </a>
            </div>
          </Reveal>
        </div>

        <Reveal delayMs={180} className="flex justify-center md:justify-end">
          <aside className="surface-manifest w-full max-w-md" aria-label="Quick reference">
            <p className="font-[family-name:var(--font-mono)] text-[10px] tracking-[0.2em] text-accent-warm/90 uppercase">
              Archive manifest
            </p>
            <p className="mt-2 font-[family-name:var(--font-display)] text-xl tracking-wide text-text-primary">
              Systems · AI · Delivery
            </p>
            <dl className="manifest-grid">
              <div>
                <dt>Academy</dt>
                <dd>{profile.education.school}</dd>
              </div>
              <div>
                <dt>Program</dt>
                <dd>{profile.education.program}</dd>
              </div>
              <div>
                <dt>Cycle</dt>
                <dd>{profile.education.period}</dd>
              </div>
              <div>
                <dt>Repository</dt>
                <dd>
                  <a
                    href={profile.github}
                    className="text-cyan-glow hover:underline"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    @{profile.githubHandle}
                  </a>
                </dd>
              </div>
            </dl>
            <p className="mt-5 border-t border-panel-border/80 pt-4 font-[family-name:var(--font-mono)] text-[10px] leading-relaxed tracking-wide text-text-muted uppercase">
              status / online — focus / backend &amp; cross-platform
            </p>
          </aside>
        </Reveal>
      </div>
    </section>
  );
}