// Resolve the app alias under Node without opening a database connection.
import {registerHooks} from "node:module";
const hooks=registerHooks({
  resolve(id,ctx,next){
    if(id==="@/lib/agent-registry")return {shortCircuit:true,url:"data:text/javascript,export const getRegisteredAgent=null,getRegisteredAgents=null"};
    if(id.startsWith("@/lib/"))return {shortCircuit:true,url:new URL("../"+id.slice(2)+".ts",import.meta.url).href};
    return next(id,ctx);
  }
});
export const runtime=await import("../lib/agent-runtime.ts");
export const routing=await import("../lib/agent-routing.ts");
hooks.deregister();
