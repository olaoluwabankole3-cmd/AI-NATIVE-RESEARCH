"use client";
import {useEffect,useRef,useState} from "react";
import {ConvergeVoicePreview} from "@/components/converge-voice-preview";
import {ConvergeHearingPreview} from "@/components/converge-hearing-preview";
import {loadConferenceSDK,participantLabel,formatElapsed,type ConferenceRoom,type Participant,type MediaTrack} from "@/lib/native-conference-client";

const control="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#203129] px-3 text-xs font-semibold text-white/90 hover:bg-[#2b4235] disabled:opacity-40";
type Phase="idle"|"connecting"|"connected"|"reconnecting"|"disconnected";
function TrackView({track,video,local=false}:{track:MediaTrack;video:boolean;local?:boolean}){
 const element=useRef<HTMLMediaElement|null>(null);
 useEffect(()=>{const el=element.current;if(!el)return;track.attach(el);if(local)el.muted=true;return()=>{track.detach(el);el.srcObject=null;};},[track,local]);
 return video?<video ref={el=>{element.current=el;}} autoPlay playsInline muted={local} className="absolute inset-0 h-full w-full object-contain"/>:<audio ref={el=>{element.current=el;}} autoPlay className="hidden"/>;
}
function Tile({p,local}:{p:Participant;local:boolean}){
 const cam=p.getTrackPublication("camera"),name=participantLabel(p,local),synthetic=p.identity.startsWith("converge-ai-");
 const visible=cam?.track&&!cam.isMuted;
 return <article className={"relative flex aspect-video min-h-32 min-w-0 flex-col justify-between overflow-hidden rounded-xl border bg-[#17251e] "+(p.isSpeaking?"border-emerald-300 ring-1 ring-emerald-300/50":"border-white/10")}>
  {visible?<TrackView track={cam!.track!} video local={local}/>:<div className="absolute inset-0 grid place-items-center"><span className="grid size-14 place-items-center rounded-full bg-[#345743] text-lg font-semibold text-emerald-100 sm:size-20 sm:text-2xl">{synthetic?"AI":name.slice(0,1).toUpperCase()}</span></div>}
  <div className="relative flex justify-end p-2">{synthetic&&<span className="mr-auto rounded-full bg-emerald-200/15 px-2 py-1 text-[10px] text-emerald-200">AI · Synthetic voice</span>}{p.isSpeaking&&<span className="rounded-full bg-black/60 px-2 py-1 text-[10px] text-emerald-200">Speaking</span>}</div>
  <div className="relative flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent p-3 text-xs"><span className="truncate font-semibold">{name}</span><span aria-label={p.isMicrophoneEnabled?"Microphone on":"Microphone muted"} className={p.isMicrophoneEnabled?"text-emerald-200":"text-white/60"}>{p.isMicrophoneEnabled?"Mic on":"Muted"}</span></div>
 </article>;
}
export function NativeConference({communityId,onLeave,tokenEndpoint,personalKind,isHost=false}:{communityId:string;onLeave:()=>void;tokenEndpoint?:string;personalKind?:"audio"|"video";isHost?:boolean}){
 const endpoint=tokenEndpoint??("/api/communities/"+encodeURIComponent(communityId)+"/self-hosted-call/token");
 const room=useRef<ConferenceRoom|null>(null),generation=useRef(0),abort=useRef<AbortController|null>(null),cleanup=useRef<(()=>void)|null>(null);
 const [phase,setPhase]=useState<Phase>("idle"),[error,setError]=useState(""),[notice,setNotice]=useState(""),[participants,setParticipants]=useState<Participant[]>([]),[localId,setLocalId]=useState("");
 const [busy,setBusy]=useState(false),[devices,setDevices]=useState<MediaDeviceInfo[]>([]),[settings,setSettings]=useState(false),[roster,setRoster]=useState(false),[audioBlocked,setAudioBlocked]=useState(false),[started,setStarted]=useState(0),[elapsed,setElapsed]=useState(0),[selected,setSelected]=useState<Record<string,string>>({});
 const lock=useRef(false);
 const sessionRef=useRef<string|null>(null);
 const [deadline,setDeadline]=useState(0),[moderating,setModerating]=useState(false);
 const moderationLock=useRef(false);
 const sync=(r:ConferenceRoom)=>{if(room.current!==r)return;setParticipants([r.localParticipant,...r.remoteParticipants.values()]);setLocalId(r.localParticipant.identity);setAudioBlocked(!r.canPlaybackAudio);};
 async function disconnect(update=true){
  generation.current++;abort.current?.abort();abort.current=null;cleanup.current?.();cleanup.current=null;
  const r=room.current;room.current=null;lock.current=false;sessionRef.current=null;
  if(update){setParticipants([]);setLocalId("");setBusy(false);setPhase("disconnected");setStarted(0);setDeadline(0);}
  if(r)await r.disconnect(true).catch(()=>undefined);
 }
 useEffect(()=>{const leave=()=>{void disconnect(false);};window.addEventListener("pagehide",leave);return()=>{window.removeEventListener("pagehide",leave);void disconnect(false);};},[communityId]);
 useEffect(()=>{if(!started)return;const tick=()=>setElapsed(Math.floor((Date.now()-started)/1000));tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);},[started]);
 useEffect(()=>{
  if(phase!=="connected"&&phase!=="reconnecting")return;
  const c=new AbortController();let failures=0;const check=async()=>{try{const r=await fetch(endpoint+(!personalKind&&sessionRef.current?"?session="+encodeURIComponent(sessionRef.current):""),{cache:"no-store",signal:c.signal});if(c.signal.aborted)return;if([401,403,404].includes(r.status)){setError("Community access changed. You have been disconnected.");void disconnect();return;}if(!r.ok)throw Error();const p=await r.json();if(!p.configured){setError("Media access has been disabled.");void disconnect();return;}failures=0;}catch{if(!c.signal.aborted&&++failures>=3){setError("Unable to revalidate community access.");void disconnect();}}};const timer=window.setInterval(()=>void check(),20000);return()=>{c.abort();window.clearInterval(timer);};
 },[phase,endpoint]);
 async function refreshDevices(){try{setDevices(await navigator.mediaDevices.enumerateDevices());}catch{setNotice("Device list unavailable in this browser.");}}
 async function join(){
  if(lock.current||room.current)return;lock.current=true;const seq=++generation.current,c=new AbortController();abort.current=c;setPhase("connecting");setError("");setNotice("");
  try{
   const sdk=await loadConferenceSDK();if(seq!==generation.current)return;
   const response=await fetch(endpoint,{method:"POST",cache:"no-store",signal:c.signal});
   const p=await response.json();if(!response.ok||typeof p.participantToken!=="string"||typeof p.serverUrl!=="string")throw Error(p.error||"Could not authorize conference.");
   if(seq!==generation.current)return;
   if(!personalKind){if(typeof p.sessionId!=="string"||!Number.isFinite(Date.parse(p.expiresAt)))throw Error("Conference session unavailable.");sessionRef.current=p.sessionId;setDeadline(Date.parse(p.expiresAt));}
   const r=new sdk.Room({adaptiveStream:true,dynacast:true});room.current=r;
   const refresh=()=>sync(r),reconnecting=()=>{if(room.current===r)setPhase("reconnecting");},reconnected=()=>{if(room.current===r){setPhase("connected");sync(r);}},disconnected=()=>{if(room.current===r){setNotice("Connection ended. You can rejoin.");void disconnect();}};
   const events=["participantConnected","participantDisconnected","trackSubscribed","trackUnsubscribed","trackMuted","trackUnmuted","localTrackPublished","localTrackUnpublished","activeSpeakersChanged","audioPlaybackChanged","participantNameChanged","trackPublished","trackUnpublished"];
   for(const e of events)r.on(e,refresh);r.on("reconnecting",reconnecting).on("reconnected",reconnected).on("disconnected",disconnected);
   cleanup.current=()=>{for(const e of events)r.off(e,refresh);r.off("reconnecting",reconnecting).off("reconnected",reconnected).off("disconnected",disconnected);};
   await r.connect(p.serverUrl,p.participantToken,{autoSubscribe:true});
   if(seq!==generation.current){await r.disconnect(true).catch(()=>undefined);return;}
   setPhase("connected");setStarted(Date.now());setElapsed(0);sync(r);void refreshDevices();
  }catch(e){if(seq===generation.current){setError(e instanceof Error?e.message:"Could not connect.");await disconnect();}}finally{if(seq===generation.current)lock.current=false;}
 }
 async function toggle(kind:"mic"|"camera"|"screen"){
  const r=room.current;if(!r||lock.current||phase!=="connected")return;lock.current=true;setBusy(true);setNotice("");const seq=generation.current;
  try{const p=r.localParticipant;if(kind==="mic")await p.setMicrophoneEnabled(!p.isMicrophoneEnabled);if(kind==="camera")await p.setCameraEnabled(!p.isCameraEnabled);if(kind==="screen")await p.setScreenShareEnabled(!p.isScreenShareEnabled,{audio:false});sync(r);void refreshDevices();}
  catch{if(seq===generation.current)setNotice("Could not change media. Check permissions or device availability.");}finally{if(seq===generation.current){lock.current=false;setBusy(false);}}
 }
 async function switchDevice(kind:MediaDeviceKind,id:string){
  const r=room.current;if(!r||lock.current||!id)return;lock.current=true;setBusy(true);const seq=generation.current;try{if(!await r.switchActiveDevice(kind,id))throw Error();if(seq===generation.current)setSelected(s=>({...s,[kind]:id}));}catch{if(seq===generation.current)setNotice("Unable to switch device.");}finally{if(seq===generation.current){lock.current=false;setBusy(false);}}
 }
 useEffect(()=>{if(!deadline||personalKind)return;const timer=window.setInterval(()=>{if(Date.now()>=deadline){setNotice("Conference reached its 30-minute limit.");void disconnect();}},1000);return()=>window.clearInterval(timer);},[deadline,personalKind]);
 async function moderate(action:"end"|"remove"|"mute",identity?:string){
  if(!isHost||personalKind||!sessionRef.current||moderationLock.current)return;
  if(action!=="mute"&&!window.confirm(action==="end"?"End this conference for everyone?":"Remove this participant for the rest of this conference?"))return;
  moderationLock.current=true;setModerating(true);setNotice("");
  try{const response=await fetch("/api/communities/"+encodeURIComponent(communityId)+"/self-hosted-call/moderate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:sessionRef.current,action,identity}),cache:"no-store"});const p=await response.json();if(!response.ok)throw Error(p.error||"Moderation failed.");if(action==="end"){await disconnect();setNotice(p.mediaCleanup?"Conference ended.":"Session closed; media cleanup is pending.");}else if(action==="remove")setNotice(p.mediaCleanup?"Participant removed and new tokens blocked.":"New tokens blocked; media removal is pending.");else setNotice(p.mutedTracks?"Microphone muted. Participant may unmute.":"No active microphone track.");}catch(e){setNotice(e instanceof Error?e.message:"Moderation failed.");}finally{moderationLock.current=false;setModerating(false);}
 }
 const me=participants.find(p=>p.identity===localId),shares=participants.filter(p=>{const pub=p.getTrackPublication("screen_share");return pub?.track&&!pub.isMuted;});
 const joined=phase==="connected"||phase==="reconnecting";
 return <section aria-label={personalKind?"Native private call":"Native conference"} className="mt-6 min-w-0 rounded-2xl border border-emerald-200/15 bg-[#111c16] p-3 sm:p-5">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200/70">Converge native · Self-hosted media</p><h2 className="mt-1 text-lg font-semibold">{joined?(personalKind?"Private call":"Conference room"):"Ready to join?"}</h2></div><div className="text-right text-xs text-white/60"><p role="status" className={phase==="connected"?"text-emerald-200":"text-white/65"}>{phase==="connected"?"Connected":phase==="reconnecting"?"Reconnecting…":phase==="connecting"?"Connecting…":"Not connected"}</p>{joined&&<p className="mt-1 tabular-nums">{formatElapsed(elapsed)} · {participants.length} / {personalKind?2:10}</p>}</div></div>
  {error&&<p role="alert" className="mt-3 rounded-xl border border-red-300/20 p-3 text-sm text-red-100">{error}</p>}
  {notice&&<p role="status" className="mt-3 text-xs text-amber-100">{notice}</p>}
  {!joined?<div className="mt-4 grid min-h-64 place-items-center rounded-xl border border-white/10 bg-[#17251e] p-6 text-center"><div><div className="mx-auto grid size-16 place-items-center rounded-full bg-[#345743] text-xl font-semibold text-emerald-100">C</div><p className="mt-3 font-semibold">Join with microphone and camera off</p><p className="mt-2 text-xs text-white/60">Enable media only when you are ready. No automatic recording or transcription. A labeled AI participant may speak only after host approval and participant notice.</p><button type="button" onClick={()=>void join()} disabled={phase==="connecting"} className="mt-5 min-h-12 rounded-xl bg-emerald-200 px-6 text-sm font-bold text-[#0b1710] disabled:opacity-50">{phase==="connecting"?"Connecting…" :personalKind?"Connect call":"Join conference"}</button>{phase==="connecting"&&<button type="button" onClick={()=>void disconnect()} className={control+" ml-2"}>Cancel</button>}</div></div>:<>
  {audioBlocked&&<button type="button" className={control+" mt-3"} onClick={()=>{const r=room.current;if(r)void r.startAudio().then(()=>sync(r)).catch(()=>setNotice("Audio playback remains blocked."));}}>Enable incoming audio</button>}
  <div className="mt-4 grid gap-3">{shares.map(p=><div key={p.identity} className="relative aspect-video overflow-hidden rounded-xl border border-emerald-200/30 bg-black"><TrackView track={p.getTrackPublication("screen_share")!.track!} video local={p.identity===localId}/><span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-1 text-xs">{participantLabel(p,p.identity===localId)} · Screen share</span></div>)}</div>
  <div className={"mt-3 grid gap-2 sm:gap-3 "+(participants.length===1?"grid-cols-1":participants.length<=4?"grid-cols-2":"grid-cols-2 lg:grid-cols-3")}>{participants.map(p=><Tile key={p.identity} p={p} local={p.identity===localId}/>)}</div>
  <div aria-hidden="true">{participants.filter(p=>p.identity!==localId).flatMap(p=>[...p.trackPublications.values()].filter(pub=>pub.track?.kind==="audio").map(pub=><TrackView key={p.identity+"-"+pub.trackSid} track={pub.track!} video={false}/>))}</div>
  <div className="mt-4 flex flex-wrap justify-center gap-2 rounded-xl border border-white/10 bg-[#0b1110] p-3">
   <button type="button" aria-pressed={!!me?.isMicrophoneEnabled} className={control} disabled={busy||phase!=="connected"} onClick={()=>void toggle("mic")}>{me?.isMicrophoneEnabled?"Mute mic":"Unmute mic"}</button>
   {personalKind!=="audio"&&<button type="button" aria-pressed={!!me?.isCameraEnabled} className={control} disabled={busy||phase!=="connected"} onClick={()=>void toggle("camera")}>{me?.isCameraEnabled?"Stop camera":"Start camera"}</button>}
   {!personalKind&&<button type="button" aria-pressed={!!me?.isScreenShareEnabled} className={control} disabled={busy||phase!=="connected"||!navigator.mediaDevices?.getDisplayMedia} onClick={()=>void toggle("screen")}>{me?.isScreenShareEnabled?"Stop share":"Share screen"}</button>}
   <button type="button" className={control} aria-expanded={settings} onClick={()=>{setSettings(!settings);void refreshDevices();}}>Devices</button>
   <button type="button" className={control} aria-expanded={roster} onClick={()=>setRoster(!roster)}>People ({participants.length})</button>
   <button type="button" className="min-h-12 rounded-xl bg-red-700 px-5 text-xs font-bold text-white" onClick={()=>{void disconnect();onLeave();}}>Leave call</button>
  </div>
  {settings&&<div className="mt-3 rounded-xl border border-white/10 p-4"><h3 className="text-sm font-semibold">Media devices</h3>{(["audioinput","videoinput","audiooutput"] as MediaDeviceKind[]).map(kind=><label key={kind} className="mt-3 block text-xs text-white/70">{kind==="audioinput"?"Microphone":kind==="videoinput"?"Camera":"Speaker"}<select className="mt-1 w-full rounded-lg border border-white/10 bg-[#0b1110] p-2" disabled={busy} value={selected[kind]??""} onChange={e=>void switchDevice(kind,e.target.value)}><option value="">Current device</option>{devices.filter(d=>d.kind===kind&&d.deviceId).map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||"Device "+(i+1)}</option>)}</select></label>)}<p className="mt-2 text-xs text-white/45">Device labels and speaker switching depend on browser permissions and support.</p></div>}
  {isHost&&!personalKind&&<ConvergeVoicePreview communityId={communityId}/>}
  {isHost&&!personalKind&&sessionRef.current&&phase==="connected"&&<ConvergeHearingPreview key={sessionRef.current} communityId={communityId} sessionId={sessionRef.current} humanSpeaking={participants.some(p=>!p.identity.startsWith("converge-ai-")&&p.isSpeaking)}/> }
  {isHost&&!personalKind&&<div className="mt-3 rounded-xl border border-emerald-200/15 p-3"><p className="text-xs text-white/60">Host controls · mute is temporary; removal blocks new tokens for this session.</p><button type="button" disabled={moderating} className="mt-2 min-h-11 rounded-xl border border-red-300/25 px-4 text-xs font-semibold text-red-100 disabled:opacity-40" onClick={()=>void moderate("end")}>End for everyone</button></div>}
  {roster&&<div className="mt-3 rounded-xl border border-white/10 p-4"><h3 className="text-sm font-semibold">Participants</h3>{participants.map(p=><div key={p.identity} className="mt-3 flex justify-between gap-2 text-xs"><span className="truncate">{participantLabel(p,p.identity===localId)}</span><span className="shrink-0 text-white/60">{p.isMicrophoneEnabled?"Mic on":"Muted"} · {p.isCameraEnabled?"Camera on":"Camera off"}</span>{isHost&&!personalKind&&p.identity!==localId&&!p.identity.startsWith("converge-ai-")&&<div className="flex flex-wrap gap-2"><button type="button" className="min-h-9 rounded-lg border border-white/15 px-2 text-xs disabled:opacity-40" disabled={moderating} onClick={()=>void moderate("mute",p.identity)}>Mute</button><button type="button" className="min-h-9 rounded-lg border border-red-300/25 px-2 text-xs text-red-100 disabled:opacity-40" disabled={moderating} onClick={()=>void moderate("remove",p.identity)}>Remove</button></div>}</div>)}</div>}
  </>}
 </section>;
}
