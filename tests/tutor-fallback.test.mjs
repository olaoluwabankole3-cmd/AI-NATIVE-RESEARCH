import test from "node:test";
import assert from "node:assert/strict";
import {runtime} from "./load-agent-runtime.mjs";
const {requestTutorAnswer}=runtime;

const lesson={title:"Trays",material:"A tray holds 13 tiles.",objectives:"Multiply.",position:1,covered:true};
const providers=["openai","gemini","openrouter","groq","groq"].map(name=>({
  name,model:name,apiKey:"test-"+name,baseUrl:"https://"+name+".invalid/"
}));
const answer={answer:"39 tiles",additional:"",nextStep:"",quotes:[{field:"material",text:lesson.material}]};
const response=data=>Response.json({choices:[{message:{content:JSON.stringify(data)}}]});
async function run(outcomes,order,configured=providers){
  const calls=[];
  const result=requestTutorAnswer(configured,lesson,"EXPLAIN","Three trays?","",async(url,options)=>{
    const body=JSON.parse(options.body);
    calls.push({url,body,auth:options.headers.Authorization});
    return outcomes[calls.length-1]();
  });
  if(outcomes.at(-1)===bad)await assert.rejects(result,/could not produce/);
  else assert.equal((await result).provider,order.at(-1));
  assert.deepEqual(calls.map(x=>x.body.model),order);
  for(const {url,body,auth} of calls){
    assert.equal(url,"https://"+body.model+".invalid/chat/completions");
    assert.equal(auth,"Bearer test-"+body.model);
    assert.deepEqual(body.messages,calls[0].body.messages);
    if(body.model==="openrouter")assert.equal(body.provider.data_collection,"deny");
    else assert.equal(body.provider,undefined);
  }
}
const good=()=>response(answer);
const bad=()=>response({...answer,quotes:[{text:"Invented classroom quotation.",field:"material"}]});
const unavailable=()=>new Response(null,{status:503});
const timeout=()=>{throw new DOMException("Timeout","TimeoutError")};
const all=["groq","gemini","openrouter"];
test("default OpenRouter uses only free options and keeps the lesson privacy filter",async()=>{
  let body;
  const router={...providers[2],model:"openrouter/free"};
  const result=await requestTutorAnswer([router],lesson,"EXPLAIN","Three trays?","",async(_,options)=>{
    body=JSON.parse(options.body);
    return response(answer);
  });
  assert.equal(result.provider,"openrouter");
  assert.equal(body.model,undefined);
  assert.ok(body.models.length>1 && body.models.every(m=>m.endsWith(":free")||m==="openrouter/free"));
  assert.equal(body.provider.data_collection,"deny");
});
test("Groq success ends the request",()=>run([good],["groq"]));
test("Gemini handles a Groq timeout without contacting OpenRouter",()=>run([timeout,good],all.slice(0,2)));
test("OpenRouter takes over after 429 and 503",()=>run([()=>new Response(null,{status:429}),unavailable,good],all));
test("OpenRouter retries a gateway timeout once",()=>run([timeout,unavailable,()=>new Response(null,{status:504}),good],[...all,"openrouter"]));
test("OpenRouter retry is bounded even when it times out twice",async()=>{
  let calls=0;
  await assert.rejects(requestTutorAnswer(providers,lesson,"EXPLAIN","Three trays?","",async()=>{
    calls++;
    return timeout();
  }),/could not produce/);
  assert.equal(calls,4);
});
test("invalid evidence and malformed output trigger fallback",()=>run([bad,()=>new Response("invalid"),good],all));
test("unverified final response fails closed without calling OpenAI",()=>run([timeout,unavailable,bad],all));
test("missing keys skip providers",()=>run([good],["openrouter"],providers.filter(p=>["openrouter","openai"].includes(p.name))));
