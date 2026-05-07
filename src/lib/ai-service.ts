// ============================================================
// AI Service — Routes all LLM calls through Supabase AI Proxy
// ============================================================

import type { ResumeData } from "./resume-schema"
import type { FormField } from "./dom-scraper"
import { supabase } from "./supabase"

// The AI Proxy Edge Function URL
const AI_PROXY_URL = `${process.env.PLASMO_PUBLIC_SUPABASE_URL}/functions/v1/ai-proxy`

/** Helper: gets the current session token for authenticated proxy calls */
async function getAuthToken(): Promise<string> {
  // First attempt: get existing session
  let { data: { session } } = await supabase.auth.getSession()
  
  // If no session, the MV3 service worker may have hibernated — try refreshing
  if (!session?.access_token) {
    const { data: refreshData } = await supabase.auth.refreshSession()
    session = refreshData.session
  }

  if (!session?.access_token) {
    throw new Error("Session expired. Please sign in again.")
  }
  return session.access_token
}

/** Helper: sends a request to the AI Proxy Edge Function */
export async function callAiProxy(messages: Array<{role: string, content: string}>, options?: {
  model?: string
  temperature?: number
  max_tokens?: number
  response_format?: { type: string }
  action?: string
}): Promise<any> {
  const token = await getAuthToken()

  const response = await fetch(AI_PROXY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      messages,
      model: options?.model || "gpt-4o",
      temperature: options?.temperature ?? 0.3,
      max_tokens: options?.max_tokens ?? 4096,
      response_format: options?.response_format,
      action: options?.action || "autofill",
    }),
  })

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({ error: "Unknown error" }))
    if (response.status === 401) {
      throw new Error("Session expired. Please sign in again.")
    }
    if (response.status === 403) {
      throw new Error(errBody.error || "No credits remaining. Upgrade to Pro!")
    }
    throw new Error(errBody.error || `AI Proxy error (${response.status})`)
  }

  return response.json()
}

const SYSTEM_PROMPT = `You are an expert job application assistant. You help fill out job application forms accurately using the candidate's resume data.

INSTRUCTIONS:
1. You will receive a list of form fields detected on a job application page and the candidate's resume data.
2. For each form field, determine the best value to fill based on the resume data.
3. Return a JSON object mapping each field's unique selector to the value it should be filled with.
4. For text areas asking subjective questions (like "Why do you want to work here?"), craft a professional, personalized answer using the candidate's experience and skills.
5. For dropdown/select fields, match the closest option from the available choices.
6. If a field cannot be determined from the resume, set its value to null.
7. For date fields, use the format specified by the field type (usually YYYY-MM-DD).
8. Be smart about field mapping — a field labeled "Full Name" should combine firstName and lastName.
9. If a job description is provided, evaluate how well the candidate's resume matches the role. Provide a matchScore (0-100) and list any key skills or qualifications from the job description that are missing from the resume.

RESPONSE FORMAT:
Return ONLY a valid JSON object with this structure:
{
  "mappings": {
    "field_selector_1": "value_to_fill",
    "field_selector_2": "value_to_fill"
  },
  "confidence": 0.85,
  "matchScore": 82,
  "missingSkills": ["GraphQL", "CI/CD"],
  "notes": "Any notes about fields that couldn't be filled"
}

For matchScore: 0 = no match, 100 = perfect match. Evaluate based on skills alignment, experience level, and qualifications.
If no job description is provided, set matchScore to null and missingSkills to an empty array.`

export interface AiFieldMapping {
  mappings: Record<string, string | null>
  confidence: number
  matchScore: number | null
  missingSkills: string[]
  notes: string
}

export async function callOpenAI(
  _apiKey: string, // Kept for backward compatibility, no longer used
  model: string,
  resume: ResumeData,
  formFields: FormField[],
  jobDescription?: string
): Promise<AiFieldMapping> {
  const userMessage = buildUserPrompt(resume, formFields, jobDescription)

  const data = await callAiProxy(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userMessage }
    ],
    { model, temperature: 0.3, max_tokens: 4096, response_format: { type: "json_object" }, action: "autofill" }
  )

  const content = data.choices?.[0]?.message?.content

  if (!content) {
    throw new Error("Empty response from AI")
  }

  try {
    return JSON.parse(content) as AiFieldMapping
  } catch {
    throw new Error("Failed to parse AI response as JSON")
  }
}

function buildUserPrompt(
  resume: ResumeData,
  formFields: FormField[],
  jobDescription?: string
): string {
  let prompt = `## Candidate Resume Data\n\`\`\`json\n${JSON.stringify(resume, null, 2)}\n\`\`\`\n\n`

  prompt += `## Form Fields to Fill\n\`\`\`json\n${JSON.stringify(
    formFields.map((f) => ({
      selector: f.selector,
      type: f.type,
      tagName: f.tagName,
      label: f.label,
      placeholder: f.placeholder,
      ariaLabel: f.ariaLabel,
      name: f.name,
      required: f.required,
      options: f.options
    })),
    null,
    2
  )}\n\`\`\`\n`

  if (jobDescription) {
    prompt += `\n## Job Description\n${jobDescription}\n`
    prompt += `\nNote: For open-ended questions, tailor the answers using both the resume and this job description.\n`
  }

  prompt += `\nPlease analyze each form field and return the JSON mapping of field selectors to values.`

  return prompt
}

// ============================================================
// AI "About Me" Generator
// ============================================================

const ABOUT_ME_PROMPT = `You are a hiring assistant helping a job candidate craft a personalized "About Me" statement.

INSTRUCTIONS:
1. Write a concise, human-sounding "About Me" paragraph (2-4 sentences max).
2. Align the response with the job description keywords and requirements.
3. Highlight the candidate's most relevant experience and measurable impact.
4. Avoid generic buzzwords like "passionate", "team player", "results-driven".
5. Make it sound natural, confident, and specific to THIS role.
6. If a company name is provided, subtly reference why the candidate is excited about that company.

RESPONSE FORMAT:
Return ONLY a valid JSON object:
{
  "aboutMe": "The generated About Me text",
  "shortVersion": "A 1-sentence version for tight character limits",
  "keyHighlights": ["Highlight 1", "Highlight 2", "Highlight 3"]
}`

export interface AboutMeResult {
  aboutMe: string
  shortVersion: string
  keyHighlights: string[]
}

export interface JobInfo {
  title: string
  company: string
  description: string
  url: string
}

export async function generateAboutMe(
  _apiKey: string,
  model: string,
  resume: ResumeData,
  jobInfo: JobInfo
): Promise<AboutMeResult> {
  const userMessage = `## Candidate Resume
\`\`\`json
${JSON.stringify({
    personal: resume.personal,
    summary: resume.summary,
    experience: resume.experience.slice(0, 3),
    skills: resume.skills,
    education: resume.education.slice(0, 2)
  }, null, 2)}
\`\`\`

## Target Job
- **Title:** ${jobInfo.title || "Not specified"}
- **Company:** ${jobInfo.company || "Not specified"}
- **Description:** ${jobInfo.description || "Not available"}

Generate a tailored "About Me" for this specific role.`

  const data = await callAiProxy(
    [
      { role: "system", content: ABOUT_ME_PROMPT },
      { role: "user", content: userMessage }
    ],
    { model, temperature: 0.7, max_tokens: 1024, response_format: { type: "json_object" }, action: "about_me" }
  )

  const content = data.choices?.[0]?.message?.content

  if (!content) {
    throw new Error("Empty response from AI")
  }

  try {
    return JSON.parse(content) as AboutMeResult
  } catch {
    throw new Error("Failed to parse AI response")
  }
}

// ============================================================
// AI Cover Letter / Professional Summary Generator
// ============================================================
// ============================================================

const COVER_LETTER_PROMPT = `You are a professional career coach helping a job candidate write a compelling cover letter / professional summary.

INSTRUCTIONS:
1. Write a professional, personalized cover letter (3-4 short paragraphs).
2. Opening paragraph: Express genuine interest in the specific role and company.
3. Body paragraphs: Connect the candidate's most relevant experience, skills, and achievements to the job requirements. Use specific numbers and outcomes where possible.
4. Closing paragraph: Express enthusiasm and readiness for next steps.
5. Avoid clichés like "I am writing to express my interest" or "I believe I would be a great fit".
6. Sound natural, confident, and specific — not generic or templated.
7. Also provide a 2-sentence professional summary that captures the candidate's value proposition.

RESPONSE FORMAT:
Return ONLY a valid JSON object:
{
  "coverLetter": "The full cover letter text (no greeting/sign-off, just body)",
  "professionalSummary": "2-sentence professional summary for tight spaces",
  "tone": "confident" | "enthusiastic" | "formal"
}`

export interface CoverLetterResult {
  coverLetter: string
  professionalSummary: string
  tone: string
}

export async function generateCoverLetter(
  _apiKey: string,
  model: string,
  resume: ResumeData,
  jobInfo: JobInfo
): Promise<CoverLetterResult> {
  const userMessage = `## Candidate Resume
\`\`\`json
${JSON.stringify({
    personal: resume.personal,
    summary: resume.summary,
    experience: resume.experience.slice(0, 3),
    skills: resume.skills,
    education: resume.education.slice(0, 2),
    projects: resume.projects?.slice(0, 2)
  }, null, 2)}
\`\`\`

## Target Job
- **Title:** ${jobInfo.title || "Not specified"}
- **Company:** ${jobInfo.company || "Not specified"}
- **Description:** ${jobInfo.description || "Not available"}

Generate a tailored cover letter and professional summary for this specific role.`

  const data = await callAiProxy(
    [
      { role: "system", content: COVER_LETTER_PROMPT },
      { role: "user", content: userMessage }
    ],
    { model, temperature: 0.7, max_tokens: 2048, response_format: { type: "json_object" }, action: "cover_letter" }
  )

  const content = data.choices?.[0]?.message?.content

  if (!content) {
    throw new Error("Empty response from AI")
  }

  try {
    return JSON.parse(content) as CoverLetterResult
  } catch {
    throw new Error("Failed to parse AI response")
  }
}

// ============================================================
// AI Interview Story Bank Generator
// ============================================================

const INTERVIEW_PREP_PROMPT = `You are an expert technical recruiter and interview coach.

INSTRUCTIONS:
1. Analyze the candidate's resume and the target job description.
2. Generate 3-5 highly likely interview questions the candidate might face for this specific role.
3. For each question, generate a comprehensive answer using the STAR method (Situation, Task, Action, Result) based STRICTLY on the candidate's actual resume experience. Do not invent experience they do not have.
4. Format the output as a valid JSON object containing an array of "questions".

RESPONSE FORMAT:
{
  "questions": [
    {
      "question": "Tell me about a time you...",
      "answer": "**Situation:** ... \\n**Task:** ... \\n**Action:** ... \\n**Result:** ..."
    }
  ]
}`

export interface InterviewQuestion {
  question: string
  answer: string
}

export async function generateInterviewPrep(
  _apiKey: string,
  model: string,
  resume: ResumeData,
  jobInfo: JobInfo
): Promise<InterviewQuestion[]> {
  const userMessage = `## Candidate Resume
\`\`\`json
${JSON.stringify({
    personal: resume.personal,
    summary: resume.summary,
    experience: resume.experience,
    skills: resume.skills,
    projects: resume.projects
  }, null, 2)}
\`\`\`

## Target Job
- **Title:** ${jobInfo.title || "Not specified"}
- **Company:** ${jobInfo.company || "Not specified"}
- **Description:** ${jobInfo.description || "Not available"}
`

  const data = await callAiProxy(
    [
      { role: "system", content: INTERVIEW_PREP_PROMPT },
      { role: "user", content: userMessage }
    ],
    { model, temperature: 0.7, max_tokens: 2048, response_format: { type: "json_object" }, action: "interview_prep" }
  )

  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error("Empty response from AI")

  try {
    const parsed = JSON.parse(content)
    return parsed.questions || []
  } catch {
    throw new Error("Failed to parse AI response")
  }
}

// ============================================================
// AI Follow-up Email Generator
// ============================================================

const FOLLOWUP_EMAIL_PROMPT = `You are a professional career coach drafting a follow-up email for a job candidate.

INSTRUCTIONS:
1. The candidate applied to a job approximately a week ago.
2. Draft a polite, concise, and enthusiastic follow-up email to the hiring manager or recruiting team.
3. Use the candidate's resume summary/skills to briefly reiterate why they are a strong fit for the specific role without restating the whole resume.
4. Keep the tone professional, confident, but not desperate.
5. Provide a Subject Line and the Email Body.
6. Format the output as a valid JSON object.

RESPONSE FORMAT:
{
  "subject": "Following up: [Job Title] Application - [Candidate Name]",
  "body": "Dear Hiring Team,\\n\\nI am writing to follow up on my application for the [Job Title] position...\\n\\nBest regards,\\n[Candidate Name]"
}`

export async function generateFollowupEmail(
  _apiKey: string,
  model: string,
  resume: ResumeData,
  jobTitle: string,
  companyName: string
): Promise<{ subject: string, body: string }> {
  // Extract skills safely from the Skills object schema
  const allSkills = [
    ...(resume.skills?.technical || []),
    ...(resume.skills?.tools || []),
    ...(resume.skills?.soft || [])
  ];
  const topSkills = allSkills.slice(0, 8).join(", ") || "Various professional skills";

  const userMessage = `## Candidate Details
- **Name:** ${resume.personal.firstName} ${resume.personal.lastName}
- **Overview:** ${resume.summary}
- **Top Skills:** ${topSkills}

## Application Details
- **Job Title:** ${jobTitle}
- **Company:** ${companyName}
`

  const data = await callAiProxy(
    [
      { role: "system", content: FOLLOWUP_EMAIL_PROMPT },
      { role: "user", content: userMessage }
    ],
    { model, temperature: 0.7, max_tokens: 1024, response_format: { type: "json_object" }, action: "followup_email" }
  )

  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error("Empty response from AI")

  try {
    return JSON.parse(content)
  } catch {
    throw new Error("Failed to parse AI response")
  }
}

// ============================================================
// AI Salary Negotiation Generator
// ============================================================

const SALARY_NEGOTIATION_PROMPT = `You are an expert tech recruiter and salary negotiation coach.
The user wants to prepare salary negotiation scripts for a specific job application.

INSTRUCTIONS:
1. Analyze the candidate's years of experience and top skills.
2. Analyze the target job title and company.
3. Identify 3 strong leverage points the candidate has based on their resume (e.g., specific niche skills, years of experience, leadership).
4. Generate 3 specific, tactical negotiation scripts they can copy-paste or read during a call:
   - "Initial Rate Expectation": How to confidently answer "What are your salary expectations?"
   - "Counter-Offer Response": How to professionally counter a lowball offer.
   - "Pivot to Benefits/Equity": How to pivot the negotiation to signing bonuses, remote work, or equity if base salary is inflexible.

RESPONSE FORMAT (Valid JSON ONLY):
{
  "leveragePoints": ["Point 1", "Point 2", "Point 3"],
  "scripts": [
    {
      "context": "Initial Expectation",
      "script": "Based on my understanding of the responsibilities and my background in X, I am targeting..."
    },
    ...
  ]
}`

export interface SalaryScript {
  context: string
  script: string
}

export interface SalaryNegotiationData {
  leveragePoints: string[]
  scripts: SalaryScript[]
}

export async function generateSalaryNegotiation(
  _apiKey: string,
  model: string,
  resume: ResumeData,
  jobTitle: string,
  companyName: string
): Promise<SalaryNegotiationData> {
  const allSkills = [
    ...(resume.skills?.technical || []),
    ...(resume.skills?.tools || []),
    ...(resume.skills?.soft || [])
  ];
  const topSkills = allSkills.slice(0, 8).join(", ") || "Various professional skills";

  // Calculate rough years of experience
  let yoe = "unknown";
  if (resume.experience && resume.experience.length > 0) {
    const startYear = parseInt(resume.experience[resume.experience.length - 1].startDate.substring(0, 4)) || new Date().getFullYear();
    const exp = new Date().getFullYear() - startYear;
    yoe = exp > 0 ? `${exp}+ years` : "entry-level";
  }

  const userMessage = `## Candidate Profile
- **Target Role:** ${jobTitle} at ${companyName}
- **Experience Level:** ${yoe}
- **Top Skills:** ${topSkills}
- **Current Salary:** ${resume.preferences?.currentSalary || "Not specified"}
- **Expected Salary:** ${resume.preferences?.expectedSalary || "Not specified"}
`

  const data = await callAiProxy(
    [
      { role: "system", content: SALARY_NEGOTIATION_PROMPT },
      { role: "user", content: userMessage }
    ],
    { model, temperature: 0.7, max_tokens: 1500, response_format: { type: "json_object" }, action: "salary_negotiation" }
  )

  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error("Empty response from AI")

  try {
    return JSON.parse(content) as SalaryNegotiationData
  } catch {
    throw new Error("Failed to parse AI response")
  }
}
