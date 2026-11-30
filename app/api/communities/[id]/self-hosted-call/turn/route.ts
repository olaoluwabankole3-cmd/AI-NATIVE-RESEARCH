import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {mediaConfig,uuid} from "@/lib/self-hosted-media";
import {voiceConfig,synthesizeLocalVoice} from "@/lib/converge-voice";
import {isVoiceId} from "@/lib/converge-voice-presets";
import {localReasoningConfig,reasonLocally} from "@/lib/local-conference-reasoning";
import {validateQuestion} from "@/lib/native-ai-turn";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=90;
type Params={params:Promise<{id:string}>};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
async function authorize(id:string){
 if(!uuid.test(id))return {error:reply({error:"Invalid community."},400)};
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return {error:reply({error:"Sign in first."},401)};
 const admin=await createCommunityAdminClient();if(!admin)return {error:reply({error:"Access unavailable."},503)};
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error||!access.canParticipate||!access.isOwner)return {error:reply({error:"Only the community owner may control AI turns."},403)};
 return {admin,user};
}
export async function GET(_request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 return reply({configured:!!mediaConfig()&&!!voiceConfig()&&!!localReasoningConfig()});
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const ctx=await authorize(id);if(ctx.error)return ctx.error;
 const admin=ctx.admin!,owner=ctx.user!.id;
 const raw=await request.text();if(raw.length>8000)return reply({error:"Request too large."},413);
 let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400);}
 if(!p||typeof p.sessionId!=="string"||!uuid.test(p.sessionId)||typeof p.turnId!=="string"||!uuid.test(p.turnId)||!["prepare","play","finish","cancel"].includes(p.action))return reply({error:"Invalid AI turn."},400);
 const sessionId=p.sessionId,turnId=p.turnId;
 async function session(){
  const q=await admin.from("native_conference_sessions").select("expires_at,ended_at").eq("id",sessionId).eq("community_id",id).maybeSingle();
  if(q.error||!q.data)return null;
  return q.data;
 }
 const s=await session();if(!s)return reply({error:"Conference unavailable."},404);
 // Cancellation remains available even if the feature or session has ended.
 if(p.action==="cancel"){
  const pending=await admin.from("native_ai_turns").update({cancel_requested:true,updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PREPARING").select("id").maybeSingle();
  const stopped=await admin.from("native_ai_turns").update({state:"CANCELLED",cancel_requested:true,updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).in("state",["READY","PLAYING"]).select("id").maybeSingle();
  if(pending.error||stopped.error)return reply({error:"Cancellation could not be confirmed."},503);
  return reply({cancelRequested:!!pending.data||!!stopped.data});
 }
 if(p.action==="finish"){
  const r=await admin.from("native_ai_turns").update({state:"FINISHED",updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PLAYING").select("id").maybeSingle();
  return r.error?reply({error:"Turn completion unavailable."},503):reply({finished:!!r.data});
 }
 const voice=voiceConfig(),reason=localReasoningConfig();
 if(!mediaConfig()||!voice||!reason)return reply({error:"Local AI turns disabled."},503);
 if(s.ended_at||Date.parse(s.expires_at)<=Date.now())return reply({error:"Conference has ended."},409);
 if(p.action==="play"){
  const r=await admin.from("native_ai_turns").update({state:"PLAYING",updated_at:new Date().toISOString(),lease_until:new Date(Math.min(Date.parse(s.expires_at),Date.now()+35000)).toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","READY").eq("cancel_requested",false).gt("lease_until",new Date().toISOString()).select("id,lease_until").maybeSingle();
  if(r.error||!r.data)return reply({error:"Turn expired, cancelled or already played."},409);
  return reply({playing:true,expiresAt:r.data.lease_until});
 }
 if(p.attested!==true||!isVoiceId(p.voice))return reply({error:"Confirm reviewed question and synthetic response notice."},400);
 let question:string;try{question=validateQuestion(p.question);}catch{return reply({error:"Enter a reviewed question of at most 1000 characters."},400);}
 const reserved=await admin.rpc("reserve_native_ai_turn",{p_session:sessionId,p_owner:owner,p_turn:turnId});
 if(reserved.error||reserved.data!==true)return reply({error:"Another AI turn is active or the turn limit was reached."},429);
 async function live(){
  const [current,access,turn]=await Promise.all([session(),getCommunityAccess(admin,id,owner),admin.from("native_ai_turns").select("state,cancel_requested,lease_until").eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).maybeSingle()]);
  return !!current&&!current.ended_at&&Date.parse(current.expires_at)>Date.now()&&!access.error&&access.canParticipate&&access.isOwner&&!turn.error&&turn.data?.state==="PREPARING"&&!turn.data.cancel_requested&&Date.parse(turn.data.lease_until)>Date.now()&&!request.signal.aborted;
 }
 try{
  if(!await live())throw Error("Turn cancelled.");
  const answer=await reasonLocally(reason,question,request.signal);
  if(!await live())throw Error("Turn cancelled.");
  const audio=await synthesizeLocalVoice(voice,answer,p.voice);
  if(!await live())throw Error("Turn cancelled.");
  const deadline=new Date(Math.min(Date.parse(s.expires_at),Date.now()+45000)).toISOString();
  const ready=await admin.from("native_ai_turns").update({state:"READY",lease_until:deadline,updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PREPARING").eq("cancel_requested",false).gt("lease_until",new Date().toISOString()).select("id").maybeSingle();
  if(ready.error||!ready.data)throw Error("Turn cancelled.");
  return reply({turnId,answer,audioBase64:audio.toString("base64"),expiresAt:deadline});
 }catch{
  // A cancelled in-flight generation holds its lease until work returns or the lease expires.
  const cancelled=await admin.from("native_ai_turns").update({state:"CANCELLED",updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PREPARING").eq("cancel_requested",true).select("id").maybeSingle();
  if(!cancelled.data)await admin.from("native_ai_turns").update({state:"FAILED",updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PREPARING");
  return reply({error:"AI turn stopped or local reasoning/voice is unavailable."},503);
 }
}
