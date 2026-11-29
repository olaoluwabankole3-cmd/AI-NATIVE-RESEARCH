"use client";
import {useEffect,useState,type FormEvent} from "react";
import { TrainingFeedbackAssistant } from "@/components/training-learning-analytics";
import {progressSummary,type Assessment,type AssessmentKind,type Submission,type QuizQuestion} from "@/lib/training-assessments";
type Module={id:string;title:string;position:number;covered:boolean};
const blankQuestion=():QuizQuestion=>({prompt:"",options:["","","",""],correctIndex:0,explanation:""});
const input="mt-1.5 w-full min-w-0 rounded-xl border border-white/15 bg-[#0b1110] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-200/60";
const button="min-h-11 rounded-xl border border-emerald-200/25 px-4 py-2 text-xs font-semibold text-emerald-100 disabled:opacity-40";
const primary="min-h-11 rounded-xl bg-emerald-200 px-4 py-2 text-xs font-semibold text-[#0b1710] disabled:opacity-40";
export function TrainingAssessments({communityId,modules}:{communityId:string;modules:Module[]}){
 const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/assessments";
 const [items,setItems]=useState<Assessment[]>([]),[mine,setMine]=useState<Submission[]>([]),[canEdit,setCanEdit]=useState(false);
 const [active,setActive]=useState<Assessment|null>(null),[submissions,setSubmissions]=useState<Submission[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [form,setForm]=useState(false),[kind,setKind]=useState<AssessmentKind>("ASSIGNMENT"),[moduleId,setModuleId]=useState("");
 const [title,setTitle]=useState(""),[instructions,setInstructions]=useState(""),[rubric,setRubric]=useState(""),[maxPoints,setMaxPoints]=useState(100),[due,setDue]=useState("");
 const [questions,setQuestions]=useState<QuizQuestion[]>([blankQuestion(),blankQuestion()]),[aiConsent,setAiConsent]=useState(false),[confirmed,setConfirmed]=useState(false),[count,setCount]=useState(3);
 const [body,setBody]=useState(""),[answers,setAnswers]=useState<Record<number,number>>({}),[submissionConfirm,setSubmissionConfirm]=useState(false);
 const [grading,setGrading]=useState(""),[points,setPoints]=useState(0),[feedback,setFeedback]=useState(""),[gradeConfirm,setGradeConfirm]=useState(false);
 const [serverNow,setServerNow]=useState("");
 const module=modules.find(m=>m.id===moduleId)??modules[0];
 const progress=progressSummary(items,mine);
 const closed=!!active&&Date.parse(active.due_at)<=Math.max(Date.parse(serverNow)||0,Date.now());
 const current=canEdit?null:submissions[0];
 async function request(payload:unknown){
  const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}),p=await res.json();
  if(!res.ok)throw Error(p.error||"Assessment request failed.");return p;
 }
 async function load(id?:string){
  setLoading(true);setError("");setActive(null);setSubmissions([]);setCanEdit(false);setMine([]);setItems([]);
  setBody("");setAnswers({});setSubmissionConfirm(false);setGrading("");setGradeConfirm(false);
  try{
   const res=await fetch(endpoint,{cache:"no-store"}),p=await res.json();
   if(!res.ok||!Array.isArray(p.assessments)||!Array.isArray(p.submissions))throw Error(p.error||"Assessments unavailable.");
   setItems(p.assessments);setMine(p.submissions);setCanEdit(p.canEdit===true);
   const selection=id??p.assessments[0]?.id;
   if(selection){
    const r=await fetch(endpoint+"?assessment="+encodeURIComponent(selection),{cache:"no-store"}),detail=await r.json();
    if(!r.ok||!detail.assessment||!Array.isArray(detail.submissions))throw Error(detail.error||"Assessment unavailable.");
    setActive(detail.assessment);setSubmissions(detail.submissions);setServerNow(detail.serverNow);
   }
  }catch(e){setError(e instanceof Error?e.message:"Could not load assessments.");}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[communityId]);
 function start(){setForm(true);setKind("ASSIGNMENT");setTitle("");setInstructions("");setRubric("");setDue("");setQuestions([blankQuestion(),blankQuestion()]);setConfirmed(false);setAiConsent(false);setMessage("");}
 function editQuestion(i:number,patch:Partial<QuizQuestion>){setQuestions(q=>q.map((x,j)=>i===j?{...x,...patch}:x));setConfirmed(false);}
 async function draftQuiz(){
  if(busy||!module||!aiConsent)return;setBusy(true);setMessage("");setConfirmed(false);
  try{const p=await request({action:"draft_quiz",moduleId:module.id,count,providerConsent:aiConsent});setQuestions(p.questions);setMessage("AI draft generated. Review each question and answer before publishing.");}
  catch(e){setMessage(e instanceof Error?e.message:"Draft failed.");}finally{setBusy(false);}
 }
 async function publish(e:FormEvent){
  e.preventDefault();if(!module||busy||!confirmed)return;setBusy(true);setMessage("");
  try{
   const p=await request({action:"publish",kind,moduleId:module.id,title,instructions,rubric,maxPoints,dueAt:new Date(due).toISOString(),questions:kind==="PRACTICE"?questions:[],attested:confirmed});
   setForm(false);await load(p.id);setMessage("Assessment published. Its content and deadline are fixed.");
  }catch(e){setMessage(e instanceof Error?e.message:"Publication failed.");}finally{setBusy(false);}
 }
 async function submit(e:FormEvent){
  e.preventDefault();if(!active||busy||!submissionConfirm)return;setBusy(true);setMessage("");
  try{
   await request({action:"submit",assessmentId:active.id,body:active.kind==="ASSIGNMENT"?body:"",answers:active.kind==="PRACTICE"?(active.questions??[]).map((_,i)=>answers[i]):[],attested:submissionConfirm});
   await load(active.id);setMessage("Submission recorded.");
  }catch(e){setMessage(e instanceof Error?e.message:"Submission failed.");}finally{setBusy(false);}
 }
 async function grade(e:FormEvent){
  e.preventDefault();if(!active||busy||!grading||!gradeConfirm)return;setBusy(true);setMessage("");
  try{await request({action:"grade",submissionId:grading,points,feedback,attested:gradeConfirm});await load(active.id);setMessage("Lecturer grade recorded and released to the student.");}
  catch(e){setMessage(e instanceof Error?e.message:"Grading failed.");}finally{setBusy(false);}
 }
 return <section id="training-assessments" aria-labelledby="training-assessments-title" className="mt-6 min-w-0 scroll-mt-24 rounded-2xl border border-emerald-200/15 bg-[#111a16] p-4 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200/70">Coursework · Assessment</p><h2 id="training-assessments-title" className="mt-1 text-xl font-semibold">Assignments &amp; practice</h2><p className="mt-2 text-sm leading-6 text-white/55">Complete coursework and check your understanding of the syllabus.</p></div>{canEdit&&<button type="button" className={primary} disabled={busy||loading||!modules.length||items.length>=100} onClick={start}>+ Publish assessment</button>}</div>
  {loading&&<p role="status" className="mt-3 text-xs text-white/50">Loading assessments…</p>}
  {error&&<p role="alert" className="mt-3 text-sm text-amber-100">{error}</p>}
  <button type="button" className={button+" mt-3"} disabled={busy||loading} onClick={()=>void load(active?.id)}>Refresh assessments</button>
  {!canEdit&&!loading&&!error&&<div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
    {([{label:"Assignments submitted",value:progress.submitted+" / "+progress.assigned},{label:"Assignments graded",value:progress.graded},{label:"Recorded points",value:progress.possible?progress.points+" / "+progress.possible:"—"},{label:"Practice completed",value:progress.practiceCompleted+" / "+progress.practiceAvailable}]).map(x=><div key={x.label} className="rounded-xl border border-white/10 bg-black/10 p-3"><p className="text-[11px] text-white/50">{x.label}</p><p className="mt-1 text-xl font-semibold">{x.value}</p></div>)}
    <p className="col-span-full text-xs text-white/45">Your private progress. Recorded points include only lecturer-graded assignments; practice scores are separate.</p>
  </div>}
  {canEdit&&form&&<form onSubmit={publish} className="mt-4 space-y-3 rounded-xl border border-white/10 p-4">
   <h3 className="text-sm font-semibold">Prepare a new assessment</h3>
   <fieldset disabled={busy||loading} className="space-y-3 disabled:opacity-50" onChange={()=>setConfirmed(false)}>
    <div className="grid gap-3 sm:grid-cols-2">
     <label className="text-xs">Type<select className={input} value={kind} onChange={e=>setKind(e.target.value as AssessmentKind)}><option value="ASSIGNMENT">Written assignment</option><option value="PRACTICE">Practice quiz</option></select></label>
     <label className="text-xs">Syllabus module<select className={input} required value={module?.id??""} onChange={e=>setModuleId(e.target.value)}>{modules.map(m=><option key={m.id} value={m.id}>{m.position}. {m.title}</option>)}</select></label>
    </div>
    <label className="block text-xs">Title<input className={input} required maxLength={180} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label className="block text-xs">Instructions<textarea className={input} required maxLength={6000} rows={3} value={instructions} onChange={e=>setInstructions(e.target.value)}/></label>
    <label className="block text-xs">Deadline (your local time)<input type="datetime-local" className={input} required value={due} onChange={e=>setDue(e.target.value)}/></label>
    {kind==="ASSIGNMENT"?<>
     <label className="block text-xs">Maximum points<input type="number" min={1} max={100} className={input} required value={maxPoints} onChange={e=>setMaxPoints(Number(e.target.value))}/></label>
     <label className="block text-xs">Grading rubric (visible to students)<textarea className={input} required maxLength={6000} rows={4} value={rubric} onChange={e=>setRubric(e.target.value)} placeholder="Explain the criteria for evaluating submissions."/></label>
    </>:<>
     <div className="rounded-xl border border-emerald-200/15 p-3 space-y-2">
      <p className="text-sm font-semibold">Optional AI-generated draft</p><p className="text-xs text-white/55">Uses the selected syllabus module. Review the answer key and explanations before publishing.</p>
      <label className="block text-xs">Number of draft questions<select className={input} value={count} onChange={e=>setCount(Number(e.target.value))}>{[2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-1 accent-emerald-200" checked={aiConsent} onChange={e=>setAiConsent(e.target.checked)}/>I consent to sending this module to the configured AI provider.</label>
      <button type="button" className={button} disabled={!aiConsent||!module||busy} onClick={()=>void draftQuiz()}>Generate editable quiz draft</button>
     </div>
     {questions.map((q,i)=><div key={i} className="space-y-2 rounded-xl border border-white/10 p-3">
      <div className="flex items-center justify-between"><p className="text-xs font-semibold">Question {i+1}</p>{questions.length>2&&<button type="button" className={button} onClick={()=>{setQuestions(qs=>qs.filter((_,j)=>i!==j));setConfirmed(false);}}>Remove</button>}</div>
      <label className="block text-xs">Question<textarea className={input} required rows={2} maxLength={1000} value={q.prompt} onChange={e=>editQuestion(i,{prompt:e.target.value})}/></label>
      {q.options.map((o,j)=><label className="block text-xs" key={j}>Option {j+1}<input className={input} required maxLength={300} value={o} onChange={e=>editQuestion(i,{options:q.options.map((v,k)=>k===j?e.target.value:v)})}/></label>)}
      <label className="block text-xs">Correct option<select className={input} value={q.correctIndex} onChange={e=>editQuestion(i,{correctIndex:Number(e.target.value)})}>{[0,1,2,3].map(n=><option key={n} value={n}>Option {n+1}</option>)}</select></label>
      <label className="block text-xs">Answer explanation<textarea className={input} required minLength={5} maxLength={1000} value={q.explanation} onChange={e=>editQuestion(i,{explanation:e.target.value})}/></label>
     </div>)}
     <button type="button" className={button} disabled={questions.length>=10} onClick={()=>{setQuestions(q=>[...q,blankQuestion()]);setConfirmed(false);}}>+ Add question</button>
    </>}
   </fieldset>
   <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-1 accent-emerald-200" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed the content, answer key or rubric, and deadline. Published assessments cannot be edited in this release.</label>
   <div className="flex flex-wrap gap-2"><button className={primary} type="submit" disabled={busy||!confirmed||!module}>Publish assessment</button><button className={button} type="button" disabled={busy} onClick={()=>setForm(false)}>Cancel</button></div>
  </form>}
  {!loading&&!error&&!items.length&&<p className="mt-4 rounded-xl border border-dashed border-white/10 p-4 text-sm text-white/55">{canEdit?"Publish your first assignment or practice quiz.":"No assessments have been published yet."}</p>}
  {items.length>0&&<div className="mt-5 space-y-3"><label className="block text-xs">Open assessment<select className={input} disabled={busy||loading} value={active?.id??""} onChange={e=>void load(e.target.value)}><option value="" disabled>Choose assessment</option>{items.map(a=><option key={a.id} value={a.id}>{a.kind==="PRACTICE"?"Practice":"Assignment"} · {a.title}</option>)}</select></label>
   {active&&!error&&<article className="min-w-0 rounded-xl border border-white/10 bg-black/10 p-4">
    <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-200">{active.kind==="PRACTICE"?"Practice quiz · not a formal grade":"Written assignment"}</p>
    <h3 className="mt-1 break-words text-lg font-semibold">{active.title}</h3>
    <p className="mt-2 text-xs text-white/55">{modules.find(m=>m.id===active.module_id)?.title??"Syllabus module"} · {active.max_points} points · Due {new Date(active.due_at).toLocaleString()} {closed?"· Closed":""}</p>
    <p className="mt-3 whitespace-pre-wrap break-words text-sm text-white/80">{active.instructions}</p>
    {active.rubric&&<details className="mt-3 rounded-lg border border-white/10 p-3"><summary className="cursor-pointer text-xs font-semibold">Grading rubric</summary><p className="mt-2 whitespace-pre-wrap break-words text-sm text-white/70">{active.rubric}</p></details>}
    {canEdit?<><h4 className="mt-4 text-sm font-semibold">Submissions ({submissions.length})</h4>
     {active.kind==="PRACTICE"&&<details className="mt-3 rounded-lg border border-white/10 p-3"><summary className="cursor-pointer text-xs">Published answer key</summary>{(active.questions??[]).map((q,i)=><p key={i} className="mt-2 break-words text-xs">{q.prompt} — {"correctIndex" in q?q.options[q.correctIndex]:"Unavailable"}</p>)}</details>}
     {!submissions.length&&<p className="mt-2 text-xs text-white/50">No submissions yet.</p>}
     {submissions.map(s=><div key={s.id} className="mt-3 rounded-lg border border-white/10 p-3">
      <p className="break-words text-sm font-semibold">{s.studentName??s.student_id??"Student"}</p><p className="mt-1 text-xs text-white/50">{new Date(s.created_at).toLocaleString()}</p>
      {active.kind==="ASSIGNMENT"?<p className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words text-sm text-white/80">{s.body}</p>:<p className="mt-2 text-xs text-white/70">Answers: {s.answers.map(n=>n+1).join(", ")}</p>}
      {active.kind==="ASSIGNMENT"&&!s.grade&&<TrainingFeedbackAssistant key={s.id+"-feedback"} communityId={communityId} submissionId={s.id} owner={true}/>}
      {s.grade?<div className="mt-3 text-sm"><p className="font-semibold">{s.grade.points} / {active.max_points}</p><p className="mt-1 whitespace-pre-wrap break-words text-xs text-white/65">{s.grade.feedback}</p></div>:active.kind==="ASSIGNMENT"&&(grading===s.id?<form onSubmit={grade} className="mt-3 space-y-2">
        <label className="block text-xs">Award points<input className={input} type="number" min={0} max={active.max_points} required value={points} onChange={e=>{setPoints(Number(e.target.value));setGradeConfirm(false);}}/></label>
        <label className="block text-xs">Feedback<textarea className={input} rows={3} required maxLength={6000} value={feedback} onChange={e=>{setFeedback(e.target.value);setGradeConfirm(false);}}/></label>
        <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-1 accent-emerald-200" checked={gradeConfirm} required onChange={e=>setGradeConfirm(e.target.checked)}/>I reviewed this work. Release the grade and feedback to this student; it cannot be edited in this release.</label>
        <div className="flex flex-wrap gap-2"><button className={primary} type="submit" disabled={busy||!gradeConfirm}>Release grade</button><button className={button} type="button" disabled={busy} onClick={()=>setGrading("")}>Cancel</button></div>
       </form>:<button type="button" className={button+" mt-3"} disabled={busy} onClick={()=>{setGrading(s.id);setPoints(0);setFeedback("");setGradeConfirm(false);}}>Review and grade</button>)}
     </div>)}
    </>:current?<div className="mt-4 rounded-lg border border-white/10 p-3">
     <p className="text-sm font-semibold">{current.grade?"Your result":"Submitted · awaiting lecturer review"}</p>
     {active.kind==="ASSIGNMENT"&&!current.grade&&<TrainingFeedbackAssistant key={current.id+"-consent"} communityId={communityId} submissionId={current.id} owner={false}/>}
     {current.grade&&<><p className="mt-2 text-2xl font-semibold">{current.grade.points} / {active.max_points}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm text-white/70">{current.grade.feedback}</p></>}
     {active.kind==="ASSIGNMENT"?<details className="mt-3"><summary className="cursor-pointer text-xs">Your submitted answer</summary><p className="mt-2 whitespace-pre-wrap break-words text-sm text-white/70">{current.body}</p></details>:<div className="mt-3 space-y-3">{(active.questions??[]).map((q,i)=><div key={i} className="rounded-lg border border-white/10 p-3 text-xs"><p className="font-semibold">{i+1}. {q.prompt}</p><p className="mt-1">Your answer: {q.options[current.answers[i]]}</p>{"correctIndex" in q&&<><p className="mt-1 text-emerald-200">Correct answer: {q.options[q.correctIndex]}</p><p className="mt-1 text-white/65">{q.explanation}</p></>}</div>)}</div>}
    </div>:closed?<p className="mt-4 text-sm text-amber-100">The submission deadline has passed.</p>:<form onSubmit={submit} className="mt-4 space-y-3">
     <fieldset disabled={busy||loading} className="space-y-3 disabled:opacity-50">
      {active.kind==="ASSIGNMENT"?<label className="block text-xs">Your written submission<textarea className={input} required maxLength={12000} rows={8} value={body} onChange={e=>{setBody(e.target.value);setSubmissionConfirm(false);}}/></label>:(active.questions??[]).map((q,i)=><fieldset key={i} className="rounded-lg border border-white/10 p-3"><legend className="px-1 text-xs font-semibold">{i+1}. {q.prompt}</legend>{q.options.map((o,j)=><label key={j} className="mt-2 flex items-start gap-2 text-sm"><input className="mt-1 accent-emerald-200" type="radio" name={"quiz-"+i} required checked={answers[i]===j} onChange={()=>{setAnswers(a=>({...a,[i]:j}));setSubmissionConfirm(false);}}/>{o}</label>)}</fieldset>)}
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-1 accent-emerald-200" required checked={submissionConfirm} onChange={e=>setSubmissionConfirm(e.target.checked)}/>I confirm this is my final submission. Only one attempt is allowed.</label>
      <button type="submit" className={primary} disabled={busy||!submissionConfirm|| (active.kind==="ASSIGNMENT"?!body.trim():Object.keys(answers).length!==active.question_count)}>Submit {active.kind==="PRACTICE"?"quiz":"assignment"}</button>
     </fieldset>
    </form>}
   </article>}
  </div>}
  {message&&<p role="status" className="mt-3 text-sm text-emerald-100">{message}</p>}
 </section>;
}
