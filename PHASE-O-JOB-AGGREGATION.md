# Job Aggregation Strategy for ApplySync

This document outlines the technical architecture and methods for integrating real-time job listings into the **ApplySync** ecosystem.

## 1. Data Sourcing Methods

To populate the ApplySync database with high-quality, relevant job postings, we will utilize a three-tiered approach:

### A. The API-First Approach (Stability)
The most reliable way to get structured data without worrying about website layout changes.
* **Adzuna / Careerjet APIs:** Provide structured JSON for global job roles, including salary estimates and locations.
* **Arbeitnow:** High-quality tech-focused API that doesn't require complex authentication for initial testing.
* **LinkedIn/Indeed Partner APIs:** Higher barrier to entry (requires business approval) but provides the highest data quality.

### B. The ATS "Hidden" Endpoints (Direct Source)
Most big tech companies (Adobe, Google, etc.) use third-party platforms. We can bypass the frontend and hit their backend APIs directly.
* **Greenhouse:** `https://boards-api.greenhouse.io/v1/boards/{company_id}/jobs`
* **Lever:** `https://api.lever.co/v0/postings/{company_id}?group=team`
* **Workday:** Often uses a predictable JSON structure at `/wday/cxs/{company}/jobs`.

### C. AI-Powered Smart Scraping (Flexibility)
For companies that don't use standard ATS platforms.
* **Tooling:** Playwright or Puppeteer for browser automation.
* **AI Integration:** Use LLMs (like Gemini Flash) to parse raw HTML. This makes the scraper "self-healing"—if the company changes its CSS classes, the AI still understands where the 'Apply' button and 'Job Title' are.

---

## 2. Technical Architecture

The system follows a standard **ETL (Extract, Transform, Load)** pipeline:

1.  **Extract:** A set of Python/Node.js "Workers" (implemented via Supabase Edge Functions) fetch data from the sources mentioned above.
2.  **Normalize:** All data is converted into a unified **ApplySync Standard Schema**:
    ```json
    {
      "id": "UUID",
      "title": "Full Stack Developer",
      "company": "Adobe",
      "source": "Greenhouse",
      "raw_url": "https://...",
      "tags": ["React", "Node.js", "TypeScript"],
      "last_updated": "ISO-8601"
    }
    ```
3.  **Deduplicate:** A hash-based check ensures that if a job is found on both LinkedIn and an ATS feed, only one entry exists in our database.
4.  **Load:** Data is pushed to the **Supabase/PostgreSQL `aggregated_jobs` table**.

---

## 3. Implementation Roadmap

| Phase | Task | Focus |
| :--- | :--- | :--- |
| **Phase O** | ATS Connector (Database & ETL) | Build Supabase Edge Functions with pg_cron to fetch Greenhouse and Lever jobs, storing them in PostgreSQL. |
| **Phase P** | Global Search UI | Build the frontend UI in the ApplySync extension to allow users to search this aggregated data. |
| **Future** | AI Scraper | Implement a Playwright script that uses Gemini to extract data from custom career pages. |

---

## 4. Compliance & Ethics
* **User-First:** Always link back to the original source to ensure credit is given.
* **Efficiency:** Implement a 6-hour cron cache to avoid unnecessary server load on partner sites.
* **Privacy:** Ensure no user data is sent to these third-party sources during the aggregation phase.
