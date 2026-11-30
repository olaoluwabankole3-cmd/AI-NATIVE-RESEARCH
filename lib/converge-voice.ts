import {isVoiceId,type VoiceId} from "./converge-voice-presets";
type Config={url:string;secret:string};
export function voiceConfig(env:NodeJS.ProcessEnv=process.env):Config|null{
 if(env.CONVERGE_LOCAL_VOICE!=="true")return null;
 const url=env.CONVERGE_VOICE_URL,secret=env.CONVERGE_VOICE_SECRET;
 if(!url||!secret||secret.length<32)return null;
 try{
  const p=new URL(url),local=p.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(p.hostname)&&env.NODE_ENV!=="production";
  if((p.protocol!=="https:"&&!local)||p.username||p.password||p.search||p.hash||p.pathname!=="/")return null;
  return {url:p.origin,secret};
 }catch{return null;}
}
export function validateSpeech(text:unknown,voice:unknown,speed:unknown=1){
 if(typeof text!=="string"||!text.trim()||Array.from(text).length>450||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)||!isVoiceId(voice)||typeof speed!=="number"||!Number.isFinite(speed)||speed<0.85||speed>1.15)throw Error("Invalid speech request.");
 return {text:text.replace(/\s+/g," ").trim(),voice,speed};
}
export function validateWav(bytes:Buffer){
 if(bytes.length<44||bytes.length>1440100||bytes.toString("ascii",0,4)!=="RIFF"||bytes.toString("ascii",8,12)!=="WAVE"||bytes.readUInt32LE(4)!==bytes.length-8)throw Error("Invalid speech output.");
 // The worker emits canonical PCM16 mono at 24 kHz.
 if(bytes.toString("ascii",12,16)!=="fmt "||bytes.readUInt32LE(16)!==16||bytes.readUInt16LE(20)!==1||bytes.readUInt16LE(22)!==1||bytes.readUInt32LE(24)!==24000||bytes.readUInt16LE(34)!==16||bytes.toString("ascii",36,40)!=="data"||bytes.readUInt32LE(40)!==bytes.length-44||bytes.length<=44||(bytes.length-44)%2!==0||bytes.length-44>24000*2*30)throw Error("Unexpected speech format.");
 return bytes;
}
async function request(config:Config,path:string,body?:unknown){
 const response=await fetch(new URL(path,config.url),{method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer "+config.secret,...(body===undefined?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000)});
 if(!response.ok||response.headers.get("content-type")?.split(";")[0]!=="audio/wav")throw Error("Local voice worker unavailable.");
 const reader=response.body?.getReader();if(!reader)throw Error("Empty voice output.");
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1440100)throw Error("Speech output too large.");chunks.push(value);}}
 finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
 return validateWav(Buffer.concat(chunks));
}
export async function previewLocalVoice(config:Config,voice:VoiceId){
 if(!isVoiceId(voice))throw Error("Unknown voice.");
 return request(config,"/preview/"+voice);
}
/** Server-only caller for a future media bot. Do not expose arbitrary synthesis to clients. */
export async function synthesizeLocalVoice(config:Config,text:string,voice:VoiceId,speed=1){
 return request(config,"/synthesize",validateSpeech(text,voice,speed));
}
