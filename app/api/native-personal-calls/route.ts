import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient} from "@/lib/community-access";
import {personalMediaConfig,uuid} from "@/lib/self-hosted-media";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
export async function GET(){
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return reply({error:"Sign in first."},401);
 return reply({configured:!!personalMediaConfig()});
}
export async function POST(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return reply({error:"Sign in first."},401);
 if(!personalMediaConfig())return reply({error:"Native personal calls are disabled."},503);
 const raw=await request.text();if(raw.length>2000)return reply({error:"Request too large."},413);
 let p;try{p=JSON.parse(raw)}catch{return reply({error:"Invalid request."},400)}
 if(!p||typeof p.conversationId!=="string"||!uuid.test(p.conversationId)||!["audio","video"].includes(p.kind))return reply({error:"Choose an accepted conversation and call type."},400);
 const admin=await createCommunityAdminClient();if(!admin)return reply({error:"Call service unavailable."},503);
 const r=await admin.rpc("start_self_hosted_personal_call",{p_actor:user.id,p_conversation:p.conversationId,p_kind:p.kind});
 if(r.error?.code==="42501")return reply({error:"Calling requires an accepted, unblocked conversation."},403);
 if(r.error?.code==="55000")return reply({error:"One participant is busy or the call limit was reached."},409);
 if(r.error||typeof r.data!=="string"||!uuid.test(r.data))return reply({error:"Could not start native call."},503);
 return reply({id:r.data},201);
}
