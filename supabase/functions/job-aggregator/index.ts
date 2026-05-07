import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"

// Configuration
const GREENHOUSE_COMPANIES = [
  "stripe", "figma", "notion", "vercel", "linear",
  "pinterest", "reddit", "twitch", "dropbox", "airbnb", 
  "lyft", "discord", "coinbase", "plaid", "gemini"
]

const LEVER_COMPANIES = [
  "netflix", "spotify", "yelp", "canva", "auth0",
  "atlassian", "coursera", "eventbrite", "github"
]

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") as string
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") as string

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

async function fetchGreenhouse(company: string, targetRoles: string[], targetLocations: string[]): Promise<any[]> {
  try {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${company}/jobs`)
    if (!res.ok) throw new Error(`Greenhouse ${company} returned ${res.status}`)
    const data = await res.json()
    const jobs = data.jobs || []
    
    const relevant = jobs.filter((job: any) => {
      const lowerTitle = (job.title || "").toLowerCase()
      const roleMatch = targetRoles.length === 0 || targetRoles.some(r => lowerTitle.includes(r))
      
      const lowerLoc = (job.location?.name || "").toLowerCase()
      const locMatch = targetLocations.length === 0 || targetLocations.some(l => lowerLoc.includes(l)) || lowerLoc.includes("remote")
      
      return roleMatch && locMatch
    })

    return relevant.map((job: any) => ({
      title: job.title,
      company: company.charAt(0).toUpperCase() + company.slice(1),
      source: 'Greenhouse/ATS',
      raw_url: job.absolute_url,
      location: job.location?.name || 'Remote',
      tags: [],
      last_updated: job.updated_at || new Date().toISOString()
    }))
  } catch (err) {
    console.error(`[Greenhouse - ${company}] err:`, err)
    return []
  }
}

async function fetchLever(company: string, targetRoles: string[], targetLocations: string[]): Promise<any[]> {
  try {
    const res = await fetch(`https://api.lever.co/v0/postings/${company}?mode=json`)
    if (!res.ok) throw new Error(`Lever ${company} returned ${res.status}`)
    const jobs = await res.json()
    
    const relevant = jobs.filter((job: any) => {
      const lowerTitle = (job.text || "").toLowerCase()
      const roleMatch = targetRoles.length === 0 || targetRoles.some(r => lowerTitle.includes(r))
      
      const lowerLoc = (job.categories?.location || "").toLowerCase()
      const locMatch = targetLocations.length === 0 || targetLocations.some(l => lowerLoc.includes(l)) || lowerLoc.includes("remote") || (job.workplaceType === "remote")
      
      return roleMatch && locMatch
    })

    return relevant.map((job: any) => ({
      title: job.text,
      company: company.charAt(0).toUpperCase() + company.slice(1),
      source: 'Lever/ATS',
      raw_url: job.hostedUrl,
      location: job.categories?.location || 'Remote',
      tags: job.categories?.team ? [job.categories.team] : [],
      last_updated: job.createdAt ? new Date(job.createdAt).toISOString() : new Date().toISOString()
    }))
  } catch (err) {
    console.error(`[Lever - ${company}] err:`, err)
    return []
  }
}

async function fetchArbeitnow(targetRoles: string[], targetLocations: string[]): Promise<any[]> {
  try {
    const res = await fetch('https://www.arbeitnow.com/api/job-board-api')
    if (!res.ok) throw new Error(`Arbeitnow returned ${res.status}`)
    const data = await res.json()
    const jobs = data.data || []
    
    const relevant = jobs.filter((job: any) => {
      const lowerTitle = (job.title || "").toLowerCase()
      const roleMatch = targetRoles.length === 0 || targetRoles.some(r => lowerTitle.includes(r))
      
      const lowerLoc = (job.location || "").toLowerCase()
      const locMatch = targetLocations.length === 0 || targetLocations.some(l => lowerLoc.includes(l)) || job.remote
      
      return roleMatch && locMatch
    })

    return relevant.map((job: any) => ({
      title: job.title,
      company: job.company_name,
      source: 'Arbeitnow Global',
      raw_url: job.url,
      location: job.location || 'Remote',
      tags: job.tags || [],
      last_updated: new Date(job.created_at * 1000).toISOString()
    }))
  } catch (err) {
    console.error(`[Arbeitnow] err:`, err)
    return []
  }
}

serve(async (req: Request) => {
  try {
    console.log("Starting Massive ATS + Global API Synchronization...")

    const { data: profileData } = await supabase
      .from('profiles')
      .select('target_role, target_location')

    const rawRoles = (profileData || [])
      .map(p => (p.target_role || "").toLowerCase().trim())
      .filter(r => r.length > 0)
    const targetRoles = Array.from(new Set(rawRoles))

    const rawLocations = (profileData || [])
      .map(p => (p.target_location || "").toLowerCase().trim())
      .filter(l => l.length > 0)
    const targetLocations = Array.from(new Set(rawLocations))

    console.log(`Filtering dynamically for Roles: ${targetRoles.join(", ")} | Locations: ${targetLocations.join(", ")}`)

    const fetchPromises: Promise<any[]>[] = []
    
    GREENHOUSE_COMPANIES.forEach(company => fetchPromises.push(fetchGreenhouse(company, targetRoles, targetLocations)))
    LEVER_COMPANIES.forEach(company => fetchPromises.push(fetchLever(company, targetRoles, targetLocations)))
    fetchPromises.push(fetchArbeitnow(targetRoles, targetLocations))

    console.log(`Executing ${fetchPromises.length} parallel requests...`)
    const results = await Promise.allSettled(fetchPromises)
    
    let allAggregatedJobs: any[] = []
    for (const res of results) {
      if (res.status === 'fulfilled' && res.value.length > 0) {
        allAggregatedJobs = allAggregatedJobs.concat(res.value)
      }
    }

    console.log(`Successfully collected ${allAggregatedJobs.length} highly relevant jobs across all sources. Upserting in batches...`)

    let totalInserted = 0
    let totalFailed = 0

    // Batch chunking to prevent memory overload in the database connection layer
    const CHUNK_SIZE = 1000
    for (let i = 0; i < allAggregatedJobs.length; i += CHUNK_SIZE) {
      const chunk = allAggregatedJobs.slice(i, i + CHUNK_SIZE)
      const { data: inserted, error } = await supabase
        .from('aggregated_jobs')
        .upsert(chunk, { onConflict: 'raw_url', ignoreDuplicates: false })
        .select()

      if (error) {
        console.error(`Bulk Upsert Error for chunk starting at ${i}:`, error)
        totalFailed += chunk.length
      } else {
        totalInserted += inserted?.length || 0
      }
    }

    return new Response(
      JSON.stringify({
        message: "Massive Aggregation complete",
        totalUpserted: totalInserted,
        totalFailed,
        jobSourcesScraped: fetchPromises.length
      }),
      { headers: { "Content-Type": "application/json" }, status: 200 }
    )
  } catch (err: any) {
    console.error("Critical Function Error:", err)
    return new Response(JSON.stringify({ error: err.message }), {
      headers: { "Content-Type": "application/json" },
      status: 500
    })
  }
})
