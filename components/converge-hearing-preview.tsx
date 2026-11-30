"use client";
import {useEffect,useRef,useState} from "react";
import {recordingToWav} from "@/lib/hearing-capture";
import {ConvergeTurnController} from "@/components/converge-turn-controller";
export function ConvergeHearingPreview({communityId,sessionId,humanSpeaking=false}:{communityId:string;sessionId:string;humanSpeaking?:boolean}){
 const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/self-hosted-call/hearing";
 const [enabled,setEnabled]=useState(false),[consent,setConsent]=useState(false),[phase,setPhase]=useState<"idle"|"requesting"|"recording"|"converting"|"ready"|"sending">("idle"),[text,setText]=useState(""),[error,setError]=useState(""),[clipUrl,setClipUrl]=useState("");
 const capture=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<number|null>(null),generation=useRef(0),pending=useRef<AbortController|null>(null),clip=useRef<Blob|null>(null),url=useRef("");
 function release(){if(timer.current!==null)window.clearTimeout(timer.current);timer.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;capture.current=null;}
 function clear(){generation.current++;pending.current?.abort();pending.current=null;const r=capture.current;if(r&&r.state!=="inactive")r.stop();release();clip.current=null;if(url.current)URL.revokeObjectURL(url.current);url.current="";}
 useEffect(()=>{const c=new AbortController();void fetch(endpoint,{cache:"no-store",signal:c.signal}).then(async r=>{if(r.ok){const p=await r.json();if(!c.signal.aborted)setEnabled(p.configured===true);}}).catch(()=>undefined);return()=>{c.abort();clear();};},[endpoint,sessionId]);
 async function record(){
  if(!consent||phase!=="idle")return;clear();setClipUrl("");setText("");setError("");setPhase("requesting");const seq=generation.current;
  try{
   if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined")throw Error("Microphone recording is not supported in this browser.");
   const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   if(seq!==generation.current){mic.getTracks().forEach(t=>t.stop());return;}
   stream.current=mic;const r=new MediaRecorder(mic),chunks:Blob[]=[];let size=0;capture.current=r;
   r.ondataavailable=e=>{if(seq!==generation.current)return;size+=e.data.size;if(size>4*1024*1024){clear();setPhase("idle");setError("Recording too large.");return;}if(e.data.size)chunks.push(e.data);};
   r.onerror=()=>{if(seq===generation.current){clear();setPhase("idle");setError("Microphone recording failed.");}};
   r.onstop=()=>{if(seq!==generation.current)return;release();setPhase("converting");void recordingToWav(new Blob(chunks,{type:r.mimeType})).then(wav=>{if(seq!==generation.current)return;clip.current=wav;url.current=URL.createObjectURL(wav);setClipUrl(url.current);setPhase("ready");}).catch(e=>{if(seq===generation.current){setError(e instanceof Error?e.message:"Audio conversion failed.");setPhase("idle");}});};
   r.start(250);setPhase("recording");timer.current=window.setTimeout(()=>{if(r.state==="recording")r.stop();},20000);
  }catch(e){if(seq===generation.current){release();setError(e instanceof Error?e.message:"Microphone access failed.");setPhase("idle");}}
 }
 function discard(){clear();setClipUrl("");setText("");setError("");setPhase("idle");}
 async function transcribe(){
  if(!consent||phase!=="ready"||!clip.current)return;const c=new AbortController();pending.current=c;setPhase("sending");setError("");
  try{const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"audio/wav","X-Converge-Session":sessionId,"X-Converge-Consent":"own-microphone-v1"},body:clip.current,cache:"no-store",signal:c.signal});const p=await r.json();if(!r.ok)throw Error(p.error||"Transcription failed.");if(!c.signal.aborted){setText(p.text||"");if(!p.text)setError("No clear speech detected. Try recording again.");}}
  catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"Transcription failed.");}
  finally{if(!c.signal.aborted){pending.current=null;setPhase("ready");}}
 }
 if(!enabled)return null;
 return <section className="mt-4 rounded-xl border border-emerald-200/15 bg-[#111c16] p-4">
 <p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200/70">Converge Hearing Engine · Local preview</p>
 <h3 className="mt-1 text-base font-semibold">Speak a question</h3>
 <p className="mt-2 text-xs text-white/65">Record only your own voice (up to 20 seconds). This uses a separate microphone capture, even if your conference microphone is muted. Do not record others or confidential audio. Use headphones to avoid capturing other participants.</p>
 <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={consent} onChange={e=>{setConsent(e.target.checked);if(!e.target.checked)discard();}}/><span>I agree to capture my own microphone for local transcription. No automatic AI submission.</span></label>
 <div className="mt-3 flex flex-wrap gap-2">
 {phase==="idle"&&<button type="button" disabled={!consent} onClick={()=>void record()} className="min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-bold text-[#0b1710] disabled:opacity-40">Record question</button>}
 {phase==="recording"&&<button type="button" onClick={()=>capture.current?.stop()} className="min-h-11 rounded-xl bg-red-700 px-4 text-xs font-semibold text-white">Stop recording</button>}
 {phase==="ready"&&<button type="button" onClick={()=>void transcribe()} className="min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-bold text-[#0b1710]">Transcribe locally</button>}
 {phase!=="idle"&&<button type="button" onClick={discard} className="min-h-11 rounded-xl border border-white/15 px-4 text-xs">Discard</button>}
 </div>
 <p role="status" className="mt-2 text-xs text-white/60">{phase==="requesting"?"Requesting microphone…":phase==="recording"?"Recording your microphone · 20-second limit":phase==="converting"?"Preparing audio…":phase==="sending"?"Transcribing locally…":phase==="ready"?"Review the clip before sending.":""}</p>
 {clipUrl&&<audio controls src={clipUrl} className="mt-3 w-full" aria-label="Review recorded question"/>}
 {error&&<p role="alert" className="mt-2 text-xs text-amber-100">{error}</p>}
 {text&&<label className="mt-3 block text-xs">Review and correct the transcript<textarea value={text} onChange={e=>setText(e.target.value)} maxLength={4000} rows={4} className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b1110] p-3 text-sm"/><span className="mt-1 block text-white/45">Whisper can mishear words. This text stays in the current interface; no AI agent receives it automatically.</span></label>}
 <ConvergeTurnController key={sessionId} communityId={communityId} sessionId={sessionId} question={text} humanSpeaking={humanSpeaking}/>
 </section>;
}
