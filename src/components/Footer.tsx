import { profile } from "@/data/profile";

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-panel-border py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 md:flex-row md:items-center md:justify-between md:px-6">
        <div className="max-w-md">
          <p className="font-[family-name:var(--font-display)] text-sm tracking-wide text-text-primary">
            {profile.tagline}
          </p>
          <p className="mt-2 text-sm text-text-muted">
            © {year} {profile.nameDisplay}
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-muted" aria-label="Footer">
          <a href="#projects" className="transition hover:text-text-primary">
            Archive
          </a>
          <a href={profile.mythosUrl} className="transition hover:text-accent-warm">
            3D Mythos
          </a>
          <a
            href={profile.github}
            className="transition hover:text-cyan-glow"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
          <a href="#hero" className="transition hover:text-text-primary">
            Top
          </a>
        </nav>
      </div>
    </footer>
  );
}
