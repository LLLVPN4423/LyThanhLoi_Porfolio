import type { Metadata } from "next";
import {
  Anton,
  Chakra_Petch,
  Cinzel,
  Cormorant_Garamond,
  Fraunces,
  IBM_Plex_Mono,
  Manrope,
  Noto_Sans_Runic,
  Space_Grotesk,
  Unbounded,
} from "next/font/google";
import "./globals.css";
import "./compose.css";
import "./structure.css";
import "./interact.css";
import "./dimension.css";
import "./realms.css";
import "./loader.css";
import { AmbientSciFi } from "@/components/AmbientSciFi";
import { Navigation } from "@/components/Navigation";
import { PageParallax } from "@/components/PageParallax";
import { PortfolioShell } from "@/components/PortfolioShell";
import { ScrollProgress } from "@/components/ScrollProgress";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

/* Realm typefaces: each realm owns one voice (see realms.css). Below-the-fold faces skip preload. */
const unbounded = Unbounded({ subsets: ["latin"], weight: ["300", "500", "800"], variable: "--font-gateway", display: "swap" });
const cormorant = Cormorant_Garamond({
  subsets: ["latin", "vietnamese"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--font-identity",
  display: "swap",
  preload: false,
});
const cinzel = Cinzel({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-carved", display: "swap", preload: false });
const chakra = Chakra_Petch({ subsets: ["latin"], weight: ["300", "500", "700"], variable: "--font-tech", display: "swap", preload: false });
const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--font-vault", display: "swap", preload: false });
const runic = Noto_Sans_Runic({ subsets: ["runic"], weight: "400", variable: "--font-runic", display: "swap", preload: false });
const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["300", "400"],
  style: ["normal", "italic"],
  variable: "--font-nexus",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "MYTHOS // FUTURE ARCHIVE — Ly Thanh Loi",
  description:
    "MYTHOS OS — futuristic personal archive of Ly Thanh Loi: identity, technology core, artifact vault, world tree chronicle, and nexus contact.",
  openGraph: {
    title: "MYTHOS // FUTURE ARCHIVE — Ly Thanh Loi",
    description:
      "A personal operating environment: Gateway, Identity Archive, Technology Core, Artifact Vault, World Tree, and Nexus.",
  },
};

/**
 * Provisional quality tier before first paint, so the loader's effect level is right
 * from its first frame. Manual preference or ?quality= wins; otherwise CPU/memory hints
 * only (the GPU probe runs at boot and refines html[data-q] — see src/three/quality.ts).
 */
const QUALITY_HINT = `(function(){try{var d=document.documentElement,q=new URLSearchParams(location.search).get("quality"),p=localStorage.getItem("mythos-2.5d-quality"),t;if(q==="high"||q==="cinematic")t="cinematic";else if(q==="balanced"||q==="performance"||q==="fallback")t=q;else if(p==="high")t="cinematic";else if(p==="balanced"||p==="performance")t=p;else{var c=navigator.hardwareConcurrency||4,m=navigator.deviceMemory||8;t=c<=4||m<=4?"performance":"balanced"}d.dataset.q=t}catch(e){}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={[
        spaceGrotesk,
        manrope,
        ibmPlexMono,
        unbounded,
        cormorant,
        cinzel,
        chakra,
        anton,
        runic,
        fraunces,
      ]
        .map((f) => f.variable)
        .join(" ")}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: QUALITY_HINT }} />
      </head>
      <body className="relative antialiased">
        <noscript>
          <style>{".mythos-loader{display:none!important}body{overflow:auto!important}"}</style>
        </noscript>
        <PageParallax />
        <AmbientSciFi />
        <ScrollProgress />
        <PortfolioShell>
          <Navigation />
          <main className="relative z-[1]">{children}</main>
        </PortfolioShell>
      </body>
    </html>
  );
}
