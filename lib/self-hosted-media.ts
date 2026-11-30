import { createHmac } from "node:crypto";

export const MEDIA_MAX_PARTICIPANTS = 10;
export const MEDIA_TOKEN_SECONDS = 300;
export const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
type Config={url:string;key:string;secret:string};
export function mediaConfig(env:NodeJS.ProcessEnv=process.env):Config|null{
 if(env.CONVERGE_SELF_HOSTED_MEDIA!=="true")return null;
 const url=env.CONVERGE_LIVEKIT_URL,key=env.CONVERGE_LIVEKIT_API_KEY,secret=env.CONVERGE_LIVEKIT_API_SECRET;
 if(!url||!key||!secret||secret.length<32||!/^[A-Za-z0-9_-]{6,128}$/.test(key))return null;
 try{
  const parsed=new URL(url);
  const local=parsed.protocol==="ws:"&&["localhost","127.0.0.1","[::1]"].includes(parsed.hostname)&&env.NODE_ENV!=="production";
  if((parsed.protocol!=="wss:"&&!local)||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=="/")return null;
  return {url:parsed.origin,key,secret};
 }catch{return null;}
}
export function communityMediaRoom(id:string){
 if(!uuid.test(id))throw new Error("Invalid community identifier.");
 return "converge-community-"+id.toLowerCase();
}
function sign(config:Config,claims:Record<string,unknown>,now:number,ttl:number){
 const encode=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString("base64url");
 const input=encode({alg:"HS256",typ:"JWT"})+"."+encode({...claims,iss:config.key,nbf:now-5,iat:now,exp:now+ttl});
 return input+"."+createHmac("sha256",config.secret).update(input).digest("base64url");
}
/** Only grants necessary for this member to join this one room. No client admin rights. */
export function memberMediaToken(config:Config,communityId:string,userId:string,now=Math.floor(Date.now()/1000)){
 if(!uuid.test(userId))throw Error("Invalid user identifier.");
 return sign(config,{sub:"member-"+userId.toLowerCase(),video:{roomJoin:true,room:communityMediaRoom(communityId),canPublish:true,canSubscribe:true,canPublishData:false,canPublishSources:["microphone","camera","screen_share","screen_share_audio"],canUpdateOwnMetadata:false}},now,MEDIA_TOKEN_SECONDS);
}
export async function ensureCommunityMediaRoom(config:Config,communityId:string){
 const url=new URL(config.url);url.protocol=url.protocol==="wss:"?"https:":"http:";
 // Administrative grant never leaves this server. CreateRoom is idempotent by room name.
 const token=sign(config,{sub:"converge-room-service",video:{roomCreate:true}},Math.floor(Date.now()/1000),30);
 const name=communityMediaRoom(communityId);
 const response=await fetch(new URL("/twirp/livekit.RoomService/CreateRoom",url),{
  method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify({name,emptyTimeout:60,departureTimeout:20,maxParticipants:MEDIA_MAX_PARTICIPANTS}),
  cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)
 });
 if(!response.ok)throw Error("Media server room creation failed ("+response.status+").");
 const room=await response.json();
 if(room?.name!==name||Number(room.maxParticipants??room.max_participants)!==MEDIA_MAX_PARTICIPANTS)throw Error("Unexpected room configuration.");
 return name;
}

export function personalMediaConfig(env:NodeJS.ProcessEnv=process.env){
 return env.CONVERGE_SELF_HOSTED_PERSONAL_CALLS==="true"?mediaConfig(env):null;
}
export function personalMediaRoom(id:string){
 if(!uuid.test(id))throw Error("Invalid call identifier.");
 return "converge-personal-"+id.toLowerCase();
}
export function personalMediaToken(config:Config,callId:string,userId:string,kind:"audio"|"video",now=Math.floor(Date.now()/1000)){
 if(!uuid.test(userId))throw Error("Invalid user identifier.");
 return sign(config,{sub:"member-"+userId.toLowerCase(),video:{roomJoin:true,room:personalMediaRoom(callId),canPublish:true,canSubscribe:true,canPublishData:false,canPublishSources:kind==="audio"?["microphone"]:["microphone","camera"],canUpdateOwnMetadata:false}},now,MEDIA_TOKEN_SECONDS);
}
export async function ensurePersonalMediaRoom(config:Config,callId:string){
 const url=new URL(config.url);url.protocol=url.protocol==="wss:"?"https:":"http:";
 const name=personalMediaRoom(callId),token=sign(config,{sub:"converge-room-service",video:{roomCreate:true}},Math.floor(Date.now()/1000),30);
 const r=await fetch(new URL("/twirp/livekit.RoomService/CreateRoom",url),{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({name,emptyTimeout:45,departureTimeout:10,maxParticipants:2}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("Personal media room unavailable.");
 const p=await r.json();if(p?.name!==name||Number(p.maxParticipants??p.max_participants)!==2)throw Error("Unexpected personal room configuration.");
 return name;
}
export async function deletePersonalMediaRoom(config:Config,callId:string){
 const url=new URL(config.url);url.protocol=url.protocol==="wss:"?"https:":"http:";
 const token=sign(config,{sub:"converge-room-service",video:{roomCreate:true}},Math.floor(Date.now()/1000),30);
 const r=await fetch(new URL("/twirp/livekit.RoomService/DeleteRoom",url),{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({room:personalMediaRoom(callId)}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
 if(!r.ok&&r.status!==404)throw Error("Media cleanup unavailable.");
}
