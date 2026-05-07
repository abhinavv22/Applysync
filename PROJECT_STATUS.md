# 🚀 ApplySync: The AI Career Orchestrator

**"The Smart Way to Apply, The Fast Way to Get Hired."**

This document serves as the master record of the project's evolution, summarizing what has been built, what is actively being refined, and what remains to be done before the v1.0 Launch.

---

## ✅ Completed Phases (A - K)

### Phase A: Core Setup & Infrastructure
- [x] Initialized Plasmo MV3 Extension.
- [x] Configured Tailwind CSS and the UI Design System (Surface/Brand colors).
- [x] Set up persistent Chrome Side Panel UI architecture.

### Phase B: Resume Data Layer
- [x] Created `resume-schema.ts` defining the unified data model.
- [x] Built the **Options Page / Onboarding Flow** to parse and store resume data (Personal, Education, Experience, Skills, Projects).
- [x] Stored data securely via `chrome.storage.local`.

### Phase C: Form Automation Engine ("Transparency Engine")
- [x] Built `dom-scraper.ts` to detect and map 30+ types of inputs (React inputs, Shadow DOMs, Selects, Checkboxes).
- [x] Built `autofill.ts` to execute precise typing simulations (triggering React `onChange` events).
- [x] Added "Ghost Highlights" to visually show users exactly what fields are being manipulated.
- [x] Added `DataTransfer` file upload spoofing for auto-attaching PDF resumes to Workday/Greenhouse file inputs.

### Phase D: Monetization Engine
- [x] Created the overarching pricing model (Free = 10 credits, Pro = Unlimited / $9/mo).
- [x] Integrated Razorpay Checkout Links.
- [x] Built the Paywall UI locking features until upgrade.

### Phase E: Authentication Core
- [x] Integrated Supabase Auth (`@supabase/supabase-js`).
- [x] Built Custom Email/Password Login flow inside the Side Panel.
- [x] Configured native **Google OAuth** using `chrome.identity.launchWebAuthFlow` for seamless 1-click login.
- [x] Added `identity` permission to manifest for Google OAuth.

### Phase F: Match Score & AI Tailoring
- [x] Built `match-score.ts`: A lightning-fast, client-side TF-IDF keyword overlap engine.
- [x] Added dynamic **Circular Gauge UI** in the Side Panel header indicating Match % and Missing Skills.
- [x] Rewired content script to extract Job Title, Company Logo, and Job Description.
- [x] Added **Missing Field Warnings** (⚠️ Cards) when the AI cannot map a field, prompting manual intervention.

### Phase G: The Orchestrator (Job Feed)
- [x] Built the **"Job Feed"** tab in the Options page.
- [x] Implemented "Smart Search Links" for 1-click navigation to LinkedIn, Indeed, Glassdoor, and YC job boards.
- [x] Configured cross-tab messaging (`SCRAPE_JOB_LINKS`) allowing the extension to detect multiple listings on a single page.

### Phase H: Supabase Backend (Security & ROI)
- [x] Wrote `ai-proxy` **Edge Function**: Routes LLM calls server-side, verifying JWTs, checking credit balances, and shielding the OpenAI API key.
- [x] Wrote `razorpay-webhook` **Edge Function**: Listens for successful payments and auto-upgrades the user's `profiles.plan` to `"pro"`.
- [x] Created the `applications` PostgreSQL table to track every job applied to (Platform, Company, Match Score).
- [x] Rewired `ai-service.ts` to route all traffic through the Supabase Proxy instead of `api.openai.com`.

### Phase I: Final UI Polish & Cover Letter
- [x] Added loading spinners to all action buttons (Attach Resume, Verify & Submit, Start Orchestrator).
- [x] Built **AI Cover Letter Generator** UI with text preview and 1-click copy.
- [x] Fixed Pro plan credit bypass (Pro users no longer blocked at 0 credits).
- [x] Added real-time `chrome.storage.onChanged` listener so Side Panel detects resume saves instantly.

### Phase J: Beta Deployment & QA
- [x] Deployed `ai-proxy` Edge Function to Supabase.
- [x] Deployed `razorpay-webhook` Edge Function to Supabase.
- [x] Linked Supabase CLI to project.
- [x] Fixed Google OAuth (`identity` permission + dashboard redirect URIs).
- [x] Disabled mandatory email confirmation for frictionless signup.

### Phase K: ROI Dashboard & Account Controls
- [x] Added **Logout button** to Side Panel header (exit door icon, red on hover).
- [x] Added **Logout button** to Options Page header.
- [x] Overhauled Stats tab → **Premium ROI Dashboard** with Time Saved, Money Saved ($25/hr), Milestone Progress Bar.

---

### Phase Q: Post-Apply Intelligence
- [x] Built Native Submit Interceptor to transition app state (`NATIVE_SUBMIT_DETECTED`).
- [x] Auto-Parse Inbox emails for recruiter responses (Kanban view + Notifications).
- [x] Real-time AI Interview Story Bank generation (Behavioral Qs based on job/resume).
- [x] Real-time AI Salary Negotiation Playbook (custom leverage points and counter scripts).
- [x] AI Follow-up Email generation bridging missing gaps in the application.

---

## 🌎 Landing Page & Marketing
- [x] Built `website/index.html` featuring interactive steppers.
- [x] Transformed "Platform Features" grid into a dynamic asymmetric **Bento Box Grid**.
- [x] Added premium interactive micro-animations (hover lifts, color flips, glowing borders).
- [x] Rebuilt Post-Apply Intelligence display into a modern sticky narrative timeline.
- [x] Finalized copy & active pricing ($9/mo instead of $15).
- [x] Created `website/privacy.html` and `website/terms.html` for compliance.
## ⏳ Remaining Phases

### Phase L: Chrome Web Store Assets
- [ ] Generate 16x16, 48x48, and 128x128 pixel extension icons.
- [ ] Create Chrome Web Store Marquee promo image (1400×560).
- [ ] Create small promo tile (440×280).
- [ ] Capture 2-3 screenshots of the Side Panel for the store listing.

### Phase M: Chrome Web Store Submission
- [ ] Create production bundle (`pnpm build --zip`).
- [ ] Fill out Chrome Web Store developer dashboard (permission justifications).
- [ ] Upload zip and submit for review.

### Phase N: Post-Registration (Later)
*To be done only after the company is legally registered.*
- [ ] Complete Razorpay Video KYC → switch to Live payment keys.
- [ ] Replace placeholder Razorpay payment links with real ones.
- [ ] Open the application to paid customers.

### Phase O: Job Aggregation Database & ETL
- [x] Create `aggregated_jobs` table in Supabase.
- [x] Write `job-aggregator` edge function to fetch from Greenhouse/Lever APIs.
- [x] Configure `pg_cron` in Supabase to run the function every 6 hours.
- [x] Integrate target_role syncing to Edge Function for dynamic dataset filtering.

### Phase P: Global Search Interface
- [x] Add Search UI to the "Job Feed" tab in the extension.
- [x] Implement Supabase client queries to filter jobs by role/company.
