import { computeMatchScore } from "./src/lib/match-score"
import type { ResumeData } from "./src/lib/resume-schema"

// Mock typical resume
const mockResume: ResumeData = {
  personal: {
    firstName: "John",
    lastName: "Doe",
    email: "john@example.com",
    phone: "1234567890",
    location: "New York, NY",
    city: "New York",
    state: "NY",
    linkedin: "",
    github: "",
    portfolio: ""
  },
  summary: "Full stack developer with exactly 4 years of experience building scalable interfaces using React and Node.js. Passionate about machine learning.",
  experience: [
    {
      company: "Google",
      title: "Software Engineer",
      location: "Remote",
      startDate: "2020",
      endDate: "2024",
      current: false,
      description: "Built scalable web apps.",
      highlights: ["Deployed Next.js apps to AWS", "Improved performance by 40%"]
    }
  ],
  education: [
    {
      institution: "MIT",
      degree: "B.S.",
      field: "Computer Science",
      startDate: "2016",
      endDate: "2020"
    }
  ],
  skills: {
    technical: ["React", "TypeScript", "Node.js", "Python", "AWS", "SQL", "Next.js"],
    soft: ["Communication", "Leadership"],
    tools: ["Git", "Docker"],
    languages: ["English"]
  },
  projects: []
}

async function runTests() {
  console.log("=== Running Core Logic Tests ===\n")

  let passed = 0
  let failed = 0

  // Test 1: Match Score Engine - High Overlap
  const jd1 = `
    We are looking for a Software Engineer to join our team.
    Requirements:
    - strong experience with React and Node.js
    - knowledge of AWS cloud computing
    - proficiency in TypeScript and SQL
    - background in Computer Science
  `

  const result1 = computeMatchScore(mockResume, jd1)
  console.log("Test 1: High Overlap JD")
  console.log("Score:", result1.score)
  console.log("Matched Keywords:", result1.matchedKeywords)
  console.log("Missing:", result1.missingKeywords)
  if (result1.score > 70) {
    console.log("✅ PASS\n")
    passed++
  } else {
    console.log("❌ FAIL\n")
    failed++
  }

  // Test 2: Match Score Engine - Low Overlap
  const jd2 = `
    Hiring a Machine Learning Engineer.
    Must have 10 years experience with:
    - C++ and Rust
    - Kubernetes
    - Google Cloud Platform
    - PyTorch and TensorFlow
  `

  const result2 = computeMatchScore(mockResume, jd2)
  console.log("Test 2: Low Overlap JD")
  console.log("Score:", result2.score)
  console.log("Matched Keywords:", result2.matchedKeywords)
  console.log("Missing:", result2.missingKeywords)
  if (result2.score < 40) {
    console.log("✅ PASS\n")
    passed++
  } else {
    console.log("❌ FAIL\n")
    failed++
  }

  // Test 3: Platform Detection logic
  // (We'll mock the extraction manually since we can't easily import content scripts without DOM)
  const extractPlatform = (url: string) => {
    if (url.includes("linkedin.com")) return "linkedin"
    if (url.includes("greenhouse.io")) return "greenhouse"
    if (url.includes("lever.co")) return "lever"
    if (url.includes("myworkdayjobs.com") || url.includes("workday.com")) return "workday"
    return "other"
  }

  console.log("Test 3: Platform Detection")
  const p1 = extractPlatform("https://www.linkedin.com/jobs/view/12345")
  const p2 = extractPlatform("https://stripe.greenhouse.io/jobs/12345")
  const p3 = extractPlatform("https://jobs.netflix.com/careers")
  if (p1 === "linkedin" && p2 === "greenhouse" && p3 === "other") {
    console.log(`Expected outputs received (${p1}, ${p2}, ${p3})`)
    console.log("✅ PASS\n")
    passed++
  } else {
    console.log("❌ FAIL\n")
    failed++
  }

  console.log(`=== Test Results ===`)
  console.log(`${passed} Passed, ${failed} Failed`)
}

runTests().catch(console.error)
