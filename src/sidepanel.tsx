import React, { useEffect, useState } from "react"

import "~/style.css"

import {
  getResume,
  isResumeLoaded,
  getLastUpdated
} from "~/lib/storage"
import {
  getSession,
  getUser,
  getUserCredits,
  signIn,
  signUp,
  signOut,
  signInWithGoogle,
  logApplication
} from "~/lib/auth"
import type { AuthState } from "~/lib/auth"
import { computeMatchScore } from "~/lib/match-score"
import type { MatchResult } from "~/lib/match-score"
import type { ResumeData } from "~/lib/resume-schema"

export default function SidePanel() {
  const [auth, setAuth] = useState<AuthState>({
    user: null,
    session: null,
    loading: true,
    credits: 0
  })
  const [resumeLoaded, setResumeLoaded] = useState(false)
  
  // Auth form state
  const [authMode, setAuthMode] = useState<"login" | "signup">("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [authLoading, setAuthLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [authError, setAuthError] = useState("")
  const [userPlan, setUserPlan] = useState<"free" | "pro">("free")

  // Side Panel Core State
  const [jobContext, setJobContext] = useState<{ company?: string, title?: string, platform?: string, description?: string, logoUrl?: string } | null>(null)
  const [jobLinks, setJobLinks] = useState<Array<{ url: string, title: string, platform: string }>>([])
  const [scanningJobs, setScanningJobs] = useState(false)
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null)
  const [resumeData, setResumeData] = useState<ResumeData | null>(null)
  
  const [fillEvents, setFillEvents] = useState<Array<{ id: string, label: string, value: string, selector: string, source: 'ai' | 'resume' | 'warning', edited?: boolean }>>([])
  const [filling, setFilling] = useState(false)
  const [fillResult, setFillResult] = useState<{ success: boolean; message: string } | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState("")

  const [isAttaching, setIsAttaching] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isStartingOrchestrator, setIsStartingOrchestrator] = useState(false)
  const [isGeneratingCL, setIsGeneratingCL] = useState(false)
  const [coverLetter, setCoverLetter] = useState("")

  useEffect(() => {
    loadAll()

    // Load resume data for match scoring
    getResume().then(r => setResumeData(r))

    // 1. Listen for real-time messages from the content script
    const handleMessage = (msg: any, sender: chrome.runtime.MessageSender, sendResponse: (r?: any) => void) => {
      if (msg.action === "FIELD_FILLED") {
        setFillEvents(prev => [...prev, {
          id: Math.random().toString(36).substr(2, 9),
          label: msg.label || "Unknown Field",
          value: msg.value || "",
          selector: msg.selector || "",
          source: msg.source || "ai"
        }])
      }
      if (msg.action === "FIELD_WARNING") {
        setFillEvents(prev => [...prev, {
          id: Math.random().toString(36).substr(2, 9),
          label: msg.label || "Unknown Field",
          value: "⚠️ Manual input required",
          selector: msg.selector || "",
          source: "warning"
        }])
      }
      if (msg.action === "JOB_CONTEXT") {
        setJobContext({ company: msg.company, title: msg.title, platform: msg.platform, description: msg.description, logoUrl: msg.logoUrl })
      }
    }
    chrome.runtime.onMessage.addListener(handleMessage)

    // 2. Listen for tab switches or URL changes to clear stale data and fetch new context
    const fetchPageData = async () => {
      setFillEvents([])
      setFillResult(null)
      setJobContext(null)
      setEditingId(null)
      setJobLinks([])

      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
        if (!tab?.id) return

        // Check if it's a single job application page
        try {
          const ctxRes = await chrome.tabs.sendMessage(tab.id, { action: "GET_JOB_CONTEXT" })
          if (ctxRes?.company) {
            setJobContext({ company: ctxRes.company, title: ctxRes.title, platform: ctxRes.platform })
          }
        } catch {} // Content script may not be ready

        // Always also scan for multiple job links (search results pages)
        setScanningJobs(true)
        try {
          const linksRes = await chrome.tabs.sendMessage(tab.id, { action: "SCRAPE_JOB_LINKS", maxLinks: 15 })
          if (linksRes?.success && linksRes.links?.length > 0) {
            setJobLinks(linksRes.links)
          }
        } catch {} // Content script may not be ready
      } catch {
        // Content script might not be injected yet
      } finally {
        setScanningJobs(false)
      }
    }

    // Call once on mount
    fetchPageData()

    const handleTabActivated = () => fetchPageData()
    const handleTabUpdated = (tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if (changeInfo.status === 'complete' || changeInfo.url) {
        fetchPageData()
      }
    }

    if (chrome.tabs) {
      chrome.tabs.onActivated.addListener(handleTabActivated)
      chrome.tabs.onUpdated.addListener(handleTabUpdated)
    }

    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => {
      if (areaName === 'local' && changes['ai_job_autofill_resume']) {
        getResume().then(r => setResumeData(r))
        isResumeLoaded().then(loaded => setResumeLoaded(loaded))
      }
    }
    chrome.storage.onChanged.addListener(handleStorageChange)

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage)
      chrome.storage.onChanged.removeListener(handleStorageChange)
      if (chrome.tabs) {
        chrome.tabs.onActivated.removeListener(handleTabActivated)
        chrome.tabs.onUpdated.removeListener(handleTabUpdated)
      }
    }
  }, [])

  // Auto-compute match score when job context or resume changes
  useEffect(() => {
    if (jobContext?.description && resumeData) {
      const result = computeMatchScore(resumeData, jobContext.description)
      setMatchResult(result)
    } else {
      setMatchResult(null)
    }
  }, [jobContext, resumeData])

  async function loadAll() {
    try {
      const session = await getSession()
      if (session?.user) {
        const credits = await getUserCredits(session.user.id)
        const planResponse = await chrome.runtime.sendMessage({
          action: "CHECK_USER_PLAN",
          userId: session.user.id
        })
        setUserPlan(planResponse?.plan || "free")
        setAuth({
          user: session.user,
          session,
          loading: false,
          credits
        })
      } else {
        setAuth((prev) => ({ ...prev, loading: false }))
      }
    } catch {
      setAuth((prev) => ({ ...prev, loading: false }))
    }

    const loaded = await isResumeLoaded()
    setResumeLoaded(loaded)
  }

  async function handleAuth() {
    setAuthLoading(true)
    setAuthError("")
    try {
      if (authMode === "signup") {
        const res = await signUp(email, password)
        // If Supabase Email Confirmations are ON, session will be null here
        if (res.user && !res.session) {
          setAuthError("Success! Please check your email to confirm your account.")
          setAuthLoading(false)
          return
        }
      } else {
        await signIn(email, password)
      }
      await loadAll()
    } catch (err: any) {
      setAuthError(err.message || "Authentication failed")
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleGoogleAuth() {
    setGoogleLoading(true)
    setAuthError("")
    try {
      await signInWithGoogle()
      await loadAll()
    } catch (err: any) {
      setAuthError(err.message || "Google authentication failed")
    } finally {
      setGoogleLoading(false)
    }
  }

  async function handleSignOut() {
    await signOut()
    setAuth({ user: null, session: null, loading: false, credits: 0 })
    setFillEvents([])
    setJobContext(null)
  }

  async function handleQuickFill() {
    if (!resumeLoaded) return
    if (!auth.user && auth.credits <= 0) return

    setFilling(true)
    setFillResult(null)
    setFillEvents([]) // Clear previous events

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

      if (!tab?.id) {
        setFillResult({ success: false, message: "No active tab found" })
        return
      }

      // We trigger the content script, which will now stream back FIELD_FILLED events
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: "START_AUTOFILL",
        userId: auth.user?.id
      })

      if (response?.success) {
        if (auth.user) {
          const credits = await getUserCredits(auth.user.id)
          setAuth((prev) => ({ ...prev, credits }))
          // Log this application to the history
          try {
            await logApplication(
              auth.user.id,
              jobContext?.title || "Unknown Role",
              jobContext?.company || "Unknown Company",
              jobContext?.platform || "unknown",
              tab?.url || undefined,
              matchResult?.score
            )
          } catch {} // Non-critical, don't block the UI
        }
        setFillResult({
          success: true,
          message: `Filled ${response.fieldsCount || 0} fields successfully!`
        })
      } else {
        setFillResult({
          success: false,
          message: response?.error || "Could not detect form fields on this page"
        })
      }
    } catch {
      setFillResult({
        success: false,
        message: "Content script not loaded. Try refreshing the page."
      })
    } finally {
      setFilling(false)
    }
  }

  function openOptions() {
    chrome.runtime.openOptionsPage()
  }

  // Ghost Highlight: hover a checklist item → glow the field on the page
  async function handleGhostHighlight(selector: string) {
    if (!selector) return
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, { action: "GHOST_HIGHLIGHT", selector })
      }
    } catch {}
  }

  // Inline edit: user clicked a checklist value to edit it
  function startEditing(evt: typeof fillEvents[0]) {
    setEditingId(evt.id)
    setEditValue(evt.value)
  }

  async function saveEdit(evt: typeof fillEvents[0]) {
    if (!evt.selector) {
      setEditingId(null)
      return
    }
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (tab?.id) {
        await chrome.tabs.sendMessage(tab.id, {
          action: "UPDATE_FIELD",
          selector: evt.selector,
          value: editValue
        })
      }
    } catch {}
    setFillEvents(prev => prev.map(e =>
      e.id === evt.id ? { ...e, value: editValue, edited: true, source: 'resume' as const } : e
    ))
    setEditingId(null)
  }

  if (auth.loading) {
    return (
      <div className="w-full h-screen bg-surface-950 text-white flex items-center justify-center">
        <div className="text-white/40 animate-pulse text-sm">Loading ApplySync...</div>
      </div>
    )
  }

  const isLoggedIn = !!auth.user
  const isReady = resumeLoaded && isLoggedIn

  return (
    <div className="w-full h-screen bg-surface-950 text-white/90 p-0 overflow-hidden font-sans flex flex-col">
      {/* 1. Header (Top) */}
      <div className="relative p-5 pb-4 shrink-0 bg-surface-900 border-b border-white/10 shadow-sm z-10">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-surface-950 border border-white/10 flex items-center justify-center shadow-inner overflow-hidden">
              {jobContext?.logoUrl ? (
                <img src={jobContext.logoUrl} alt="Company Logo" className="w-full h-full object-contain bg-white" />
              ) : (
                <svg className="w-4 h-4 text-brand-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
              )}
            </div>
            <div>
              <h1 className="text-sm font-semibold text-white/90 tracking-tight">ApplySync AI</h1>
              <p className="text-[10px] text-brand-400 font-medium tracking-wide uppercase">The Orchestrator</p>
            </div>
          </div>
          {isLoggedIn && (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-sm font-bold text-white/90 leading-tight">{userPlan === "pro" ? "Unlimited" : auth.credits}</p>
                <p className="text-[9px] text-white/40 uppercase tracking-widest leading-none">Credits</p>
                {userPlan === "free" && (
                  <button 
                    onClick={() => {
                      chrome.runtime.openOptionsPage()
                      // Small delay to allow options page to open before sending message
                      setTimeout(() => {
                        chrome.runtime.sendMessage({ action: "OPEN_UPGRADE_TAB" }).catch(() => {})
                      }, 500)
                    }} 
                    className="text-[9px] text-brand-400 hover:text-brand-300 font-medium underline mt-1"
                  >
                    Upgrade to Pro
                  </button>
                )}
              </div>
              
              <div className="flex items-center border border-white/10 bg-surface-950 rounded-lg overflow-hidden shadow-inner">
                <button 
                  onClick={() => {
                    setFillEvents([])
                    setFillResult(null)
                    setJobContext(null)
                    setEditingId(null)
                  }} 
                  className="p-1.5 hover:bg-white/10 transition-colors text-white/50 hover:text-white/90 border-r border-white/5" 
                  title="Clear & Refresh">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
                </button>
                <button 
                  onClick={openOptions} 
                  className="p-1.5 hover:bg-white/10 transition-colors text-white/50 hover:text-white/90 border-r border-white/5" 
                  title="Settings">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
                </button>
                <button 
                  onClick={handleSignOut} 
                  className="p-1.5 hover:bg-red-500/20 transition-colors text-white/50 hover:text-red-400" 
                  title="Log Out">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
                </button>
              </div>
            </div>
          )}
        </div>
        
        {isLoggedIn && (
          <div className="flex items-center gap-2 mt-4 px-2 py-1.5 bg-surface-950 rounded-md border border-white/5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[11px] text-white/70 truncate flex-1">
              Applying at: <strong className="text-white/90 font-medium">{jobContext?.company || "Auto-detecting..."}</strong>
            </span>
            {jobContext?.platform && jobContext.platform !== 'other' && (
              <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider flex-shrink-0" style={{
                background: jobContext.platform === 'linkedin' ? 'rgba(10,102,194,0.2)' : jobContext.platform === 'greenhouse' ? 'rgba(58,181,73,0.2)' : jobContext.platform === 'lever' ? 'rgba(107,79,187,0.2)' : jobContext.platform === 'workday' ? 'rgba(0,92,185,0.2)' : 'rgba(255,255,255,0.1)',
                color: jobContext.platform === 'linkedin' ? '#60a5fa' : jobContext.platform === 'greenhouse' ? '#4ade80' : jobContext.platform === 'lever' ? '#a78bfa' : jobContext.platform === 'workday' ? '#60a5fa' : '#94a3b8',
                border: '1px solid ' + (jobContext.platform === 'linkedin' ? 'rgba(10,102,194,0.3)' : jobContext.platform === 'greenhouse' ? 'rgba(58,181,73,0.3)' : jobContext.platform === 'lever' ? 'rgba(107,79,187,0.3)' : jobContext.platform === 'workday' ? 'rgba(0,92,185,0.3)' : 'rgba(255,255,255,0.15)')
              }}>
                {jobContext.platform}
              </span>
            )}
          </div>
        )}

        {/* Match Score Gauge */}
        {isLoggedIn && matchResult && matchResult.score > 0 && (
          <div className="mt-3 flex items-center gap-3 px-2 py-2 bg-surface-950 rounded-lg border border-white/5">
            <div className="relative w-12 h-12 flex-shrink-0">
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 36 36">
                <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
                <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke={matchResult.score >= 70 ? "#22c55e" : matchResult.score >= 40 ? "#f59e0b" : "#ef4444"}
                  strokeWidth="3"
                  strokeDasharray={`${matchResult.score}, 100`}
                  strokeLinecap="round" />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white/90">
                {matchResult.score}%
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-white/80">Match Score</p>
              {matchResult.missingKeywords.length > 0 && (
                <p className="text-[9px] text-white/40 truncate mt-0.5">
                  Missing: {matchResult.missingKeywords.slice(0, 3).join(", ")}{matchResult.missingKeywords.length > 3 ? " ..." : ""}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar relative">
        {!isLoggedIn ? (
          <div className="p-6 animate-fade-in flex flex-col justify-center min-h-full">
            <div className="section-card space-y-4 shadow-xl border-white/10">
              <h2 className="text-sm font-semibold text-white/90 text-center">
                {authMode === "login" ? "Welcome Back" : "Create Account"}
              </h2>
              <p className="text-xs text-white/50 text-center mb-4">
                {authMode === "signup" ? "Get 10 free autofill credits" : "Sign in to continue"}
              </p>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="input-field py-2"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="input-field py-2"
                onKeyDown={(e) => e.key === "Enter" && handleAuth()}
              />
              {authError && (
                <p className="text-[11px] text-red-400 bg-red-500/10 p-2 rounded-md border border-red-500/20 text-center">
                  {authError}
                </p>
              )}
              <button
                onClick={handleAuth}
                disabled={authLoading || googleLoading || !email || !password}
                className="btn-primary w-full py-2 flex items-center justify-center gap-2 shadow-sm">
                {authLoading ? (
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                ) : null}
                {authMode === "login" ? "Sign In" : "Create Account"}
              </button>

              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-white/10"></div>
                <span className="flex-shrink-0 mx-4 text-white/30 text-[10px] uppercase font-bold tracking-wider">or</span>
                <div className="flex-grow border-t border-white/10"></div>
              </div>

              <button
                onClick={handleGoogleAuth}
                disabled={authLoading || googleLoading}
                className="w-full py-2 flex items-center justify-center gap-2 rounded-xl bg-white text-gray-900 font-medium text-sm hover:bg-gray-100 transition-colors shadow-sm disabled:opacity-50"
              >
                {googleLoading ? (
                   <svg className="w-4 h-4 animate-spin text-gray-900" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="18" height="18" xmlns="http://www.w3.org/2000/svg"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                )}
                Continue with Google
              </button>
              <p className="text-[11px] text-white/40 text-center pt-2">
                {authMode === "login" ? (
                  <>New here? <button onClick={() => { setAuthMode("signup"); setAuthError("") }} className="text-brand-400 font-medium hover:text-brand-300">Sign up</button></>
                ) : (
                  <>Got an account? <button onClick={() => { setAuthMode("login"); setAuthError("") }} className="text-brand-400 font-medium hover:text-brand-300">Sign in</button></>
                )}
              </p>
            </div>
          </div>
        ) : (
          <div className="p-5 pb-24">
            {/* 2. Middle Content (Dynamic) */}
            {jobContext ? (
              <div className="mb-4">
                {coverLetter && (
                  <div className="mb-4 bg-surface-900 border border-brand-500/30 rounded-lg p-3 relative group animate-fade-in shadow-lg">
                    <button 
                      onClick={() => navigator.clipboard.writeText(coverLetter)}
                      className="absolute top-2 right-2 bg-surface-800 border border-white/10 text-white/70 px-2 py-1 rounded shadow text-[9px] opacity-0 group-hover:opacity-100 transition-opacity hover:bg-surface-700 hover:text-white">
                      Copy
                    </button>
                    <h3 className="text-[10px] font-semibold text-brand-400 mb-2 uppercase tracking-wider flex items-center gap-1.5"><svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg> AI Generated Cover Letter</h3>
                    <textarea 
                      readOnly 
                      value={coverLetter} 
                      className="w-full h-28 bg-surface-950 text-white/80 text-[10px] p-2.5 rounded border border-white/5 resize-none custom-scrollbar focus:outline-none"
                    />
                  </div>
                )}
                <h3 className="text-xs font-semibold text-white/80 mb-3 flex items-center justify-between">
                  <span>Action Checklist</span>
                  <span className="text-[10px] font-normal text-white/40">{fillEvents.length} fields filled</span>
                </h3>
                
                {fillEvents.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center text-center border border-dashed border-white/10 rounded-xl bg-surface-900/50">
                    <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center mb-3">
                      <svg className="w-5 h-5 text-white/20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" /></svg>
                    </div>
                    <p className="text-xs font-medium text-white/50 mb-1">Waiting for action</p>
                    <p className="text-[10px] text-white/30 max-w-[200px]">Click Quick Fill below to start generating application data.</p>
                  </div>
                ) : (
                <div className="space-y-2">
                    {fillEvents.map((evt, idx) => (
                      <div
                        key={evt.id}
                        className="group relative p-3 rounded-lg bg-surface-900 border border-white/5 hover:border-brand-500/30 transition-all cursor-pointer overflow-hidden animate-fade-in"
                        style={{ animationDelay: `${idx * 0.05}s` }}
                        onMouseEnter={() => handleGhostHighlight(evt.selector)}
                      >
                        <div className="flex items-start gap-2.5 relative z-10">
                          <div className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 border ${evt.source === 'warning' ? 'bg-amber-500/20 text-amber-500 border-amber-500/30' : evt.edited ? 'bg-blue-500/20 text-blue-400 border-blue-500/30' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'}`}>
                            {evt.source === 'warning' ? (
                              <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                            ) : evt.edited ? (
                              <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                            ) : (
                              <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-[10px] font-medium uppercase tracking-wider text-white/50 truncate flex-1 pr-2">{evt.label}</span>
                              <span className={`text-[9px] px-1.5 py-0.5 rounded ${evt.source === 'warning' ? 'bg-amber-500/10 text-amber-500' : evt.edited ? 'bg-blue-500/10 text-blue-400' : 'bg-white/5 text-white/40'}`}>
                                {evt.source === 'warning' ? '⚠️ Missing' : evt.edited ? '✏️ Edited' : evt.source === 'ai' ? '✨ AI Gen' : '📄 Resume'}
                              </span>
                            </div>
                            {editingId === evt.id ? (
                              <div className="flex items-center gap-1.5 mt-1">
                                <input
                                  autoFocus
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  onKeyDown={(e) => { if (e.key === "Enter") saveEdit(evt); if (e.key === "Escape") setEditingId(null) }}
                                  className="flex-1 text-xs bg-surface-950 border border-brand-500/30 rounded px-2 py-1 text-white/90 focus:outline-none focus:border-brand-500"
                                />
                                <button onClick={() => saveEdit(evt)} className="text-[9px] bg-brand-600 text-white px-2 py-1 rounded font-medium hover:bg-brand-500">Save</button>
                                <button onClick={() => setEditingId(null)} className="text-[9px] text-white/40 hover:text-white/70">✕</button>
                              </div>
                            ) : (
                              <div
                                onClick={() => startEditing(evt)}
                                className={`text-xs font-medium truncate group-hover:whitespace-normal group-hover:break-words transition-all duration-300 ${evt.source === 'warning' ? 'text-amber-500/90' : 'text-white/90'}`}
                                title="Click to edit"
                              >
                                {evt.value}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-r from-brand-500/0 via-brand-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                      </div>
                    ))}
                  </div>
                )}
                
                {fillResult && (
                  <div className={`mt-4 p-3 rounded-lg text-xs flex items-center justify-between border ${
                    fillResult.success ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "bg-red-500/10 text-red-400 border-red-500/20"
                  }`}>
                    <span>{fillResult.message}</span>
                  </div>
                )}
              </div>
            ) : scanningJobs ? (
               <div className="py-12 flex flex-col items-center justify-center text-center">
                 <svg className="w-8 h-8 animate-spin text-brand-500/50 mb-3" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                 <p className="text-xs text-white/50 animate-pulse">Scanning page for jobs...</p>
               </div>
            ) : jobLinks.length > 0 ? (
               <div className="mb-4">
                 <h3 className="text-xs font-semibold text-white/80 mb-3 flex items-center justify-between">
                   <span>Jobs on Page</span>
                   <span className="text-[10px] font-normal text-white/40">{jobLinks.length} found</span>
                 </h3>
                 <div className="space-y-2">
                   {jobLinks.map((job, idx) => (
                      <div key={idx} className="group p-3 rounded-lg bg-surface-900 border border-white/5 hover:border-brand-500/30 transition-all cursor-pointer flex items-center gap-3">
                        <div className="w-6 h-6 rounded bg-brand-500/10 text-brand-400 flex items-center justify-center text-[10px] font-bold shrink-0">
                          {job.platform.substring(0,1).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-white/90 truncate pr-2">{job.title}</div>
                          <div className="text-[9px] text-white/40 mt-0.5 uppercase tracking-wider">{job.platform}</div>
                        </div>
                      </div>
                   ))}
                 </div>
               </div>
            ) : (
               <div className="py-12 flex flex-col items-center justify-center text-center border border-dashed border-white/10 rounded-xl bg-surface-900/50">
                  <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center mb-3">
                    <svg className="w-5 h-5 text-white/20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                  </div>
                  <p className="text-xs font-medium text-white/50 mb-1">No Jobs Found</p>
                  <p className="text-[10px] text-white/30 max-w-[200px]">Navigate to a job posting or a job search page to start.</p>
               </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Action Bar (Sticky Bottom) */}
      {isLoggedIn && (
        <div className="shrink-0 p-5 bg-surface-900 border-t border-white/10 shadow-[0_-10px_40px_-10px_rgba(0,0,0,0.5)] z-20 relative">
          {!isReady ? (
             <div className="text-center">
               <p className="text-[11px] text-amber-400/80 mb-3 bg-amber-500/10 p-2 rounded border border-amber-500/20">Resume setup required to continue</p>
               <button onClick={openOptions} className="btn-secondary w-full py-2.5 text-xs">Set up Master Profile</button>
             </div>
          ) : (userPlan !== "pro" && auth.credits <= 0) ? (
             <div className="text-center">
               <p className="text-[11px] text-red-400/80 mb-3">No credits remaining</p>
               <button onClick={openOptions} className="btn-primary w-full py-2.5 text-xs">Upgrade to Pro</button>
             </div>
          ) : (
             <div className="space-y-2.5">
               {jobContext ? (
                 <>
                   <button
                      onClick={handleQuickFill}
                      disabled={filling || fillEvents.length > 0}
                      className={`w-full py-3 rounded-lg font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 border ${
                        fillEvents.length > 0 
                          ? "bg-surface-800 text-white/30 border-white/5 cursor-not-allowed" 
                          : "bg-surface-800 hover:bg-surface-700 text-white border-white/10 hover:border-brand-500/50 shadow-sm"
                      }`}>
                      {filling ? (
                        <><svg className="w-4 h-4 animate-spin text-brand-500" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg> Processing Form...</>
                      ) : (
                        <><svg className="w-4 h-4 text-brand-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><path d="M11 8v6"/><path d="M8 11h6"/></svg> Scan & Fill Fields</>
                      )}
                   </button>

                   <button
                      disabled={isAttaching}
                      onClick={async () => {
                        setIsAttaching(true)
                        try {
                          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
                          if (tab?.id) {
                            await chrome.tabs.sendMessage(tab.id, { action: "ATTACH_RESUME" })
                          }
                        } catch {}
                        setTimeout(() => setIsAttaching(false), 800)
                      }}
                      className="w-full py-2.5 rounded-lg font-medium text-xs transition-all duration-200 flex items-center justify-center gap-2 bg-surface-800 hover:bg-surface-700 text-white/80 border border-white/10 hover:border-white/20 disabled:opacity-50">
                      {isAttaching ? (
                        <svg className="w-3.5 h-3.5 animate-spin text-white/50" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                      ) : (
                        <svg className="w-3.5 h-3.5 text-white/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
                      )}
                      {isAttaching ? "Attaching..." : "Attach Resume PDF"}
                   </button>
                   
                   <button
                      disabled={isGeneratingCL || !resumeLoaded}
                      onClick={async () => {
                        setIsGeneratingCL(true)
                        setCoverLetter("")
                        try {
                          const res = await chrome.runtime.sendMessage({
                             action: "AI_COVER_LETTER_REQUEST",
                             jobInfo: jobContext,
                             userId: auth.user?.id
                          })
                          if (res?.success) setCoverLetter(res.result?.coverLetter || res.result?.professionalSummary || JSON.stringify(res.result))
                          else { /* Ignore explicit alert gracefully */ }
                        } catch {
                           // Silent fail
                        } finally {
                           setIsGeneratingCL(false)
                        }
                      }}
                      className="w-full py-2.5 rounded-lg font-medium text-xs transition-all duration-200 flex items-center justify-center gap-2 bg-brand-900/10 hover:bg-brand-900/30 text-brand-400 border border-brand-500/20 hover:border-brand-500/40 disabled:opacity-50">
                      {isGeneratingCL ? (
                        <svg className="w-3.5 h-3.5 animate-spin text-brand-400" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                      ) : (
                        <svg className="w-3.5 h-3.5 text-brand-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
                      )}
                      {isGeneratingCL ? "Drafting Cover Letter..." : "Generate AI Cover Letter"}
                   </button>
                   
                   <button
                      disabled={fillEvents.length === 0 || isSubmitting}
                      onClick={async () => {
                        setIsSubmitting(true)
                        try {
                          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
                          if (!tab?.id) {
                            setFillResult({ success: false, message: "No active tab found" })
                            setIsSubmitting(false)
                            return
                          }
                          const response = await chrome.tabs.sendMessage(tab.id, { action: "CLICK_SUBMIT" })
                          if (response?.success) {
                            setFillResult({ success: true, message: `Submitting: "${response.buttonText}"` })
                          } else {
                            setFillResult({ success: false, message: response?.error || "Could not find Submit button" })
                          }
                        } catch {
                          setFillResult({ success: false, message: "Content script not loaded. Try refreshing the page." })
                        }
                        setTimeout(() => setIsSubmitting(false), 800)
                      }}
                      className={`w-full py-3.5 rounded-lg font-bold text-sm transition-all duration-300 flex items-center justify-center gap-2 shadow-lg ${
                        fillEvents.length > 0 
                          ? "bg-brand-600 text-white hover:bg-brand-500 active:scale-[0.98] border border-brand-500/50 shadow-brand-500/20 disabled:opacity-70" 
                          : "bg-brand-900/40 text-brand-500/50 cursor-not-allowed border border-brand-500/10 shadow-none"
                      }`}>
                      {isSubmitting ? (
                        <svg className="w-4 h-4 animate-spin text-white" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                      ) : (
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
                      )}
                      {isSubmitting ? "Submitting..." : "Verify & Submit"}
                   </button>
                 </>
               ) : jobLinks.length > 0 ? (
                 <button
                    disabled={isStartingOrchestrator}
                    onClick={async () => {
                      if (userPlan !== "pro") {
                         chrome.runtime.openOptionsPage()
                         setTimeout(() => { chrome.runtime.sendMessage({ action: "OPEN_UPGRADE_TAB" }).catch(() => {}) }, 500)
                         return
                      }
                      setIsStartingOrchestrator(true)
                      await chrome.runtime.sendMessage({ action: "ORCHESTRATOR_START", jobLinks, userId: auth.user?.id })
                      setTimeout(() => setIsStartingOrchestrator(false), 1000)
                    }}
                    className="w-full py-3.5 rounded-lg font-bold text-sm transition-all duration-300 flex items-center justify-center gap-2 bg-brand-600 text-white hover:bg-brand-500 shadow-[0_0_20px_rgba(99,102,241,0.3)] border border-brand-500/50 disabled:opacity-70">
                    {isStartingOrchestrator ? (
                      <svg className="w-4 h-4 animate-spin text-white" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                    ) : (
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
                    )}
                    {isStartingOrchestrator ? "Starting Orchestrator..." : (userPlan === "pro" ? "Start Orchestrator (Auto-Apply)" : "Unlock Orchestrator (Upgrade)")}
                 </button>
               ) : (
                 <button disabled className="w-full py-3 rounded-lg font-semibold text-sm bg-surface-800 text-white/30 border border-white/5 cursor-not-allowed flex items-center justify-center gap-2">
                   <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
                   No Jobs Detected
                 </button>
               )}
             </div>
          )}
        </div>
      )}
    </div>
  )
}
