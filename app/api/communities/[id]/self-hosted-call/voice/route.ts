import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {voiceConfig,previewLocalVoice} from "@/lib/converge-voice";
import {CONVERGE_VOICES,isVoiceId} from "@/lib/converge-voice-presets";
import {uuid,mediaConfig} from "@/lib/self-hosted-media";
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
 if(access.error||!access.canParticipate||!access.isOwner)return {error:reply({error:"Only the community owner can preview AI voices."},403)};
 return {admin,user};
}
export async function GET(_request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 return reply({configured:!!voiceConfig()&&!!mediaConfig(),voices:CONVERGE_VOICES});
}
export async function POST(request:Request,{params}:Params){
 const {id}=await params;const ctx=await authorize(id);if(ctx.error)return ctx.error;
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const config=voiceConfig();if(!config||!mediaConfig())return reply({error:"Local voice is not enabled."},503);
 const raw=await request.text();if(raw.length>1000)return reply({error:"Request too large."},413);
 let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400);}
 if(!p||typeof p!=="object"||Array.isArray(p)||Object.keys(p).some(k=>k!=="voice")||!isVoiceId(p.voice))return reply({error:"Choose a preset voice."},400);
 try{
  const audio=await previewLocalVoice(config,p.voice);
  const fresh=await authorize(id);if(fresh.error)return fresh.error;
  return new Response(new Uint8Array(audio),{headers:{"Content-Type":"audio/wav","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return reply({error:"Local voice worker unavailable."},503);}
}
