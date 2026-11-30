"use client";
import Link from "next/link";
import {useEffect,useMemo,useRef,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {SiteHeader} from "@/components/site-header";
import {NativeConference} from "@/components/native-conference";
type CallView={status:string;kind:"audio"|"video";conversationId:string;isCaller:boolean;remoteName:string;ringExpiresAt:string;enabled:boolean;configured:boolean};
const control="min-h-12 rounded-xl border border-white/15 px-5 text-sm font-semibold text-white disabled:opacity-40";
export function NativePersonalCall({callId}:{callId:string}){
 const endpoint="/api/native-personal-calls/"+encodeURIComponent(callId);
 const supabase=useMemo(()=>createClient(),[]);
 const [view,setView]=useState<CallView|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[left,setLeft]=useState(false),[now,setNow]=useState(0);
 const action=useRef(false);
 useEffect(()=>{
  const c=new AbortController();let timer:ReturnType<typeof setTimeout>;let failures=0;
  async function poll(){
   try{
    const r=await fetch(endpoint,{cache:"no-store",signal:c.signal});const p=await r.json();
    if(c.signal.aborted)return;
    if(!r.ok){
     if([401,403,404].includes(r.status)){setView(null);setLeft(true);setError(p.error||"Call access changed.");return;}
     throw Error(p.error||"Call status unavailable.");
    }
    failures=0;setView(p);setError("");setLoading(false);
    if(p.enabled&&["active","ringing"].includes(p.status)){
     // Preserve the existing call-presence mechanism and stale-call cleanup.
     if(p.isCaller||p.status==="active")await supabase.rpc("heartbeat_voice_call",{p_call_id:callId});
    }
   }catch(e){if(!c.signal.aborted&&++failures>=3){setView(null);setLeft(true);setError("Unable to revalidate private call access.");}}
   finally{if(!c.signal.aborted){setLoading(false);timer=setTimeout(()=>void poll(),2500);}}
  }
  void poll();return()=>{c.abort();clearTimeout(timer);};
 },[callId,endpoint,supabase]);
 useEffect(()=>{const tick=()=>setNow(Date.now());tick();const t=setInterval(tick,1000);return()=>clearInterval(t);},[]);
 const status=view?.status==="ringing"&&now>=Date.parse(view.ringExpiresAt)?"missed":view?.status;
 async function respond(answer:boolean){
  if(action.current||!view)return;action.current=true;setBusy(true);setError("");
  try{
   if(answer){
    if(!view.enabled||view.isCaller||status!=="ringing")return;
    const r=await supabase.rpc("answer_voice_call",{p_call_id:callId});if(r.error)throw Error("Call is no longer available.");
   }else{
    // Disconnect local media immediately, even when the remote cleanup fails.
    setLeft(true);
    const r=await fetch(endpoint,{method:"DELETE",cache:"no-store"});const p=await r.json();
    if(!r.ok)throw Error(p.error||"Could not end call.");
    setView(v=>v?{...v,status:v.status==="ringing"?(v.isCaller?"missed":"declined"):"ended",configured:false}:v);
    if(p.mediaCleanup===false)setError("Call ended; media server cleanup could not be confirmed.");
   }
  }catch(e){setError(e instanceof Error?e.message:"Call action failed.");}finally{action.current=false;setBusy(false);}
 }
 const active=status==="active"&&view?.enabled&&!left;
 return <main className="converge-app-page min-h-screen bg-[#0b1110] pb-24 text-[#edf5ee]"><SiteHeader/><div className="mx-auto max-w-4xl px-4 pt-6 sm:px-7">
 <Link href={view?"/messages/"+view.conversationId:"/calls"} className="text-xs font-semibold text-emerald-200">← Return to conversation</Link>
 <section className="mt-5 rounded-2xl border border-white/10 bg-[#17251e] p-5 text-center sm:p-8">
 <p className="text-[10px] font-bold uppercase tracking-[.18em] text-emerald-200/70">Converge native · Private {view?.kind==="video"?"video":"voice"} call</p>
 <div className="mx-auto mt-5 grid size-20 place-items-center rounded-full bg-[#345743] text-2xl font-semibold">{view?.remoteName?.slice(0,1)||"C"}</div>
 <h1 className="mt-3 break-words text-2xl font-semibold">{view?.remoteName||"Private call"}</h1>
 <p role="status" className="mt-3 text-sm text-white/65">{loading?"Loading call…":!view?"Call unavailable":!view.enabled?"Native media disabled":left&&status==="active"?"Disconnected locally":status==="ringing"?view.isCaller?"Ringing…":"Incoming call":status==="active"?"Accepted · connect media below":status==="missed"?"No answer":status==="declined"?"Declined":status==="failed"?"Interrupted":"Call ended"}</p>
 {status==="ringing"&&view&&<p className="mt-2 text-xs text-white/45">{Math.max(0,Math.ceil((Date.parse(view.ringExpiresAt)-now)/1000))}s remaining</p>}
 {error&&<p role="alert" className="mt-4 text-sm text-red-100">{error}</p>}
 {view&&["ringing","active"].includes(status??"")&&<div className="mt-5 flex flex-wrap justify-center gap-3">{status==="ringing"&&!view.isCaller&&<button type="button" disabled={busy||!view.enabled} onClick={()=>void respond(true)} className="min-h-12 rounded-xl bg-emerald-200 px-6 text-sm font-bold text-[#0b1710] disabled:opacity-40">Answer</button>}<button type="button" disabled={busy} onClick={()=>void respond(false)} className={control+" bg-red-700"}>{status==="ringing"?view.isCaller?"Cancel call":"Decline":"End call"}</button></div>}
 </section>
 {active&&<NativeConference key={callId} communityId={callId} tokenEndpoint={endpoint} personalKind={view!.kind} onLeave={()=>void respond(false)}/>}
 <p className="mt-4 text-xs leading-5 text-white/45">Private two-person media room. Microphone and camera are off until enabled. No call recording or transcription. Transport encryption is not end-to-end encryption.</p>
 </div></main>;
}
