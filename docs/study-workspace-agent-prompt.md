# Agent prompt — Bilingual Study Workspace (copy everything below the line)

---

You are building a **new product** (separate repo from the Ly Thanh Loi portfolio). The owner is **Ly Thanh Loi** — HUTECH Vietnam–Japan Institute, IT student (backend/full-stack), EN B2+, Japanese ~N4 (self-assessed, JLPT planned), experience: tour guide (JP/EN), AWS FCJ intern, salon full-stack (Cloudflare + GCP), **MiniHongo** (.NET MAUI + API), **CrayonNote** (Whisper/Azure OpenAI).

## North Star (one sentence)

**A bilingual study workspace** where users manage files, audio, and deadlines on a personal “desk,” while following **Japanese (JLPT-oriented)** and **English (IELTS/CEFR-oriented)** learning paths with shared SRS, placement tests, and optional Japan culture context — **freemium** (EN/JP features gated; workspace basics free).

## Product name

Working title: **Study Desk** / **Bilingual Desk** (rename if a better domain-friendly name fits).

## Do NOT

- Build Notion + Spotify + Anki + Zoom + full LMS in v1.
- Scrape Jisho/JNTO/Google Places without license; use open datasets listed below.
- Ship copyrighted JLPT/IELTS **exam content** — only **format-similar practice** with clear “unofficial practice” labeling.
- Over-engineer: prefer Phase 1 MVP, data-driven content, minimal abstractions matching existing conventions in the repo you create.

## Architecture (4 layers)

1. **Core platform** — auth, billing flags, user progress, SRS engine, placement → path generator.
2. **Track JP** — vocab, kanji, grammar, JLPT-style quizzes, culture modules.
3. **Track EN** — vocab, grammar, read/listen/write/speak drills, IELTS-style practice.
4. **Workspace** — uploads, folders/tags, MP3 player, calendar/deadlines, themes, optional study-room link (Meet/Zoom URL in Phase 1; WebRTC Phase 3).

**MiniHongo (existing GitHub: `LLLVPN4423/miNihongo`):** treat as **future integration** — shared API for JP vocab/kanji; Phase 1 may seed from **OpenJLPT** if MiniHongo API is not ready.

## Phase 1 MVP (must ship first — 8–10 weeks part-time scope)

### Workspace

- Sign up / sign in.
- One **workspace** per user (multi-desk = Pro later).
- Upload **PDF** + **MP3** (user-owned files only); size limits on free tier.
- Folders or tags; simple file list.
- **Deadlines / study tasks** with due date + done checkbox.
- **Pomodoro or focus timer** (optional but small).
- Basic **desk theme** (2–3 presets).

### Learning (minimal but real)

- **Placement test** (static question bank): JP → approximate N5–N2 band; EN → approximate A2–C1 (honest labels, not “certified”).
- **One generated roadmap** from placement (template weeks, not AI-heavy).
- **SRS flashcards** using **FSRS** (`ts-fsrs` npm): start with **JP vocab** seeded from **OpenJLPT** OR **EN vocab** from **CEFR-J CSV** — implement **one language deck fully** in Phase 1, scaffold the second track (empty UI + data model).
- **Dictionary lookup**: JP via local/JMdict-derived index or OpenJLPT search; EN via CEFR-J / simple definitions — **rate limit on free tier**.

### Deploy

- Web app deployable (Vercel/Cloudflare Pages + API on Cloud Run or Next API routes).
- README: setup, env vars, data attribution, Phase 2 roadmap.
- No secrets in git.

## Phase 2 (document in README, do not block Phase 1)

- Full EN track parity; grammar drills JP+EN.
- JLPT / IELTS **section mocks** with timers.
- PDF highlight → flashcard; **Whisper** transcription for user audio (pattern from CrayonNote).
- **Freemium + SePay** (Vietnam) — mirror patterns from Trang Tran salon project mentally, do not copy secrets.
- Pro: dual active paths, unlimited SRS, OCR, more storage.

## Phase 3 (document only)

- Japan **culture explorer** (map/list from open data).
- **LiveKit** or self-hosted **plugNmeet** for study rooms.
- AI writing/speaking feedback with strict rate limits and disclaimers.

## Recommended tech stack (prefer unless strong reason)

| Layer | Choice |
|-------|--------|
| Web | **Next.js** (App Router), TypeScript, Tailwind 4 |
| SRS | **ts-fsrs** (MIT) |
| API | **ASP.NET Core** *or* Next.js Route Handlers — owner knows C#; pick one stack for Phase 1 consistency |
| DB | **PostgreSQL** (e.g. Neon) |
| File storage | **S3-compatible** (R2 / Neon Storage) |
| Auth | Firebase Auth, Better Auth, or Neon Auth — simple email + OAuth |
| PDF | **react-pdf**; highlights later with react-pdf-highlighter-plus |
| Audio | **howler.js** for user MP3 |
| Calendar | FullCalendar or lightweight custom |

## Open data & libraries (use these, cite in ATTRIBUTION.md)

### Japanese

- **OpenJLPT** — https://github.com/evanclan/OpenJLPT (CC BY-SA 4.0): vocab, kanji, grammar, SQLite/JSON/npm `openjlpt`.
- **JLPT Vocab API** (dev fallback) — https://github.com/wkei/jlpt-vocab-api
- **JMdict simplified** — https://github.com/scriptin/jmdict-simplified (dictionary; attribution required).
- **Tatoeba** exports — JP↔EN example sentences (check CC BY / CC0 subsets).

### English

- **CEFR-J vocabulary & grammar** — https://github.com/openlanguageprofiles/olp-en-cefrj (cite TUFS CEFR-J).
- **Kelly CEFR frequency EN** — https://github.com/kotoshu/frequency-list-kelly
- Optional: **Words-CEFR-Dataset** — https://github.com/Maximax67/Words-CEFR-Dataset

### Japan culture / travel (Phase 2–3 content)

- **japan-travel-mcp** dataset — Hugging Face `open-travel/japan-travel-mcp-data` (CC BY 4.0).
- **japan-heritage** — https://github.com/code4fukui/japan-heritage (MIT).
- Wikivoyage listings — https://github.com/baturin/wikivoyage-listings (CC BY-SA — respect SA if redistributing DB).

### Reference OSS (patterns, not necessarily fork)

- OpenLingo, FreeLingo — placement + path + SRS UX.
- Skola / Flashy — FSRS PWA patterns.
- LiveKit Meet — Phase 3 video.

## Freemium rules (implement flags in DB early)

| Free | Pro |
|------|-----|
| 1 workspace, storage cap | Multiple desks, larger storage |
| 1 active learning path | JP + EN simultaneously |
| SRS / lookup daily caps | Unlimited + PDF tools |
| Basic themes | Full desk customization |
| 1 short mock / month | Full timed mocks |

## UI / UX direction

- Clean, professional — **not** childish gamification; optional streak/XP from **verified study time** only.
- **i18n**: UI in **English** first; JP labels where pedagogically useful; owner is Vietnamese — optional VI later.
- Accessible: keyboard-friendly EN typing drills in Phase 2; respect `prefers-reduced-motion`.

## Quality bar for the agent

1. **Scaffold repo** with clear folder structure, env example, README.
2. Implement **Phase 1 MVP** end-to-end (auth → workspace → upload → deadline → placement → SRS reviews for at least JP **or** EN).
3. **ATTRIBUTION.md** for all datasets.
4. **No fake demo links** in README.
5. Match code style: minimal diff, self-explanatory names, comments only for non-obvious logic.
6. After MVP: provide **exact steps** to add MiniHongo API sync and portfolio project entry text (for https://github.com/LLLVPN4423/LyThanhLoi_Porfolio — separate task).

## Portfolio blurb (for later — do not deploy to portfolio repo in this task)

> **Bilingual Study Workspace** — personal desk for documents and audio, placement-driven JP (JLPT) and EN (IELTS/CEFR) paths, FSRS reviews, and Japan culture modules from open data. Solo developer; Next.js, Postgres, object storage.

## First message to agent after pasting this prompt

Use this exact follow-up if needed:

```
Create a new git repo at D:\download\<project-name>\ with Phase 1 MVP only.
Confirm stack choice (Next-only vs Next + ASP.NET API) in README before coding.
Seed JP vocab from OpenJLPT (document CC BY-SA handling).
Do not push to GitHub until I ask.
```

---

*End of prompt — copy from "You are building" through the follow-up block.*
