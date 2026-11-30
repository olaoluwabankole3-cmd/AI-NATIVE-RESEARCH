import "server-only";
import {validateHearingWav} from "@/lib/hearing-format";
type Config={url:string;secret:string};
export function hearingConfig(env:NodeJS.ProcessEnv=process.env):Config|null{
 if(env.CONVERGE_LOCAL_HEARING!=="true")return null;
 const url=env.CONVERGE_HEARING_URL,secret=env.CONVERGE_HEARING_SECRET;
 if(!url||!secret||secret.length<32)return null;
 try{const p=new URL(url),local=p.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(p.hostname)&&env.NODE_ENV!=="production";if((p.protocol!=="https:"&&!local)||p.username||p.password||p.search||p.hash||p.pathname!=="/")return null;return {url:p.origin,secret};}catch{return null;}
}
export async function transcribeLocalAudio(config:Config,bytes:Uint8Array){
 const wav=validateHearingWav(bytes);
 const response=await fetch(new URL("/transcribe",config.url),{method:"POST",headers:{Authorization:"Bearer "+config.secret,"Content-Type":"audio/wav"},body:new Uint8Array(wav),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(40000)});
 if(!response.ok||response.headers.get("content-type")?.split(";")[0]!=="application/json")throw Error(response.status===429?"Hearing worker busy. Try again shortly.":"Local hearing worker unavailable.");
 const reader=response.body?.getReader();if(!reader)throw Error("Empty response.");
 let count=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.length;if(count>16000)throw Error("Response too large.");chunks.push(value);}}
 finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
 const p=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 if(typeof p.text!=="string"||p.text.length>4000||p.language!=="en"||typeof p.duration!=="number"||!Number.isFinite(p.duration)||Math.abs(p.duration-(wav.length-44)/32000)>0.01||p.reviewRequired!==true)throw Error("Unexpected transcription output.");
 return {text:p.text,duration:p.duration,language:"en",reviewRequired:true};
}
