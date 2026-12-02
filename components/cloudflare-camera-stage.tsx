"use client";
import {useEffect,useRef,useState} from "react";

export type CameraParticipant={id?:string;name?:string;videoEnabled?:boolean;audioEnabled?:boolean;videoTrack?:MediaStreamTrack|null;roomJoined?:boolean};
export type CameraMeeting={self?:CameraParticipant;participants?:{joined?:{toArray?:()=>CameraParticipant[];values?:()=>IterableIterator<CameraParticipant>}}};
type Tile={id:string;name:string;local:boolean;videoEnabled:boolean;audioEnabled:boolean;track:MediaStreamTrack|null;readyState:string;muted:boolean};
function snapshot(meeting:CameraMeeting):Tile[]{
 if(!meeting.self?.roomJoined)return [];
 const joined=meeting.participants?.joined;
 const remote=typeof joined?.toArray==="function"?joined.toArray():typeof joined?.values==="function"?Array.from(joined.values()):[];
 const seen=new Set<string>();
 return [meeting.self,...remote].flatMap((p,i)=>{
  const local=i===0,id=p.id||(local?"self":"");
  if(!id||seen.has(id))return [];seen.add(id);
  const track=p.videoEnabled&&p.videoTrack?.kind==="video"?p.videoTrack:null;
  return [{id,name:local?"You":p.name?.trim()||"Participant",local,videoEnabled:p.videoEnabled===true,audioEnabled:p.audioEnabled===true,track,readyState:track?.readyState||"",muted:track?.muted??false}];
 }).slice(0,10);
}
function same(a:Tile[],b:Tile[]){
 return a.length===b.length&&a.every((p,i)=>{const q=b[i];return p.id===q.id&&p.name===q.name&&p.videoEnabled===q.videoEnabled&&p.audioEnabled===q.audioEnabled&&p.track===q.track&&p.readyState===q.readyState&&p.muted===q.muted;});
}
function CameraTile({p}:{p:Tile}){
 const video=useRef<HTMLVideoElement>(null);
 const [playing,setPlaying]=useState(false),[blocked,setBlocked]=useState(false);
 useEffect(()=>{
  const el=video.current;setPlaying(false);setBlocked(false);
  if(!el||!p.track||p.readyState==="ended")return;
  // Attach existing SDK video tracks only; never request a second camera, stop SDK tracks or attach audio.
  const stream=new MediaStream([p.track]);el.srcObject=stream;
  let alive=true;void el.play().catch(()=>{if(alive)setBlocked(true);});
  return()=>{alive=false;if(el.srcObject===stream){el.pause();el.srcObject=null;}};
 },[p.track,p.readyState]);
 return <article className="relative isolate aspect-video min-h-36 overflow-hidden rounded-2xl border border-emerald-100/10 bg-[#101d17]">
  {p.track&&p.readyState!=="ended"&&<video ref={video} autoPlay playsInline muted onPlaying={()=>{setPlaying(true);setBlocked(false);}} onWaiting={()=>setPlaying(false)} onEmptied={()=>setPlaying(false)} onError={()=>setPlaying(false)} className={"absolute inset-0 h-full w-full object-contain "+(p.local?"-scale-x-100":"")}/>}
  {(!playing||!p.videoEnabled||p.muted)&&<div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#101d17]"><div className="grid h-14 w-14 place-items-center rounded-full border border-emerald-200/20 bg-emerald-200/10 text-xl font-semibold text-emerald-100">{p.name.slice(0,1).toUpperCase()}</div><span className="text-xs text-white/60">{!p.videoEnabled?"Camera off":p.readyState==="ended"?"Camera track ended":p.track?"Waiting for video frames":"Waiting for camera track"}</span></div>}
  {blocked&&<button type="button" className="absolute inset-x-0 bottom-12 mx-auto w-fit rounded-lg bg-emerald-200 px-3 py-2 text-xs font-bold text-[#0b1110]" onClick={()=>void video.current?.play().then(()=>setBlocked(false)).catch(()=>setBlocked(true))}>Play video</button>}
  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-5"><span className="truncate text-xs font-semibold">{p.name}</span><span className="rounded bg-black/45 px-2 py-1 text-[10px] text-white/75">{p.audioEnabled?"Mic on":"Muted"}</span></div>
 </article>;
}
export function CloudflareCameraStage({meeting}:{meeting:CameraMeeting}){
 const [tiles,setTiles]=useState<Tile[]>([]);
 const [show,setShow]=useState(true);
 useEffect(()=>{
  let active=true;
  function refresh(){if(!active)return;try{const next=snapshot(meeting);setTiles(old=>same(old,next)?old:next);}catch{setTiles([]);}}
  refresh();const timer=window.setInterval(refresh,500);return()=>{active=false;window.clearInterval(timer);};
 },[meeting]);
 if(!tiles.length)return null;
 return <section className="border-b border-emerald-200/10 bg-[#0e1813] p-3 sm:p-5" aria-label="Converge camera grid">
  <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-emerald-200/65">Converge · Camera view</p><h2 className="mt-1 text-sm font-semibold text-white">Participants <span className="ml-1 text-white/45">{tiles.length}</span></h2></div><button type="button" aria-expanded={show} onClick={()=>setShow(v=>!v)} className="min-h-10 rounded-lg border border-white/15 px-3 text-xs text-white/75">{show?"Hide camera view":"Show camera view"}</button></div>
  {show&&<><div className={"grid gap-2 sm:gap-3 "+(tiles.length===1?"grid-cols-1 max-w-2xl mx-auto":tiles.length<=4?"grid-cols-1 sm:grid-cols-2":"grid-cols-2 lg:grid-cols-3")}>{tiles.map(p=><CameraTile key={p.id} p={p}/>)}</div><p className="mt-3 text-[11px] text-white/50">Camera view uses the same live video tracks as the meeting. Use the meeting controls below to turn cameras on or off, share your screen, or change devices.</p></>}
 </section>;
}
