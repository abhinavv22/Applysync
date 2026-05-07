# Phase 6 — Supabase Authentication & Credit System

> **Status:** ✅ Complete  
> **Goal:** Add user authentication (signup/login) and a credit-based usage system for monetization readiness.

---

## What Was Done

### 1. Supabase Client Setup (`src/lib/supabase.ts`)

- Initializes the Supabase client using environment variables:
  - `PLASMO_PUBLIC_SUPABASE_URL`
  - `PLASMO_PUBLIC_SUPABASE_ANON_KEY`
- **Custom session storage** — Uses `chrome.storage.local` instead of `localStorage` (which doesn't exist in extension service workers)
- Auto-refresh tokens enabled
- Persistent sessions enabled

### 2. Auth Service (`src/lib/auth.ts`)

| Function | What It Does |
|----------|-------------|
| `signUp(email, password)` | Creates user + auto-creates profile with 10 free credits |
| `signIn(email, password)` | Email/password login |
| `signOut()` | Clears session |
| `getSession()` | Returns current auth session |
| `getUser()` | Returns current user object |
| `getUserCredits(userId)` | Fetches credit balance from `profiles` table |
| `deductCredit(userId)` | Checks credits → deducts 1 → logs usage |
| `onAuthStateChange(cb)` | Listens for auth state changes |

#### Credit System
- **Free tier:** 10 credits on signup
- **1 credit = 1 autofill** (one Quick Fill action)
- Credits checked before every AI call
- Usage logged to `usage_logs` table with timestamp

---

### 3. Database Schema (`supabase/migration.sql`)

#### Tables

**`profiles`** — Extends `auth.users`
| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `id` | UUID (PK, FK) | — | References `auth.users(id)` |
| `email` | TEXT | — | User's email |
| `full_name` | TEXT | — | Display name |
| `credits` | INTEGER | `10` | Remaining credits |
| `plan` | TEXT | `'free'` | Enum: free, pro, enterprise |
| `openai_api_key` | TEXT | — | Optional BYOK (future encrypted) |
| `created_at` | TIMESTAMPTZ | `NOW()` | Account creation |
| `updated_at` | TIMESTAMPTZ | `NOW()` | Last modification |

**`usage_logs`** — Tracks every AI call
| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `id` | UUID (PK) | `gen_random_uuid()` | Auto-generated |
| `user_id` | UUID (FK) | — | References `profiles(id)` |
| `action` | TEXT | `'autofill'` | Type of action |
| `credits_used` | INTEGER | `1` | Cost of action |
| `metadata` | JSONB | — | Extra info (page URL, etc.) |
| `created_at` | TIMESTAMPTZ | `NOW()` | Timestamp |

#### Row Level Security (RLS)
- ✅ Enabled on both tables
- Users can only **read, update, insert** their own profile
- Users can only **read, insert** their own usage logs

#### Database Trigger
- `on_auth_user_created` — Automatically creates a profile row with 10 free credits when a new user signs up via Supabase Auth

#### Atomic Credit Deduction
- `deduct_credit(user_uuid)` — PostgreSQL function that:
  1. Locks the profile row (`FOR UPDATE`)
  2. Checks credits > 0
  3. Deducts 1 credit
  4. Logs usage
  5. Returns `TRUE`/`FALSE`
  - Prevents race conditions in concurrent requests

---

### 4. Environment Variables (`.env`)
```
PLASMO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
PLASMO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
PLASMO_PUBLIC_APP_NAME=SyncApply
```

---

## Auth Flow Diagram
```
User clicks "Sign Up"
    ↓
supabase.auth.signUp(email, password)
    ↓
Supabase creates auth.users row
    ↓
DB Trigger: on_auth_user_created
    ↓
Auto-creates profiles row (credits=10, plan='free')
    ↓
Client upserts profile (redundant safety net)
    ↓
User lands on Dashboard with 10 credits
```

## Quick Fill Credit Flow
```
User clicks "Quick Fill"
    ↓
Check: credits > 0?
    ├── NO → "No credits remaining" error
    └── YES → Proceed
            ↓
        AI processes form fields
            ↓
        deductCredit(userId)
            ↓
        credits -= 1, log to usage_logs
            ↓
        Popup refreshes credit count
```

---

## Key Files
| File | Purpose |
|------|---------|
| `src/lib/supabase.ts` | Supabase client with Chrome storage adapter |
| `src/lib/auth.ts` | Auth functions + credit management |
| `supabase/migration.sql` | Database schema, RLS, triggers, functions |
| `.env` / `.env.example` | Environment configuration |
