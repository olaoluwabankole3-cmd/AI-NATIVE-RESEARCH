import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("training type is a persistent private-only purpose and existing communities keep research defaults",()=>{
 const sql=read("supabase/migrations/20261129134518_training_community_foundation.sql");
 assert.match(sql,/purpose text not null default 'RESEARCH'/);
 assert.match(sql,/purpose <> 'TRAINING' or visibility = 'PRIVATE'/);
 assert.match(sql,/new\.purpose is distinct from old\.purpose/);
 assert.match(sql,/kind='TRAINING' and new\.type::text<>'DISCUSSION'/);
 assert.match(sql,/Training discussions cannot move between communities/);
 assert.match(sql,/training_no_research_artifacts/);assert.match(sql,/training_no_research_agents/);
});
test("creation and settings prevent making training public; training UI hides research rooms",()=>{
 const create=read("app/communities/page.tsx"),room=read("app/communities/[slug]/page.tsx"),settings=read("app/communities/[slug]/settings/page.tsx");
 assert.match(create,/purpose === "TRAINING" \? "PRIVATE" : visibility/);
 assert.match(create,/disabled=\{purpose==="TRAINING"\}/);
 assert.match(settings,/disabled=\{community\?\.purpose==="TRAINING"\}/);
 assert.match(room,/type: community\.purpose === "TRAINING" \? "DISCUSSION" : type/);
 assert.match(room,/community\.purpose==="TRAINING"&&!privateLocked&&currentIsMember&&<TrainingCurriculum/);
});
test("curriculum is member-readable, lecturer-writable and inaccessible through direct client grants",()=>{
 const api=read("app/api/communities/[id]/curriculum/route.ts"),sql=read("supabase/migrations/20261129134518_training_community_foundation.sql");
 assert.match(api,/auth\.auth\.getUser/);assert.match(api,/access\.canParticipate/);assert.match(api,/canEdit:access\.isOwner/);
 assert.match(api,/if\(!ctx\.canEdit\)/);assert.match(api,/\.eq\("id",moduleId\)\.eq\("community_id",id\)/);
 assert.match(sql,/alter table public\.training_modules enable row level security/);
 assert.match(sql,/revoke all on public\.training_modules from public,anon,authenticated,service_role/);
 assert.match(sql,/unique\(community_id,position\)/);
});
test("research agents cannot run in training before course-aware tutoring is released",()=>{
 for(const path of ["app/api/topics/[id]/agents/route.ts","app/api/topics/[id]/agents/[agentId]/run/route.ts","app/api/topics/[id]/replies/route.ts"]) assert.match(read(path),/community\.purpose === "TRAINING"/);
});
