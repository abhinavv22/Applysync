// ============================================================
// Chrome Storage Wrapper — save/load resume, settings, etc.
// ============================================================

import type { AppSettings, ResumeData } from "./resume-schema"
import { DEFAULT_RESUME, DEFAULT_SETTINGS } from "./resume-schema"

const STORAGE_KEYS = {
  RESUME: "ai_job_autofill_resume",
  SETTINGS: "ai_job_autofill_settings",
  LAST_UPDATED: "ai_job_autofill_last_updated"
} as const

// ---- Resume ----

export async function saveResume(data: ResumeData): Promise<void> {
  await chrome.storage.local.set({
    [STORAGE_KEYS.RESUME]: JSON.stringify(data),
    [STORAGE_KEYS.LAST_UPDATED]: new Date().toISOString()
  })
}

export async function getResume(): Promise<ResumeData> {
  const result = await chrome.storage.local.get([STORAGE_KEYS.RESUME])
  const raw = result[STORAGE_KEYS.RESUME]
  if (!raw) return DEFAULT_RESUME
  try {
    return JSON.parse(raw) as ResumeData
  } catch {
    return DEFAULT_RESUME
  }
}

export async function clearResume(): Promise<void> {
  await chrome.storage.local.remove([STORAGE_KEYS.RESUME, STORAGE_KEYS.LAST_UPDATED])
}

// ---- Settings ----

export async function saveSettings(settings: AppSettings): Promise<void> {
  await chrome.storage.local.set({
    [STORAGE_KEYS.SETTINGS]: JSON.stringify(settings)
  })
}

export async function getSettings(): Promise<AppSettings> {
  const result = await chrome.storage.local.get([STORAGE_KEYS.SETTINGS])
  const raw = result[STORAGE_KEYS.SETTINGS]
  if (!raw) return DEFAULT_SETTINGS
  try {
    return JSON.parse(raw) as AppSettings
  } catch {
    return DEFAULT_SETTINGS
  }
}

// ---- Metadata ----

export async function getLastUpdated(): Promise<string | null> {
  const result = await chrome.storage.local.get([STORAGE_KEYS.LAST_UPDATED])
  return result[STORAGE_KEYS.LAST_UPDATED] || null
}

// ---- Check if resume is filled ----

export async function isResumeLoaded(): Promise<boolean> {
  const resume = await getResume()
  return !!(resume.personal.firstName && resume.personal.email)
}

// ---- Resume PDF (raw file for auto-attachment) ----

const RESUME_PDF_KEY = "ai_job_autofill_resume_pdf"
const RESUME_PDF_NAME_KEY = "ai_job_autofill_resume_pdf_name"

/**
 * Saves the raw PDF file as base64 in chrome.storage.local.
 * This is used by the autofill to attach the resume to file upload fields.
 */
export async function saveResumePdf(file: File): Promise<void> {
  const arrayBuffer = await file.arrayBuffer()
  const uint8 = new Uint8Array(arrayBuffer)
  let binary = ""
  for (let i = 0; i < uint8.length; i++) {
    binary += String.fromCharCode(uint8[i])
  }
  const base64 = btoa(binary)
  await chrome.storage.local.set({
    [RESUME_PDF_KEY]: base64,
    [RESUME_PDF_NAME_KEY]: file.name
  })
}

/**
 * Retrieves the stored PDF as a File object ready for DataTransfer injection.
 */
export async function getResumePdf(): Promise<File | null> {
  const result = await chrome.storage.local.get([RESUME_PDF_KEY, RESUME_PDF_NAME_KEY])
  const base64 = result[RESUME_PDF_KEY]
  if (!base64) return null

  const binary = atob(base64)
  const uint8 = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    uint8[i] = binary.charCodeAt(i)
  }
  const blob = new Blob([uint8], { type: "application/pdf" })
  const name = result[RESUME_PDF_NAME_KEY] || "resume.pdf"
  return new File([blob], name, { type: "application/pdf" })
}

/**
 * Checks if a PDF resume file is stored.
 */
export async function hasResumePdf(): Promise<boolean> {
  const result = await chrome.storage.local.get([RESUME_PDF_KEY])
  return !!result[RESUME_PDF_KEY]
}
