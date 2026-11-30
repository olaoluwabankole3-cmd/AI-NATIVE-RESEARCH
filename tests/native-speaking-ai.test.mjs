import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {aiParticipantIdentity,aiSessionMediaToken,sessionMediaRoom,removeAIFromSession} from "../lib/self-hosted-media.ts";
const session="432b49d4-5aca-4bb8-bb06-1cea2c30e047",turn="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",config={url:"ws://127.0.0.1:7880",key:"test_key",secret:"x".repeat(64)};
const claims=t=>JSON.parse(Buffer.from(t.split(".")[1],"base64url").toString());
test("AI credential is bound to one room and turn, audio-only with no subscription or admin access",()=>{
 const c=claims(aiSessionMediaToken(config,session,turn,new Date(1040000).toISOString(),1000));
 assert.equal(c.sub,aiParticipantIdentity(turn));assert.match(c.name,/Synthetic voice/);
 assert.equal(c.exp,1030);assert.equal(c.video.room,sessionMediaRoom(session));assert.equal(c.video.canSubscribe,false);
 assert.deepEqual(c.video.canPublishSources,["microphone"]);assert.equal(c.video.canPublishData,false);assert.equal(c.video.roomAdmin,undefined);
 assert.throws(()=>aiSessionMediaToken(config,session,turn,new Date(1000000).toISOString(),1000));
});
test("eviction is scoped to synthetic participant and room",async(t)=>{
 t.mock.method(globalThis,"fetch",async(url,init)=>{
  assert.match(String(url),/RemoveParticipant$/);
  assert.deepEqual(JSON.parse(init.body),{identity:aiParticipantIdentity(turn),room:sessionMediaRoom(session)});
  assert.equal(claims(init.headers.Authorization.split(" ")[1]).video.roomAdmin,true);
  return Response.json({});
 });
 await removeAIFromSession(config,session,turn);
});
test("broadcast uses server-generated clip, guarded claim, independent worker and reconciliation",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const api=read("app/api/communities/[id]/self-hosted-call/turn/route.ts"),worker=read("infra/ai-media/worker.py"),ui=read("components/converge-turn-controller.tsx"),room=read("components/native-conference.tsx"),sweep=read("app/api/internal/native-conference-sweep/route.ts");
 assert.match(api,/prepareAIMedia\(worker,turnId,sessionId,audio,deadline\)/);
 assert.match(api,/people\.length>=10/);assert.match(api,/\.eq\("state","READY"\)\.eq\("cancel_requested",false\)/);
 assert.match(api,/aiSessionMediaToken\(media,sessionId,turnId,deadline\)/);
 assert.match(worker,/auto_subscribe=False/);assert.match(worker,/source\.capture_frame/);assert.match(worker,/source\.clear_queue/);assert.match(worker,/hmac\.compare_digest/);
 assert.match(ui,/Invite AI to speak/);assert.match(room,/!p.identity.startsWith\("converge-ai-"\)&&p.isSpeaking/);assert.match(sweep,/removeAIFromSession\(config,s.id,turnId\)/);
});
