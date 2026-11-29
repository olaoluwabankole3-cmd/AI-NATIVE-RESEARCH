"use client";
import {useEffect,useState,type FormEvent} from "react";
import type {LearningSignal,FeedbackDraft} from "@/lib/training-learning-analytics";
import type {TutorResult} from "@/lib/training-tutor";
const button="min-h-11 rounded-xl border border-emerald-200/25 px-4 py-2 text-xs font-semibold text-emerald-100 disabled:opacity-40";
const input="mt-2 w-full rounded-xl border border-white/15 bg-[#0b1110] px-3 py-2 text-sm text-white";
export function TrainingLearningAnalytics({communityId}:{communityId:string}){
 const [modules,setModules]=useState<LearningSignal[]>([]),[owner,setOwner]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[selected,setSelected]=useState(""),[consent,setConsent]=useState(false);
 const [plan,setPlan]=useState<{result:TutorResult;context:{title:string;updatedAt:string}}|null>(null);
 const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/learning-analytics";
 const covered=modules.filter(m=>m.covered);
 const module=covered.find(m=>m.id===selected)??covered[0];
 async function load(){
  setLoading(true);setError("");setModules([]);setPlan(null);setOwner(false);
  try{const r=await fetch(endpoint,{cache:"no-store"}),p=await r.json();if(!r.ok||!Array.isArray(p.modules))throw Error(p.error||"Analytics unavailable.");setModules(p.modules);setOwner(p.canEdit===true);}
  catch(e){setError(e instanceof Error?e.message:"Analytics unavailable.");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[communityId]);
 async function revision(e:FormEvent){
  e.preventDefault();if(!module||busy||!consent)return;setBusy(true);setMessage("");setPlan(null);
  try{const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"revision",moduleId:module.id,providerConsent:consent})}),p=await r.json();if(!r.ok||!p.result)throw Error(p.error||"Revision unavailable.");setPlan(p);}
  catch(e){setMessage(e instanceof Error?e.message:"Revision unavailable.");}finally{setBusy(false);}
 }
 return <section id="training-learning-analytics" aria-labelledby="learning-analytics-heading" className="mt-6 min-w-0 scroll-mt-24 rounded-2xl border border-emerald-200/15 bg-[#111a16] p-4 sm:p-6">
 <p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200/70">Learning intelligence</p>
 <h2 id="learning-analytics-heading" className="mt-1 text-xl font-semibold">{owner?"Class learning overview":"Your learning progress"}</h2>
 <p className="mt-2 text-sm leading-6 text-white/55">{owner?"Review aggregate recorded coursework and practice results across modules. No student ranking or ability labels.":"Understand where to focus your next study session using your own recorded results."} Scores are descriptive signals, not proof of mastery. The revision threshold is 70% of recorded points, not a pass mark.</p>
 <button type="button" className={button+" mt-3"} disabled={loading||busy} onClick={()=>void load()}>Refresh learning data</button>
 {loading&&<p role="status" className="mt-3 text-xs text-white/55">Loading learning data…</p>}
 {error&&<p role="alert" className="mt-3 text-sm text-amber-100">{error}</p>}
 <div className="mt-4 space-y-3">{modules.map(m=><article key={m.id} className="rounded-xl border border-white/10 p-3">
  <div className="flex flex-wrap justify-between gap-2"><h3 className="break-words text-sm font-semibold">{m.position}. {m.title}</h3><span className="text-xs text-white/55">{m.covered?"Covered":"Upcoming"}</span></div>
  <div className="mt-3 grid grid-cols-2 gap-3"><div><p className="text-xs text-white/55">Lecturer-graded points</p><p className="mt-1 text-lg font-semibold">{m.assignmentPossible?m.assignmentPoints+" / "+m.assignmentPossible:"No grades"}</p>{m.assignmentPossible>0&&<progress className="h-2 w-full accent-emerald-300" value={m.assignmentPoints} max={m.assignmentPossible} aria-label="Recorded assignment points"/>}<p className="text-xs text-white/45">{m.graded} graded · {m.submitted} submitted</p></div>
  <div><p className="text-xs text-white/55">Practice points</p><p className="mt-1 text-lg font-semibold">{m.practicePossible?m.practicePoints+" / "+m.practicePossible:"No results"}</p>{m.practicePossible>0&&<progress className="h-2 w-full accent-emerald-300" value={m.practicePoints} max={m.practicePossible} aria-label="Recorded practice points"/>}<p className="text-xs text-white/45">{m.practiceAttempts} completed attempts</p></div></div>
  {!owner&&m.overdue>0&&<p className="mt-2 text-xs text-amber-100">{m.overdue} overdue unsubmitted assignment(s)</p>}
  <p className="mt-3 text-xs leading-5 text-white/70">{m.recommendation}</p>
 </article>)}</div>
 {!loading&&!error&&!modules.length&&<p className="mt-3 text-sm text-white/50">No syllabus modules yet.</p>}
 {!owner&&!loading&&!error&&covered.length>0&&<form onSubmit={revision} className="mt-5 space-y-3 rounded-xl border border-emerald-200/15 p-4">
  <h3 className="text-sm font-semibold">Personalized AI revision activity</h3>
  <label className="block text-xs">Covered module<select className={input} value={module?.id??""} disabled={busy} onChange={e=>{setSelected(e.target.value);setPlan(null);}}>{covered.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label>
  <label className="flex items-start gap-2 text-xs leading-5 text-white/65"><input type="checkbox" className="mt-1 accent-emerald-200" checked={consent} required onChange={e=>setConsent(e.target.checked)}/>Send my selected course module and numeric result summary to the configured AI provider. No student name or written submission is sent by this feature.</label>
  <button type="submit" className={button} disabled={busy||!consent}>{busy?"Preparing revision…":"Generate revision activity"}</button>
 </form>}
 {plan&&<article className="mt-4 rounded-xl border border-white/10 p-4"><p className="text-xs font-semibold text-emerald-200">AI-generated activity · {plan.context.title}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{plan.result.answer}</p>{plan.result.additional&&<p className="mt-3 text-xs whitespace-pre-wrap break-words text-amber-100">Additional general knowledge: {plan.result.additional}</p>}{plan.result.quotes.map((q,i)=><blockquote key={i} className="mt-2 border-l-2 border-emerald-200/30 pl-3 text-xs whitespace-pre-wrap break-words text-white/70">Course excerpt: {q.text}</blockquote>)}<p className="mt-3 whitespace-pre-wrap break-words text-xs text-white/65">{plan.result.nextStep}</p><p className="mt-3 text-xs text-white/45">Not a grade or lecturer-approved recommendation.</p></article>}
 {message&&<p role="status" className="mt-3 text-xs text-emerald-100">{message}</p>}
 </section>;
}
export function TrainingFeedbackAssistant({communityId,submissionId,owner}:{communityId:string;submissionId:string;owner:boolean}){
 const [allowed,setAllowed]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[confirm,setConfirm]=useState(false);
 const [draft,setDraft]=useState<FeedbackDraft|null>(null);
 const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/learning-analytics";
 async function load(){
  setLoading(true);setAllowed(false);setDraft(null);setMessage("");
  try{const r=await fetch(endpoint+"?submission="+encodeURIComponent(submissionId),{cache:"no-store"}),p=await r.json();if(!r.ok)throw Error(p.error||"Consent unavailable.");setAllowed(p.allowed===true);}
  catch(e){setMessage(e instanceof Error?e.message:"Consent unavailable.");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[communityId,submissionId]);
 async function action(){
  if(busy||loading||(!allowed&&!confirm)||owner&&!confirm)return;setBusy(true);setDraft(null);setMessage("");
  try{
   const payload=owner?{action:"feedback",submissionId,providerConsent:confirm}:{action:"consent",submissionId,allowed:!allowed};
   const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}),p=await r.json();if(!r.ok)throw Error(p.error||"Request failed.");
   if(owner)setDraft(p.result);else{setAllowed(p.allowed===true);setConfirm(false);setMessage(p.allowed?"AI feedback opt-in recorded.":"Consent withdrawn for future drafts.");}
  }catch(e){setMessage(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);}
 }
 return <div className="mt-3 rounded-lg border border-white/10 p-3 space-y-2">
 <p className="text-xs font-semibold">{owner?"Optional AI feedback assistant":"Optional AI feedback consent"}</p>
 <p className="text-xs text-white/55">{owner?(allowed?"Student has opted in. AI may suggest rubric-based observations, never points or a grade.":"Student has not opted in. Grade manually."):(allowed?"You have opted in for this submission. You may withdraw for future drafts; prior external processing cannot be undone.":"Your lecturer can grade normally without AI. Opting in permits the configured external AI providers to process this written submission and assignment rubric.")}</p>
 {loading?<p className="text-xs">Checking consent…</p>:<>{(owner&&allowed||!owner&&!allowed)&&<label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-1 accent-emerald-200" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>{owner?"I have checked that this submission does not include personal or confidential information and authorize this draft.":"I voluntarily authorize external AI processing of this submission for draft feedback. I can decline without losing access to grading."}</label>}
 {(!owner||allowed)&&<button type="button" className={button} disabled={busy||(owner||!allowed)&&!confirm} onClick={()=>void action()}>{busy?"Processing…":owner?"Generate advisory feedback":allowed?"Withdraw consent":"Opt in for this submission"}</button>}</>}
 {draft&&<div className="mt-3 space-y-2 text-xs"><p className="font-semibold text-amber-100">AI draft — independently review before using</p>{draft.observations.map((o,i)=><div key={i} className="rounded-lg border border-white/10 p-2"><blockquote className="whitespace-pre-wrap break-words text-white/65">{o.excerpt}</blockquote><p className="mt-1 whitespace-pre-wrap break-words">{o.comment}</p></div>)}<p className="whitespace-pre-wrap break-words">{draft.feedback}</p><p className="whitespace-pre-wrap break-words text-white/55">Limitations: {draft.limitations}</p><p className="text-white/55">No score is generated or released. Use your own judgment and grading form.</p></div>}
 {message&&<p role="status" className="text-xs text-emerald-100">{message}</p>}
 </div>;
}
