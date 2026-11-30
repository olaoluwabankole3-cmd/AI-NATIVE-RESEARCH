import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {mediaConfig,uuid} from "@/lib/self-hosted-media";
import {hearingConfig,transcribeLocalAudio} from "@/lib/converge-hearing";
import {HEARING_MAX_BYTES,validateHearingWav} from "@/lib/hearing-format";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=60;
type Params={params:Promise<{id:string}>};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
async function authorize(id:string){
 if(!uuid.test(id))return {error:reply({error:"Invalid community."},400)};
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return {error:reply({error:"Sign in first."},401)};
 const admin=await createCommunityAdminClient();if(!admin)return {error:reply({error:"Access unavailable."},503)};
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error||!access.canParticipate||!access.isOwner)return {error:reply({error:"Only the community owner may use this preview."},403)};
 return {admin,user};
}
async function active(id:string,sessionId:string){
 const ctx=await authorize(id);if(ctx.error)return ctx.error;
 const row=await ctx.admin!.from("native_conference_sessions").select("id,expires_at,ended_at").eq("community_id",id).eq("id",sessionId).maybeSingle();
 if(row.error)return reply({error:"Conference status unavailable."},503);
 if(!row.data||row.data.ended_at||Date.parse(row.data.expires_at)<=Date.now())return reply({error:"Conference has ended."},409);
 return null;
}
export async function GET(_request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 return reply({configured:!!hearingConfig()&&!!mediaConfig()});
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const sessionId=request.headers.get("x-converge-session")??"";
 if(!uuid.test(sessionId)||request.headers.get("x-converge-consent")!=="own-microphone-v1")return reply({error:"Explicit microphone consent and session required."},400);
 const access=await active(id,sessionId);if(access)return access;
 const config=hearingConfig();if(!config||!mediaConfig())return reply({error:"Local hearing is disabled."},503);
 if(request.headers.get("content-type")!=="audio/wav")return reply({error:"PCM WAV required."},415);
 const size=Number(request.headers.get("content-length"));
 if(size>HEARING_MAX_BYTES)return reply({error:"Clip too large."},413);
 const reader=request.body?.getReader();if(!reader)return reply({error:"Audio required."},400);
 let total=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>HEARING_MAX_BYTES)return reply({error:"Clip too large."},413);chunks.push(value);}}
 catch{return reply({error:"Audio upload failed."},400);}
 finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
 let wav:Buffer;try{wav=validateHearingWav(Buffer.concat(chunks));}catch{return reply({error:"Invalid or oversized audio clip."},400);}
 try{
  const result=await transcribeLocalAudio(config,wav);
  const fresh=await active(id,sessionId);if(fresh)return fresh;
  return reply(result);
 }catch(e){return reply({error:e instanceof Error&&e.message.startsWith("Hearing worker busy")?e.message:"Local transcription unavailable."},503);}
}
