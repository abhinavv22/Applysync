// ============================================================
// Resume Data Schema — the core data model for master resume
// ============================================================

export interface PersonalInfo {
  firstName: string
  lastName: string
  email: string
  phone: string
  phoneCountryCode?: string
  dob?: string
  age?: string
  location: string
  city?: string
  state?: string
  country?: string
  zipCode?: string
}

export interface SocialLinks {
  linkedin?: string
  github?: string
  twitter?: string
  portfolio?: string
  website?: string
  other?: Array<{ label: string; url: string }>
}

export interface Experience {
  id: string
  company: string
  title: string
  location?: string
  startDate: string
  endDate: string
  isCurrent: boolean
  description: string
  highlights: string[]
}

export interface Education {
  id: string
  institution: string
  degree: string
  field: string
  location?: string
  startDate: string
  endDate: string
  gpa?: string
  highlights: string[]
}

export interface Certification {
  id: string
  name: string
  issuer: string
  date: string
  expiryDate?: string
  url?: string
}

export interface Project {
  id: string
  name: string
  description: string
  technologies: string[]
  url?: string
  startDate?: string
  endDate?: string
}

export interface Skills {
  technical: string[]
  soft: string[]
  languages: string[]
  tools: string[]
}

export interface JobPreferences {
  currentSalary?: string
  expectedSalary?: string
  salaryCurrency?: string
  noticePeriod?: string
  willingToRelocate: boolean
  relocationDestinations?: string
  workAuthorization?: string
  sponsorshipRequired: boolean
}

export interface ResumeData {
  personal: PersonalInfo
  socialLinks: SocialLinks
  summary: string
  experience: Experience[]
  education: Education[]
  skills: Skills
  certifications: Certification[]
  projects: Project[]
  preferences?: JobPreferences
  customFields?: Record<string, string>
}

export interface JobSearchPreferences {
  role: string
  location: string
  remote: boolean
  experienceLevel: string
}

export interface AppSettings {
  openaiModel: string
  autoFillEnabled: boolean
  showNotifications: boolean
  darkMode: boolean
  jobSearchPreferences?: JobSearchPreferences
}

// ============================================================
// Default empty resume for when user first opens the extension
// ============================================================

export const DEFAULT_RESUME: ResumeData = {
  personal: {
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    phoneCountryCode: "",
    dob: "",
    age: "",
    location: "",
    city: "",
    state: "",
    country: "",
    zipCode: ""
  },
  socialLinks: {
    linkedin: "",
    github: "",
    twitter: "",
    portfolio: "",
    website: "",
    other: []
  },
  summary: "",
  experience: [],
  education: [],
  skills: {
    technical: [],
    soft: [],
    languages: [],
    tools: []
  },
  certifications: [],
  projects: [],
  preferences: {
    currentSalary: "",
    expectedSalary: "",
    salaryCurrency: "USD",
    noticePeriod: "",
    willingToRelocate: true,
    relocationDestinations: "",
    workAuthorization: "",
    sponsorshipRequired: false,
  },
  customFields: {}
}

export const DEFAULT_SETTINGS: AppSettings = {
  openaiModel: "gpt-4o",
  autoFillEnabled: true,
  showNotifications: true,
  darkMode: true,
  jobSearchPreferences: {
    role: "",
    location: "",
    remote: true,
    experienceLevel: "Mid Senior"
  }
}

// Helper to generate a unique ID
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}
