import React, { useEffect, useState, useCallback } from "react"

import "~/style.css"

import type {
  ResumeData,
  Experience,
  Education,
  Certification,
  Project,
  AppSettings
} from "~/lib/resume-schema"
import {
  DEFAULT_RESUME,
  DEFAULT_SETTINGS,
  generateId
} from "~/lib/resume-schema"
import { saveResume, getResume, saveSettings, getSettings } from "~/lib/storage"
import { extractTextFromPdf, structureResumeWithAI } from "~/lib/pdf-parser"
import { getUsageStats, getSession, signOut, getApplicationHistory, getUserProfile, claimReferral, getUser } from "~/lib/auth"
import type { UsageStats, ApplicationRecord } from "~/lib/auth"
import { supabase } from "~/lib/supabase"

// ============================================================
// Options Page — Profile Management, Settings, PDF Upload
// ============================================================

type TabId = "profile" | "jobs" | "settings" | "upload" | "stats" | "upgrade" | "refer"

function Options() {
  const [activeTab, setActiveTab] = useState<TabId>("profile")
  const [resume, setResume] = useState<ResumeData>(DEFAULT_RESUME)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<{ message: string, type: "success" | "error" } | null>(null)

  useEffect(() => {
    // 1. Initial Data Load
    // The original loadData function handles initial loading state,
    // so we'll keep calling it for resume and settings.
    loadData()
    
    // 2. Auth State Check (assuming getSession and onAuthStateChange are defined elsewhere or will be added)
    // Placeholder for auth logic if needed, as it's not fully provided in the snippet context.
    // For now, commenting out to avoid undefined references.
    /*
    getSession().then((session) => {
      setAuth({ user: session?.user || null, loading: false })
      if (!session?.user && activeTab !== "profile" && activeTab !== "settings") {
        setActiveTab("profile")
      }
    })

    const { data: { subscription } } = onAuthStateChange((_event, session) => {
      setAuth({ user: session?.user || null, loading: false })
      if (!session?.user && activeTab !== "profile" && activeTab !== "settings") {
        setActiveTab("profile")
      }
    })
    */

    // 3. Listen for tab switch commands from side panel
    const handleMessage = (msg: any) => {
      if (msg.action === "OPEN_UPGRADE_TAB") {
        setActiveTab("upgrade")
      }
    }
    chrome.runtime.onMessage.addListener(handleMessage)

    return () => {
      // subscription.unsubscribe() // Uncomment if auth logic is fully implemented
      chrome.runtime.onMessage.removeListener(handleMessage)
    }
  }, [activeTab])

  async function loadData() {
    setLoading(true)
    const [r, s] = await Promise.all([getResume(), getSettings()])
    setResume(r)
    setSettings(s)
    setLoading(false)
  }

  const handleSaveResume = useCallback(async () => {
    await saveResume(resume)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }, [resume])

  const handleSaveSettings = useCallback(async () => {
    await saveSettings(settings)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }, [settings])

  const updateResume = useCallback(
    (path: string, value: any) => {
      setResume((prev) => {
        const keys = path.split(".")
        const updated = JSON.parse(JSON.stringify(prev))
        let obj = updated
        for (let i = 0; i < keys.length - 1; i++) {
          obj = obj[keys[i]]
        }
        obj[keys[keys.length - 1]] = value
        return updated
      })
    },
    []
  )

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-950 flex items-center justify-center">
        <div className="text-white/50 text-lg animate-pulse">Loading...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-surface-950 text-white">
      {/* Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-surface-950/80 border-b border-white/5">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-surface-900 border border-brand-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-brand-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <path d="M9 15l2 2 4-4" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-bold">ApplySync</h1>
              <p className="text-xs text-white/40">Profile & Settings</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {saved && (
              <span className="badge-success animate-fade-in">✓ Saved</span>
            )}
            {activeTab !== "stats" && activeTab !== "upgrade" && (
              <button
                onClick={activeTab === "settings" ? handleSaveSettings : handleSaveResume}
                className="btn-primary text-sm">
                Save Changes
              </button>
            )}
            <button
              onClick={async () => {
                await signOut()
                window.location.reload()
              }}
              className="p-2 rounded-lg hover:bg-red-500/20 transition-colors text-white/50 hover:text-red-400"
              title="Log Out"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-5xl mx-auto px-6 pb-0">
          <nav className="flex gap-1">
            {[
              {
                id: "profile" as TabId,
                label: "Profile",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                )
              },
              {
                id: "jobs" as TabId,
                label: "Job Feed",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                )
              },
              {
                id: "upload" as TabId,
                label: "Upload",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                )
              },
              {
                id: "settings" as TabId,
                label: "Settings",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                )
              },
              {
                id: "stats" as TabId,
                label: "ROI",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                )
              },
              {
                id: "upgrade" as TabId,
                label: "Upgrade",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                )
              },
              {
                id: "refer" as TabId,
                label: "Refer & Earn",
                icon: (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                )
              }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-t-xl transition-all duration-300 ${
                  activeTab === tab.id
                    ? "bg-surface-900 text-white/90 border-t-2 border-brand-500"
                    : "text-white/40 hover:text-white/80 hover:bg-white/5"
                }`}>
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {activeTab === "profile" && (
          <ProfileTab resume={resume} updateResume={updateResume} />
        )}
        {activeTab === "jobs" && (
          <JobsTab settings={settings} setSettings={setSettings} />
        )}
        {activeTab === "upload" && (
          <UploadTab
            settings={settings}
            onResumeImported={(r) => {
              setResume(r)
              saveResume(r)
              setActiveTab("profile")
            }}
          />
        )}
        {activeTab === "settings" && (
          <SettingsTab settings={settings} setSettings={setSettings} />
        )}
        {activeTab === "stats" && (
          <StatsTab />
        )}
        {activeTab === "upgrade" && (
          <UpgradeTab />
        )}
        {activeTab === "refer" && (
          <ReferTab />
        )}
      </main>
    </div>
  )
}

// ============================================================
// Profile Tab — Master Resume Editor
// ============================================================

function ProfileTab({
  resume,
  updateResume
}: {
  resume: ResumeData
  updateResume: (path: string, value: any) => void
}) {
  return (
    <div className="space-y-8 animate-fade-in">
      {/* Personal Info */}
      <section className="section-card">
        <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
          <span className="text-brand-400">👤</span> Personal Information
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="First Name" value={resume.personal.firstName} onChange={(v) => updateResume("personal.firstName", v)} placeholder="John" />
          <Field label="Last Name" value={resume.personal.lastName} onChange={(v) => updateResume("personal.lastName", v)} placeholder="Doe" />
          <Field label="Email" value={resume.personal.email} onChange={(v) => updateResume("personal.email", v)} placeholder="john@example.com" type="email" />
          <Field label="Phone Country Code" value={resume.personal.phoneCountryCode || ""} onChange={(v) => updateResume("personal.phoneCountryCode", v)} placeholder="+91" />
          <Field label="Phone" value={resume.personal.phone} onChange={(v) => updateResume("personal.phone", v)} placeholder="9876543210" />
          <Field label="Date of Birth" value={resume.personal.dob || ""} onChange={(v) => updateResume("personal.dob", v)} placeholder="YYYY-MM-DD" type="date" />
          <Field label="Age" value={resume.personal.age || ""} onChange={(v) => updateResume("personal.age", v)} placeholder="25" type="number" />
          <Field label="City" value={resume.personal.city || ""} onChange={(v) => updateResume("personal.city", v)} placeholder="San Francisco" />
          <Field label="State" value={resume.personal.state || ""} onChange={(v) => updateResume("personal.state", v)} placeholder="CA" />
          <Field label="Country" value={resume.personal.country || ""} onChange={(v) => updateResume("personal.country", v)} placeholder="USA" />
          <Field label="Zip Code" value={resume.personal.zipCode || ""} onChange={(v) => updateResume("personal.zipCode", v)} placeholder="94102" />
          <div className="md:col-span-2">
            <Field label="Full Location (as displayed)" value={resume.personal.location} onChange={(v) => updateResume("personal.location", v)} placeholder="San Francisco, CA, USA" />
          </div>
        </div>
      </section>

      {/* Social Links */}
      <section className="section-card">
        <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
          <span className="text-brand-400">🔗</span> Social Links & URLs
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="LinkedIn" value={resume.socialLinks.linkedin || ""} onChange={(v) => updateResume("socialLinks.linkedin", v)} placeholder="https://linkedin.com/in/johndoe" />
          <Field label="GitHub" value={resume.socialLinks.github || ""} onChange={(v) => updateResume("socialLinks.github", v)} placeholder="https://github.com/johndoe" />
          <Field label="Twitter / X" value={resume.socialLinks.twitter || ""} onChange={(v) => updateResume("socialLinks.twitter", v)} placeholder="https://x.com/johndoe" />
          <Field label="Portfolio" value={resume.socialLinks.portfolio || ""} onChange={(v) => updateResume("socialLinks.portfolio", v)} placeholder="https://johndoe.dev" />
          <div className="md:col-span-2">
            <Field label="Personal Website" value={resume.socialLinks.website || ""} onChange={(v) => updateResume("socialLinks.website", v)} placeholder="https://johndoe.com" />
          </div>
        </div>
        {/* Custom URLs */}
        <div className="mt-4">
          <ArrayFieldKV
            label="Other URLs"
            items={resume.socialLinks.other || []}
            onUpdate={(items) => updateResume("socialLinks.other", items)}
            keyLabel="Label"
            valueLabel="URL"
            keyPlaceholder="e.g. Kaggle"
            valuePlaceholder="https://kaggle.com/johndoe"
          />
        </div>
      </section>

      {/* Professional Summary */}
      <section className="section-card">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <span className="text-brand-400">📋</span> Professional Summary
          </h2>
          <SummaryGenerator
            onGenerated={(text) => updateResume("summary", text)}
          />
        </div>
        <TextArea
          value={resume.summary}
          onChange={(v) => updateResume("summary", v)}
          placeholder="A passionate software engineer with 5+ years of experience..."
          rows={4}
        />
      </section>

      {/* Experience */}
      <section className="section-card">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <span className="text-brand-400">💼</span> Work Experience
          </h2>
          <button
            onClick={() => {
              const newExp: Experience = {
                id: generateId(), company: "", title: "", location: "",
                startDate: "", endDate: "", isCurrent: false, description: "", highlights: []
              }
              updateResume("experience", [...resume.experience, newExp])
            }}
            className="btn-ghost text-sm">
            + Add Experience
          </button>
        </div>
        {resume.experience.length === 0 && (
          <p className="text-white/30 text-sm text-center py-8">No experience added yet. Click "Add Experience" to get started.</p>
        )}
        <div className="space-y-6">
          {resume.experience.map((exp, idx) => (
            <ExperienceCard
              key={exp.id}
              experience={exp}
              onUpdate={(updated) => {
                const list = [...resume.experience]
                list[idx] = updated
                updateResume("experience", list)
              }}
              onRemove={() => {
                updateResume("experience", resume.experience.filter((_, i) => i !== idx))
              }}
            />
          ))}
        </div>
      </section>

      {/* Education */}
      <section className="section-card">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <span className="text-brand-400">🎓</span> Education
          </h2>
          <button
            onClick={() => {
              const newEdu: Education = {
                id: generateId(), institution: "", degree: "", field: "",
                location: "", startDate: "", endDate: "", gpa: "", highlights: []
              }
              updateResume("education", [...resume.education, newEdu])
            }}
            className="btn-ghost text-sm">
            + Add Education
          </button>
        </div>
        {resume.education.length === 0 && (
          <p className="text-white/30 text-sm text-center py-8">No education added yet.</p>
        )}
        <div className="space-y-6">
          {resume.education.map((edu, idx) => (
            <EducationCard
              key={edu.id}
              education={edu}
              onUpdate={(updated) => {
                const list = [...resume.education]
                list[idx] = updated
                updateResume("education", list)
              }}
              onRemove={() => {
                updateResume("education", resume.education.filter((_, i) => i !== idx))
              }}
            />
          ))}
        </div>
      </section>

      {/* Skills */}
      <section className="section-card">
        <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
          <span className="text-brand-400">🛠</span> Skills
        </h2>
        <div className="space-y-4">
          <TagInput label="Technical Skills" tags={resume.skills.technical} onChange={(tags) => updateResume("skills.technical", tags)} placeholder="e.g. React, Python, AWS" />
          <TagInput label="Soft Skills" tags={resume.skills.soft} onChange={(tags) => updateResume("skills.soft", tags)} placeholder="e.g. Leadership, Communication" />
          <TagInput label="Languages" tags={resume.skills.languages} onChange={(tags) => updateResume("skills.languages", tags)} placeholder="e.g. English, Spanish" />
          <TagInput label="Tools & Platforms" tags={resume.skills.tools} onChange={(tags) => updateResume("skills.tools", tags)} placeholder="e.g. Docker, Git, Figma" />
        </div>
      </section>

      {/* Projects */}
      <section className="section-card">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <span className="text-brand-400">🚀</span> Projects
          </h2>
          <button
            onClick={() => {
              const newProj: Project = {
                id: generateId(), name: "", description: "", technologies: [], url: ""
              }
              updateResume("projects", [...resume.projects, newProj])
            }}
            className="btn-ghost text-sm">
            + Add Project
          </button>
        </div>
        {resume.projects.length === 0 && (
          <p className="text-white/30 text-sm text-center py-8">No projects added yet.</p>
        )}
        <div className="space-y-6">
          {resume.projects.map((proj, idx) => (
            <ProjectCard
              key={proj.id}
              project={proj}
              onUpdate={(updated) => {
                const list = [...resume.projects]
                list[idx] = updated
                updateResume("projects", list)
              }}
              onRemove={() => {
                updateResume("projects", resume.projects.filter((_, i) => i !== idx))
              }}
            />
          ))}
        </div>
      </section>

      {/* Certifications */}
      <section className="section-card">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <span className="text-brand-400">🏆</span> Certifications
          </h2>
          <button
            onClick={() => {
              const newCert: Certification = {
                id: generateId(), name: "", issuer: "", date: ""
              }
              updateResume("certifications", [...resume.certifications, newCert])
            }}
            className="btn-ghost text-sm">
            + Add Certification
          </button>
        </div>
        {resume.certifications.length === 0 && (
          <p className="text-white/30 text-sm text-center py-8">No certifications added yet.</p>
        )}
        <div className="space-y-4">
          {resume.certifications.map((cert, idx) => (
            <div key={cert.id} className="p-4 bg-surface-900/40 rounded-xl border border-white/5 space-y-3">
              <div className="flex justify-between items-start">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-1">
                  <Field label="Certification Name" value={cert.name} onChange={(v) => {
                    const list = [...resume.certifications]; list[idx] = { ...cert, name: v }; updateResume("certifications", list)
                  }} placeholder="AWS Solutions Architect" />
                  <Field label="Issuer" value={cert.issuer} onChange={(v) => {
                    const list = [...resume.certifications]; list[idx] = { ...cert, issuer: v }; updateResume("certifications", list)
                  }} placeholder="Amazon Web Services" />
                  <Field label="Date" value={cert.date} onChange={(v) => {
                    const list = [...resume.certifications]; list[idx] = { ...cert, date: v }; updateResume("certifications", list)
                  }} placeholder="2024-01" />
                </div>
                <button
                  onClick={() => updateResume("certifications", resume.certifications.filter((_, i) => i !== idx))}
                  className="ml-3 p-2 text-white/30 hover:text-red-400 transition-colors">
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      {/* Job Preferences & Requirements */}
      <section className="section-card">
        <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
          <span className="text-brand-400">⚡</span> Job Preferences & Requirements
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Salary & Currency */}
          <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-white/50 uppercase tracking-wider mb-2">Currency</label>
              <div className="relative">
                <select
                  value={resume.preferences?.salaryCurrency || "USD"}
                  onChange={(e) => updateResume("preferences.salaryCurrency", e.target.value)}
                  className="w-full bg-surface-900/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-brand-500/50 appearance-none"
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="INR">INR (₹)</option>
                  <option value="CAD">CAD ($)</option>
                  <option value="AUD">AUD ($)</option>
                </select>
                <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none text-white/40">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>
            <Field label="Current Salary (Optional)" value={resume.preferences?.currentSalary || ""} onChange={(v) => updateResume("preferences.currentSalary", v)} placeholder="e.g. 100,000" />
            <Field label="Expected Salary" value={resume.preferences?.expectedSalary || ""} onChange={(v) => updateResume("preferences.expectedSalary", v)} placeholder="e.g. 120,000" />
          </div>

          <Field label="Notice Period" value={resume.preferences?.noticePeriod || ""} onChange={(v) => updateResume("preferences.noticePeriod", v)} placeholder="e.g. 2 weeks, Immediately" />
          <Field label="Work Authorization" value={resume.preferences?.workAuthorization || ""} onChange={(v) => updateResume("preferences.workAuthorization", v)} placeholder="e.g. US Citizen, H1-B" />
          
          {/* Toggles & Relocation */}
          <div className="md:col-span-2 space-y-4 mt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center justify-between p-4 bg-surface-900/60 rounded-xl border border-white/5">
                <div>
                  <p className="text-sm font-medium text-white/90">Willing to Relocate</p>
                  <p className="text-xs text-white/40 mt-0.5">Are you open to relocating for a job?</p>
                </div>
                <button
                  onClick={() => updateResume("preferences.willingToRelocate", !(resume.preferences?.willingToRelocate ?? true))}
                  className={`relative w-11 h-6 rounded-full transition-colors ${resume.preferences?.willingToRelocate !== false ? "bg-brand-500" : "bg-surface-700 border border-white/10"}`}
                >
                  <div className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-200`} style={{ transform: resume.preferences?.willingToRelocate !== false ? 'translateX(20px)' : 'translateX(0px)' }} />
                </button>
              </div>

              <div className="flex items-center justify-between p-4 bg-surface-900/60 rounded-xl border border-white/5">
                <div>
                  <p className="text-sm font-medium text-white/90">Requires Sponsorship</p>
                  <p className="text-xs text-white/40 mt-0.5">Do you need visa sponsorship?</p>
                </div>
                <button
                  onClick={() => updateResume("preferences.sponsorshipRequired", !(resume.preferences?.sponsorshipRequired ?? false))}
                  className={`relative w-11 h-6 rounded-full transition-colors ${resume.preferences?.sponsorshipRequired ? "bg-brand-500" : "bg-surface-700 border border-white/10"}`}
                >
                  <div className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-200`} style={{ transform: resume.preferences?.sponsorshipRequired ? 'translateX(20px)' : 'translateX(0px)' }} />
                </button>
              </div>
            </div>

            {resume.preferences?.willingToRelocate !== false && (
              <div className="pt-2 animate-fade-in">
                <Field label="Relocation Destinations" value={resume.preferences?.relocationDestinations || ""} onChange={(v) => updateResume("preferences.relocationDestinations", v)} placeholder="e.g. New York, London, Remote (comma separated)" />
              </div>
            )}
          </div>
        </div>
      </section>

    </div>
  )
}

// ============================================================
// Upload Tab — PDF Resume Upload
// ============================================================

function UploadTab({
  settings,
  onResumeImported
}: {
  settings: AppSettings
  onResumeImported: (r: ResumeData) => void
}) {
  const [dragging, setDragging] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [progress, setProgress] = useState("")
  const [error, setError] = useState("")

  async function handleFile(file: File) {
    if (!file.name.endsWith(".pdf")) {
      setError("Please upload a PDF file")
      return
    }

    setParsing(true)
    setError("")
    setProgress("Extracting text from PDF...")

    try {
      const text = await extractTextFromPdf(file)

      if (!text.trim()) {
        setError("Could not extract text from PDF. The file might be image-based.")
        return
      }

      // Save the raw PDF for auto-attachment to file upload fields
      setProgress("Saving resume PDF for auto-attachment...")
      const { saveResumePdf } = await import("~/lib/storage")
      await saveResumePdf(file)

      setProgress("AI is structuring your resume data...")
      const structured = await structureResumeWithAI(
        text,
        settings.openaiApiKey,
        settings.openaiModel
      )

      setProgress("Resume imported successfully!")
      onResumeImported(structured)
    } catch (err: any) {
      setError(err.message || "Failed to parse resume")
    } finally {
      setParsing(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto animate-fade-in">
      <div className="section-card text-center">
        <h2 className="text-lg font-semibold mb-2 flex items-center justify-center gap-2">
          <span className="text-brand-400">📄</span> Upload Your Resume
        </h2>
        <p className="text-white/40 text-sm mb-8">
          Upload a PDF resume and AI will automatically extract and structure your data
        </p>

        {/* Drop zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            const file = e.dataTransfer.files[0]
            if (file) handleFile(file)
          }}
          className={`relative border-2 border-dashed rounded-2xl p-12 transition-all duration-300 cursor-pointer ${
            dragging
              ? "border-brand-500 bg-brand-500/10"
              : "border-white/10 hover:border-white/20 hover:bg-white/5"
          }`}
          onClick={() => {
            const input = document.createElement("input")
            input.type = "file"
            input.accept = ".pdf"
            input.onchange = (e) => {
              const file = (e.target as HTMLInputElement).files?.[0]
              if (file) handleFile(file)
            }
            input.click()
          }}>
          {parsing ? (
            <div className="space-y-4">
              <div className="w-12 h-12 mx-auto border-4 border-brand-500/30 border-t-brand-500 rounded-full animate-spin" />
              <p className="text-white/60">{progress}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-brand-500/10 flex items-center justify-center">
                <svg className="w-8 h-8 text-brand-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>
              <div>
                <p className="text-white/70 font-medium">
                  Drop your PDF resume here or{" "}
                  <span className="text-brand-400">browse</span>
                </p>
                <p className="text-white/30 text-sm mt-1">
                  Supports PDF files up to 10MB
                </p>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm animate-fade-in">
            {error}
          </div>
        )}

        <div className="mt-6 p-4 bg-surface-900/40 rounded-xl text-left">
          <h3 className="text-sm font-medium text-white/60 mb-2">How it works:</h3>
          <ol className="text-sm text-white/40 space-y-1 list-decimal list-inside">
            <li>Upload your PDF resume</li>
            <li>AI extracts and structures all your information</li>
            <li>Review and edit in the Profile tab</li>
            <li>Your master resume is ready for Quick Fill!</li>
          </ol>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// Settings Tab — API Key & Preferences
// ============================================================

function SettingsTab({
  settings,
  setSettings
}: {
  settings: AppSettings
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>
}) {
  const [showKey, setShowKey] = useState(false)

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-fade-in">
      {/* AI Model Selection */}
      <section className="section-card">
        <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
          <span className="text-brand-400">🤖</span> AI Model
        </h2>
        <p className="text-white/40 text-sm mb-6">
          ApplySync uses advanced AI models to map your resume to complex job forms.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { id: "gpt-4o", name: "GPT-4o", desc: "Best balance of speed & quality", badge: "Best" },
            { id: "gpt-4-turbo", name: "GPT-4 Turbo", desc: "Highly accurate for complex forms", badge: "Power" }
          ].map((model) => (
            <button
              key={model.id}
              onClick={() => setSettings(s => ({ ...s, openaiModel: model.id }))}
              className={`p-4 rounded-xl border text-left transition-all duration-300 ${
                settings.openaiModel === model.id
                  ? "border-brand-500/50 bg-brand-500/10 shadow-[0_0_20px_rgba(99,102,241,0.1)]"
                  : "border-white/5 bg-surface-900/40 hover:border-white/10"
              }`}>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-white">{model.name}</span>
                {model.badge && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300">
                    {model.badge}
                  </span>
                )}
              </div>
              <p className="text-xs text-white/40 mt-1">{model.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Preferences */}
      <section className="section-card">
        <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
          <span className="text-brand-400">⚡</span> Preferences
        </h2>
        <div className="space-y-4">
          <ToggleSwitch
            label="Auto-fill enabled"
            description="Show Quick Fill button when form fields are detected"
            checked={settings.autoFillEnabled}
            onChange={(v) => setSettings((s) => ({ ...s, autoFillEnabled: v }))}
          />
          <ToggleSwitch
            label="Show notifications"
            description="Display notifications after filling forms"
            checked={settings.showNotifications}
            onChange={(v) => setSettings((s) => ({ ...s, showNotifications: v }))}
          />
        </div>
      </section>
    </div>
  )
}

// ============================================================
// Reusable Components
// ============================================================

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text"
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <div>
      <label className="label-text">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input-field"
      />
    </div>
  )
}

function TextArea({
  value,
  onChange,
  placeholder,
  rows = 3
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="input-field resize-y"
    />
  )
}

function TagInput({
  label,
  tags,
  onChange,
  placeholder
}: {
  label: string
  tags: string[]
  onChange: (tags: string[]) => void
  placeholder?: string
}) {
  const [input, setInput] = useState("")

  function addTag() {
    const trimmed = input.trim()
    if (trimmed && !tags.includes(trimmed)) {
      onChange([...tags, trimmed])
      setInput("")
    }
  }

  return (
    <div>
      <label className="label-text">{label}</label>
      <div className="flex flex-wrap gap-2 mb-2">
        {tags.map((tag, i) => (
          <span
            key={i}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-brand-500/10 border border-brand-500/20 rounded-lg text-sm text-brand-300">
            {tag}
            <button
              onClick={() => onChange(tags.filter((_, idx) => idx !== i))}
              className="text-brand-400/60 hover:text-red-400 transition-colors">
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); addTag() }
            if (e.key === "," || e.key === "Tab") { e.preventDefault(); addTag() }
          }}
          placeholder={placeholder}
          className="input-field flex-1"
        />
        <button onClick={addTag} className="btn-ghost text-sm">Add</button>
      </div>
    </div>
  )
}

function ArrayFieldKV({
  label,
  items,
  onUpdate,
  keyLabel,
  valueLabel,
  keyPlaceholder,
  valuePlaceholder
}: {
  label: string
  items: Array<{ label: string; url: string }>
  onUpdate: (items: Array<{ label: string; url: string }>) => void
  keyLabel: string
  valueLabel: string
  keyPlaceholder: string
  valuePlaceholder: string
}) {
  return (
    <div>
      <label className="label-text">{label}</label>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex gap-2 items-center">
            <input
              value={item.label}
              onChange={(e) => {
                const updated = [...items]
                updated[idx] = { ...item, label: e.target.value }
                onUpdate(updated)
              }}
              placeholder={keyPlaceholder}
              className="input-field flex-1"
            />
            <input
              value={item.url}
              onChange={(e) => {
                const updated = [...items]
                updated[idx] = { ...item, url: e.target.value }
                onUpdate(updated)
              }}
              placeholder={valuePlaceholder}
              className="input-field flex-[2]"
            />
            <button
              onClick={() => onUpdate(items.filter((_, i) => i !== idx))}
              className="p-2 text-white/30 hover:text-red-400 transition-colors">
              ✕
            </button>
          </div>
        ))}
        <button
          onClick={() => onUpdate([...items, { label: "", url: "" }])}
          className="btn-ghost text-sm w-full">
          + Add URL
        </button>
      </div>
    </div>
  )
}

function ToggleSwitch({
  label,
  description,
  checked,
  onChange
}: {
  label: string
  description: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between p-3 rounded-xl hover:bg-white/5 transition-colors">
      <div>
        <p className="text-sm font-medium text-white/80">{label}</p>
        <p className="text-xs text-white/40">{description}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`w-12 h-7 rounded-full transition-all duration-300 relative ${
          checked ? "bg-brand-500" : "bg-surface-700"
        }`}>
        <div
          className={`w-5 h-5 rounded-full bg-white shadow-md absolute top-1 transition-all duration-300 ${
            checked ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  )
}

function ExperienceCard({
  experience,
  onUpdate,
  onRemove
}: {
  experience: Experience
  onUpdate: (e: Experience) => void
  onRemove: () => void
}) {
  return (
    <div className="p-5 bg-surface-900/40 rounded-xl border border-white/5 space-y-4 animate-slide-up">
      <div className="flex justify-between">
        <h3 className="text-sm font-semibold text-white/60">Experience Entry</h3>
        <button onClick={onRemove} className="text-white/30 hover:text-red-400 text-sm transition-colors">Remove</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Job Title" value={experience.title} onChange={(v) => onUpdate({ ...experience, title: v })} placeholder="Software Engineer" />
        <Field label="Company" value={experience.company} onChange={(v) => onUpdate({ ...experience, company: v })} placeholder="Google" />
        <Field label="Location" value={experience.location || ""} onChange={(v) => onUpdate({ ...experience, location: v })} placeholder="Mountain View, CA" />
        <div className="flex gap-3">
          <div className="flex-1">
            <Field label="Start" value={experience.startDate} onChange={(v) => onUpdate({ ...experience, startDate: v })} placeholder="2022-01" />
          </div>
          <div className="flex-1">
            <Field label="End" value={experience.endDate} onChange={(v) => onUpdate({ ...experience, endDate: v })} placeholder="Present" />
          </div>
        </div>
      </div>
      <TextArea value={experience.description} onChange={(v) => onUpdate({ ...experience, description: v })} placeholder="Describe your role and responsibilities..." rows={3} />
      <TagInput label="Key Highlights" tags={experience.highlights} onChange={(tags) => onUpdate({ ...experience, highlights: tags })} placeholder="e.g. Led a team of 5 engineers" />
    </div>
  )
}

function EducationCard({
  education,
  onUpdate,
  onRemove
}: {
  education: Education
  onUpdate: (e: Education) => void
  onRemove: () => void
}) {
  return (
    <div className="p-5 bg-surface-900/40 rounded-xl border border-white/5 space-y-4 animate-slide-up">
      <div className="flex justify-between">
        <h3 className="text-sm font-semibold text-white/60">Education Entry</h3>
        <button onClick={onRemove} className="text-white/30 hover:text-red-400 text-sm transition-colors">Remove</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Institution" value={education.institution} onChange={(v) => onUpdate({ ...education, institution: v })} placeholder="MIT" />
        <Field label="Degree" value={education.degree} onChange={(v) => onUpdate({ ...education, degree: v })} placeholder="B.S." />
        <Field label="Field of Study" value={education.field} onChange={(v) => onUpdate({ ...education, field: v })} placeholder="Computer Science" />
        <Field label="GPA" value={education.gpa || ""} onChange={(v) => onUpdate({ ...education, gpa: v })} placeholder="3.8/4.0" />
        <Field label="Start" value={education.startDate} onChange={(v) => onUpdate({ ...education, startDate: v })} placeholder="2018-08" />
        <Field label="End" value={education.endDate} onChange={(v) => onUpdate({ ...education, endDate: v })} placeholder="2022-05" />
      </div>
    </div>
  )
}

function ProjectCard({
  project,
  onUpdate,
  onRemove
}: {
  project: Project
  onUpdate: (p: Project) => void
  onRemove: () => void
}) {
  return (
    <div className="p-5 bg-surface-900/40 rounded-xl border border-white/5 space-y-4 animate-slide-up">
      <div className="flex justify-between">
        <h3 className="text-sm font-semibold text-white/60">Project</h3>
        <button onClick={onRemove} className="text-white/30 hover:text-red-400 text-sm transition-colors">Remove</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Project Name" value={project.name} onChange={(v) => onUpdate({ ...project, name: v })} placeholder="AI Chat Bot" />
        <Field label="URL" value={project.url || ""} onChange={(v) => onUpdate({ ...project, url: v })} placeholder="https://github.com/..." />
      </div>
      <TextArea value={project.description} onChange={(v) => onUpdate({ ...project, description: v })} placeholder="Describe your project..." rows={3} />
      <TagInput label="Technologies Used" tags={project.technologies} onChange={(tags) => onUpdate({ ...project, technologies: tags })} placeholder="e.g. React, Node.js" />
    </div>
  )
}

// ============================================================
// Stats Tab — Usage Analytics Dashboard
// ============================================================

function StatsTab() {
  const [stats, setStats] = useState<UsageStats | null>(null)
  const [applications, setApplications] = useState<ApplicationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  // Pipeline Draft Email State
  const [draftingApp, setDraftingApp] = useState<ApplicationRecord | null>(null)

  useEffect(() => {
    loadStats()
  }, [])

  async function loadStats() {
    setLoading(true)
    setError("")
    try {
      const session = await getSession()
      if (!session?.user?.id) {
        setError("Please log in to view your ROI Dashboard")
        return
      }
      const data = await getUsageStats(session.user.id)
      setStats(data)
      // Also load application history
      try {
        const apps = await getApplicationHistory(session.user.id)
        setApplications(apps)
      } catch {} // Non-critical
    } catch {
      setError("Failed to load ROI data")
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-white/40 animate-pulse">Loading ROI Dashboard...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="card p-8 text-center">
        <p className="text-white/50">{error}</p>
      </div>
    )
  }

  if (!stats) return null

  const HOURLY_RATE = 25 // $25/hr baseline
  const MIN_PER_FILL = 8
  const timeSavedMinutes = stats.totalFills * MIN_PER_FILL
  const timeSavedHours = timeSavedMinutes / 60
  const moneySaved = Math.round(timeSavedHours * HOURLY_RATE)
  const timeSavedDisplay = timeSavedMinutes >= 60
    ? `${timeSavedHours.toFixed(1)}h`
    : `${timeSavedMinutes}m`

  // Progress toward milestones
  const fillMilestone = stats.totalFills < 10 ? 10 : stats.totalFills < 50 ? 50 : stats.totalFills < 100 ? 100 : 500
  const fillProgress = Math.min((stats.totalFills / fillMilestone) * 100, 100)

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Dashboard Header */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-white/90">Your ROI Dashboard</h2>
        <p className="text-sm text-white/40">See exactly how much time and money ApplySync is saving you</p>
      </div>

      {/* Hero Metrics — Big Numbers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Time Saved */}
        <div className="relative overflow-hidden rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-surface-900 to-surface-900 p-6">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full -translate-y-8 translate-x-8" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                <svg className="w-4 h-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              </div>
              <span className="text-xs text-emerald-400/80 font-medium uppercase tracking-wider">Time Saved</span>
            </div>
            <p className="text-4xl font-black text-emerald-400 tracking-tight">{timeSavedDisplay}</p>
            <p className="text-xs text-white/30 mt-2">{stats.totalFills} applications × {MIN_PER_FILL} min each</p>
          </div>
        </div>

        {/* Money Saved */}
        <div className="relative overflow-hidden rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/10 via-surface-900 to-surface-900 p-6">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full -translate-y-8 translate-x-8" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center">
                <svg className="w-4 h-4 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
              </div>
              <span className="text-xs text-amber-400/80 font-medium uppercase tracking-wider">Money Saved</span>
            </div>
            <p className="text-4xl font-black text-amber-400 tracking-tight">${moneySaved}</p>
            <p className="text-xs text-white/30 mt-2">Based on ${HOURLY_RATE}/hr opportunity cost</p>
          </div>
        </div>

        {/* Total Applications */}
        <div className="relative overflow-hidden rounded-2xl border border-brand-500/20 bg-gradient-to-br from-brand-500/10 via-surface-900 to-surface-900 p-6">
          <div className="absolute top-0 right-0 w-24 h-24 bg-brand-500/5 rounded-full -translate-y-8 translate-x-8" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-brand-500/20 flex items-center justify-center">
                <svg className="w-4 h-4 text-brand-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
              </div>
              <span className="text-xs text-brand-400/80 font-medium uppercase tracking-wider">Applications</span>
            </div>
            <p className="text-4xl font-black text-brand-400 tracking-tight">{stats.totalFills}</p>
            <p className="text-xs text-white/30 mt-2">Auto-filled job applications</p>
          </div>
        </div>
      </div>

      {/* Progress Bar — Milestone Tracker */}
      <div className="rounded-2xl border border-white/10 bg-surface-900 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white/80">Milestone Progress</h3>
          <span className="text-xs text-white/40">{stats.totalFills} / {fillMilestone} fills</span>
        </div>
        <div className="w-full h-3 rounded-full bg-surface-950 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-all duration-1000 ease-out"
            style={{ width: `${fillProgress}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-white/30">
          <span>0</span>
          <span className={fillMilestone === 10 ? "text-brand-400 font-semibold" : ""}>10</span>
          <span className={fillMilestone === 50 ? "text-brand-400 font-semibold" : ""}>50</span>
          <span className={fillMilestone === 100 ? "text-brand-400 font-semibold" : ""}>100</span>
          <span className={fillMilestone === 500 ? "text-brand-400 font-semibold" : ""}>500</span>
        </div>
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/10 bg-surface-900 p-4 text-center">
          <p className="text-lg font-bold text-white/90">{stats.creditsUsed}</p>
          <p className="text-[10px] text-white/40 mt-1 uppercase tracking-wider">Credits Used</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-surface-900 p-4 text-center">
          <p className="text-lg font-bold text-brand-400">{stats.plan === "pro" ? "∞" : stats.creditsRemaining}</p>
          <p className="text-[10px] text-white/40 mt-1 uppercase tracking-wider">Credits Left</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-surface-900 p-4 text-center">
          <p className="text-lg font-bold text-white/90 capitalize">{stats.plan}</p>
          <p className="text-[10px] text-white/40 mt-1 uppercase tracking-wider">Current Plan</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-surface-900 p-4 text-center">
          <p className="text-lg font-bold text-emerald-400">{MIN_PER_FILL}m</p>
          <p className="text-[10px] text-white/40 mt-1 uppercase tracking-wider">Avg Time / App</p>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="rounded-2xl border border-white/10 bg-surface-900 overflow-hidden">
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white/80">Recent Activity</h3>
          <span className="text-[10px] text-white/30 uppercase tracking-wider">{stats.recentActivity.length} events</span>
        </div>
        {stats.recentActivity.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-white/5 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-white/20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
            </div>
            <p className="text-sm text-white/40">No activity yet</p>
            <p className="text-[11px] text-white/25 mt-1">Use Quick Fill on a job posting to get started!</p>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {stats.recentActivity.map((log, i) => (
              <div key={i} className="px-5 py-3.5 flex items-center justify-between hover:bg-white/[0.02] transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-brand-500/10 flex items-center justify-center">
                    <svg className="w-3.5 h-3.5 text-brand-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>
                  </div>
                  <div>
                    <p className="text-sm text-white/80 capitalize">{log.action}</p>
                    <p className="text-[10px] text-white/30">
                      {new Date(log.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-white/40 font-mono">
                  -{log.credits_used} cr
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Application History / Pipeline */}
      <div className="rounded-2xl border border-white/10 bg-surface-900 overflow-hidden">
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white/80">Application Pipeline</h3>
            <p className="text-[10px] text-white/40 mt-0.5">Track your submissions and follow-ups</p>
          </div>
          <span className="text-[10px] bg-brand-500/10 text-brand-400 px-2 py-1 rounded-full uppercase tracking-wider font-semibold">{applications.length} jobs applied</span>
        </div>
        {applications.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-white/5 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-white/20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>
            </div>
            <p className="text-sm text-white/40">No applications recorded yet</p>
            <p className="text-[11px] text-white/25 mt-1">Use Scan & Fill on job pages — they'll show up here automatically!</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5">
                  <th className="text-left p-4 text-[10px] text-white/40 uppercase tracking-wider font-medium">Company</th>
                  <th className="text-left p-4 text-[10px] text-white/40 uppercase tracking-wider font-medium">Role</th>
                  <th className="text-center p-4 text-[10px] text-white/40 uppercase tracking-wider font-medium">Platform</th>
                  <th className="text-center p-4 text-[10px] text-white/40 uppercase tracking-wider font-medium">Match</th>
                  <th className="text-right p-4 text-[10px] text-white/40 uppercase tracking-wider font-medium">Applied</th>
                  <th className="text-right p-4 text-[10px] text-white/40 uppercase tracking-wider font-medium">Status / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {applications.map((app) => {
                  const daysSince = Math.floor((new Date().getTime() - new Date(app.applied_at).getTime()) / (1000 * 3600 * 24));
                  const needsFollowup = daysSince >= 7;

                  return (
                    <tr key={app.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-brand-500/10 flex items-center justify-center text-[10px] font-bold text-brand-400 uppercase shrink-0">
                            {app.company?.charAt(0) || "?"}
                          </div>
                          <span className="text-white/80 font-medium truncate max-w-[140px]">{app.company || "Unknown"}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        {app.job_url ? (
                          <a href={app.job_url} target="_blank" rel="noreferrer" className="text-brand-400 hover:text-brand-300 underline decoration-brand-400/30 truncate max-w-[180px] block">{app.job_title || "Unknown Role"}</a>
                        ) : (
                          <span className="text-white/60 truncate max-w-[180px] block">{app.job_title || "Unknown Role"}</span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider ${
                          app.platform === "linkedin" ? "bg-[#0a66c2]/20 text-[#0a66c2]" :
                          app.platform === "workday" || app.platform === "WORKDAY" ? "bg-amber-500/20 text-amber-400" :
                          app.platform === "greenhouse" ? "bg-emerald-500/20 text-emerald-400" :
                          app.platform === "lever" ? "bg-purple-500/20 text-purple-400" :
                          "bg-white/10 text-white/50"
                        }`}>{app.platform || "Other"}</span>
                      </td>
                      <td className="p-4 text-center">
                        {app.match_score != null ? (
                          <span className={`font-mono font-bold text-xs ${
                            app.match_score >= 80 ? "text-emerald-400" :
                            app.match_score >= 60 ? "text-amber-400" :
                            "text-red-400"
                          }`}>{app.match_score}%</span>
                        ) : (
                          <span className="text-white/20">—</span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <span className="text-[11px] text-white/40 whitespace-nowrap">{daysSince === 0 ? "Today" : `${daysSince}d ago`}</span>
                      </td>
                      <td className="p-4 text-right align-middle">
                        {needsFollowup ? (
                          <div className="flex flex-col items-end gap-1.5 border-l border-white/5 pl-4 ml-2">
                            <span className="text-[9px] font-bold uppercase tracking-wider bg-red-500/10 text-red-400 px-1.5 py-0.5 rounded border border-red-500/20">Needs Follow-up</span>
                            <button
                              onClick={() => setDraftingApp(app)}
                              className="text-[10px] font-medium bg-brand-500 text-white px-2 py-1 rounded hover:bg-brand-400 transition-colors flex items-center gap-1 shadow-md shadow-brand-500/20 whitespace-nowrap">
                              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
                              Draft Email
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1 border-l border-white/5 pl-4 ml-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                            <span className="text-[10px] text-white/40 uppercase tracking-wider tracking-widest">Pending</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {draftingApp && (
        <DraftFollowupModal app={draftingApp} onClose={() => setDraftingApp(null)} />
      )}
    </div>
  )
}

function DraftFollowupModal({ app, onClose }: { app: ApplicationRecord; onClose: () => void }) {
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState<{ subject: string, body: string } | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    async function generate() {
      try {
        const res = await chrome.runtime.sendMessage({
          action: "FOLLOWUP_EMAIL_REQUEST",
          jobTitle: app.job_title,
          companyName: app.company,
          userId: app.user_id
        })
        if (res?.success) {
          setEmail(res.result)
        } else {
          setError(res?.error || "Failed to generate follow-up")
        }
      } catch (err: any) {
        setError(err.message || "Request failed")
      } finally {
        setLoading(false)
      }
    }
    generate()
  }, [app])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-2xl mx-4 bg-surface-800 rounded-2xl border border-white/10 shadow-2xl overflow-hidden flex flex-col">
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 text-brand-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
            <h3 className="text-sm font-bold text-white/90">AI Follow-up Draft</h3>
          </div>
          <button onClick={onClose} className="text-white/30 hover:text-white/60 text-lg">&times;</button>
        </div>

        <div className="p-6 bg-surface-950/50 flex-1 overflow-y-auto max-h-[60vh]">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3">
              <svg className="w-6 h-6 animate-spin text-brand-500" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
              <p className="text-xs text-white/50">Drafting follow-up based on your resume...</p>
            </div>
          ) : error ? (
            <div className="text-center py-8">
              <p className="text-sm text-red-400">{error}</p>
            </div>
          ) : email ? (
            <div className="space-y-4">
              <div>
                <label className="text-[10px] text-white/40 uppercase tracking-wider font-semibold mb-1 block">Subject</label>
                <input readOnly value={email.subject} className="w-full bg-surface-900 border border-white/10 rounded-lg p-2.5 text-sm font-medium text-white/90" />
              </div>
              <div>
                <label className="text-[10px] text-white/40 uppercase tracking-wider font-semibold mb-1 block">Email Body</label>
                <textarea readOnly value={email.body.replace(/\\n/g, '\n')} rows={10} className="w-full bg-surface-900 border border-white/10 rounded-lg p-3 text-sm text-white/80 whitespace-pre-wrap resize-none" />
              </div>
            </div>
          ) : null}
        </div>

        <div className="p-4 border-t border-white/5 bg-surface-800 flex justify-end gap-3">
          <button onClick={onClose} className="px-5 py-2 rounded-xl text-xs font-medium text-white/50 hover:bg-white/5 transition-colors">Close</button>
          <button 
            disabled={loading || !!error}
            onClick={() => {
               if (email) navigator.clipboard.writeText(`Subject: ${email.subject}\n\n${email.body.replace(/\\n/g, '\n')}`) // copy to clipboard
               onClose()
            }}
            className="px-5 py-2 flex items-center gap-2 rounded-xl text-xs font-bold text-white bg-brand-600 hover:bg-brand-500 disabled:opacity-50 transition-all border border-brand-500/50">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
            Copy to Clipboard
          </button>
        </div>
      </div>
    </div>
  )
}



// ============================================================
// Summary Generator — AI button for Professional Summary
// ============================================================

function SummaryGenerator({ onGenerated }: { onGenerated: (text: string) => void }) {
  const [open, setOpen] = useState(false)
  const [jobDesc, setJobDesc] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  async function handleGenerate() {
    if (!jobDesc.trim()) {
      setError("Please paste a job description first")
      return
    }

    setLoading(true)
    setError("")

    try {
      const response = await chrome.runtime.sendMessage({
        action: "AI_COVER_LETTER_REQUEST",
        jobInfo: {
          title: "",
          company: "",
          description: jobDesc.trim(),
          url: ""
        }
      })

      if (response?.success) {
        onGenerated(response.result.professionalSummary)
        setOpen(false)
        setJobDesc("")
      } else {
        setError(response?.error || "Failed to generate")
      }
    } catch {
      setError("AI service temporarily unavailable. Please try again later.")
    } finally {
      setLoading(false)
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-brand-500/10 text-brand-300 border border-brand-500/20 hover:bg-brand-500/20 transition-all duration-200 flex items-center gap-1.5">
        ✨ Generate with AI
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
      <div className="w-full max-w-lg mx-4 bg-surface-800 rounded-2xl border border-white/10 shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Generate Professional Summary</h3>
          <button onClick={() => setOpen(false)} className="text-white/30 hover:text-white/60 text-lg">&times;</button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs text-white/50 mb-2 block">Paste the job description</label>
            <textarea
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
              placeholder="Paste the full job description here so AI can tailor your summary..."
              rows={6}
              className="w-full bg-surface-900/60 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-brand-500/50 resize-none"
            />
          </div>
          {error && (
            <p className="text-xs text-red-400">{error}</p>
          )}
          <div className="flex gap-3">
            <button
              onClick={() => setOpen(false)}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-surface-700/60 text-white/60 hover:bg-surface-700/80 transition-all">
              Cancel
            </button>
            <button
              onClick={handleGenerate}
              disabled={loading}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-brand-500 text-white hover:bg-brand-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
              {loading ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Generating...
                </>
              ) : (
                "✨ Generate"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// UpgradeTab — Pricing & Stripe Checkout
// ============================================================

function UpgradeTab() {
  const [currentPlan, setCurrentPlan] = useState<"free" | "pro">("free")
  const [loading, setLoading] = useState(true)
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly")

  useEffect(() => {
    loadPlan()
  }, [])

  async function loadPlan() {
    setLoading(true)
    try {
      const session = await getSession()
      if (session?.user) {
        const response = await chrome.runtime.sendMessage({
          action: "CHECK_USER_PLAN",
          userId: session.user.id
        })
        setCurrentPlan(response?.plan || "free")
      }
    } catch {
      // Default to free
    }
    setLoading(false)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-white/50 animate-pulse">Loading plan info...</div>
      </div>
    )
  }

  const monthlyPrice = "$9"
  const annualPrice = "$69"
  const indiaMonthly = "₹999"

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Current Plan Banner */}
      <div className={`p-5 rounded-xl border ${
        currentPlan === "pro"
          ? "bg-brand-500/10 border-brand-500/30"
          : "bg-surface-900 border-white/10"
      }`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-white/50">Current Plan</p>
            <h3 className="text-xl font-bold mt-1">
              {currentPlan === "pro" ? "Pro" : "Free"}
              {currentPlan === "pro" && (
                <span className="ml-2 text-xs bg-brand-500 text-white px-2 py-0.5 rounded-full font-medium">Active</span>
              )}
            </h3>
          </div>
          {currentPlan === "pro" && (
            <div className="text-right">
              <p className="text-xs text-white/40">Everything is unlocked</p>
              <p className="text-xs text-brand-400 mt-1">Thank you for supporting us! 💜</p>
            </div>
          )}
        </div>
      </div>

      {/* Billing Toggle */}
      {currentPlan !== "pro" && (
        <div className="flex items-center justify-center gap-3">
          <span className={`text-sm ${billingCycle === "monthly" ? "text-white" : "text-white/40"}`}>Monthly</span>
          <button
            onClick={() => setBillingCycle(billingCycle === "monthly" ? "annual" : "monthly")}
            className="relative w-12 h-6 rounded-full bg-surface-800 border border-white/10 transition-colors"
          >
            <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-brand-500 transition-transform duration-200 ${
              billingCycle === "annual" ? "translate-x-6" : "translate-x-0.5"
            }`} />
          </button>
          <span className={`text-sm ${billingCycle === "annual" ? "text-white" : "text-white/40"}`}>
            Annual <span className="text-emerald-400 text-xs font-medium ml-1">Save 60%</span>
          </span>
        </div>
      )}

      {/* Pricing Cards */}
      {currentPlan !== "pro" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Free Card */}
          <div className="p-6 bg-surface-900 border border-white/10 rounded-2xl">
            <h3 className="text-lg font-semibold">Starter</h3>
            <div className="text-4xl font-bold mt-4 mb-2">$0</div>
            <p className="text-sm text-white/40 mb-6">Get started with the basics</p>
            <ul className="space-y-3 mb-8 text-sm">
              <li className="flex items-center gap-2 text-white/60">
                <span className="text-emerald-400">✓</span> 10 Free Autofill Credits
              </li>
              <li className="flex items-center gap-2 text-white/60">
                <span className="text-emerald-400">✓</span> Basic Job Match Score
              </li>
              <li className="flex items-center gap-2 text-white/30">
                <span>✗</span> The Orchestrator (Locked)
              </li>
              <li className="flex items-center gap-2 text-white/30">
                <span>✗</span> Missing Skills Analysis (Locked)
              </li>
              <li className="flex items-center gap-2 text-white/30">
                <span>✗</span> AI Cover Letters (Locked)
              </li>
            </ul>
            <div className="py-2.5 text-center rounded-xl text-sm font-medium bg-surface-800 text-white/40 border border-white/5">
              Current Plan
            </div>
          </div>

          {/* Pro Card */}
          <div className="p-6 bg-surface-900 border-2 border-brand-500 rounded-2xl relative">
            <div className="absolute -top-3 right-4 bg-brand-500 text-white text-xs font-bold px-3 py-1 rounded-full">
              Recommended
            </div>
            <h3 className="text-lg font-semibold">Pro</h3>
            <div className="text-4xl font-bold mt-4 mb-1">
              {billingCycle === "monthly" ? monthlyPrice : annualPrice}
              <span className="text-base text-white/40 font-normal">
                {billingCycle === "monthly" ? "/mo" : "/yr"}
              </span>
            </div>
            <p className="text-xs text-brand-400 mb-1">🇮🇳 India: {indiaMonthly}/mo</p>
            <p className="text-sm text-white/40 mb-6">
              {billingCycle === "monthly"
                ? "Billed monthly, cancel anytime"
                : "Billed annually — just $5.75/mo"}
            </p>
            <ul className="space-y-3 mb-8 text-sm">
              <li className="flex items-center gap-2 text-white/90">
                <span className="text-brand-400">✓</span> <strong>Unlimited Auto-Fills</strong>
              </li>
              <li className="flex items-center gap-2 text-white/90">
                <span className="text-brand-400">✓</span> <strong>The Orchestrator Unlocked</strong>
              </li>
              <li className="flex items-center gap-2 text-white/80">
                <span className="text-brand-400">✓</span> Missing Skills Analysis
              </li>
              <li className="flex items-center gap-2 text-white/80">
                <span className="text-brand-400">✓</span> AI Cover Letter Generation
              </li>
              <li className="flex items-center gap-2 text-white/80">
                <span className="text-brand-400">✓</span> ROI Dashboard
              </li>
            </ul>
            <button
              onClick={() => {
                const link = billingCycle === "monthly" 
                  ? "https://rzp.io/rzp/IbI3VvI" // Replace with real Razorpay Payment Page link
                  : "https://rzp.io/l/flashhire-annual"
                  
                  window.open(link, "_blank")
              }}
              className="w-full py-3 rounded-xl text-sm font-semibold bg-brand-500 text-white hover:bg-brand-600 transition-all flex items-center justify-center gap-2"
              style={{ boxShadow: "0 4px 20px rgba(99, 102, 241, 0.4)" }}
            >
              Upgrade to Pro — {billingCycle === "monthly" ? monthlyPrice + "/mo" : annualPrice + "/yr"}
            </button>
            <p className="text-[10px] text-center text-white/40 mt-3 flex items-center justify-center gap-1.5">
              Secure checkout via <span className="font-semibold text-[#0256ea]">Razorpay</span>
            </p>
          </div>
        </div>
      )}

      {/* Feature Comparison */}
      <div className="bg-surface-900 rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-5 border-b border-white/5">
          <h3 className="text-sm font-semibold">Feature Comparison</h3>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/5">
              <th className="text-left p-4 text-white/40 font-medium">Feature</th>
              <th className="text-center p-4 text-white/40 font-medium">Free</th>
              <th className="text-center p-4 text-brand-400 font-medium">Pro</th>
            </tr>
          </thead>
          <tbody className="text-white/70">
            {[
              ["Auto-Fill Credits", "10 (one-time)", "Unlimited"],
              ["Job Match Score", "Basic", "Detailed + Missing Skills"],
              ["The Orchestrator (Batch Apply)", "—", "✓"],
              ["AI Cover Letter Generation", "—", "✓"],
              ["ROI Dashboard", "—", "✓"],
              ["Priority Support", "—", "✓"]
            ].map(([feature, free, pro], i) => (
              <tr key={i} className="border-b border-white/5 last:border-none">
                <td className="p-4">{feature}</td>
                <td className="p-4 text-center text-white/40">{free}</td>
                <td className="p-4 text-center">{pro}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Security Note */}
      <div className="flex items-center gap-3 p-4 rounded-xl bg-surface-900 border border-white/10">
        <svg className="w-5 h-5 text-emerald-400 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
        <p className="text-xs text-white/40">
          Payments are securely processed by <strong className="text-white/60">Razorpay</strong>. We never store your card details. Cancel anytime via India's RBI-compliant e-mandate system.
        </p>
      </div>
    </div>
  )
}

// ============================================================
// Jobs Tab — Job Preferences & Smart Links
// ============================================================

function JobsTab({
  settings,
  setSettings
}: {
  settings: AppSettings
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>
}) {
  const [internalJobs, setInternalJobs] = useState<any[]>([])
  const [loadingJobs, setLoadingJobs] = useState(false)

  const prefs = settings.jobSearchPreferences || {
    role: "",
    location: "",
    remote: true,
    experienceLevel: ""
  }

  const updatePrefs = async (updates: Partial<typeof prefs>) => {
    setSettings((prev) => ({
      ...prev,
      jobSearchPreferences: { ...prefs, ...updates }
    }))

    // Sync role and location to Supabase for the global Job Aggregator Edge Function
    if (updates.role !== undefined || updates.location !== undefined) {
      const user = await getUser()
      if (user) {
        const payload: any = {}
        if (updates.role !== undefined) payload.target_role = updates.role
        if (updates.location !== undefined) payload.target_location = updates.location
        await supabase.from('profiles').update(payload).eq('id', user.id)
      }
    }
  }

  const generateLinks = () => {
    const role = encodeURIComponent(prefs.role || "Developer")
    const loc = encodeURIComponent(prefs.location || "")
    const remoteQuery = prefs.remote ? "f_WRA=true" : ""
    
    // Experience Level Mapping
    let liExp = ""
    if (prefs.experienceLevel === "Internship") liExp = "&f_E=1"
    else if (prefs.experienceLevel === "Entry Level") liExp = "&f_E=2"
    else if (prefs.experienceLevel === "Mid Level") liExp = "&f_E=3%2C4"
    else if (prefs.experienceLevel === "Senior Level") liExp = "&f_E=4"
    else if (prefs.experienceLevel === "Executive") liExp = "&f_E=5%2C6"

    let inExp = ""
    if (prefs.experienceLevel === "Internship" || prefs.experienceLevel === "Entry Level") inExp = "&explvl=ENTRY_LEVEL"
    else if (prefs.experienceLevel === "Mid Level") inExp = "&explvl=MID_LEVEL"
    else if (prefs.experienceLevel === "Senior Level" || prefs.experienceLevel === "Executive") inExp = "&explvl=SENIOR_LEVEL"

    // LinkedIn
    // Example: https://www.linkedin.com/jobs/search/?keywords=Frontend&location=India&f_WRA=true
    const linkedIn = `https://www.linkedin.com/jobs/search/?keywords=${role}${loc ? `&location=${loc}` : ""}${prefs.remote ? "&f_WT=2" : ""}${liExp}`
    
    // Indeed
    // Example: https://www.indeed.com/jobs?q=Frontend&l=India&sc=0kf%3Aattr(DSQF7)%3B
    const indeed = `https://www.indeed.com/jobs?q=${role}${loc ? `&l=${loc}` : ""}${prefs.remote ? "&sc=0kf%3Aattr(DSQF7)%3B" : ""}${inExp}`
    
    // Glassdoor
    const glassdoor = `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${role}${loc ? `&locName=${loc}` : ""}`

    // YC 
    const yc = `https://www.workatastartup.com/jobs?query=${role}${prefs.remote ? "&remote=true" : ""}`

    return { linkedIn, indeed, glassdoor, yc }
  }

  const links = generateLinks()

  useEffect(() => {
    if (!prefs.role) return

    const loadJobs = async () => {
      setLoadingJobs(true)
      
      // 30 min cache
      const cacheKey = `applysync_jobs_${prefs.role}`
      const cachedStr = localStorage.getItem(cacheKey)
      if (cachedStr) {
        try {
          const { data, timestamp } = JSON.parse(cachedStr)
          if (Date.now() - timestamp < 30 * 60 * 1000) {
            setInternalJobs(data)
            setLoadingJobs(false)
            return
          }
        } catch (e) {}
      }

      const { data, error } = await supabase
        .from('aggregated_jobs')
        .select('*')
        .ilike('title', `%${prefs.role}%`)
        .order('created_at', { ascending: false })
        .limit(100)

      if (!error && data) {
        setInternalJobs(data)
        localStorage.setItem(cacheKey, JSON.stringify({ data, timestamp: Date.now() }))
      }
      setLoadingJobs(false)
    }

    loadJobs()
  }, [prefs.role])

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="card p-8">
        <h2 className="text-xl font-bold mb-2">Job Preferences</h2>
        <p className="text-white/50 text-sm mb-6">
          Set your target role and location. We'll use this to generate 1-click Smart Searches on your favorite job boards. 
          Once the search page opens, our <strong>Orchestrator Side Panel</strong> will automatically kick in!
        </p>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-white/80 ml-1">Target Role</label>
            <input
              type="text"
              value={prefs.role}
              onChange={(e) => updatePrefs({ role: e.target.value })}
              placeholder="e.g. Frontend Engineer"
              className="input-field"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-white/80 ml-1">Target Location</label>
            <input
              type="text"
              value={prefs.location}
              onChange={(e) => updatePrefs({ location: e.target.value })}
              placeholder="e.g. New York, India"
              className="input-field"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-white/80 ml-1">Experience Level</label>
            <select
              value={prefs.experienceLevel || "Any"}
              onChange={(e) => updatePrefs({ experienceLevel: e.target.value })}
              className="input-field appearance-none bg-surface-950 px-3 cursor-pointer"
              style={{ backgroundImage: `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="rgba(255,255,255,0.4)" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5z"/></svg>')`, backgroundRepeat: "no-repeat", backgroundPosition: "right 0.5rem center" }}
            >
              <option value="Any">Any Experience</option>
              <option value="Internship">Internship</option>
              <option value="Entry Level">Entry Level</option>
              <option value="Mid Level">Mid Level</option>
              <option value="Senior Level">Senior / Lead</option>
              <option value="Executive">Executive / Director</option>
            </select>
          </div>
        </div>
        
        <div className="mt-8 flex items-center gap-4">
          <div className="flex-1">
             <h3 className="text-sm font-medium text-white">Remote Only</h3>
             <p className="text-xs text-white/40 mt-1">Only show roles that explicitly allow remote work.</p>
          </div>
          <button
            onClick={() => updatePrefs({ remote: !prefs.remote })}
            className={`w-12 h-6 flex items-center rounded-full transition-colors shrink-0 ${prefs.remote ? "bg-brand-500" : "bg-white/10"}`}
          >
            <div className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-transform ${prefs.remote ? "translate-x-7" : "translate-x-1"}`} />
          </button>
        </div>
      </div>

      {/* ApplySync Internal Job Feed */}
      <div className="card p-8 bg-surface-900 border border-brand-500/20">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold flex items-center gap-2 text-brand-400">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
            ApplySync Real-Time Feed
          </h2>
          <span className="text-xs font-medium px-2.5 py-1 bg-brand-500/10 text-brand-400 rounded-full border border-brand-500/20">Auto-Refreshed</span>
        </div>
        
        {!prefs.role ? (
          <div className="text-center py-10 bg-surface-950 rounded-xl border border-white/5">
            <p className="text-white/50">Enter a Target Role above to instantly see matching top-tier opportunities.</p>
          </div>
        ) : loadingJobs ? (
          <div className="text-center py-10 flex flex-col items-center gap-3 bg-surface-950 rounded-xl border border-white/5">
            <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-white/50 text-sm">Hunting for the best roles...</p>
          </div>
        ) : internalJobs.length === 0 ? (
          <div className="text-center py-10 bg-surface-950 rounded-xl border border-white/5">
            <p className="text-white/50 text-sm">No recent matches found for "{prefs.role}". Try a broader term.</p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
            {internalJobs.map(job => (
              <div key={job.id} className="p-4 rounded-xl bg-surface-950 border border-white/5 hover:border-brand-500/40 transition-colors flex items-center justify-between group">
                <div className="overflow-hidden pr-4">
                  <h3 className="font-semibold text-white/90 truncate group-hover:text-brand-400 transition-colors">{job.title}</h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-white/50">
                    <span className="flex items-center gap-1 font-medium text-white/70">
                      <svg className="w-3.5 h-3.5 border border-white/10 rounded-sm bg-white/5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                      {job.company}
                    </span>
                    <span className="flex items-center gap-1">
                      <svg className="w-3 h-3 text-white/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      {job.location}
                    </span>
                    <span className="flex items-center gap-1 capitalize">
                      <svg className="w-3 h-3 text-white/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>
                      {job.source}
                    </span>
                  </div>
                </div>
                <a 
                  href={job.raw_url} 
                  target="_blank" 
                  rel="noreferrer"
                  className="px-4 py-2 text-sm font-medium rounded-lg transition-colors shrink-0 bg-white/5 hover:bg-brand-500 text-white border border-white/10 hover:border-transparent"
                >
                  Apply via ATS
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card p-8 bg-surface-900 border border-white/5">
        <h2 className="text-xl font-bold mb-2 flex items-center gap-2 text-white/80">
          <svg className="w-5 h-5 text-white/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
          External App Ecosystem
        </h2>
        <p className="text-white/50 text-sm mb-6">
          Didn't find what you need in the live feed? Choose a partner job board to open a pre-filtered search. The ApplySync Side Panel will activate automatically!
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <a href={links.linkedIn} target="_blank" rel="noreferrer" className="flex items-center justify-between p-4 rounded-xl bg-surface-950 border border-white/5 hover:border-[#0A66C2]/50 hover:bg-[#0A66C2]/10 transition-all group">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-[#0A66C2]/20 text-[#0A66C2] flex items-center justify-center font-bold text-lg">in</div>
              <div>
                <h3 className="font-semibold text-white/90 group-hover:text-white transition-colors">LinkedIn Jobs</h3>
                <p className="text-xs text-white/40 truncate max-w-[150px]">{prefs.role || "Any"} • {prefs.location || "Anywhere"}</p>
              </div>
            </div>
            <svg className="w-5 h-5 text-white/20 group-hover:text-[#0A66C2] transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>
          </a>

          <a href={links.indeed} target="_blank" rel="noreferrer" className="flex items-center justify-between p-4 rounded-xl bg-surface-950 border border-white/5 hover:border-[#2164f3]/50 hover:bg-[#2164f3]/10 transition-all group">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-[#2164f3]/20 text-[#2164f3] flex items-center justify-center font-bold text-lg">I</div>
              <div>
                <h3 className="font-semibold text-white/90 group-hover:text-white transition-colors">Indeed</h3>
                <p className="text-xs text-white/40 truncate max-w-[150px]">{prefs.role || "Any"} • {prefs.location || "Anywhere"}</p>
              </div>
            </div>
            <svg className="w-5 h-5 text-white/20 group-hover:text-[#2164f3] transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>
          </a>

          <a href={links.glassdoor} target="_blank" rel="noreferrer" className="flex items-center justify-between p-4 rounded-xl bg-surface-950 border border-white/5 hover:border-[#0caa41]/50 hover:bg-[#0caa41]/10 transition-all group">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-[#0caa41]/20 text-[#0caa41] flex items-center justify-center font-bold text-lg">G</div>
              <div>
                <h3 className="font-semibold text-white/90 group-hover:text-white transition-colors">Glassdoor</h3>
                <p className="text-xs text-white/40 truncate max-w-[150px]">{prefs.role || "Any"} • {prefs.location || "Anywhere"}</p>
              </div>
            </div>
            <svg className="w-5 h-5 text-white/20 group-hover:text-[#0caa41] transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>
          </a>

          <a href={links.yc} target="_blank" rel="noreferrer" className="flex items-center justify-between p-4 rounded-xl bg-surface-950 border border-white/5 hover:border-[#F26522]/50 hover:bg-[#F26522]/10 transition-all group">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-[#F26522]/20 text-[#F26522] flex items-center justify-center font-bold text-lg">Y</div>
              <div>
                <h3 className="font-semibold text-white/90 group-hover:text-white transition-colors">Y Combinator</h3>
                <p className="text-xs text-white/40 truncate max-w-[150px]">{prefs.role || "Any"} • {prefs.remote ? "Remote" : "Startups"}</p>
              </div>
            </div>
            <svg className="w-5 h-5 text-white/20 group-hover:text-[#F26522] transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>
          </a>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// Refer & Earn Tab
// ============================================================

function ReferTab() {
  const [profile, setProfile] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [friendCode, setFriendCode] = useState("")
  const [claimStatus, setClaimStatus] = useState<{msg: string, isError: boolean} | null>(null)
  const [claiming, setClaiming] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    async function load() {
      const user = await getUser()
      if (user) {
        const p = await getUserProfile(user.id)
        setProfile(p)
      }
      setLoading(false)
    }
    load()
  }, [])

  const handleClaim = async () => {
    if (!friendCode.trim()) return
    setClaiming(true)
    setClaimStatus(null)

    const res = await claimReferral(friendCode.trim())
    if (res.success) {
      setClaimStatus({ msg: res.message || "20 credits added!", isError: false })
      setProfile((p: any) => ({ ...p, credits: (p?.credits || 0) + 20, referred_by: "done" }))
    } else {
      setClaimStatus({ msg: res.error || "Failed to claim", isError: true })
    }
    setClaiming(false)
    setFriendCode("")
  }

  const handleCopy = () => {
    if (profile?.referral_code) {
      navigator.clipboard.writeText(profile.referral_code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  if (loading) {
    return <div className="text-center py-20 text-white/40">Loading your profile...</div>
  }

  if (!profile) {
    return <div className="text-center py-20 text-white/40">Please log in to view Referrals.</div>
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-fade-in">
      <section className="section-card text-center py-8">
        <h2 className="text-2xl font-bold mb-2 flex items-center justify-center gap-2">
          <span className="text-brand-400">🎁</span> Give 20, Get 20 Credits!
        </h2>
        <p className="text-white/60 mb-6 max-w-md mx-auto">
          Share your code with friends. When they claim it, you both instantly get +20 AI apply credits.
        </p>

        <div className="bg-surface-800 p-6 rounded-2xl border border-white/5 mx-auto max-w-sm mb-6 shadow-[0_0_30px_rgba(0,0,0,0.5)]">
          <div className="text-xs font-semibold uppercase tracking-widest text-white/40 mb-2">Your Invite Code</div>
          <div className="flex gap-2">
            <input 
              type="text" 
              readOnly 
              value={profile.referral_code || "Generate on relogin"} 
              className="input-field flex-1 font-mono text-center text-lg text-brand-300 pointer-events-none bg-surface-900"
            />
            <button
              onClick={handleCopy}
              className="px-4 py-3 bg-brand-500 hover:bg-brand-600 text-white font-medium rounded-xl transition-all shadow-[0_0_15px_rgba(99,102,241,0.5)]"
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        </div>
      </section>

      {!profile.referred_by && (
        <section className="section-card max-w-md mx-auto">
          <h3 className="font-semibold mb-4 text-white/90 text-center">Been referred by a friend?</h3>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Enter 6-char code"
              value={friendCode}
              onChange={e => setFriendCode(e.target.value.toUpperCase())}
              className="input-field flex-1 uppercase font-mono text-center tracking-wider text-xl"
              maxLength={6}
            />
            <button 
              onClick={handleClaim} 
              disabled={claiming || !friendCode.trim()}
              className="btn flex-none"
            >
              {claiming ? "Wait..." : "Claim"}
            </button>
          </div>
          {claimStatus && (
            <p className={`text-sm mt-4 text-center font-medium ${claimStatus.isError ? "text-red-400" : "text-green-400"}`}>
              {claimStatus.msg}
            </p>
          )}
        </section>
      )}

      {profile.referred_by && (
        <div className="text-center bg-green-500/10 border border-green-500/20 text-green-300 py-3 rounded-xl text-sm max-w-md mx-auto animate-fade-in shadow-[0_0_15px_rgba(34,197,94,0.1)]">
          🎉 You've successfully claimed a referral code.
        </div>
      )}
    </div>
  )
}

export default Options
