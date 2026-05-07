# SyncApply — Project Architecture Overview

> **AI-powered browser extension that auto-fills job applications using your master resume.**  
> Built with Plasmo + React + TypeScript + TailwindCSS + Supabase + OpenAI

---

## Phase Documentation Index

| Phase | File | Summary |
|-------|------|---------|
| 1 | [PHASE-1-PROJECT-SETUP.md](./PHASE-1-PROJECT-SETUP.md) | Plasmo, TailwindCSS, design system, Chrome permissions |
| 2 | [PHASE-2-DATA-MODEL.md](./PHASE-2-DATA-MODEL.md) | Resume schema, TypeScript interfaces, Chrome storage |
| 3 | [PHASE-3-DOM-SCRAPING-AND-AUTOFILL.md](./PHASE-3-DOM-SCRAPING-AND-AUTOFILL.md) | DOM scraper, autofill engine, content script bridge |
| 4 | [PHASE-4-AI-INTEGRATION.md](./PHASE-4-AI-INTEGRATION.md) | OpenAI GPT field-mapping, PDF parser, background worker |
| 5 | [PHASE-5-UI-PAGES.md](./PHASE-5-UI-PAGES.md) | Popup dashboard, options page, resume editor |
| 6 | [PHASE-6-SUPABASE-AUTH-AND-CREDITS.md](./PHASE-6-SUPABASE-AUTH-AND-CREDITS.md) | Auth (signup/login), credit system, database schema |
| 7 | [PHASE-7-HYBRID-AUTO-APPLY.md](./PHASE-7-HYBRID-AUTO-APPLY.md) | The Orchestrator, Semi-Auto Pilot, and Ban Prevention |
| 8 | [PHASE-8-PRICING-AND-MONETIZATION.md](./PHASE-8-PRICING-AND-MONETIZATION.md) | Market research, competitive Freemium pricing strategy |
| 9 | [PHASE-9-LANDING-PAGE.md](./PHASE-9-LANDING-PAGE.md) | Static, high-conversion landing page (HTML/CSS/JS) |

---

## Complete File Map

```
e:\ai-job-autofill\
│
├── .env                          # Supabase keys (gitignored)
├── .env.example                  # Template for .env
├── .gitignore
├── package.json                  # Dependencies, scripts, manifest
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── tsconfig.json                 # TypeScript config with path aliases
├── tailwind.config.js            # Custom theme (brand/surface colors, animations)
├── postcss.config.js             # PostCSS with Tailwind + Autoprefixer
│
├── src/
│   ├── popup.tsx                 # Extension popup UI (auth + quick fill)
│   ├── options.tsx               # Full-page settings (resume editor + upload + config)
│   ├── background.ts             # Service worker (message routing + AI coordination)
│   ├── style.css                 # Global CSS design system
│   │
│   ├── contents/
│   │   └── autofill-bridge.ts    # Content script (DOM ↔ extension bridge)
│   │
│   └── lib/
│       ├── resume-schema.ts      # TypeScript interfaces + defaults
│       ├── storage.ts            # Chrome storage read/write wrapper
│       ├── dom-scraper.ts        # Scans page for form fields
│       ├── autofill.ts           # Fills fields (React-compatible)
│       ├── ai-service.ts         # OpenAI API client + prompts
│       ├── pdf-parser.ts         # PDF text extraction + AI structuring
│       ├── supabase.ts           # Supabase client (chrome.storage adapter)
│       └── auth.ts               # Auth functions + credit management
│
├── supabase/
│   └── migration.sql             # Database schema, RLS, triggers
│
├── build/
│   └── chrome-mv3-dev/           # Built extension output
│
└── PHASE-*.md                    # Phase documentation (you are here)
```

---

## End-to-End Autofill Flow

```
┌─────────────────────────────────────────────────────────────────┐
│  USER clicks "Quick Fill" in Popup                              │
│  popup.tsx → sends START_AUTOFILL to content script              │
└──────────────────────────┬──────────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  CONTENT SCRIPT (autofill-bridge.ts)                            │
│  1. scrapeFormFields() → detects all <input>, <select>, etc.    │
│  2. extractJobDescription() → finds job desc text on page       │
│  3. Sends AI_FILL_REQUEST → background service worker           │
└──────────────────────────┬──────────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  BACKGROUND WORKER (background.ts)                              │
│  1. getResume() → loads master resume from chrome.storage       │
│  2. getUserCredits() → checks credit balance via Supabase       │
│  3. callOpenAI() → sends resume + fields to GPT                 │
│  4. deductCredit() → subtracts 1 credit on success              │
│  5. Returns field mappings → content script                     │
└──────────────────────────┬──────────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  CONTENT SCRIPT again                                           │
│  fillFormFields(mappings) → sets values on DOM elements         │
│  ├── Native value setters for React compatibility               │
│  ├── Smart select matching (exact → text → fuzzy)               │
│  ├── Checkbox/radio boolean parsing                             │
│  └── Purple highlight animation on filled fields                │
└─────────────────────────────────────────────────────────────────┘
```

---

## Tech Stack Summary

| Category | Technology | Version |
|----------|-----------|---------|
| Extension Framework | Plasmo | 0.90.5 |
| UI | React | 18.3 |
| Language | TypeScript | 5.7 |
| Styling | TailwindCSS | 3.4 |
| Auth & Database | Supabase | 2.47 |
| AI | OpenAI GPT-4o | — |
| PDF Parsing | pdfjs-dist | 4.8 |
| Storage | Chrome Storage API | MV3 |
| Package Manager | pnpm | — |

---

## Supported Job Platforms
- LinkedIn (`linkedin.com`)
- Indeed (`indeed.com`)
- Greenhouse (`greenhouse.io`)
- Lever (`lever.co`)
- Workday (`myworkdayjobs.com`)
- Any page with standard HTML forms (via `<all_urls>` content script)
