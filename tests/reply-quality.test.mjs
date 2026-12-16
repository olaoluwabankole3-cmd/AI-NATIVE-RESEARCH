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
 const prompts=fake(t,["The count is uncertain."]);
 await runtime.runAgent(agents[0],{...topic,synthesis:true,questions:[{id:"one",question:"Count?"},{id:"two",parent_id:"one",question:"Verified?",finding:"Unclear"}]},earlier,material);
 const data=JSON.parse(prompts[0][1].content);
 assert.equal(data.currentQuestion,undefined);
 assert.equal(data.discussion.length,1);
 assert.equal(data.questions[1].follows,"Count?");
 assert.equal(data.questions[1].finding,"Unclear");
 assert.match(prompts[0][0].content,/whole topic/);
});
