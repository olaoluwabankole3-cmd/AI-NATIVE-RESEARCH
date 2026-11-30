import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {mediaConfig,communityMediaRoom,memberMediaToken,ensureCommunityMediaRoom} from "../lib/self-hosted-media.ts";
const id="432b49d4-5aca-4bb8-bb06-1cea2c30e047";
const user="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const config={url:"ws://127.0.0.1:7880",key:"test_key",secret:"x".repeat(64)};
test("disabled by default, rejects insecure production and invalid URLs",()=>{
 const env={CONVERGE_LIVEKIT_URL:config.url,CONVERGE_LIVEKIT_API_KEY:config.key,CONVERGE_LIVEKIT_API_SECRET:config.secret,NODE_ENV:"development"};
 assert.equal(mediaConfig(env),null);
 const enabled={...env,CONVERGE_SELF_HOSTED_MEDIA:"true"};
 assert.deepEqual(mediaConfig(enabled),config);
 assert.equal(mediaConfig({...enabled,NODE_ENV:"production"}),null);
 assert.equal(mediaConfig({...enabled,CONVERGE_LIVEKIT_URL:"wss://user:pass@example.com"}),null);
 assert.equal(mediaConfig({...enabled,CONVERGE_LIVEKIT_API_SECRET:"short"}),null);
});
test("tokens sign only one community, expire, and contain no secret or admin grants",()=>{
 const t=memberMediaToken(config,id,user,1000);
 const [h,p,s]=t.split(".");
 const claims=JSON.parse(Buffer.from(p,"base64url").toString());
 assert.equal(s,createHmac("sha256",config.secret).update(h+"."+p).digest("base64url"));
 assert.equal(claims.exp,1300);
 assert.equal(claims.sub,"member-"+user);
 assert.equal(claims.video.room,communityMediaRoom(id));
 assert.equal(claims.video.roomJoin,true);
 assert.equal(claims.video.canPublishData,false);
 assert.equal(claims.video.roomAdmin,undefined);
 assert.equal(claims.video.roomCreate,undefined);
 assert.equal(claims.video.roomRecord,undefined);
 assert.ok(!JSON.stringify(claims).includes(config.secret));
 assert.throws(()=>communityMediaRoom("another-room"));
});
test("provisioning caps room size and keeps administrative token server-side",async(t)=>{
 const mock=t.mock.method(globalThis,"fetch",async(url,init)=>{
  assert.equal(String(url),"http://127.0.0.1:7880/twirp/livekit.RoomService/CreateRoom");
  assert.equal(init.redirect,"error");
  const request=JSON.parse(init.body);
  assert.equal(request.maxParticipants,10);
  const claims=JSON.parse(Buffer.from(init.headers.Authorization.split(" ")[1].split(".")[1],"base64url").toString());
  assert.equal(claims.video.roomCreate,true);
  assert.equal(claims.video.roomJoin,undefined);
  return Response.json({name:request.name,maxParticipants:10});
 });
 assert.equal(await ensureCommunityMediaRoom(config,id),communityMediaRoom(id));
 mock.mock.mockImplementation(async()=>Response.json({name:communityMediaRoom(id),maxParticipants:0}));
 await assert.rejects(ensureCommunityMediaRoom(config,id),/Unexpected room/);
});
