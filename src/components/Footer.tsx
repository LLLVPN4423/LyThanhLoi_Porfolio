import { profile } from "@/data/profile";

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/10 py-12">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-[var(--compose-gutter,1.5rem)] md:flex-row md:items-end md:justify-between">
        <div>
          <p className="compose-kicker">Mythos OS</p>
          <p className="mt-2 font-[family-name:var(--font-display)] text-lg tracking-wide">
            MYTHOS // FUTURE ARCHIVE
          </p>
          <p className="mt-2 text-sm text-text-muted">
            © {year} {profile.nameDisplay}
          </p>
        </div>
        <nav
          className="flex flex-wrap gap-x-6 gap-y-2 font-[family-name:var(--font-mono)] text-[11px] tracking-[0.16em] text-text-muted uppercase"
          aria-label="Footer"
        >
          <a href="#hero" className="hover:text-text-primary">
            Gateway
          </a>
          <a href="#projects" className="hover:text-text-primary">
            Vault
          </a>
          <a href="#timeline" className="hover:text-text-primary">
            World Tree
          </a>
          <a href="#contact" className="hover:text-text-primary">
            Nexus
          </a>
          <a href={profile.mythosUrl} className="hover:text-accent-warm">
            3D
          </a>
        </nav>
      </div>
    </footer>
  );
}
