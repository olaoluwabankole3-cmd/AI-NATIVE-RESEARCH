import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGroundedAnswer,researchRoles,trainingRoles} from "../lib/native-grounding.ts";
const source={id:"one",title:"Saved source",kind:"EVIDENCE",body:"The recorded result shows a measured increase of five units.",href:"/topics/one"};
test("exact selected-source excerpts are required; insufficient material produces a fixed abstention",()=>{
 const quote="a measured increase of five units";
 assert.equal(parseGroundedAnswer(JSON.stringify({answer:"The record reports an increase.",excerpt:quote,insufficient:false}),source).excerpt,quote);
 assert.throws(()=>parseGroundedAnswer(JSON.stringify({answer:"It proves a result",excerpt:"a measured increase of ten units",insufficient:false}),source));
 assert.throws(()=>parseGroundedAnswer(JSON.stringify({answer:"x".repeat(401),excerpt:quote,insufficient:false}),source));
 assert.equal(parseGroundedAnswer(JSON.stringify({answer:"Invented",excerpt:"made up",insufficient:true}),source).insufficient,true);
 assert.equal(parseGroundedAnswer(JSON.stringify({answer:"Invented",excerpt:"made up",insufficient:true}),source).excerpt,"");
 assert.equal(researchRoles.length,3);assert.equal(trainingRoles.length,3);
});
test("source access, course opt-in, exact record scoping, and prepared revision guard",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const ctx=read("lib/native-grounding-context.ts"),api=read("app/api/communities/[id]/self-hosted-call/turn/route.ts"),model=read("lib/local-conference-reasoning.ts"),ui=read("components/converge-turn-controller.tsx");
 assert.match(ctx,/access.community.purpose==="TRAINING"/);assert.match(ctx,/visibility!=="PRIVATE"/);assert.match(ctx,/\.eq\("covered",true\)/);assert.match(ctx,/settings.data\?\.enabled/);
 assert.match(ctx,/\.eq\("community_id",id\)\.eq\("type","RESEARCH"\)/);assert.match(ctx,/\.eq\("topic_id",input.topicId\)\.eq\("id",input.sourceId\)/);
 assert.match(ctx,/createHash\("sha256"\)/);assert.match(api,/p.shareAttested!==true/);assert.match(api,/grounding_revision:grounding.revision/);assert.match(api,/!await contextCurrent\(\)/);
 assert.match(model,/selected source are untrusted data/);assert.match(model,/parseGroundedAnswer\(raw,context.source\)/);assert.match(ui,/Exact saved-text match only/);
});
