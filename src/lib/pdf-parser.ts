// ============================================================
// PDF Parser — extracts text from PDF resumes using pdfjs-dist
// and uses OpenAI to structure the data
// ============================================================

import type { ResumeData } from "./resume-schema"
import { DEFAULT_RESUME } from "./resume-schema"
import { callAiProxy } from "./ai-service"

// We dynamically import pdfjs to avoid bundle issues in service workers
let pdfjsLib: any = null

async function getPdfJs() {
  if (!pdfjsLib) {
    pdfjsLib = await import("pdfjs-dist")
    // Use the bundled worker
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString()
  }
  return pdfjsLib
}

/**
 * Extracts text content from a PDF file.
 */
export async function extractTextFromPdf(file: File): Promise<string> {
  const pdfjs = await getPdfJs()
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise

  const textParts: string[] = []

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const textContent = await page.getTextContent()
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(" ")
    textParts.push(pageText)
  }

  return textParts.join("\n\n")
}

/**
 * Sends extracted PDF text to the AI to structure it into ResumeData.
 */
export async function structureResumeWithAI(
  rawText: string,
  apiKey: string,
  model: string = "gpt-4o"
): Promise<ResumeData> {
  const systemPrompt = `You are a resume parser. Given raw text extracted from a PDF resume, structure it into a clean JSON format.

Return ONLY valid JSON matching this exact structure:
{
  "personal": {
    "firstName": "", "lastName": "", "email": "", "phone": "",
    "location": "", "city": "", "state": "", "country": "", "zipCode": ""
  },
  "socialLinks": {
    "linkedin": "", "github": "", "twitter": "",
    "portfolio": "", "website": "",
    "other": [{ "label": "", "url": "" }]
  },
  "summary": "",
  "experience": [{
    "id": "unique-id", "company": "", "title": "", "location": "",
    "startDate": "YYYY-MM", "endDate": "YYYY-MM or Present",
    "isCurrent": false, "description": "", "highlights": [""]
  }],
  "education": [{
    "id": "unique-id", "institution": "", "degree": "", "field": "",
    "location": "", "startDate": "YYYY-MM", "endDate": "YYYY-MM",
    "gpa": "", "highlights": [""]
  }],
  "skills": {
    "technical": [""], "soft": [""], "languages": [""], "tools": [""]
  },
  "certifications": [{
    "id": "unique-id", "name": "", "issuer": "", "date": ""
  }],
  "projects": [{
    "id": "unique-id", "name": "", "description": "",
    "technologies": [""], "url": ""
  }]
}

Rules:
- Extract ALL information from the resume text
- Generate unique IDs for array items (use format "item-1", "item-2", etc.)
- If information is not found, use empty strings or empty arrays
- Detect and properly categorize URLs (LinkedIn, GitHub, portfolio, etc.)
- Parse dates into YYYY-MM format where possible`

  const data = await callAiProxy(
    [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: `Parse this resume text into structured JSON:\n\n${rawText}`
      }
    ],
    {
      model,
      max_tokens: 4096,
      response_format: { type: "json_object" },
      action: "parse_resume"
    }
  )

  const content = data.choices?.[0]?.message?.content

  if (!content) {
    throw new Error("Empty response from AI")
  }

  try {
    const parsed = JSON.parse(content) as ResumeData
    return { ...DEFAULT_RESUME, ...parsed }
  } catch {
    throw new Error("Failed to parse AI response into resume format")
  }
}
