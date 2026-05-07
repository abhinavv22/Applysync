// ============================================================
// Autofill — fills form fields with AI-mapped values
// ============================================================

import type { AiFieldMapping } from "./ai-service"

// Snapshot of field values before the last fill, for undo support
let lastFillSnapshot: Map<string, string> = new Map()

/**
 * Emits an event back to the extension (Side Panel) to update the Checklist UI.
 */
function emitFieldFilled(el: HTMLElement, value: string, selector?: string): void {
  try {
    let label = "Form Field"
    if ((el as any).name) {
      label = (el as any).name
    } else if (el.id) {
      label = el.id
    } else if ((el as any).placeholder) {
      label = (el as any).placeholder
    }
    
    // Format the label (camelCase -> Title Case)
    label = label.replace(/[-_]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
    label = label.charAt(0).toUpperCase() + label.slice(1)
    
    if (label.length > 30 || label.length === 0) {
      label = "Detected Field"
    }

    chrome.runtime.sendMessage({
      action: "FIELD_FILLED",
      label,
      value,
      selector: selector || "",
      source: "ai"
    }).catch(() => {})
  } catch (e) {
    // Ignore errors sending to closed panel
  }
}

/**
 * Emits a warning event back to the extension for fields the AI couldn't fill.
 */
function emitFieldWarning(el: HTMLElement, selector: string): void {
  try {
    let label = "Form Field"
    if ((el as any).name) {
      label = (el as any).name
    } else if (el.id) {
      label = el.id
    } else if ((el as any).placeholder) {
      label = (el as any).placeholder
    }
    
    label = label.replace(/[-_]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
    label = label.charAt(0).toUpperCase() + label.slice(1)
    
    if (label.length > 30 || label.length === 0) {
      label = "Detected Field"
    }

    chrome.runtime.sendMessage({
      action: "FIELD_WARNING",
      label,
      selector
    }).catch(() => {})
  } catch (e) {}
}


/**
 * Takes AI field mappings and fills the corresponding DOM elements.
 * Handles React-controlled inputs by using native value setters.
 */
export function fillFormFields(
  mappings: AiFieldMapping,
  root: Document | ShadowRoot = document
): { filled: number; skipped: number; errors: string[] } {
  let filled = 0
  let skipped = 0
  const errors: string[] = []

  // Clear previous snapshot and start fresh
  lastFillSnapshot = new Map()

  for (const [selector, value] of Object.entries(mappings.mappings)) {
    if (value === null || value === undefined) {
      skipped++
      // Try to find the element to emit a precise warning
      const el = root.querySelector(selector) as HTMLElement || findInShadowDom(selector)
      if (el) emitFieldWarning(el, selector)
      continue
    }

    try {
      const element = root.querySelector(selector) as HTMLElement
      if (!element) {
        // Try in shadow DOMs
        const shadowEl = findInShadowDom(selector)
        if (shadowEl) {
          snapshotValue(selector, shadowEl)
          fillElement(shadowEl, value)
          filled++
          highlightField(shadowEl)
          emitFieldFilled(shadowEl, value, selector)
        } else {
          skipped++
        }
        continue
      }

      snapshotValue(selector, element)
      fillElement(element, value)
      filled++
      highlightField(element)
      emitFieldFilled(element, value, selector)
    } catch (err: any) {
      errors.push(`Failed to fill ${selector}: ${err.message}`)
    }
  }

  return { filled, skipped, errors }
}

/**
 * Captures the current value of a field before filling.
 */
function snapshotValue(selector: string, el: HTMLElement): void {
  const tagName = el.tagName.toLowerCase()
  if (tagName === "select" || tagName === "input" || tagName === "textarea") {
    lastFillSnapshot.set(selector, (el as HTMLInputElement).value || "")
  } else if (el.getAttribute("contenteditable") === "true") {
    lastFillSnapshot.set(selector, el.innerHTML || "")
  }
}

/**
 * Restores all fields to their pre-fill values.
 * Returns the number of fields restored.
 */
export function undoLastFill(
  root: Document | ShadowRoot = document
): { restored: number } {
  let restored = 0

  for (const [selector, originalValue] of lastFillSnapshot.entries()) {
    try {
      let element = root.querySelector(selector) as HTMLElement
      if (!element) {
        element = findInShadowDom(selector)!
      }
      if (!element) continue

      fillElement(element, originalValue)
      restored++
    } catch {
      // Best-effort restore
    }
  }

  lastFillSnapshot.clear()
  return { restored }
}

/**
 * Fills a single HTML element with a value, dispatching proper events.
 */
function fillElement(element: HTMLElement, value: string): void {
  const tagName = element.tagName.toLowerCase()

  if (tagName === "select") {
    fillSelect(element as HTMLSelectElement, value)
  } else if (
    tagName === "input" &&
    ((element as HTMLInputElement).type === "checkbox" ||
      (element as HTMLInputElement).type === "radio")
  ) {
    fillCheckboxRadio(element as HTMLInputElement, value)
  } else if (element.getAttribute("contenteditable") === "true") {
    fillContentEditable(element, value)
  } else {
    fillInput(element as HTMLInputElement | HTMLTextAreaElement, value)
  }
}

/**
 * Sets value on input/textarea using the native setter to bypass React controlled inputs.
 */
function fillInput(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  // Use native value setter to work with React controlled inputs
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  )?.set

  const nativeTextAreaValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value"
  )?.set

  const setter =
    el.tagName.toLowerCase() === "textarea"
      ? nativeTextAreaValueSetter
      : nativeInputValueSetter

  if (setter) {
    setter.call(el, value)
  } else {
    el.value = value
  }

  // Dispatch events in the correct order
  el.dispatchEvent(new Event("focus", { bubbles: true }))
  el.dispatchEvent(new Event("input", { bubbles: true }))
  el.dispatchEvent(new Event("change", { bubbles: true }))
  el.dispatchEvent(new Event("blur", { bubbles: true }))
}

/**
 * Fills a select dropdown by matching value or text.
 */
function fillSelect(selectEl: HTMLSelectElement, value: string | boolean): void {
  const lowerValue = String(value).toLowerCase()

  // Try exact value match
  for (const option of Array.from(selectEl.options)) {
    if (option.value.toLowerCase() === lowerValue) {
      selectEl.value = option.value
      selectEl.dispatchEvent(new Event("change", { bubbles: true }))
      return
    }
  }

  // Try text match
  for (const option of Array.from(selectEl.options)) {
    if (option.text.toLowerCase().trim() === lowerValue) {
      selectEl.value = option.value
      selectEl.dispatchEvent(new Event("change", { bubbles: true }))
      return
    }
  }

  // Try partial match
  for (const option of Array.from(selectEl.options)) {
    if (
      option.text.toLowerCase().includes(lowerValue) ||
      lowerValue.includes(option.text.toLowerCase().trim())
    ) {
      selectEl.value = option.value
      selectEl.dispatchEvent(new Event("change", { bubbles: true }))
      return
    }
  }
}

/**
 * Handles checkbox and radio inputs.
 */
function fillCheckboxRadio(el: HTMLInputElement, value: string | boolean): void {
  const strValue = String(value);
  const shouldCheck =
    strValue.toLowerCase() === "true" ||
    strValue === "1" ||
    strValue.toLowerCase() === "yes" ||
    strValue.toLowerCase() === el.value.toLowerCase()

  if (el.checked !== shouldCheck) {
    el.click()
  }
}

/**
 * Fills a contenteditable element.
 */
function fillContentEditable(el: HTMLElement, value: string): void {
  el.focus()
  el.innerHTML = value
  el.dispatchEvent(new Event("input", { bubbles: true }))
  el.dispatchEvent(new Event("change", { bubbles: true }))
}

/**
 * Briefly highlights a filled field for visual feedback.
 */
function highlightField(el: HTMLElement): void {
  const originalBorder = el.style.border
  const originalTransition = el.style.transition
  const originalBoxShadow = el.style.boxShadow

  el.style.transition = "all 0.3s ease"
  el.style.border = "2px solid #6366f1"
  el.style.boxShadow = "0 0 10px rgba(99, 102, 241, 0.3)"

  setTimeout(() => {
    el.style.transition = "all 0.5s ease"
    el.style.border = originalBorder
    el.style.boxShadow = originalBoxShadow
    setTimeout(() => {
      el.style.transition = originalTransition
    }, 500)
  }, 1500)
}

/**
 * Searches for an element inside shadow DOMs.
 */
function findInShadowDom(selector: string): HTMLElement | null {
  const allElements = document.querySelectorAll("*")
  for (const el of Array.from(allElements)) {
    if (el.shadowRoot) {
      const found = el.shadowRoot.querySelector(selector) as HTMLElement
      if (found) return found
    }
  }
  return null
}

// ---- Animated Fill (Step-by-Step) ----

/**
 * Like fillFormFields, but fills each field one-at-a-time with a delay
 * so the user can visually see each field being filled sequentially.
 * Used by The Orchestrator for a more engaging experience.
 *
 * @param mappings - AI-generated field mappings
 * @param delayMs - Delay in ms between filling each field (default: 300)
 * @param root - Document root
 */
export async function fillFormFieldsAnimated(
  mappings: AiFieldMapping,
  delayMs = 300,
  root: Document | ShadowRoot = document
): Promise<{ filled: number; skipped: number; errors: string[] }> {
  let filled = 0
  let skipped = 0
  const errors: string[] = []

  lastFillSnapshot = new Map()

  for (const [selector, value] of Object.entries(mappings.mappings)) {
    if (value === null || value === undefined) {
      skipped++
      continue
    }

    try {
      let element = root.querySelector(selector) as HTMLElement
      if (!element) {
        element = findInShadowDom(selector)!
      }
      if (!element) {
        skipped++
        continue
      }

      // Scroll element into view before filling
      element.scrollIntoView({ behavior: "smooth", block: "center" })

      // Small pre-delay so user sees the scroll
      await sleep(150)

      snapshotValue(selector, element)
      fillElement(element, value)
      filled++
      highlightField(element)
      emitFieldFilled(element, value, selector)

      // Wait between fields for the step-by-step effect
      await sleep(delayMs)
    } catch (err: any) {
      errors.push(`Failed to fill ${selector}: ${err.message}`)
    }
  }

  return { filled, skipped, errors }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

