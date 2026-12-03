import type { Metadata } from "next";
import { Cinzel, DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AmbientSciFi } from "@/components/AmbientSciFi";
import { Navigation } from "@/components/Navigation";
import { PageParallax } from "@/components/PageParallax";
import { PortfolioShell } from "@/components/PortfolioShell";
import { ScrollProgress } from "@/components/ScrollProgress";

const cinzel = Cinzel({
  subsets: ["latin"],
  variable: "--font-cinzel",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ly Thanh Loi — Digital Archive",
  description:
    "Portfolio of Ly Thanh Loi — HUTECH IT (Vietnam–Japan Institute). Backend, cross-platform apps, AI integration, and verified project archive.",
  openGraph: {
    title: "Ly Thanh Loi — Digital Archive",
    description:
      "Fantasy × tech portfolio: profile, skills, projects, timeline, and immersive 3D Mythos experience.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${cinzel.variable} ${dmSans.variable} ${jetbrains.variable}`}>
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
