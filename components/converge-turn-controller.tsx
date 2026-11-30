"use client";
import {useEffect,useRef,useState} from "react";
import {CONVERGE_VOICES,type VoiceId} from "@/lib/converge-voice-presets";
type Choice={id:string;title?:string;name?:string;artifact_type?:string;position?:number};
type GroundedReview={mode:string;role:string;title:string;kind:string;href:string;excerpt:string;insufficient:boolean};
type Phase="idle"|"preparing"|"ready"|"starting"|"playing";
export function ConvergeTurnController({communityId,sessionId,question,humanSpeaking}:{communityId:string;sessionId:string;question:string;humanSpeaking:boolean}){
 const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/self-hosted-call/turn";
 const [enabled,setEnabled]=useState(false),[broadcast,setBroadcast]=useState(false),[phase,setPhase]=useState<Phase>("idle"),[voice,setVoice]=useState<VoiceId>("aria"),[attested,setAttested]=useState(false),[answer,setAnswer]=useState(""),[notice,setNotice]=useState(""),[url,setUrl]=useState("");
 const [mode,setMode]=useState(""),[topics,setTopics]=useState<Choice[]>([]),[items,setItems]=useState<Choice[]>([]),[roles,setRoles]=useState<Choice[]>([]),[topicId,setTopicId]=useState(""),[sourceId,setSourceId]=useState(""),[role,setRole]=useState(""),[shareAttested,setShareAttested]=useState(false),[review,setReview]=useState<GroundedReview|null>(null),[contextError,setContextError]=useState("");
 const turn=useRef<string|null>(null),generation=useRef(0),pending=useRef<AbortController|null>(null),clip=useRef(""),audio=useRef<HTMLAudioElement|null>(null),expires=useRef(0),speaking=useRef(humanSpeaking),starting=useRef(false),busy=useRef(false);
 speaking.current=humanSpeaking;
 const reviewedQuestion=useRef(question);
 async function action(id:string,kind:string,extra:Record<string,unknown>={},signal?:AbortSignal){
  const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId,turnId:id,action:kind,...extra}),cache:"no-store",signal,keepalive:kind==="cancel"||kind==="finish"});
  const p=await r.json();if(!r.ok)throw Error(p.error||"AI turn unavailable.");return p;
 }
 function release(){pending.current?.abort();pending.current=null;audio.current?.pause();audio.current=null;if(clip.current)URL.revokeObjectURL(clip.current);clip.current="";expires.current=0;starting.current=false;busy.current=false;}
 function stop(message:string,update=true){
  const id=turn.current;turn.current=null;generation.current++;release();
  if(update){setPhase("idle");setUrl("");setAnswer("");setReview(null);setNotice(message);}
  if(id)void action(id,"cancel").then(p=>{if(update&&broadcast&&p.cleanupConfirmed!==true)setNotice(message+" Server cleanup not confirmed; reconciliation will retry.");}).catch(()=>{if(update)setNotice(message+" Server cancellation not confirmed; the lease will expire.");});
 }
 useEffect(()=>{const c=new AbortController();void fetch(endpoint,{cache:"no-store",signal:c.signal}).then(async r=>{if(r.ok){const p=await r.json();if(!c.signal.aborted){setEnabled(p.configured===true);setBroadcast(p.broadcast===true);setMode(p.mode||"");setTopics(p.topics||[]);setItems(p.items||[]);setRoles(p.roles||[]);setRole(p.roles?.[0]?.id||"");if(p.mode==="TRAINING"&&!p.enabled)setContextError("Enable the classroom tutor in curriculum settings first.");}}}).catch(()=>undefined);return()=>{c.abort();stop("",false);};},[endpoint,sessionId]);
 useEffect(()=>{if(mode!=="RESEARCH"||!topicId)return;const c=new AbortController();setItems([]);setSourceId("");setContextError("");void fetch(endpoint+"?topic="+encodeURIComponent(topicId),{cache:"no-store",signal:c.signal}).then(async r=>{if(!r.ok)throw Error("Open this research topic as a participant first.");const p=await r.json();if(!c.signal.aborted)setItems(p.items||[]);}).catch(e=>{if(!c.signal.aborted)setContextError(e instanceof Error?e.message:"Research context unavailable.");});return()=>c.abort();},[endpoint,mode,topicId]);
 useEffect(()=>{if(reviewedQuestion.current!==question){reviewedQuestion.current=question;if(turn.current)stop("Reviewed question changed. Request a new turn.");}},[question]);
 useEffect(()=>{if(humanSpeaking&&(phase==="playing"||phase==="starting"))stop("Interrupted by human speech.");},[humanSpeaking,phase]);
 useEffect(()=>{if(phase!=="ready"&&phase!=="playing"&&phase!=="starting")return;const t=window.setInterval(()=>{if(expires.current&&Date.now()>=expires.current)stop("AI turn expired.");},250);return()=>window.clearInterval(t);},[phase]);
 async function prepare(){
  if(busy.current||phase!=="idle"||!attested||!shareAttested||!sourceId||!role||!question.trim()||Array.from(question).length>1000)return;
  busy.current=true;setNotice("");setAnswer("");setReview(null);setPhase("preparing");
  const id=crypto.randomUUID(),seq=++generation.current,c=new AbortController();turn.current=id;pending.current=c;
  try{
   const p=await action(id,"prepare",{question,voice,attested:true,shareAttested:true,sourceId,topicId:mode==="RESEARCH"?topicId:undefined,role},c.signal);
   if(seq!==generation.current){void action(id,"cancel").catch(()=>undefined);return;}
   if(p.turnId!==id||typeof p.answer!=="string"||(p.broadcast!==true&&(typeof p.audioBase64!=="string"||p.audioBase64.length>1920200))||!Number.isFinite(Date.parse(p.expiresAt))||Date.parse(p.expiresAt)<=Date.now())throw Error("Invalid or expired prepared response.");
   if(p.broadcast!==true){const bytes=Uint8Array.from(atob(p.audioBase64),x=>x.charCodeAt(0));clip.current=URL.createObjectURL(new Blob([bytes],{type:"audio/wav"}));}setBroadcast(p.broadcast===true);expires.current=Date.parse(p.expiresAt);setUrl(clip.current);setAnswer(p.answer);setReview(p.grounding||null);setPhase("ready");
  }catch(e){if(seq===generation.current)stop(e instanceof Error?e.message:"AI preparation failed.");}
  finally{if(seq===generation.current){pending.current=null;busy.current=false;}}
 }
 async function play(){
  if(phase!=="ready"||!turn.current||starting.current||speaking.current||(!broadcast&&!clip.current))return;
  const id=turn.current,seq=generation.current,c=new AbortController();starting.current=true;pending.current=c;setPhase("starting");
  try{
   const p=await action(id,broadcast?"broadcast":"play",broadcast?{attested:true}:{},c.signal);
   if(seq!==generation.current)return;
   if(!(broadcast?p.broadcasting:p.playing)||speaking.current||!Number.isFinite(Date.parse(p.expiresAt))||Date.parse(p.expiresAt)<=Date.now())throw Error("Wait for human participants to finish speaking.");
   expires.current=Date.parse(p.expiresAt);
   if(broadcast){setPhase("playing");return;}
   const player=new Audio(clip.current);audio.current=player;
   player.onended=()=>{if(seq!==generation.current)return;turn.current=null;release();setUrl("");setPhase("idle");setNotice("AI turn completed.");void action(id,"finish").catch(()=>setNotice("Playback completed; server completion not confirmed."));};
   player.onerror=()=>{if(seq===generation.current)stop("Unable to play the synthetic response.");};
   await player.play();if(seq===generation.current)setPhase("playing");else player.pause();
  }catch(e){if(seq===generation.current)stop(e instanceof Error?e.message:"Playback failed.");}
  finally{if(seq===generation.current){pending.current=null;starting.current=false;}}
 }
 useEffect(()=>{if(!broadcast||phase!=="playing"||!turn.current)return;const id=turn.current;const c=new AbortController();let polling=false;const poll=async()=>{if(polling||c.signal.aborted)return;polling=true;try{const p=await action(id,"status",{},c.signal);if(c.signal.aborted||turn.current!==id)return;if(["finished","failed","cancelled","expired","missing"].includes(p.state)){turn.current=null;release();setUrl("");setPhase("idle");setNotice(p.state==="finished"?"AI contribution completed.":"AI contribution stopped.");}}catch{if(!c.signal.aborted&&turn.current===id)stop("AI participant status unavailable.");}finally{polling=false;}};void poll();const t=window.setInterval(()=>void poll(),1000);return()=>{c.abort();window.clearInterval(t);};},[broadcast,phase]);
 if(!enabled)return contextError?<p className="mt-3 text-xs text-amber-100">{contextError}</p>:null;
 return <section className="mt-4 rounded-xl border border-emerald-200/15 bg-[#111c16] p-4">
 <p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200/70">Converge AI · Controlled contribution</p>
 <h3 className="mt-1 text-base font-semibold">Ask, think, respond</h3>
 <p className="mt-2 text-xs text-white/60">Uses the reviewed question and a configured local language model. Only the selected research record or covered lesson is sent to the local model after explicit approval. No continuous listening. {broadcast?"The approved response is published by a separate synthetic participant.":"This response plays only on your device, not through the meeting."}</p>
 <p className="mt-2 text-xs text-white/60">Question: {question.trim()||"Review a spoken question above first."}</p>
 <div className="mt-3 grid gap-3 rounded-lg border border-white/10 p-3"><p className="text-xs font-semibold text-emerald-200">{mode==="TRAINING"?"Covered curriculum":"Research evidence"}</p>
 {mode==="RESEARCH"&&<label className="text-xs">Research topic<select value={topicId} disabled={phase!=="idle"} onChange={e=>{setTopicId(e.target.value);setSourceId("");setShareAttested(false);}} className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b1110] p-2"><option value="">Choose topic</option>{topics.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
 <label className="text-xs">{mode==="TRAINING"?"Covered lesson":"Saved claim, source or evidence"}<select value={sourceId} disabled={phase!=="idle"} onChange={e=>{setSourceId(e.target.value);setShareAttested(false);}} className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b1110] p-2"><option value="">Select material</option>{items.map(i=><option key={i.id} value={i.id}>{i.artifact_type?i.artifact_type+" · ":""}{i.title}</option>)}</select></label>
 <label className="text-xs">{mode==="TRAINING"?"Tutor mode":"Specialist"}<select value={role} disabled={phase!=="idle"} onChange={e=>setRole(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b1110] p-2">{roles.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
 <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={shareAttested} onChange={e=>{setShareAttested(e.target.checked);if(!e.target.checked)stop("Material sharing permission withdrawn.");}}/><span>I authorize the selected material for local AI processing and confirm it is appropriate to share with everyone in this conference.</span></label>{contextError&&<p role="alert" className="text-xs text-amber-100">{contextError}</p>}</div>
 <label className="mt-3 block text-xs">Synthetic voice<select disabled={phase!=="idle"} value={voice} onChange={e=>setVoice(e.target.value as VoiceId)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b1110] p-2">{CONVERGE_VOICES.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
 <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={attested} onChange={e=>{setAttested(e.target.checked);if(!e.target.checked)stop("Consent withdrawn.");}}/><span>I reviewed the question and understand this is synthetic AI. If broadcasting, I have notified everyone and obtained their agreement.</span></label>
 <p role="status" className="mt-3 text-xs text-emerald-200">{phase==="preparing"?"Thinking and generating speech…":phase==="ready"?"Response ready for review":phase==="starting"?"Preparing playback…":phase==="playing"?(broadcast?"AI contribution in progress":"Speaking locally"):humanSpeaking?"Human participant speaking":"AI idle"}</p>
 {answer&&<p className="mt-2 rounded-lg bg-[#17251e] p-3 text-sm">{answer}</p>}
 {review&&<div className="mt-2 rounded-lg border border-white/10 p-3 text-xs"><p className="font-semibold">Selected material · {review.kind}</p><a href={review.href} target="_blank" rel="noreferrer" className="mt-1 block text-emerald-200 underline">{review.title}</a>{review.insufficient?<p className="mt-2 text-amber-100">Insufficient information in selected material.</p>:<p className="mt-2 whitespace-pre-wrap">“{review.excerpt}”</p>}<p className="mt-2 text-white/50">Exact saved-text match only. This does not establish that the AI explanation is correct or that the source is verified. Review before broadcasting.</p></div>}
 {phase==="idle"&&<button type="button" disabled={!attested||!shareAttested||!sourceId||!role||!question.trim()||Array.from(question).length>1000} onClick={()=>void prepare()} className="mt-3 min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-bold text-[#0b1710] disabled:opacity-40">Request AI response</button>}
 {phase==="ready"&&(broadcast||url)&&<button type="button" disabled={humanSpeaking} onClick={()=>void play()} className="mt-3 min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-bold text-[#0b1710] disabled:opacity-40">{humanSpeaking?"Waiting for humans":broadcast?"Invite AI to speak":"Play response locally"}</button>}
 {phase!=="idle"&&<button type="button" onClick={()=>stop("AI turn stopped.")} className="ml-2 mt-3 min-h-11 rounded-xl border border-red-300/25 px-4 text-xs text-red-100">Stop AI</button>}
 {notice&&<p role="status" className="mt-2 text-xs text-amber-100">{notice}</p>}
 <p className="mt-2 text-xs text-white/45">Human speech detection is based on current conference active-speaker events and is best effort. No autonomous listening. Broadcast mode publishes only the approved clip.</p>
 </section>;
}
