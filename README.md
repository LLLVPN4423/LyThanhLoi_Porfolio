# Ly Thanh Loi — Digital Archive

Fantasy × tech personal portfolio for **Ly Thanh Loi** (HUTECH — Vietnam–Japan Institute): editorial **2D** site plus immersive **3D Mythos** experience.

**Live**

- **2D archive:** [ly-thanh-loi-porfolio.vercel.app](https://ly-thanh-loi-porfolio.vercel.app/)
- **3D Mythos:** [ly-thanh-loi-porfolio.vercel.app/3d/index.html](https://ly-thanh-loi-porfolio.vercel.app/3d/index.html)

## What’s included

| Surface | Description |
|--------|-------------|
| **2D (Next.js)** | Profile, skill modules, project archive, chronicle timeline, contact portal |
| **3D Mythos** | Scroll-driven Three.js ship tour (`public/3d/`) with Performance / Balanced / Cinematic tiers |
| **Content** | Driven from `src/data/*` — profile, projects, timeline, skills, dossiers |

Switch modes anytime: Hero **3D Mythos** ↔ Mythos boot/end **2D Digital Archive**.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build

```bash
npm run build
npm start
```

Production build uses **Turbopack** (`next build --turbopack`). On some Windows drives (e.g. exFAT), `npm run build` may fail with `EISDIR` during `readlink`. Development (`npm run dev`) still works. For a local production build on Windows:

```powershell
.\scripts\build-ntfs.ps1
```

Deploying via **Vercel** or **GitHub Actions** (Linux) is unaffected.

## Mythos 3D

- Shipped build: `public/3d/index.html` + allowlisted GLBs + HDRI
- Authoring source (outside this repo): edit Mythos HTML, then `node scripts/sync-mythos-3d.mjs`
- Quality: boot picker or `?q=performance|balanced|cinematic` · FPS: `#fps=1`
- See [`CONTEXT.md`](./CONTEXT.md) for agent/project map

## Stack

- Next.js 15 · React 19 · Tailwind CSS 4
- Three.js 0.147 (static Mythos HTML)
- Deploy: Vercel

## Content sources

- Profile / CV (verified facts only)
- Public GitHub project repos — linked from the archive, not vendored here

## Client portfolios (related)

| Site | Live | Repo |
|------|------|------|
| Mai Yến Vy | [GitHub Pages](https://lllvpn4423.github.io/MaiYenVy_Portfolio/) | [MaiYenVy_Portfolio](https://github.com/LLLVPN4423/MaiYenVy_Portfolio) |
| Trần Đan Đan | [GitHub Pages](https://lllvpn4423.github.io/porfolio_Tran_Dan_Dan/) | [porfolio_Tran_Dan_Dan](https://github.com/LLLVPN4423/porfolio_Tran_Dan_Dan) |
| Trang Tran | [Vercel](https://trang-tran-portfolio.vercel.app/) | [Trang_Tran_Porfolio](https://github.com/LLLVPN4423/Trang_Tran_Porfolio) |

## Verified live demos (selected projects)

| Project | URL |
|--------|-----|
| AWS Internship Report Site | https://LLLVPN4423.github.io/aws-internship-report-site/ |
| Celestial Cat Tarot (Pet Tarot) | https://pet-tarot-rose.vercel.app |
| Trang Tran Hair Salon — Website | https://trangtran-hair.pages.dev |
| Study Desk | https://study-desk-livid.vercel.app |
| PT Desk (PT Coach) | https://pt-coach-webapp.vercel.app |
| Aura — Hi-Fi Web Player | https://lllvpn4423.github.io/aura-player/ |

## Repository

[https://github.com/LLLVPN4423/LyThanhLoi_Porfolio](https://github.com/LLLVPN4423/LyThanhLoi_Porfolio)
