import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../lib/group-call-handlers.ts", import.meta.url), "utf8");
const code = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });

async function join({ scope="topic", allowed=true, fails=false, unavailable=false }={}) {
  const log=[];
  function query(row) {
    return {select(){return this},eq(){return this},maybeSingle:async()=>({data:row})};
  }
  const auth={
    auth:{getUser:async()=>({data:{user:{id:"member"}}})},
    from:()=>query({title:"Maths",community_id:"class"}),
    rpc:async()=>({data:allowed}),
  };
  const admin={
    from:table=>query(table==="profiles"?{}:{meeting_id:"test-room"}),
    rpc:async(name,args)=>{
      log.push([name,args.p_topic,args.p_meeting]);
      if(unavailable)throw Error("offline");
      return {error:null};
    }
  };
  const deps={
    "next/server":{NextResponse:Response},
    "@/lib/supabase/server":{createClient:()=>auth},
    "@/lib/community-access":{
      createCommunityAdminClient:()=>admin,
      getCommunityAccess:()=>({community:{name:"class"},canParticipate:true}),
    },
    "@/lib/community-calls":{
      communityCallsConfigured:()=>true,
      getCloudflareSession:async()=>({expired:false}),
      CommunityCallError:class extends Error {},
      issueCloudflareParticipantToken:async()=>{
        log.push("credential");
        if(fails)throw Error("provider unavailable");
        return "test-only";
      }
    }
  };
  const exports={};
  runInNewContext(code,{exports,require:key=>deps[key],console:{warn(){}},URL});
  const response=await exports.groupCallHandlers(scope).POST(
    new Request("https://www.convergetents.com/api/topics/maths/call",{method:"POST"}),
    {params:Promise.resolve({id:"maths"})});
  return {log,status:response.status};
}
test("only successful topic joins ask the database for one alert per room",async()=>{
  assert.deepEqual(await join(),{status:200,log:["credential",["notify_topic_call","maths","test-room"]]});
  assert.deepEqual(await join({allowed:false}),{status:403,log:[]});
  assert.deepEqual(await join({fails:true}),{status:503,log:["credential"]});
  assert.deepEqual(await join({scope:"community"}),{status:200,log:["credential"]});
});
test("notification outage does not break the authorized Cloudflare join",async()=>{
  assert.equal((await join({unavailable:true})).status,200);
});
