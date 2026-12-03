import Link from "next/link";
import { personalDossiers } from "@/data/personalDossiers";
import { profile } from "@/data/profile";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

const attributes = [
  { label: "Identity", value: profile.nameDisplay },
  { label: "Date of birth", value: profile.birthDate },
  { label: "Institute", value: profile.education.program },
  { label: "Academy", value: profile.education.school },
  { label: "Cycle", value: profile.education.period },
  { label: "Focus", value: profile.roles.join(" · ") },
];

export function About() {
  return (
    <section id="about" className="scroll-mt-24 border-t border-panel-border py-24">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <Reveal>
          <SectionHeading
            eyebrow="Character profile"
            title="About Me"
            lead="Background, working style, and interests — drawn from my CV and dossiers."
            accent="violet"
          />
        </Reveal>

        <div className="mt-12 grid gap-8 md:grid-cols-2">
          <Reveal delayMs={100}>
            <div className="surface-panel p-6 md:p-7">
              <h3 className="font-[family-name:var(--font-mono)] text-xs text-cyan-glow uppercase">
                Summary
              </h3>
              <div className="mt-4 space-y-5">
                {profile.aboutSummary.map((block) => (
                  <div key={block.title}>
                    <p className="font-[family-name:var(--font-mono)] text-[11px] tracking-wide text-cyan-glow/90 uppercase">
                      {block.title}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-text-muted">{block.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          <Reveal delayMs={180}>
            <div className="flex flex-col gap-6">
              <div className="surface-panel surface-panel--elevated p-6 md:p-7">
                <h3 className="font-[family-name:var(--font-mono)] text-xs text-cyan-glow uppercase">
                  Attributes
                </h3>
                <dl className="mt-4 space-y-3">
                  {attributes.map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-[7rem_1fr] gap-2 border-b border-panel-border/60 pb-3 text-sm last:border-0"
                    >
                      <dt className="text-text-muted">{row.label}</dt>
                      <dd className="text-text-primary">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div>
                <h3 className="font-[family-name:var(--font-mono)] text-xs text-cyan-glow uppercase">
                  Personal interests
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {personalDossiers.map((d) => (
                    <Link
                      key={d.slug}
                      href={`/dossier/${d.slug}`}
                      title={d.hint}
                      className="rounded-lg border border-panel-border bg-panel px-4 py-2 text-sm text-cyan-glow hover:bg-panel/80"
                    >
                      {d.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
