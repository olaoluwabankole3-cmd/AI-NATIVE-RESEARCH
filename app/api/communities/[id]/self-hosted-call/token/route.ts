import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {mediaConfig,sessionMediaToken,ensureSessionMediaRoom,uuid,deleteSessionMediaRoom} from "@/lib/self-hosted-media";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Params={params:Promise<{id:string}>};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
async function authorize(id:string){
 if(!uuid.test(id))return {error:reply({error:"Invalid community."},400)};
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return {error:reply({error:"Sign in first."},401)};
 const admin=await createCommunityAdminClient();
 if(!admin)return {error:reply({error:"Access service unavailable."},503)};
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error)return {error:reply({error:"Could not verify membership."},503)};
 if(!access.community)return {error:reply({error:"Community not found."},404)};
 if(!access.canParticipate)return {error:reply({error:"Approved, unbanned membership required."},403)};
 return {admin,user,access};
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid request origin."},403);
 const config=mediaConfig();if(!config)return reply({error:"Self-hosted media is not enabled."},503);
 const admin=ctx.admin!,userId=ctx.user!.id;
 const opened=await admin.rpc("open_native_conference",{p_community:id,p_actor:userId});
 if(opened.error)return reply({error:"Could not authorize conference session."},403);
 if(typeof opened.data!=="string"||!uuid.test(opened.data))return reply({error:"Waiting for the community owner to start the conference."},409);
 const sessionId=opened.data;
 async function allowed(){
  const [session,exclusion,latest]=await Promise.all([
   admin.from("native_conference_sessions").select("id,expires_at,ended_at").eq("id",sessionId).eq("community_id",id).maybeSingle(),
   admin.from("native_conference_exclusions").select("user_id").eq("session_id",sessionId).eq("user_id",userId).maybeSingle(),
   getCommunityAccess(admin,id,userId)
  ]);
  if(session.error||exclusion.error||latest.error||!latest.canParticipate||exclusion.data||!session.data||session.data.ended_at||Date.parse(session.data.expires_at)<=Date.now())return null;
  return session.data;
 }
 try{
  if(!await allowed())return reply({error:"Conference access unavailable or removed."},403);
  const room=await ensureSessionMediaRoom(config,sessionId);
  const fresh=await allowed();
  if(!fresh){
   const s=await admin.from("native_conference_sessions").select("ended_at,expires_at").eq("id",sessionId).maybeSingle();
   if(s.data&&(s.data.ended_at||Date.parse(s.data.expires_at)<=Date.now()))await deleteSessionMediaRoom(config,sessionId).catch(()=>undefined);
   return reply({error:"Conference access changed."},403);
  }
  return reply({serverUrl:config.url,participantToken:sessionMediaToken(config,sessionId,userId,fresh.expires_at),room,sessionId,expiresAt:fresh.expires_at,expiresIn:Math.min(60,Math.floor((Date.parse(fresh.expires_at)-Date.now())/1000))});
 }catch{return reply({error:"Self-hosted media server unavailable."},503);}
}
export async function GET(request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 const admin=ctx.admin!,userId=ctx.user!.id;
 const requested=new URL(request.url).searchParams.get("session");
 let query=admin.from("native_conference_sessions").select("id,expires_at,ended_at").eq("community_id",id);
 if(requested){if(!uuid.test(requested))return reply({error:"Invalid session."},400);query=query.eq("id",requested);}
 else query=query.is("ended_at",null);
 const s=await query.maybeSingle();
 if(s.error)return reply({error:"Session access unavailable."},503);
 const active=!!s.data&&!s.data.ended_at&&Date.parse(s.data.expires_at)>Date.now();
 if(requested&&!active)return reply({error:"Conference has ended."},403);
 if(active&&s.data){
  const ex=await admin.from("native_conference_exclusions").select("user_id").eq("session_id",s.data.id).eq("user_id",userId).maybeSingle();
  if(ex.error)return reply({error:"Could not verify access."},503);
  if(ex.data)return reply({error:"You were removed from this conference."},403);
 }
 return reply({configured:!!mediaConfig(),communityName:ctx.access!.community!.name,isHost:ctx.access!.isOwner,sessionId:active?s.data!.id:null,active,expiresAt:active?s.data!.expires_at:null});
}
