# Phase I: Global Scaling & Polish

> **Status:** ⏳ Pending  
> **Priority:** MEDIUM — The "Final 10%" before Chrome Web Store submission.  
> **Depends On:** Phases F, G, H completed.

---

## 🎯 Goal
Add **Lemon Squeezy** for global payments (US/EU), implement the **"Verify & Proceed"** action button, add the **Privacy Pledge** badge, and ship the extension to the Chrome Web Store.

---

## Gap Analysis (Vision vs. Current)

| Vision Feature | Current State | Gap |
|---------------|--------------|-----|
| Lemon Squeezy (Global Gateway) | ❌ Only Razorpay (India) | Need LS integration for USD payments |
| PPP-based pricing ($14.99 US / ₹499 India) | ❌ Single pricing only | Need geo-detection to show correct gateway |
| "Verify & Proceed" button | ❌ Current button is "Quick Fill" | Need a smarter CTA that scrolls to submit |
| Privacy Pledge UI | ❌ Not implemented | Need a visible "Local-First" badge |
| Chrome Web Store listing | ❌ Not submitted | Need screenshots, description, privacy policy |

---

## Implementation Plan

### Step 1: Lemon Squeezy Integration
**File:** `src/options.tsx` [MODIFY]
- Detect user's region using a lightweight geo-IP check (e.g., `fetch("https://ipapi.co/json/")`).
- If India → Show Razorpay card with ₹499/mo pricing.
- If Global → Show Lemon Squeezy card with $14.99/mo pricing + Apple Pay.

**File:** `supabase/functions/lemonsqueezy-webhook/index.ts` [NEW]
- Verifies Lemon Squeezy webhook signature.
- On `order_created` → Update `profiles.plan = 'pro'`.

### Step 2: "Verify & Proceed" Smart Button
**File:** `src/sidepanel.tsx` [MODIFY]
- Replace the "Quick Fill" action button with a context-aware CTA:
  - Before fill: `[ ⚡ Quick Fill ]`
  - After fill: `[ ✅ Verify & Proceed ]` → Scrolls the webpage to the submit button area.
- Send a `SCROLL_TO_SUBMIT` message to the content script.

**File:** `src/contents/autofill-bridge.ts` [MODIFY]
- Handle `SCROLL_TO_SUBMIT`:
  - Find the submit button using the existing 3-pass strategy.
  - `element.scrollIntoView({ behavior: "smooth", block: "center" })`.
  - Add a pulsing green border to draw the user's attention.

### Step 3: Privacy Pledge Badge
**File:** `src/sidepanel.tsx` [MODIFY]
- Add a small footer badge at the bottom of the Side Panel:
  ```
  🛡️ Local-First: Your resume never leaves your device.
  ```
- Link it to a privacy policy page (hosted on your landing site).

### Step 4: Chrome Web Store Submission
- [ ] Generate 5 screenshots of the Side Panel in action.
- [ ] Write a compelling store description highlighting:
  - "10x Faster Applications"
  - "Zero Bot Risk — Human-in-the-Loop"
  - "Works on LinkedIn, Indeed, Workday, Greenhouse"
- [ ] Create a 440x280 promotional tile.
- [ ] Draft a privacy policy page.
- [ ] Submit to Chrome Web Store Developer Dashboard.

---

## Verification
- [ ] Indian users see Razorpay; US/EU users see Lemon Squeezy.
- [ ] "Verify & Proceed" scrolls the page to the submit button.
- [ ] Privacy badge renders in the Side Panel footer.
- [ ] Extension passes Chrome Web Store review.
