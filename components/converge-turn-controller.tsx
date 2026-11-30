"use client";
import {useEffect,useRef,useState} from "react";
import {CONVERGE_VOICES,type VoiceId} from "@/lib/converge-voice-presets";
type Phase="idle"|"preparing"|"ready"|"starting"|"playing";
export function ConvergeTurnController({communityId,sessionId,question,humanSpeaking}:{communityId:string;sessionId:string;question:string;humanSpeaking:boolean}){
 const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/self-hosted-call/turn";
 const [enabled,setEnabled]=useState(false),[broadcast,setBroadcast]=useState(false),[phase,setPhase]=useState<Phase>("idle"),[voice,setVoice]=useState<VoiceId>("aria"),[attested,setAttested]=useState(false),[answer,setAnswer]=useState(""),[notice,setNotice]=useState(""),[url,setUrl]=useState("");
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
  if(update){setPhase("idle");setUrl("");setAnswer("");setNotice(message);}
  if(id)void action(id,"cancel").then(p=>{if(update&&broadcast&&p.cleanupConfirmed!==true)setNotice(message+" Server cleanup not confirmed; reconciliation will retry.");}).catch(()=>{if(update)setNotice(message+" Server cancellation not confirmed; the lease will expire.");});
 }
 useEffect(()=>{const c=new AbortController();void fetch(endpoint,{cache:"no-store",signal:c.signal}).then(async r=>{if(r.ok){const p=await r.json();if(!c.signal.aborted){setEnabled(p.configured===true);setBroadcast(p.broadcast===true);}}}).catch(()=>undefined);return()=>{c.abort();stop("",false);};},[endpoint,sessionId]);
 useEffect(()=>{if(reviewedQuestion.current!==question){reviewedQuestion.current=question;if(turn.current)stop("Reviewed question changed. Request a new turn.");}},[question]);
 useEffect(()=>{if(humanSpeaking&&(phase==="playing"||phase==="starting"))stop("Interrupted by human speech.");},[humanSpeaking,phase]);
 useEffect(()=>{if(phase!=="ready"&&phase!=="playing"&&phase!=="starting")return;const t=window.setInterval(()=>{if(expires.current&&Date.now()>=expires.current)stop("AI turn expired.");},250);return()=>window.clearInterval(t);},[phase]);
 async function prepare(){
  if(busy.current||phase!=="idle"||!attested||!question.trim()||Array.from(question).length>1000)return;
  busy.current=true;setNotice("");setAnswer("");setPhase("preparing");
  const id=crypto.randomUUID(),seq=++generation.current,c=new AbortController();turn.current=id;pending.current=c;
  try{
   const p=await action(id,"prepare",{question,voice,attested:true},c.signal);
   if(seq!==generation.current){void action(id,"cancel").catch(()=>undefined);return;}
   if(p.turnId!==id||typeof p.answer!=="string"||(p.broadcast!==true&&(typeof p.audioBase64!=="string"||p.audioBase64.length>1920200))||!Number.isFinite(Date.parse(p.expiresAt))||Date.parse(p.expiresAt)<=Date.now())throw Error("Invalid or expired prepared response.");
   if(p.broadcast!==true){const bytes=Uint8Array.from(atob(p.audioBase64),x=>x.charCodeAt(0));clip.current=URL.createObjectURL(new Blob([bytes],{type:"audio/wav"}));}setBroadcast(p.broadcast===true);expires.current=Date.parse(p.expiresAt);setUrl(clip.current);setAnswer(p.answer);setPhase("ready");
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
 if(!enabled)return null;
 return <section className="mt-4 rounded-xl border border-emerald-200/15 bg-[#111c16] p-4">
 <p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200/70">Converge AI · Controlled contribution</p>
 <h3 className="mt-1 text-base font-semibold">Ask, think, respond</h3>
 <p className="mt-2 text-xs text-white/60">Uses the reviewed question and a configured local language model. No conference audio or research evidence is sent automatically. {broadcast?"The approved response is published by a separate synthetic participant.":"This response plays only on your device, not through the meeting."}</p>
 <p className="mt-2 text-xs text-white/60">Question: {question.trim()||"Review a spoken question above first."}</p>
 <label className="mt-3 block text-xs">Synthetic voice<select disabled={phase!=="idle"} value={voice} onChange={e=>setVoice(e.target.value as VoiceId)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b1110] p-2">{CONVERGE_VOICES.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
 <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={attested} onChange={e=>{setAttested(e.target.checked);if(!e.target.checked)stop("Consent withdrawn.");}}/><span>I reviewed the question and understand this is synthetic AI. If broadcasting, I have notified everyone and obtained their agreement.</span></label>
 <p role="status" className="mt-3 text-xs text-emerald-200">{phase==="preparing"?"Thinking and generating speech…":phase==="ready"?"Response ready for review":phase==="starting"?"Preparing playback…":phase==="playing"?(broadcast?"AI contribution in progress":"Speaking locally"):humanSpeaking?"Human participant speaking":"AI idle"}</p>
 {answer&&<p className="mt-2 rounded-lg bg-[#17251e] p-3 text-sm">{answer}</p>}
 {phase==="idle"&&<button type="button" disabled={!attested||!question.trim()||Array.from(question).length>1000} onClick={()=>void prepare()} className="mt-3 min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-bold text-[#0b1710] disabled:opacity-40">Request AI response</button>}
 {phase==="ready"&&(broadcast||url)&&<button type="button" disabled={humanSpeaking} onClick={()=>void play()} className="mt-3 min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-bold text-[#0b1710] disabled:opacity-40">{humanSpeaking?"Waiting for humans":broadcast?"Invite AI to speak":"Play response locally"}</button>}
 {phase!=="idle"&&<button type="button" onClick={()=>stop("AI turn stopped.")} className="ml-2 mt-3 min-h-11 rounded-xl border border-red-300/25 px-4 text-xs text-red-100">Stop AI</button>}
 {notice&&<p role="status" className="mt-2 text-xs text-amber-100">{notice}</p>}
 <p className="mt-2 text-xs text-white/45">Human speech detection is based on current conference active-speaker events and is best effort. No autonomous listening. Broadcast mode publishes only the approved clip.</p>
 </section>;
}
