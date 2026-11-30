import "server-only";
import {uuid} from "@/lib/self-hosted-media";
import {validateWav} from "@/lib/converge-voice-format";
type Config={url:string;secret:string};
export function aiMediaWorkerConfig(env:NodeJS.ProcessEnv=process.env):Config|null{
 if(env.CONVERGE_NATIVE_AI_BROADCAST!=="true")return null;
 const url=env.CONVERGE_AI_MEDIA_URL,secret=env.CONVERGE_AI_MEDIA_SECRET;
 if(!url||!secret||secret.length<32)return null;
 try{const p=new URL(url),local=p.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(p.hostname)&&env.NODE_ENV!=="production";
 if((p.protocol!=="https:"&&!local)||p.username||p.password||p.search||p.hash||p.pathname!=="/")return null;return {url:p.origin,secret};}catch{return null;}
}
async function call(config:Config,turn:string,method:string,suffix="",body?:BodyInit,extra:Record<string,string>={}){
 if(!uuid.test(turn))throw Error("Invalid turn.");
 const response=await fetch(new URL("/turn/"+turn+suffix,config.url),{method,headers:{Authorization:"Bearer "+config.secret,...extra},body,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error("AI media worker unavailable.");
 const p=await response.json();
 if(!["ready","connecting","speaking","finished","failed","cancelled","expired","missing"].includes(p.state))throw Error("Invalid worker state.");
 return p as {state:string;cleanupDone?:boolean};
}
export async function prepareAIMedia(config:Config,turn:string,session:string,wav:Buffer,deadline:string){
 if(!uuid.test(session))throw Error("Invalid session.");
 return call(config,turn,"PUT","",new Uint8Array(validateWav(wav)),{"Content-Type":"audio/wav","X-Converge-Session":session,"X-Converge-Deadline":String(Date.parse(deadline)/1000)});
}
export async function startAIMedia(config:Config,turn:string,session:string,token:string,deadline:string){
 return call(config,turn,"POST","/start",JSON.stringify({session,token,deadline:Date.parse(deadline)/1000}),{"Content-Type":"application/json"});
}
export async function stopAIMedia(config:Config,turn:string){return call(config,turn,"DELETE");}
export async function statusAIMedia(config:Config,turn:string){return call(config,turn,"GET");}
