# Phase F: Match Score & AI-Tailored Answers

> **Status:** ⏳ Pending  
> **Priority:** HIGH — This is the core "wow factor" that sells the extension.  
> **Depends On:** Supabase Edge Function AI Proxy (Phase H, Step 1)

---

## 🎯 Goal
Add the **Match Score Gauge** to the Side Panel header and enable **AI-Tailored field answers** so open-ended form questions (e.g., "Why do you want to work here?") are automatically filled with context-aware responses.

---

## Gap Analysis (Vision vs. Current)

| Vision Feature | Current State | Gap |
|---------------|--------------|-----|
| Match Score Gauge (0–100% circle) | ❌ Not implemented | Need to compare resume keywords vs. scraped JD and render a radial gauge |
| Company Logo in header | ❌ Static icon only | Need to fetch company favicon/logo using Clearbit or Google's favicon API |
| AI-Tailored Answers for open-ended fields | ❌ Uses basic field mapping only | Need LLM call with JD context + resume to generate tailored answers |
| "Missing Field" warnings (e.g., Salary Expectation) | ❌ Not implemented | Side panel should flag fields the AI couldn't auto-fill |

---

## Implementation Plan

### Step 1: Match Score Engine
**File:** `src/lib/match-score.ts` [NEW]
- Accept `resumeData` (skills, experience, summary) and `jobDescription` (scraped text).
- Use a keyword overlap algorithm (TF-IDF lite) to compute a 0–100 score.
- Return `{ score: number, matchedKeywords: string[], missingKeywords: string[] }`.

**File:** `src/sidepanel.tsx` [MODIFY]
- Add a circular SVG gauge in the header area next to Company Info.
- Display `missingKeywords` as a "Pro-only" blurred section (Curiosity Gap).

### Step 2: Company Logo Auto-Detection
**File:** `src/contents/autofill-bridge.ts` [MODIFY]
- Enhance `GET_JOB_CONTEXT` to also return a `companyLogoUrl` by trying:
  1. `document.querySelector('img[alt*="logo"]')?.src`
  2. Google Favicon API fallback: `https://www.google.com/s2/favicons?domain=<company>&sz=64`

**File:** `src/sidepanel.tsx` [MODIFY]
- Render the logo in the header beside the company name.

### Step 3: AI-Tailored Answers
**File:** `src/lib/ai-service.ts` [MODIFY]
- Add a `generateTailoredAnswer(fieldLabel, jobDescription, resumeData)` function.
- The prompt should instruct the LLM: "You are filling a job application. The field asks: [label]. The job is: [JD]. The candidate's background is: [resume summary]. Write a concise, professional answer."

**File:** `src/contents/autofill-bridge.ts` [MODIFY]
- For `<textarea>` fields (cover letter, "Why us?"), call `generateTailoredAnswer` instead of simple profile mapping.

### Step 4: Missing Field Warnings
**File:** `src/sidepanel.tsx` [MODIFY]
- After autofill completes, any field that was detected but NOT filled should appear as a ⚠️ warning card in the checklist: `"⚠️ Salary Expectation — Manual input required."`

---

## Verification
- [ ] Match Score gauge renders correctly (0–100) on a LinkedIn job page.
- [ ] Company logo appears in the Side Panel header.
- [ ] Open-ended textarea fields receive AI-generated answers.
- [ ] Unfillable fields show ⚠️ warnings in the checklist.
- [ ] Build passes with zero errors.
