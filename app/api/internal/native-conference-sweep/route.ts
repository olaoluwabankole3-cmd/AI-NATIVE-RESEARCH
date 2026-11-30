import {NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {createCommunityAdminClient,getCommunityAccess} from "@/lib/community-access";
import {mediaConfig,uuid,deleteSessionMediaRoom,listSessionParticipants,removeSessionParticipant,removeAIFromSession} from "@/lib/self-hosted-media";
import {aiMediaWorkerConfig,stopAIMedia} from "@/lib/native-ai-media-worker";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=60;
function authorized(request:Request){
 const secret=process.env.CONVERGE_MEDIA_SWEEP_SECRET;if(!secret||secret.length<32)return false;
 const a=Buffer.from(request.headers.get("authorization")??""),b=Buffer.from("Bearer "+secret);
 return a.length===b.length&&timingSafeEqual(a,b);
}
export async function POST(request:Request){
 if(!authorized(request))return NextResponse.json({error:"Unauthorized"},{status:401});
 const config=mediaConfig(),admin=await createCommunityAdminClient();
 if(!config||!admin)return NextResponse.json({error:"Media service disabled"},{status:503});
 const now=new Date().toISOString();
 const expired=await admin.from("native_conference_sessions").update({ended_at:now}).is("ended_at",null).lte("expires_at",now);
 if(expired.error)return NextResponse.json({error:"Expiry update failed"},{status:503});
 // Include recently ended sessions to handle races and retry deletion; no client polling needed.
 const [open,closed]=await Promise.all([
  admin.from("native_conference_sessions").select("id,community_id").is("ended_at",null).order("started_at").limit(51),
  admin.from("native_conference_sessions").select("id,ended_at").not("ended_at","is",null).is("media_deleted_at",null).order("ended_at").limit(10)
 ]);
 if(open.error||closed.error||!open.data||!closed.data||open.data.length>50)return NextResponse.json({error:"Sweep backlog exceeds prototype limits"},{status:503});
 let failures=0,removed=0,deleted=0;
 // Bound concurrent work. An external scheduler must rerun failed sweeps.
 for(let i=0;i<closed.data.length;i+=10)await Promise.all(closed.data.slice(i,i+10).map(async s=>{try{await deleteSessionMediaRoom(config,s.id);if(Date.parse(s.ended_at)<=Date.now()-15*60*1000){const marked=await admin.from("native_conference_sessions").update({media_deleted_at:new Date().toISOString()}).eq("id",s.id).is("media_deleted_at",null);if(marked.error)throw Error("Cleanup acknowledgement failed");}deleted++;}catch{failures++;}}));
 for(let i=0;i<open.data.length;i+=5)await Promise.all(open.data.slice(i,i+5).map(async s=>{
  try{
   const participants=await listSessionParticipants(config,s.id);
   const exclusions=await admin.from("native_conference_exclusions").select("user_id").eq("session_id",s.id);
   if(exclusions.error)throw Error("Exclusions unavailable");
   const denied=new Set((exclusions.data??[]).map(x=>x.user_id));
   for(const p of participants){
    if(p.identity.startsWith("converge-ai-")&&uuid.test(p.identity.slice(12))){
     const turnId=p.identity.slice(12),turn=await admin.from("native_ai_turns").select("state,lease_until,cancel_requested,owner_id").eq("session_id",s.id).eq("id",turnId).maybeSingle();
     if(turn.error)throw Error("AI turn access unavailable");
     const a=turn.data?await getCommunityAccess(admin,s.community_id,turn.data.owner_id):null;
     if(!turn.data||turn.data.state!=="PLAYING"||turn.data.cancel_requested||Date.parse(turn.data.lease_until)<=Date.now()||!a||a.error||!a.canParticipate||!a.isOwner||!participants.some(x=>x.identity==="member-"+turn.data?.owner_id)){
      const worker=aiMediaWorkerConfig();if(worker)await stopAIMedia(worker,turnId).catch(()=>undefined);
      await removeAIFromSession(config,s.id,turnId);removed++;
     }
     continue;
    }
    if(!p.identity.startsWith("member-")||!uuid.test(p.identity.slice(7)))continue;
    const id=p.identity.slice(7),a=await getCommunityAccess(admin,s.community_id,id);
    if(a.error)throw Error("Access check unavailable");
    if(!a.canParticipate||denied.has(id)){await removeSessionParticipant(config,s.id,p.identity);removed++;}
   }
  }catch{failures++;}
 }));
 return NextResponse.json({deleted,removed,failures},{status:failures?503:200,headers:{"Cache-Control":"no-store"}});
}
