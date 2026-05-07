// ============================================================
// Auth Service — Supabase authentication for SyncApply
// ============================================================

import { supabase } from "./supabase"
import type { User, Session } from "@supabase/supabase-js"

export interface AuthState {
  user: User | null
  session: Session | null
  loading: boolean
  credits: number
}

// ---- Sign Up ----

export async function signUp(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password
  })

  if (error) throw error

  // Create profile with initial free credits
  if (data.user) {
    await supabase.from("profiles").upsert({
      id: data.user.id,
      email: data.user.email,
      credits: 10, // Free tier: 10 credits
      plan: "free",
      created_at: new Date().toISOString()
    })
  }

  return data
}

// ---- Sign In ----

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  })

  if (error) throw error
  return data
}

// ---- Sign In with Google ----

export async function signInWithGoogle(): Promise<void> {
  const redirectUrl = chrome.identity.getRedirectURL()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectUrl,
      skipBrowserRedirect: true // Essential for MV3 to prevent Supabase from auto-navigating away
    }
  })

  if (error) throw error
  if (!data?.url) throw new Error("Could not get Google OAuth URL")

  return new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow(
      { url: data.url, interactive: true },
      async (returnedUrl) => {
        if (chrome.runtime.lastError || !returnedUrl) {
          return reject(new Error(chrome.runtime.lastError?.message || "Auth flow canceled"))
        }

        // Parse hash fragment for tokens
        const urlObj = new URL(returnedUrl)
        const hashParams = new URLSearchParams(urlObj.hash.substring(1)) // Remove '#'
        
        const accessToken = hashParams.get("access_token")
        const refreshToken = hashParams.get("refresh_token")
        
        if (!accessToken || !refreshToken) {
          return reject(new Error("Authentication failed: Tokens missing from redirect"))
        }

        // Set session explicitly
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken
        })

        if (sessionError) {
          return reject(sessionError)
        }

        // Ensure user has a profile record initialized
        const { data: userData } = await supabase.auth.getUser()
        if (userData?.user) {
          const { data: profile } = await supabase
             .from("profiles")
             .select("id")
             .eq("id", userData.user.id)
             .single()
             
          if (!profile) {
             await supabase.from("profiles").upsert({
               id: userData.user.id,
               email: userData.user.email,
               credits: 10,
               plan: "free",
               created_at: new Date().toISOString()
             })
          }
        }

        resolve()
      }
    )
  })
}

// ---- Sign Out ----

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

// ---- Get Current Session ----

export async function getSession() {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session
}

// ---- Get Current User ----

export async function getUser() {
  const { data, error } = await supabase.auth.getUser()
  if (error) return null
  return data.user
}

export async function getUserProfile(userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("credits, plan, referral_code, referred_by")
    .eq("id", userId)
    .single()
  return data
}

export async function claimReferral(code: string): Promise<{success: boolean, message?: string, error?: string}> {
  const { data, error } = await supabase.rpc("claim_referral", { code })
  if (error) return { success: false, error: error.message }
  return data
}

// ---- Get User Credits ----

export async function getUserCredits(userId: string): Promise<number> {
  const { data, error } = await supabase
    .from("profiles")
    .select("credits")
    .eq("id", userId)
    .single()

  if (error || !data) return 0
  return data.credits
}

// ---- Deduct Credits ----

export async function deductCredit(userId: string): Promise<boolean> {
  // Use atomic SQL function with row-level locking to prevent race conditions
  const { data, error } = await supabase.rpc("deduct_credit", {
    user_uuid: userId
  })

  if (error) return false
  return data === true
}

// ---- Plan Management ----

export async function getUserPlan(userId: string): Promise<"free" | "pro"> {
  const { data, error } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", userId)
    .single()

  if (error || !data) return "free"
  return (data.plan === "pro" ? "pro" : "free")
}

export async function isProUser(userId: string): Promise<boolean> {
  const plan = await getUserPlan(userId)
  return plan === "pro"
}

export async function updateUserPlan(
  userId: string,
  plan: "free" | "pro"
): Promise<boolean> {
  const { error } = await supabase
    .from("profiles")
    .update({ plan, updated_at: new Date().toISOString() })
    .eq("id", userId)

  return !error
}

// ---- Usage Stats ----

export interface UsageStats {
  totalFills: number
  creditsUsed: number
  creditsRemaining: number
  plan: string
  recentActivity: Array<{
    action: string
    credits_used: number
    created_at: string
  }>
}

export async function getUsageStats(userId: string): Promise<UsageStats> {
  // Fetch profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("credits, plan")
    .eq("id", userId)
    .single()

  // Fetch usage logs (last 20)
  const { data: logs } = await supabase
    .from("usage_logs")
    .select("action, credits_used, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20)

  // Calculate totals
  const { data: totals } = await supabase
    .from("usage_logs")
    .select("credits_used")
    .eq("user_id", userId)

  const totalCreditsUsed = (totals || []).reduce(
    (sum, log) => sum + (log.credits_used || 0),
    0
  )

  return {
    totalFills: (totals || []).length,
    creditsUsed: totalCreditsUsed,
    creditsRemaining: profile?.credits || 0,
    plan: profile?.plan || "free",
    recentActivity: logs || []
  }
}

// ---- Listen for Auth Changes ----

export function onAuthStateChange(
  callback: (event: string, session: Session | null) => void
) {
  return supabase.auth.onAuthStateChange(callback)
}

// ---- Log Application (for ROI Dashboard) ----

export async function logApplication(
  userId: string,
  jobTitle: string,
  company: string,
  platform: string,
  jobUrl?: string,
  matchScore?: number
): Promise<string | null> {
  const { data, error } = await supabase.from("applications").insert({
    user_id: userId,
    job_title: jobTitle,
    company,
    platform,
    job_url: jobUrl || null,
    match_score: matchScore || null,
  }).select("id").single()
  
  if (error || !data) return null;
  return data.id;
}

export async function updateInterviewPrep(applicationId: string, interviewPrep: any): Promise<boolean> {
  const { error } = await supabase.from("applications").update({
    interview_prep: interviewPrep
  }).eq("id", applicationId)
  return !error;
}

// ---- Application History (for ROI Dashboard) ----

export interface ApplicationRecord {
  id: string
  job_title: string
  company: string
  platform: string
  job_url: string | null
  match_score: number | null
  status: string
  applied_at: string
}

export async function getApplicationHistory(userId: string): Promise<ApplicationRecord[]> {
  const { data, error } = await supabase
    .from("applications")
    .select("id, job_title, company, platform, job_url, match_score, status, applied_at")
    .eq("user_id", userId)
    .order("applied_at", { ascending: false })
    .limit(50)

  if (error) throw error
  return data || []
}
