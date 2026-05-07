# Phase 7: The Hybrid "Semi-Auto" Strategy

> **Status:** ✅ Complete  
> **Goal:** Implement the Supervised Client-Side Extension approach with batch auto-apply.

## 1. Overview
To avoid LinkedIn and Workday bot detection triggers (captchas, shadowbans, account suspensions), ensure user trust, and minimize expensive server compute costs, Phase 7 pivots from a fully autonomous server-side bot approach to a **Supervised Client-Side Extension** approach.

## 2. "The Orchestrator" (Batch Auto-Apply)
**Concept:** Provide a one-click "Auto-Apply to All" action from the extension when viewing job listings.

**Execution Flow:**
1. The user clicks "Auto-Apply to All" in the Command Center.
2. The extension grabs the first 10 job links from the current DOM.
3. It opens 10 background tabs natively (`chrome.tabs.create`).
4. On each tab, the inject content script `autofill-bridge.ts` runs:
   - Scrapes the specific job description.
   - Requests AI mappings from the background worker.
   - Fills all input fields using React-compatible value setters.
5. **The Safety Guard:** The script *stops* right before clicking "Submit".
6. The user cycles through the 10 tabs, quickly scanning the answers (especially generated "About Me" sections) and clicks "Submit" manually.

**Benefits:**
- **Zero Ban Risk:** Requests originate from the user's actual IP, with real browser fingerprints, authenticated cookies, and human DOM interaction times.
- **High Trust:** Users do not want AI submitting applications blindly to dream jobs. Final human review provides psychological safety.
- **Low Overhead:** No headless Chrome (Puppeteer) instances needed on AWS/Vercel.

## 3. "The Command Center" (Semi-Auto Pilot)
**Concept:** An injected floating command bar or popup interface.
- Allow users to write intent: *"Apply to all React jobs on this page."*
- The extension filters DOM links before executing the Orchestrator loop.

## 4. Subscription Psychology Strategy (Growth)
To maximize conversion to paid plans, these features rely on behavioral psychology:
- **The Endowed Progress Effect:** New signups receive 10 free credits. The UI visually represents this as "Setup Complete. You're 25% of the way to your first interview."
- **The Curiosity Gap:** The free tier shows a high-level "Match Score" (e.g., 🔥 88% Match) but blurs out the highly valuable `Missing Skills` and `Tailored Cover Letter` preview behind a "Pro" lock icon.
- **ROI Dashboard:** Show a metric like `"Time Saved This Week: 4.0 Hours"`. When credits expire, the prompt should read: *"Want to save another 5 hours this week? Upgrade to Pro."*
- **Batch Action Scarcity:** Single autofills are free/cost 1 credit. However, to use "The Orchestrator" (Batch apply to 10 jobs), an active Pro subscription is required. Users will feel the pain of 1-by-1 manual approval and inevitably upgrade to save time.
