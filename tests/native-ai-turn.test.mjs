import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canTransition,validateQuestion,spokenAnswer} from "../lib/native-ai-turn.ts";
test("valid lifecycle and cancellation cannot return to ready",()=>{
 assert.ok(canTransition("PREPARING","READY"));
 assert.ok(canTransition("READY","PLAYING"));
 assert.ok(canTransition("PLAYING","FINISHED"));
 assert.ok(canTransition("PLAYING","CANCELLED"));
 assert.ok(canTransition("PREPARING","CANCELLED",true));
 assert.equal(canTransition("PREPARING","READY",true),false);
 assert.equal(canTransition("CANCELLED","PLAYING"),false);
 assert.equal(canTransition("FINISHED","READY"),false);
});
test("reviewed question and short spoken answer are bounded",()=>{
 assert.equal(validateQuestion(" What  is the result? "),"What is the result?");
 assert.throws(()=>validateQuestion(" "));
 assert.throws(()=>validateQuestion("x".repeat(1001)));
 assert.throws(()=>validateQuestion("a\x00b"));
 assert.equal(spokenAnswer(" A  response. "),"A response.");
 assert.throws(()=>spokenAnswer("x".repeat(451)));
 assert.throws(()=>spokenAnswer(null));
});
test("exclusive turn reservation, cancellation CAS, local inference, and human-priority UI",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const sql=read("supabase/migrations/20261130120000_native_ai_turns.sql"),api=read("app/api/communities/[id]/self-hosted-call/turn/route.ts"),ui=read("components/converge-turn-controller.tsx"),reason=read("lib/local-conference-reasoning.ts"),hearing=read("components/converge-hearing-preview.tsx");
 assert.match(sql,/unique index native_ai_one_turn/);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/from public,anon,authenticated/);assert.match(sql,/interval '30 seconds'/);
 assert.match(api,/!access\.isOwner/);assert.match(api,/reserve_native_ai_turn/);assert.match(api,/\.eq\("cancel_requested",false\)/);assert.match(api,/if\(!await live\(\)\)/);
 assert.match(reason,/new URL\("\/api\/chat",config.url\)/);assert.match(reason,/redirect:"error"/);assert.match(reason,/stream:false/);
 assert.match(ui,/Interrupted by human speech/);assert.match(ui,/disabled=\{humanSpeaking\}/);assert.match(ui,/reviewedQuestion\.current!==question/);assert.match(ui,/audio\.current\?\.pause\(\)/);assert.match(hearing,/question=\{text\}/);
});
