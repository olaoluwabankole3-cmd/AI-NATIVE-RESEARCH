import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {mediaConfig,memberMediaToken,ensureCommunityMediaRoom,uuid,MEDIA_TOKEN_SECONDS} from "@/lib/self-hosted-media";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Params={params:Promise<{id:string}>};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
export async function POST(request:Request,{params}:Params){
 const {id}=await params;
 if(!uuid.test(id))return reply({error:"Invalid community."},400);
 if(request.headers.get("origin")!==new URL(request.url).origin)return reply({error:"Invalid request origin."},403);
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return reply({error:"Sign in first."},401);
 const admin=await createCommunityAdminClient();
 if(!admin)return reply({error:"Access service unavailable."},503);
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error)return reply({error:"Could not verify membership."},503);
 if(!access.community)return reply({error:"Community not found."},404);
 if(!access.canParticipate)return reply({error:"Approved, unbanned membership required."},403);
 const config=mediaConfig();
 if(!config)return reply({error:"Self-hosted media is not enabled."},503);
 try{
  const room=await ensureCommunityMediaRoom(config,id);
  // Recheck membership after the external room operation and before minting a token.
  const latest=await getCommunityAccess(admin,id,user.id);
  if(latest.error||!latest.canParticipate||!latest.community)return reply({error:"Community access changed."},403);
  return reply({serverUrl:config.url,participantToken:memberMediaToken(config,id,user.id),room,expiresIn:MEDIA_TOKEN_SECONDS});
 }catch{
  console.warn("[self-hosted-media] room provisioning failed");
  return reply({error:"Self-hosted media server unavailable."},503);
 }
}

/** Membership-only readiness and periodic access validation, never issues tokens. */
export async function GET(_request:Request,{params}:Params){
 const {id}=await params;
 if(!uuid.test(id))return reply({error:"Invalid community."},400);
 const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
 if(!user)return reply({error:"Sign in first."},401);
 const admin=await createCommunityAdminClient();
 if(!admin)return reply({error:"Access service unavailable."},503);
 const access=await getCommunityAccess(admin,id,user.id);
 if(access.error)return reply({error:"Could not verify membership."},503);
 if(!access.community)return reply({error:"Community not found."},404);
 if(!access.canParticipate)return reply({error:"Approved, unbanned membership required."},403);
 return reply({configured:!!mediaConfig(),communityName:access.community.name});
}
