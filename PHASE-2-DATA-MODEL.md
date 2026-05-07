# Phase 2 — Data Model & Storage Layer

> **Status:** ✅ Complete  
> **Goal:** Define the resume data schema and implement Chrome storage for persistence.

---

## What Was Done

### 1. Resume Data Schema (`src/lib/resume-schema.ts`)

Designed a comprehensive TypeScript data model to store a user's "Master Resume" — the single source of truth used for auto-filling job applications.

#### Core Interfaces

```
ResumeData
├── personal: PersonalInfo       → Name, email, phone, location, city/state/country/zip
├── socialLinks: SocialLinks     → LinkedIn, GitHub, Twitter, portfolio, website, custom URLs
├── summary: string              → Professional summary text
├── experience: Experience[]     → Work history with highlights
├── education: Education[]       → Degrees, institutions, GPAs
├── skills: Skills               → Technical, soft, languages, tools (all string arrays)
├── certifications: Certification[] → Professional certifications
├── projects: Project[]          → Side projects with tech stacks
└── customFields?: Record<string, string> → Extensible key-value pairs
```

#### App Settings Interface
```
AppSettings
├── openaiApiKey: string      → User's OpenAI key (BYOK for dev testing)
├── openaiModel: string       → Selected GPT model (default: "gpt-4o")
├── autoFillEnabled: boolean  → Toggle Quick Fill feature
├── showNotifications: boolean → Toggle fill notifications
└── darkMode: boolean         → Theme toggle
```

#### Defaults & Helpers
- `DEFAULT_RESUME` — Empty resume template for new users
- `DEFAULT_SETTINGS` — Sensible defaults (gpt-4o, auto-fill on)
- `generateId()` — Utility for creating unique IDs (`timestamp-randomChars`)

---

### 2. Chrome Storage Wrapper (`src/lib/storage.ts`)

Built a clean async API layer over `chrome.storage.local`:

| Function | Purpose |
|----------|---------|
| `saveResume(data)` | Saves resume + updates `lastUpdated` timestamp |
| `getResume()` | Loads resume (returns `DEFAULT_RESUME` if empty) |
| `clearResume()` | Removes resume + timestamp from storage |
| `saveSettings(settings)` | Saves app preferences |
| `getSettings()` | Loads settings (returns `DEFAULT_SETTINGS` if empty) |
| `getLastUpdated()` | Returns ISO timestamp of last resume save |
| `isResumeLoaded()` | Returns `true` if firstName & email are filled |
| `isApiKeySet()` | Returns `true` if OpenAI key is configured |

#### Storage Keys
```
ai_job_autofill_resume       → stringified ResumeData JSON
ai_job_autofill_settings     → stringified AppSettings JSON
ai_job_autofill_last_updated → ISO date string
```

---

## Data Flow
```
User fills form in Options Page
        ↓
  setResume(data)   →   saveResume()   →   chrome.storage.local.set()
        ↓
  Popup reads it    →   getResume()    →   chrome.storage.local.get()
        ↓
  Content Script    →   background.ts  →   getResume()
```

---

## Key Files
| File | Purpose |
|------|---------|
| `src/lib/resume-schema.ts` | All TypeScript interfaces, defaults, and ID generator |
| `src/lib/storage.ts` | Chrome storage read/write API |
