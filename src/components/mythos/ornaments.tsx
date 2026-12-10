/** Decorative SVG primitives for MYTHOS worldbuilding — architecture, myth patterns, celestial mechanics. */

export function MeanderBand({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden>
      <defs>
        <pattern id="meander" width="40" height="24" patternUnits="userSpaceOnUse">
          <path
            d="M0 12h8v-8h8v16h8v-8h8v8h8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </pattern>
      </defs>
      <rect width="400" height="24" fill="url(#meander)" opacity="0.85" />
    </svg>
  );
}

export function MandalaMedallion({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="0.9">
        <circle cx="100" cy="100" r="92" opacity="0.35" />
        <circle cx="100" cy="100" r="76" opacity="0.5" />
        <circle cx="100" cy="100" r="52" opacity="0.65" />
        <circle cx="100" cy="100" r="28" opacity="0.8" />
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i * Math.PI) / 6;
          const x1 = 100 + Math.cos(a) * 28;
          const y1 = 100 + Math.sin(a) * 28;
          const x2 = 100 + Math.cos(a) * 92;
          const y2 = 100 + Math.sin(a) * 92;
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} opacity="0.45" />;
        })}
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i * Math.PI) / 4 + Math.PI / 8;
          const cx = 100 + Math.cos(a) * 64;
          const cy = 100 + Math.sin(a) * 64;
          return <circle key={`p-${i}`} cx={cx} cy={cy} r="6" opacity="0.55" />;
        })}
        <path
          d="M100 40c18 18 18 42 0 60c-18-18-18-42 0-60zm0 120c-18-18-18-42 0-60c18 18 18 42 0 60z"
          opacity="0.4"
        />
      </g>
    </svg>
  );
}

export function NorseKnotCorner({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 80 80" aria-hidden>
      <path
        d="M8 8h28c16 0 28 12 28 28v28M8 8v28c0 16 12 28 28 28h28"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        opacity="0.7"
      />
      <path
        d="M20 20h16c10 0 16 6 16 16v16M20 20v16c0 10 6 16 16 16h16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity="0.45"
      />
      <circle cx="36" cy="36" r="4" fill="currentColor" opacity="0.5" />
    </svg>
  );
}

export function Orrery({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 320 320" aria-hidden>
      <defs>
        <radialGradient id="orreryCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#DCE5E9" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#65DDF2" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#9B8BEB" stopOpacity="0.05" />
        </radialGradient>
        <linearGradient id="chromeRing" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C2D5E6" />
          <stop offset="50%" stopColor="#65DDF2" />
          <stop offset="100%" stopColor="#C5A45E" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#chromeRing)" strokeWidth="1.6">
        <ellipse className="mythos-spin-slow" cx="160" cy="160" rx="140" ry="52" opacity="0.55" />
        <ellipse className="mythos-spin-med" cx="160" cy="160" rx="110" ry="110" opacity="0.4" transform="rotate(25 160 160)" />
        <ellipse className="mythos-spin-fast" cx="160" cy="160" rx="88" ry="34" opacity="0.7" transform="rotate(-18 160 160)" />
      </g>
      <circle cx="160" cy="160" r="22" fill="url(#orreryCore)" />
      <circle cx="160" cy="160" r="22" fill="none" stroke="#C5A45E" strokeWidth="1.2" opacity="0.8" />
      {/* orbiting bodies */}
      <g className="mythos-spin-med" style={{ transformOrigin: "160px 160px" }}>
        <circle cx="270" cy="160" r="7" fill="#C2D5E6" />
        <circle cx="70" cy="150" r="5" fill="#9B8BEB" />
        <circle cx="190" cy="70" r="4" fill="#65DDF2" />
      </g>
      <g fill="none" stroke="#C5A45E" strokeWidth="0.8" opacity="0.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <line
            key={i}
            x1="160"
            y1="160"
            x2={160 + Math.cos((i * Math.PI) / 3) * 70}
            y2={160 + Math.sin((i * Math.PI) / 3) * 70}
          />
        ))}
      </g>
    </svg>
  );
}

export function MonumentColumns({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 420 520" preserveAspectRatio="xMidYMax meet" aria-hidden>
      <defs>
        <linearGradient id="marbleCol" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1a2433" />
          <stop offset="35%" stopColor="#C2D5E6" stopOpacity="0.55" />
          <stop offset="50%" stopColor="#F4F3ED" stopOpacity="0.35" />
          <stop offset="65%" stopColor="#C2D5E6" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#151E2A" />
        </linearGradient>
        <linearGradient id="goldCap" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#E8D5A3" />
          <stop offset="100%" stopColor="#C5A45E" />
        </linearGradient>
      </defs>
      {/* left colonnade */}
      {[40, 110, 180].map((x) => (
        <g key={x}>
          <rect x={x} y="80" width="36" height="380" fill="url(#marbleCol)" opacity="0.85" />
          <rect x={x - 8} y="60" width="52" height="28" rx="2" fill="url(#goldCap)" opacity="0.75" />
          <rect x={x - 10} y="450" width="56" height="22" fill="url(#goldCap)" opacity="0.55" />
          <path
            d={`M${x + 4} 100 h28 M${x + 4} 160 h28 M${x + 4} 220 h28 M${x + 4} 280 h28 M${x + 4} 340 h28 M${x + 4} 400 h28`}
            stroke="#090D15"
            strokeWidth="0.6"
            opacity="0.35"
          />
        </g>
      ))}
      {/* arch */}
      <path
        d="M230 200 Q320 40 410 200"
        fill="none"
        stroke="url(#goldCap)"
        strokeWidth="8"
        opacity="0.55"
      />
      <path
        d="M240 200 Q320 70 400 200"
        fill="none"
        stroke="#65DDF2"
        strokeWidth="1.5"
        opacity="0.4"
      />
    </svg>
  );
}

export function ArchPortalFrame({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 600 400" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="archChrome" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C2D5E6" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#65DDF2" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#C5A45E" stopOpacity="0.8" />
        </linearGradient>
      </defs>
      <path
        d="M40 380 V160 Q40 40 300 40 Q560 40 560 160 V380"
        fill="none"
        stroke="url(#archChrome)"
        strokeWidth="10"
        opacity="0.55"
      />
      <path
        d="M70 380 V170 Q70 70 300 70 Q530 70 530 170 V380"
        fill="none"
        stroke="#9B8BEB"
        strokeWidth="2"
        opacity="0.35"
      />
      {/* meander on lintel */}
      <rect x="120" y="48" width="360" height="14" fill="none" stroke="#C5A45E" strokeWidth="1" opacity="0.5" />
    </svg>
  );
}

export function VineCluster({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 180 320" aria-hidden>
      <g fill="none" stroke="#83B98B" strokeWidth="2" opacity="0.75">
        <path d="M90 320 C70 260 120 220 80 160 C50 110 100 80 90 20" />
        <path d="M90 280 C120 240 140 200 130 140 C125 100 150 70 160 40" />
        <path d="M90 300 C50 250 30 210 40 150 C48 110 20 80 25 45" />
      </g>
      <g fill="#A6C8A6" opacity="0.7">
        <ellipse cx="78" cy="150" rx="14" ry="8" transform="rotate(-30 78 150)" />
        <ellipse cx="128" cy="170" rx="12" ry="7" transform="rotate(25 128 170)" />
        <ellipse cx="48" cy="200" rx="11" ry="6" transform="rotate(-15 48 200)" />
        <ellipse cx="100" cy="90" rx="13" ry="7" transform="rotate(10 100 90)" />
        <ellipse cx="145" cy="95" rx="10" ry="6" transform="rotate(40 145 95)" />
        <ellipse cx="35" cy="120" rx="9" ry="5" transform="rotate(-40 35 120)" />
      </g>
      <g fill="#C5A45E" opacity="0.45">
        <circle cx="90" cy="55" r="3" />
        <circle cx="120" cy="130" r="2.5" />
        <circle cx="55" cy="170" r="2" />
      </g>
    </svg>
  );
}

export function WorldTreeSvg({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 480 640" aria-hidden>
      <defs>
        <radialGradient id="canopyGlow" cx="50%" cy="30%" r="50%">
          <stop offset="0%" stopColor="#83B98B" stopOpacity="0.55" />
          <stop offset="60%" stopColor="#B6A0DC" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#090D15" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="trunkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1a2433" />
          <stop offset="40%" stopColor="#C5A45E" stopOpacity="0.7" />
          <stop offset="60%" stopColor="#83B98B" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#151E2A" />
        </linearGradient>
      </defs>
      <ellipse cx="240" cy="160" rx="200" ry="140" fill="url(#canopyGlow)" />
      {/* canopy arcs */}
      <g fill="none" stroke="#83B98B" strokeWidth="2" opacity="0.55">
        <path d="M80 200 Q140 60 240 80 Q340 60 400 200" />
        <path d="M100 220 Q160 100 240 110 Q320 100 380 220" />
        <path d="M60 240 Q120 140 180 160" />
        <path d="M420 240 Q360 140 300 160" />
        <path d="M140 180 Q200 40 280 90" />
        <path d="M340 180 Q280 40 200 100" />
      </g>
      {/* leaves / fruits */}
      <g fill="#A6C8A6" opacity="0.65">
        {[
          [140, 120],
          [200, 90],
          [260, 85],
          [310, 115],
          [170, 160],
          [290, 155],
          [230, 130],
          [110, 170],
          [360, 170],
        ].map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx="10" ry="6" />
        ))}
      </g>
      <g fill="#C5A45E" opacity="0.7">
        {[
          [190, 140],
          [250, 120],
          [300, 150],
          [160, 100],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="4" />
        ))}
      </g>
      {/* trunk */}
      <path
        d="M215 220 C225 300 210 380 220 470 C225 520 230 560 240 600 C250 560 255 520 260 470 C270 380 255 300 265 220 Z"
        fill="url(#trunkGrad)"
        opacity="0.9"
      />
      {/* knotwork on trunk */}
      <path
        d="M235 280 C250 300 230 320 245 340 C255 360 235 380 248 400"
        fill="none"
        stroke="#C5A45E"
        strokeWidth="1.5"
        opacity="0.55"
      />
      {/* roots */}
      <g fill="none" stroke="#83B98B" strokeWidth="3" opacity="0.65">
        <path d="M230 580 C180 600 120 610 60 620" />
        <path d="M240 590 C240 610 200 630 160 640" />
        <path d="M250 580 C300 600 360 610 420 620" />
        <path d="M245 590 C280 615 320 630 360 640" />
        <path d="M235 585 C200 620 140 635 100 645" />
      </g>
      <g fill="#65DDF2" opacity="0.5">
        <circle cx="90" cy="615" r="3" />
        <circle cx="380" cy="618" r="3" />
        <circle cx="180" cy="635" r="2.5" />
      </g>
    </svg>
  );
}

export function LotusCorner({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.7">
        <path d="M50 90 C30 70 20 50 50 20 C80 50 70 70 50 90 Z" />
        <path d="M50 90 C40 65 35 45 50 28 C65 45 60 65 50 90 Z" />
        <path d="M20 75 C35 60 40 45 50 35" />
        <path d="M80 75 C65 60 60 45 50 35" />
        <circle cx="50" cy="48" r="5" />
      </g>
    </svg>
  );
}
