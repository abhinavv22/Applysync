# 🔧 SyncApply: Pending Configuration Checklist

> These are things that need to be done manually in external dashboards before launch. The code is already written — just fill in the blanks.

---

## 1. Google OAuth (Phase E)
- [ ] Get your **Chrome Extension ID** from `chrome://extensions`
- [ ] Go to **Google Cloud Console → APIs & Services → Credentials**
- [ ] Create/Edit an OAuth 2.0 Client ID (Web Application)
- [ ] Add to **Authorized redirect URIs**: `https://<YOUR_EXTENSION_ID>.chromiumapp.org/`
- [ ] Go to **Supabase Dashboard → Authentication → Providers → Google**
- [ ] Enable Google, paste your **Client ID** and **Client Secret**, save

## 2. Supabase Edge Functions (Phase H)
- [ ] Install Supabase CLI: `npx supabase login`
- [ ] Link project: `npx supabase link --project-ref qhscorqjqfxjnevzqlut`
- [ ] Set secrets:
  - `npx supabase secrets set OPENAI_API_KEY=sk-your-key-here`
  - `npx supabase secrets set RAZORPAY_WEBHOOK_SECRET=whsec_your-secret-here`
- [ ] Deploy AI Proxy: `npx supabase functions deploy ai-proxy --no-verify-jwt`
- [ ] Deploy Razorpay Webhook: `npx supabase functions deploy razorpay-webhook --no-verify-jwt`

## 3. Razorpay (Phase D)
- [ ] Create a **Razorpay account** at [dashboard.razorpay.com](https://dashboard.razorpay.com)
- [ ] Create **Payment Links** for Monthly and Annual plans
- [ ] Replace placeholder URLs in `src/options.tsx` (search `rzp.io/l/`)
- [ ] Configure **Webhook** in Razorpay Dashboard → Settings → Webhooks:
  - URL: `https://qhscorqjqfxjnevzqlut.supabase.co/functions/v1/razorpay-webhook`
  - Events: `payment.captured`, `payment_link.paid`

## 4. Database Migration (Phase H)
- [ ] Run **Section 9** (Applications table) from `supabase/migration.sql` in **Supabase SQL Editor**

## 5. OpenAI API Key
- [ ] Get an API key from [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
- [ ] Set it as a Supabase secret (see Step 2 above)
