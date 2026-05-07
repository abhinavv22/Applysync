-- ============================================================
-- SyncApply — Supabase Database Migration
-- Run this in your Supabase SQL Editor
-- ============================================================

-- 1. Create profiles table (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  credits INTEGER DEFAULT 10 NOT NULL,
  plan TEXT DEFAULT 'free' NOT NULL CHECK (plan IN ('free', 'pro', 'enterprise')),
  openai_api_key TEXT, -- Optional BYOK for power users (encrypted in future)
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Create usage_logs table (tracks every AI call)
CREATE TABLE IF NOT EXISTS public.usage_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  action TEXT NOT NULL DEFAULT 'autofill',
  credits_used INTEGER NOT NULL DEFAULT 1,
  metadata JSONB, -- Store extra info like page URL, fields filled count
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_logs ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies for profiles
-- Users can only read/update their own profile
CREATE POLICY "Users can view own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id);

-- 5. RLS Policies for usage_logs
-- Users can only read their own usage logs
CREATE POLICY "Users can view own usage logs"
  ON public.usage_logs
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own usage logs"
  ON public.usage_logs
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- 6. Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_usage_logs_user_id ON public.usage_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_usage_logs_created_at ON public.usage_logs(created_at);

-- 7. Auto-create profile on user signup (trigger)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, credits, plan)
  VALUES (NEW.id, NEW.email, 10, 'free');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop existing trigger if it exists, then create
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 8. Function to safely deduct credits (atomic operation)
CREATE OR REPLACE FUNCTION public.deduct_credit(user_uuid UUID)
RETURNS BOOLEAN AS $$
DECLARE
  current_credits INTEGER;
BEGIN
  -- Lock the row and get current credits
  SELECT credits INTO current_credits
  FROM public.profiles
  WHERE id = user_uuid
  FOR UPDATE;

  IF current_credits IS NULL OR current_credits <= 0 THEN
    RETURN FALSE;
  END IF;

  -- Deduct credit
  UPDATE public.profiles
  SET credits = credits - 1, updated_at = NOW()
  WHERE id = user_uuid;

  -- Log usage
  INSERT INTO public.usage_logs (user_id, action, credits_used)
  VALUES (user_uuid, 'autofill', 1);

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 9. Applications Log (for ROI Dashboard)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.applications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  job_title TEXT,
  company TEXT,
  platform TEXT, -- e.g. 'linkedin', 'indeed', 'workday'
  job_url TEXT,
  match_score INTEGER, -- 0-100
  status TEXT DEFAULT 'applied' CHECK (status IN ('applied', 'interview', 'rejected', 'offer')),
  applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own applications"
  ON public.applications
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own applications"
  ON public.applications
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own applications"
  ON public.applications
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_applications_user_id ON public.applications(user_id);
CREATE INDEX IF NOT EXISTS idx_applications_applied_at ON public.applications(applied_at);

-- ============================================================
-- 10. Waitlist Table (for marketing landing page)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.waitlist (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  source TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;

-- Allow anonymous inserts to the waitlist (for the landing page)
CREATE POLICY "Public can insert to waitlist"
  ON public.waitlist
  FOR INSERT
  TO public
  WITH CHECK (true);

-- Disallow public select (keep emails private)
CREATE POLICY "No public select on waitlist"
  ON public.waitlist
  FOR SELECT
  TO public
  USING (false);

-- Only authenticated admins or service role can select/update/delete (handled by implicit block to public)

-- ============================================================
-- 11. Referral System
-- ============================================================

-- Add columns to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES public.profiles(id);

-- Update trigger to auto-generate referral code for new users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, credits, plan, referral_code)
  VALUES (NEW.id, NEW.email, 10, 'free', substr(md5(random()::text), 1, 6));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Generate code for existing users who don't have one
UPDATE public.profiles SET referral_code = substr(md5(random()::text), 1, 6) WHERE referral_code IS NULL;

-- RPC to claim a referral code
CREATE OR REPLACE FUNCTION public.claim_referral(code TEXT)
RETURNS JSONB AS $$
DECLARE
  referrer_id UUID;
  claimer_id UUID := auth.uid();
  already_referred BOOLEAN;
BEGIN
  -- Get referrer ID
  SELECT id INTO referrer_id FROM public.profiles WHERE referral_code = code;
  
  IF referrer_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid code');
  END IF;
  
  IF referrer_id = claimer_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot use own code');
  END IF;
  
  -- Check if already claimed
  SELECT (referred_by IS NOT NULL) INTO already_referred FROM public.profiles WHERE id = claimer_id;
  
  IF already_referred THEN
    RETURN jsonb_build_object('success', false, 'error', 'Already claimed a code before');
  END IF;
  
  -- Apply referral
  UPDATE public.profiles SET referred_by = referrer_id, credits = credits + 20 WHERE id = claimer_id;
  UPDATE public.profiles SET credits = credits + 20 WHERE id = referrer_id;
  
  RETURN jsonb_build_object('success', true, 'message', '20 credits added to both accounts!');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 12. Job Aggregation (Phase O)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.aggregated_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  source TEXT NOT NULL,
  raw_url TEXT UNIQUE NOT NULL,
  tags TEXT[] DEFAULT '{}',
  location TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.aggregated_jobs ENABLE ROW LEVEL SECURITY;

-- Allow public read access so the Chrome Extension can query it easily
CREATE POLICY "Public can view aggregated jobs"
  ON public.aggregated_jobs
  FOR SELECT
  TO public
  USING (true);

-- Disallow public insert/update/delete (handled explicitly by the edge function using service_role key)

-- 10. Role and Location ATS Filtering
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS target_role TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS target_location TEXT;
