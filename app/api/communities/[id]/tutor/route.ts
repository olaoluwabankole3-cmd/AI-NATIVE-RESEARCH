import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createCommunityAdminClient,getCommunityAccess } from "@/lib/community-access";
import { runTrainingTutor } from "@/lib/agent-runtime";
import { previousTurn,tutorModes,type TutorMode,type TrainingModule } from "@/lib/training-tutor";

export const dynamic="force-dynamic";
export const maxDuration=60;
type Params={params:Promise<{id:string}>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function authorize(id:string){
  if(!uuid.test(id))return {error:reply({error:"Invalid classroom."},400)};
  const auth=await createClient();
  const {data:{user}}=await auth.auth.getUser();
  if(!user)return {error:reply({error:"Sign in to continue."},401)};
  const admin=await createCommunityAdminClient();
  if(!admin)return {error:reply({error:"Classroom storage unavailable."},503)};
  const access=await getCommunityAccess(admin,id,user.id);
  if(access.error)return {error:reply({error:"Could not verify classroom access."},503)};
  if(!access.community||access.community.purpose!=="TRAINING"||access.community.visibility!=="PRIVATE")return {error:reply({error:"Classroom not found."},404)};
  if(!access.canParticipate)return {error:reply({error:"Approved classroom membership required."},403)};
  return {admin,user,canEdit:access.isOwner};
}
export async function GET(_request:Request,{params}:Params){
  const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
  const {data,error}=await ctx.admin!.from("training_tutor_settings").select("enabled,allow_preview,guidance").eq("community_id",id).maybeSingle();
  if(error)return reply({error:"Tutor settings unavailable."},503);
  return reply({enabled:data?.enabled??false,allowPreview:data?.allow_preview??false,canEdit:ctx.canEdit,...(ctx.canEdit?{guidance:data?.guidance??""}:{})});
}
export async function POST(request:Request,{params}:Params){
  const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
  if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
  if(Number(request.headers.get("content-length")||0)>16000)return reply({error:"Request too large."},413);
  const raw=await request.text();
  if(raw.length>16000)return reply({error:"Request too large."},413);
  let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400)}
  if(!p||typeof p!=="object"||Array.isArray(p))return reply({error:"Invalid request."},400);
  if(p.action==="settings"){
    if(!ctx.canEdit)return reply({error:"Only the classroom owner can configure the AI tutor."},403);
    if(typeof p.enabled!=="boolean"||typeof p.allowPreview!=="boolean"||typeof p.guidance!=="string"||p.guidance.length>2000||p.enabled&&p.providerConsent!==true)return reply({error:"Confirm AI provider processing before enabling tutoring."},400);
    const {error}=await ctx.admin!.from("training_tutor_settings").upsert({community_id:id,enabled:p.enabled,allow_preview:p.allowPreview,guidance:p.guidance.trim(),updated_at:new Date().toISOString(),updated_by:ctx.user!.id},{onConflict:"community_id"});
    return error?reply({error:"Could not save tutor settings."},503):reply({saved:true});
  }
  if(p.action!=="ask"||typeof p.moduleId!=="string"||!uuid.test(p.moduleId)||!tutorModes.includes(p.mode)||typeof p.question!=="string"||p.question.trim().length<2||p.question.length>2000||p.providerConsent!==true)return reply({error:"Choose a module and tutoring mode, provide a question and confirm provider processing."},400);
  if(p.mode==="TEACHING_ASSISTANT"&&!ctx.canEdit)return reply({error:"Teaching assistant mode is reserved for the classroom owner."},403);
  const [settings,lesson]=await Promise.all([
    ctx.admin!.from("training_tutor_settings").select("enabled,allow_preview,guidance").eq("community_id",id).maybeSingle(),
    ctx.admin!.from("training_modules").select("id,community_id,title,objectives,material,position,covered,updated_at").eq("community_id",id).eq("id",p.moduleId).maybeSingle()
  ]);
  if(settings.error||lesson.error)return reply({error:"Classroom context unavailable."},503);
  if(!settings.data?.enabled)return reply({error:"The lecturer has not enabled AI tutoring."},409);
  if(!lesson.data)return reply({error:"Module not found in this classroom."},404);
  const module=lesson.data as TrainingModule;
  if(!module.covered&&!settings.data.allow_preview&&p.mode!=="TEACHING_ASSISTANT")return reply({error:"This module has not been covered. Ask your lecturer to enable previews."},409);
  const prior=previousTurn(p.previous,module,p.mode);
  if(p.previous&&!prior)return reply({error:"This follow-up no longer matches the lesson. Refresh and ask a new question."},409);
  const quota=await ctx.admin!.rpc("reserve_training_tutor_request",{p_user_id:ctx.user!.id,p_community_id:id});
  if(quota.error)return reply({error:"Tutor usage control unavailable."},503);
  if(quota.data!==true)return reply({error:"Wait at least 15 seconds between questions. If you’ve used all 10 requests this hour, try again later."},429);
  try{
    const result=await runTrainingTutor(module,p.mode as TutorMode,p.question.trim(),settings.data.guidance??"",prior);
    const access=await getCommunityAccess(ctx.admin!,id,ctx.user!.id);
    if(access.error||!access.canParticipate||access.community?.purpose!=="TRAINING")return reply({error:"Classroom access changed."},403);
    const current=await ctx.admin!.from("training_tutor_settings").select("enabled,allow_preview").eq("community_id",id).maybeSingle();
    if(current.error||!current.data?.enabled||(!module.covered&&!current.data.allow_preview&&p.mode!=="TEACHING_ASSISTANT"))return reply({error:"Tutor availability changed."},409);
    return reply({result,context:{id:module.id,title:module.title,position:module.position,covered:module.covered,updatedAt:module.updated_at,hasNotes:Boolean(module.material.trim())}});
  }catch{return reply({error:"The AI tutor is unavailable or could not produce a valid response. Please try later."},503);}
}
