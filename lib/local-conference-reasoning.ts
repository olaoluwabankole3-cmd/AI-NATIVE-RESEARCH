import "server-only";
import {validateQuestion,spokenAnswer} from "@/lib/native-ai-turn";
type Config={url:string;model:string;secret:string};
export function localReasoningConfig(env:NodeJS.ProcessEnv=process.env):Config|null{
 if(env.CONVERGE_NATIVE_AI_TURNS!=="true")return null;
 const url=env.CONVERGE_REASONING_URL,model=env.CONVERGE_REASONING_MODEL,secret=env.CONVERGE_REASONING_SECRET;
 if(!url||!model||!secret||secret.length<32||!/^[a-zA-Z0-9_.:/-]{1,100}$/.test(model)||model.includes("..")||model.includes("cloud"))return null;
 try{const p=new URL(url),local=p.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(p.hostname)&&env.NODE_ENV!=="production";if((p.protocol!=="https:"&&!local)||p.username||p.password||p.search||p.hash||p.pathname!=="/")return null;return {url:p.origin,model,secret};}catch{return null;}
}
export async function reasonLocally(config:Config,question:string,signal?:AbortSignal){
 const response=await fetch(new URL("/api/chat",config.url),{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+config.secret},body:JSON.stringify({model:config.model,stream:false,messages:[{role:"system",content:"You are a clearly labeled synthetic conference assistant. Answer only the reviewed question in plain English, in one or two concise spoken sentences, at most 400 characters. Do not claim to have heard the conference, accessed evidence, verified facts, or performed external actions. State uncertainty when needed. No tools or external access."},{role:"user",content:validateQuestion(question)}],options:{num_predict:100,temperature:0.2,num_ctx:2048},keep_alive:"2m"}),redirect:"error",cache:"no-store",signal:signal?AbortSignal.any([signal,AbortSignal.timeout(45000)]):AbortSignal.timeout(45000)});
 if(!response.ok)throw Error("Local reasoning unavailable.");
 const reader=response.body?.getReader();if(!reader)throw Error("Empty answer.");
 let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>32000)throw Error("Answer too large.");chunks.push(value);}}finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
 const p=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 if(p.done!==true)throw Error("Incomplete answer.");
 return spokenAnswer(p.message?.content);
}
