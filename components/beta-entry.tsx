"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {createClient} from "@/lib/supabase/client";
import {authDestinationFromSearch} from "@/lib/auth/destination";
import {preview,version} from "@/lib/beta";

export function BetaEntry(){
  const [scenario,setScenario]=useState("invited");
  const [stage,setStage]=useState(preview?"review":"loading");
  const [adult,setAdult]=useState(false), [terms,setTerms]=useState(false), [privacy,setPrivacy]=useState(false);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  function reset(s:string){
    setScenario(s);setAdult(false);setTerms(false);setPrivacy(false);setError("");
    setStage(s==="outside"?"closed":"review");
  }
  const destination=()=>authDestinationFromSearch(location.search,location.origin);
  useEffect(()=>{
    if(preview)return;
    const db=createClient();
    void db.auth.getUser().then(async({data})=>{
      if(!data.user){setStage("login");return}
      const status=await db.rpc("beta_access_status");
      if(status.error){setStage("error");return}
      if(status.data==="accepted"){location.replace(destination()==="/beta"?"/communities":destination());return}
      setStage(status.data==="eligible"?"review":"closed");
    }).catch(()=>setStage("error"));
  },[]);
  async function leave(){
    if(!preview)await createClient().auth.signOut({scope:"local"});
    setStage("left");
  }
  async function accept(){
    if(!adult||!terms||!privacy||busy)return;
    if(preview){setStage("complete");return}
    setBusy(true);setError("");
    try{
      const {data,error}=await createClient().rpc("accept_beta_terms",{p_version:version,p_adult:adult,p_terms:terms,p_privacy:privacy});
      if(error||data!==true)throw Error();
      const next=destination();
      location.replace(next.startsWith("/beta")?"/communities":next);
    }catch{setError("We couldn’t save your choices. Check your connection and try again.");setBusy(false)}
  }
  return <>
    <header className="beta-top"><Link href={preview?"/beta":"/"} className="beta-word">converge<span>.</span></Link><span>Private beta · 18+</span></header>
    {preview&&<div className="beta-demo"><p><strong>Preview</strong> · No account or agreement is created.</p>
      <div role="group" aria-label="Try an access scenario">{[["invited","Invited"],["existing","Existing member"],["outside","No invitation"]].map(([key,title])=>
      <button key={key} aria-pressed={scenario===key} onClick={()=>reset(key)}>{title}</button>)}</div></div>}
    <div className="beta-columns">
      <div><p className="beta-kicker">Converge / Beta access</p>
        <h1>{stage==="closed"?"By invitation only.":stage==="left"?"You’re signed out.":stage==="complete"?"You’re ready.":scenario==="existing"?"Welcome back.":"Before you join."}</h1>
        <p className="beta-lead">The beta is free for adults aged 18 and over. New members need an invitation. Existing members keep their accounts.</p>
        <p>Use non-sensitive test material. AI specialists may process your discussions and evidence through external providers. Check their answers before relying on them.</p>
      </div>
      <section aria-label="Access requirements">
        {stage==="review"?<form onSubmit={e=>{e.preventDefault();void accept()}}>
          <h2>{scenario==="existing"?"Review the updated terms":"Confirm your eligibility"}</h2>
          <p>{preview?(scenario==="existing"?"Your existing account is recognised. No new invitation is needed.":"Invitation matched to reader@example.test."):"Your account is eligible for this beta."}</p>
          <label><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)} required/><span>I confirm that I’m 18 or older.</span></label>
          <label><input type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)} required/><span>I agree to the <a href="/terms" target="_blank" rel="noopener">Terms of Service</a>.</span></label>
          <label><input type="checkbox" checked={privacy} onChange={e=>setPrivacy(e.target.checked)} required/><span>I’ve read the <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
          <p className="beta-small">We record these confirmations, the date and the policy version. We don’t ask for your birth date or ID.</p>
          {error&&<p role="alert">{error}</p>}
          <button className="beta-primary" disabled={!adult||!terms||!privacy||busy}>{busy?"Saving…":preview?"Continue in preview →":"Enter Converge →"}</button>
          <button type="button" className="beta-link" onClick={leave}>I’m under 18 or don’t agree</button>
        </form>:stage==="loading"?<p role="status">Checking your account…</p>:<>
          <h2 role="status">{stage==="complete"?"Preview complete":stage==="closed"?"Access unavailable":stage==="left"?"Your choice is respected":stage==="login"?"Sign in to continue":"Access check unavailable"}</h2>
          <p>{stage==="complete"?"In the live beta, you would return to the community you opened or go to your communities. No consent was saved.":stage==="closed"?"Use the email address that received your beta invitation. A community link alone cannot grant beta access.":stage==="left"?"You can read the policies without joining. Participation requires all three confirmations.":stage==="login"?"New members must register with an invited email address.":"Your account hasn’t been changed. Please try again later."}</p>
          {preview?<button className="beta-link" onClick={()=>reset("invited")}>Restart preview</button>:stage==="closed"||stage==="error"?<button className="beta-link" onClick={leave}>Sign out</button>:<Link className="beta-link" href="/sign-in">Sign in</Link>}
        </>}
      </section>
    </div>
  </>
}
