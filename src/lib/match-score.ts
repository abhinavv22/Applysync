// ============================================================
// Match Score Engine — compares resume keywords vs. JD
// ============================================================

import type { ResumeData } from "./resume-schema"

export interface MatchResult {
  score: number // 0–100
  matchedKeywords: string[]
  missingKeywords: string[]
}

/**
 * Computes a keyword-overlap match score between a resume and a job description.
 * Uses a lightweight TF-IDF-like approach without requiring an LLM call.
 */
export function computeMatchScore(
  resume: ResumeData,
  jobDescription: string
): MatchResult {
  if (!jobDescription || jobDescription.trim().length < 20) {
    return { score: 0, matchedKeywords: [], missingKeywords: [] }
  }

  // 1. Extract keywords from the job description
  const jdKeywords = extractKeywords(jobDescription)

  // 2. Build the resume keyword pool
  const resumePool = buildResumePool(resume)

  // 3. Compare
  const matched: string[] = []
  const missing: string[] = []

  for (const keyword of jdKeywords) {
    if (resumePool.has(keyword.toLowerCase())) {
      matched.push(keyword)
    } else {
      missing.push(keyword)
    }
  }

  // 4. Calculate score
  const total = jdKeywords.length
  const score = total > 0 ? Math.round((matched.length / total) * 100) : 0

  return {
    score: Math.min(score, 100),
    matchedKeywords: [...new Set(matched)].slice(0, 15),
    missingKeywords: [...new Set(missing)].slice(0, 10)
  }
}

// ---- Helpers ----

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for",
  "of", "with", "by", "from", "as", "is", "was", "are", "were", "been",
  "be", "have", "has", "had", "do", "does", "did", "will", "would",
  "could", "should", "may", "might", "shall", "can", "need", "must",
  "we", "you", "your", "our", "their", "them", "they", "it", "its",
  "this", "that", "these", "those", "not", "no", "also", "very",
  "just", "about", "above", "after", "all", "any", "each", "every",
  "if", "into", "more", "most", "much", "such", "than", "then",
  "too", "up", "out", "so", "what", "which", "who", "when", "where",
  "how", "why", "able", "across", "well", "within", "work", "working",
  "role", "team", "experience", "years", "strong", "including", "etc",
  "looking", "join", "company", "position", "opportunity", "hiring",
  
  // ATS & corporate jargon
  "requirements", "requirement", "knowledge", "background", "proficiency",
  "proficient", "skills", "skill", "qualifications", "qualification",
  "candidate", "candidates", "apply", "applying", "application",
  "bonus", "plus", "preferred", "minimum", "maximum", "business",
  "environment", "understanding", "ability", "excellent", "good",
  "great", "outstanding", "fast", "paced", "related", "field",
  "equivalent", "degree", "bachelors", "masters", "phd", "required",
  "responsibilities", "responsible", "duty", "duties", "day", "daily",
  "description", "job", "career", "benefits", "salary", "compensation",
  "support", "management", "manage", "manager", "develop", "development",
  "developer", "engineer", "engineering", "build", "building", "create",
  "creating", "design", "designing", "implement", "implementing",
  "test", "testing", "maintain", "maintaining", "help", "helping",
  "process", "processes", "system", "systems", "application", "applications",
  "software", "hardware", "technology", "technologies", "technical",
  "non-technical", "solutions", "solution", "product", "products",
  "service", "services", "customer", "customers", "client", "clients",
  "user", "users", "stakeholder", "stakeholders", "partner", "partners",
  "vendor", "vendors", "third", "party", "parties", "internal", "external",
  "remote", "onsite", "hybrid", "office", "home", "flexible", "hours"
])

/** Extracts meaningful keywords/phrases from a job description */
function extractKeywords(text: string): string[] {
  // Normalize
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9\s\-\.\/\+\#]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  const words = normalized.split(" ")
  const keywords: string[] = []

  // Single meaningful words (3+ chars, not stop words)
  for (const word of words) {
    if (word.length >= 3 && !STOP_WORDS.has(word)) {
      keywords.push(word)
    }
  }

  // Also detect common multi-word tech terms
  const multiWordPatterns = [
    "machine learning", "deep learning", "data science", "data engineering",
    "full stack", "front end", "back end", "ci cd", "ci/cd",
    "project management", "product management", "user experience",
    "natural language processing", "computer vision", "cloud computing",
    "agile methodology", "scrum master", "devops engineer",
    "react native", "node js", "node.js", "next js", "next.js",
    "vue js", "vue.js", "ruby on rails", "spring boot",
    "amazon web services", "google cloud", "microsoft azure",
    "rest api", "graphql api", "sql server", "no sql", "nosql"
  ]

  const lowerText = text.toLowerCase()
  for (const pattern of multiWordPatterns) {
    if (lowerText.includes(pattern)) {
      keywords.push(pattern)
    }
  }

  // Deduplicate
  return [...new Set(keywords)]
}

/** Builds a Set of all keywords present in the user's resume */
function buildResumePool(resume: ResumeData): Set<string> {
  const pool = new Set<string>()

  const addText = (text: string) => {
    if (!text) return
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9\s\-\.\/\+\#]/g, " ")
      .split(/\s+/)
    for (const w of words) {
      if (w.length >= 2) pool.add(w)
    }
  }

  // Personal
  addText(resume.personal.location || "")
  addText(resume.personal.city || "")
  addText(resume.personal.state || "")

  // Summary
  addText(resume.summary)

  // Skills
  for (const s of resume.skills.technical) addText(s)
  for (const s of resume.skills.soft) addText(s)
  for (const s of resume.skills.languages) addText(s)
  for (const s of resume.skills.tools) addText(s)

  // Experience
  for (const exp of resume.experience) {
    addText(exp.title)
    addText(exp.company)
    addText(exp.description)
    for (const h of exp.highlights) addText(h)
  }

  // Education
  for (const edu of resume.education) {
    addText(edu.degree)
    addText(edu.field)
    addText(edu.institution)
  }

  // Certifications
  for (const cert of (resume.certifications || [])) {
    addText(cert.name)
    addText(cert.issuer)
  }

  // Projects
  for (const proj of (resume.projects || [])) {
    addText(proj.name)
    addText(proj.description)
    for (const t of proj.technologies) addText(t)
  }

  return pool
}
