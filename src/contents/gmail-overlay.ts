import type { PlasmoCSConfig } from "plasmo"

export const config: PlasmoCSConfig = {
  matches: ["*://mail.google.com/*"],
  run_at: "document_idle"
}

// ============================================================
// Keyword Dictionaries
// ============================================================

const KEYWORDS = {
  green: ["interview", "schedule a call", "next steps", "pleased to inform", "move forward", "assessment", "technical round", "hiring manager", "offer letter", "congratulations"],
  blue: ["application received", "thank you for applying", "we have received", "successfully submitted", "under review"],
  yellow: ["new job alert", "jobs matching", "recommended for you", "hiring now", "job opening", "we are hiring"],
  red: ["unfortunately", "we regret", "not moving forward", "other candidates", "position has been filled", "not selected"]
}

type ColorTag = "green" | "blue" | "yellow" | "red" | "gray"

function classifyEmail(subject: string, sender: string): ColorTag | null {
  const text = (subject + " " + sender).toLowerCase()
  
  for (const kw of KEYWORDS.green) if (text.includes(kw)) return "green"
  for (const kw of KEYWORDS.blue) if (text.includes(kw)) return "blue"
  for (const kw of KEYWORDS.yellow) if (text.includes(kw)) return "yellow"
  for (const kw of KEYWORDS.red) if (text.includes(kw)) return "red"
  
  return null // Not classified as a job email
}

const DOT_COLORS = {
  green: "#10b981",  // emerald-500
  blue: "#3b82f6",   // blue-500
  yellow: "#eab308", // yellow-500
  red: "#ef4444",    // red-500
  gray: "#6b7280"    // gray-500
}

const STATUS_LABELS = {
  green: "Interview / Next Steps",
  blue: "Application Received",
  yellow: "Job Alert",
  red: "Rejection",
  gray: "Unresponsive"
}

// ============================================================
// DOM Scanning & Injection
// ============================================================

export interface ScannedEmail {
  id: string; // The URL or a unique hash
  sender: string;
  subject: string;
  color: ColorTag;
  status: string;
  timestamp: Date;
  url: string;
}

let scannedEmailsCache: Map<string, ScannedEmail> = new Map();
let scanTimeout: NodeJS.Timeout | null = null;
let isInjecting = false;

function scanAndInject() {
  if (isInjecting) return;
  isInjecting = true;

  try {
    // In Gmail, rows are usually <tr> elements with role="row"
    // The classes change, but `.zA` is traditionally an unread/read row.
    const emailRows = Array.from(document.querySelectorAll('tr[role="row"]'));
    let newFindings = false;

    for (const row of emailRows) {
      // Find the sender
      const senderEl = row.querySelector('.bA4 span') || row.querySelector('[email]');
      // Find the subject
      const subjectEl = row.querySelector('.bog');
      
      if (!senderEl || !subjectEl) continue;

      const sender = senderEl.textContent || "";
      const subject = subjectEl.textContent || "";

      // Quick weed out
      const titleHash = `${sender}-${subject}`;

      const color = classifyEmail(subject, sender);
      
      if (color) {
        // Construct the expected Gmail URL link.
        // We can look for the thread ID in the data-legacy-thread-id attribute or similar.
        const threadId = row.getAttribute('data-legacy-thread-id') || "";
        const emailUrl = threadId ? `https://mail.google.com/mail/u/0/#inbox/${threadId}` : window.location.href;
        
        if (!scannedEmailsCache.has(titleHash)) {
          scannedEmailsCache.set(titleHash, {
             id: threadId || titleHash,
             sender,
             subject,
             color,
             status: STATUS_LABELS[color],
             timestamp: new Date(),
             url: emailUrl
          });
          newFindings = true;
        }

        // Inject the visual dot if it's not already there
        if (!row.querySelector('.applysync-dot') && subjectEl.parentElement) {
          const dot = document.createElement('div');
          dot.className = 'applysync-dot';
          dot.style.cssText = `
            display: inline-block;
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background-color: ${DOT_COLORS[color]};
            margin-right: 8px;
            box-shadow: 0 0 5px ${DOT_COLORS[color]}80;
            vertical-align: middle;
            z-index: 999;
          `;
          dot.title = `ApplySync: ${STATUS_LABELS[color]}`;
          
          subjectEl.parentElement.prepend(dot);
          
          // Apply gentle background and side bar to the entire row
          const rowEl = row as HTMLElement;
          rowEl.style.backgroundColor = `${DOT_COLORS[color]}15`; // ~8% opacity
          rowEl.style.boxShadow = `inset 3px 0 0 0 ${DOT_COLORS[color]}`;
        }
      }
    }

    if (newFindings) {
      // Send bulk payload to background script
      chrome.runtime.sendMessage({
        action: "GMAIL_EMAILS_SCANNED",
        emails: Array.from(scannedEmailsCache.values())
      }).catch(() => {});
    }
  } finally {
    isInjecting = false;
  }
}

// MutationObserver to watch for new emails loading dynamically in the inbox
const observer = new MutationObserver(() => {
  if (scanTimeout) clearTimeout(scanTimeout);
  scanTimeout = setTimeout(scanAndInject, 1500); // 1.5s debounce for UI painting
});

function initGmailOverlay() {
  console.log("[ApplySync] Gmail Overlay Active");
  scanAndInject();
  
  // Watch the main container
  observer.observe(document.body, { 
    childList: true, 
    subtree: true 
  });
}

// Since Gmail acts as a heavy SPA, we just start observing immediately.
initGmailOverlay();
