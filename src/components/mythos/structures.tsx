/** Structural architecture — the design IS these frames, not photos behind text. */

export function ArchGateShell({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1200 900" preserveAspectRatio="xMidYMax meet" aria-hidden>
      <defs>
        <linearGradient id="marble" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1a2433" />
          <stop offset="22%" stopColor="#C2D5E6" stopOpacity="0.55" />
          <stop offset="50%" stopColor="#F4F3ED" stopOpacity="0.35" />
          <stop offset="78%" stopColor="#C2D5E6" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#151E2A" />
        </linearGradient>
        <linearGradient id="goldLine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#E8D5A3" />
          <stop offset="100%" stopColor="#C5A45E" />
        </linearGradient>
        <linearGradient id="cyanEnergy" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#65DDF2" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#9B8BEB" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      {/* floor plane */}
      <path d="M40 820 L600 700 L1160 820 L1160 860 L40 860 Z" fill="#0c121c" opacity="0.9" />
      <path d="M40 820 L600 700 L1160 820" fill="none" stroke="url(#goldLine)" strokeWidth="2" opacity="0.55" />
      {/* left pier */}
      <rect x="80" y="160" width="110" height="660" fill="url(#marble)" />
      <rect x="70" y="140" width="130" height="36" fill="url(#goldLine)" opacity="0.75" />
      <rect x="65" y="800" width="140" height="28" fill="url(#goldLine)" opacity="0.55" />
      {/* right pier */}
      <rect x="1010" y="160" width="110" height="660" fill="url(#marble)" />
      <rect x="1000" y="140" width="130" height="36" fill="url(#goldLine)" opacity="0.75" />
      <rect x="995" y="800" width="140" height="28" fill="url(#goldLine)" opacity="0.55" />
      {/* arch */}
      <path d="M190 300 C190 80 1010 80 1010 300" fill="none" stroke="url(#marble)" strokeWidth="48" />
      <path d="M210 300 C210 120 990 120 990 300" fill="none" stroke="url(#cyanEnergy)" strokeWidth="3" opacity="0.55" />
      {/* meander on arch */}
      <path
        d="M280 150 h40 v-16 h40 v32 h40 v-16 h40 v16 h40"
        fill="none"
        stroke="#C5A45E"
        strokeWidth="2"
        opacity="0.5"
        transform="translate(120,20)"
      />
      {/* celestial ring behind opening */}
      <g className="struct-orbit" style={{ transformOrigin: "600px 380px" }}>
        <ellipse cx="600" cy="380" rx="220" ry="70" fill="none" stroke="#65DDF2" strokeWidth="1.2" opacity="0.35" />
        <ellipse cx="600" cy="380" rx="160" ry="160" fill="none" stroke="#9B8BEB" strokeWidth="1" opacity="0.25" transform="rotate(25 600 380)" />
        <circle cx="780" cy="380" r="5" fill="#C2D5E6" />
      </g>
    </svg>
  );
}

const CONDUIT_PATHS = [
  "M500 230 L180 120",
  "M500 230 L820 120",
  "M380 350 L160 320",
  "M620 350 L840 320",
  "M500 470 L200 580",
  "M500 470 L800 580",
] as const;

const CONDUIT_TERMINALS = [
  [180, 120],
  [820, 120],
  [160, 320],
  [840, 320],
  [200, 580],
  [800, 580],
] as const;

export function TechConduitMap({
  className = "",
  activeBay = null,
}: {
  className?: string;
  /** 0–5 selected bay; null = idle */
  activeBay?: number | null;
}) {
  return (
    <svg className={className} viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <defs>
        <linearGradient id="conduit" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#65DDF2" stopOpacity="0" />
          <stop offset="50%" stopColor="#65DDF2" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#9B8BEB" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="500" cy="350" r="120" fill="none" stroke="#C2D5E6" strokeWidth="2" opacity="0.35" />
      <circle
        cx="500"
        cy="350"
        r="90"
        fill="none"
        stroke="#65DDF2"
        strokeWidth="1.5"
        opacity={activeBay !== null ? 0.75 : 0.45}
        className="struct-orbit"
        style={{ transformOrigin: "500px 350px" }}
      />
      <circle cx="500" cy="350" r="55" fill="none" stroke="#9B8BEB" strokeWidth="1" opacity="0.5" />
      {CONDUIT_PATHS.map((d, i) => (
        <path
          key={d}
          d={d}
          className={`conduit-path ${activeBay === i ? "is-hot" : ""}`}
        />
      ))}
      {CONDUIT_TERMINALS.map(([x, y], i) => (
        <g key={i} className={`conduit-terminal ${activeBay === i ? "is-hot" : ""}`}>
          <rect
            x={x - 18}
            y={y - 18}
            width="36"
            height="36"
            fill="none"
            stroke={activeBay === i ? "#65DDF2" : "#C5A45E"}
            strokeWidth="1.2"
          />
          <circle cx={x} cy={y} r="4" fill="#65DDF2" />
        </g>
      ))}
    </svg>
  );
}

export function PedestalNiche({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden>
      <path d="M10 8 L190 8 L175 32 L25 32 Z" fill="#151E2A" stroke="#C5A45E" strokeWidth="1" opacity="0.7" />
      <path d="M30 32 L170 32 L160 38 L40 38 Z" fill="#0c121c" opacity="0.9" />
    </svg>
  );
}

export function NexusPortalRing({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 600" aria-hidden>
      <defs>
        <radialGradient id="portalCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F4F3ED" stopOpacity="0.35" />
          <stop offset="40%" stopColor="#83B98B" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#090D15" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="300" cy="300" r="180" fill="url(#portalCore)" />
      <circle cx="300" cy="300" r="200" fill="none" stroke="#C2D5E6" strokeWidth="8" opacity="0.45" />
      <circle cx="300" cy="300" r="220" fill="none" stroke="#C5A45E" strokeWidth="2" opacity="0.5" className="struct-orbit" style={{ transformOrigin: "300px 300px" }} />
      <circle cx="300" cy="300" r="160" fill="none" stroke="#83B98B" strokeWidth="1.5" opacity="0.4" />
      {/* lotus petals */}
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i * Math.PI) / 4;
        const x = 300 + Math.cos(a) * 240;
        const y = 300 + Math.sin(a) * 240;
        return (
          <ellipse
            key={i}
            cx={x}
            cy={y}
            rx="14"
            ry="28"
            fill="none"
            stroke="#A6C8A6"
            strokeWidth="1.2"
            opacity="0.55"
            transform={`rotate(${(i * 45) + 90} ${x} ${y})`}
          />
        );
      })}
    </svg>
  );
}

export function TabletRails({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 80 400" preserveAspectRatio="none" aria-hidden>
      <rect x="20" y="0" width="18" height="400" fill="url(#marbleFallback)" opacity="0.5" />
      <rect x="16" y="0" width="26" height="12" fill="#C5A45E" opacity="0.6" />
      <rect x="16" y="388" width="26" height="12" fill="#C5A45E" opacity="0.45" />
      <defs>
        <linearGradient id="marbleFallback" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#151E2A" />
          <stop offset="50%" stopColor="#C2D5E6" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#151E2A" />
        </linearGradient>
      </defs>
    </svg>
  );
}
