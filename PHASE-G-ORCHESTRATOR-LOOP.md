# Phase G: The Orchestrator Execution Loop

> **Status:** ⏳ Pending  
> **Priority:** HIGH — This is the "killer feature" that justifies Pro subscriptions.  
> **Depends On:** Phase F (AI-Tailored Answers must work before batch-applying)

---

## 🎯 Goal
Implement the **Staggered Execution Loop** that opens scraped job links in background tabs, auto-fills each one, and **stops before Submit** so the user retains full control.

---

## Gap Analysis (Vision vs. Current)

| Vision Feature | Current State | Gap |
|---------------|--------------|-----|
| "Start Orchestrator" opens background tabs | ✅ UI button exists | ❌ No execution logic behind it yet |
| Staggered tab opening (3 at a time) | ❌ Not implemented | Need a queue manager in `background.ts` |
| Auto-fill injection into each tab | ✅ `autofill-bridge.ts` works on active tab | ❌ Must trigger it programmatically on background tabs |
| Stop before Submit (Safety Guard) | ✅ Submit handler exists | Need to ensure it does NOT auto-submit in Orchestrator mode |
| Queue cycling (close → open next) | ❌ Not implemented | Need `chrome.tabs.onRemoved` listener to advance the queue |
| Side Panel progress tracking | ❌ Not implemented | Need a progress bar: "3/10 jobs filled" |

---

## Implementation Plan

### Step 1: Job Queue Manager
**File:** `src/lib/orchestrator.ts` [MODIFY]
- Implement `OrchestratorQueue` class:
  ```
  interface OrchestratorJob {
    url: string
    title: string
    status: "queued" | "filling" | "ready" | "submitted" | "failed"
    tabId?: number
  }
  ```
- `startOrchestrator(jobs: OrchestratorJob[])` → Opens the first 3 jobs as tabs.
- `onTabClosed(tabId)` → Marks job as submitted, opens next queued job.

### Step 2: Background Tab Orchestration
**File:** `src/background.ts` [MODIFY]
- Listen for `START_ORCHESTRATOR` message from Side Panel.
- Create tabs with `chrome.tabs.create({ url, active: false })`.
- After tab loads (`chrome.tabs.onUpdated` with `status === "complete"`), send `START_AUTOFILL` message to that tab.
- Listen for `chrome.tabs.onRemoved` to advance the queue.

### Step 3: Safety Guard (No Auto-Submit)
**File:** `src/contents/autofill-bridge.ts` [MODIFY]
- Add a `mode: "orchestrator" | "manual"` flag to the `START_AUTOFILL` message.
- In orchestrator mode, skip the `CLICK_SUBMIT` step entirely.
- Scroll the page to the Submit button area and highlight it with a pulsing glow.

### Step 4: Side Panel Progress UI
**File:** `src/sidepanel.tsx` [MODIFY]
- When Orchestrator is running, show a progress tracker:
  ```
  🟢 Job 1: Amazon SDE — Ready for Review
  🔵 Job 2: Google PM — Filling...
  ⚪ Job 3: Meta FE — Queued
  ```
- Add a "Pause Orchestrator" button.

---

## Verification
- [ ] Clicking "Start Orchestrator" opens 3 background tabs from scraped job links.
- [ ] Each tab is auto-filled without user interaction.
- [ ] No tab auto-submits; the Submit button glows for manual review.
- [ ] Closing a filled tab triggers the next queued job to open.
- [ ] Side Panel shows live progress (e.g., "3/10 complete").
- [ ] Pro-only gate: Free users see an "Upgrade" prompt instead.
