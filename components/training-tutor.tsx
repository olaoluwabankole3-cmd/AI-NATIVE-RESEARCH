"use client";
import {useEffect,useState,type FormEvent} from "react";
import type {TutorMode,TutorResult} from "@/lib/training-tutor";
type Module={id:string;title:string;position:number;covered:boolean};
type Context={id:string;title:string;position:number;covered:boolean;updatedAt:string;hasNotes:boolean};
const input="mt-1.5 w-full min-w-0 rounded-xl border border-white/15 bg-[#0b1110] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-200/60";
const button="min-h-11 rounded-xl border border-emerald-200/25 px-4 py-2 text-xs font-semibold text-emerald-100 disabled:opacity-40";
export function TrainingTutor({communityId,modules}:{communityId:string;modules:Module[]}){
 const [enabled,setEnabled]=useState(false),[allowPreview,setAllowPreview]=useState(false),[canEdit,setCanEdit]=useState(false);
 const [draftEnabled,setDraftEnabled]=useState(false),[draftPreview,setDraftPreview]=useState(false),[guidance,setGuidance]=useState(""),[ownerConsent,setOwnerConsent]=useState(false);
 const [mode,setMode]=useState<TutorMode>("EXPLAIN"),[moduleId,setModuleId]=useState(""),[question,setQuestion]=useState(""),[consent,setConsent]=useState(false);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [answer,setAnswer]=useState<{result:TutorResult;context:Context;question:string;mode:TutorMode}|null>(null);
 const [followUp,setFollowUp]=useState(false);
 const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/tutor";
 const available=modules.filter(m=>m.covered||allowPreview||(canEdit&&mode==="TEACHING_ASSISTANT"));
 const selected=available.find(m=>m.id===moduleId)??available[0];
 async function load(){
   setLoading(true);setError("");setEnabled(false);setCanEdit(false);
   try{
     const r=await fetch(endpoint,{cache:"no-store"}),p=await r.json();
     if(!r.ok)throw Error(p.error||"Tutor settings unavailable.");
     setEnabled(p.enabled===true);setAllowPreview(p.allowPreview===true);setCanEdit(p.canEdit===true);
     setDraftEnabled(p.enabled===true);setDraftPreview(p.allowPreview===true);setGuidance(p.guidance??"");setOwnerConsent(false);
   }catch(e){setError(e instanceof Error?e.message:"Tutor unavailable.");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[communityId]);
 async function save(e:FormEvent){
   e.preventDefault();if(busy||loading||!canEdit)return;
   setBusy(true);setMessage("");setAnswer(null);
   try{
     const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"settings",enabled:draftEnabled,allowPreview:draftPreview,guidance,providerConsent:ownerConsent})}),p=await r.json();
     if(!r.ok)throw Error(p.error||"Could not save settings.");
     await load();setMessage("Tutor settings saved.");
   }catch(e){setMessage(e instanceof Error?e.message:"Could not save settings.");}finally{setBusy(false);}
 }
 async function ask(e:FormEvent){
   e.preventDefault();if(busy||loading||!enabled||!selected||!consent)return;
   const submittedQuestion=question.trim();setBusy(true);setMessage("");
   const previous=followUp&&answer?.context.id===selected.id&&answer.mode===mode
     ? {moduleId:selected.id,updatedAt:answer.context.updatedAt,mode,question:answer.question,answer:answer.result.answer}:undefined;
   try{
     const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"ask",moduleId:selected.id,mode,question:submittedQuestion,providerConsent:consent,previous})}),p=await r.json();
     if(!r.ok||!p.result||!p.context)throw Error(p.error||"Tutor did not return a lesson.");
     setAnswer({result:p.result,context:p.context,question:submittedQuestion,mode});
     setQuestion("");setFollowUp(false);setConsent(false);
   }catch(e){setMessage(e instanceof Error?e.message:"Tutor unavailable.");}finally{setBusy(false);}
 }
 return <section id="training-ai-tutor" aria-labelledby="training-ai-title" className="class-section">
   <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="training-ai-title" className="mt-1 text-xl font-semibold">Your classroom tutor</h2><p className="mt-2 text-sm leading-6 text-white/55">Ask about a specific module, practise a concept or revise covered lessons.</p></div><span className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/65">{loading?"Loading":enabled?"Enabled by lecturer":"Not enabled"}</span></div>
   {error&&<p role="alert" className="mt-3 text-sm text-amber-100">{error}</p>}
   <button type="button" className="class-refresh" aria-label="Refresh this section" title="Refresh" disabled={busy||loading} onClick={()=>{setAnswer(null);void load();}}><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true"><path d="M20 10a8 8 0 1 0-1 6M20 4v6h-6"/></svg></button>
   {canEdit&&<details className="mt-4 rounded-xl border border-white/10 p-4"><summary className="cursor-pointer text-sm font-semibold">Lecturer controls</summary>
     <form onSubmit={save} className="mt-4 space-y-3">
       <fieldset disabled={busy||loading} className="space-y-3 disabled:opacity-50">
         <label className="flex items-start gap-2 text-sm"><input className="mt-1 accent-emerald-200" type="checkbox" checked={draftEnabled} onChange={e=>{setDraftEnabled(e.target.checked);setOwnerConsent(false);}}/>Enable AI tutoring for approved classroom members</label>
         <label className="flex items-start gap-2 text-sm"><input className="mt-1 accent-emerald-200" type="checkbox" checked={draftPreview} onChange={e=>setDraftPreview(e.target.checked)}/>Allow students to preview upcoming modules</label>
         <label className="block text-xs">Teaching guidance<textarea className={input} rows={4} maxLength={2000} value={guidance} onChange={e=>setGuidance(e.target.value)} placeholder="Teaching level, preferred examples, language and instructional style"/></label>
         {draftEnabled&&<label className="flex items-start gap-2 text-xs leading-5 text-white/70"><input type="checkbox" className="mt-1 accent-emerald-200" checked={ownerConsent} onChange={e=>setOwnerConsent(e.target.checked)} required/>I authorize the configured external AI providers to process selected course materials and learner questions. Do not publish confidential or personal student data for AI processing.</label>}
         <button type="submit" className={button} disabled={draftEnabled&&!ownerConsent}>Save lecturer settings</button>
       </fieldset>
     </form>
   </details>}
   {!enabled&&!loading&&!error&&<p className="mt-4 rounded-xl border border-dashed border-white/10 p-4 text-sm text-white/55">{canEdit?"Enable the tutor in Lecturer controls when your materials are ready.":"Your lecturer has not enabled AI tutoring yet."}</p>}
   {enabled&&!error&&<form onSubmit={ask} className="mt-4 space-y-3">
     <fieldset disabled={busy||loading} className="space-y-3 disabled:opacity-50">
       <div className="grid gap-3 sm:grid-cols-2">
         <label className="block text-xs">Study mode<select className={input} value={mode} onChange={e=>{setMode(e.target.value as TutorMode);setAnswer(null);}}><option value="EXPLAIN">Explain a concept</option><option value="PRACTICE">Guided practice</option><option value="REVISION">Revision &amp; knowledge check</option>{canEdit&&<option value="TEACHING_ASSISTANT">Teaching assistant</option>}</select></label>
         <label className="block text-xs">Syllabus module<select className={input} required value={selected?.id??""} onChange={e=>{setModuleId(e.target.value);setAnswer(null);}}>{!available.length&&<option value="">No available modules</option>}{available.map(m=><option key={m.id} value={m.id}>{m.position}. {m.title} · {m.covered?"Covered":"Upcoming preview"}</option>)}</select></label>
       </div>
       {!available.length&&<p className="text-xs text-amber-100">No eligible module yet. Ask your lecturer to publish and mark a module covered.</p>}
       {answer&&answer.context.id===selected?.id&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={followUp} onChange={e=>{setFollowUp(e.target.checked);setConsent(false);}}/>Include my last question and the tutor’s answer in this follow-up</label>}
       <label className="block text-xs">What would you like help with?<textarea className={input} rows={3} required minLength={2} maxLength={2000} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Explain this concept using a simple example…"/></label>
       <label className="flex items-start gap-2 text-xs leading-5 text-white/65"><input type="checkbox" className="mt-1 accent-emerald-200" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>Send my question and selected module to the configured AI provider. Avoid entering private personal information. Converge does not save this conversation.</label>
       <button type="submit" className="min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-semibold text-[#0b1710] disabled:opacity-40" disabled={!selected||!consent||question.trim().length<2}>{busy?"Preparing lesson…":"Ask AI tutor"}</button>
     </fieldset>
   </form>}
   {answer&&<article className="mt-5 min-w-0 rounded-xl border border-emerald-200/15 bg-black/10 p-4" aria-live="polite">
     <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200">AI-generated learning response · Not lecturer-approved</p>
     <h3 className="mt-2 break-words text-sm font-semibold">Module {answer.context.position}: {answer.context.title}</h3>
     <p className="mt-1 text-xs text-white/55">{answer.context.covered?"Covered in class":"Upcoming preview — not yet taught"} · Module snapshot {new Date(answer.context.updatedAt).toLocaleString()}</p>
     {!answer.context.hasNotes&&<p className="mt-2 text-xs text-amber-100">Only learning objectives were provided; no lecture notes are available.</p>}
     <p className="mt-3 break-words text-xs text-white/60">Question: {answer.question}</p>
     <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-white/85">{answer.result.answer}</p>
     {answer.result.quotes.length>0?<div className="mt-4 border-t border-white/10 pt-3"><h4 className="text-xs font-semibold text-emerald-200">Exact excerpts from the selected module</h4>{answer.result.quotes.map((q,i)=><blockquote key={i} className="mt-2 border-l-2 border-emerald-200/30 pl-3 text-xs leading-5 whitespace-pre-wrap break-words text-white/70">{q.text}<span className="mt-1 block text-white/45">{q.field==="objectives"?"Learning objectives":"Study notes"}</span></blockquote>)}</div>:<p className="mt-3 text-xs text-white/50">No exact course excerpt was provided by the AI.</p>}
     {answer.result.additional&&<div className="mt-4 rounded-lg border border-amber-200/15 p-3"><h4 className="text-xs font-semibold text-amber-100">Additional general knowledge — not verified course content</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm text-white/70">{answer.result.additional}</p></div>}
     {answer.result.nextStep&&<div className="mt-4"><h4 className="text-xs font-semibold text-emerald-200">Try this next</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm text-white/70">{answer.result.nextStep}</p></div>}
     <button type="button" className={button+" mt-4"} onClick={()=>setAnswer(null)}>Clear response</button>
   </article>}
   {message&&<p role="status" className="mt-3 text-xs text-emerald-100">{message}</p>}
 </section>;
}
