import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {validateQuiz,quizForStudent,type Grade} from "@/lib/training-assessments";
import {draftTrainingQuiz} from "@/lib/agent-runtime";
import type {TrainingModule} from "@/lib/training-tutor";
export const dynamic="force-dynamic";
export const maxDuration=60;
type Params={params:Promise<{id:string}>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const idValid=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const field=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max+1):"";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const fields="id,community_id,module_id,kind,title,instructions,rubric,max_points,due_at,created_at";
const subFields="id,assessment_id,student_id,body,answers,created_at";
const gradeFields="submission_id,points,feedback,graded_by,created_at,method";
async function authorize(id:string){
 if(!idValid(id))return {error:reply({error:"Invalid classroom."},400)};
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return {error:reply({error:"Sign in to continue."},401)};
 const admin=await createCommunityAdminClient();if(!admin)return {error:reply({error:"Assessment storage unavailable."},503)};
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error)return {error:reply({error:"Could not verify classroom access."},503)};
 if(access.community?.purpose!=="TRAINING"||access.community.visibility!=="PRIVATE")return {error:reply({error:"Classroom not found."},404)};
 if(!access.canParticipate)return {error:reply({error:"Approved classroom membership required."},403)};
 return {admin,user,canEdit:access.isOwner};
}
export async function GET(request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 const selected=new URL(request.url).searchParams.get("assessment");
 const admin=ctx.admin!,userId=ctx.user!.id;
 if(selected){
  if(!idValid(selected))return reply({error:"Invalid assessment."},400);
  const a=await admin.from("training_assessments").select(fields+",questions").eq("community_id",id).eq("id",selected).maybeSingle();
  if(a.error)return reply({error:"Assessment unavailable."},503);
  if(!a.data)return reply({error:"Assessment not found."},404);
  let query=admin.from("training_submissions").select(subFields).eq("community_id",id).eq("assessment_id",selected).order("created_at").limit(201);
  if(!ctx.canEdit)query=query.eq("student_id",userId);
  const s=await query;
  if(s.error||!s.data||s.data.length>200)return reply({error:"Submission list unavailable or exceeds the current limit."},503);
  const ids=s.data.map(r=>r.id);
  const grades=ids.length?await admin.from("training_assessment_grades").select(gradeFields).eq("community_id",id).in("submission_id",ids):{data:[],error:null};
  if(grades.error||!grades.data)return reply({error:"Grade history unavailable."},503);
  const gradeMap=new Map((grades.data as Grade[]).map(g=>[g.submission_id,g]));
  const studentIds=ctx.canEdit?[...new Set(s.data.map(r=>r.student_id).filter(Boolean))]:[];
  const names=studentIds.length?await admin.from("profiles").select("id,display_name,username").in("id",studentIds):{data:[],error:null};
  const nameMap=new Map((names.data??[]).map(n=>[n.id,n.display_name||n.username||n.id]));
  const raw=a.data as unknown as {kind:string;max_points:number;questions:unknown};
  const {questions,...meta}=a.data as unknown as Record<string,unknown>;
  const quiz=raw.kind==="PRACTICE"?validateQuiz(questions):[];
  if(!quiz)return reply({error:"Published quiz is invalid."},503);
  const showKey=ctx.canEdit||s.data.some(row=>row.student_id===userId&&gradeMap.has(row.id));
  return reply({assessment:{...meta,question_count:quiz.length,questions:showKey?quiz:quizForStudent(quiz)},submissions:s.data.map(row=>({...row,studentName:ctx.canEdit?(nameMap.get(row.student_id)||row.student_id||"Deleted account"):undefined,grade:gradeMap.get(row.id)??null})),canEdit:ctx.canEdit,serverNow:new Date().toISOString()});
 }
 const list=await admin.from("training_assessments").select(fields).eq("community_id",id).order("created_at",{ascending:false}).limit(101);
 if(list.error||!list.data||list.data.length>100)return reply({error:"Assessment list unavailable or exceeds the current limit."},503);
 const assessments=list.data.map(a=>({...a,question_count:a.kind==="PRACTICE"?a.max_points:0}));
 if(ctx.canEdit)return reply({assessments,submissions:[],canEdit:true});
 const s=await admin.from("training_submissions").select("id,assessment_id,student_id,created_at").eq("community_id",id).eq("student_id",userId).limit(101);
 if(s.error||!s.data||s.data.length>100)return reply({error:"Your progress could not be loaded."},503);
 const ids=s.data.map(r=>r.id);
 const g=ids.length?await admin.from("training_assessment_grades").select(gradeFields).eq("community_id",id).in("submission_id",ids):{data:[],error:null};
 if(g.error||!g.data)return reply({error:"Your grade history is unavailable."},503);
 const byId=new Map((g.data as Grade[]).map(row=>[row.submission_id,row]));
 return reply({assessments,submissions:s.data.map(r=>({...r,body:"",answers:[],grade:byId.get(r.id)??null})),canEdit:false});
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 if(Number(request.headers.get("content-length")||0)>70000)return reply({error:"Request too large."},413);
 const raw=await request.text();if(raw.length>70000)return reply({error:"Request too large."},413);
 let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400)}
 if(!p||typeof p!=="object"||Array.isArray(p))return reply({error:"Invalid request."},400);
 const admin=ctx.admin!,userId=ctx.user!.id;
 if(p.action==="publish"||p.action==="draft_quiz"){
  if(!ctx.canEdit)return reply({error:"Only the lecturer can publish or draft assessments."},403);
  if(!idValid(p.moduleId))return reply({error:"Select a syllabus module."},400);
  const lesson=await admin.from("training_modules").select("id,community_id,title,objectives,material,position,covered,updated_at").eq("community_id",id).eq("id",p.moduleId).maybeSingle();
  if(lesson.error)return reply({error:"Course module unavailable."},503);
  if(!lesson.data)return reply({error:"Module not found in this classroom."},404);
  if(p.action==="draft_quiz"){
   if(p.providerConsent!==true||!Number.isInteger(p.count)||p.count<2||p.count>5)return reply({error:"Confirm provider processing and choose 2–5 draft questions."},400);
   const settings=await admin.from("training_tutor_settings").select("enabled,guidance").eq("community_id",id).maybeSingle();
   if(settings.error||!settings.data?.enabled)return reply({error:"Enable the classroom AI tutor before generating drafts."},409);
   const reserved=await admin.rpc("reserve_training_tutor_request",{p_user_id:userId,p_community_id:id});
   if(reserved.error||reserved.data!==true)return reply({error:"AI usage limit reached or unavailable."},429);
   try{
    const questions=await draftTrainingQuiz(lesson.data as TrainingModule,settings.data.guidance??"",p.count);
    const access=await getCommunityAccess(admin,id,userId);
    if(access.error||!access.canParticipate||!access.isOwner)return reply({error:"Classroom access changed."},403);
    return reply({questions});
   }catch{return reply({error:"AI draft unavailable. Try again later or author questions manually."},503);}
  }
  const title=field(p.title,180),instructions=field(p.instructions,6000),rubric=field(p.rubric,6000);
  const due=typeof p.dueAt==="string"?new Date(p.dueAt):new Date(NaN);
  if(!["ASSIGNMENT","PRACTICE"].includes(p.kind)||!title||title.length>180||!instructions||instructions.length>6000||rubric.length>6000||!Number.isFinite(due.getTime())||due.getTime()<=Date.now()||p.attested!==true)return reply({error:"Enter a future deadline, title, instructions and confirm publication."},400);
  const questions=p.kind==="PRACTICE"?validateQuiz(p.questions):[];
  const maxPoints=p.kind==="PRACTICE"?questions?.length:p.maxPoints;
  if(!questions||!Number.isInteger(maxPoints)||maxPoints<1||maxPoints>100||(p.kind==="ASSIGNMENT"&&!rubric))return reply({error:"Complete rubric and points or valid quiz questions with reviewed answers."},400);
  const existing=await admin.from("training_assessments").select("id",{count:"exact",head:true}).eq("community_id",id);
  if(existing.error)return reply({error:"Could not check classroom limits."},503);
  if((existing.count??0)>=100)return reply({error:"The classroom assessment limit has been reached."},409);
  const created=await admin.from("training_assessments").insert({community_id:id,module_id:p.moduleId,kind:p.kind,title,instructions,rubric:p.kind==="ASSIGNMENT"?rubric:"",max_points:maxPoints,questions,due_at:due.toISOString(),created_by:userId}).select("id").single();
  if(created.error||!created.data)return reply({error:"Could not publish assessment."},503);
  return reply({id:created.data.id},201);
 }
 if(p.action==="submit"){
  if(ctx.canEdit)return reply({error:"The lecturer cannot submit their own assessment."},403);
  if(!idValid(p.assessmentId)||typeof p.body!=="string"||p.body.length>12000||!Array.isArray(p.answers)||p.answers.length>10||!p.answers.every((n:unknown)=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=3)||p.attested!==true)return reply({error:"Complete and confirm your submission."},400);
  const r=await admin.rpc("submit_training_assessment",{p_community:id,p_assessment:p.assessmentId,p_student:userId,p_body:p.body.trim(),p_answers:p.answers});
  if(r.error?.code==="23505")return reply({error:"A submission has already been recorded."},409);
  if(r.error?.code==="42501")return reply({error:"Student access required."},403);
  if(r.error?.code==="22023")return reply({error:"Submission invalid, assessment unavailable or deadline has passed."},409);
  return r.error?reply({error:"Could not submit assessment."},503):reply({id:r.data},201);
 }
 if(p.action==="grade"){
  if(!ctx.canEdit)return reply({error:"Only the lecturer may issue an assignment grade."},403);
  const feedback=field(p.feedback,6000);
  if(!idValid(p.submissionId)||!Number.isInteger(p.points)||p.points<0||p.points>100||!feedback||feedback.length>6000||p.attested!==true)return reply({error:"Provide reviewed points, feedback and confirmation."},400);
  const r=await admin.rpc("grade_training_assignment",{p_community:id,p_submission:p.submissionId,p_lecturer:userId,p_points:p.points,p_feedback:feedback});
  if(r.error?.code==="23505")return reply({error:"This submission has already been graded."},409);
  if(r.error?.code==="42501")return reply({error:"Lecturer access required."},403);
  if(r.error?.code==="22023")return reply({error:"Invalid grade or submission."},409);
  return r.error?reply({error:"Could not record grade."},503):reply({id:r.data},201);
 }
 return reply({error:"Unsupported assessment action."},400);
}
