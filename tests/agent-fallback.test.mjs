import test from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./load-agent-runtime.mjs";
import {agents} from "../lib/agents.ts";
import {getProviders, requestWithFallback} from "../lib/ai-fallback.ts";

const lesson={title:"Trays",objectives:"Calculate totals",material:"One tray contains thirteen tiles."};
const input={title:"Counting",body:"I counted thirteen tiles per tray.",instructions:"Explain your approach.",rubric:"Check the units."};
const quiz=["One tray?","Two trays?"].map((prompt,i)=>({prompt,options:["13","26","39","52"],correctIndex:i,explanation:"Multiply thirteen by the tray count."}));
const feedback={observations:[{excerpt:input.body,comment:"Clear units."}],feedback:"Show your calculation.",limitations:"Only one tray."};
const jobs=[
 {name:"research",run:()=>runtime.runAgent(agents[0],{title:"Counting",body:"Check totals."},[],[{id:"R7",title:"Notes",artifact_type:"SOURCE",content:lesson.material}]),
  valid:"R7 says thirteen.",invalid:"   ",check:(r,last)=>{assert.equal(r.provider,last);assert.equal(r.content,"R7 says thirteen.");assert.deepEqual(r.contextArtifactIds,["R7"]);}},
 {name:"quiz",run:()=>runtime.draftTrainingQuiz(lesson,"",2),valid:JSON.stringify(quiz),invalid:JSON.stringify([...quiz,quiz[0]]),check:r=>assert.deepEqual(r,quiz)},
 {name:"feedback",run:()=>runtime.draftTrainingFeedback(input),valid:JSON.stringify(feedback),invalid:JSON.stringify({...feedback,observations:[{excerpt:"Made up excerpt",comment:"Unverified"}]}),check:r=>assert.deepEqual(r,feedback)}
];
const sequence=["groq","gemini","openrouter"];
for (const kind of ["upstream","account","retry-after"]) {
 test("OpenRouter 429 / "+kind,async()=>{
   const calls=[];
   const request=requestWithFallback([{name:"openrouter",model:"openrouter/free",baseUrl:"https://openrouter.invalid",apiKey:"test"}],
    {system:"test",user:"test",temperature:0.2,maxTokens:100,parse:s=>s,unavailable:"Unavailable"},
    async(_,opts)=>{
      const body=JSON.parse(opts.body);
      calls.push(body.models ?? [body.model]);
      if(calls.length===1)return Response.json({error:{message:kind==="account"?"Daily quota exhausted":"Temporarily rate-limited upstream"}},
        {status:429,headers:kind==="retry-after"?{"Retry-After":"20"}:{}});
      return Response.json({choices:[{message:{content:"ok"}}]});
    });
   if(kind==="upstream"){
     assert.equal((await request).value,"ok");
     assert.equal(calls.length,2);
     assert.deepEqual(calls[1],["openrouter/free"]);
   }else{
     await assert.rejects(request,/Unavailable/);
     assert.equal(calls.length,1);
   }
 });
}
for(const job of jobs)for(const scenario of ["primary","secondary","third","invalid","exhausted"]){
 test(job.name+" / "+scenario,async t=>{
  const env={...process.env,AGENT_PROVIDER_ORDER:"openai,openrouter,gemini,groq,groq"};
  for(const name of [...sequence,"openai"]){
   env[name.toUpperCase()+"_API_KEY"]="fake-"+name;
   env[name.toUpperCase()+"_BASE_URL"]="https://"+name+".invalid";
  }
  env.OPENROUTER_AGENT_MODEL="openrouter/free";
  const saved=process.env;
  process.env=env;
  t.after(()=>{process.env=saved});
  assert.ok(!getProviders().some(p=>p.name==="openai"));
  const calls=[];
  const expected=sequence.slice(0,scenario==="primary"?1:scenario==="secondary"?2:3);
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    const provider=new URL(url).hostname.split(".")[0];
    const body=JSON.parse(opts.body);
    calls.push({provider,body,auth:opts.headers.Authorization});
    const valid=scenario!=="exhausted"&&calls.length===expected.length;
    if(!valid && scenario!=="invalid" && scenario!=="exhausted")return new Response(null,{status:calls.length===1?429:503});
    return Response.json({choices:[{message:{content:valid?job.valid:job.invalid}}]});
  });
  if(scenario==="exhausted")await assert.rejects(job.run(),/unavailable|usable response/);
  else job.check(await job.run(),expected.at(-1));
  assert.deepEqual(calls.map(c=>c.provider),expected);
  for(const {provider,auth,body} of calls){
    assert.deepEqual(body.messages,calls[0].body.messages);
    assert.equal(auth,"Bearer fake-"+provider);
    if(provider==="openrouter"){
      assert.ok(body.models.every(m=>m.endsWith(":free")));
      assert.equal(body.provider.data_collection,"deny");
    }
  }
 });
}
