# Phase H: Supabase Backend & ROI Dashboard

> **Status:** ⏳ Pending  
> **Priority:** CRITICAL — Required before public launch (API keys & payments).  
> **Depends On:** None (can be built in parallel with Phase F)

---

## 🎯 Goal
Build the serverless backend infrastructure: an **AI Proxy** to hide API keys, a **Razorpay Webhook** to verify payments, an **Applications Log** for the ROI Dashboard, and wire up the existing **Stats Tab** in Options.

---

## Gap Analysis (Vision vs. Current)

| Vision Feature | Current State | Gap |
|---------------|--------------|-----|
| AI calls routed through Supabase Edge Functions | ❌ Direct client-side OpenAI calls | Need Edge Function proxy |
| API key hidden from Network tab | ❌ Key in `.env` exposed in bundle | Key must live server-side only |
| Razorpay webhook flips `profiles.plan` | ❌ Manual / placeholder | Need Edge Function webhook handler |
| `applications` table logging | ❌ Not implemented | Need DB table + insert on each fill |
| ROI Dashboard ("You saved 4.2 hours") | ✅ Stats Tab UI skeleton exists | Need to wire it to real `applications` data |
| "Credits Remaining: 8/10" in Side Panel | ✅ Partial (hardcoded dev override) | Need to remove dev override and query real DB |

---

## Implementation Plan

### Step 1: Supabase Edge Function — AI Proxy
**File:** `supabase/functions/ai-proxy/index.ts` [NEW]
- Accepts POST: `{ prompt, model, userId }`.
- Validates the user's JWT (Supabase Auth).
- Checks `profiles.credits > 0` before proceeding.
- Calls OpenAI API using server-side `OPENAI_API_KEY`.
- Deducts 1 credit and logs to `usage_logs`.
- Returns the AI response.

**File:** `src/lib/ai-service.ts` [MODIFY]
- Replace direct `fetch("https://api.openai.com/...")` with `fetch("<SUPABASE_URL>/functions/v1/ai-proxy", ...)`.
- Remove `openaiApiKey` from client-side settings (no longer needed).

### Step 2: Supabase Edge Function — Razorpay Webhook
**File:** `supabase/functions/razorpay-webhook/index.ts` [NEW]
- Accepts POST from Razorpay.
- Verifies signature using `razorpay_webhook_secret`.
- On `payment.captured` event → Update `profiles.plan = 'pro'` for the matching email.
- Returns 200 OK.

### Step 3: Applications Log Table
**SQL Migration:**
```sql
CREATE TABLE applications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  job_title TEXT,
  company TEXT,
  platform TEXT,
  applied_at TIMESTAMPTZ DEFAULT now()
);
```

**File:** `src/lib/auth.ts` [MODIFY]
- Add `logApplication(userId, jobTitle, company, platform)` function.
- Call it after every successful autofill.

### Step 4: Wire Up Stats Tab
**File:** `src/options.tsx` [MODIFY]
- Query `applications` table for the logged-in user.
- Calculate "Time Saved" = `applications.count * 8 minutes`.
- Display as a real metric instead of the current placeholder.

### Step 5: Remove Dev Overrides
**File:** `src/lib/auth.ts` [MODIFY]
- Remove `return 9999` from `getUserCredits()`.
- Remove `return "pro"` from `getUserPlan()`.
- Uncomment the real Supabase queries.

---

## Verification
- [ ] AI calls go through the Edge Function (no OpenAI key in browser Network tab).
- [ ] A successful Razorpay payment flips the user's plan to "pro".
- [ ] Each autofill logs a row in the `applications` table.
- [ ] Stats Tab shows real data: total fills, time saved, credits remaining.
- [ ] Free users are correctly limited to their credit balance.
