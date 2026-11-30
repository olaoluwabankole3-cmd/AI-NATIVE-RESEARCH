import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {participantLabel,formatElapsed} from "../lib/native-conference-client.ts";
test("conference presentation helpers use safe fallback and elapsed timer",()=>{
 assert.equal(participantLabel({identity:"member-123456"},true),"You");
 assert.equal(participantLabel({identity:"member-123456"},false),"Participant 123456");
 assert.equal(participantLabel({identity:"member-123456",name:" Guest "},false),"Guest");
 assert.equal(formatElapsed(3661),"01:01:01");
 assert.equal(formatElapsed(-1),"00:00:00");
});
test("native conference remains separate, opt-in and tears down local media",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const ui=read("components/native-conference.tsx"),adapter=read("lib/native-conference-client.ts"),card=read("components/community-call-card.tsx"),api=read("app/api/communities/[id]/self-hosted-call/token/route.ts");
 assert.match(adapter,/script.src="\/vendor\/livekit-client-2\.25\.0\.umd\.min\.js"/);
 assert.match(ui,/r\.disconnect\(true\)/);assert.match(ui,/track\.detach\(el\)/);
 assert.match(ui,/setMicrophoneEnabled\(!p\.isMicrophoneEnabled\)/);assert.match(ui,/setScreenShareEnabled\(!p\.isScreenShareEnabled/);
 assert.match(ui,/\[401,403,404\]\.includes\(r\.status\)/);assert.match(ui,/p\.identity!==localId/);
 assert.match(card,/nativeReady&&<Link/);assert.match(card,/\+"\/native-call"/);
 assert.match(api,/export async function GET/);assert.match(api,/access\.canParticipate/);assert.match(api,/configured:!!mediaConfig\(\)/);
});
