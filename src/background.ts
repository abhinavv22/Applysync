// ============================================================
// Background Service Worker — message routing & AI coordination
// SyncApply — with credits-based AI proxy support
// ============================================================

import { getResume, getSettings } from "~/lib/storage"
import { callOpenAI, generateAboutMe, generateCoverLetter, generateInterviewPrep, generateFollowupEmail, generateSalaryNegotiation } from "~/lib/ai-service"
import type { JobInfo } from "~/lib/ai-service"
import { getSession, getUserCredits, deductCredit, getUserPlan } from "~/lib/auth"
import {
  startOrchestrator,
  getOrchestratorState,
  resetOrchestrator
} from "~/lib/orchestrator"
import type { Platform } from "~/lib/orchestrator"

// Enable side panel to open on extension icon click
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  try {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
  } catch (e) {
    console.error(e)
  }
}

export {}

// Listen for messages from popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "GET_RESUME") {
    getResume().then((resume) => sendResponse({ resume }))
    return true
  }

  if (message.action === "GET_SETTINGS") {
    getSettings().then((settings) => sendResponse({ settings }))
    return true
  }

  if (message.action === "AI_FILL_REQUEST") {
    handleAiFillRequest(message.formFields, message.jobDescription, message.userId)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true
  }

  if (message.action === "AI_ABOUT_ME_REQUEST") {
    handleAboutMeRequest(message.jobInfo, message.userId)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true
  }

  if (message.action === "AI_COVER_LETTER_REQUEST") {
    handleCoverLetterRequest(message.jobInfo, message.userId)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true
  }

  if (message.action === "INTERVIEW_PREP_REQUEST") {
    handleInterviewPrepRequest(message.jobInfo, message.userId)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true
  }

  if (message.action === "FOLLOWUP_EMAIL_REQUEST") {
    handleFollowupEmailRequest(message.jobTitle, message.companyName, message.userId)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true
  }

  if (message.action === "SALARY_NEGOTIATION_REQUEST") {
    handleSalaryNegotiationRequest(message.jobTitle, message.companyName, message.userId)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true
  }

  // ---- Orchestrator Handlers ----

  if (message.action === "ORCHESTRATOR_START") {
    handleOrchestratorStart(message.jobLinks, message.userId)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true
  }

  if (message.action === "ORCHESTRATOR_STATUS") {
    sendResponse({ success: true, state: getOrchestratorState() })
    return true
  }

  if (message.action === "ORCHESTRATOR_RESET") {
    resetOrchestrator()
    sendResponse({ success: true })
    return true
  }

  if (message.action === "CHECK_USER_PLAN") {
    getUserPlan(message.userId)
      .then((plan) => sendResponse({ success: true, plan }))
      .catch(() => sendResponse({ success: true, plan: "free" }))
    return true
  }

  if (message.action === "GMAIL_EMAILS_SCANNED") {
    handleGmailEmailsScanned(message.emails)
    sendResponse({ success: true })
    return true
  }

  if (message.action === "GET_GMAIL_INBOX") {
    chrome.storage.local.get("GMAIL_INBOX").then(res => {
      sendResponse({ success: true, emails: res.GMAIL_INBOX || [] })
    })
    return true
  }

  if (message.action === "GET_RESUME_PDF") {
    handleGetResumePdf()
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ success: false }))
    return true
  }

  if (message.action === "GET_RESUME_JSON") {
    getResume()
      .then((resume) => sendResponse({ success: true, resume }))
      .catch(() => sendResponse({ success: false }))
    return true
  }
})

async function handleAiFillRequest(
  formFields: any[],
  jobDescription?: string,
  userId?: string
) {
  const [resume, settings] = await Promise.all([getResume(), getSettings()])

  if (!resume.personal.firstName) {
    return { success: false, error: "Resume not filled out" }
  }

  // Check credits first (if user is logged in)
  if (userId) {
    const credits = await getUserCredits(userId)
    if (credits <= 0) {
      return { success: false, error: "No credits remaining. Please upgrade your plan." }
    }
  }

  try {
    const mappings = await callOpenAI(
      "", // API key now strictly handled by backend proxy
      settings.openaiModel,
      resume,
      formFields,
      jobDescription
    )

    // Deduct credit on success
    if (userId) {
      await deductCredit(userId)
    }

    return { success: true, mappings }
  } catch (err: any) {
    return { success: false, error: err.message || "AI request failed" }
  }
}

async function handleAboutMeRequest(
  jobInfo: JobInfo,
  userId?: string
) {
  const [resume, settings] = await Promise.all([getResume(), getSettings()])

  if (!resume.personal.firstName) {
    return { success: false, error: "Resume not filled out" }
  }

  try {
    const result = await generateAboutMe(
      "", // API key now strictly handled by backend proxy
      settings.openaiModel,
      resume,
      jobInfo
    )
    return { success: true, result }
  } catch (err: any) {
    return { success: false, error: err.message || "AI request failed" }
  }
}

async function handleCoverLetterRequest(
  jobInfo: JobInfo,
  userId?: string
) {
  const [resume, settings] = await Promise.all([getResume(), getSettings()])

  if (!resume.personal.firstName) {
    return { success: false, error: "Resume not filled out" }
  }

  try {
    const result = await generateCoverLetter(
      "", // API key now strictly handled by backend proxy
      settings.openaiModel,
      resume,
      jobInfo
    )
    return { success: true, result }
  } catch (err: any) {
    return { success: false, error: err.message || "AI request failed" }
  }
}

async function handleInterviewPrepRequest(
  jobInfo: JobInfo,
  userId?: string
) {
  const [resume, settings] = await Promise.all([getResume(), getSettings()])

  if (!resume.personal.firstName) {
    return { success: false, error: "Resume not filled out" }
  }

  try {
    const result = await generateInterviewPrep(
      "", // API key handled by proxy
      settings.openaiModel,
      resume,
      jobInfo
    )
    return { success: true, result }
  } catch (err: any) {
    return { success: false, error: err.message || "AI request failed" }
  }
}

async function handleFollowupEmailRequest(
  jobTitle: string,
  companyName: string,
  userId?: string
) {
  const [resume, settings] = await Promise.all([getResume(), getSettings()])

  if (!resume.personal.firstName) {
    return { success: false, error: "Resume not filled out" }
  }

  try {
    const result = await generateFollowupEmail(
      "", // API key handled by proxy
      settings.openaiModel,
      resume,
      jobTitle,
      companyName
    )
    return { success: true, result }
  } catch (err: any) {
    return { success: false, error: err.message || "AI request failed" }
  }
}

async function handleSalaryNegotiationRequest(
  jobTitle: string,
  companyName: string,
  userId?: string
) {
  const [resume, settings] = await Promise.all([getResume(), getSettings()])

  if (!resume.personal.firstName) {
    return { success: false, error: "Resume not filled out" }
  }

  try {
    const result = await generateSalaryNegotiation(
      "", // API key handled by proxy
      settings.openaiModel,
      resume,
      jobTitle,
      companyName
    )
    return { success: true, result }
  } catch (err: any) {
    return { success: false, error: err.message || "AI request failed" }
  }
}

// ---- Gmail Inbox Handler ----

async function handleGmailEmailsScanned(newEmails: any[]) {
  const result = await chrome.storage.local.get("GMAIL_INBOX")
  const existing: any[] = result.GMAIL_INBOX || []

  // Create a map of existing emails by ID
  const existingMap = new Map(existing.map(e => [e.id, e]))
  let hasNew = false

  for (const email of newEmails) {
    if (!existingMap.has(email.id)) {
      // It's a completely new job email!
      hasNew = true
      existingMap.set(email.id, email)
      
      // Trigger a system notification
      try {
        const iconPath = chrome.runtime.getManifest().icons?.["128"] || ""
        chrome.notifications.create({
          type: "basic",
          iconUrl: iconPath ? chrome.runtime.getURL(iconPath) : "",
          title: "ApplySync: Job Update",
          message: `New email from ${email.sender}: ${email.status}`
        })
      } catch (e) {
        console.error("Failed to show notification", e)
      }
    } else {
      // Update status if it changed
      existingMap.set(email.id, email)
    }
  }

  // Save back to storage, sorted by timestamp descending
  if (hasNew || newEmails.length > 0) {
    const updatedList = Array.from(existingMap.values()).sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    await chrome.storage.local.set({ GMAIL_INBOX: updatedList })
  }
}

// ---- Orchestrator ----

async function handleOrchestratorStart(
  jobLinks: { url: string; title: string; platform: Platform }[],
  userId?: string
) {
  // Plan-gate: Orchestrator requires Pro
  if (userId) {
    const plan = await getUserPlan(userId)
    if (plan !== "pro") {
      return {
        success: false,
        error: "The Orchestrator requires a Pro subscription. Upgrade to batch-apply to multiple jobs at once."
      }
    }
  } else {
    return {
      success: false,
      error: "Please log in to use The Orchestrator."
    }
  }

  if (!jobLinks || jobLinks.length === 0) {
    return {
      success: false,
      error: "No job links provided."
    }
  }

  try {
    // Check state before starting to prevent unhandled rejection
    if (getOrchestratorState().active) {
       return { success: false, error: "Orchestrator is already running." }
    }

    // Start the Orchestrator (non-blocking — runs in background)
    startOrchestrator(jobLinks, 300).catch(console.error)

    return {
      success: true,
      message: `Orchestrator started for ${jobLinks.length} jobs. Check status for updates.`
    }
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to start Orchestrator" }
  }
}

// ---- Resume PDF Relay ----

const RESUME_PDF_KEY = "ai_job_autofill_resume_pdf"
const RESUME_PDF_NAME_KEY = "ai_job_autofill_resume_pdf_name"

async function handleGetResumePdf() {
  const result = await chrome.storage.local.get([RESUME_PDF_KEY, RESUME_PDF_NAME_KEY])
  const base64 = result[RESUME_PDF_KEY]
  if (!base64) {
    return { success: false }
  }
  return {
    success: true,
    pdfBase64: base64,
    pdfName: result[RESUME_PDF_NAME_KEY] || "resume.pdf"
  }
}
