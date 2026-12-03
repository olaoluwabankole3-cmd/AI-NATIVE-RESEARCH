"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
type VoiceMeeting={join:()=>Promise<void>;leave:()=>Promise<void>;self:{roomJoined?:boolean;enableAudio:(track:MediaStreamTrack)=>Promise<void>;disableAudio:()=>Promise<void>}};
type VoiceClient={init:(options:{authToken:string;defaults:{audio:boolean;video:boolean;autoSwitchAudioDevice:boolean}})=>Promise<VoiceMeeting>};
type Config={enabled:boolean;mode?:"TRAINING"|"RESEARCH";modules?:{id:string;title:string;position:number}[];agents?:{id:string;name:string;role:string}[]};
type Prepared={turnId:string;spoken:string;audio:string;expiresAt:string};
type Playback={cancelled:boolean;meeting?:VoiceMeeting;audio?:AudioContext;source?:AudioBufferSourceNode;track?:MediaStreamTrack;timer?:ReturnType<typeof setTimeout>};
async function dispose(p:Playback){
 p.cancelled=true;if(p.timer)clearTimeout(p.timer);
 try{p.source?.stop();}catch{/* Already stopped. */}
 p.track?.stop();
 if(p.audio)void p.audio.close().catch(()=>undefined);
 if(p.meeting){const m=p.meeting;void m.self.disableAudio().catch(()=>undefined);await m.leave().catch(()=>undefined);}
}
export function CommunityCallAI({communityId,topicId,hostJoined}:{communityId:string;topicId?:string;hostJoined:()=>boolean}){
 const endpoint="/api/communities/"+encodeURIComponent(communityId)+"/call-ai"+(topicId?"?topic="+encodeURIComponent(topicId):"");
 const [config,setConfig]=useState<Config|null>(null),[choice,setChoice]=useState(""),[question,setQuestion]=useState("");
 const [attested,setAttested]=useState(false),[prepared,setPrepared]=useState<Prepared|null>(null),[busy,setBusy]=useState(false),[speaking,setSpeaking]=useState(false),[message,setMessage]=useState("");
 const play=useRef<Playback|null>(null);const pending=useRef<AbortController|null>(null);const mounted=useRef(true);
 useEffect(()=>{
  mounted.current=true;const c=new AbortController();
  void fetch(endpoint,{cache:"no-store",signal:c.signal}).then(async r=>{const p=await r.json();if(!r.ok)throw Error(p.error||"Voice controls unavailable.");if(!c.signal.aborted){setConfig(p);setChoice(p.modules?.[0]?.id??p.agents?.[0]?.id??"");}}).catch(()=>{if(!c.signal.aborted)setConfig({enabled:false});});
  const stop=()=>{if(play.current){const p=play.current;play.current=null;void dispose(p);if(mounted.current){setSpeaking(false);setBusy(false);setMessage("AI audio stopped.");}}pending.current?.abort();};
  window.addEventListener("pagehide",stop);
  return ()=>{mounted.current=false;c.abort();window.removeEventListener("pagehide",stop);stop();};
 },[endpoint]);
 async function post(payload:unknown,signal:AbortSignal){
  const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal,cache:"no-store"});const p=await response.json();if(!response.ok)throw Error(p.error||"AI voice unavailable.");return p;
 }
 async function prepare(e:FormEvent){
  e.preventDefault();if(busy||speaking||!attested||!choice||!question.trim())return;
  if(!hostJoined()){setMessage("Join the human call before preparing an AI turn.");return;}
  const c=new AbortController();pending.current=c;setBusy(true);setPrepared(null);setMessage("");
  try{const p=await post({action:"prepare",question,agentId:config?.mode==="RESEARCH"?choice:undefined,moduleId:config?.mode==="TRAINING"?choice:undefined,attested},c.signal);if(mounted.current&&!c.signal.aborted)setPrepared(p);}
  catch(e){if(mounted.current&&!c.signal.aborted)setMessage(e instanceof Error?e.message:"Could not prepare AI audio.");}
  finally{if(pending.current===c){pending.current=null;if(mounted.current)setBusy(false);}}
 }
 async function speak(){
  if(!prepared||!attested||busy||speaking||play.current)return;
  if(!hostJoined()){setMessage("Join the call before inviting AI.");return;}
  const client=(window as Window&{RealtimeKitClient?:VoiceClient}).RealtimeKitClient;
  if(!client||!window.AudioContext){setMessage("This browser does not support the experimental voice path.");return;}
  const p:Playback={cancelled:false};play.current=p;setBusy(true);setMessage("");const c=new AbortController();pending.current=c;
  const done=async(msg:string)=>{if(play.current===p)play.current=null;await dispose(p);if(mounted.current){setSpeaking(false);setBusy(false);setMessage(msg);setPrepared(null);}};
  try{
   p.audio=new AudioContext();await p.audio.resume();
   const bytes=Uint8Array.from(atob(prepared.audio),x=>x.charCodeAt(0));const decoded=await p.audio.decodeAudioData(bytes.buffer);
   if(p.cancelled||decoded.duration<=0||decoded.duration>25)throw Error("Invalid or overly long speech clip.");
   const dest=p.audio.createMediaStreamDestination();p.track=dest.stream.getAudioTracks()[0];
   p.source=p.audio.createBufferSource();p.source.buffer=decoded;p.source.connect(dest);
   p.timer=setTimeout(()=>{c.abort();void done("AI voice timed out and was disconnected.");},45000);
   const token=await post({action:"publish",turnId:prepared.turnId,attested},c.signal);
   if(p.cancelled||!hostJoined())throw Error("Call ended before AI joined.");
   const meeting=await client.init({authToken:token.authToken,defaults:{audio:false,video:false,autoSwitchAudioDevice:false}});
   if(p.cancelled){await meeting.leave().catch(()=>undefined);return;}p.meeting=meeting;
   await meeting.join();
   if(p.cancelled||!hostJoined()||meeting.self.roomJoined!==true)throw Error("AI media participant did not join.");
   await meeting.self.enableAudio(p.track);
   if(p.cancelled||!hostJoined())throw Error("AI voice cancelled.");
   setSpeaking(true);setBusy(false);p.source.onended=()=>{if(!p.cancelled)void done("AI contribution finished; participant disconnected.");};p.source.start();
  }catch(e){if(!p.cancelled)await done(e instanceof Error?e.message:"Could not publish AI voice.");}
  finally{if(pending.current===c)pending.current=null;}
 }
 function stop(){pending.current?.abort();if(play.current){const p=play.current;play.current=null;void dispose(p);}setPrepared(null);setSpeaking(false);setBusy(false);setMessage("AI voice stopped.");}
 if(!config)return null;
 return <section className="mt-5 rounded-2xl border border-emerald-200/15 bg-[#13241c] p-4 sm:p-6" aria-label="Experimental AI conference voice">
  <p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200/75">Experimental · Host-controlled</p><h2 className="mt-1 text-lg font-semibold">{config.mode==="TRAINING"?"AI classroom voice":"AI conference specialist"}</h2>
  <p className="mt-2 text-xs leading-5 text-white/60">Prepare a short synthetic spoken answer, review it, then invite a temporary audio participant. No meeting audio is captured or transcribed. This is an experimental media integration, not a continuous listening agent.</p>
  {!config.enabled?<p className="mt-3 text-sm text-amber-100">AI voice is disabled until a restricted media preset, speech provider and feature flag are configured.</p>:<form onSubmit={prepare} className="mt-4 space-y-3">
   <label className="block text-xs">{config.mode==="TRAINING"?"Covered syllabus module":"Research specialist"}<select className="mt-2 w-full rounded-xl border border-white/15 bg-[#0b1110] p-3 text-sm" value={choice} disabled={busy||speaking} onChange={e=>{setChoice(e.target.value);setPrepared(null);}}><option value="">Select</option>{config.modules?.map(m=><option key={m.id} value={m.id}>{m.position}. {m.title}</option>)}{config.agents?.map(a=><option key={a.id} value={a.id}>{a.name} · {a.role}</option>)}</select></label>
   <label className="block text-xs">Question to address<textarea rows={3} required maxLength={1000} value={question} disabled={busy||speaking} onChange={e=>{setQuestion(e.target.value);setPrepared(null);}} className="mt-2 w-full rounded-xl border border-white/15 bg-[#0b1110] p-3 text-sm"/></label>
   <label className="flex items-start gap-2 text-xs leading-5 text-white/70"><input type="checkbox" className="mt-1 accent-emerald-200" checked={attested} onChange={e=>setAttested(e.target.checked)} disabled={speaking||busy} required/>I have informed call participants that the synthetic AI voice is being invited, and authorize the configured AI providers to process this question and selected course material. Do not include confidential or personal information.</label>
   <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy||speaking||!attested||!choice||!question.trim()} className="min-h-11 rounded-xl bg-emerald-200 px-4 text-xs font-semibold text-[#0b1710] disabled:opacity-40">{busy?"Preparing / connecting…":"Prepare spoken contribution"}</button>{(busy||speaking)&&<button type="button" onClick={stop} className="min-h-11 rounded-xl border border-red-300/30 px-4 text-xs text-red-100">Stop AI voice</button>}</div>
  </form>}
  {prepared&&<div className="mt-4 rounded-xl border border-white/10 p-4"><p className="text-xs font-semibold text-emerald-200">Exact proposed synthetic speech</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{prepared.spoken}</p><p className="mt-2 text-xs text-white/55">Check accuracy before speaking. This contribution is AI-generated, not verified evidence or lecturer-approved material.</p><button type="button" disabled={busy||speaking||!attested} onClick={()=>void speak()} className="mt-3 min-h-11 rounded-xl border border-emerald-200/30 px-4 text-xs font-semibold disabled:opacity-40">Invite AI and speak to room</button></div>}
  {speaking&&<p role="status" className="mt-3 text-sm text-emerald-200">Publishing synthetic audio through temporary AI participant…</p>}
  {message&&<p role="status" className="mt-3 text-xs text-white/70">{message}</p>}
 </section>;
}
