import type { Metadata } from "next";
import { IBM_Plex_Mono, Manrope, Space_Grotesk } from "next/font/google";
import "./globals.css";
import "./compose.css";
import "./structure.css";
import "./interact.css";
import "./dimension.css";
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${manrope.variable} ${ibmPlexMono.variable}`}
    >
      <body className="relative antialiased">
        <PageParallax />
        <AmbientSciFi />
        <ScrollProgress />
        <Navigation />
        <PortfolioShell>
          <main className="relative z-[1]">{children}</main>
        </PortfolioShell>
      </body>
    </html>
  );
}
