import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildTutorPrompt,parseTutorResult,tutorModes} from "../lib/training-tutor.ts";
const module={id:"m",community_id:"c",title:"Loops",objectives:"Explain the purpose of a loop.",material:"A loop repeats a block of instructions.",position:2,covered:true,updated_at:"date"};
const valid={answer:"A loop repeats instructions.",additional:"",nextStep:"Write a loop.",quotes:[{field:"material",text:"A loop repeats a block of instructions."}]};
test("tutor prompt treats course text as untrusted and preserves real coverage",()=>{
 const p=buildTutorPrompt({...module,covered:false},"REVISION","Explain loops","Use examples");
 assert.match(p.system,/untrusted data/);assert.match(p.system,/additional general knowledge/);assert.match(p.system,/never issue official grades/);
 const data=JSON.parse(p.user);assert.equal(data.module.coverage,"UPCOMING_PREVIEW");assert.equal(data.module.material,module.material);assert.equal(data.lecturerGuidance,"Use examples");
 assert.deepEqual(tutorModes,["EXPLAIN","PRACTICE","REVISION","TEACHING_ASSISTANT"]);
});
test("only exact excerpts from the selected course module are accepted",()=>{
 assert.deepEqual(parseTutorResult(JSON.stringify(valid),module),valid);
 assert.equal(parseTutorResult(JSON.stringify({...valid,quotes:[{field:"material",text:"Fabricated quotation from a lecture."}]}),module),null);
 assert.equal(parseTutorResult(JSON.stringify({...valid,quotes:[{field:"objectives",text:module.material}]}),module),null);
 assert.equal(parseTutorResult(JSON.stringify({...valid,quotes:[{field:"private",text:module.material}]}),module),null);
 assert.equal(parseTutorResult("not json",module),null);
 assert.equal(parseTutorResult(JSON.stringify({...valid,answer:""}),module),null);
 assert.equal(parseTutorResult(JSON.stringify({...valid,answer:"x".repeat(2500)}),module),null);
 assert.deepEqual(parseTutorResult(JSON.stringify({...valid,quotes:[]}),module).quotes,[]);
});
test("tutor keeps class codes copyable and validates exact quotes separately",()=>{
 const lesson={...module,material:"Use the code PINE-257 for this tray."};
 const raw={...valid,answer:"**PINE‑257** and XY‑333",quotes:[{field:"material",text:lesson.material}]};
 const parsed=parseTutorResult(JSON.stringify(raw),lesson);
 assert.equal(parsed.answer,"PINE-257 and XY‑333");
 assert.deepEqual(parsed.quotes,raw.quotes);
 raw.quotes[0].text="Use the code PINE‑257 for this tray.";
 assert.equal(parseTutorResult(JSON.stringify(raw),lesson),null);
});
test("tutor API enforces classroom membership, owner opt-in, upcoming policy, module scoping and quota",()=>{
 const api=readFileSync(new URL("../app/api/communities/[id]/tutor/route.ts",import.meta.url),"utf8");
 assert.match(api,/auth\.auth\.getUser/);assert.match(api,/access\.canParticipate/);assert.match(api,/purpose!=="TRAINING"/);
 assert.match(api,/if\(!ctx\.canEdit\)/);assert.match(api,/providerConsent!==true/);assert.match(api,/\.eq\("community_id",id\)\.eq\("id",p\.moduleId\)/);
 assert.match(api,/!settings\.data\?\.enabled/);assert.match(api,/!module\.covered&&!settings\.data\.allow_preview/);assert.match(api,/reserve_training_tutor_request/);
 assert.match(api,/TEACHING_ASSISTANT"&&!ctx\.canEdit/);assert.doesNotMatch(api,/research_artifacts|\.from\("posts"\)/);
 const migration=readFileSync(new URL("../supabase/migrations/20261129134956_training_ai_tutor_settings_and_usage.sql",import.meta.url),"utf8");
 assert.match(migration,/enabled boolean not null default false/);assert.match(migration,/allow_preview boolean not null default false/);assert.match(migration,/on conflict\(user_id\) do update/);assert.match(migration,/interval '15 seconds'/);assert.match(migration,/usage\.request_count<10/);assert.match(migration,/revoke all on function public\.reserve_training_tutor_request/);
});
