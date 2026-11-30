import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient} from "@/lib/community-access";
import {personalMediaConfig,personalMediaToken,ensurePersonalMediaRoom,deletePersonalMediaRoom,uuid,MEDIA_TOKEN_SECONDS} from "@/lib/self-hosted-media";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Params={params:Promise<{id:string}>};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
async function context(id:string){
 if(!uuid.test(id))return {error:reply({error:"Invalid call."},400)};
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return {error:reply({error:"Sign in first."},401)};
 const admin=await createCommunityAdminClient();if(!admin)return {error:reply({error:"Call access unavailable."},503)};
 const row=await admin.from("voice_calls").select("id,conversation_id,caller_id,callee_id,status,call_type,media_transport,ring_expires_at,answered_at,ended_at").eq("id",id).eq("media_transport","SELF_HOSTED").maybeSingle();
 if(row.error)return {error:reply({error:"Call access unavailable."},503)};
 if(!row.data||![row.data.caller_id,row.data.callee_id].includes(user.id))return {error:reply({error:"Private call unavailable."},404)};
 const call=row.data,other=call.caller_id===user.id?call.callee_id:call.caller_id;
 const [conv,blocks]=await Promise.all([
 admin.from("direct_conversations").select("user_low_id,user_high_id,request_status").eq("id",call.conversation_id).maybeSingle(),
 admin.from("user_blocks").select("blocker_id").or("and(blocker_id.eq."+user.id+",blocked_id.eq."+other+"),and(blocker_id.eq."+other+",blocked_id.eq."+user.id+")").limit(1)
 ]);
 if(conv.error||blocks.error)return {error:reply({error:"Could not verify conversation access."},503)};
 if(!conv.data||conv.data.request_status!=="ACCEPTED"||![conv.data.user_low_id,conv.data.user_high_id].includes(user.id)||![conv.data.user_low_id,conv.data.user_high_id].includes(other)||blocks.data?.length)return {error:reply({error:"Calling access has changed."},403)};
 return {auth,admin,user,call,other};
}
export async function GET(_request:Request,{params}:Params){
 const {id}=await params;const ctx=await context(id);if(ctx.error)return ctx.error;
 const call=ctx.call!,isCaller=ctx.user!.id===call.caller_id;
 const status=call.status==="ringing"&&Date.parse(call.ring_expires_at)<=Date.now()?"missed":call.status;
 const profile=await ctx.admin!.from("profiles").select("display_name").eq("id",ctx.other!).maybeSingle();
 return reply({configured:!!personalMediaConfig()&&status==="active",enabled:!!personalMediaConfig(),status,kind:call.call_type,conversationId:call.conversation_id,isCaller,remoteName:profile.data?.display_name||"Converge member",ringExpiresAt:call.ring_expires_at});
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;const ctx=await context(id);if(ctx.error)return ctx.error;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const config=personalMediaConfig();if(!config)return reply({error:"Native calls are disabled."},503);
 if(ctx.call!.status!=="active"||!["audio","video"].includes(ctx.call!.call_type))return reply({error:"The recipient must accept before media can connect."},409);
 try{
  const room=await ensurePersonalMediaRoom(config,id);
  const fresh=await context(id);if(fresh.error)return fresh.error;
  if(fresh.call!.status!=="active"||fresh.call!.call_type!==ctx.call!.call_type)return reply({error:"Call is no longer active."},409);
  return reply({serverUrl:config.url,participantToken:personalMediaToken(config,id,ctx.user!.id,ctx.call!.call_type as "audio"|"video"),room,expiresIn:MEDIA_TOKEN_SECONDS});
 }catch{return reply({error:"Self-hosted personal media is unavailable."},503);}
}
export async function DELETE(request:Request,{params}:Params){
 const {id}=await params;const ctx=await context(id);if(ctx.error)return ctx.error;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const ended=await ctx.auth!.rpc("finish_voice_call",{p_call_id:id,p_reason:"ended"});
 if(ended.error)return reply({error:"Could not finish call."},503);
 const config=personalMediaConfig();
 if(config){try{await deletePersonalMediaRoom(config,id);}catch{console.warn("[native-personal-call] media cleanup unavailable");return reply({ended:true,mediaCleanup:false});}}
 return reply({ended:true,mediaCleanup:!!config});
}
