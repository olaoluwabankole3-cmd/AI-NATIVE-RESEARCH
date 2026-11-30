import "server-only";
import {createHash} from "node:crypto";
import type {SupabaseClient} from "@supabase/supabase-js";
import {getCommunityAccess} from "@/lib/community-access";
import {uuid} from "@/lib/self-hosted-media";
import {researchRoles,trainingRoles,type GroundingContext} from "@/lib/native-grounding";
export async function groundingChoices(admin:SupabaseClient,id:string,owner:string,topicId?:string){
 const access=await getCommunityAccess(admin,id,owner);
 if(access.error||!access.isOwner||!access.canParticipate||!access.community)throw Error("Community access unavailable.");
 if(access.community.purpose==="TRAINING"){
  if(access.community.visibility!=="PRIVATE")throw Error("Private classroom required.");
  const [settings,modules]=await Promise.all([admin.from("training_tutor_settings").select("enabled").eq("community_id",id).maybeSingle(),admin.from("training_modules").select("id,title,position").eq("community_id",id).eq("covered",true).order("position").limit(101)]);
  if(settings.error||modules.error||!modules.data||modules.data.length>100)throw Error("Curriculum unavailable.");
  return {mode:"TRAINING",enabled:settings.data?.enabled===true,roles:trainingRoles,items:settings.data?.enabled?modules.data:[],topics:[]};
 }
 const topics=await admin.from("topics").select("id,title").eq("community_id",id).eq("type","RESEARCH").order("created_at",{ascending:false}).limit(101);
 if(topics.error||!topics.data||topics.data.length>100)throw Error("Research topics unavailable.");
 let items:unknown[]=[];
 if(topicId){
  if(!uuid.test(topicId)||!topics.data.some(t=>t.id===topicId))throw Error("Research topic unavailable.");
  const member=await admin.from("topic_participants").select("id").eq("topic_id",topicId).eq("participant_type","HUMAN").eq("user_id",owner).maybeSingle();
  if(member.error||!member.data)throw Error("Open this research topic as a participant first.");
  const artifacts=await admin.from("research_artifacts").select("id,title,artifact_type").eq("topic_id",topicId).in("artifact_type",["SOURCE","EVIDENCE","CLAIM"]).order("created_at",{ascending:false}).limit(101);
  if(artifacts.error||!artifacts.data||artifacts.data.length>100)throw Error("Research records unavailable.");
  items=artifacts.data;
 }
 return {mode:"RESEARCH",enabled:true,roles:researchRoles,topics:topics.data,items};
}
export async function loadGrounding(admin:SupabaseClient,id:string,owner:string,input:{sourceId:unknown;topicId?:unknown;role:unknown}):Promise<GroundingContext>{
 const access=await getCommunityAccess(admin,id,owner);
 if(access.error||!access.isOwner||!access.canParticipate||!access.community||typeof input.sourceId!=="string"||!uuid.test(input.sourceId))throw Error("Choose an authorized source.");
 if(access.community.purpose==="TRAINING"){
  if(access.community.visibility!=="PRIVATE"||!trainingRoles.some(r=>r.id===input.role))throw Error("Invalid tutor mode.");
  const [settings,lesson]=await Promise.all([admin.from("training_tutor_settings").select("enabled,updated_at").eq("community_id",id).maybeSingle(),admin.from("training_modules").select("id,title,objectives,material,updated_at,covered").eq("community_id",id).eq("id",input.sourceId).eq("covered",true).maybeSingle()]);
  if(settings.error||lesson.error||!settings.data?.enabled||!lesson.data)throw Error("Enable the tutor and select a covered lesson.");
  const l=lesson.data,body=("Objectives:\n"+l.objectives+"\nMaterial:\n"+l.material).slice(0,3000);
  if(!String(l.material??"").trim()&&!String(l.objectives??"").trim())throw Error("Lesson has no material.");
  return {mode:"TRAINING",role:String(input.role),source:{id:l.id,title:l.title,kind:"COVERED_MODULE",body,href:"/communities/"+encodeURIComponent(access.community.slug)},revision:createHash("sha256").update(JSON.stringify([settings.data,l])).digest("hex")};
 }
 if(typeof input.topicId!=="string"||!uuid.test(input.topicId)||!researchRoles.some(r=>r.id===input.role))throw Error("Choose a research topic and specialist.");
 const topic=await admin.from("topics").select("id,title").eq("id",input.topicId).eq("community_id",id).eq("type","RESEARCH").maybeSingle();
 if(topic.error||!topic.data)throw Error("Research topic unavailable.");
 const [member,artifact]=await Promise.all([admin.from("topic_participants").select("id").eq("topic_id",input.topicId).eq("participant_type","HUMAN").eq("user_id",owner).maybeSingle(),admin.from("research_artifacts").select("id,title,artifact_type,content,updated_at").eq("topic_id",input.topicId).eq("id",input.sourceId).in("artifact_type",["SOURCE","EVIDENCE","CLAIM"]).maybeSingle()]);
 if(member.error||!member.data||artifact.error||!artifact.data)throw Error("Research record unavailable.");
 const a=artifact.data;
 if(!String(a.content??"").trim())throw Error("Research record is empty.");
 return {mode:"RESEARCH",role:String(input.role),source:{id:a.id,title:a.title,kind:a.artifact_type,body:String(a.content).slice(0,3000),href:"/topics/"+input.topicId+"#research-artifact-"+a.id},revision:createHash("sha256").update(JSON.stringify(a)).digest("hex")};
}
