"use client";

/** Soft cosmic + solarpunk atmosphere for MYTHOS OS (parallax layers). */
export function AmbientSciFi() {
  return (
    <div
      className="ambient-scifi pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-55"
      aria-hidden
    >
      <div className="ambient-parallax-slow absolute inset-0">
        <div className="neon-strip neon-strip-a opacity-70" />
        <div className="neon-strip neon-strip-b opacity-50" />
        <div className="garden-vine garden-vine-left opacity-60" />
        <div className="garden-vine garden-vine-right opacity-50" />
      </div>
      <div className="ambient-parallax-fast absolute inset-0">
        <div className="absolute top-[16%] left-[10%] h-28 w-28 rounded-full bg-violet-glow/10 blur-3xl" />
        <div className="absolute top-[40%] right-[12%] h-36 w-36 rounded-full bg-cyan-glow/10 blur-3xl" />
        <div className="absolute bottom-[18%] left-[30%] h-32 w-32 rounded-full bg-solar-green/10 blur-3xl" />
      </div>
    </div>
  );
}
