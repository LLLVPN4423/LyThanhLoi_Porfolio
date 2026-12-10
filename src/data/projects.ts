export type ProjectLink = { label: string; url: string };

export type Project = {
  id: string;
  name: string;
  shortDescription: string;
  purpose: string;
  features: string[];
  technologies: string[];
  status?: string;
  role?: string;
  /** Omit when the project is local-only / not on public GitHub yet. */
  repositoryUrl?: string;
  sourceRepos?: ProjectLink[];
  demoUrl?: string;
  demoVerified?: boolean;
  liveDemos?: ProjectLink[];
  accent: "cyan" | "violet" | "amber" | "emerald";
  glyph: string;
  /** Artifact Vault: featured showcase / archive / experimental lab. */
  vault?: "featured" | "archive" | "lab";
};

/** Content verified from profile PDF and public GitHub README where available. */
export const projects: Project[] = [
  {
    id: "crayonnote",
    name: "CrayonNote",
    shortDescription:
      "Cross-platform note-taking app (.NET MAUI) with AI-powered speech-to-text.",
    purpose:
      "Optimize digitization of audio recordings and multimedia data management on mobile devices.",
    features: [
      "Cross-platform .NET MAUI client",
      "Local data with SQLite ORM",
      "Speech-to-text via OpenAI Whisper API",
      "Azure OpenAI integration",
      "MVVM architecture",
    ],
    technologies: [
      ".NET MAUI",
      "C#",
      "SQLite (ORM)",
      "OpenAI Whisper API",
      "Azure OpenAI",
      "MVVM",
    ],
    role: "End-to-end development",
    repositoryUrl: "https://github.com/LLLVPN4423/CrayonNote",
    accent: "violet",
    glyph: "✎",
    vault: "archive",
  },
  {
    id: "minihongo",
    name: "MiniHongo",
    shortDescription:
      "Mobile app for Japanese vocabulary and Kanji learning across platforms.",
    purpose:
      "Interactive learning tool that manages a large vocabulary database seamlessly on multiple platforms.",
    features: [
      "Vocabulary and Kanji study flows",
      "SQLite local storage",
      "RESTful API backend",
      "MVVM pattern",
      "UI/UX optimization",
    ],
    technologies: [".NET MAUI", "C#", "SQLite", "RESTful API", "MVVM"],
    role: "Team lead, Backend-dev, UI/UX Optimization",
    repositoryUrl: "https://github.com/LLLVPN4423/miNihongo",
    accent: "cyan",
    glyph: "文",
    vault: "archive",
  },
  {
    id: "aiko-tarot",
    name: "Celestial Cat Tarot (Pet Tarot)",
    shortDescription:
      "Bilingual (VI/EN) online tarot with a custom 72-card Celestial Cat deck, interactive reading room, and rule-based (no AI) interpretations.",
    purpose:
      "Warm, accessible tarot readings with a custom 72-card deck — spreads, themes, depth levels, journal/share — without LLM/AI gateway dependencies.",
    features: [
      "Custom 72-card deck (22 Major + suit expansions; not RWS 78)",
      "Reading room: spread, theme, depth → shuffle → pick → flip → interpret",
      "Spreads: 1 / 3 / 5 cards and Celtic Cross 10 (`?spread=`)",
      "Themes: general, love, career, finance, self, family, spiritual",
      "Deterministic rule-based engine (position + orientation + motifs)",
      "Card library, journal & share (localStorage / URL hash); VI ↔ EN",
    ],
    technologies: [
      "Next.js 16",
      "React 19",
      "TypeScript",
      "Tailwind CSS 4",
      "Framer Motion",
    ],
    role: "Sole developer",
    repositoryUrl: "https://github.com/LLLVPN4423/Aiko_Tarot_web",
    demoUrl: "https://pet-tarot-rose.vercel.app",
    demoVerified: true,
    accent: "amber",
    glyph: "☽",
    vault: "featured",
  },
  {
    id: "study-desk",
    name: "Study Desk",
    shortDescription:
      "Local-first study workspace — Desk (files/PDF/audio) + Learn (JP / EN / ZH HSK) + Culture atlas (Japan & China) with FSRS reviews.",
    purpose:
      "Calm personal study desk plus placement-driven JP/EN/ZH paths and culture stories → flashcards. Unofficial practice — not affiliated with JLPT / IELTS / HSK.",
    features: [
      "Desk: studio editor, PDF/audio, tasks, focus timer, themes",
      "Learn JP: OpenJLPT N5–N1 vocab/grammar/kanji · placement · FSRS · mocks",
      "Learn EN: CEFR-J-style A1–C2 · placement · FSRS · mocks",
      "Learn ZH: HSK 3.0 bands 1–6 · grammar · hanzi · placement · FSRS · mocks",
      "Culture JP/CN atlases (~115+ stories each) → add study cards",
      "Backup/restore v2 (localStorage + IndexedDB); study-room Meet/Zoom links",
    ],
    technologies: [
      "Next.js",
      "TypeScript",
      "Tailwind CSS",
      "OpenJLPT",
      "CEFR-J",
      "HSK 3.0 data",
      "howler.js",
    ],
    role: "Sole developer",
    repositoryUrl: "https://github.com/LLLVPN4423/Study_Desk",
    demoUrl: "https://study-desk-livid.vercel.app",
    demoVerified: true,
    accent: "cyan",
    glyph: "机",
    vault: "featured",
  },
  {
    id: "pt-coach",
    name: "PT Desk (PT Coach)",
    shortDescription:
      "Personal VN-language workout & meal coach — plans by BMI/style/equipment, 3D GIFs, per-set and per-meal check-ins (localStorage).",
    purpose:
      "Browser-only fitness desk for training and nutrition planning with clear medical disclaimers — not a substitute for professional PT or medical advice.",
    features: [
      "Onboarding: goals, 10 training styles, venue/equipment, medical flags & disclaimers",
      "Plan generation: Mifflin–St Jeor TDEE/macros, BMI-based volume, rest/training cadence",
      "Today: circumstance check-in; tick each set and meal; water; soft deload by readiness",
      "Weekly roadmap with RX lines, Gym Visual 3D GIFs + muscle maps, exercise swap",
      "Food catalog + Open Food Facts barcode lookup; progress (adherence, RPE, BMI)",
      "Settings export/import JSON backup — no backend required",
    ],
    technologies: [
      "Next.js 16",
      "TypeScript",
      "Tailwind CSS 4",
      "localStorage",
      "Open Food Facts API",
    ],
    role: "Sole developer",
    repositoryUrl: "https://github.com/LLLVPN4423/pt-coach-webapp",
    demoUrl: "https://pt-coach-webapp.vercel.app",
    demoVerified: true,
    accent: "emerald",
    glyph: "⚡",
    vault: "featured",
  },
  {
    id: "trang-tran-hair",
    name: "Trang Tran Hair Salon — Website",
    shortDescription:
      "Production salon platform (Sóc Trăng): portfolio, pricing, bookings, Moroccanoil showcase, loyalty, legal pages, and Admin Portal.",
    purpose:
      "Operate Trang Tran Hair Salon online — customer storefront plus RBAC admin (Platform / Salon) on Cloudflare Pages + Cloud Run + Firebase.",
    features: [
      "Portfolio: hero, artist, gallery/lookbook, FAQ",
      "Service catalog & booking cart → admin-confirmed appointments",
      "Moroccanoil shop as showcase (e-commerce off by default; staff-confirmed VietQR when enabled)",
      "Email + Google auth, account, loyalty points, Privacy Center, legal/HKD pages",
      "Admin: services, products, promos, schedules, invoices, customers, revenue (RBAC)",
      "SEO (sitemap, JSON-LD, llms.txt); FE Cloudflare Pages + API Google Cloud Run",
    ],
    technologies: [
      "React 19",
      "Vite 6",
      "TypeScript",
      "Tailwind CSS 4",
      ".NET 10",
      "Firebase",
      "Firestore",
      "Cloudflare Pages",
      "Google Cloud Run",
    ],
    role: "Sole developer",
    repositoryUrl: "https://github.com/LLLVPN4423/Trang_Tran_Web",
    demoUrl: "https://trangtran-hair.pages.dev",
    demoVerified: true,
    accent: "violet",
    glyph: "✂",
    vault: "featured",
  },
  {
    id: "client-portfolios",
    name: "Client Personal Portfolios",
    shortDescription:
      "Three custom client brand sites: Midnight Royal SPA, communications/events HTML portfolio, and editorial salon portfolio (EN/VI).",
    purpose:
      "Deliver polished personal-brand sites for clients (distinct from the salon commerce platform). Each site is tailored to the person’s profile and hosted on GitHub Pages or Vercel.",
    features: [
      "Mai Yến Vy — Midnight Royal · Vintage Storybook (React + Vite + Tailwind, GitHub Pages)",
      "Trần Đan Đan — communications / events / PR single-page galleries (HTML + Tailwind CDN)",
      "Trang Tran — editorial parallax, salon tour, Drive lookbook, EN/VI (Vercel); CTA to salon site",
      "Responsive sections, client-driven content, and verified live URLs",
    ],
    technologies: [
      "React",
      "Vite",
      "Tailwind CSS",
      "HTML / CSS / JS",
      "GitHub Pages",
      "Vercel",
    ],
    role: "Sole developer (design & implementation)",
    repositoryUrl: "https://github.com/LLLVPN4423/MaiYenVy_Portfolio",
    sourceRepos: [
      {
        label: "Trần Dan Dan",
        url: "https://github.com/LLLVPN4423/porfolio_Tran_Dan_Dan",
      },
      {
        label: "Trang Tran",
        url: "https://github.com/LLLVPN4423/Trang_Tran_Porfolio",
      },
    ],
    liveDemos: [
      {
        label: "Mai Yen Vy",
        url: "https://lllvpn4423.github.io/MaiYenVy_Portfolio/",
      },
      {
        label: "Trần Dan Dan",
        url: "https://lllvpn4423.github.io/porfolio_Tran_Dan_Dan/",
      },
      {
        label: "Trang Tran",
        url: "https://trang-tran-portfolio.vercel.app/",
      },
    ],
    demoVerified: true,
    accent: "emerald",
    glyph: "◉",
    vault: "featured",
  },
  {
    id: "aws-report",
    name: "AWS Internship Report Site",
    shortDescription:
      "Bilingual Hugo internship report for AWS Vietnam FCJ Cloud Engineer — auto-deployed to GitHub Pages.",
    purpose:
      "Structured bilingual internship documentation with Hugo Extended, learn theme, and GitHub Actions CI/CD.",
    features: [
      "Hugo Extended + hugo-theme-learn (FCJ Workshop template)",
      "English & Vietnamese content",
      "GitHub Actions CI/CD to GitHub Pages",
      "Author profile and internship period documented in README",
    ],
    technologies: ["Hugo", "GitHub Actions", "GitHub Pages"],
    repositoryUrl: "https://github.com/LLLVPN4423/aws-internship-report-site",
    demoUrl: "https://LLLVPN4423.github.io/aws-internship-report-site/",
    demoVerified: true,
    accent: "emerald",
    glyph: "☁",
    vault: "archive",
  },
  {
    id: "taskmanager",
    name: "Task Management System",
    shortDescription:
      "Online task management and team collaboration with permissions and progress tracking.",
    purpose:
      "Support teams with role-based access, task tracking, and collaboration workflows.",
    features: [
      "User permission management",
      "Task and progress tracking",
      "RESTful API",
      "Spring Security",
    ],
    technologies: [
      "Java Spring Boot",
      "MySQL",
      "Spring Security",
      "Hibernate (JPA)",
      "RESTful API",
    ],
    role: "Team lead, Backend-dev",
    repositoryUrl: "https://github.com/LLLVPN4423/TaskManager",
    accent: "cyan",
    glyph: "☑",
    vault: "archive",
  },
  {
    id: "jarvis-gesture",
    name: "J.A.R.V.I.S. Neural Touchpad",
    shortDescription:
      "Hand-tracking desktop companion for ESP32 JARVIS Scouter / smart glass — 3D joint biomechanics, One-Euro smoothing, and JOHN offline voice (sherpa-onnx).",
    purpose:
      "Smooth desktop testing of gesture + voice before porting to ESP32 HUD: MediaPipe hands, gesture UDP packets, and offline VAD/KWS/ASR/TTS with run profiles (full / lite / embedded_sim).",
    features: [
      "Profiles: desktop_full, desktop_lite, embedded_sim (UDP gesture broadcast)",
      "3D joint-angle biomechanics + One-Euro smoothing; idle throttle & inference thread",
      "Desktop control / piano modes; ESP32 Scouter HUD protocol (JSON over UDP)",
      "JOHN voice: Silero VAD + KWS (john/jarvis) + multi ASR backends + Supertonic TTS",
      "ASR options: VietNote streaming, zipformer VI, Whisper, Moonshine, and more",
      "Firmware path for Arduino SSD1306 scouter; packet sniffer tools",
    ],
    technologies: [
      "Python",
      "MediaPipe",
      "sherpa-onnx",
      "ESP32 / Arduino",
      "UDP JSON HUD",
      "OpenCV",
    ],
    role: "Sole developer",
    status: "Local R&D (not on public GitHub yet)",
    accent: "cyan",
    glyph: "⬡",
    vault: "lab",
  },
  {
    id: "ai-research-studio",
    name: "AI Research Studio",
    shortDescription:
      "Local-first research workspace: projects, documents, literature matrix, notes/tasks, methodology, citations, and a grounded assistant.",
    purpose:
      "Run private research on your PC — upload papers, discover literature (OpenAlex / Crossref / arXiv), manage notes and citations, with retrieval-first answers and optional Ollama / OpenAI-compatible LLM.",
    features: [
      "Projects with archive / overview; EN/VI UI, light/dark theme, in-app Guide",
      "Document upload (PDF, DOCX, TXT, MD, CSV, XLSX) + extraction + FTS5 search",
      "Literature CRUD; CSV/RIS/BibTeX import & export; Discover + DOI enrich",
      "Notes, tasks, research questions, methodology; APA-like citations",
      "Assistant: evidence retrieval by default; optional grounded LLM with [Sn] cites",
      "One-click Windows launchers; data stays under local data/ (share zip without secrets)",
    ],
    technologies: [
      "Python 3.12 / FastAPI",
      "Next.js",
      "SQLite FTS5",
      "PyMuPDF",
      "Ollama (optional)",
      "OpenAlex / Crossref / arXiv",
    ],
    role: "Sole developer",
    status: "Local-first MVP (not on public GitHub yet)",
    accent: "violet",
    glyph: "◈",
    vault: "lab",
  },
  {
    id: "aura-player",
    name: "Aura — Hi-Fi Web Player",
    shortDescription:
      "Premium minimalist Hi-Fi web music player (PWA): Pure mode, LUFS, gapless, headphone EQ, Lab analysis; local yt-dlp + Cobalt.",
    purpose:
      "Listening-first browser player (artwork-forward UI) with clean signal path options, queue/studio tools, and optional YouTube/Cobalt ingest — no npm/Vite build for local serve.",
    features: [
      "Pure / Direct path (EQ, crossfeed, loudness, limiter off)",
      "Headphone EQ presets, 10-band EQ + tones, Bauer crossfeed",
      "Crossfade / gapless dual-audio, LUFS loudness (~−14), soft limiter",
      "ID3 tags & quality badge; sleep, favorites, Media Session",
      "Queue DnD + playlist JSON; Lab: peak/RMS/true peak, BPM, LUFS, DR, waveform",
      "YouTube via local yt-dlp; Cobalt for GitHub Pages; drag-drop many codecs",
    ],
    technologies: [
      "Vanilla JS (ES modules)",
      "PWA",
      "Web Audio",
      "GitHub Pages",
      "yt-dlp (local)",
      "Cobalt",
    ],
    role: "Sole developer",
    repositoryUrl: "https://github.com/LLLVPN4423/aura-player",
    demoUrl: "https://lllvpn4423.github.io/aura-player/",
    demoVerified: true,
    accent: "amber",
    glyph: "◎",
    vault: "featured",
  },
  {
    id: "music-player",
    name: "Music Player (Desktop)",
    shortDescription:
      "Windows multimedia player with modern UI, playlists, and multiple formats.",
    purpose:
      "Desktop playback experience with playlist management and tested quality workflows.",
    features: [
      "Playlist management",
      "Multiple audio formats",
      "Modern WinForms UI",
      "Automated testing (Gauge, NUnit)",
    ],
    technologies: ["C#", "WinForms", ".NET", "NUnit", "Gauge", "Adobe XD"],
    role: "Team lead, Backend-dev, UI/UX Design",
    repositoryUrl: "https://github.com/LLLVPN4423/MusicProject_FinalCCPM",
    accent: "violet",
    glyph: "♫",
    vault: "archive",
  },
];
