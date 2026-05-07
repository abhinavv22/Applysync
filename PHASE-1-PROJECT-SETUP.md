# Phase 1 — Project Setup & Foundation

> **Status:** ✅ Complete  
> **Goal:** Initialize the Chrome extension project with all tooling and configurations.

---

## What Was Done

### 1. Plasmo Framework Setup
- Initialized a Chrome extension project using [Plasmo](https://www.plasmo.com/) — a framework for building browser extensions with React/TypeScript.
- Project name: **SyncApply** (originally `ai-job-autofill`, rebranded later)
- Version: `0.1.0`
- Author: Vaibhav Singh

### 2. Technology Stack Chosen
| Layer | Technology |
|-------|-----------|
| Framework | Plasmo v0.90.5 |
| UI Library | React 18 |
| Language | TypeScript 5 |
| Styling | TailwindCSS 3 + PostCSS + Autoprefixer |
| Package Manager | pnpm |

### 3. Chrome Extension Manifest Permissions
Configured in `package.json` → `manifest`:
- **Permissions:** `storage`, `activeTab`, `scripting`
- **Host Permissions:**
  - `https://api.openai.com/*` — for AI API calls
  - `https://*.linkedin.com/*` — LinkedIn job pages
  - `https://*.indeed.com/*` — Indeed job pages
  - `https://*.greenhouse.io/*` — Greenhouse ATS
  - `https://*.lever.co/*` — Lever ATS
  - `https://*.myworkdayjobs.com/*` — Workday ATS

### 4. TypeScript Configuration (`tsconfig.json`)
- Extends Plasmo's base config
- Path alias: `~/*` → `./src/*` for clean imports
- Strict mode enabled
- JSX set to `react-jsx`

### 5. Styling Setup
- **TailwindCSS** with custom theme in `tailwind.config.js`
- **Custom color palettes:**
  - `brand` — Indigo-based (50–950), primary UI color
  - `surface` — Slate-based, used for dark backgrounds
- **Custom animations:** `fadeIn`, `slideUp`, `pulseGlow`, `shimmer`
- **Inter font** imported from Google Fonts
- **PostCSS** configured with Tailwind + Autoprefixer

### 6. Design System (`src/style.css`)
Pre-built reusable CSS component classes:
- `.glass-card` / `.glass-card-dark` — Glassmorphism cards
- `.btn-primary` / `.btn-secondary` / `.btn-ghost` — Button variants
- `.input-field` / `.label-text` — Form input styling
- `.section-card` — Content section containers
- `.badge` / `.badge-success` / `.badge-warning` / `.badge-error` — Status badges
- `.status-dot-*` — Green/amber/red indicator dots
- `.text-gradient` / `.shimmer-bg` — Gradient text & shimmer effect

---

## Key Files
| File | Purpose |
|------|---------|
| `package.json` | Dependencies, scripts, manifest config |
| `tsconfig.json` | TypeScript compiler settings |
| `tailwind.config.js` | Custom theme, colors, animations |
| `postcss.config.js` | PostCSS plugins |
| `src/style.css` | Global styles & component classes |
| `.env.example` | Environment variable template |
| `.gitignore` | Git ignore rules |

---

## How to Run
```bash
pnpm install    # Install dependencies
pnpm dev        # Start Plasmo dev server (hot reload)
pnpm build      # Production build → build/chrome-mv3-prod/
```
