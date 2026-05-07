# Phase 5 — UI Pages (Popup & Options)

> **Status:** ✅ Complete  
> **Goal:** Build the user-facing extension popup and full options/settings page.

---

## What Was Done

### 1. Extension Popup (`src/popup.tsx`)

The main 380px-wide popup that appears when clicking the extension icon.

#### States & Flow
```
Loading → Auth Check
  ├── Not Logged In → Show Login/Signup Form
  └── Logged In → Show Dashboard
        ├── Credits Display
        ├── Resume Status
        ├── Quick Fill Button
        └── Settings Link
```

#### Key Features

**Authentication Form (when logged out)**
- Toggle between Login / Signup modes
- Email + Password inputs
- Error message display
- "Sign up to get 10 free autofill credits!" messaging

**Dashboard (when logged in)**
- **Credits display** — Shows remaining credits with gradient styling
- **User email** — Displayed under credits
- **Status indicators:**
  - Resume loaded (green dot + "Ready" or amber + "Setup needed")
  - Credits available (green or red indicator)
- **Last updated timestamp** — When resume was last saved
- **Quick Fill button:**
  - Gradient indigo button with shimmer animation
  - Shows spinner while filling
  - Shows credit cost "(1 credit)"
  - Disabled states: no resume, no credits, or currently filling
- **Fill result** — Success (green) or error (red) notification
- **Settings link** — Opens the Options page

#### Visual Design
- Dark gradient background: `from-surface-900 via-surface-800 to-brand-950`
- Lightning bolt SVG icon
- Smooth animations and transitions
- Version footer: "SyncApply v0.1.0 | Powered by AI"

---

### 2. Options Page (`src/options.tsx`)

Full-page settings and resume management interface (942 lines).

#### Tab Navigation
| Tab | Icon | Purpose |
|-----|------|---------|
| Profile | 📝 | Master Resume editor |
| Upload | 📄 | PDF resume upload |
| Settings | ⚙️ | API key, model, preferences |

#### Profile Tab — Master Resume Editor
Sections for editing all resume data:

| Section | Fields |
|---------|--------|
| 👤 Personal Info | First/last name, email, phone, city, state, country, zip, full location |
| 🔗 Social Links | LinkedIn, GitHub, Twitter, portfolio, website, custom URLs (key-value) |
| 📋 Professional Summary | Multi-line text area |
| 💼 Work Experience | Company, title, location, dates, current job toggle, description, highlights |
| 🎓 Education | Institution, degree, field, location, dates, GPA, highlights |
| 🛠 Skills | Technical, soft, languages, tools — all as tag inputs (type + Enter/comma) |
| 🚀 Projects | Name, description, technologies (tags), URL |
| 🏆 Certifications | Name, issuer, date |

Each array section (experience, education, projects, certifications) supports:
- **Add** new items with auto-generated unique IDs
- **Edit** inline with card-based UI
- **Remove** with ✕ button

#### Upload Tab — PDF Resume Import
- Drag & drop zone with file browser fallback
- Accepts `.pdf` files only
- 3-step visual process:
  1. "Extracting text from PDF..."
  2. "AI is structuring your resume data..."
  3. "Resume imported successfully!" → auto-switches to Profile tab
- Error handling for empty PDFs, missing API key, parse failures

#### Settings Tab
- **OpenAI API Key** — Password field with show/hide toggle, marked "Dev Testing Only"
- **AI Model Selection** — Visual card picker (GPT-4o, 4o-mini, 4-turbo, 3.5-turbo) with badges
- **Preferences** — Toggle switches for auto-fill and notifications

#### Reusable Components (built inside options.tsx)
| Component | Purpose |
|-----------|---------|
| `Field` | Labeled text input |
| `TextArea` | Multi-line input |
| `TagInput` | Chip/tag input with add/remove |
| `ArrayFieldKV` | Key-value pair list (for custom URLs) |
| `ExperienceCard` | Experience entry editor |
| `EducationCard` | Education entry editor |
| `ProjectCard` | Project entry editor |
| `ToggleSwitch` | Animated on/off toggle |

---

## Key Files
| File | Purpose |
|------|---------|
| `src/popup.tsx` | Extension popup (416 lines) |
| `src/options.tsx` | Full options page (942 lines) |
| `src/style.css` | Shared design system |
