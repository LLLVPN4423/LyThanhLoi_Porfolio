type Accent = "cyan" | "violet" | "neutral";

const accentClass: Record<Accent, string> = {
  cyan: "text-cyan-glow/85",
  violet: "text-violet-glow/80",
  neutral: "text-text-muted",
};

type Props = {
  eyebrow: string;
  title: string;
  lead?: string;
  accent?: Accent;
  className?: string;
};

export function SectionHeading({
  eyebrow,
  title,
  lead,
  accent = "cyan",
  className = "",
}: Props) {
  return (
    <header className={`section-heading ${className}`.trim()}>
      <p className={`section-eyebrow ${accentClass[accent]}`}>{eyebrow}</p>
      <h2 className="section-title mt-3">{title}</h2>
      {lead ? <p className="section-lead mt-4 max-w-2xl">{lead}</p> : null}
    </header>
  );
}