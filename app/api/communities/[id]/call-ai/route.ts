import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {getCloudflareSession,issueCloudflareVoiceParticipantToken} from "@/lib/community-calls";
import {callVoiceConfigured,synthesizeCallVoice} from "@/lib/community-call-voice";
import {getAgents,runAgent,runTrainingTutor} from "@/lib/agent-runtime";
import type {TrainingModule} from "@/lib/training-tutor";
export const dynamic="force-dynamic";
export const maxDuration=60;
type Params={params:Promise<{id:string}>};
const valid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
async function authorize(id:string,topicId:string|null){
 if(!valid(id))return {error:reply({error:"Invalid community."},400)};
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return {error:reply({error:"Sign in first."},401)};
 if(topicId!==null){
  if(!valid(topicId))return {error:reply({error:"Invalid topic."},400)};
  const topic=await auth.from("topics").select("id").eq("id",topicId).eq("community_id",id).maybeSingle();
  if(topic.error||!topic.data)return {error:reply({error:"Topic unavailable."},404)};
 }
 const admin=await createCommunityAdminClient();if(!admin)return {error:reply({error:"Service unavailable."},503)};
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error)return {error:reply({error:"Access unavailable."},503)};
 if(!access.canParticipate||!access.isOwner||!access.community)return {error:reply({error:"Only the community owner can control the experimental AI voice."},403)};
 return {admin,user,community:access.community};
}
export async function GET(request:Request,{params}:Params){
 const {id}=await params;const topicId=new URL(request.url).searchParams.get("topic");const ctx=await authorize(id,topicId);if(ctx.error)return ctx.error;
 if(!callVoiceConfigured())return reply({enabled:false});
 if(ctx.community!.purpose==="TRAINING"){
  const [settings,modules]=await Promise.all([ctx.admin!.from("training_tutor_settings").select("enabled").eq("community_id",id).maybeSingle(),ctx.admin!.from("training_modules").select("id,title,position").eq("community_id",id).eq("covered",true).order("position").limit(201)]);
  if(settings.error||modules.error||!modules.data||modules.data.length>200)return reply({error:"Course context unavailable."},503);
  return reply({enabled:settings.data?.enabled===true,mode:"TRAINING",modules:modules.data});
 }
 return reply({enabled:true,mode:"RESEARCH",agents:(await getAgents()).map(a=>({id:a.id,name:a.name,role:a.role}))});
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;const topicId=new URL(request.url).searchParams.get("topic");const ctx=await authorize(id,topicId);if(ctx.error)return ctx.error;
 if(!callVoiceConfigured())return reply({error:"Experimental AI voice is not configured."},503);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const raw=await request.text();if(raw.length>10000)return reply({error:"Request too large."},413);
 let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400)}
 if(!p||typeof p!=="object"||Array.isArray(p)||p.attested!==true)return reply({error:"Confirm participant notice and provider processing."},400);
 const admin=ctx.admin!,owner=ctx.user!.id;
 const row=await admin.from(topicId?"topic_group_call_rooms":"community_group_call_rooms").select("meeting_id").eq(topicId?"topic_id":"community_id",topicId??id).maybeSingle();
 if(row.error||!row.data?.meeting_id)return reply({error:"Start a live community call first."},409);
 const meetingId=row.data.meeting_id;
 try{
  const session=await getCloudflareSession(meetingId);
  if(!session.active||session.expired||session.participants>=10)return reply({error:"An active call with a free participant slot is required."},409);
  if(p.action==="prepare"){
   if(typeof p.question!=="string"||!p.question.trim()||p.question.length>1000)return reply({error:"Enter a short question."},400);
   let module:TrainingModule|undefined;let guidance="";let agent;
   if(ctx.community!.purpose==="TRAINING"){
    if(!valid(p.moduleId))return reply({error:"Select a covered module."},400);
    const [settings,lesson]=await Promise.all([admin.from("training_tutor_settings").select("enabled,guidance").eq("community_id",id).maybeSingle(),admin.from("training_modules").select("id,community_id,title,objectives,material,position,covered,updated_at").eq("community_id",id).eq("id",p.moduleId).eq("covered",true).maybeSingle()]);
    if(settings.error||lesson.error||!settings.data?.enabled||!lesson.data)return reply({error:"Enable the tutor and choose a covered module."},409);
    module=lesson.data as TrainingModule;guidance=settings.data.guidance??"";
   }else{
    agent=(await getAgents()).find(a=>a.id===p.agentId);if(!agent)return reply({error:"Choose a registered research specialist."},400);
   }
   const turnId=crypto.randomUUID();
   const reserved=await admin.rpc(topicId?"reserve_topic_ai_call_turn":"reserve_community_ai_call_turn",{[topicId?"p_topic":"p_community"]:topicId??id,p_meeting:meetingId,p_owner:owner,p_turn:turnId});
   if(reserved.error||reserved.data!==true)return reply({error:"AI turn limit reached or another turn is reserved."},429);
   const question=p.question.trim();
   const content=module?(await runTrainingTutor(module,"EXPLAIN",question+" Please answer in one short spoken sentence.",guidance)).answer:(await runAgent(agent!,{title:"Live discussion",body:question,type:"DISCUSSION",latestMessage:question},[],[])).content;
   const speech=await synthesizeCallVoice(content);
   const access=await getCommunityAccess(admin,id,owner);
   if(access.error||!access.canParticipate||!access.isOwner)return reply({error:"Access changed."},403);
   return reply({turnId,...speech,expiresAt:new Date(Date.now()+60000).toISOString()});
  }
  if(p.action==="publish"){
   if(!valid(p.turnId))return reply({error:"Prepare a contribution first."},400);
   if(ctx.community!.purpose==="TRAINING"){
    const settings=await admin.from("training_tutor_settings").select("enabled").eq("community_id",id).maybeSingle();
    if(settings.error||!settings.data?.enabled)return reply({error:"Classroom tutor is disabled."},409);
   }
   const claimed=await admin.from(topicId?"topic_ai_call_turns":"community_ai_call_turns").update({token_issued:true}).eq(topicId?"topic_id":"community_id",topicId??id).eq("meeting_id",meetingId).eq("owner_id",owner).eq("turn_id",p.turnId).eq("token_issued",false).gte("reserved_at",new Date(Date.now()-90000).toISOString()).select("turn_id").maybeSingle();
   if(claimed.error||!claimed.data)return reply({error:"Prepared turn expired or was already used."},409);
   const authToken=await issueCloudflareVoiceParticipantToken(meetingId,p.turnId);
   return reply({authToken});
  }
  return reply({error:"Unsupported action."},400);
 }catch{return reply({error:"AI voice or meeting service unavailable. Human calling remains available."},503);}
}
