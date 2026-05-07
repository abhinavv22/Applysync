# Phase 8: Pricing & Monetization Strategy

## Market Research (The Competition)
To capture early user growth, we must aggressively undercut the incumbents while providing a smoother, client-side experience (Phase 7 Orchestrator).

*   **LazyApply:** $99/year (Basic, 15 apps/day), $149/year (Premium). No monthly option. No free trial.
*   **TealHQ:** $29/month or $79/quarter for AI generation/templates.
*   **Massive AI:** $59/month or $29/month (Standard).

## SyncApply Pricing Strategy
We will offer a **freemium model** built on psychological hooks, with a paid tier priced significantly lower than competitors to establish a rapid user base.

### 1. Free Tier (The Hook)
*   **Price:** $0
*   **What's included:** 
    *   10 Free Autofill Credits (One-time, on signup).
    *   Basic "Match Score" visibility.
*   **The Catch:** "The Orchestrator" (batch auto-apply to 10 jobs at once) is locked. "Missing Skills" analysis and "Tailored Cover Letters" are blurred/locked.

### 2. Pro Tier (The Core Offering)
*   **Price (Global):** **$15 - $19 / month** (Undercuts Teal's $29 and Massive's $59).
*   **Annual Option:** **$69 / year** (Undercuts LazyApply's $99).
*   **Regional Pricing (India / PPP):** **₹999 / month** (approx. $12)
    *   *Implementation:* Use IP-based geolocation (via Cloudflare/Vercel or an API like `ip-api.com`) or Razorpay's auto-currency detection to seamlessly display and charge in INR. The ₹999 price point is psychologically effective and captures massive volume in the Indian tech market.
*   **What's included:**
    *   **Unlimited Auto-Fills** (or a high ceiling like 500/mo to protect OpenAI API limits).
    *   **Unlocks "The Orchestrator"** (Batch apply on LinkedIn).
    *   **Unlocks AI Insights** (Missing Skills, Tailored Cover Letters).

## Why this works
At $15/mo, the friction to upgrade is incredibly low for an active job seeker. If the extension saves them just 2 hours of manual data entry on Workday, the $15 pays for itself immediately. 
