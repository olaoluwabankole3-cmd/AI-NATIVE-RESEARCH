import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {personalMediaConfig,personalMediaRoom,personalMediaToken,ensurePersonalMediaRoom,deletePersonalMediaRoom} from "../lib/self-hosted-media.ts";
const id="432b49d4-5aca-4bb8-bb06-1cea2c30e047",user="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",config={url:"ws://127.0.0.1:7880",key:"test_key",secret:"x".repeat(64)};
const claims=t=>JSON.parse(Buffer.from(t.split(".")[1],"base64url").toString());
test("personal media requires both flags and isolated room name",()=>{
 const env={CONVERGE_SELF_HOSTED_MEDIA:"true",CONVERGE_LIVEKIT_URL:config.url,CONVERGE_LIVEKIT_API_KEY:config.key,CONVERGE_LIVEKIT_API_SECRET:config.secret,NODE_ENV:"development"};
 assert.equal(personalMediaConfig(env),null);
 assert.deepEqual(personalMediaConfig({...env,CONVERGE_SELF_HOSTED_PERSONAL_CALLS:"true"}),config);
 assert.equal(personalMediaRoom(id),"converge-personal-"+id);
 assert.throws(()=>personalMediaRoom("public"));
});
test("audio and video tokens permit only their respective sources, never administration",()=>{
 for(const kind of ["audio","video"]){
  const c=claims(personalMediaToken(config,id,user,kind,1000));
  assert.equal(c.video.room,personalMediaRoom(id));assert.equal(c.exp,1300);
  assert.equal(c.video.canPublishData,false);assert.equal(c.video.roomAdmin,undefined);
  assert.deepEqual(c.video.canPublishSources,kind==="audio"?["microphone"]:["microphone","camera"]);
 }
});
test("personal provisioning enforces two slots and uses separate administrative grant",async(t)=>{
 const mock=t.mock.method(globalThis,"fetch",async(url,init)=>{
  assert.equal(claims(init.headers.Authorization.split(" ")[1]).video.roomCreate,true);
  const b=JSON.parse(init.body);
  if(String(url).endsWith("/CreateRoom")){assert.equal(b.maxParticipants,2);return Response.json({name:b.name,maxParticipants:2});}
  assert.ok(String(url).endsWith("/DeleteRoom"));assert.equal(b.room,personalMediaRoom(id));return Response.json({});
 });
 assert.equal(await ensurePersonalMediaRoom(config,id),personalMediaRoom(id));await deletePersonalMediaRoom(config,id);
 mock.mock.mockImplementation(async()=>Response.json({name:personalMediaRoom(id),maxParticipants:10}));
 await assert.rejects(ensurePersonalMediaRoom(config,id),/Unexpected personal room/);
});
test("shared call signaling preserves blocks, cross-transport busy checks and authenticated token issuance",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const sql=read("supabase/migrations/20261130105000_self_hosted_personal_calls.sql"),api=read("app/api/native-personal-calls/[id]/route.ts"),start=read("app/api/native-personal-calls/route.ts"),ui=read("app/calls/[callId]/page.tsx");
 assert.match(sql,/default 'LEGACY'/);assert.match(sql,/request_status='ACCEPTED'/);assert.match(sql,/public.user_blocks/);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/status in \('ringing','active'\)/);assert.match(sql,/from public,anon,authenticated/);
 assert.match(start,/p_actor:user.id/);assert.match(api,/\.eq\("media_transport","SELF_HOSTED"\)/);assert.match(api,/\.includes\(user.id\)/);assert.match(api,/ctx.call!\.status!=="active"/);assert.match(api,/fresh.call!\.status!=="active"/);assert.match(api,/deletePersonalMediaRoom/);assert.match(ui,/transport==="SELF_HOSTED"/);
});
