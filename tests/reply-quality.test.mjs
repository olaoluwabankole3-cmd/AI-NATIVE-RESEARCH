import test from "node:test";
import assert from "node:assert/strict";
import {routing,runtime} from "./load-agent-runtime.mjs";
import {agents} from "../lib/agents.ts";
import {buildTutorPrompt} from "../lib/training-tutor.ts";
const topic={title:"History of inflation",body:"Economic policy, markets, employment, prices and finance."};
const ids=agents.map(a=>a.id);
const pick=(text,prior,active=ids)=>routing.selectAgentsForResponse(topic,text,active,2,agents,prior).map(a=>a.id);
test("no automatic agents on small talk or human mentions",()=>{
 for(const body of ["Hi","Thanks!","ok 👌","Good morning team","I will check with John.","@John can you check the survey?","👏","I agree.","@economist, please don’t reply."])assert.deepEqual(pick(body),[],body);
});
test("explicit recipients beat topic terms, honour attachment and cap at two",()=>{
 assert.deepEqual(pick("@historian and @data-analyst, @economist?"),["historian","data-analyst"]);
 assert.deepEqual(pick("Data Analyst, what are the costs?"),["data-analyst"]);
 assert.deepEqual(pick("@economist?","historian",["historian"]),[]);
 assert.deepEqual(pick("Hi @historian!"),["historian"]);
 assert.deepEqual(pick("@historian @historian"),["historian"]);
});
test("follow-up continuity and new intent outrank the topic",()=>{
 assert.deepEqual(pick("Why?","critical-reviewer"),["critical-reviewer"]);
 assert.deepEqual(pick("What about the sample size?","economist"),["data-analyst"]);
 assert.deepEqual(pick("Which assumptions could bias the survey?"),["critical-reviewer"]);
 assert.deepEqual(pick("Can you calculate the percentage?"),["data-analyst"]);
 assert.deepEqual(pick("Why?",undefined,[]),[]);
});
const lesson={id:"m",updated_at:"v2",material:"One tray contains 13 tiles.",objectives:"Count",covered:true,position:1,title:"Trays"};
const previous={moduleId:"m",mode:"EXPLAIN",updatedAt:"v2",question:"Two trays?",answer:"26 tiles."};
test("only an opted-in, matching tutor exchange is passed to the provider",()=>{
 const prompt=p=>JSON.parse(buildTutorPrompt(lesson,"EXPLAIN","Double that?","",p).user);
 assert.deepEqual(prompt(previous).previous,{question:"Two trays?",answer:"26 tiles."});
 for(const p of [undefined,{...previous,mode:"PRACTICE"},{...previous,updatedAt:"v1"},{...previous,moduleId:"foreign"}])assert.equal(prompt(p).previous,undefined);
});
const earlier=[{body:"What is the count?",author:"Private Name"},{body:"What was the price?",author:"Economist",isAgent:true}];
const material=[{id:"R7",title:"Tray register",content:lesson.material,artifact_type:"EVIDENCE"}];
test("discard invented totals and grade recommendations before releasing feedback",async t=>{
 const input={title:"Counting",instructions:"Explain the total.",rubric:"Check the units.",body:"One tray contains 13 amber tiles. Two trays hold 26."};
 const reply=feedback=>JSON.stringify({observations:[{excerpt:input.body,comment:"Check units."}],feedback,limitations:"Only this example."});
 const prompts=fake(t,[reply("Your total should be 65 tiles."),reply("Your grade is 26."),reply("Show how you reached 26 tiles.")]);
 const env=process.env;
 env.AGENT_PROVIDER_ORDER="groq,gemini,openrouter";
 env.OPENROUTER_API_KEY="test";
 assert.equal((await runtime.draftTrainingFeedback(input)).feedback,"Show how you reached 26 tiles.");
 assert.equal(prompts.length,3);
});
function fake(t,outputs){
 const old=process.env;
 process.env={...old,AGENT_PROVIDER_ORDER:"groq,gemini",GROQ_API_KEY:"test",GEMINI_API_KEY:"test"};
 t.after(()=>{process.env=old});
 const prompts=[];
 t.mock.method(globalThis,"fetch",async(_,o)=>{
  prompts.push(JSON.parse(o.body).messages);
  return Response.json({choices:[{message:{content:outputs.shift()}}]});
 });
 return prompts;
}
test("reply targets the latest human, keeps prior AI distinct, avoids personal names and renders source titles",async t=>{
 const prompts=fake(t,["**13 tiles** [ E1 ]"]);
 const result=await runtime.runAgent(agents[0],topic,earlier,material);
 const data=JSON.parse(prompts[0][1].content);
 assert.equal(data.currentQuestion,earlier[0].body);
 assert.equal(data.discussion[1].speaker,"AI specialist");
 assert.ok(!prompts[0][1].content.includes("Private Name"));
 assert.equal(result.content,"13 tiles [Tray register]");
});
test("invented evidence and unprovided links are rejected",async t=>{
 fake(t,["I found it [E9]","See https://invented.invalid/article"]);
 await assert.rejects(runtime.runAgent(agents[0],topic,earlier,material),/usable response/);
});
test("a synthesis includes the follow-up and the saved finding, not a response to the last speaker",async t=>{
 const prompts=fake(t,["The count is uncertain [E1]."]);
 await runtime.runAgent(agents[0],{...topic,synthesis:true,questions:[{id:"one",question:"Count?"},{id:"two",parent_id:"one",question:"Verified?",finding:"Unclear"}]},earlier,material);
 const data=JSON.parse(prompts[0][1].content);
 assert.equal(data.currentQuestion,undefined);
 assert.equal(data.discussion.length,1);
 assert.equal(data.questions[1].follows,"Count?");
 assert.equal(data.questions[1].finding,"Unclear");
 assert.match(prompts[0][0].content,/whole topic/);
});
test("reviews and linked claims are context, only primary records are citations",async t=>{
 const prompts=fake(t,["The results need revision [E2].","Review the denominator [E1]."]);
 const r=await runtime.runAgent(agents[0],{...topic,synthesis:true,
   reviews:[{claim_artifact_id:"c",reviewer_id:"private-user",verdict:"REQUIRES_REVISION",rationale:"Check the denominator."}],
   edges:[{claim_artifact_id:"c",evidence_artifact_id:"R7",relation:"CONTRADICTS"}]},
   [],[{artifact_type:"SYNTHESIS",content:"Earlier AI",title:"Prior",id:"a"},
   {artifact_type:"CLAIM",content:"Thirteen baskets",title:"Count",id:"c"},...material]);
 const data=JSON.parse(prompts[0][1].content);
 assert.equal(data.claims[0].relationships[0].source,"E1");
 assert.equal(data.peerReviews[0].claim,"Count");
 assert.doesNotMatch(prompts[0][1].content,/Earlier AI|private-user/);
 assert.equal(r.content,"Review the denominator [Tray register].");
 assert.deepEqual(r.contextArtifactIds,["R7"]);
});
test("reject provider truncation and preserve the complete longer replacement",async t=>{
 const answer="The sample changed. ".repeat(40)+"Three more are needed.";
 fake(t,[]);
 let n=0;
 globalThis.fetch.mock.mockImplementation(async()=>Response.json({choices:[
   n++===0?{finish_reason:"length",message:{content:"The lower bound is 12."}}:{finish_reason:"stop",message:{content:answer}}
 ]}));
 const result=await runtime.runAgent(agents[0],topic,earlier,material);
 assert.equal(result.content,answer);
 assert.equal(result.provider,"gemini");
});

test("binary cohort math checks different denominators and distinguishes a tie from exceeding baseline",()=>{
 const audit="50 participants completed baseline and 30 passed. At follow-up 40 returned, 28 passed and 12 failed. Ten outcomes missing.";
 assert.deepEqual(runtime.cohortChecks(audit),{total:50,baseline:30,observed:40,success:28,failure:12,missing:10,
   observedPercent:70,minPercent:56,maxPercent:76,additionalToTie:2,additionalToExceed:3});
 assert.equal(runtime.cohortChecks(audit.replace("12 failed","10 failed")),undefined);
 assert.equal(runtime.cohortChecks("40 people responded."),undefined);
 const c=runtime.cohortChecks(audit);
 assert.equal(runtime.conflictsWithCohort("28 passed, leaving 25 unique passes.",c),true);
 assert.equal(runtime.conflictsWithCohort("Duplicates inflate the reported 80% to 70%.",c),true);
 assert.equal(runtime.conflictsWithCohort("28 unique passes. Duplicate entries inflated the rate from 70% to 80%.",c),false);
});
test("a revision requesting a threshold needs an answer beyond the tie",async t=>{
 const prompts=fake(t,["70% observed, 56% to 76%, 2 more to exceed [E1].",
   "The range includes the baseline, so improvement remains uncertain [E1]."]);
 const result=await runtime.runAgent(agents[0],{...topic,synthesis:true,
   reviews:[{verdict:"REQUIRES_REVISION",rationale:"Calculate the tipping point to exceed baseline."}]},
   [],[{...material[0],content:"50 subjects completed baseline and 30 passed. At follow-up 40 returned, 28 passed and 12 failed. Ten outcomes unknown."}]);
 assert.equal(result.provider,"gemini");
 assert.match(result.content,/2 additional successes and exceeding it requires 3/);
 assert.match(result.content,/-4 to \+16 percentage points/);
 assert.match(JSON.parse(prompts[0][1].content).calculations[0],/14 percentage points below to 6 percentage points above/);
});
