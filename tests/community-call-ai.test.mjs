import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("call voice is opt-in, uses dedicated preset, and preserves human media",()=>{
 const voice=read("lib/community-call-voice.ts"),calls=read("lib/community-calls.ts"),ui=read("components/community-call-ai.tsx");
 assert.match(voice,/CONVERGE_EXPERIMENTAL_CALL_AI==="true"/);assert.match(voice,/canopylabs\/orpheus-v1-english/);assert.match(voice,/slice\(0,195\)/);
 assert.match(calls,/preset===config\(\)\.preset/);assert.match(calls,/Converge AI · Synthetic voice/);
 assert.match(ui,/createMediaStreamDestination/);assert.match(ui,/enableAudio\(p\.track\)/);assert.match(ui,/audio:false,video:false,autoSwitchAudioDevice:false/);
 assert.match(ui,/p\.track\?\.stop\(\)/);assert.match(ui,/meeting\.leave\(\)/);assert.doesNotMatch(ui,/getUserMedia|MediaRecorder|SpeechRecognition/);
});
test("voice routes enforce owner, active room, covered module and one-use token",()=>{
 const api=read("app/api/communities/[id]/call-ai/route.ts"),sql=read("supabase/migrations/20261129141411_community_ai_call_turn_lease.sql");
 assert.match(api,/auth\.auth\.getUser/);assert.match(api,/!access\.canParticipate\|\|!access\.isOwner/);assert.match(api,/p\.attested!==true/);
 assert.match(api,/!session\.active\|\|session\.expired/);assert.match(api,/\.eq\("community_id",id\)\.eq\("id",p\.moduleId\)\.eq\("covered",true\)/);
 assert.match(api,/reserve_community_ai_call_turn/);assert.match(api,/\.eq\("token_issued",false\)/);assert.match(api,/issueCloudflareVoiceParticipantToken\(meetingId,p\.turnId\)/);
 assert.match(sql,/t\.turn_count<8/);assert.match(sql,/interval '90 seconds'/);assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on function/);
});
