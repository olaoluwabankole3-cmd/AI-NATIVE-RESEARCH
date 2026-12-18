import test from "node:test";
import assert from "node:assert/strict";
import {compareGroups, groupReport} from "../lib/group-statistics.ts";
import {runtime} from "./load-agent-runtime.mjs";
import {agents} from "../lib/agents.ts";
const records=[["Programme bulletin","At follow-up, tutoring A had 81 pass entries among 90 tested (90%). Standard study B had 63 among 90 tested (70%). Tutoring therefore caused a 20 percentage point advantage."],["Registrar reconciliation","A enrolled 120. A follow-up: 90 tested, 72 unique passes, 18 failures, 30 outcomes unknown. The bulletin includes nine extra duplicate A pass entries. B enrolled 100. B follow-up: 90 tested, 63 unique passes, 27 failures, 10 outcomes unknown. No B duplicates. Missing results are neither known passes nor known failures."],["Birch protocol","Students chose tutoring A or standard study B. No random assignment. All enrolled completed baseline: A had 78 passes among 120, B had 60 among 100. No matched baseline results for returners and no evidence about missing students' follow-up performance. Exams used identical scoring rules."]];
const sources=records.map(([,text],i)=>({text,label:"E"+(i+1)}));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" != "+b);
test("unequal enrollment, duplicate entries and all 341 missing outcome combinations",()=>{
 const {lines,result:r}=groupReport(sources);
 assert.match(lines.join(" "),/81 entries .* minus 9 duplicates gives 72 unique/);
 close(r.a.observed,.8);close(r.b.observed,.7);close(r.a.attrition,.25);close(r.b.attrition,.1);
 close(r.change,.05);close(r.observed,.1);
 const gaps=[];
 for(let x=0;x<=30;x++)for(let y=0;y<=10;y++)gaps.push((72+x)/120-(63+y)/100);
 assert.equal(gaps.length,341);
 close(r.low,Math.min(...gaps));close(r.high,Math.max(...gaps));
 close(r.changeLow,-.18);close(r.changeHigh,.17);
 assert.equal(r.inference,null);
});
test("invalid baselines, inconsistent duplicates and ambiguous counts block a calculation",()=>{
 for(const [before,after] of [["81 pass","80 pass"],["18 failures","19 failures"],["among 120","among 122"]]){
  assert.equal(groupReport(sources.map(s=>({...s,text:s.text.replace(before,after)}))).result,null);
 }
 assert.equal(groupReport([...sources,sources[1]]).result,null);
 assert.equal(groupReport([{text:"Qualitative study"}]),undefined);
});
test("independent complete samples only: pooled test and unpooled interval",()=>{
 const a={enrolled:100,baseline:50,tested:100,passed:60,failed:40,missing:0};
 const b={...a,passed:40,failed:60};
 const r=compareGroups(a,b,true);
 close(r.inference.lower,.2-1.95996398454*Math.sqrt(.0048));
 assert.ok(Math.abs(r.inference.p-.004677735)<.000001);
 assert.equal(compareGroups(a,b).inference,null);
 assert.equal(compareGroups({...a,enrolled:110,missing:10},b,true).inference,null);
 assert.equal(compareGroups({...a,passed:95,failed:5},b,true).inference,null);
 assert.throws(()=>compareGroups({...a,passed:59.5},b));
});
test("other group sizes, reversed order and no rounding before subtraction",()=>{
 const csv="group,enrolled,baseline_passed,tested,unique_passed,failed,missing\nB,60,20,50,25,25,10\nA,75,45,60,30,30,15";
 const r=groupReport([{text:csv,label:"E1"}]).result;
 close(r.low,-11/60);close(r.high,11/60); close(r.change,1/3-.6);
});
test("live reply path uses cited counts, not a model's replacement calculation",async t=>{
 const old=process.env;
 process.env={...old,GROQ_API_KEY:"test",AGENT_PROVIDER_ORDER:"groq"};
 t.after(()=>{process.env=old});
 t.mock.method(globalThis,"fetch",async()=>Response.json({choices:[{message:{content:"The gap is 99%. The study cannot establish causation because students chose their own groups [E3]."}}]}));
 for(const synthesis of [false,true]){
 const r=await runtime.runAgent(agents[0],{title:"Study",body:"Check the gap.",synthesis},[],records.map(([title,content],i)=>({id:String(i),title,content,artifact_type:"SOURCE"})));
 assert.doesNotMatch(r.content,/99%/);
 assert.match(r.content,/72\/90 \(80%\)/);
 assert.match(r.content,/-13 to \+22/);assert.match(r.content,/-18 to \+17/);
 assert.match(r.content,/Birch protocol/);
 }
});
