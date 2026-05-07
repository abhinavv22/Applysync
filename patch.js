const fs = require('fs');

let code = fs.readFileSync('src/sidepanel.tsx', 'utf8');

// 1. Add states
const statesHook = `  const [scanningJobs, setScanningJobs] = useState(false)
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null)
  const [resumeData, setResumeData] = useState<ResumeData | null>(null)

  // Phase 3, 4 & 5 States
  const [appState, setAppState] = useState<"filling" | "post_apply">("filling")
  const [appliedJobId, setAppliedJobId] = useState<string | null>(null)
  const [interviewQuestions, setInterviewQuestions] = useState<any[] | null>(null)
  const [isGeneratingInterview, setIsGeneratingInterview] = useState(false)
  const [salaryNegotiation, setSalaryNegotiation] = useState<any | null>(null)
  const [isGeneratingSalary, setIsGeneratingSalary] = useState(false)
  const [activeTab, setActiveTab] = useState<"workflow" | "inbox">("workflow")
  const [inboxEmails, setInboxEmails] = useState<any[]>([])

  useEffect(() => {
    if (activeTab === "inbox") {
       chrome.runtime.sendMessage({ action: "GET_GMAIL_INBOX" }).then(res => {
          if (res?.success) setInboxEmails(res.emails || [])
       }).catch(() => {})
    }
  }, [activeTab])
`;

code = code.replace(`  const [scanningJobs, setScanningJobs] = useState(false)\n  const [matchResult, setMatchResult] = useState<MatchResult | null>(null)\n  const [resumeData, setResumeData] = useState<ResumeData | null>(null)`, statesHook);

// 2. Clear state on wipe
const clearStateHook = `                    setMatchResult(null)
                    setShowHealthCheck(false)
                    setAppState("filling")
                    setInterviewQuestions(null)
                    setAppliedJobId(null)
                    setSalaryNegotiation(null)`;

code = code.replace(`                    setMatchResult(null)\n                    setShowHealthCheck(false)`, clearStateHook);

// 3. Middle Content
const layoutStartStr = `        ) : (
          <div className="p-5 pb-24">
            {/* 2. Middle Content (Dynamic) */}
            {jobContext ? (`

const newLayoutStart = `        ) : (
          <div className="flex flex-col h-full">
            <div className="flex border-b border-white/5 bg-surface-950 px-5 pt-3 shrink-0">
               <button 
                 onClick={() => setActiveTab("workflow")}
                 className={\`flex-1 pb-3 text-[11px] font-bold uppercase tracking-wider transition-colors border-b-2 \${activeTab === 'workflow' ? 'text-brand-400 border-brand-400' : 'text-white/40 hover:text-white/80 border-transparent'}\`}>
                 Workflow
               </button>
               <button 
                 onClick={() => setActiveTab("inbox")}
                 className={\`flex-1 pb-3 text-[11px] font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 border-b-2 \${activeTab === 'inbox' ? 'text-brand-400 border-brand-400' : 'text-white/40 hover:text-white/80 border-transparent'}\`}>
                 Inbox
                 {inboxEmails.length > 0 && <span className="bg-brand-500 text-white rounded-full px-1.5 py-0.5 text-[9px] leading-none">{inboxEmails.length}</span>}
               </button>
            </div>
            
            <div className="p-5 pb-24 overflow-y-auto custom-scrollbar flex-1">
              {activeTab === "inbox" ? (
                <div className="space-y-3 animate-fade-in">
                  <div className="mb-4 text-center">
                    <h2 className="text-sm font-bold text-white">Gmail Job Inbox</h2>
                    <p className="text-[10px] text-white/50">Automatically synced career updates</p>
                  </div>
                  {inboxEmails.length === 0 ? (
                    <div className="text-center py-10 opacity-50">
                      <p className="text-xs">No job emails scanned yet.</p>
                      <p className="text-[10px]">Open Gmail to sync.</p>
                    </div>
                  ) : (
                    inboxEmails.map(email => (
                      <div key={email.id} className="bg-surface-900 border border-white/5 rounded-lg p-3 hover:border-white/10 transition-colors">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] font-bold text-white truncate pr-2">{email.sender}</span>
                          <span className="text-[9px] text-white/40 whitespace-nowrap">
                            {new Date(email.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                        <p className="text-[10px] text-white/60 truncate mb-3">{email.subject}</p>
                        
                        <div className="flex items-center justify-between mt-auto">
                          <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full" 
                            style={{ 
                              color: email.color === "green" ? "#34d399" : email.color === "blue" ? "#60a5fa" : email.color === "red" ? "#f87171" : email.color === "yellow" ? "#facc15" : "#9ca3af",
                              backgroundColor: email.color === "green" ? "rgba(52,211,153,0.1)" : email.color === "blue" ? "rgba(96,165,250,0.1)" : email.color === "red" ? "rgba(248,113,113,0.1)" : email.color === "yellow" ? "rgba(250,204,21,0.1)" : "rgba(156,163,175,0.1)"
                             }}>
                            {email.status}
                          </span>
                          
                          <a href={email.url} target="_blank" rel="noopener noreferrer" className="text-[10px] font-medium text-brand-400 hover:text-brand-300">
                            Open &rarr;
                          </a>
                        </div>
                        
                        {(email.color === "yellow" || email.color === "blue") && (
                          <div className="mt-3 pt-3 border-t border-white/5">
                            <button
                              onClick={() => {
                                if (userPlan === "free") window.open(chrome.runtime.getURL("options.html#roi"), "_blank")
                                else chrome.tabs.create({ url: email.url })
                              }}
                              className="w-full text-center text-[10px] font-bold text-brand-400 hover:text-brand-300 transition-colors bg-brand-500/10 hover:bg-brand-500/20 py-1.5 rounded"
                            >
                              🚀 Autofill this Application
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <>
                  {/* 2. Middle Content (Dynamic) */}
             {appState === "post_apply" ? (
               <div className="py-8 animate-fade-in flex flex-col items-center justify-center text-center">
                 <div className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 mb-4 shadow-[0_0_30px_rgba(52,211,153,0.3)] border border-emerald-500/50">
                   <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>
                 </div>
                 <h2 className="text-lg font-bold text-white mb-2">Application Logged</h2>
                 <p className="text-[11px] text-white/50 mb-8 max-w-[85%]">Great job. Now let's securely prepare for the interview using your specific resume context and this job's description.</p>

                 {interviewQuestions ? (
                   <div className="w-full text-left space-y-3">
                     <h3 className="text-[11px] font-bold text-brand-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                       <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                       Interview Story Bank
                     </h3>
                     {interviewQuestions.map((q, idx) => (
                       <details key={idx} className="group bg-surface-900 border border-white/5 rounded-lg overflow-hidden [&_summary::-webkit-details-marker]:hidden shadow-sm">
                         <summary className="cursor-pointer p-3.5 text-[11px] font-medium text-white/90 flex justify-between items-center hover:bg-white/5 transition-colors">
                           <span className="pr-4">{q.question}</span>
                           <svg className="w-4 h-4 text-white/30 group-open:rotate-180 transition-transform shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9" /></svg>
                         </summary>
                         <div className="p-3.5 pt-0 text-[10px] text-white/70 leading-relaxed border-t border-white/5 bg-surface-950/80 whitespace-pre-wrap">
                           {q.answer.replace(/\\\\n/g, '\\n')}
                         </div>
                       </details>
                     ))}
                   </div>
                 ) : (
                   <button
                     disabled={isGeneratingInterview || !appliedJobId}
                     onClick={async () => {
                        setIsGeneratingInterview(true)
                        try {
                           const res = await chrome.runtime.sendMessage({
                             action: "INTERVIEW_PREP_REQUEST",
                             jobInfo: jobContext,
                             userId: auth.user?.id
                           })
                           if (res?.success) {
                             setInterviewQuestions(res.result)
                             import("~/lib/auth").then(({ updateInterviewPrep }) => {
                               if (appliedJobId) updateInterviewPrep(appliedJobId, res.result)
                             })
                           }
                        } catch {}
                        setIsGeneratingInterview(false)
                     }}
                     className="w-full py-3.5 rounded-xl font-bold text-sm bg-brand-600 text-white hover:bg-brand-500 shadow-[0_0_20px_rgba(99,102,241,0.3)] border border-brand-500/50 flex items-center justify-center gap-2 transition-all disabled:opacity-50">
                     {isGeneratingInterview ? (
                        <><svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg> Generating Stories...</>
                     ) : (
                        <><svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg> Generate Interview Prep</>
                     )}
                   </button>
                 )}

                 {salaryNegotiation ? (
                   <div className="w-full text-left space-y-3 mt-6">
                     <h3 className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                       <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
                       Salary Negotiation Playbook
                     </h3>

                     <div className="bg-surface-900 border border-emerald-500/20 rounded-lg p-3.5 mb-3">
                       <p className="text-[10px] text-white/50 mb-2 font-semibold uppercase">Your Leverage Points:</p>
                       <ul className="list-disc pl-4 text-[11px] text-white/80 space-y-1">
                         {salaryNegotiation.leveragePoints.map((pt, i) => <li key={i}>{pt}</li>)}
                       </ul>
                     </div>

                     {salaryNegotiation.scripts.map((s, idx) => (
                       <details key={idx} className="group bg-surface-900 border border-white/5 rounded-lg overflow-hidden [&_summary::-webkit-details-marker]:hidden shadow-sm">
                         <summary className="cursor-pointer p-3.5 text-[11px] font-medium text-white/90 flex justify-between items-center hover:bg-white/5 transition-colors">
                           <span className="pr-4">{s.context}</span>
                           <svg className="w-4 h-4 text-white/30 group-open:rotate-180 transition-transform shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9" /></svg>
                         </summary>
                         <div className="p-3.5 pt-0 text-[10px] text-white/70 leading-relaxed border-t border-white/5 bg-surface-950/80 whitespace-pre-wrap relative group/copy">
                            <button onClick={(e) => { e.preventDefault(); navigator.clipboard.writeText(s.script) }} className="absolute top-2 right-2 bg-surface-800 border border-white/10 text-white/70 px-2 py-1 rounded shadow text-[9px] opacity-0 group-hover/copy:opacity-100 transition-opacity hover:bg-surface-700 hover:text-white">Copy</button>
                            {s.script.replace(/\\\\n/g, '\\n')}
                         </div>
                       </details>
                     ))}
                   </div>
                 ) : (
                   <button
                     disabled={isGeneratingSalary || !appliedJobId}
                     onClick={async () => {
                        setIsGeneratingSalary(true)
                        try {
                           const res = await chrome.runtime.sendMessage({
                             action: "SALARY_NEGOTIATION_REQUEST",
                             jobTitle: jobContext?.title,
                             companyName: jobContext?.company,
                             userId: auth.user?.id
                           })
                           if (res?.success) {
                             setSalaryNegotiation(res.result)
                           }
                        } catch {}
                        setIsGeneratingSalary(false)
                     }}
                     className="w-full py-3.5 rounded-xl font-bold text-sm bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 border border-emerald-500/30 flex items-center justify-center gap-2 transition-all disabled:opacity-50 mt-4">
                     {isGeneratingSalary ? (
                        <><svg className="w-4 h-4 animate-spin text-emerald-400" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg> Drafting Playbook...</>
                     ) : (
                        <><svg className="w-4 h-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg> Generate Salary Playbook</>
                     )}
                   </button>
                 )}
               </div>
            ) : jobContext ? (`

code = code.replace(layoutStartStr, newLayoutStart);

// 4. Submit trigger layout replacement
const submitTriggerOld = `                                if (auth.user && jobContext) {
                                  import("~/lib/auth").then(async ({ logApplication }) => {
                                      await logApplication(auth.user!.id, jobContext.title || "Unknown Job", jobContext.company || "Unknown Company", jobContext.platform || "other", response.jobUrl, matchResult?.score || 0)
                                  })
                                }`;

const submitTriggerNew = `                                if (auth.user && jobContext) {
                                  import("~/lib/auth").then(async ({ logApplication }) => {
                                      const id = await logApplication(auth.user!.id, jobContext.title || "Unknown Job", jobContext.company || "Unknown Company", jobContext.platform || "other", response.jobUrl, matchResult?.score || 0)
                                      if (id) setAppliedJobId(id)
                                  })
                                }
                                setAppState("post_apply")`;

code = code.replace(submitTriggerOld, submitTriggerNew);

// 5. Layout end
const layoutEndStr = `               )}
             </div>
          )}
        </div>
      )}
    </div>
  )
}`;

const layoutEndNew = `               )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}`;

code = code.replace(layoutEndStr, layoutEndNew);

fs.writeFileSync('src/sidepanel.tsx', code);
console.log("Patched successfully!");
