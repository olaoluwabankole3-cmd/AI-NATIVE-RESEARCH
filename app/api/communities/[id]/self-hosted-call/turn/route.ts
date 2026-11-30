import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {mediaConfig,uuid,aiSessionMediaToken,listSessionParticipants,removeAIFromSession} from "@/lib/self-hosted-media";
import {aiMediaWorkerConfig,prepareAIMedia,startAIMedia,stopAIMedia,statusAIMedia} from "@/lib/native-ai-media-worker";
import {voiceConfig,synthesizeLocalVoice} from "@/lib/converge-voice";
import {isVoiceId} from "@/lib/converge-voice-presets";
import {localReasoningConfig,reasonWithGrounding} from "@/lib/local-conference-reasoning";
import {groundingChoices,loadGrounding} from "@/lib/native-grounding-context";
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
export async function GET(request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 try{const choices=await groundingChoices(ctx.admin!,id,ctx.user!.id,new URL(request.url).searchParams.get("topic")??undefined);return reply({configured:!!mediaConfig()&&!!voiceConfig()&&!!localReasoningConfig()&&choices.enabled,broadcast:!!aiMediaWorkerConfig(),...choices});}catch{return reply({error:"Conference context unavailable."},403);}
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const ctx=await authorize(id);if(ctx.error)return ctx.error;
 const admin=ctx.admin!,owner=ctx.user!.id;
 const raw=await request.text();if(raw.length>8000)return reply({error:"Request too large."},413);
 let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400);}
 if(!p||typeof p.sessionId!=="string"||!uuid.test(p.sessionId)||typeof p.turnId!=="string"||!uuid.test(p.turnId)||!["prepare","play","finish","cancel","broadcast","status"].includes(p.action))return reply({error:"Invalid AI turn."},400);
 const sessionId=p.sessionId,turnId=p.turnId;
 async function session(){
  const q=await admin.from("native_conference_sessions").select("expires_at,ended_at").eq("id",sessionId).eq("community_id",id).maybeSingle();
  if(q.error||!q.data)return null;
  return q.data;
 }
 const s=await session();if(!s)return reply({error:"Conference unavailable."},404);
 const worker=aiMediaWorkerConfig(),media=mediaConfig();
 async function contextCurrent(){
  const q=await admin.from("native_ai_turns").select("grounding_selection,grounding_revision").eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).maybeSingle();
  if(q.error||!q.data?.grounding_selection||!q.data.grounding_revision)return false;
  try{const current=await loadGrounding(admin,id,owner,q.data.grounding_selection);return current.revision===q.data.grounding_revision;}catch{return false;}
 }
 async function cleanupAI(){
  const outcomes=await Promise.allSettled([worker?stopAIMedia(worker,turnId):Promise.resolve(null),media?removeAIFromSession(media,sessionId,turnId):Promise.resolve()]);
  return outcomes.every(o=>o.status==="fulfilled")&&(!worker||(outcomes[0].status==="fulfilled"&&outcomes[0].value?.cleanupDone===true));
 }
 // Cancellation remains available even if the feature or session has ended.
 if(p.action==="cancel"){
  const pending=await admin.from("native_ai_turns").update({cancel_requested:true,updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PREPARING").select("id").maybeSingle();
  const stopped=await admin.from("native_ai_turns").update({state:"CANCELLED",cancel_requested:true,updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).in("state",["READY","PLAYING"]).select("id").maybeSingle();
  if(pending.error||stopped.error)return reply({error:"Cancellation could not be confirmed."},503);
  const cleanup=(!pending.data&&!stopped.data)?false:await cleanupAI();
  return reply({cancelRequested:!!pending.data||!!stopped.data,cleanupConfirmed:cleanup});
 }
 if(p.action==="finish"){
  if(worker)return reply({error:"Broadcast completion is worker-controlled."},409);
  const r=await admin.from("native_ai_turns").update({state:"FINISHED",updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PLAYING").select("id").maybeSingle();
  return r.error?reply({error:"Turn completion unavailable."},503):reply({finished:!!r.data});
 }
 const voice=voiceConfig(),reason=localReasoningConfig();
 if(!mediaConfig()||!voice||!reason)return reply({error:"Local AI turns disabled."},503);
 if(s.ended_at||Date.parse(s.expires_at)<=Date.now())return reply({error:"Conference has ended."},409);
 if(p.action==="status"){
  const q=await admin.from("native_ai_turns").select("state,lease_until,cancel_requested").eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).maybeSingle();
  if(q.error||!q.data||!worker)return reply({error:"Turn unavailable."},404);
  if(q.data.state!=="PLAYING"||q.data.cancel_requested||Date.parse(q.data.lease_until)<=Date.now()){await cleanupAI();return reply({state:"cancelled"});}
  try{const status=await statusAIMedia(worker,turnId);
   if(["finished","failed","cancelled","expired","missing"].includes(status.state)){
    const state=status.state==="finished"?"FINISHED":status.state==="cancelled"?"CANCELLED":"FAILED";
    await admin.from("native_ai_turns").update({state,updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("state","PLAYING");
    await cleanupAI();
   }
   return reply({state:status.state});
  }catch{return reply({error:"AI participant status unavailable."},503);}
 }
 if((p.action==="broadcast"||p.action==="play")&&!await contextCurrent())return reply({error:"Selected material or access changed. Prepare a new contribution."},409);
 if(p.action==="broadcast"){
  if(!worker||!media||p.attested!==true)return reply({error:"AI broadcasting disabled or notice not confirmed."},403);
  let claimedHere=false;
  try{
   const people=await listSessionParticipants(media,sessionId);
   if(!people.some(x=>x.identity==="member-"+owner)||people.length>=10||people.some(x=>x.identity.startsWith("converge-ai-")))return reply({error:"Join the room as host and leave a free participant slot."},409);
   const deadline=new Date(Math.min(Date.parse(s.expires_at),Date.now()+35000)).toISOString();
   const claimed=await admin.from("native_ai_turns").update({state:"PLAYING",lease_until:deadline,updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","READY").eq("cancel_requested",false).gt("lease_until",new Date().toISOString()).select("id").maybeSingle();
   if(claimed.error||!claimed.data)return reply({error:"Turn expired or already used."},409);
   claimedHere=true;
   const fresh=await session(),access=await getCommunityAccess(admin,id,owner);
   if(!fresh||fresh.ended_at||Date.parse(fresh.expires_at)<=Date.now()||access.error||!access.canParticipate||!access.isOwner)throw Error("Access changed.");
   if(!await contextCurrent())throw Error("Selected material changed.");
   await startAIMedia(worker,turnId,sessionId,aiSessionMediaToken(media,sessionId,turnId,deadline),deadline);
   const q=await admin.from("native_ai_turns").select("state,cancel_requested").eq("id",turnId).eq("session_id",sessionId).maybeSingle();
   if(q.error||q.data?.state!=="PLAYING"||q.data.cancel_requested||request.signal.aborted)throw Error("Turn cancelled.");
   return reply({broadcasting:true,expiresAt:deadline});
  }catch{if(claimedHere){await cleanupAI();await admin.from("native_ai_turns").update({state:"FAILED",updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PLAYING");}return reply({error:"AI participant could not join; human calling remains available."},503);}
 }
 if(p.action==="play"){
  if(worker)return reply({error:"Use the dedicated AI participant."},409);
  const r=await admin.from("native_ai_turns").update({state:"PLAYING",updated_at:new Date().toISOString(),lease_until:new Date(Math.min(Date.parse(s.expires_at),Date.now()+35000)).toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","READY").eq("cancel_requested",false).gt("lease_until",new Date().toISOString()).select("id,lease_until").maybeSingle();
  if(r.error||!r.data)return reply({error:"Turn expired, cancelled or already played."},409);
  return reply({playing:true,expiresAt:r.data.lease_until});
 }
 if(p.attested!==true||p.shareAttested!==true||!isVoiceId(p.voice))return reply({error:"Confirm reviewed question and synthetic response notice."},400);
 let question:string;try{question=validateQuestion(p.question);}catch{return reply({error:"Enter a reviewed question of at most 1000 characters."},400);}
 const selection={sourceId:p.sourceId,topicId:p.topicId,role:p.role};
 let grounding;try{grounding=await loadGrounding(admin,id,owner,selection);}catch{return reply({error:"Choose an accessible research record or covered module."},403);}
 const reserved=await admin.rpc("reserve_native_ai_turn",{p_session:sessionId,p_owner:owner,p_turn:turnId});
 if(reserved.error||reserved.data!==true)return reply({error:"Another AI turn is active or the turn limit was reached."},429);
 async function live(){
  const [current,access,turn]=await Promise.all([session(),getCommunityAccess(admin,id,owner),admin.from("native_ai_turns").select("state,cancel_requested,lease_until").eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).maybeSingle()]);
  return !!current&&!current.ended_at&&Date.parse(current.expires_at)>Date.now()&&!access.error&&access.canParticipate&&access.isOwner&&!turn.error&&turn.data?.state==="PREPARING"&&!turn.data.cancel_requested&&Date.parse(turn.data.lease_until)>Date.now()&&!request.signal.aborted;
 }
 try{
  if(!await live())throw Error("Turn cancelled.");
  const result=await reasonWithGrounding(reason,question,grounding,request.signal);
  const answer=result.answer;
  const freshGrounding=await loadGrounding(admin,id,owner,selection);if(freshGrounding.revision!==grounding.revision)throw Error("Selected material changed.");
  if(!await live())throw Error("Turn cancelled.");
  const audio=await synthesizeLocalVoice(voice,answer,p.voice);
  if(!await live())throw Error("Turn cancelled.");
  const deadline=new Date(Math.min(Date.parse(s.expires_at),Date.now()+45000)).toISOString();
  if(worker){await prepareAIMedia(worker,turnId,sessionId,audio,deadline);if(!await live())throw Error("Turn cancelled.");}
  const ready=await admin.from("native_ai_turns").update({state:"READY",lease_until:deadline,updated_at:new Date().toISOString(),grounding_selection:selection,grounding_revision:grounding.revision}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PREPARING").eq("cancel_requested",false).gt("lease_until",new Date().toISOString()).select("id").maybeSingle();
  if(ready.error||!ready.data)throw Error("Turn cancelled.");
  return reply({turnId,answer,grounding:{mode:grounding.mode,role:grounding.role,sourceId:grounding.source.id,title:grounding.source.title,kind:grounding.source.kind,href:grounding.source.href,excerpt:result.excerpt,insufficient:result.insufficient},...(worker?{broadcast:true}:{audioBase64:audio.toString("base64")}),expiresAt:deadline});
 }catch{
  if(worker)await stopAIMedia(worker,turnId).catch(()=>undefined);
  // A cancelled in-flight generation holds its lease until work returns or the lease expires.
  const cancelled=await admin.from("native_ai_turns").update({state:"CANCELLED",updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PREPARING").eq("cancel_requested",true).select("id").maybeSingle();
  if(!cancelled.data)await admin.from("native_ai_turns").update({state:"FAILED",updated_at:new Date().toISOString()}).eq("id",turnId).eq("session_id",sessionId).eq("owner_id",owner).eq("state","PREPARING");
  return reply({error:"AI turn stopped or local reasoning/voice is unavailable."},503);
 }
}
