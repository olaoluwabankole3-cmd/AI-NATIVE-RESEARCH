import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {mediaConfig,uuid,removeSessionParticipant,muteSessionMicrophone,deleteSessionMediaRoom} from "@/lib/self-hosted-media";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Params={params:Promise<{id:string}>};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request,{params}:Params){
 const {id}=await params;if(!uuid.test(id))return reply({error:"Invalid community."},400);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return reply({error:"Sign in first."},401);
 const admin=await createCommunityAdminClient();if(!admin)return reply({error:"Access unavailable."},503);
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error||!access.canParticipate||!access.isOwner)return reply({error:"Only the community owner may moderate."},403);
 const config=mediaConfig();if(!config)return reply({error:"Native media disabled."},503);
 const raw=await request.text();if(raw.length>2000)return reply({error:"Request too large."},413);
 let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400);}
 if(!p||typeof p.sessionId!=="string"||!uuid.test(p.sessionId)||!["end","remove","mute"].includes(p.action))return reply({error:"Invalid moderation action."},400);
 const s=await admin.from("native_conference_sessions").select("id,ended_at,expires_at").eq("community_id",id).eq("id",p.sessionId).maybeSingle();
 if(s.error||!s.data)return reply({error:"Conference unavailable."},404);
 if(p.action==="end"){
  const result=await admin.from("native_conference_sessions").update({ended_at:new Date().toISOString()}).eq("id",p.sessionId).eq("community_id",id).is("ended_at",null);
  if(result.error)return reply({error:"Could not close conference."},503);
  try{await deleteSessionMediaRoom(config,p.sessionId);return reply({ended:true,mediaCleanup:true});}
  catch{return reply({ended:true,mediaCleanup:false});}
 }
 if(s.data.ended_at||Date.parse(s.data.expires_at)<=Date.now())return reply({error:"Conference ended."},409);
 if(typeof p.identity!=="string"||!p.identity.startsWith("member-")||!uuid.test(p.identity.slice(7))||p.identity.slice(7)===user.id)return reply({error:"Choose another participant."},400);
 const target=p.identity.slice(7);
 if(p.action==="remove"){
  const member=await getCommunityAccess(admin,id,target);
  if(member.error||!member.canParticipate)return reply({error:"Participant unavailable."},403);
  const excluded=await admin.from("native_conference_exclusions").upsert({session_id:p.sessionId,user_id:target,removed_by:user.id},{onConflict:"session_id,user_id",ignoreDuplicates:true});
  if(excluded.error)return reply({error:"Could not restrict rejoining."},503);
  try{await removeSessionParticipant(config,p.sessionId,p.identity);return reply({restricted:true,mediaCleanup:true});}
  catch{return reply({restricted:true,mediaCleanup:false});}
 }
 try{return reply({mutedTracks:await muteSessionMicrophone(config,p.sessionId,p.identity)});}
 catch{return reply({error:"Could not mute microphone."},503);}
}
