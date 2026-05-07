// ============================================================
// Content Script — the main bridge between the extension and
// job application pages. Handles field scraping and autofill.
// ============================================================

import { scrapeFormFields } from "~/lib/dom-scraper"
import { fillFormFields, undoLastFill, fillFormFieldsAnimated } from "~/lib/autofill"
import { scrapeJobLinks } from "~/lib/orchestrator"
import type { AiFieldMapping } from "~/lib/ai-service"

export {}

// Match all URLs — we want to be available on any job page
// In Plasmo, we configure this via the config export below
export const config = {
  matches: ["<all_urls>"],
  run_at: "document_idle" as const
}

// Auto-detect job context and send to Side Panel on page load
function detectPlatform(): string {
  const url = window.location.hostname
  if (url.includes("linkedin.com")) return "linkedin"
  if (url.includes("greenhouse.io")) return "greenhouse"
  if (url.includes("lever.co")) return "lever"
  if (url.includes("myworkdayjobs.com") || url.includes("workday.com")) return "workday"
  if (url.includes("indeed.com")) return "indeed"
  if (url.includes("glassdoor.com")) return "glassdoor"
  if (url.includes("ziprecruiter.com")) return "ziprecruiter"
  if (url.includes("angel.co") || url.includes("wellfound.com")) return "angellist"
  return "other"
}

function emitJobContext(): void {
  try {
    const company = extractCompanyName()
    const title = extractJobTitle()
    const platform = detectPlatform()
    const description = extractJobDescription()
    const logoUrl = extractCompanyLogo(company)
    
    chrome.runtime.sendMessage({
      action: "JOB_CONTEXT",
      company: company || "Unknown Company",
      title: title || "Job Application",
      platform,
      description,
      logoUrl
    }).catch(() => {})
  } catch {} // Ignore on non-job pages
}

// Emit context once the page fully loads
setTimeout(emitJobContext, 1500)

// Listen for messages from the popup/background
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "GET_JOB_CONTEXT") {
    try {
      const company = extractCompanyName()
      const title = extractJobTitle()
      const platform = detectPlatform()
      const description = extractJobDescription()
      const logoUrl = extractCompanyLogo(company)
      
      sendResponse({
        success: true,
        company: company || "",
        title: title || "",
        platform,
        description,
        logoUrl
      })
    } catch {
      sendResponse({ success: false })
    }
    return true
  }

  if (message.action === "START_AUTOFILL") {
    handleAutofill()
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true // async response
  }

  if (message.action === "START_AUTOFILL_ANIMATED") {
    handleAutofillAnimated(message.fillDelay || 300)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ success: false, error: err.message })
      )
    return true
  }

  if (message.action === "SCAN_FIELDS") {
    const fields = scrapeFormFields()
    sendResponse({ success: true, fields, count: fields.length })
    return true
  }

  if (message.action === "UNDO_FILL") {
    const result = undoLastFill()
    sendResponse({ success: true, restored: result.restored })
    return true
  }

  if (message.action === "SCRAPE_JOB_INFO") {
    const jobInfo = {
      title: extractJobTitle(),
      company: extractCompanyName(),
      description: extractJobDescription() || "",
      url: window.location.href
    }
    sendResponse({ success: true, jobInfo })
    return true
  }

  if (message.action === "SCRAPE_JOB_LINKS") {
    const links = scrapeJobLinks(message.maxLinks || 10)
    sendResponse({ success: true, links })
    return true
  }

  // Ghost Highlighting: temporarily highlight a field on the page
  if (message.action === "GHOST_HIGHLIGHT") {
    try {
      const el = document.querySelector(message.selector) as HTMLElement
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" })
        const origOutline = el.style.outline
        const origBoxShadow = el.style.boxShadow
        const origTransition = el.style.transition
        el.style.transition = "all 0.3s ease"
        el.style.outline = "2px solid #ef4444"
        el.style.boxShadow = "0 0 20px rgba(239, 68, 68, 0.4), 0 0 40px rgba(239, 68, 68, 0.15)"
        setTimeout(() => {
          el.style.transition = "all 0.5s ease"
          el.style.outline = origOutline
          el.style.boxShadow = origBoxShadow
          setTimeout(() => { el.style.transition = origTransition }, 500)
        }, 2000)
        sendResponse({ success: true })
      } else {
        sendResponse({ success: false })
      }
    } catch {
      sendResponse({ success: false })
    }
    return true
  }

  // Update a field value from the Side Panel (user edited a checklist item)
  if (message.action === "UPDATE_FIELD") {
    try {
      const el = document.querySelector(message.selector) as HTMLElement
      if (el) {
        const tagName = el.tagName.toLowerCase()
        if (tagName === "input" || tagName === "textarea") {
          const nativeSetter = Object.getOwnPropertyDescriptor(
            tagName === "textarea" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype,
            "value"
          )?.set
          if (nativeSetter) nativeSetter.call(el, message.value)
          else (el as HTMLInputElement).value = message.value
          el.dispatchEvent(new Event("input", { bubbles: true }))
          el.dispatchEvent(new Event("change", { bubbles: true }))
        } else if (tagName === "select") {
          (el as HTMLSelectElement).value = message.value
          el.dispatchEvent(new Event("change", { bubbles: true }))
        } else if (el.getAttribute("contenteditable") === "true") {
          el.innerHTML = message.value
          el.dispatchEvent(new Event("input", { bubbles: true }))
        }
        sendResponse({ success: true })
      } else {
        sendResponse({ success: false, error: "Element not found" })
      }
    } catch (err: any) {
      sendResponse({ success: false, error: err.message })
    }
    return true
  }

  // Attach resume PDF to a file input using DataTransfer API
  if (message.action === "ATTACH_RESUME") {
    handleResumeAttachment()
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ success: false, error: err.message }))
    return true
  }

  // Click the Submit / Apply button on the page
  if (message.action === "CLICK_SUBMIT") {
    try {
      const result = findAndClickSubmitButton()
      sendResponse(result)
    } catch (err: any) {
      sendResponse({ success: false, error: err.message })
    }
    return true
  }
})

/**
 * Searches for and clicks the Submit / Apply / Send Application button on the page.
 * Returns info about what it found and whether it clicked successfully.
 */
function findAndClickSubmitButton(): { success: boolean, buttonText?: string, error?: string } {
  const allButtons = Array.from(document.querySelectorAll(
    "button, a.button, a.btn, input[type='submit'], input[type='button'], [role='button'], .btn"
  )) as HTMLElement[]

  // Keywords that indicate a final submit action (ordered by priority)
  const submitKeywords = [
    "submit application", "submit my application", "send application",
    "apply now", "apply for this job", "apply for job", "submit",
    "apply", "send", "confirm application", "complete application",
    "finish application", "done", "review and submit", "review & submit"
  ]

  // First pass: try exact or close matches on visible, enabled buttons
  for (const kw of submitKeywords) {
    for (const btn of allButtons) {
      const text = (btn.textContent || btn.getAttribute("value") || "").toLowerCase().trim()
      const ariaLabel = (btn.getAttribute("aria-label") || "").toLowerCase()

      const matches = text === kw || text.startsWith(kw) || text.endsWith(kw) || ariaLabel.includes(kw)

      if (matches) {
        const isVisible = btn.offsetWidth > 0 || btn.offsetHeight > 0
        const isDisabled = btn.hasAttribute("disabled") || btn.getAttribute("aria-disabled") === "true"

        if (isVisible && !isDisabled) {
          console.log(`[AI Job Autofill] Clicking submit button: "${text}"`)

          // Scroll into view first
          btn.scrollIntoView({ behavior: "smooth", block: "center" })

          // Highlight before clicking
          const origBorder = btn.style.border
          btn.style.border = "3px solid #22c55e"
          btn.style.boxShadow = "0 0 20px rgba(34, 197, 94, 0.5)"

          // Click after a brief visible delay
          setTimeout(() => {
            btn.click()
            btn.style.border = origBorder
            btn.style.boxShadow = ""
          }, 600)

          return { success: true, buttonText: text }
        }
      }
    }
  }

  // Second pass: look for any input[type=submit] as a fallback
  const submitInputs = Array.from(document.querySelectorAll("input[type='submit']")) as HTMLInputElement[]
  for (const input of submitInputs) {
    const isVisible = input.offsetWidth > 0 || input.offsetHeight > 0
    if (isVisible && !input.disabled) {
      console.log(`[AI Job Autofill] Clicking submit input: "${input.value}"`)
      input.scrollIntoView({ behavior: "smooth", block: "center" })
      setTimeout(() => input.click(), 600)
      return { success: true, buttonText: input.value }
    }
  }

  // Third pass: check for form.submit()
  const forms = Array.from(document.querySelectorAll("form"))
  if (forms.length === 1) {
    console.log("[AI Job Autofill] No submit button found, attempting form.submit()")
    setTimeout(() => forms[0].submit(), 600)
    return { success: true, buttonText: "Form Submit (fallback)" }
  }

  return { success: false, error: "Could not find a Submit or Apply button on this page. You may need to click it manually." }
}

/**
 * Finds all file inputs on the page and attaches the stored resume PDF.
 * Uses the DataTransfer API to programmatically set files on input[type=file].
 */
async function handleResumeAttachment(): Promise<{ success: boolean, attached: number, error?: string }> {
  try {
    // Get the stored PDF via background (content scripts can't use chrome.storage directly in some setups)
    const response = await chrome.runtime.sendMessage({ action: "GET_RESUME_PDF" })
    if (!response?.success || !response.pdfBase64) {
      return { success: false, attached: 0, error: "No resume PDF stored. Upload your resume in Settings." }
    }

    // Reconstruct the File object from base64
    const binary = atob(response.pdfBase64)
    const uint8 = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      uint8[i] = binary.charCodeAt(i)
    }
    const blob = new Blob([uint8], { type: "application/pdf" })
    const file = new File([blob], response.pdfName || "resume.pdf", { type: "application/pdf" })

    // Find all file inputs that could accept a resume
    const fileInputs = Array.from(document.querySelectorAll('input[type="file"]')) as HTMLInputElement[]
    let attached = 0

    for (const input of fileInputs) {
      // Check if it accepts PDFs or has no accept restriction
      const accept = input.getAttribute("accept") || ""
      const acceptsPdf = !accept || accept.includes(".pdf") || accept.includes("application/pdf") || accept.includes("*")

      if (acceptsPdf && !input.disabled) {
        try {
          const dataTransfer = new DataTransfer()
          dataTransfer.items.add(file)
          input.files = dataTransfer.files
          input.dispatchEvent(new Event("change", { bubbles: true }))
          input.dispatchEvent(new Event("input", { bubbles: true }))
          attached++

          // Emit a field filled event for the checklist
          chrome.runtime.sendMessage({
            action: "FIELD_FILLED",
            label: "Resume Upload",
            value: response.pdfName || "resume.pdf",
            selector: "",
            source: "resume"
          }).catch(() => {})

          console.log("[AI Job Autofill] Attached resume PDF to file input")
        } catch (err) {
          console.warn("[AI Job Autofill] Could not attach PDF to input:", err)
        }
      }
    }

    return { success: attached > 0, attached }
  } catch (err: any) {
    return { success: false, attached: 0, error: err.message }
  }
}

async function handleWorkdayPreflight(resume: any) {
  if (!window.location.href.includes("myworkdayjobs") && !window.location.href.includes("workday")) return;
  
  const clickAdd = async (ariaContains: string, targetCount: number) => {
    if (targetCount <= 0) return;
    const buttons = Array.from(document.querySelectorAll("button"));
    const addBtn = buttons.find(b => {
      const text = (b.textContent || "").toLowerCase().trim();
      const aria = (b.getAttribute("aria-label") || "").toLowerCase().trim();
      return (text === "add" && aria.includes(ariaContains)) || (text.includes("add") && text.includes(ariaContains));
    });
    
    if (!addBtn) return;
    
    console.log(`[AI Job Autofill] Preflight: Spawning ${targetCount} blocks for ${ariaContains}`);
    for (let i = 0; i < targetCount; i++) {
      addBtn.scrollIntoView({ behavior: "smooth", block: "center" });
      addBtn.click();
      await new Promise(resolve => setTimeout(resolve, 800)); // Wait for DOM animations
    }
  };

  try {
    const expCount = Array.isArray(resume?.workExperience) ? resume.workExperience.length : 0;
    const eduCount = Array.isArray(resume?.education) ? resume.education.length : 0;
    const certCount = Array.isArray(resume?.certifications) ? resume.certifications.length : 0;

    await clickAdd("experience", expCount);
    await clickAdd("education", eduCount);
    await clickAdd("certification", certCount);
    await clickAdd("language", Array.isArray(resume?.languages) ? resume.languages.length : 0);
  } catch (e) {
    console.warn("Preflight error", e);
  }
}

/**
 * Main autofill flow:
 * 1. Preflight orchestrator (spawn dynamic SPA fields)
 * 2. Scrape form fields from the page
 * 3. Send fields to background for AI processing
 * 4. Fill fields with AI-mapped values
 */
async function handleAutofill(): Promise<{
  success: boolean
  fieldsCount?: number
  matchScore?: number | null
  missingSkills?: string[]
  error?: string
}> {
  try {
    // Step 1: Preflight
    try {
      const resumeRes = await chrome.runtime.sendMessage({ action: "GET_RESUME_JSON" });
      if (resumeRes?.success && resumeRes.resume) {
        await handleWorkdayPreflight(resumeRes.resume);
      }
    } catch {}

    // Step 2: Scrape the form fields
    const formFields = scrapeFormFields()

    if (formFields.length === 0) {
      return {
        success: false,
        error: "No fillable form fields detected on this page"
      }
    }

    console.log(`[AI Job Autofill] Found ${formFields.length} fields`)

    // Try to extract job description from the page
    const jobDescription = extractJobDescription()

    // Step 2: Send to background for AI processing
    const response = await chrome.runtime.sendMessage({
      action: "AI_FILL_REQUEST",
      formFields,
      jobDescription
    })

    if (!response?.success) {
      return {
        success: false,
        error: response?.error || "AI processing failed"
      }
    }

    // Step 3: Fill the fields
    const aiMapping: AiFieldMapping = {
      mappings: response.mappings.mappings || response.mappings,
      confidence: response.mappings.confidence || 0.5,
      matchScore: response.mappings.matchScore ?? null,
      missingSkills: response.mappings.missingSkills || [],
      notes: response.mappings.notes || ""
    }

    const result = fillFormFields(aiMapping)

    console.log(
      `[AI Job Autofill] Filled ${result.filled} fields, skipped ${result.skipped}`
    )

    if (result.errors.length > 0) {
      console.warn("[AI Job Autofill] Errors:", result.errors)
    }

    return {
      success: true,
      fieldsCount: result.filled,
      matchScore: aiMapping.matchScore,
      missingSkills: aiMapping.missingSkills
    }
  } catch (err: any) {
    console.error("[AI Job Autofill] Error:", err)
    return {
      success: false,
      error: err.message || "Unknown error during autofill"
    }
  }
}

/**
 * Animated autofill flow (for The Orchestrator).
 * Same as handleAutofill but fills fields one-at-a-time with a visual delay.
 */
async function handleAutofillAnimated(fillDelay: number): Promise<{
  success: boolean
  filledCount?: number
  clickedNext?: boolean
  isFinalPage?: boolean
  error?: string
}> {
  try {
    // Preflight orchestrator
    try {
      const resumeRes = await chrome.runtime.sendMessage({ action: "GET_RESUME_JSON" });
      if (resumeRes?.success && resumeRes.resume) {
        await handleWorkdayPreflight(resumeRes.resume);
      }
    } catch {}

    const formFields = scrapeFormFields()
    if (formFields.length === 0) {
      return { success: false, error: "No fillable form fields detected on this page" }
    }

    const jobDescription = extractJobDescription()

    const response = await chrome.runtime.sendMessage({
      action: "AI_FILL_REQUEST",
      formFields,
      jobDescription
    })

    if (!response?.success) {
      return { success: false, error: response?.error || "AI processing failed" }
    }

    const aiMapping: AiFieldMapping = {
      mappings: response.mappings.mappings || response.mappings,
      confidence: response.mappings.confidence || 0.5,
      matchScore: response.mappings.matchScore ?? null,
      missingSkills: response.mappings.missingSkills || [],
      notes: response.mappings.notes || ""
    }

    // Use the animated fill — fields appear one by one
    const result = await fillFormFieldsAnimated(aiMapping, fillDelay)

    console.log(
      `[AI Job Autofill] Animated fill: ${result.filled} fields, skipped ${result.skipped}`
    )
    
    // Attempt to automatically click "Next" or "Continue" if not on the final "Submit" page
    const nextResult = findAndClickNextButton()

    return { 
      success: true, 
      filledCount: result.filled,
      clickedNext: nextResult.clickedNext,
      isFinalPage: nextResult.isFinalPage
    }
  } catch (err: any) {
    return { success: false, error: err.message || "Unknown error during animated autofill" }
  }
}

/**
 * Attempts to extract the job title from the page.
 */
function extractJobTitle(): string {
  const selectors = [
    'h1[class*="job-title"]', 'h1[class*="jobTitle"]', 'h1[class*="job_title"]',
    'h1[class*="posting-title"]', '[data-testid*="job-title"]',
    '.job-title', '.posting-headline h1', '.top-card-layout__title',
    'h1.app-title', 'h1'
  ]

  for (const selector of selectors) {
    const el = document.querySelector(selector)
    if (el) {
      const text = el.textContent?.trim()
      if (text && text.length > 2 && text.length < 200) return text
    }
  }

  // Fallback: use page title
  const pageTitle = document.title.split("|")[0].split("-")[0].trim()
  return pageTitle || ""
}

/**
 * Attempts to extract the company name from the page.
 */
function extractCompanyName(): string {
  const selectors = [
    '[class*="company-name"]', '[class*="companyName"]', '[class*="company_name"]',
    '[data-testid*="company"]', '.posting-categories .sort-by-time',
    '.top-card-layout__second-subline a', '.employer-name',
    'a[class*="company"]', '[class*="employer"]'
  ]

  for (const selector of selectors) {
    const el = document.querySelector(selector)
    if (el) {
      const text = el.textContent?.trim()
      if (text && text.length > 1 && text.length < 100) return text
    }
  }

  return ""
}

/**
 * Attempts to extract the company logo from the page or falls back to Clearbit/Google.
 */
function extractCompanyLogo(companyName: string): string | undefined {
  // 1. Try to find an explicit logo image on the page
  const selectors = [
    'img[class*="company-logo"]', 'img[class*="employer-logo"]',
    'img[alt*="logo"]', '.top-card-layout__entity-image', 
    '[data-testid="company-logo"]'
  ]
  
  for (const selector of selectors) {
    const img = document.querySelector(selector) as HTMLImageElement
    if (img && img.src && !img.src.includes('data:image')) {
      return img.src
    }
  }

  // 2. Fallback to Google Favicon API using the detected company name
  if (companyName && companyName !== "Unknown Company") {
    // Basic heuristic: guess the domain name
    const domain = companyName.toLowerCase().replace(/[^a-z0-9]/g, "") + ".com"
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`
  }

  return undefined
}


/**
 * Attempts to extract a job description from the page.
 * Looks for common patterns used by job boards.
 */
function extractJobDescription(): string | undefined {
  // Common selectors for job descriptions
  const selectors = [
    '[class*="job-description"]',
    '[class*="jobDescription"]',
    '[class*="job_description"]',
    '[id*="job-description"]',
    '[id*="jobDescription"]',
    '[data-testid*="job-description"]',
    ".job-details",
    ".posting-description",
    ".job-posting-description",
    'article[class*="job"]',
    '[class*="description-content"]'
  ]

  for (const selector of selectors) {
    const el = document.querySelector(selector)
    if (el) {
      const text = el.textContent?.trim()
      if (text && text.length > 50) {
        // Limit to first 3000 chars to not blow up the API call
        return text.slice(0, 3000)
      }
    }
  }

  return undefined
}

/**
 * Searches the page for a "Next", "Continue", or "Save and Continue" button and clicks it.
 * But FIRST checks if there is a "Submit", "Apply", or "Done" button — if so, it stops
 * and returns isFinalPage: true so the user can manually review.
 */
function findAndClickNextButton(): { clickedNext: boolean, isFinalPage: boolean } {
  const allButtons = Array.from(document.querySelectorAll("button, a.button, input[type='submit'], input[type='button'], .btn, [role='button']")) as HTMLElement[]
  
  // 1. Check for FINAL buttons (Submit, Apply, Done, Review)
  const finalKeywords = ["submit", "apply", "done", "review application", "send application"]
  
  for (const btn of allButtons) {
    const text = (btn.textContent || btn.getAttribute("value") || "").toLowerCase().trim()
    if (finalKeywords.some(kw => text === kw || text.includes(` ${kw} `) || text.startsWith(`${kw} `) || text.endsWith(` ${kw}`))) {
      // If we see a submit button, we assume we are on the final page or ready for manual review.
      // Do not auto-click it!
      console.log("[AI Job Autofill] Found final submit/apply button. Stopping auto-next for manual review.", btn)
      return { clickedNext: false, isFinalPage: true }
    }
  }

  // 2. Check for NEXT buttons (Next, Continue, Save and Continue)
  const nextKeywords = ["next", "continue", "save and continue", "next step"]
  
  for (const btn of allButtons) {
    const text = (btn.textContent || btn.getAttribute("value") || "").toLowerCase().trim()
    
    // Strict exact or starts/ends with match to avoid clicking "Continue with Google" etc.
    const isNext = nextKeywords.some(kw => text === kw || text === `${kw} >` || text === `${kw} →`) || 
                   (text.includes("continue") && !text.includes("with") && !text.includes("google") && !text.includes("apple")) ||
                   (text.includes("next") && text.length < 15)
                   
    if (isNext) {
      // Check if button is disabled or hidden
      const isVisible = btn.offsetWidth > 0 || btn.offsetHeight > 0
      const isDisabled = btn.hasAttribute("disabled") || btn.getAttribute("aria-disabled") === "true" || btn.classList.contains("disabled")
      
      if (isVisible && !isDisabled) {
        console.log("[AI Job Autofill] Found 'Next' button, clicking it:", text)
        btn.click()
        return { clickedNext: true, isFinalPage: false }
      }
    }
  }

  return { clickedNext: false, isFinalPage: false }
}

// ============================================================
// MutationObserver for dynamic forms (multi-page applications)
// ============================================================

let observer: MutationObserver | null = null

function startObserving(): void {
  if (observer) return

  observer = new MutationObserver((mutations) => {
    let hasNewFields = false

    for (const mutation of mutations) {
      for (const node of Array.from(mutation.addedNodes)) {
        if (
          node instanceof HTMLElement &&
          (node.querySelector("input, textarea, select") ||
            node.tagName === "INPUT" ||
            node.tagName === "TEXTAREA" ||
            node.tagName === "SELECT")
        ) {
          hasNewFields = true
          break
        }
      }
      if (hasNewFields) break
    }

    if (hasNewFields) {
      console.log("[AI Job Autofill] New form fields detected on page")
      // Debounce — don't auto-fill, just notify that new fields are ready
    }
  })

  observer.observe(document.body, {
    childList: true,
    subtree: true
  })
}

// Start observing when the script loads
startObserving()

// ============================================================
// Native Submit Button Interceptor
// ============================================================

document.addEventListener("click", (e) => {
  const target = e.target as HTMLElement;
  const button = target.closest("button, input[type='submit'], a[role='button'], div[role='button']") as HTMLElement;
  if (!button) return;

  const btnText = (button.textContent || (button as HTMLInputElement).value || button.getAttribute("aria-label") || "").toLowerCase().trim();
  
  if (
    btnText === "submit" || 
    btnText === "submit application" || 
    btnText === "apply" || 
    btnText.includes("submit application")
  ) {
    // Fire and forget - lets the sidepanel know the user natively progressed the application form
    chrome.runtime.sendMessage({ action: "NATIVE_SUBMIT_DETECTED", url: window.location.href }).catch(() => {});
  }
}, true); // use capture phase to intercept before React kills the event event
