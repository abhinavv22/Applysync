# Phase 4 — AI Integration (OpenAI)

> **Status:** ✅ Complete  
> **Goal:** Use OpenAI's GPT models to intelligently map resume data to detected form fields.

---

## What Was Done

### 1. AI Service (`src/lib/ai-service.ts`)

#### API Configuration
- **Endpoint:** `https://api.openai.com/v1/chat/completions`
- **Default model:** `gpt-4o` (user-configurable)
- **Temperature:** `0.3` (low randomness for accurate form filling)
- **Max tokens:** `4096`
- **Response format:** `json_object` (forced JSON mode)

#### System Prompt Behavior
The AI is instructed to:
1. Analyze each form field's metadata (label, type, placeholder, nearby text)
2. Match it against the candidate's resume data
3. Return a JSON mapping of `{ selector → value }`
4. For subjective fields (e.g., "Why do you want to work here?"), craft personalized answers using the candidate's experience
5. For `<select>` dropdowns, match the closest available option
6. Set `null` for fields that can't be determined
7. Smart field mapping — e.g., "Full Name" combines `firstName` + `lastName`

#### Response Format
```json
{
  "mappings": {
    "#first-name": "John",
    "#email": "john@example.com",
    "select[name=\"country\"]": "US",
    "#cover-letter": null
  },
  "confidence": 0.85,
  "notes": "Could not determine answer for 'desired salary'"
}
```

#### Error Handling
| HTTP Status | Error Message |
|-------------|--------------|
| 401 | "Invalid OpenAI API key. Please check your settings." |
| 429 | "Rate limit exceeded. Please try again in a moment." |
| Other | Raw error body from API |
| Empty response | "Empty response from OpenAI" |
| Invalid JSON | "Failed to parse AI response as JSON" |

---

### 2. PDF Resume Parser (`src/lib/pdf-parser.ts`)

Enables users to upload a PDF resume and have AI automatically structure the data.

#### Two-Step Process

**Step 1: PDF Text Extraction**
- Uses `pdfjs-dist` library
- Dynamically imported to avoid service worker bundle issues
- Extracts text from all pages
- Concatenates with page breaks

**Step 2: AI Structuring**
- Sends raw text to OpenAI with a parsing-specific system prompt
- AI returns structured JSON matching the `ResumeData` schema
- Merged with `DEFAULT_RESUME` to ensure all fields exist
- Low temperature (`0.1`) for accuracy

---

### 3. Background Service Worker (`src/background.ts`)

Routes messages between the popup, content script, and AI service.

#### Message Handlers

| Action | Flow |
|--------|------|
| `GET_RESUME` | Returns stored resume data |
| `GET_SETTINGS` | Returns stored settings |
| `AI_FILL_REQUEST` | Runs the AI pipeline (see below) |

#### AI Fill Request Pipeline
```
1. Load resume + settings from storage
2. Validate resume has data (firstName check)
3. Check user credits (if logged in)
4. Get API key from settings
5. Call OpenAI via callOpenAI()
6. Deduct credit on success
7. Return mappings to content script
```

---

## Supported AI Models
| Model | Label | Notes |
|-------|-------|-------|
| `gpt-4o` | GPT-4o | Best accuracy (recommended, default) |
| `gpt-4o-mini` | GPT-4o Mini | Faster & cheaper |
| `gpt-4-turbo` | GPT-4 Turbo | High accuracy, larger context window |
| `gpt-3.5-turbo` | GPT-3.5 Turbo | Most affordable option |

---

## Key Files
| File | Purpose |
|------|---------|
| `src/lib/ai-service.ts` | OpenAI API client, prompt construction, response parsing |
| `src/lib/pdf-parser.ts` | PDF text extraction + AI resume structuring |
| `src/background.ts` | Service worker, message routing, AI coordination |
