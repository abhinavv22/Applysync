# 🧪 ApplySync QA Test Script

This script outlines the real-world scenarios to validate the end-to-end functionality of ApplySync before an official launch. It also breaks down the "Human Behavior Simulation" parameters we use to ensure high reliability and low risk of triggering bot-blocks on major Applicant Tracking Systems (ATS).

---

## 🤖 1. Human Behavior Simulation Parameters 
*You can use these details for your marketing or technical documentation to show users why ApplySync is safe to use.*

ApplySync doesn't just jam data into the page. To an ATS (like Workday or Greenhouse) and their bot-protection layers (Cloudflare, reCAPTCHA), the extension acts exactly like a very fast human. We achieve this using the following parameters:

1. **Native Value Setters bypass React Blocks**: Modern sites use React. If you just set `input.value = "John"`, React doesn't notice and the form submits empty. We bypass this by executing `Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set`, updating the core DOM node beneath the React wrapper so the site thinks the user physically typed it.
2. **Event Sequencing**: Every keystroke simulation follows the exact DOM sequence a human makes: `Focus` -> `Input` -> `Change` -> `Blur`. 
3. **Paced Visual Iteration (300ms Delay)**: Instead of filling 50 fields in 1 millisecond (which instantly flags as a bot), the `Orchestrator` uses the `fillFormFieldsAnimated` function. It pauses for a variable 300ms between each field.
4. **Smooth Action Scrolling**: The extension uses `element.scrollIntoView({ behavior: "smooth", block: "center" })` with a 150ms pre-delay so that the viewport physically moves to the field before data is entered, mimicking eye-tracking and cursor scrolling.
5. **PDF DataTransfer Spoofing**: We construct a synthetic `DataTransfer` object to mimic a real OS-level file drag-and-drop onto the `<input type="file">` element.

---

## 📋 2. Real-World Testing Scenarios

### Scenario 1: The Modern ATS (Greenhouse / Lever)
**Goal:** Verify complex field mapping and Resume injection.
1. Navigate to a standard Greenhouse or Lever application (e.g., Stripe, Figma, Vercel job board).
2. Open the ApplySync Side Panel. The **Company Logo** and **Match Score** should immediately populate in the header.
3. Click **Quick Fill**.
4. **Expected Result:** Standard fields (Name, Email, Phone, LinkedIn URL) fill instantly. The AI maps the resume to any custom questions (e.g. "What is your strongest programming language?").
5. Locate the Resume/CV file upload button. Check that your PDF is successfully auto-attached.

### Scenario 2: The Legacy ATS (Workday)
**Goal:** Verify multi-page Orchestrator automation.
1. Navigate to a Workday job application.
2. Skip the "Autofill with Resume" button provided by Workday (it usually parses badly).
3. Open ApplySync Side Panel and click **Start Orchestrator**.
4. **Expected Result:** The extension should fill the first page (My Information), pause, successfully detect and click the "Next / Save and Continue" button, wait for page load, and resume filling "My Experience". It should strictly stop and warn you if it sees a "Submit / Review" button at the very end.

### Scenario 3: The Missing Requirements Warning
**Goal:** Test AI boundaries and the Side Panel Warning System.
1. Purposefully edit your Master Resume in the Options page to remove all mention of a specific skill (e.g., "Python") or required data element (like Portfolio URL).
2. Navigate to an application that strictly requires that.
3. Run **Quick Fill**.
4. **Expected Result:** The AI should not make up fake data. The Side Panel checklist should highlight the field with a striking **amber ⚠️ Missing: Manual input required** icon. The field on the webpage should receive a red Ghost Highlight.

### Scenario 4: AI Context Tailoring (Cover Letters & Summary)
**Goal:** Validate GPT-4o proxy integration and context awareness.
1. Find a niche job description (e.g., "Looking for a React developer who loves cats and heavy metal").
2. Ensure the job page is active. Click **Generate Cover Letter** in the Side Panel/Options.
3. **Expected Result:** The generated text must synthesize your actual past experience with the specific, weird nuances of the active job description on the screen.

### Scenario 5: Monetization / Credit Exhaustion bypass
**Goal:** Verify the paywall works correctly.
1. Log into a fresh account (Free Tier - 10 Credits).
2. Go into your Supabase Database directly and edit your profile `credits` to `0`.
3. Try to use Quick Fill on a job.
4. **Expected Result:** The Side Panel switches to the **Paywall State** ("No credits remaining"). The action is blocked. The user is prompted to click "Upgrade to Pro".

### Scenario 6: Premium ROI Dashboard validation
**Goal:** Verify data is recording perfectly to Supabase.
1. Switch your account plan to `pro` via Supabase table editor to bypass the paywall.
2. Successfully apply to 3 different jobs using the extension on different platforms.
3. Open the **ApplySync Options Page** -> click the **ROI** tab.
4. **Expected Result:** Total Fills should be 3. The Money Saved ($25/hr) should reflect roughly $10. The table at the bottom should show the 3 specific companies, Match Scores, and Platforms properly logged.

---

## 🛠️ Post-QA Checklist Before Chrome Web Store
- [ ] No `localhost` or `api.openai.com` URLs hardcoded in client scripts.
- [ ] Supabase RLS (Row Level Security) successfully prevents users from reading other users' Application History.
- [ ] UI maintains layout at exactly 400px width (standard Chrome Side Panel dimension).
