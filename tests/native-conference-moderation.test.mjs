import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sessionMediaRoom,sessionMediaToken,ensureSessionMediaRoom,deleteSessionMediaRoom,removeSessionParticipant,muteSessionMicrophone} from "../lib/self-hosted-media.ts";
const id="432b49d4-5aca-4bb8-bb06-1cea2c30e047",user="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",config={url:"ws://127.0.0.1:7880",key:"test_key",secret:"x".repeat(64)};
const claims=t=>JSON.parse(Buffer.from(t.split(".")[1],"base64url").toString());
test("session grants are bounded, separate from permanent community identity, and never administrative",()=>{
 const c=claims(sessionMediaToken(config,id,user,new Date(1040000).toISOString(),1000));
 assert.equal(c.exp,1040);assert.equal(c.video.room,sessionMediaRoom(id));assert.equal(c.video.roomAdmin,undefined);assert.equal(c.video.roomCreate,undefined);
 assert.throws(()=>sessionMediaToken(config,id,user,new Date(1000000).toISOString(),1000));
 assert.equal(claims(sessionMediaToken(config,id,user,new Date(2000000).toISOString(),1000)).exp,1060);
});
test("provider moderation uses server grants, microphone-only mute and scoped room deletion",async(t)=>{
 const requests=[];
 t.mock.method(globalThis,"fetch",async(url,init)=>{
  const method=String(url).split("/").at(-1),body=JSON.parse(init.body),grant=claims(init.headers.Authorization.split(" ")[1]).video;
  requests.push({method,body,grant});
  if(method==="CreateRoom")return Response.json({name:body.name,maxParticipants:10});
  if(method==="ListParticipants")return Response.json({participants:[{identity:"member-"+user,tracks:[{sid:"mic",source:"MICROPHONE"},{sid:"camera",source:"CAMERA"}]}]});
  return Response.json({});
 });
 await ensureSessionMediaRoom(config,id);
 assert.equal(await muteSessionMicrophone(config,id,"member-"+user),1);
 await removeSessionParticipant(config,id,"member-"+user);
 await deleteSessionMediaRoom(config,id);
 assert.equal(requests.find(r=>r.method==="MutePublishedTrack").body.trackSid,"mic");
 assert.equal(requests.find(r=>r.method==="MutePublishedTrack").body.muted,true);
 assert.equal(requests.find(r=>r.method==="RemoveParticipant").grant.roomAdmin,true);
 assert.equal(requests.find(r=>r.method==="DeleteRoom").grant.roomCreate,true);
 assert.ok(requests.every(r=>r.body.room===sessionMediaRoom(id)||r.body.name===sessionMediaRoom(id)));
});
test("persistent exclusions and owner moderation are server-scoped and worker has authentication",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const sql=read("supabase/migrations/20261130110000_native_conference_moderation.sql"),api=read("app/api/communities/[id]/self-hosted-call/moderate/route.ts"),join=read("app/api/communities/[id]/self-hosted-call/token/route.ts"),worker=read("app/api/internal/native-conference-sweep/route.ts");
 assert.match(sql,/interval '30 minutes'/);assert.match(sql,/where ended_at is null/);assert.match(sql,/p_actor is distinct from owner_id/);assert.match(sql,/enable row level security/);
 assert.match(api,/!access\.isOwner/);assert.match(api,/native_conference_exclusions/);assert.match(api,/\.eq\("community_id",id\)/);assert.match(api,/deleteSessionMediaRoom/);
 assert.match(join,/native_conference_exclusions/);assert.match(join,/const fresh=await allowed\(\)/);assert.match(join,/requested&&!active/);
 assert.match(worker,/timingSafeEqual/);assert.match(worker,/\.lte\("expires_at",now\)/);assert.match(worker,/denied\.has\(id\)/);assert.match(worker,/media_deleted_at/);
});
