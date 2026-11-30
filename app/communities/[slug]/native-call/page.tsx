"use client";
import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import {useParams,useRouter} from "next/navigation";
import {SiteHeader} from "@/components/site-header";
import {NativeConference} from "@/components/native-conference";
import {createClient} from "@/lib/supabase/client";
export default function NativeConferencePage(){
 const {slug}=useParams<{slug:string}>(),router=useRouter(),supabase=useMemo(()=>createClient(),[]);
 const [view,setView]=useState<{id:string;name:string;isHost:boolean}|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 const back="/communities/"+encodeURIComponent(slug||"");
 useEffect(()=>{
  const c=new AbortController();setView(null);setError("");setLoading(true);
  async function check(){
   try{
    const {data:{user}}=await supabase.auth.getUser();if(c.signal.aborted)return;
    if(!user){router.replace("/sign-in?next="+encodeURIComponent(back+"/native-call"));return;}
    const {data,error}=await supabase.from("communities").select("id").eq("slug",slug).maybeSingle();
    if(c.signal.aborted)return;if(error||!data)throw Error("Community unavailable.");
    const r=await fetch("/api/communities/"+encodeURIComponent(data.id)+"/self-hosted-call/token",{cache:"no-store",signal:c.signal});
    const p=await r.json();if(!r.ok)throw Error(p.error||"Community access unavailable.");
    if(!p.configured)throw Error("Self-hosted communication is not enabled in this environment.");
    if(!c.signal.aborted)setView({id:data.id,name:p.communityName,isHost:p.isHost===true});
   }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"Could not open conference.");}finally{if(!c.signal.aborted)setLoading(false);}
  }
  void check();return()=>c.abort();
 },[slug,router,supabase,back,retry]);
 return <main className="converge-app-page min-h-screen bg-[#0b1110] pb-24 text-[#edf5ee]"><SiteHeader/><div className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-7 lg:px-10">
  <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-5"><div className="min-w-0"><Link href={back} className="text-xs font-semibold text-emerald-200/80">← Back to community</Link><p className="mt-4 text-[10px] font-bold uppercase tracking-[.16em] text-emerald-200/70">Converge Communication Engine · Test environment</p><h1 className="mt-2 break-words text-2xl font-semibold sm:text-3xl">{view?.name??"Native conference"}</h1><p className="mt-2 text-xs text-white/55">Private, membership-authorized audio and video workspace.</p></div><Link href={back} className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-4 text-xs font-semibold">Return to community</Link></header>
  {loading&&<p role="status" className="mt-6 text-sm text-white/60">Verifying community access…</p>}
  {error&&<div role="alert" className="mt-6 rounded-xl border border-red-300/20 bg-[#17251e] p-5"><p className="text-sm text-red-100">{error}</p><button type="button" className="mt-3 min-h-11 rounded-xl border border-white/15 px-4 text-xs" onClick={()=>setRetry(n=>n+1)}>Retry</button></div>}
  {view&&!loading&&<NativeConference key={view.id} communityId={view.id} isHost={view.isHost} onLeave={()=>router.push(back)}/>}
  <p className="mt-4 text-xs leading-5 text-white/45">Experimental self-hosted media. Ten participants maximum. No recording or transcription. This does not replace the existing community call.</p>
 </div></main>;
}
