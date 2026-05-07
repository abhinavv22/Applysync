// ============================================================
// Orchestrator — Batch Auto-Apply Engine
// Phase 7: The Hybrid "Semi-Auto" Strategy
// Opens multiple tabs, fills forms, pauses before submit.
// ============================================================

// ---- Types ----

export type TabStatus = "queued" | "filling" | "filled" | "error"

export interface OrchestratorTab {
  id: number                 // Chrome tab ID
  url: string                // Job application URL
  platform: Platform         // Detected platform (linkedin, workday, etc.)
  jobTitle?: string          // Scraped job title
  status: TabStatus
  filledCount?: number       // Number of fields filled
  error?: string
}

export interface OrchestratorState {
  active: boolean
  tabs: OrchestratorTab[]
  startedAt: number
  completedCount: number
  totalCount: number
}

export type Platform =
  | "linkedin"
  | "greenhouse"
  | "lever"
  | "workday"
  | "indeed"
  | "unknown"

// Platform detection + icon data
export const PLATFORM_INFO: Record<Platform, { label: string; color: string; icon: string }> = {
  linkedin:    { label: "LinkedIn",    color: "#0A66C2", icon: "in" },
  greenhouse:  { label: "Greenhouse",  color: "#3AB549", icon: "G" },
  lever:       { label: "Lever",       color: "#6B4FBB", icon: "L" },
  workday:     { label: "Workday",     color: "#005CB9", icon: "W" },
  indeed:      { label: "Indeed",      color: "#2164F3", icon: "I" },
  unknown:     { label: "Other",       color: "#6B7280", icon: "?" }
}

// ---- Platform Detection ----

export function detectPlatform(url: string): Platform {
  if (url.includes("linkedin.com"))       return "linkedin"
  if (url.includes("greenhouse.io"))      return "greenhouse"
  if (url.includes("lever.co"))           return "lever"
  if (url.includes("myworkdayjobs.com"))  return "workday"
  if (url.includes("indeed.com"))         return "indeed"
  return "unknown"
}

// ---- Job Link Scraping Selectors (per platform) ----

const LINKEDIN_JOB_SELECTORS = [
  ".job-card-container__link",
  ".jobs-search-results__list-item a[href*='/jobs/view/']",
  "a[data-control-name='job_list_link']",
  ".job-card-list__title a",
  "a[href*='/jobs/view/']"
]

const INDEED_JOB_SELECTORS = [
  "a.jcs-JobTitle",                       // Indeed's main job title links
  ".jobTitle a",                           // Alternative job title selector
  "a[data-jk]",                            // Indeed links with job key attribute
  ".resultContent a[href*='/rc/clk/']",    // Indeed click-through links
  ".job_seen_beacon a.jcs-JobTitle",       // Seen job beacons
  "a[href*='/viewjob']",                   // Indeed view job links
  ".tapItem a[href*='indeed.com']",        // Mobile/responsive indeed links
  "td.resultContent a",                    // Table layout results
  "h2.jobTitle a"                          // H2 job title links
]

const WORKDAY_JOB_SELECTORS = [
  "a[data-automation-id='jobTitle']",      // Workday job title links
  "a[href*='/job/']",                       // Workday job detail URLs
  ".css-19uc56f a",                         // Common Workday class
  "a[href*='myworkdayjobs.com'][href*='/job/']"
]

const GENERIC_JOB_SELECTORS = [
  "a[href*='/jobs/']",
  "a[href*='/apply/']",
  "a[href*='/posting/']",
  "a[href*='/position/']",
  "a[href*='/career']",
  "a[href*='/vacancy']"
]

/**
 * Scrapes job links from the current page DOM.
 * This runs in the content script context.
 */
export function scrapeJobLinks(maxLinks = 10): { url: string; title: string; platform: Platform }[] {
  const seen = new Set<string>()
  const results: { url: string; title: string; platform: Platform }[] = []

  const currentUrl = window.location.href
  const platform = detectPlatform(currentUrl)

  // Build selector list: platform-specific first, then generic as fallback
  let selectors: string[] = []
  if (platform === "linkedin") selectors = [...LINKEDIN_JOB_SELECTORS]
  else if (platform === "indeed") selectors = [...INDEED_JOB_SELECTORS]
  else if (platform === "workday") selectors = [...WORKDAY_JOB_SELECTORS]
  
  // Always add generic selectors as fallback
  selectors = [...selectors, ...GENERIC_JOB_SELECTORS]

  for (const selector of selectors) {
    if (results.length >= maxLinks) break
    const anchors = document.querySelectorAll<HTMLAnchorElement>(selector)
    for (const a of anchors) {
      if (results.length >= maxLinks) break
      const href = a.href
      if (!href || seen.has(href) || href === "#") continue
      // Skip non-job links (pagination, filters, etc.)
      if (href.includes("/filter") || href.includes("/search?") || href.includes("signin")) continue
      seen.add(href)

      const title = a.textContent?.trim()
        || a.getAttribute("aria-label")
        || "Untitled Position"

      results.push({
        url: href,
        title: title.substring(0, 120),
        platform: detectPlatform(href)
      })
    }
  }

  return results
}

// ---- Orchestrator State (stored in background) ----

let orchestratorState: OrchestratorState = {
  active: false,
  tabs: [],
  startedAt: 0,
  completedCount: 0,
  totalCount: 0
}

export function getOrchestratorState(): OrchestratorState {
  return { ...orchestratorState }
}

export function resetOrchestrator(): void {
  orchestratorState = {
    active: false,
    tabs: [],
    startedAt: 0,
    completedCount: 0,
    totalCount: 0
  }
}

/**
 * Main Orchestrator entry point.
 * Opens background tabs for each job URL, triggers autofill on each,
 * and tracks status. Does NOT click submit — user reviews manually.
 *
 * @param jobLinks - Array of { url, title, platform } from scrapeJobLinks()
 * @param fillDelay - Delay in ms between filling each field (for step-by-step animation)
 */
export async function startOrchestrator(
  jobLinks: { url: string; title: string; platform: Platform }[],
  fillDelay = 300
): Promise<void> {
  if (orchestratorState.active) {
    throw new Error("Orchestrator is already running.")
  }

  orchestratorState = {
    active: true,
    tabs: [],
    startedAt: Date.now(),
    completedCount: 0,
    totalCount: jobLinks.length
  }

  // Open all tabs first (in background)
  for (const job of jobLinks) {
    try {
      const tab = await chrome.tabs.create({ url: job.url, active: false })
      orchestratorState.tabs.push({
        id: tab.id!,
        url: job.url,
        platform: job.platform,
        jobTitle: job.title,
        status: "queued"
      })
    } catch (e) {
      orchestratorState.tabs.push({
        id: -1,
        url: job.url,
        platform: job.platform,
        jobTitle: job.title,
        status: "error",
        error: "Failed to open tab"
      })
    }
  }

  // Process tabs sequentially — one at a time to avoid rate limits
  for (const orchestratorTab of orchestratorState.tabs) {
    if (orchestratorTab.status === "error") continue
    orchestratorTab.status = "filling"

    try {
      // Wait for page to load
      await waitForTabLoad(orchestratorTab.id)

      let hasMorePages = true
      let pageCount = 0
      const MAX_PAGES = 10

      orchestratorTab.filledCount = 0

      while (hasMorePages && pageCount < MAX_PAGES && orchestratorTab.status !== "error") {
        pageCount++
        
        // Small delay to let dynamic content render
        await sleep(1500)

        // Trigger the autofill on this tab with step-by-step animation
        const result = await chrome.tabs.sendMessage(orchestratorTab.id, {
          action: "START_AUTOFILL_ANIMATED",
          fillDelay // pass the delay for step-by-step filling
        })

        if (result?.success) {
          orchestratorTab.filledCount += (result.filledCount || 0)
          
          if (result.clickedNext && !result.isFinalPage) {
            console.log(`[Orchestrator] Tab ${orchestratorTab.id} auto-clicked Next. Waiting for next page...`)
            await sleep(3500) // Give SPA time to render next steps
            hasMorePages = true // loop again
          } else {
            hasMorePages = false
            orchestratorTab.status = "filled"
            orchestratorState.completedCount++
          }
        } else {
          orchestratorTab.status = "error"
          orchestratorTab.error = result?.error || "Fill failed"
          hasMorePages = false
        }
      }

      // If we hit the max pages without erroring, just mark it as filled to move on
      if (pageCount >= MAX_PAGES && orchestratorTab.status !== "error" && orchestratorTab.status !== "filled") {
        orchestratorTab.status = "filled"
        orchestratorState.completedCount++
      }

    } catch (err: any) {
      orchestratorTab.status = "error"
      orchestratorTab.error = err.message || "Tab communication failed"
    }
  }

  orchestratorState.active = false
}

// ---- Helpers ----

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function waitForTabLoad(tabId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener)
      resolve() // resolve anyway after timeout
    }, 15000)

    const listener = (
      updatedTabId: number,
      changeInfo: chrome.tabs.TabChangeInfo
    ) => {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        clearTimeout(timeout)
        chrome.tabs.onUpdated.removeListener(listener)
        resolve()
      }
    }
    chrome.tabs.onUpdated.addListener(listener)
  })
}
