import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {learningSignals,type LearningGrade,type LearningAssessment,type LearningSubmission} from "@/lib/training-learning-analytics";
import {runTrainingTutor,draftTrainingFeedback} from "@/lib/agent-runtime";
import type {TrainingModule} from "@/lib/training-tutor";
export const dynamic="force-dynamic";
export const maxDuration=60;
type Params={params:Promise<{id:string}>};
const valid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function authorize(id:string){
 if(!valid(id))return {error:reply({error:"Invalid classroom."},400)};
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return {error:reply({error:"Sign in to continue."},401)};
 const admin=await createCommunityAdminClient();if(!admin)return {error:reply({error:"Analytics storage unavailable."},503)};
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error)return {error:reply({error:"Could not verify classroom access."},503)};
 if(access.community?.purpose!=="TRAINING"||access.community.visibility!=="PRIVATE")return {error:reply({error:"Classroom not found."},404)};
 if(!access.canParticipate)return {error:reply({error:"Approved classroom membership required."},403)};
 return {admin,user,canEdit:access.isOwner};
}
type Admin=NonNullable<Awaited<ReturnType<typeof createCommunityAdminClient>>>;
async function records(admin:Admin,id:string,userId:string,owner:boolean){
 const [modules,assessments]=await Promise.all([
  admin.from("training_modules").select("id,title,position,covered").eq("community_id",id).order("position").limit(201),
  admin.from("training_assessments").select("id,module_id,kind,max_points,due_at").eq("community_id",id).limit(101)
 ]);
 let query=admin.from("training_submissions").select("id,assessment_id,student_id").eq("community_id",id).order("id").limit(501);
 if(!owner)query=query.eq("student_id",userId);
 const subs=await query;
 if(modules.error||assessments.error||subs.error||!modules.data||!assessments.data||!subs.data||modules.data.length>200||assessments.data.length>100||subs.data.length>500)throw Error("Incomplete analytics data.");
 const ids=subs.data.map(s=>s.id);
 const grades=ids.length?await admin.from("training_assessment_grades").select("submission_id,points,method").eq("community_id",id).in("submission_id",ids):{data:[],error:null};
 if(grades.error||!grades.data)throw Error("Grades unavailable.");
 return learningSignals(modules.data,assessments.data as LearningAssessment[],subs.data as LearningSubmission[],grades.data as LearningGrade[],new Date().toISOString(),!owner);
}
export async function GET(request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 const admin=ctx.admin!,userId=ctx.user!.id;
 const submissionId=new URL(request.url).searchParams.get("submission");
 if(submissionId){
  if(!valid(submissionId))return reply({error:"Invalid submission."},400);
  let q=admin.from("training_submissions").select("id,student_id").eq("community_id",id).eq("id",submissionId);
  if(!ctx.canEdit)q=q.eq("student_id",userId);
  const s=await q.maybeSingle();if(s.error||!s.data)return reply({error:"Submission unavailable."},404);
  const c=await admin.from("training_feedback_consents").select("allowed").eq("community_id",id).eq("submission_id",submissionId).eq("student_id",s.data.student_id).maybeSingle();
  if(c.error)return reply({error:"Consent unavailable."},503);
  return reply({allowed:c.data?.allowed===true});
 }
 try{return reply({modules:await records(admin,id,userId,!!ctx.canEdit),canEdit:ctx.canEdit});}
 catch{return reply({error:"Complete analytics unavailable or exceeds the current record limit."},503);}
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const raw=await request.text();if(raw.length>8000)return reply({error:"Request too large."},413);
 let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400)}
 if(!p||typeof p!=="object"||Array.isArray(p))return reply({error:"Invalid request."},400);
 const admin=ctx.admin!,userId=ctx.user!.id;
 if(p.action==="consent"){
  if(ctx.canEdit||!valid(p.submissionId)||typeof p.allowed!=="boolean")return reply({error:"Only the submitting student can manage consent."},403);
  const r=await admin.rpc("set_training_feedback_consent",{p_community:id,p_submission:p.submissionId,p_student:userId,p_allowed:p.allowed});
  return r.error||r.data!==true?reply({error:"Could not change consent for this assignment."},403):reply({allowed:p.allowed});
 }
 if(p.providerConsent!==true)return reply({error:"Confirm external AI processing."},400);
 const settings=await admin.from("training_tutor_settings").select("enabled,guidance").eq("community_id",id).maybeSingle();
 if(settings.error||!settings.data?.enabled)return reply({error:"Lecturer must enable the AI tutor first."},409);
 async function reserve(){const r=await admin.rpc("reserve_training_tutor_request",{p_user_id:userId,p_community_id:id});return !r.error&&r.data===true;}
 if(p.action==="revision"){
  if(ctx.canEdit||!valid(p.moduleId))return reply({error:"Select a module for your own revision."},400);
  const lesson=await admin.from("training_modules").select("id,community_id,title,objectives,material,position,covered,updated_at").eq("community_id",id).eq("id",p.moduleId).maybeSingle();
  if(lesson.error||!lesson.data?.covered)return reply({error:"Select a covered module."},409);
  try{
   const signal=(await records(admin,id,userId,false)).find(x=>x.id===p.moduleId);
   if(!signal)return reply({error:"Module unavailable."},404);
   if(!await reserve())return reply({error:"AI usage limit reached or unavailable."},429);
   const question="Suggest a short revision activity using the module. My recorded assignment points: "+signal.assignmentPoints+"/"+signal.assignmentPossible+"; practice points: "+signal.practicePoints+"/"+signal.practicePossible+"; overdue assignments: "+signal.overdue+". Do not infer ability or mastery; if no scored data, give a baseline study activity. Do not disclose quiz answer keys.";
   const result=await runTrainingTutor(lesson.data as TrainingModule,"REVISION",question,settings.data.guidance??"");
   const access=await getCommunityAccess(admin,id,userId);
   if(access.error||!access.canParticipate)return reply({error:"Classroom access changed."},403);
   return reply({result,context:{title:lesson.data.title,updatedAt:lesson.data.updated_at}});
  }catch{return reply({error:"Revision plan unavailable."},503);}
 }
 if(p.action==="feedback"){
  if(!ctx.canEdit||!valid(p.submissionId))return reply({error:"Only the lecturer may request feedback drafts."},403);
  const sub=await admin.from("training_submissions").select("id,assessment_id,student_id,body").eq("community_id",id).eq("id",p.submissionId).maybeSingle();
  if(sub.error||!sub.data?.student_id)return reply({error:"Submission unavailable."},404);
  const studentId=sub.data.student_id;
  const [assessment,consent,grade,studentAccess]=await Promise.all([
   admin.from("training_assessments").select("title,instructions,rubric,kind").eq("community_id",id).eq("id",sub.data.assessment_id).maybeSingle(),
   admin.from("training_feedback_consents").select("allowed,updated_at").eq("community_id",id).eq("submission_id",p.submissionId).eq("student_id",studentId).maybeSingle(),
   admin.from("training_assessment_grades").select("submission_id").eq("community_id",id).eq("submission_id",p.submissionId).maybeSingle(),
   getCommunityAccess(admin,id,studentId)
  ]);
  if(assessment.error||consent.error||grade.error||studentAccess.error)return reply({error:"Could not verify feedback eligibility."},503);
  if(assessment.data?.kind!=="ASSIGNMENT"||grade.data||!consent.data?.allowed||!studentAccess.canParticipate)return reply({error:"An ungraded assignment and current student opt-in are required."},409);
  if(!await reserve())return reply({error:"AI usage limit reached or unavailable."},429);
  try{
   const result=await draftTrainingFeedback({title:assessment.data.title,instructions:assessment.data.instructions,rubric:assessment.data.rubric,body:sub.data.body});
   const [access,latest]=await Promise.all([getCommunityAccess(admin,id,userId),admin.from("training_feedback_consents").select("allowed,updated_at").eq("community_id",id).eq("submission_id",p.submissionId).eq("student_id",studentId).maybeSingle()]);
   if(access.error||!access.canParticipate||!access.isOwner||latest.error||!latest.data?.allowed||latest.data.updated_at!==consent.data.updated_at)return reply({error:"Access or consent changed; draft discarded."},403);
   return reply({result});
  }catch{return reply({error:"AI feedback draft unavailable."},503);}
 }
 return reply({error:"Unsupported analytics action."},400);
}
