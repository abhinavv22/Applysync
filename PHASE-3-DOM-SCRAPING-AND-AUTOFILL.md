# Phase 3 — DOM Scraping & Autofill Engine

> **Status:** ✅ Complete  
> **Goal:** Build the core engine that detects form fields on job application pages and fills them with AI-mapped values.

---

## What Was Done

### 1. DOM Scraper (`src/lib/dom-scraper.ts`)

Scans any web page for fillable form elements and extracts rich metadata for the AI to understand what each field expects.

#### How It Works

1. **Query selectors** find all `<input>`, `<textarea>`, `<select>`, and `[contenteditable]` elements
2. **Filters out** hidden, disabled, and non-user-facing elements (submit/reset/image buttons)
3. **Extracts metadata** per field:

| Property | Source |
|----------|--------|
| `selector` | Generated unique CSS selector (ID → name → data-attribute fallback) |
| `tagName` | HTML element type |
| `type` | Input type (text, email, tel, etc.) |
| `label` | Found via 7-strategy label detection (see below) |
| `placeholder` | Placeholder attribute |
| `ariaLabel` | ARIA label |
| `name` / `id` | HTML attributes |
| `required` | Required attribute or `aria-required` |
| `options` | For `<select>` — all option `value|text` pairs |
| `maxLength` / `pattern` | Validation constraints |
| `nearbyText` | Contextual text from parent elements (up to 3 levels) |

#### Label Detection Strategy (7 attempts, in priority order)
1. `<label for="id">` — explicit label association
2. Wrapping `<label>` — parent label element
3. `aria-labelledby` — ARIA references
4. `aria-label` — direct ARIA label
5. `title` attribute
6. Previous sibling text (label, span, p, div)
7. Parent's previous sibling text

#### Shadow DOM Support
- Recursively searches inside Shadow DOM boundaries
- Enables scraping custom web components used by modern ATS platforms

---

### 2. Autofill Engine (`src/lib/autofill.ts`)

Takes AI-generated field mappings and fills the actual DOM elements.

#### Fill Strategies by Element Type

| Element Type | Strategy |
|-------------|----------|
| `<input>` / `<textarea>` | Uses **native value setter** to bypass React's controlled input system |
| `<select>` | 3-tier matching: exact value → text match → partial/fuzzy match |
| Checkbox / Radio | Smart boolean parsing (`"true"`, `"1"`, `"yes"`, or matching value) |
| `contenteditable` | Sets `innerHTML` and dispatches events |

#### React Compatibility
The autofill uses `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set` to directly set values on React-controlled inputs. This bypasses React's synthetic event system and ensures the framework detects the change.

#### Event Dispatching
For each filled field, dispatches in order:
```
focus → input → change → blur
```
This ensures form validation, state management, and framework updates all trigger correctly.

#### Visual Feedback
Filled fields receive a temporary purple highlight:
- Border: `2px solid #6366f1` (brand indigo)
- Box shadow: `0 0 10px rgba(99, 102, 241, 0.3)`
- Duration: 1.5 seconds, then smoothly fades back

---

### 3. Content Script Bridge (`src/contents/autofill-bridge.ts`)

The content script acts as the **bridge** between the extension (popup/background) and the actual web page DOM.

#### Message Handlers

| Action | What It Does |
|--------|-------------|
| `START_AUTOFILL` | Runs the full scrape → AI → fill pipeline |
| `SCAN_FIELDS` | Just scans and returns field metadata (for preview) |

#### Full Autofill Flow
```
1. scrapeFormFields()          → Detect all form fields on the page
2. extractJobDescription()     → Try to find job description text
3. Send AI_FILL_REQUEST        → To background service worker
4. Receive AI mappings         → Field selector → value pairs
5. fillFormFields(mappings)    → Fill DOM elements + highlight
```

#### Job Description Extraction
Attempts to find job descriptions using common CSS selectors:
- `[class*="job-description"]`, `[class*="jobDescription"]`
- `.job-details`, `.posting-description`
- `article[class*="job"]`, `[data-testid*="job-description"]`
- Limits to first 3000 characters

#### Dynamic Form Detection (MutationObserver)
- Watches for dynamically added form fields (SPA job boards)
- Detects when new `<input>`, `<textarea>`, or `<select>` elements appear
- Currently logs detection; ready for future auto-re-scan

---

## Key Files
| File | Purpose |
|------|---------|
| `src/lib/dom-scraper.ts` | DOM scanning & field metadata extraction |
| `src/lib/autofill.ts` | Field filling with React compatibility |
| `src/contents/autofill-bridge.ts` | Content script orchestrating the autofill flow |
