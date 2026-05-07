// ============================================================
// DOM Scraper — extracts form field metadata from the page
// ============================================================

export interface FormField {
  selector: string
  tagName: string
  type: string
  name: string
  id: string
  label: string
  placeholder: string
  ariaLabel: string
  required: boolean
  options?: string[] // for <select> elements
  maxLength?: number
  pattern?: string
  value?: string     // current value if any
  nearbyText?: string
}

let fieldCounter = 0

/**
 * Scans the DOM for all fillable form fields and extracts their metadata.
 * This metadata is sent to the AI to determine what values to fill.
 */
export function scrapeFormFields(root: Document | ShadowRoot = document): FormField[] {
  const fields: FormField[] = []
  const selectors = [
    "input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='reset']):not([type='image'])",
    "textarea",
    "select",
    "[contenteditable='true']"
  ]

  const elements = root.querySelectorAll(selectors.join(", "))

  elements.forEach((el) => {
    const htmlEl = el as HTMLElement

    // Skip invisible/disabled elements
    if (isHidden(htmlEl) || (htmlEl as HTMLInputElement).disabled) return

    const field = extractFieldMetadata(htmlEl)
    if (field) {
      fields.push(field)
    }
  })

  // Also check shadow DOMs
  const allElements = root.querySelectorAll("*")
  allElements.forEach((el) => {
    if (el.shadowRoot) {
      fields.push(...scrapeFormFields(el.shadowRoot))
    }
  })

  return fields
}

function extractFieldMetadata(el: HTMLElement): FormField | null {
  const tagName = el.tagName.toLowerCase()
  const inputEl = el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

  // Generate a unique, reliable selector
  const selector = generateSelector(el)

  const field: FormField = {
    selector,
    tagName,
    type: (el as HTMLInputElement).type || tagName,
    name: inputEl.name || "",
    id: el.id || "",
    label: findLabel(el),
    placeholder: (el as HTMLInputElement).placeholder || "",
    ariaLabel: el.getAttribute("aria-label") || "",
    required:
      (el as HTMLInputElement).required ||
      el.getAttribute("aria-required") === "true",
    value: inputEl.value || ""
  }

  // Get select options
  if (tagName === "select") {
    const selectEl = el as HTMLSelectElement
    field.options = Array.from(selectEl.options).map(
      (opt) => `${opt.value}|${opt.text.trim()}`
    )
  }

  // Get additional attributes
  if ((el as HTMLInputElement).maxLength > 0) {
    field.maxLength = (el as HTMLInputElement).maxLength
  }

  if ((el as HTMLInputElement).pattern) {
    field.pattern = (el as HTMLInputElement).pattern
  }

  // Get nearby text context for better AI understanding
  field.nearbyText = getNearbyText(el)

  return field
}

/**
 * Finds the label text associated with this form element.
 * Tries multiple strategies in order of reliability.
 */
function findLabel(el: HTMLElement): string {
  // 1. Explicit <label for="id">
  if (el.id) {
    const label = document.querySelector(`label[for="${el.id}"]`)
    if (label) return label.textContent?.trim() || ""
  }

  // 2. Wrapping <label>
  const parentLabel = el.closest("label")
  if (parentLabel) {
    // Get text content excluding the input itself
    const clone = parentLabel.cloneNode(true) as HTMLElement
    clone.querySelectorAll("input, textarea, select").forEach((c) => c.remove())
    const text = clone.textContent?.trim()
    if (text) return text
  }

  // 3. aria-labelledby
  const labelledBy = el.getAttribute("aria-labelledby")
  if (labelledBy) {
    const labelEl = document.getElementById(labelledBy)
    if (labelEl) return labelEl.textContent?.trim() || ""
  }

  // 4. aria-label
  const ariaLabel = el.getAttribute("aria-label")
  if (ariaLabel) return ariaLabel

  // 5. title attribute
  const title = el.getAttribute("title")
  if (title) return title

  // 6. Look for preceding text sibling or label-like element
  const prev = el.previousElementSibling
  if (
    prev &&
    (prev.tagName === "LABEL" ||
      prev.tagName === "SPAN" ||
      prev.tagName === "P" ||
      prev.tagName === "DIV")
  ) {
    const text = prev.textContent?.trim()
    if (text && text.length < 100) return text
  }

  // 7. Parent's preceding sibling
  const parentPrev = el.parentElement?.previousElementSibling
  if (parentPrev) {
    const text = parentPrev.textContent?.trim()
    if (text && text.length < 100) return text
  }

  return ""
}

/**
 * Gets nearby text context for better AI understanding.
 */
function getNearbyText(el: HTMLElement): string {
  const parts: string[] = []

  // Get text from parent container (limited depth)
  let parent = el.parentElement
  let depth = 0
  while (parent && depth < 3) {
    const directText = getDirectTextContent(parent)
    if (directText && directText.length < 200) {
      parts.push(directText)
    }
    parent = parent.parentElement
    depth++
  }

  return parts.join(" | ").slice(0, 300)
}

function getDirectTextContent(el: HTMLElement): string {
  let text = ""
  el.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent?.trim() + " "
    }
  })
  return text.trim()
}

/**
 * Generates a unique CSS selector for the element.
 * Prefers id > name > deep CSS path.
 */
function generateSelector(el: HTMLElement): string {
  // Best: use ID
  if (el.id) {
    return `#${CSS.escape(el.id)}`
  }

  // Second: use name attribute
  const name = (el as HTMLInputElement).name
  if (name) {
    const tagName = el.tagName.toLowerCase()
    const byName = document.querySelectorAll(`${tagName}[name="${CSS.escape(name)}"]`)
    if (byName.length === 1) {
      return `${tagName}[name="${name}"]`
    }
  }

  // Last resort: generate a data attribute and add it
  fieldCounter++
  const uniqueAttr = `data-ajf-${fieldCounter}`
  el.setAttribute(uniqueAttr, "1")
  return `[${uniqueAttr}="1"]`
}

/**
 * Checks if an element is hidden/invisible.
 */
function isHidden(el: HTMLElement): boolean {
  if (el.offsetParent === null && el.style.position !== "fixed") return true
  const style = window.getComputedStyle(el)
  if (style.display === "none" || style.visibility === "hidden") return true
  if (parseFloat(style.opacity) === 0) return true
  return false
}
