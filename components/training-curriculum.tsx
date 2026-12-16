"use client";
import { useEffect,useState,type FormEvent } from "react";
import type { ClassSection } from "@/components/training-navigation";
import { TrainingLearningAnalytics } from "@/components/training-learning-analytics";
import { TrainingAssessments } from "@/components/training-assessments";
import { TrainingTutor } from "@/components/training-tutor";
type Module={id:string;title:string;objectives:string;material:string;position:number;covered:boolean};
const blank={title:"",objectives:"",material:"",position:1,covered:false};
const input="mt-1.5 w-full min-w-0 rounded-xl border border-white/15 bg-[#0b1110] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-200/60";
const button="min-h-11 rounded-xl border border-emerald-200/25 px-4 py-2 text-xs font-semibold text-emerald-100 disabled:opacity-40";
export function TrainingCurriculum({communityId,section}:{communityId:string;section:ClassSection}){
  const [modules,setModules]=useState<Module[]>([]);
  const [canEdit,setCanEdit]=useState(false),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
  const [draft,setDraft]=useState(blank),[editing,setEditing]=useState(""),[form,setForm]=useState(false);
  const [error,setError]=useState(""),[message,setMessage]=useState("");
  const [initialized,setInitialized]=useState(false);
  const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/curriculum";
  async function load(){
    setLoading(true);setError("");
    try{
      const res=await fetch(endpoint,{cache:"no-store"}),p=await res.json();
      if(!res.ok||!Array.isArray(p.modules))throw Error(p.error||"Curriculum unavailable.");
      setInitialized(true);setModules(p.modules);setCanEdit(p.canEdit===true);
    }catch(e){setError(e instanceof Error?e.message:"Could not load curriculum.");}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[communityId]);
  function start(module?:Module){
    setEditing(module?.id??"");
    setDraft(module?{title:module.title,objectives:module.objectives,material:module.material,position:module.position,covered:module.covered}:{...blank,position:Math.min(200,Math.max(0,...modules.map(m=>m.position))+1)});
    setMessage("");setForm(true);
    requestAnimationFrame(()=>document.getElementById("module-title")?.focus());
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!canEdit||saving||loading)return;setSaving(true);setMessage("");
    try{
      const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...draft,moduleId:editing})}),p=await res.json();
      if(!res.ok||!p.module)throw Error(p.error||"Could not save module.");
      setForm(false);await load();setMessage("Syllabus module saved.");
    }catch(e){setMessage(e instanceof Error?e.message:"Could not save module.");}
    finally{setSaving(false);}
  }
  return <>
  <div className="class-pane" hidden={section!=="training-curriculum" && (initialized || section==="community-conversations")}>
  <section id="training-curriculum" aria-labelledby="training-curriculum-title" className="class-section">
    <div className="flex flex-wrap items-start justify-between gap-3"><div>

      <h2 id="training-curriculum-title" className="mt-1 text-xl font-semibold">Lessons</h2>
      <p className="mt-2 text-sm leading-6 text-white/55">{canEdit?"Publish study notes and mark the modules you’ve taught.":"Open a module for objectives and study notes."}</p>
    </div>{canEdit&&<button type="button" className={button+" class-primary"} onClick={()=>start()} disabled={form||saving||loading||modules.length>=200}>+ Add module</button>}</div>
    {loading&&<p role="status" className="mt-3 text-xs text-white/55">Loading syllabus…</p>}
    {error&&<p role="alert" className="mt-3 text-xs text-amber-100">{error}</p>}
    <button type="button" className="class-refresh" aria-label="Refresh this section" title="Refresh" onClick={()=>void load()} disabled={loading||saving||form}><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true"><path d="M20 10a8 8 0 1 0-1 6M20 4v6h-6"/></svg></button>
    {!loading&&!error&&modules.length>0&&<div className="mt-3">
      <div className="flex justify-between gap-2 text-xs text-white/65"><span>Class coverage</span><span>{modules.filter(m=>m.covered).length} of {modules.length} modules covered</span></div>
      <progress aria-label="Class coverage" max={Math.max(modules.length,1)} value={modules.filter(m=>m.covered).length} className="mt-2 h-1 w-full"/>
    </div>}
    {canEdit&&form&&<form onSubmit={save} className="mt-4 space-y-3 rounded-xl border border-emerald-200/15 p-4">
      <h3 className="text-sm font-semibold">{editing?"Edit module":"Publish module"}</h3>
      <fieldset disabled={saving||loading} className="space-y-3 disabled:opacity-50">
        <div className="grid gap-3 sm:grid-cols-[100px_minmax(0,1fr)]"><label className="text-xs">Order<input className={input} type="number" min={1} max={200} required value={draft.position} onChange={e=>setDraft(d=>({...d,position:Number(e.target.value)}))}/></label><label className="text-xs">Module title<input id="module-title" className={input} required maxLength={180} value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/></label></div>
        <label className="block text-xs">Learning objectives<textarea className={input} required maxLength={4000} rows={3} value={draft.objectives} onChange={e=>setDraft(d=>({...d,objectives:e.target.value}))}/></label>
        <label className="block text-xs">Study notes / reading material<textarea className={input} maxLength={12000} rows={5} value={draft.material} onChange={e=>setDraft(d=>({...d,material:e.target.value}))}/></label>
        <label className="flex items-center gap-2 text-xs"><input className="accent-emerald-200" type="checkbox" checked={draft.covered} onChange={e=>setDraft(d=>({...d,covered:e.target.checked}))}/>This module has been covered in class</label>
        <div className="flex flex-wrap gap-2"><button type="submit" className="min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-semibold text-[#0b1710]">{saving?"Saving…":"Save module"}</button><button type="button" className={button} onClick={()=>setForm(false)}>Cancel</button></div>
      </fieldset>
    </form>}
    {!loading&&!error&&!form&&!modules.length&&<p className="mt-4 text-sm text-white/50">{canEdit?"Choose Add module to publish your first lesson.":"Your lecturer has not published the syllabus yet."}</p>}
    <div className="mt-4 space-y-2">{modules.map(m=><details key={m.id} className="rounded-xl border border-white/10 bg-black/10 p-3 sm:p-4">
      <summary className="cursor-pointer break-words text-sm font-semibold"><span className="mr-2 text-emerald-200/70">{String(m.position).padStart(2,"0")}</span>{m.title}<span className="ml-2 text-xs font-normal text-white/55">· {m.covered?"Covered":"Upcoming"}</span></summary>
      <div className="mt-3 space-y-2 text-sm text-white/70"><p className="text-xs font-semibold text-emerald-200">Learning objectives</p><p className="whitespace-pre-wrap break-words">{m.objectives}</p><p className="text-xs font-semibold text-emerald-200">Study notes</p><p className="whitespace-pre-wrap break-words">{m.material||"No notes published yet."}</p>{canEdit&&<button type="button" className={button} disabled={saving||form} onClick={()=>start(m)}>Edit lesson</button>}</div>
    </details>)}</div>
    {message&&<p role="status" className="mt-3 text-xs text-emerald-100">{message}</p>}
  </section>
  </div>
  {initialized && <>
    <div className="class-pane" hidden={section!=="training-ai-tutor"}>
      <TrainingTutor communityId={communityId} modules={modules}/>
    </div>
    <div className="class-pane" hidden={section!=="training-assessments"}>
      <TrainingAssessments communityId={communityId} modules={modules}/>
    </div>
    <div className="class-pane" hidden={section!=="training-learning-analytics"}>
      <TrainingLearningAnalytics communityId={communityId}/>
    </div>
  </>}
  </>;
}
