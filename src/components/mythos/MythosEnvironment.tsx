import type { ReactNode } from "react";

export type MythosRealm =
  | "gateway"
  | "identity"
  | "tech"
  | "vault"
  | "tree"
  | "nexus";

type Props = {
  realm: MythosRealm;
  children: ReactNode;
  className?: string;
  id?: string;
};

/**
 * Realm shell — material/atmosphere only.
 * Visual design lives in structural compositions inside children (not photo plates).
 */
export function MythosEnvironment({ realm, children, className = "", id }: Props) {
  return (
    <section
      id={id}
      className={`mythos-realm mythos-realm--${realm} relative overflow-hidden scroll-mt-24 ${className}`}
    >
      <div className="mythos-atmosphere pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative z-[3]">{children}</div>
    </section>
  );
}
